import 'server-only'

import { cycleProgress } from '@inotool/domain'

import { getCurrentPerson, initialsOf } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import { getFloor, toHealth } from './queries'
import type {
  ArchivedMachine,
  AreaMachine,
  Assignee,
  FloorMachine,
  MachineDetail,
  MachinePlan,
  ModelMachineRow,
  PlanTask,
} from './types'

/**
 * Machines of one area and one machine's panel (#64), read with the person's own session.
 * Machines, health, plans and hour readings are readable by everyone active; tasks only by the
 * Team Lead, Consulta, and a técnico for their own tasks or tasks in granted sectors (brief §3).
 * So due dates per plan, the assignee and the last maintenance appear only where the reader may
 * see the tasks; health and the nearest day-based deadline come from `machine_health` for all.
 */

const OPEN = ['scheduled', 'due_soon', 'due', 'overdue'] as const
type OpenStatus = (typeof OPEN)[number]

function isOpen(status: string): status is OpenStatus {
  return (OPEN as readonly string[]).includes(status)
}

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>

/** Latest reading per machine, newest first per machine. */
async function latestReadings(supabase: Supabase, machineIds: readonly string[]) {
  const latest = new Map<string, { reading: number; readAt: string }>()
  if (machineIds.length === 0) return latest
  const { data } = await supabase
    .from('hour_readings')
    .select('machine_id, reading, read_at')
    .in('machine_id', [...machineIds])
    // Readings from a voided log don't count (#112).
    .is('voided_at', null)
    .order('read_at', { ascending: false })
  for (const row of data ?? []) {
    if (!latest.has(row.machine_id)) {
      latest.set(row.machine_id, { reading: row.reading, readAt: row.read_at })
    }
  }
  return latest
}

/** Names the reader may see; an id left out means «assigned, name hidden». */
async function assigneeNames(supabase: Supabase, ids: readonly string[]) {
  if (ids.length === 0) return new Map<string, string>()
  const { data } = await supabase
    .from('profiles')
    .select('id, full_name')
    .in('id', [...ids])
  return new Map((data ?? []).map((row) => [row.id, row.full_name]))
}

function assigneeOf(id: string | null, names: ReadonlyMap<string, string>): Assignee {
  if (!id) return { kind: 'none' }
  const name = names.get(id)
  return name ? { kind: 'person', name, initials: initialsOf(name) } : { kind: 'hidden' }
}

type TaskRow = {
  machine_id: string
  plan_id: string
  status: string
  due_at: string | null
  due_hours: number | null
  cycle_start_at: string
  cycle_start_hours: number | null
  assigned_to: string | null
  closed_at: string | null
}

const TASK_COLUMNS =
  'machine_id, plan_id, status, due_at, due_hours, cycle_start_at, cycle_start_hours, assigned_to, closed_at'

/** The open task that comes due first: by date, then by hours. */
function nearest(tasks: readonly TaskRow[]): TaskRow | undefined {
  return [...tasks].sort((a, b) => {
    if (a.due_at && b.due_at) return a.due_at.localeCompare(b.due_at)
    if (a.due_at) return -1
    if (b.due_at) return 1
    return (a.due_hours ?? Infinity) - (b.due_hours ?? Infinity)
  })[0]
}

function lastDone(tasks: readonly TaskRow[]): string | null {
  return (
    tasks
      .filter((task) => task.status === 'done' && task.closed_at)
      .map((task) => task.closed_at ?? '')
      .sort()
      .at(-1) ?? null
  )
}

/**
 * The machines of one area in one sector, in order (Figma T-01 62:114). Null when the sector
 * doesn't have that area, so the page can 404.
 */
export async function getAreaMachines(
  sectorId: string,
  areaId: string,
): Promise<AreaMachine[] | null> {
  const { sectors } = await getFloor()
  const area = sectors
    .find((sector) => sector.id === sectorId)
    ?.areas.find((candidate) => candidate.id === areaId)
  if (!area) return null
  return withTasks(area.machines)
}

/**
 * The machines of one model across the floor, in floor order: sector, then area, then position
 * (the Máquinas tab of TL-05 / TL-07, #62).
 */
export async function getModelMachines(templateId: string): Promise<ModelMachineRow[]> {
  const { sectors } = await getFloor()
  const placed = sectors.flatMap((sector) =>
    sector.areas.flatMap((area) =>
      area.machines
        .filter((machine) => machine.templateId === templateId)
        .map((machine) => ({
          machine,
          areaCode: area.shortCode,
          sectorId: sector.id,
          areaId: area.id,
        })),
    ),
  )
  const rows = await withTasks(placed.map((entry) => entry.machine))
  return rows.map((row, index) => {
    const place = placed[index]
    return {
      ...row,
      areaCode: place?.areaCode ?? '',
      sectorId: place?.sectorId ?? '',
      areaId: place?.areaId ?? '',
    }
  })
}

