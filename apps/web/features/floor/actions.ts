'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import { SHORT_CODE_PATTERN } from './types'

/**
 * Sectors and areas (TL-08 / TL-09, #59). Every write runs with the Team Lead's own session:
 * sectors, working_areas and sector_areas have Team Lead-only write policies, so the database
 * refuses anyone else. The check here only avoids useless work.
 */

export type FloorResult =
  | { ok: true; id: string }
  | { ok: false; error: 'duplicate' | 'duplicateCode' | 'invalid' | 'generic' }

const id = z.uuid()
const name = z.string().trim().min(1).max(80)
const shortCode = z
  .string()
  .trim()
  .regex(SHORT_CODE_PATTERN)
  .transform((value) => value.toUpperCase())
const direction = z.enum(['up', 'down'])

async function requireTeamLead() {
  const me = await getCurrentPerson()
  return me?.role === 'team_lead' ? me : null
}

function done(sectorId: string): FloorResult {
  revalidatePath('/sectors')
  return { ok: true, id: sectorId }
}

/** «Adicionar setor»: last in the order, recorded with its creator. */
export async function createSectorAction(input: unknown): Promise<FloorResult> {
  const me = await requireTeamLead()
  if (!me) return { ok: false, error: 'generic' }
  const parsed = z.object({ name }).safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid' }

  const supabase = await createSupabaseServerClient()
  const { data: last } = await supabase
    .from('sectors')
    .select('position')
    .order('position', { ascending: false })
    .limit(1)
    .maybeSingle()
  const { data, error } = await supabase
    .from('sectors')
    .insert({ name: parsed.data.name, position: (last?.position ?? 0) + 1, created_by: me.id })
    .select('id')
    .single()
  if (error) return { ok: false, error: error.code === '23505' ? 'duplicate' : 'generic' }
  return done(data.id)
}

export async function renameSectorAction(sectorId: string, input: unknown): Promise<FloorResult> {
  if (!(await requireTeamLead()) || !id.safeParse(sectorId).success) {
    return { ok: false, error: 'generic' }
  }
  const parsed = z.object({ name }).safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid' }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase
    .from('sectors')
    .update({ name: parsed.data.name })
    .eq('id', sectorId)
  if (error) return { ok: false, error: error.code === '23505' ? 'duplicate' : 'generic' }
  return done(sectorId)
}

/** Swaps a row with its neighbour and renumbers 1…n, so positions stay tidy. */
function reorder<T extends { key: string }>(
  rows: T[],
  key: string,
  move: 'up' | 'down',
): T[] | null {
  const index = rows.findIndex((row) => row.key === key)
  const target = move === 'up' ? index - 1 : index + 1
  if (index < 0 || target < 0 || target >= rows.length) return null
  const next = [...rows]
  const [row] = next.splice(index, 1)
  if (!row) return null
  next.splice(target, 0, row)
  return next
}

export async function moveSectorAction(sectorId: string, move: unknown): Promise<FloorResult> {
  const parsed = direction.safeParse(move)
  if (!(await requireTeamLead()) || !id.safeParse(sectorId).success || !parsed.success) {
    return { ok: false, error: 'generic' }
  }
  const supabase = await createSupabaseServerClient()
  const { data: rows, error } = await supabase.from('sectors').select('id').order('position')
  if (error) return { ok: false, error: 'generic' }
  const order = reorder(
    rows.map((row) => ({ key: row.id })),
    sectorId,
    parsed.data,
  )
  if (!order) return done(sectorId)
  const results = await Promise.all(
    order.map((row, index) =>
      supabase
        .from('sectors')
        .update({ position: index + 1 })
        .eq('id', row.key),
    ),
  )
  return results.some((result) => result.error) ? { ok: false, error: 'generic' } : done(sectorId)
}

const newArea = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('existing'), sectorId: id, areaId: id }),
  z.object({ mode: z.literal('new'), sectorId: id, name, shortCode }),
])

/**
 * «Adicionar área»: links an existing area to a sector («Fiação 1» in Penteadeiras too), or
 * creates a new one and links it. Last in the sector's order.
 */
export async function addAreaAction(input: unknown): Promise<FloorResult> {
  if (!(await requireTeamLead())) return { ok: false, error: 'generic' }
  const parsed = newArea.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const supabase = await createSupabaseServerClient()

  let areaId: string
  if (parsed.data.mode === 'new') {
    const { data: lastArea } = await supabase
      .from('working_areas')
      .select('position')
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle()
    const { data, error } = await supabase
      .from('working_areas')
      .insert({
        name: parsed.data.name,
        short_code: parsed.data.shortCode,
        position: (lastArea?.position ?? 0) + 1,
      })
      .select('id')
      .single()
    if (error) return { ok: false, error: error.code === '23505' ? 'duplicateCode' : 'generic' }
    areaId = data.id
  } else {
    areaId = parsed.data.areaId
  }

  const { data: lastLink } = await supabase
    .from('sector_areas')
    .select('position')
    .eq('sector_id', parsed.data.sectorId)
    .order('position', { ascending: false })
    .limit(1)
    .maybeSingle()
  const { error } = await supabase.from('sector_areas').insert({
    sector_id: parsed.data.sectorId,
    working_area_id: areaId,
    position: (lastLink?.position ?? 0) + 1,
  })
  if (error) return { ok: false, error: error.code === '23505' ? 'duplicate' : 'generic' }
  return done(parsed.data.sectorId)
}

/** Renames an area everywhere it appears (it's shared across sectors). */
export async function renameAreaAction(areaId: string, input: unknown): Promise<FloorResult> {
  if (!(await requireTeamLead()) || !id.safeParse(areaId).success) {
    return { ok: false, error: 'generic' }
  }
  const parsed = z.object({ name, shortCode }).safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid' }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase
    .from('working_areas')
    .update({ name: parsed.data.name, short_code: parsed.data.shortCode })
    .eq('id', areaId)
  if (error) return { ok: false, error: error.code === '23505' ? 'duplicateCode' : 'generic' }
  return done(areaId)
}

/** Moves an area up or down within one sector's list. */
export async function moveAreaAction(
  sectorId: string,
  areaId: string,
  move: unknown,
): Promise<FloorResult> {
  const parsed = direction.safeParse(move)
  if (
    !(await requireTeamLead()) ||
    !id.safeParse(sectorId).success ||
    !id.safeParse(areaId).success ||
    !parsed.success
  ) {
    return { ok: false, error: 'generic' }
  }
  const supabase = await createSupabaseServerClient()
  const { data: rows, error } = await supabase
    .from('sector_areas')
    .select('working_area_id')
    .eq('sector_id', sectorId)
    .order('position')
  if (error) return { ok: false, error: 'generic' }
  const order = reorder(
    rows.map((row) => ({ key: row.working_area_id })),
    areaId,
    parsed.data,
  )
  if (!order) return done(sectorId)
  const results = await Promise.all(
    order.map((row, index) =>
      supabase
        .from('sector_areas')
        .update({ position: index + 1 })
        .eq('sector_id', sectorId)
        .eq('working_area_id', row.key),
    ),
  )
  return results.some((result) => result.error) ? { ok: false, error: 'generic' } : done(sectorId)
}
