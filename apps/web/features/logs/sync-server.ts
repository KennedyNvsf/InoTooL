import 'server-only'

import { checkLogValues, hoursFromLogValues } from '@inotool/domain'
import {
  templateFieldsSchema,
  type SyncBatch,
  type SyncLog,
  type SyncResult,
  type TemplateField,
} from '@inotool/validation'

import type { createSupabaseServerClient } from '@/lib/supabase/server'

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>

/**
 * Applies a batch of queued logs (ADR-008, #88), one by one in the order the work was done
 * (`recordedAt`; ties keep the device's order), through `submit_log` with the person's own
 * session. Field values are checked first against the task's template version with the same
 * rules as the form. One result per log; a failed log doesn't stop the ones after it.
 */
export async function syncLogs(
  supabase: Supabase,
  batch: SyncBatch,
  appSessionId: string | null,
): Promise<SyncResult[]> {
  const ordered = batch.logs
    .map((log, index) => ({ log, index }))
    .sort(
      (a, b) => Date.parse(a.log.recordedAt) - Date.parse(b.log.recordedAt) || a.index - b.index,
    )
    .map(({ log }) => log)

  const fieldsByVersion = await loadVersions(supabase, [
    ...new Set(ordered.map((log) => log.templateVersionId)),
  ])

  const results: SyncResult[] = []
  for (const log of ordered) {
    results.push(
      await syncOne(supabase, log, fieldsByVersion.get(log.templateVersionId), appSessionId),
    )
  }
  return results
}

async function loadVersions(supabase: Supabase, ids: readonly string[]) {
  const fields = new Map<string, TemplateField[]>()
  if (ids.length === 0) return fields
  const { data } = await supabase
    .from('template_versions')
    .select('id, fields')
    .in('id', [...ids])
  for (const row of data ?? []) {
    const parsed = templateFieldsSchema.safeParse(row.fields)
    if (parsed.success) fields.set(row.id, parsed.data)
  }
  return fields
}

/** `submit_log` errors → what the device should do with the log. */
const STATUS_BY_CODE: Record<string, SyncResult['status']> = {
  '42501': 'forbidden',
  P0002: 'notFound',
  '23514': 'hoursBelowPrevious',
  '23505': 'idTaken',
}

async function syncOne(
  supabase: Supabase,
  log: SyncLog,
  fields: TemplateField[] | undefined,
  appSessionId: string | null,
): Promise<SyncResult> {
  if (!fields) return { id: log.id, status: 'invalid', errors: { _: 'templateVersion' } }
  const checked = checkLogValues(fields, log.values)
  if (!checked.ok) return { id: log.id, status: 'invalid', errors: checked.errors }

  const hours = hoursFromLogValues(fields, checked.values)
  const { data, error } = await supabase.rpc('submit_log', {
    p_id: log.id,
    p_task_id: log.taskId,
    p_template_version_id: log.templateVersionId,
    p_values: checked.values,
    p_recorded_at: log.recordedAt,
    ...(log.notes ? { p_notes: log.notes } : {}),
    ...(hours === null ? {} : { p_hours: hours }),
    ...(log.durationMinutes === undefined ? {} : { p_duration_minutes: log.durationMinutes }),
    ...(appSessionId ? { p_app_session_id: appSessionId } : {}),
  })

  if (error) {
    if (error.code === '22023' || error.code === '22007') {
      return { id: log.id, status: 'invalid', errors: { _: error.message } }
    }
    const status = STATUS_BY_CODE[error.code]
    if (
      status === 'forbidden' ||
      status === 'notFound' ||
      status === 'hoursBelowPrevious' ||
      status === 'idTaken'
    ) {
      return { id: log.id, status }
    }
    console.error(`[sync] submit_log failed for ${log.id} — ${error.code}`)
    return { id: log.id, status: 'retry' }
  }

  const row = data[0]
  const outcome = row?.outcome
  if (outcome === 'saved' || outcome === 'duplicate' || outcome === 'extra') {
    return { id: log.id, status: outcome, nextTaskId: row?.next_task_id ?? null }
  }
  return { id: log.id, status: 'retry' }
}
