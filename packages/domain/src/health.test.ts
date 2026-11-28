import { describe, expect, it } from 'vitest'

import { machineHealth } from './health'

describe('machineHealth', () => {
  it('is "no_plan" when the machine has no open task', () => {
    expect(machineHealth([])).toBe('no_plan')
  })

  it('is "ok" when every open task is outside its warning window', () => {
    expect(machineHealth(['scheduled', 'scheduled'])).toBe('ok')
  })

  it('treats due and due-soon tasks as "due_soon"', () => {
    expect(machineHealth(['scheduled', 'due_soon'])).toBe('due_soon')
    expect(machineHealth(['due'])).toBe('due_soon')
  })

  it('takes the worst state: overdue wins over everything', () => {
    expect(machineHealth(['scheduled', 'due_soon', 'overdue', 'due'])).toBe('overdue')
  })
})
