import type { HealthState } from '@inotool/domain'

/**
 * The floor as the Setores screens show it (TL-08 / TL-09, #59): sectors in order, each with
 * its linked areas in order and the machines in them with their health.
 */

export type FloorMachine = { id: string; name: string; health: HealthState }

export type FloorArea = {
  id: string
  name: string
  shortCode: string
  machines: FloorMachine[]
}

export type FloorSector = {
  id: string
  name: string
  createdAt: string
  createdBy: string | null
  /** Model names of the sector's machine templates. */
  models: string[]
  areas: FloorArea[]
}

/** Every working area on the floor, linked or not (the «Adicionar área» panel offers them). */
export type WorkingArea = { id: string; name: string; shortCode: string }

export const HEALTH_ORDER: readonly HealthState[] = ['ok', 'due_soon', 'overdue', 'no_plan']

export function sectorMachines(sector: FloorSector): FloorMachine[] {
  return sector.areas.flatMap((area) => area.machines)
}

/** How many machines are in each health state, in the order the legend shows them. */
export function healthCounts(machines: readonly FloorMachine[]): Record<HealthState, number> {
  const counts: Record<HealthState, number> = { ok: 0, due_soon: 0, overdue: 0, no_plan: 0 }
  for (const machine of machines) counts[machine.health] += 1
  return counts
}

/**
 * «3 setores · 5 áreas · 30 máquinas» (Figma 161:2915): an area counts once per sector that has
 * it, as the cards list it (Fiação 1 in Laminadores and in Contínuos is two).
 */
export function floorTotals(sectors: readonly FloorSector[]) {
  return {
    sectors: sectors.length,
    areas: sectors.reduce((sum, sector) => sum + sector.areas.length, 0),
    machines: sectors.reduce((sum, sector) => sum + sectorMachines(sector).length, 0),
  }
}

/** Short codes: letters and digits, up to 8, shown upper case before machine names («F1 · Lam1»). */
export const SHORT_CODE_PATTERN = /^[0-9A-Za-z]{1,8}$/

/** The `edit` URL parameter: which management panel is open. */
export type FloorEdit =
  | { kind: 'new-sector' }
  | { kind: 'new-area' }
  | { kind: 'sector'; id: string }
  | { kind: 'area'; id: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function readFloorEdit(value: string | null): FloorEdit | null {
  if (value === 'new-sector' || value === 'new-area') return { kind: value }
  const [kind, id] = (value ?? '').split(':')
  if ((kind === 'sector' || kind === 'area') && id && UUID.test(id)) return { kind, id }
  return null
}

export function floorEditParam(edit: FloorEdit): string {
  return edit.kind === 'new-sector' || edit.kind === 'new-area'
    ? edit.kind
    : `${edit.kind}:${edit.id}`
}
