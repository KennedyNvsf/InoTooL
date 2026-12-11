'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import { readMachineDraft, type MachineError, type MachineField } from './machine-form'

/**
 * «Adicionar máquina» (TL-07, #62). The draft is checked with the same rules as the panel, then
 * `create_machine` creates the machine, its first hours reading and one task per active plan of
 * its model in one transaction, checking the Team Lead and every rule again (ADR-003).
 */

export type MachineResult =
  | { ok: true; id: string; plans: number }
  | { ok: false; error: 'duplicate'; field: 'name' }
  | { ok: false; error: MachineError; field: MachineField }
  | { ok: false; error: 'invalid' | 'generic' }

const uuid = z.uuid()

const machineInput = z.object({
  sectorId: uuid,
  areaId: z.union([uuid, z.literal('')]),
  templateId: z.union([uuid, z.literal('')]),
  name: z.string().max(200),
  hours: z.string().max(40),
  startToday: z.boolean(),
  starts: z.record(uuid, z.object({ date: z.string().max(20), hours: z.string().max(40) })),
})

/** `create_machine` raises 22023 with one of these messages for a rule the form also checks. */
const RULE_ERRORS: Record<string, MachineError> = {
  hours_required: 'hoursRequired',
  invalid_hours: 'hoursInvalid',
  invalid_name: 'nameRequired',
}

export async function createMachineAction(raw: unknown): Promise<MachineResult> {
  const me = await getCurrentPerson()
  if (me?.role !== 'team_lead') return { ok: false, error: 'generic' }
  const parsed = machineInput.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'invalid' }

  const supabase = await createSupabaseServerClient()
  let plans: {
    id: string
    interval_days: number | null
    interval_hours: number | null
    warn_days: number | null
    warn_hours: number | null
  }[] = []
  if (parsed.data.templateId) {
    const { data, error } = await supabase
      .from('plans')
      .select('id, interval_days, interval_hours, warn_days, warn_hours')
      .eq('template_id', parsed.data.templateId)
      .eq('is_active', true)
    if (error) return { ok: false, error: 'generic' }
    plans = data
  }

  const checked = readMachineDraft(
    parsed.data,
    plans.map((plan) => ({
      id: plan.id,
      intervalDays: plan.interval_days,
      intervalHours: plan.interval_hours,
      warnDays: plan.warn_days,
      warnHours: plan.warn_hours,
    })),
    new Date(),
  )
  if (!checked.ok) return { ok: false, error: checked.error, field: checked.field }
  const machine = checked.value

  const { data, error } = await supabase.rpc('create_machine', {
    p_sector_id: machine.sectorId,
    p_area_id: machine.areaId,
    p_template_id: machine.templateId,
    p_name: machine.name,
    ...(machine.hours === null ? {} : { p_hours: machine.hours }),
    p_starts: machine.starts.map((start) => ({
      plan_id: start.planId,
      last_date: start.lastDate,
      last_hours: start.lastHours,
    })),
  })
  if (error) {
    if (error.code === '23505') return { ok: false, error: 'duplicate', field: 'name' }
    const rule = error.code === '22023' ? RULE_ERRORS[error.message] : undefined
    if (rule) return { ok: false, error: rule, field: rule === 'nameRequired' ? 'name' : 'hours' }
    // 23503 (area or model left the sector meanwhile) and 22023 starts the form already checks.
    return {
      ok: false,
      error: error.code === '23503' || error.code === '22023' ? 'invalid' : 'generic',
    }
  }

  revalidatePath('/settings/models')
  revalidatePath('/sectors')
  return { ok: true, id: data, plans: plans.length }
}
