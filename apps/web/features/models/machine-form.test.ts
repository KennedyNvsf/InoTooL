import { describe, expect, it } from 'vitest'

import {
  firstDue,
  parseReading,
  readMachineDraft,
  type MachineDraft,
  type MachinePlanInput,
} from './machine-form'

const NOW = new Date('2026-12-11T10:00:00Z')

const BOTH: MachinePlanInput = {
  id: 'p-both',
  intervalDays: 90,
  intervalHours: 1500,
  warnDays: 7,
  warnHours: 100,
}
const DAYS: MachinePlanInput = {
  id: 'p-days',
  intervalDays: 30,
  intervalHours: null,
  warnDays: 3,
  warnHours: null,
}

function draft(overrides: Partial<MachineDraft> = {}): MachineDraft {
  return {
    sectorId: 's',
    areaId: 'a',
    templateId: 't',
    name: 'Cont9',
    hours: '12 480',
    startToday: true,
    starts: {},
    ...overrides,
  }
}

describe('parseReading', () => {
  it('reads counters as typed on the floor', () => {
    expect(parseReading('12480')).toBe(12480)
    expect(parseReading('12 480')).toBe(12480)
    expect(parseReading('12 480')).toBe(12480)
    expect(parseReading('12480,5')).toBe(12480.5)
    expect(parseReading('0')).toBe(0)
  })

  it('refuses what is not a reading', () => {
    expect(parseReading('')).toBeNull()
    expect(parseReading('-5')).toBeNull()
    expect(parseReading('12.480')).toBeNull()
    expect(parseReading('1,25')).toBeNull()
    expect(parseReading('abc')).toBeNull()
    expect(parseReading('10000000')).toBeNull()
  })
})

describe('readMachineDraft', () => {
  it('accepts a machine whose plans start today', () => {
    expect(readMachineDraft(draft({ name: '  Cont9 ' }), [BOTH, DAYS], NOW)).toEqual({
      ok: true,
      value: {
        sectorId: 's',
        areaId: 'a',
        templateId: 't',
        name: 'Cont9',
        hours: 12480,
        starts: [],
      },
    })
  })

  it('points at the first field in error, in panel order', () => {
    expect(readMachineDraft(draft({ areaId: '', name: '' }), [BOTH], NOW)).toMatchObject({
      field: 'area',
      error: 'areaRequired',
    })
    expect(readMachineDraft(draft({ name: ' ' }), [BOTH], NOW)).toMatchObject({
      field: 'name',
      error: 'nameRequired',
    })
    expect(readMachineDraft(draft({ name: 'x'.repeat(41) }), [BOTH], NOW)).toMatchObject({
      error: 'nameTooLong',
    })
    expect(readMachineDraft(draft({ templateId: '' }), [BOTH], NOW)).toMatchObject({
      field: 'template',
    })
  })

  it('needs the counter only when a plan runs on hours', () => {
    expect(readMachineDraft(draft({ hours: '' }), [BOTH], NOW)).toMatchObject({
      field: 'hours',
      error: 'hoursRequired',
    })
    expect(readMachineDraft(draft({ hours: '' }), [DAYS], NOW)).toMatchObject({
      ok: true,
      value: { hours: null },
    })
    expect(readMachineDraft(draft({ hours: '12.480' }), [DAYS], NOW)).toMatchObject({
      error: 'hoursInvalid',
    })
  })

  it('asks each plan for its last maintenance when the plans do not start today', () => {
    const off = { startToday: false }
    expect(readMachineDraft(draft(off), [BOTH, DAYS], NOW)).toMatchObject({
      field: 'date:p-both',
      error: 'startDateRequired',
    })
    expect(
      readMachineDraft(
        draft({ ...off, starts: { 'p-both': { date: '2026-12-12', hours: '' } } }),
        [BOTH],
        NOW,
      ),
    ).toMatchObject({ field: 'date:p-both', error: 'startDateFuture' })
    expect(
      readMachineDraft(
        draft({ ...off, starts: { 'p-both': { date: '2026-12-01', hours: '' } } }),
        [BOTH],
        NOW,
      ),
    ).toMatchObject({ field: 'hours:p-both', error: 'startHoursRequired' })
    expect(
      readMachineDraft(
        draft({ ...off, starts: { 'p-both': { date: '2026-12-01', hours: '13 000' } } }),
        [BOTH],
        NOW,
      ),
    ).toMatchObject({ field: 'hours:p-both', error: 'startHoursAbove' })
    expect(
      readMachineDraft(
        draft({
          ...off,
          starts: {
            'p-both': { date: '2026-12-01', hours: '12 000' },
            'p-days': { date: '2026-11-20', hours: '' },
          },
        }),
        [BOTH, DAYS],
        NOW,
      ),
    ).toMatchObject({
      ok: true,
      value: {
        starts: [
          { planId: 'p-both', lastDate: '2026-12-01', lastHours: 12000 },
          { planId: 'p-days', lastDate: '2026-11-20', lastHours: null },
        ],
      },
    })
  })

  it('refuses a date that does not exist', () => {
    expect(
      readMachineDraft(
        draft({ startToday: false, starts: { 'p-days': { date: '2026-02-30', hours: '' } } }),
        [DAYS],
        NOW,
      ),
    ).toMatchObject({ error: 'startDateRequired' })
  })
})

describe('firstDue', () => {
  it('runs from today and the starting counter (Figma TL-07: 13 980 h)', () => {
    const due = firstDue(BOTH, draft(), NOW)
    expect(due.dueHours).toBe(13980)
    // 11 Dec + 90 days = 11 Mar 2027, 00:00 Lisbon (UTC+0 in winter).
    expect(due.dueAt?.toISOString()).toBe('2027-03-11T00:00:00.000Z')
  })

  it('runs from the last maintenance when given', () => {
    const due = firstDue(
      BOTH,
      draft({ startToday: false, starts: { 'p-both': { date: '2026-12-01', hours: '12 000' } } }),
      NOW,
    )
    expect(due.dueAt?.toISOString()).toBe('2027-03-01T00:00:00.000Z')
    expect(due.dueHours).toBe(13500)
  })

  it('leaves out what cannot be worked out yet', () => {
    expect(firstDue(BOTH, draft({ hours: '' }), NOW).dueHours).toBeNull()
    expect(firstDue(DAYS, draft({ startToday: false }), NOW)).toEqual({
      dueAt: null,
      dueHours: null,
    })
  })
})
