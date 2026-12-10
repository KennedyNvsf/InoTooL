import { describe, expect, it } from 'vitest'

import {
  addDays,
  cycleProgress,
  cycleSchedule,
  daysUntil,
  lisbonDate,
  lisbonWallTime,
  overdueFrom,
  taskStatus,
  type CycleSchedule,
} from './scheduling'

const at = (iso: string) => new Date(iso)
const none: CycleSchedule = { dueAt: null, warnAt: null, dueHours: null, warnHours: null }

describe('Lisbon calendar helpers', () => {
  it('reads the Lisbon date, which differs from UTC late in the summer evening', () => {
    expect(lisbonDate(at('2027-07-01T22:30:00Z'))).toBe('2027-07-01')
    expect(lisbonDate(at('2027-07-01T23:30:00Z'))).toBe('2027-07-02')
    expect(lisbonDate(at('2027-01-01T23:30:00Z'))).toBe('2027-01-01')
  })

  it('adds days across months and leap years', () => {
    expect(addDays('2027-01-30', 30)).toBe('2027-03-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  })

  it('finds Lisbon midnight in winter, in summer and on DST change days', () => {
    expect(lisbonWallTime('2027-02-09').toISOString()).toBe('2027-02-09T00:00:00.000Z')
    expect(lisbonWallTime('2027-07-01').toISOString()).toBe('2027-06-30T23:00:00.000Z')
    expect(lisbonWallTime('2027-03-28').toISOString()).toBe('2027-03-28T00:00:00.000Z')
    expect(lisbonWallTime('2027-03-29').toISOString()).toBe('2027-03-28T23:00:00.000Z')
    expect(lisbonWallTime('2027-10-31').toISOString()).toBe('2027-10-30T23:00:00.000Z')
    expect(lisbonWallTime('2027-11-01').toISOString()).toBe('2027-11-01T00:00:00.000Z')
  })

  it('puts the overdue point at 06:00 Lisbon the next morning', () => {
    expect(overdueFrom(at('2027-02-09T00:00:00Z')).toISOString()).toBe('2027-02-10T06:00:00.000Z')
    expect(overdueFrom(at('2027-06-30T23:00:00Z')).toISOString()).toBe('2027-07-02T05:00:00.000Z')
  })
})

describe('cycleSchedule', () => {
  it('days: due on the Lisbon date plus the interval, warning days before', () => {
    const schedule = cycleSchedule(
      { intervalDays: 30, intervalHours: null, warnDays: 7, warnHours: null },
      at('2027-01-10T10:00:00Z'),
      null,
    )
    expect(schedule.dueAt?.toISOString()).toBe('2027-02-09T00:00:00.000Z')
    expect(schedule.warnAt?.toISOString()).toBe('2027-02-02T00:00:00.000Z')
    expect(schedule.dueHours).toBeNull()
  })

  it('days: a cycle started late on a summer evening counts from the Lisbon date', () => {
    const schedule = cycleSchedule(
      { intervalDays: 1, intervalHours: null, warnDays: null, warnHours: null },
      at('2027-07-01T23:30:00Z'),
      null,
    )
    expect(schedule.dueAt?.toISOString()).toBe('2027-07-02T23:00:00.000Z')
  })

  it('days: crosses the spring DST change cleanly', () => {
    const schedule = cycleSchedule(
      { intervalDays: 7, intervalHours: null, warnDays: 2, warnHours: null },
      at('2027-03-25T12:00:00Z'),
      null,
    )
    expect(schedule.dueAt?.toISOString()).toBe('2027-03-31T23:00:00.000Z')
    expect(schedule.warnAt?.toISOString()).toBe('2027-03-29T23:00:00.000Z')
  })

  it('hours: due at start hours plus the interval, warning hours before', () => {
    const schedule = cycleSchedule(
      { intervalDays: null, intervalHours: 2000, warnDays: null, warnHours: 150 },
      at('2027-01-10T10:00:00Z'),
      31_250,
    )
    expect(schedule).toEqual({ dueAt: null, warnAt: null, dueHours: 33_250, warnHours: 33_100 })
  })

  it('hours: unknown until the machine has a reading', () => {
    const schedule = cycleSchedule(
      { intervalDays: null, intervalHours: 2000, warnDays: null, warnHours: 150 },
      at('2027-01-10T10:00:00Z'),
      null,
    )
    expect(schedule).toEqual(none)
  })
})

describe('taskStatus', () => {
  const days: CycleSchedule = {
    ...none,
    dueAt: at('2027-07-14T23:00:00Z'), // 15 July, Lisbon midnight
    warnAt: at('2027-07-07T23:00:00Z'),
  }
  const status = (now: string, schedule: CycleSchedule, currentHours: number | null = null) =>
    taskStatus({ ...schedule, now: at(now), currentHours, hoursReachedAt: null })

  it('days: scheduled, A vencer, due on the day, overdue from 06:00 next morning', () => {
    expect(status('2027-07-01T12:00:00Z', days)).toBe('scheduled')
    expect(status('2027-07-08T08:00:00Z', days)).toBe('due_soon')
    expect(status('2027-07-15T12:00:00Z', days)).toBe('due')
    expect(status('2027-07-16T04:59:00Z', days)).toBe('due')
    expect(status('2027-07-16T05:00:00Z', days)).toBe('overdue')
  })

  it('hours: A vencer at the warning, due when reached, overdue the next morning', () => {
    const hours: CycleSchedule = { ...none, dueHours: 33_250, warnHours: 33_100 }
    expect(status('2027-02-01T10:00:00Z', hours, 33_000)).toBe('scheduled')
    expect(status('2027-02-01T10:00:00Z', hours, 33_120)).toBe('due_soon')
    expect(status('2027-02-01T10:00:00Z', hours, 33_250)).toBe('due')
    expect(
      taskStatus({
        ...hours,
        now: at('2027-02-02T06:00:00Z'),
        currentHours: 33_400,
        hoursReachedAt: at('2027-02-01T10:00:00Z'),
      }),
    ).toBe('overdue')
  })

  it('both: whichever comes first decides', () => {
    const both: CycleSchedule = { ...days, dueHours: 33_250, warnHours: 33_100 }
    expect(status('2027-07-01T12:00:00Z', both, 33_130)).toBe('due_soon')
    expect(status('2027-07-01T12:00:00Z', both, 33_260)).toBe('due')
    expect(status('2027-07-15T12:00:00Z', both, 32_000)).toBe('due')
  })

  it('a task with no computable deadline stays scheduled', () => {
    expect(status('2027-07-01T12:00:00Z', none, null)).toBe('scheduled')
  })
})

describe('daysUntil', () => {
  it('counts Lisbon calendar days, not 24-hour blocks', () => {
    expect(daysUntil(at('2026-12-11T06:00:00Z'), at('2026-12-10T23:00:00Z'))).toBe(1)
    expect(daysUntil(at('2026-12-10T22:00:00Z'), at('2026-12-10T08:00:00Z'))).toBe(0)
  })
  it('is negative once the day has passed, across summer time', () => {
    expect(daysUntil(at('2026-12-08T10:00:00Z'), at('2026-12-10T10:00:00Z'))).toBe(-2)
    // 29 March 2026: clocks go forward in Lisbon; still one day apart.
    expect(daysUntil(at('2026-03-29T12:00:00Z'), at('2026-03-28T12:00:00Z'))).toBe(1)
  })
})

describe('cycleProgress', () => {
  const base = {
    now: new Date('2026-12-10T00:00:00Z'),
    cycleStartAt: new Date('2026-12-01T00:00:00Z'),
    dueAt: null,
    cycleStartHours: null,
    dueHours: null,
    currentHours: null,
  }
  it('uses whichever deadline is nearer', () => {
    const dueAt = new Date('2026-12-31T00:00:00Z') // 9 of 30 days
    expect(cycleProgress({ ...base, dueAt })).toBeCloseTo(0.3)
    expect(
      cycleProgress({ ...base, dueAt, cycleStartHours: 1000, dueHours: 2000, currentHours: 1800 }),
    ).toBeCloseTo(0.8)
  })
  it('is null without a measure and stays within 0–1', () => {
    expect(cycleProgress(base)).toBeNull()
    expect(cycleProgress({ ...base, cycleStartHours: 0, dueHours: 100, currentHours: 150 })).toBe(1)
  })
})
