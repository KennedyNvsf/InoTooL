import 'server-only'

import { correctionRight } from '@inotool/domain'
import { templateFieldsSchema, type TemplateField } from '@inotool/validation'

import type { CurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import type { LogCorrectionDraft, LogSummary, OpenTaskStatus } from './types'

const OPEN: readonly OpenTaskStatus[] = ['scheduled', 'due_soon', 'due', 'overdue']

function isOpen(status: string): status is OpenTaskStatus {
  return (OPEN as readonly string[]).includes(status)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The fields of a template version, for the log form (TC-05). Null if unreadable. */
export async function getTemplateFields(versionId: string): Promise<TemplateField[] | null> {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase
    .from('template_versions')
    .select('fields')
    .eq('id', versionId)
    .maybeSingle()
  if (!data) return null
  const parsed = templateFieldsSchema.safeParse(data.fields)
  return parsed.success ? parsed.data : null
}

type CorrectionFacts = {
  author_id: string
  received_at: string
  voided_at: string | null
  sectorId: string | null
}

/**
 * Whether `me` may correct the log (`correctionRight`, mirroring `private.can_correct_log`;
 * the database decides again on save). Sector access is read only for a técnico.
 */
async function correctionFor(
  facts: CorrectionFacts,
  me: CurrentPerson,
): Promise<{ until: string | null } | null> {
  if (me.role !== 'team_lead' && me.role !== 'tecnico') return null
  let inSector = false
  if (me.role === 'tecnico' && facts.sectorId) {
    const supabase = await createSupabaseServerClient()
    const { data } = await supabase
      .from('sector_access')
      .select('sector_id')
      .eq('profile_id', me.id)
      .eq('sector_id', facts.sectorId)
      .maybeSingle()
    inSector = data !== null
  }
  const right = correctionRight({
    role: me.role,
    isAuthor: facts.author_id === me.id,
    inSector,
    receivedAt: new Date(facts.received_at),
    voided: facts.voided_at !== null,
    now: new Date(),
  })
  return right.allowed ? { until: right.until?.toISOString() ?? null } : null
}

function display(field: TemplateField, value: unknown): string | null {
  if (typeof value === 'number') {
    return field.type === 'number' && field.unit ? `${String(value)} ${field.unit}` : String(value)
  }
  return typeof value === 'string' && value !== '' ? value : null
}

/**
 * A saved log for the done state (TC-06, #91), read with the person's own session (RLS: their
 * own logs and their sectors'). Labels and units come from the template version the log was
 * filled in, so the summary matches what the técnico saw.
 */
export async function getLogSummary(logId: string, me: CurrentPerson): Promise<LogSummary | null> {
  const supabase = await createSupabaseServerClient()
  const { data: log } = await supabase
    .from('maintenance_logs')
    .select(
      'id, machine_id, plan_id, template_version_id, values, notes, hours_reading, duration_minutes, recorded_at, received_at, author_id, is_extra, voided_at',
    )
    .eq('id', logId)
    .maybeSingle()
  if (!log) return null

  const [fields, machine, plan, next, author] = await Promise.all([
    getTemplateFields(log.template_version_id),
    supabase
      .from('machines')
      .select('name, sector_id, working_areas (short_code)')
      .eq('id', log.machine_id)
      .maybeSingle(),
    supabase.from('plans').select('name').eq('id', log.plan_id).maybeSingle(),
    supabase
      .from('tasks')
      .select('status, due_at, due_hours')
      .eq('machine_id', log.machine_id)
      .eq('plan_id', log.plan_id)
      .in('status', [...OPEN])
      .maybeSingle(),
    log.author_id === me.id
      ? Promise.resolve({ data: { full_name: me.fullName } })
      : supabase.from('profiles').select('full_name').eq('id', log.author_id).maybeSingle(),
  ])

  const correction = await correctionFor({ ...log, sectorId: machine.data?.sector_id ?? null }, me)
  const values = isRecord(log.values) ? log.values : {}
  const checkFields = (fields ?? []).filter((field) => field.type === 'check')
  const hoursField = (fields ?? []).find((field) => field.type === 'number' && field.updatesHours)

  return {
    id: log.id,
    machineLabel: machine.data
      ? `${machine.data.working_areas.short_code} · ${machine.data.name}`
      : '',
    title: plan.data?.name ?? '',
    authorName: author.data?.full_name ?? '',
    recordedAt: log.recorded_at,
    receivedAt: log.received_at,
    hours: log.hours_reading,
    durationMinutes: log.duration_minutes,
    notes: log.notes,
    checks: {
      done: checkFields.filter((field) => values[field.id] === true).length,
      total: checkFields.length,
    },
    values: (fields ?? []).flatMap((field) => {
      if (field.type === 'check' || field.id === hoursField?.id) return []
      const shown = display(field, values[field.id])
      return shown ? [{ label: field.label, value: shown }] : []
    }),
    isExtra: log.is_extra,
    correction,
    next:
      next.data && isOpen(next.data.status)
        ? { status: next.data.status, dueAt: next.data.due_at, dueHours: next.data.due_hours }
        : null,
  }
}

/**
 * A log for the correction form (TC-14, #94): its template version's fields and the values as
 * saved. Null when the log can't be read or this person may not correct it.
 */
export async function getLogCorrectionDraft(
  logId: string,
  me: CurrentPerson,
): Promise<LogCorrectionDraft | null> {
  const supabase = await createSupabaseServerClient()
  const { data: log } = await supabase
    .from('maintenance_logs')
    .select(
      'id, task_id, machine_id, plan_id, template_version_id, values, notes, hours_reading, duration_minutes, recorded_at, received_at, author_id, voided_at',
    )
    .eq('id', logId)
    .maybeSingle()
  if (!log?.task_id) return null

  const [fields, machine, plan, previous] = await Promise.all([
    getTemplateFields(log.template_version_id),
    supabase
      .from('machines')
      .select('name, sector_id, working_areas (short_code)')
      .eq('id', log.machine_id)
      .maybeSingle(),
    supabase.from('plans').select('name').eq('id', log.plan_id).maybeSingle(),
    supabase
      .from('hour_readings')
      .select('reading, read_at')
      .eq('machine_id', log.machine_id)
      // Readings from a voided log don't count (#112).
      .is('voided_at', null)
      .lt('read_at', log.recorded_at)
      .order('read_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  if (!fields || !machine.data) return null
  const correction = await correctionFor({ ...log, sectorId: machine.data.sector_id }, me)
  if (!correction) return null

  return {
    id: log.id,
    taskId: log.task_id,
    machineLabel: `${machine.data.working_areas.short_code} · ${machine.data.name}`,
    title: plan.data?.name ?? '',
    fields,
    values: isRecord(log.values) ? log.values : {},
    notes: log.notes,
    durationMinutes: log.duration_minutes,
    recordedAt: log.recorded_at,
    hours: log.hours_reading,
    previousReading: previous.data
      ? { reading: previous.data.reading, readAt: previous.data.read_at }
      : null,
    until: correction.until,
  }
}
