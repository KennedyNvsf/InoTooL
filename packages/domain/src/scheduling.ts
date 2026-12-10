import { BUSINESS_TIME_ZONE } from './time'

/**
 * The scheduling rules (ticket #57, brief §4, §9), mirrored exactly by the database functions
 * in `supabase/migrations/20261207120000_scheduling.sql`. The database is the source of truth;
 * this copy lets screens preview first due dates and lets the rules be unit tested.
 *
 * - A plan is due by calendar days, by operating hours, or both: whichever comes first.
 * - Day-based: the due date is the cycle start's Lisbon date plus the interval. The task is
 *   Due from 00:00 Lisbon on that date.
 * - Hour-based: due when the machine reaches cycle-start hours plus the interval.
 * - Each interval has its own warning window («A vencer» from that point).
 * - Overdue from 06:00 Lisbon the morning after the task fell due (the daily sweep).
 */

export type TaskStatus = 'scheduled' | 'due_soon' | 'due' | 'overdue' | 'done' | 'cancelled'

export type PlanIntervals = {
  intervalDays: number | null
  intervalHours: number | null
  warnDays: number | null
  warnHours: number | null
}

export type CycleSchedule = {
  /** 00:00 Lisbon on the due date, as a UTC instant. */
  dueAt: Date | null
  warnAt: Date | null
  dueHours: number | null
  warnHours: number | null
}

const OVERDUE_HOUR = 6
const DAY_MS = 86_400_000

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: BUSINESS_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

type WallParts = Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>

function lisbonParts(instant: Date): WallParts {
  const wall: WallParts = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 }
  for (const part of partsFormatter.formatToParts(instant)) {
    if (part.type in wall) wall[part.type as keyof WallParts] = Number(part.value)
  }
  return wall
}

/** Minutes Lisbon is ahead of UTC at this instant (0 in winter, 60 in summer). */
function lisbonOffsetMinutes(instant: Date): number {
  const p = lisbonParts(instant)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000)
}

/** The Lisbon calendar date of an instant, as `YYYY-MM-DD`. */
export function lisbonDate(instant: Date): string {
  const p = lisbonParts(instant)
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

/** `YYYY-MM-DD` plus whole days. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const moved = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1) + days * DAY_MS)
  return moved.toISOString().slice(0, 10)
}

/**
 * Whole Lisbon calendar days from `now` to `due`: 0 on the due day, negative once it has
 * passed («há 2 dias»). Counted by date, not by 24-hour blocks, so a deadline at 06:00 tomorrow
 * is «em 1 dia» at 23:00 today.
 */
export function daysUntil(due: Date, now: Date): number {
  const [dy, dm, dd] = lisbonDate(due).split('-').map(Number)
  const [ny, nm, nd] = lisbonDate(now).split('-').map(Number)
  const dueDay = Date.UTC(dy ?? 0, (dm ?? 1) - 1, dd ?? 1)
  const today = Date.UTC(ny ?? 0, (nm ?? 1) - 1, nd ?? 1)
  return Math.round((dueDay - today) / DAY_MS)
}

/**
 * How far a cycle has run, 0–1, for the plan bar (Figma TL-02 «Planos de manutenção»): the
 * larger of the elapsed share of its days and of its hours, so the bar shows whichever deadline
 * is nearer. Null when neither can be measured (no due date, no hours reading yet).
 */
export function cycleProgress(input: {
  now: Date
  cycleStartAt: Date
  dueAt: Date | null
  cycleStartHours: number | null
  dueHours: number | null
  currentHours: number | null
}): number | null {
  const shares: number[] = []
  if (input.dueAt) {
    const span = input.dueAt.getTime() - input.cycleStartAt.getTime()
    if (span > 0) shares.push((input.now.getTime() - input.cycleStartAt.getTime()) / span)
  }
  if (input.dueHours !== null && input.cycleStartHours !== null && input.currentHours !== null) {
    const span = input.dueHours - input.cycleStartHours
    if (span > 0) shares.push((input.currentHours - input.cycleStartHours) / span)
  }
  if (shares.length === 0) return null
  return Math.min(1, Math.max(0, ...shares))
}

/** The UTC instant of a wall-clock time in Lisbon on a date. */
export function lisbonWallTime(date: string, hour = 0): Date {
  const [year, month, day] = date.split('-').map(Number)
  const naive = Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1, hour)
  const first = new Date(naive - lisbonOffsetMinutes(new Date(naive)) * 60_000)
  // The offset can differ on either side of a DST change; settle on the offset at the result.
  return new Date(naive - lisbonOffsetMinutes(first) * 60_000)
}

/** From when a task that fell due at this moment counts as overdue: 06:00 Lisbon next day. */
export function overdueFrom(dueMoment: Date): Date {
  return lisbonWallTime(addDays(lisbonDate(dueMoment), 1), OVERDUE_HOUR)
}

/** Due and warning points for a cycle that started at a time and machine hours. */
export function cycleSchedule(
  plan: PlanIntervals,
  cycleStartAt: Date,
  cycleStartHours: number | null,
): CycleSchedule {
  const dueDate =
    plan.intervalDays === null ? null : addDays(lisbonDate(cycleStartAt), plan.intervalDays)
  const dueHours =
    plan.intervalHours === null || cycleStartHours === null
      ? null
      : cycleStartHours + plan.intervalHours
  return {
    dueAt: dueDate === null ? null : lisbonWallTime(dueDate),
    warnAt:
      dueDate === null || plan.warnDays === null
        ? null
        : lisbonWallTime(addDays(dueDate, -plan.warnDays)),
    dueHours,
    warnHours: dueHours === null || plan.warnHours === null ? null : dueHours - plan.warnHours,
  }
}

export type StatusInput = CycleSchedule & {
  now: Date
  currentHours: number | null
  /** When the machine reached `dueHours`, if it has. */
  hoursReachedAt: Date | null
}

/** The open status of a task at `now`: whichever interval comes first decides. */
export function taskStatus(input: StatusInput): Exclude<TaskStatus, 'done' | 'cancelled'> {
  const { now, dueAt, warnAt, dueHours, warnHours, currentHours } = input
  const reached =
    dueHours !== null && currentHours !== null && currentHours >= dueHours
      ? (input.hoursReachedAt ?? now)
      : null
  const candidates = [dueAt, reached].filter((moment): moment is Date => moment !== null)
  const dueMoment =
    candidates.length === 0 ? null : new Date(Math.min(...candidates.map((m) => m.getTime())))

  if (dueMoment !== null && now >= overdueFrom(dueMoment)) return 'overdue'
  if (dueMoment !== null && now >= dueMoment) return 'due'
  const warnedByDays = warnAt !== null && now >= warnAt
  const warnedByHours = warnHours !== null && currentHours !== null && currentHours >= warnHours
  return warnedByDays || warnedByHours ? 'due_soon' : 'scheduled'
}
