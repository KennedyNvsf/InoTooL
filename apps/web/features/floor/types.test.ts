import { describe, expect, it } from 'vitest'

import {
  floorEditParam,
  floorTotals,
  healthCounts,
  isUuid,
  machineLabel,
  planHealth,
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

const extra = { templateId: 't-lam', model: 'Laminador · Rieter', nextDueAt: null }

const laminadores = sector('lam', [
  {
    ...f1,
    machines: [
      { id: 'm1', name: 'Lam1', health: 'ok', ...extra },
      { id: 'm2', name: 'Lam2', health: 'overdue', ...extra },
    ],
  },
  { ...f2, machines: [{ id: 'm3', name: 'Lam1', health: 'due_soon', ...extra }] },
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
    expect(readFloorEdit('plan:0f8fad5b-d9cb-469f-a165-70867728950e')).toBeNull()
    expect(readFloorEdit('machine:not-a-uuid')).toBeNull()
  })

  it('reads «Editar máquina» (#80)', () => {
    expect(readFloorEdit('machine:0f8fad5b-d9cb-469f-a165-70867728950e')).toEqual({
      kind: 'machine',
      id: '0f8fad5b-d9cb-469f-a165-70867728950e',
    })
  })
})

describe('machine labels and plan health', () => {
  it('puts the area code before the name', () => {
    expect(machineLabel('F1', 'Lam3')).toBe('F1 · Lam3')
  })

  it('maps a plan task to health, and no task to «Sem plano»', () => {
    const task = { dueAt: null, dueHours: null, progress: null }
    expect(planHealth(null)).toBe('no_plan')
    expect(planHealth({ ...task, status: 'scheduled' })).toBe('ok')
    expect(planHealth({ ...task, status: 'due' })).toBe('due_soon')
    expect(planHealth({ ...task, status: 'due_soon' })).toBe('due_soon')
    expect(planHealth({ ...task, status: 'overdue' })).toBe('overdue')
  })

  it('checks ids before they reach a query', () => {
    expect(isUuid('00000000-0000-4000-8000-000000004001')).toBe(true)
    expect(isUuid('lam-f1-lam3')).toBe(false)
    expect(isUuid(null)).toBe(false)
  })
})