/** Adds what comes from tasks the reader may see: last maintenance, hours left, assignee. */
async function withTasks(machines: readonly FloorMachine[]): Promise<AreaMachine[]> {
  const ids = machines.map((machine) => machine.id)
  if (ids.length === 0) return []

  const supabase = await createSupabaseServerClient()
  const { data } = await supabase.from('tasks').select(TASK_COLUMNS).in('machine_id', ids)
  const tasks: TaskRow[] = data ?? []
  const open = tasks.filter((task) => isOpen(task.status))
  const withHours = [
    ...new Set(open.filter((task) => task.due_hours !== null).map((t) => t.machine_id)),
  ]
  const [hours, names] = await Promise.all([
    latestReadings(supabase, withHours),
    assigneeNames(supabase, [
      ...new Set(open.flatMap((task) => (task.assigned_to ? [task.assigned_to] : []))),
    ]),
  ])

  return machines.map((machine) => {
    const mine = tasks.filter((task) => task.machine_id === machine.id)
    const mineOpen = mine.filter((task) => isOpen(task.status))
    const current = hours.get(machine.id)?.reading
    const hoursLeft =
      current === undefined
        ? null
        : mineOpen.reduce<number | null>((least, task) => {
            if (task.due_hours === null) return least
            const left = task.due_hours - current
            return least === null ? left : Math.min(least, left)
          }, null)
    return {
      ...machine,
      lastDoneAt: lastDone(mine),
      hoursLeft,
      assignee: assigneeOf(nearest(mineOpen)?.assigned_to ?? null, names),
    }
  })
}

/** One machine for its panel (#64), or null when it doesn't exist or is inactive. */
export async function getMachineDetail(machineId: string): Promise<MachineDetail | null> {
  const supabase = await createSupabaseServerClient()
  const [me, machineResult, healthResult, tasksResult, readings] = await Promise.all([
    getCurrentPerson(),
    supabase
      .from('machines')
      .select(
        'id, name, sector_id, working_area_id, template_id, sectors (name), working_areas (name, short_code), machine_templates!machines_template_in_sector_fkey (model_name)',
      )
      .eq('id', machineId)
      .eq('is_active', true)
      .maybeSingle(),
    supabase.rpc('machine_health', { p_machine_ids: [machineId] }),
    supabase.from('tasks').select(TASK_COLUMNS).eq('machine_id', machineId),
    latestReadings(supabase, [machineId]),
  ])
  const machine = machineResult.data
  if (!me || !machine) return null

  const [plansResult, accessResult] = await Promise.all([
    supabase
      .from('plans')
      .select('id, name, interval_days, interval_hours')
      .eq('template_id', machine.template_id)
      .eq('is_active', true)
      .order('position')
      .order('name'),
    me.role === 'tecnico'
      ? supabase.from('sector_access').select('sector_id').eq('sector_id', machine.sector_id)
      : Promise.resolve({ data: [] }),
  ])

  const tasks: TaskRow[] = tasksResult.data ?? []
  const open = tasks.filter((task) => isOpen(task.status))
  const currentHours = readings.get(machineId) ?? null
  const hasAccess = (accessResult.data ?? []).length > 0
  const assignedToMe = open.some((task) => task.assigned_to === me.id)
  const tasksVisible = me.role !== 'tecnico' || hasAccess
  const names = await assigneeNames(supabase, [
    ...new Set(open.flatMap((task) => (task.assigned_to ? [task.assigned_to] : []))),
  ])
  const now = new Date()

  const plans: MachinePlan[] = (plansResult.data ?? []).map((plan) => {
    const row = open.find((task) => task.plan_id === plan.id)
    const task: PlanTask | null =
      row && isOpen(row.status)
        ? {
            status: row.status,
            dueAt: row.due_at,
            dueHours: row.due_hours,
            progress: cycleProgress({
              now,
              cycleStartAt: new Date(row.cycle_start_at),
              dueAt: row.due_at ? new Date(row.due_at) : null,
              cycleStartHours: row.cycle_start_hours,
              dueHours: row.due_hours,
              currentHours: currentHours?.reading ?? null,
            }),
          }
        : null
    return {
      id: plan.id,
      name: plan.name,
      intervalDays: plan.interval_days,
      intervalHours: plan.interval_hours,
      task,
    }
  })

  const health = healthResult.data?.[0]
  const { data: canDelete } =
    me.role === 'team_lead'
      ? await supabase.rpc('can_delete_machine', { p_machine_id: machine.id })
      : { data: false }
  return {
    id: machine.id,
    name: machine.name,
    areaId: machine.working_area_id,
    areaCode: machine.working_areas.short_code,
    areaName: machine.working_areas.name,
    sectorId: machine.sector_id,
    sectorName: machine.sectors.name,
    templateId: machine.template_id,
    model: machine.machine_templates.model_name,
    health: toHealth(health?.health),
    nextDueAt: health?.next_due_at ?? null,
    lastDoneAt: lastDone(tasks),
    currentHours,
    plans,
    tasksVisible,
    assignee: assigneeOf(nearest(open)?.assigned_to ?? null, names),
    canRecordHours:
      me.role === 'team_lead' || (me.role === 'tecnico' && (hasAccess || assignedToMe)),
    openTasks: open.length,
    canDelete: canDelete === true,
  }
}

/**
 * A sector's archived machines, newest first (#80), for the Team Lead's «Máquinas arquivadas»
 * list. Machines are readable by everyone active; the archiver's name only by the Team Lead.
 */
export async function getArchivedMachines(sectorId: string): Promise<ArchivedMachine[]> {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase
    .from('machines')
    .select(
      'id, name, archived_at, archived_by, working_areas (short_code), machine_templates!machines_template_in_sector_fkey (model_name)',
    )
    .eq('sector_id', sectorId)
    .eq('is_active', false)
    .order('archived_at', { ascending: false })
  const rows = data ?? []
  const names = await assigneeNames(supabase, [
    ...new Set(rows.flatMap((row) => (row.archived_by ? [row.archived_by] : []))),
  ])
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    areaCode: row.working_areas.short_code,
    model: row.machine_templates.model_name,
    archivedAt: row.archived_at ?? '',
    archivedBy: row.archived_by ? (names.get(row.archived_by) ?? null) : null,
  }))
}
