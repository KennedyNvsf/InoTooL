import { describe, expect, it } from 'vitest'

import {
  floorEditParam,
  floorTotals,
  healthCounts,
  readFloorEdit,
  sectorMachines,
  type FloorSector,
} from './types'

const f1 = { id: 'a1', name: 'Fiação 1', shortCode: 'F1' }
const f2 = { id: 'a2', name: 'Fiação 2', shortCode: 'F2' }
const sector = (id: string, areas: FloorSector['areas']): FloorSector => ({
  id,
  name: id,
  createdAt: '2026-12-07T10:00:00Z',
  createdBy: null,
  models: [],
  areas,
})

const laminadores = sector('lam', [
  {
    ...f1,
    machines: [
      { id: 'm1', name: 'Lam1', health: 'ok' },
      { id: 'm2', name: 'Lam2', health: 'overdue' },
    ],
  },
  { ...f2, machines: [{ id: 'm3', name: 'Lam1', health: 'due_soon' }] },
])
const penteadeiras = sector('pent', [{ ...f1, machines: [] }])

describe('floor counts', () => {
  it('counts machines per health state', () => {
    expect(healthCounts(sectorMachines(laminadores))).toEqual({
      ok: 1,
      due_soon: 1,
      overdue: 1,
      no_plan: 0,
    })
  })

  it('counts an area once per sector that has it, as Figma does', () => {
    expect(floorTotals([laminadores, penteadeiras])).toEqual({ sectors: 2, areas: 3, machines: 3 })
  })
})

describe('the edit parameter', () => {
  it('reads the panels and round-trips', () => {
    expect(readFloorEdit('new-sector')).toEqual({ kind: 'new-sector' })
    const edit = readFloorEdit('sector:0f8fad5b-d9cb-469f-a165-70867728950e')
    expect(edit).toEqual({ kind: 'sector', id: '0f8fad5b-d9cb-469f-a165-70867728950e' })
    expect(edit && floorEditParam(edit)).toBe('sector:0f8fad5b-d9cb-469f-a165-70867728950e')
  })

  it('ignores anything else', () => {
    expect(readFloorEdit(null)).toBeNull()
    expect(readFloorEdit('sector:not-a-uuid')).toBeNull()
    expect(readFloorEdit('machine:0f8fad5b-d9cb-469f-a165-70867728950e')).toBeNull()
  })
})
