/**
 * The plan editor's rules (TL-06, #61), shared by the panel and the server action so both agree,
 * and kept free of Zod so the client bundle doesn't load it (see field-types.ts). The database
 * repeats them as CHECK constraints on `plans`.
 */

/** «Vence»: by date, by operating hours, or by both (whichever comes first). */
export const PLAN_MODES = ['days', 'hours', 'both'] as const
export type PlanMode = (typeof PLAN_MODES)[number]

/** What the form holds; numbers stay text until saved. */
export type PlanDraft = {
  name: string
  mode: PlanMode
  intervalDays: string
  intervalHours: string
  warnDays: string
  warnHours: string
}

/** A plan as `plans` stores it. */
export type PlanValues = {
  name: string
  intervalDays: number | null
  intervalHours: number | null
  warnDays: number | null
  warnHours: number | null
}

export type PlanField = keyof Omit<PlanDraft, 'mode'>

export type PlanError =
  'nameRequired' | 'intervalDaysRange' | 'intervalHoursRange' | 'warnDaysRange' | 'warnHoursRange'

export const PLAN_LIMITS = { days: 3650, hours: 1_000_000, name: 80 } as const

export function planModeOf(plan: {
  intervalDays: number | null
  intervalHours: number | null
}): PlanMode {
  if (plan.intervalDays !== null && plan.intervalHours !== null) return 'both'
  return plan.intervalHours !== null ? 'hours' : 'days'
}

export function draftFromPlan(plan: PlanValues | null): PlanDraft {
  const text = (value: number | null | undefined) =>
    value === null || value === undefined ? '' : String(value)
  return {
    name: plan?.name ?? '',
    mode: plan ? planModeOf(plan) : 'days',
    intervalDays: text(plan?.intervalDays),
    intervalHours: text(plan?.intervalHours),
    warnDays: text(plan?.warnDays),
    warnHours: text(plan?.warnHours),
  }
}

/** Whole numbers only, spaces allowed as thousands («1 500»); empty → null; else NaN. */
function wholeNumber(value: string): number | null {
  const compact = value.replace(/\s/g, '')
  if (compact === '') return null
  return /^\d+$/.test(compact) ? Number(compact) : Number.NaN
}

/**
 * Checks a draft and returns what to store, or the first field in error (focus goes there).
 * Only the intervals the mode uses are kept; a warning is optional and shorter than its interval.
 */
export function readPlanDraft(
  draft: PlanDraft,
): { ok: true; value: PlanValues } | { ok: false; field: PlanField; error: PlanError } {
  const name = draft.name.trim()
  if (name.length === 0 || name.length > PLAN_LIMITS.name) {
    return { ok: false, field: 'name', error: 'nameRequired' }
  }
  const usesDays = draft.mode !== 'hours'
  const usesHours = draft.mode !== 'days'

  const intervalDays = usesDays ? wholeNumber(draft.intervalDays) : null
  if (
    usesDays &&
    (intervalDays === null || !(intervalDays >= 1 && intervalDays <= PLAN_LIMITS.days))
  ) {
    return { ok: false, field: 'intervalDays', error: 'intervalDaysRange' }
  }
  const intervalHours = usesHours ? wholeNumber(draft.intervalHours) : null
  if (
    usesHours &&
    (intervalHours === null || !(intervalHours >= 1 && intervalHours <= PLAN_LIMITS.hours))
  ) {
    return { ok: false, field: 'intervalHours', error: 'intervalHoursRange' }
  }
  const warnDays = usesDays ? wholeNumber(draft.warnDays) : null
  if (warnDays !== null && !(warnDays >= 0 && intervalDays !== null && warnDays < intervalDays)) {
    return { ok: false, field: 'warnDays', error: 'warnDaysRange' }
  }
  const warnHours = usesHours ? wholeNumber(draft.warnHours) : null
  if (
    warnHours !== null &&
    !(warnHours >= 0 && intervalHours !== null && warnHours < intervalHours)
  ) {
    return { ok: false, field: 'warnHours', error: 'warnHoursRange' }
  }
  return { ok: true, value: { name, intervalDays, intervalHours, warnDays, warnHours } }
}
