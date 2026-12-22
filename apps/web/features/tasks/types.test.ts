import { describe, expect, it } from 'vitest'

import { bySoonest, isForToday, readTaskGroup, taskHealth, weekStart, type MyTask } from './types'

const NOW = new Date('2027-01-06T10:00:00Z') // Wednesday

function task(overrides: Partial<MyTask>): MyTask {
  return {
    id: 't',
    status: 'scheduled',
    title: 'Limpeza',
    intervalDays: 30,
    intervalHours: null,
    machineId: 'm',
    machineLabel: 'F1 · Lam1',
    sectorId: 's',
    sectorName: 'Laminadores',
    areaId: 'a',
    dueAt: null,
    hoursLeft: null,
    assignee: { kind: 'none' },
    assignedToMe: true,
    ...overrides,
  }
}

describe('my tasks', () => {
  it('puts due, overdue and due-today tasks under «Para hoje»', () => {
    expect(isForToday(task({ status: 'overdue' }), NOW)).toBe(true)
    expect(isForToday(task({ status: 'due' }), NOW)).toBe(true)
    expect(isForToday(task({ status: 'due_soon', dueAt: '2027-01-06T00:00:00Z' }), NOW)).toBe(true)
    expect(isForToday(task({ status: 'due_soon', dueAt: '2027-01-08T00:00:00Z' }), NOW)).toBe(false)
    expect(isForToday(task({ status: 'scheduled', dueAt: null, hoursLeft: 40 }), NOW)).toBe(false)
  })

  it('orders by date, then hours left, undated last', () => {
    const a = task({ id: 'a', dueAt: '2027-01-08T00:00:00Z' })
    const b = task({ id: 'b', dueAt: '2027-01-07T00:00:00Z' })
    const c = task({ id: 'c', hoursLeft: 10 })
    const d = task({ id: 'd', hoursLeft: 5 })
    expect([a, c, b, d].sort(bySoonest).map((x) => x.id)).toEqual(['b', 'a', 'd', 'c'])
  })

  it('maps statuses to health and reads the group filter', () => {
    expect(taskHealth('overdue')).toBe('overdue')
    expect(taskHealth('due')).toBe('due_soon')
    expect(taskHealth('scheduled')).toBe('ok')
    expect(readTaskGroup('sector')).toBe('sector')
    expect(readTaskGroup('other')).toBeNull()
  })

  it('starts the week on Monday in Lisbon', () => {
    expect(weekStart(NOW)).toBe('2027-01-04')
    expect(weekStart(new Date('2027-01-10T23:30:00Z'))).toBe('2027-01-04')
    expect(weekStart(new Date('2027-01-04T00:30:00Z'))).toBe('2027-01-04')
  })
})
