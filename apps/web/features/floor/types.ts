import type { HealthState } from '@inotool/domain'

/**
 * The floor as the Setores screens show it (TL-08 / TL-09, #59): sectors in order, each with
 * its linked areas in order and the machines in them with their health.
 */

export type FloorMachine = {
  id: string
  name: string
  health: HealthState
  templateId: string
  /** Model name of the machine's template, «Contínuo · Rieter». */
  model: string
  /** Nearest day-based deadline of its open tasks (`machine_health`, readable by everyone). */
  nextDueAt: string | null
}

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
  /** «Editar máquina» (#80). */
  | { kind: 'machine'; id: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID.test(value)
}

export function readFloorEdit(value: string | null): FloorEdit | null {
  if (value === 'new-sector' || value === 'new-area') return { kind: value }
  const [kind, id] = (value ?? '').split(':')
  if ((kind === 'sector' || kind === 'area' || kind === 'machine') && id && UUID.test(id)) {
    return { kind, id }
  }
  return null
}

export function floorEditParam(edit: FloorEdit): string {
  return edit.kind === 'new-sector' || edit.kind === 'new-area'
    ? edit.kind
    : `${edit.kind}:${edit.id}`
}

/** Who a task is assigned to, as far as the reader may know (profiles are own + Team Lead). */
export type Assignee =
  | { kind: 'none' }
  | { kind: 'person'; name: string; initials: string }
  /** Assigned, but the reader may not read the person's profile. */
  | { kind: 'hidden' }

/** A machine row in an area list (Figma Machine row 20:118). */
export type AreaMachine = FloorMachine & {
  /** Last finished maintenance the reader may see; none until logs exist (M4). */
  lastDoneAt: string | null
  /** Hours left on the nearest hour-based deadline among the tasks the reader may see. */
  hoursLeft: number | null
  assignee: Assignee
}

/** A machine on a model's Máquinas tab (TL-07): the area code and where its panel opens. */
export type ModelMachineRow = AreaMachine & { areaCode: string; sectorId: string; areaId: string }

/** The open task of one plan, when the reader may see it (tasks RLS, brief §3). */
export type PlanTask = {
  status: 'scheduled' | 'due_soon' | 'due' | 'overdue'
  dueAt: string | null
  dueHours: number | null
  /** 0–1 for the plan bar; null when nothing can be measured yet. */
  progress: number | null
}

export type MachinePlan = {
  id: string
  name: string
  intervalDays: number | null
  intervalHours: number | null
  task: PlanTask | null
}

/** Everything the machine panel shows (#64). */
export type MachineDetail = {
  id: string
  name: string
  areaId: string
  areaCode: string
  areaName: string
  sectorId: string
  sectorName: string
  templateId: string
  model: string
  health: HealthState
  nextDueAt: string | null
  lastDoneAt: string | null
  currentHours: { reading: number; readAt: string } | null
  plans: MachinePlan[]
  /** False for a técnico outside the machine's sectors: tasks, and so due dates, are hidden. */
  tasksVisible: boolean
  assignee: Assignee
  /** Mirrors `record_hours_reading`: Team Lead; técnico with sector access or an assigned task. */
  canRecordHours: boolean
  /** Open tasks archiving would cancel (all of them, for the Team Lead). */
  openTasks: number
  /** `can_delete_machine`: Team Lead and no maintenance done yet (#79). */
  canDelete: boolean
}

/** A machine in a sector's «Máquinas arquivadas» list (#80). */
export type ArchivedMachine = {
  id: string
  name: string
  areaCode: string
  model: string
  archivedAt: string
  archivedBy: string | null
}

/** Sectors and their areas only, for the top-bar switcher on every page. */
export type FloorNavSector = {
  id: string
  name: string
  areas: { id: string; name: string; shortCode: string }[]
}

/** Open task statuses as machine health (worst first decides the badge). */
export function planHealth(task: PlanTask | null): HealthState {
  if (!task) return 'no_plan'
  if (task.status === 'overdue') return 'overdue'
  if (task.status === 'due' || task.status === 'due_soon') return 'due_soon'
  return 'ok'
}

/** «F1 · Lam3»: machine names repeat across areas, so the code always goes first. */
export function machineLabel(areaCode: string, name: string): string {
  return `${areaCode} · ${name}`
}
