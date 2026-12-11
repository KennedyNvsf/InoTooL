/**
 * The «Adicionar máquina» rules (TL-07, #62), shared by the panel and the server action so both
 * agree, and kept free of Zod so the client bundle doesn't load it (see field-types.ts). The
 * database repeats them in `create_machine`.
 */

import { cycleSchedule, lisbonDate, lisbonWallTime, type PlanIntervals } from '@inotool/domain'

/** Matches `machines.name` (1–40 characters after trimming). */
export const MACHINE_NAME_MAX = 40
/** Matches `hour_readings.reading` (numeric(12,1), below 10 000 000). */
const HOURS_MAX = 10_000_000

/** A plan's last maintenance, when the plans don't start today; text until saved. */
export type StartDraft = { date: string; hours: string }

/** What the form holds; numbers and dates stay text until saved. */
export type MachineDraft = {
  sectorId: string
  areaId: string
  templateId: string
  name: string
  /** «Leitura atual do contador». */
  hours: string
  /** «Começar os planos hoje»; off asks for each plan's last maintenance. */
  startToday: boolean
  starts: Record<string, StartDraft>
}

export type MachinePlanInput = PlanIntervals & { id: string }

export type MachineStart = { planId: string; lastDate: string | null; lastHours: number | null }

/** What `create_machine` receives. */
export type MachineValues = {
  sectorId: string
  areaId: string
  templateId: string
  name: string
  hours: number | null
  /** Empty when the plans start today. */
  starts: MachineStart[]
}

export type MachineError =
  | 'areaRequired'
  | 'templateRequired'
  | 'nameRequired'
  | 'nameTooLong'
  | 'hoursRequired'
  | 'hoursInvalid'
  | 'startDateRequired'
  | 'startDateFuture'
  | 'startHoursRequired'
  | 'startHoursInvalid'
  | 'startHoursAbove'

/** The input an error points at: a top-level field, or one plan's date or hours. */
export type MachineField =
  'area' | 'template' | 'name' | 'hours' | `date:${string}` | `hours:${string}`

export type MachineCheck =
  { ok: true; value: MachineValues } | { ok: false; field: MachineField; error: MachineError }

/**
 * Operating hours as typed on the floor: «12480», «12 480», «12480,5» or «12480.5», with at
 * most one decimal; «12.480» is refused (thousands or decimals?). Null when it isn't a valid reading.
 */
export function parseReading(text: string): number | null {
  // \s also covers the no-break spaces Intl puts in grouped numbers.
  const compact = text.replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d)?$/.test(compact)) return null
  const value = Number(compact)
  return Number.isFinite(value) && value < HOURS_MAX ? value : null
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** A calendar date typed in a date input (`YYYY-MM-DD`), or null when it isn't one. */
function parseDate(text: string): string | null {
  if (!DATE_PATTERN.test(text)) return null
  const date = new Date(`${text}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text ? null : text
}

export function needsHours(plans: readonly MachinePlanInput[]): boolean {
  return plans.some((plan) => plan.intervalHours !== null)
}

function fail(field: MachineField, error: MachineError): MachineCheck {
  return { ok: false, field, error }
}

/** Checks the draft against the model's active plans, in the order the panel shows the fields. */
export function readMachineDraft(
  draft: MachineDraft,
  plans: readonly MachinePlanInput[],
  now: Date,
): MachineCheck {
  if (!draft.areaId) return fail('area', 'areaRequired')
  const name = draft.name.trim()
  if (!name) return fail('name', 'nameRequired')
  if (name.length > MACHINE_NAME_MAX) return fail('name', 'nameTooLong')
  if (!draft.templateId) return fail('template', 'templateRequired')

  let hours: number | null = null
  if (draft.hours.trim()) {
    hours = parseReading(draft.hours)
    if (hours === null) return fail('hours', 'hoursInvalid')
  } else if (needsHours(plans)) {
    return fail('hours', 'hoursRequired')
  }

  const starts: MachineStart[] = []
  if (!draft.startToday) {
    const today = lisbonDate(now)
    for (const plan of plans) {
      const start = draft.starts[plan.id] ?? { date: '', hours: '' }
      let lastDate: string | null = null
      let lastHours: number | null = null
      if (plan.intervalDays !== null) {
        lastDate = parseDate(start.date)
        if (lastDate === null) return fail(`date:${plan.id}`, 'startDateRequired')
        if (lastDate > today) return fail(`date:${plan.id}`, 'startDateFuture')
      }
      if (plan.intervalHours !== null) {
        if (!start.hours.trim()) return fail(`hours:${plan.id}`, 'startHoursRequired')
        lastHours = parseReading(start.hours)
        if (lastHours === null) return fail(`hours:${plan.id}`, 'startHoursInvalid')
        if (hours !== null && lastHours > hours) return fail(`hours:${plan.id}`, 'startHoursAbove')
      }
      starts.push({ planId: plan.id, lastDate, lastHours })
    }
  }

  return {
    ok: true,
    value: {
      sectorId: draft.sectorId,
      areaId: draft.areaId,
      templateId: draft.templateId,
      name,
      hours,
      starts,
    },
  }
}

/**
 * The first deadline a plan will get, for «Planos que vão ser criados»: from today and the
 * starting counter, or from the plan's last maintenance. Parts that can't be worked out yet
 * (nothing typed) are null. Mirrors `schedule_task`.
 */
export function firstDue(
  plan: MachinePlanInput,
  draft: Pick<MachineDraft, 'hours' | 'startToday' | 'starts'>,
  now: Date,
): { dueAt: Date | null; dueHours: number | null } {
  const start = draft.starts[plan.id]
  const startDate = draft.startToday ? null : parseDate(start?.date ?? '')
  const startAt = startDate === null ? now : lisbonWallTime(startDate)
  const startHours = draft.startToday ? parseReading(draft.hours) : parseReading(start?.hours ?? '')
  const schedule = cycleSchedule(plan, startAt, startHours)
  return {
    dueAt: draft.startToday || startDate !== null ? schedule.dueAt : null,
    dueHours: schedule.dueHours,
  }
}
