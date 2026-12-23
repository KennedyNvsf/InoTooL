import { lisbonDate, type HealthState } from '@inotool/domain'

import type { Assignee } from '@/features/floor/types'
import type { TemplateField } from '@inotool/validation'

/**
 * «As minhas tarefas» (TC-02 / TC-07 / TC-08, #89): the open tasks a técnico is meant to do,
 * grouped the way the floor works: today, the next days, and what is due in their sectors.
 */

export type OpenTaskStatus = 'scheduled' | 'due_soon' | 'due' | 'overdue'

export type MyTask = {
  id: string
  status: OpenTaskStatus
  /** Plan name: what has to be done. */
  title: string
  intervalDays: number | null
  intervalHours: number | null
  machineId: string
  /** «F2 · Cont4». */
  machineLabel: string
  sectorId: string
  sectorName: string
  areaId: string
  dueAt: string | null
  /** Hours left to the hour-based deadline; negative past it. */
  hoursLeft: number | null
  assignee: Assignee
  assignedToMe: boolean
}

export type DoneTask = {
  logId: string
  title: string
  machineLabel: string
  recordedAt: string
}

export type TaskGroupKey = 'today' | 'upcoming' | 'sector' | 'done'

export type MyTasks = {
  today: MyTask[]
  upcoming: MyTask[]
  /** Due or due soon in the person's granted sectors and not assigned to them, by sector. */
  sectors: { id: string; name: string; tasks: MyTask[] }[]
  doneThisWeek: DoneTask[]
  /** Sectors the person has access to, with their active machine count (sidebar). */
  access: { id: string; name: string; machines: number }[]
}

export function readTaskGroup(value: string | null): TaskGroupKey | null {
  return value === 'today' || value === 'upcoming' || value === 'sector' || value === 'done'
    ? value
    : null
}

/** A task's status as the health badge shows it. */
export function taskHealth(status: OpenTaskStatus): HealthState {
  if (status === 'overdue') return 'overdue'
  if (status === 'due' || status === 'due_soon') return 'due_soon'
  return 'ok'
}

/**
 * «Para hoje»: due or overdue now, or due on today's date (Lisbon) or earlier. Everything else
 * assigned to the person is «Próximos dias».
 */
export function isForToday(task: Pick<MyTask, 'status' | 'dueAt'>, now: Date): boolean {
  if (task.status === 'due' || task.status === 'overdue') return true
  return task.dueAt !== null && lisbonDate(new Date(task.dueAt)) <= lisbonDate(now)
}

/** Soonest first: by date, then by hours left; undated last. */
export function bySoonest(a: MyTask, b: MyTask): number {
  if (a.dueAt && b.dueAt) return a.dueAt.localeCompare(b.dueAt)
  if (a.dueAt) return -1
  if (b.dueAt) return 1
  return (a.hoursLeft ?? Infinity) - (b.hoursLeft ?? Infinity)
}

/** Monday of the current Lisbon week, as `YYYY-MM-DD` («Concluídas · semana»). */
export function weekStart(now: Date): string {
  const today = lisbonDate(now)
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay() // 0 = Sunday
  const back = (weekday + 6) % 7
  const date = new Date(`${today}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() - back)
  return date.toISOString().slice(0, 10)
}

/** One task for its panel (TC-03, #90). */
export type TaskDetail = {
  id: string
  status: OpenTaskStatus | 'done' | 'cancelled'
  title: string
  intervalDays: number | null
  intervalHours: number | null
  machineId: string
  machineLabel: string
  model: string
  sectorId: string
  areaId: string
  dueAt: string | null
  dueHours: number | null
  currentHours: { reading: number; readAt: string } | null
  assignee: Assignee
  lastDone: { at: string; hours: number | null } | null
  guides: { guideId: string; title: string; kind: 'pdf' | 'video'; size: number | null }[]
  /** Mirrors `submit_log`: Team Lead any; técnico assigned or in a granted sector. */
  canLog: boolean
  templateVersionId: string | null
}

/** The saved log for the done state (TC-06, #91). */
export type LogSummary = {
  id: string
  machineLabel: string
  title: string
  authorName: string
  recordedAt: string
  receivedAt: string
  hours: number | null
  durationMinutes: number | null
  notes: string | null
  /** «4 de 4 itens». */
  checks: { done: number; total: number }
  /** The other values with their field labels and units, in field order. */
  values: { label: string; value: string }[]
  isExtra: boolean
  /** Whether this person may correct the log (TC-14), and until when if only the 24 h window allows it. */
  correction: { until: string | null } | null
  /** The cycle the log opened, if any. */
  next: { status: OpenTaskStatus; dueAt: string | null; dueHours: number | null } | null
}

/** A saved log as the correction form (TC-14, #94) needs it. */
export type LogCorrectionDraft = {
  id: string
  taskId: string
  machineLabel: string
  title: string
  fields: TemplateField[]
  /** The values as saved, by field id. */
  values: Record<string, unknown>
  notes: string | null
  durationMinutes: number | null
  recordedAt: string
  hours: number | null
  /** The machine's reading before this log, for the counter's «Anterior» line. */
  previousReading: { reading: number; readAt: string } | null
  until: string | null
}

/** The correction form's id: the footer's «Guardar correção» submits it. */
export const CORRECT_FORM_ID = 'correct-form'

/** The log form's id: the panel footer's «Guardar registo» submits it (`form` attribute). */
export const LOG_FORM_ID = 'log-form'
