'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { checkLogValues, LOG_TEXT_MAX, type LogValueError } from '@inotool/domain'

import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import { getTemplateFields } from './log-queries'

/**
 * «Guardar correção» (TC-14, #94). Runs with the person's own session through `correct_log`,
 * which checks who may correct (Team Lead; técnico with sector access; the author within 24 h),
 * keeps the previous version in `log_revisions` with the reason, and updates the log in one
 * transaction (ADR-003). Values are checked against the log's own template version, as on save.
 * The date and the counter reading drive the schedule, so they are never corrected here: the
 * counter value is kept as saved whatever the client sends.
 */

export type CorrectResult =
  | { ok: true }
  | {
      ok: false
      error: 'invalid' | 'reason' | 'forbidden' | 'notFound' | 'generic'
      fields?: Record<string, LogValueError>
    }

const input = z.object({
  logId: z.uuid(),
  reason: z.string().max(LOG_TEXT_MAX),
  values: z.record(z.string(), z.unknown()),
  notes: z.string().max(LOG_TEXT_MAX).optional(),
  durationMinutes: z.number().int().min(1).max(1440).optional(),
})

export async function correctLogAction(raw: unknown): Promise<CorrectResult> {
  if (!(await getCurrentPerson())) return { ok: false, error: 'forbidden' }
  const parsed = input.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const { logId, reason, values, notes, durationMinutes } = parsed.data
  if (reason.trim().length < 3) return { ok: false, error: 'reason' }

  const supabase = await createSupabaseServerClient()
  const { data: log } = await supabase
    .from('maintenance_logs')
    .select('template_version_id, values')
    .eq('id', logId)
    .maybeSingle()
  if (!log) return { ok: false, error: 'notFound' }
  const fields = await getTemplateFields(log.template_version_id)
  if (!fields) return { ok: false, error: 'generic' }

  const saved =
    typeof log.values === 'object' && log.values !== null && !Array.isArray(log.values)
      ? log.values
      : {}
  const counter = fields.find((field) => field.type === 'number' && field.updatesHours)
  const merged = counter ? { ...values, [counter.id]: saved[counter.id] } : values
  const checked = checkLogValues(fields, merged)
  if (!checked.ok) return { ok: false, error: 'invalid', fields: checked.errors }

  const { error } = await supabase.rpc('correct_log', {
    p_log_id: logId,
    p_values: checked.values,
    p_reason: reason.trim(),
    ...(notes?.trim() ? { p_notes: notes.trim() } : {}),
    ...(durationMinutes === undefined ? {} : { p_duration_minutes: durationMinutes }),
  })
  if (error) {
    if (error.code === '42501') return { ok: false, error: 'forbidden' }
    if (error.code === 'P0002') return { ok: false, error: 'notFound' }
    if (error.message.includes('reason_required')) return { ok: false, error: 'reason' }
    if (error.code === '22023') return { ok: false, error: 'invalid' }
    return { ok: false, error: 'generic' }
  }
  revalidatePath('/my-tasks')
  return { ok: true }
}
