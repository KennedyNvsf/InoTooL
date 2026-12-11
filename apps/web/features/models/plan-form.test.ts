import { describe, expect, it } from 'vitest'

import { draftFromPlan, planModeOf, readPlanDraft, type PlanDraft } from './plan-form'

const draft = (changes: Partial<PlanDraft>): PlanDraft => ({
  name: 'Lubrificação dos fusos',
  mode: 'both',
  intervalDays: '90',
  intervalHours: '1 500',
  warnDays: '7',
  warnHours: '150',
  ...changes,
})

describe('readPlanDraft', () => {
  it('reads both intervals and warnings, allowing thousands spaces', () => {
    expect(readPlanDraft(draft({}))).toEqual({
      ok: true,
      value: {
        name: 'Lubrificação dos fusos',
        intervalDays: 90,
        intervalHours: 1500,
        warnDays: 7,
        warnHours: 150,
      },
    })
  })

  it('keeps only the intervals the mode uses', () => {
    const byDays = readPlanDraft(draft({ mode: 'days' }))
    expect(byDays.ok && byDays.value.intervalHours).toBeNull()
    expect(byDays.ok && byDays.value.warnHours).toBeNull()
    const byHours = readPlanDraft(draft({ mode: 'hours', intervalDays: 'x' }))
    expect(byHours.ok && byHours.value.intervalDays).toBeNull()
  })

  it('makes warnings optional', () => {
    const result = readPlanDraft(draft({ warnDays: '', warnHours: ' ' }))
    expect(result.ok && [result.value.warnDays, result.value.warnHours]).toEqual([null, null])
  })

  it('points at the first field in error', () => {
    expect(readPlanDraft(draft({ name: '  ' }))).toMatchObject({ field: 'name' })
    expect(readPlanDraft(draft({ intervalDays: '0' }))).toMatchObject({ field: 'intervalDays' })
    expect(readPlanDraft(draft({ intervalDays: '3651' }))).toMatchObject({ field: 'intervalDays' })
    expect(readPlanDraft(draft({ intervalHours: '1.5' }))).toMatchObject({
      field: 'intervalHours',
    })
    expect(readPlanDraft(draft({ warnDays: '90' }))).toMatchObject({ field: 'warnDays' })
    expect(readPlanDraft(draft({ warnHours: '-1' }))).toMatchObject({ field: 'warnHours' })
  })
})

describe('plan modes', () => {
  it('follows which intervals are set', () => {
    expect(planModeOf({ intervalDays: 30, intervalHours: null })).toBe('days')
    expect(planModeOf({ intervalDays: null, intervalHours: 4000 })).toBe('hours')
    expect(planModeOf({ intervalDays: 90, intervalHours: 1500 })).toBe('both')
  })

  it('starts a new plan by date, empty', () => {
    expect(draftFromPlan(null)).toEqual({
      name: '',
      mode: 'days',
      intervalDays: '',
      intervalHours: '',
      warnDays: '',
      warnHours: '',
    })
  })
})
