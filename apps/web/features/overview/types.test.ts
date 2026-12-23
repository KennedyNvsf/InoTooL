import { describe, expect, it } from 'vitest'

import type { FloorSector } from '@/features/floor/types'
import type { MyTask } from '@/features/tasks/types'

import { byUrgency, healthCards, latestActivity, readTaskScope, type Activity } from './types'

function task(
  id: string,
  status: MyTask['status'],
  dueAt: string | null,
  hoursLeft: number | null = null,
): MyTask {
  return {
    id,
    status,
    title: id,
    intervalDays: 30,
    intervalHours: null,
    machineId: 'm',
    machineLabel: 'F1 · Lam1',
    sectorId: 's',
    sectorName: 'Laminadores',
    areaId: 'a',
    dueAt,
    hoursLeft,
    assignee: { kind: 'none' },
    assignedToMe: false,
  }
}

describe('byUrgency', () => {
  it('puts overdue first, then due, then due soon, each soonest first', () => {
    const sorted = [
      task('soon-late', 'due_soon', '2026-10-25T00:00:00Z'),
      task('overdue-late', 'overdue', '2026-10-18T00:00:00Z'),
      task('due', 'due', '2026-10-19T00:00:00Z'),
      task('overdue-early', 'overdue', '2026-10-17T00:00:00Z'),
      task('soon-hours', 'due_soon', null, 40),
      task('soon-early', 'due_soon', '2026-10-21T00:00:00Z'),
    ].sort(byUrgency)
    expect(sorted.map((t) => t.id)).toEqual([
      'overdue-early',
      'overdue-late',
      'due',
      'soon-early',
      'soon-late',
      'soon-hours',
    ])
  })
})

describe('readTaskScope', () => {
  it('shows what needs attention unless all is asked for', () => {
    expect(readTaskScope('all')).toBe('all')
    expect(readTaskScope(null)).toBe('attention')
    expect(readTaskScope('nope')).toBe('attention')
  })
})

describe('healthCards', () => {
  const sectors: FloorSector[] = [
    {
      id: 's',
      name: 'Laminadores',
      createdAt: '',
      createdBy: null,
      models: [],
      areas: [
        {
          id: 'f1',
          name: 'Fiação 1',
          shortCode: 'F1',
          machines: [
            { id: '1', name: 'Lam1', health: 'ok', templateId: 't', model: '', nextDueAt: null },
            {
              id: '2',
              name: 'Lam3',
              health: 'overdue',
              templateId: 't',
              model: '',
              nextDueAt: null,
            },
            {
              id: '3',
              name: 'Lam5',
              health: 'no_plan',
              templateId: 't',
              model: '',
              nextDueAt: null,
            },
          ],
        },
        {
          id: 'f2',
          name: 'Fiação 2',
          shortCode: 'F2',
          machines: [
            {
              id: '4',
              name: 'Lam6',
              health: 'overdue',
              templateId: 't',
              model: '',
              nextDueAt: null,
            },
            {
              id: '5',
              name: 'Lam7',
              health: 'overdue',
              templateId: 't',
              model: '',
              nextDueAt: null,
            },
          ],
        },
      ],
    },
  ]

  it('counts machines per health in Figma order and names the first ones', () => {
    expect(healthCards(sectors, 2)).toEqual([
      { health: 'overdue', count: 3, machines: ['F1 · Lam3', 'F2 · Lam6'] },
      { health: 'due_soon', count: 0, machines: [] },
      { health: 'ok', count: 1, machines: ['F1 · Lam1'] },
      { health: 'no_plan', count: 1, machines: ['F1 · Lam5'] },
    ])
  })
})

describe('latestActivity', () => {
  it('keeps the newest first, up to the limit', () => {
    const items: Activity[] = [
      { kind: 'note', at: '2026-10-19T10:00:00Z', who: 'A', machine: 'F1 · Lam3', body: 'x' },
      { kind: 'hours', at: '2026-10-19T12:00:00Z', who: 'R', machine: 'F2 · Lam6', reading: 1960 },
      {
        kind: 'logged',
        at: '2026-10-18T09:00:00Z',
        who: 'J',
        task: 'T',
        machine: 'F1 · Lam2',
        voided: false,
      },
    ]
    expect(latestActivity(items, 2).map((item) => item.kind)).toEqual(['hours', 'note'])
  })
})
