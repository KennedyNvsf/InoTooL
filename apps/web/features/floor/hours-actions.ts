'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

/**
 * «Registar horas» in the machine panel (#64, brief §3). Runs with the person's own session
 * through `record_hours_reading`, which checks the role and sector access, refuses a reading
 * below the latest earlier one and recomputes the hour-based deadlines in one transaction
 * (ADR-010). The checks here only turn its answers into messages.
 */

export type HoursResult =
  | { ok: true }
  | { ok: false; error: 'invalid' | 'belowPrevious' | 'forbidden' | 'notFound' | 'generic' }

/** Same bounds as `hour_readings.reading`: 0 to under 10 000 000, one decimal. */
const input = z.object({
  machineId: z.uuid(),
  reading: z
    .number()
    .min(0)
    .lt(10_000_000)
    .refine((value) => Number.isInteger(value * 10), { error: 'one decimal at most' }),
})

export async function recordHoursAction(raw: unknown): Promise<HoursResult> {
  if (!(await getCurrentPerson())) return { ok: false, error: 'forbidden' }
  const parsed = input.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'invalid' }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.rpc('record_hours_reading', {
    p_machine_id: parsed.data.machineId,
    p_reading: parsed.data.reading,
  })
  if (error) {
    if (error.code === '23514' && error.message.includes('hours_below_previous')) {
      return { ok: false, error: 'belowPrevious' }
    }
    if (error.code === '42501') return { ok: false, error: 'forbidden' }
    if (error.code === 'P0002') return { ok: false, error: 'notFound' }
    return { ok: false, error: 'generic' }
  }
  revalidatePath('/sectors')
  return { ok: true }
}
