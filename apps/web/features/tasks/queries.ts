import 'server-only'

import { cache } from 'react'

import { initialsOf, type CurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import type { Assignee } from '@/features/floor/types'

import {
  bySoonest,
  isForToday,
  weekStart,
  type MyTask,
  type MyTasks,
  type OpenTaskStatus,
} from './types'

const OPEN: readonly OpenTaskStatus[] = ['scheduled', 'due_soon', 'due', 'overdue']
/** «No setor …» shows only what needs doing soon, not every cycle in the sector. */
const SECTOR_STATUSES: readonly OpenTaskStatus[] = ['due_soon', 'due', 'overdue']

function isOpen(status: string): status is OpenTaskStatus {
  return (OPEN as readonly string[]).includes(status)
}

/**
 * «As minhas tarefas» (#89), read with the person's own session: RLS gives a técnico their own
 * tasks and tasks in granted sectors (brief §3), so the query asks for open tasks and the
 * grouping happens here. Profiles are readable only by their owner and the Team Lead, so
 * someone else's name on a técnico's screen shows as «Atribuída» (hidden). Cached per request:
 * the layout (sidebar counts) and the page share one read.
 */
export const getMyTasks = cache(async (me: CurrentPerson): Promise<MyTasks> => {
  const supabase = await createSupabaseServerClient()
  const now = new Date()
  const [tasksResult, accessResult, doneResult] = await Promise.all([
    supabase
      .from('tasks')
      .select('id, status, due_at, due_hours, assigned_to, machine_id, plan_id')
      .in('status', [...OPEN]),
    me.role === 'tecnico'
      ? supabase.from('sector_access').select('sector_id').eq('profile_id', me.id)
      : Promise.resolve({ data: [] as { sector_id: string }[] }),
    supabase
      .from('maintenance_logs')
      .select('id, machine_id, plan_id, recorded_at')
      .eq('author_id', me.id)
      .eq('is_extra', false)
      .is('voided_at', null)
      .gte('recorded_at', `${weekStart(now)}T00:00:00Z`)
      .order('recorded_at', { ascending: false }),
  ])
  const tasks = (tasksResult.data ?? []).filter((row) => isOpen(row.status))
  const accessIds = new Set((accessResult.data ?? []).map((row) => row.sector_id))
  const done = doneResult.data ?? []

  const machineIds = [
    ...new Set([...tasks.map((t) => t.machine_id), ...done.map((d) => d.machine_id)]),
  ]
  const planIds = [...new Set([...tasks.map((t) => t.plan_id), ...done.map((d) => d.plan_id)])]
  const [machines, plans, areas, sectors, readings] = await Promise.all([
    machineIds.length > 0
      ? supabase
          .from('machines')
          .select('id, name, sector_id, working_area_id, is_active')
          .in('id', machineIds)
      : Promise.resolve({ data: [] }),
    planIds.length > 0
      ? supabase.from('plans').select('id, name, interval_days, interval_hours').in('id', planIds)
      : Promise.resolve({ data: [] }),
    supabase.from('working_areas').select('id, short_code'),
    supabase.from('sectors').select('id, name, position').order('position'),
    machineIds.length > 0
      ? supabase
          .from('hour_readings')
          .select('machine_id, reading, read_at')
          .in('machine_id', machineIds)
          // Readings from a voided log don't count (#112).
          .is('voided_at', null)
          .order('read_at', { ascending: false })
      : Promise.resolve({ data: [] }),
  ])
  const machineById = new Map((machines.data ?? []).map((row) => [row.id, row]))
  const planById = new Map((plans.data ?? []).map((row) => [row.id, row]))
  const areaCode = new Map((areas.data ?? []).map((row) => [row.id, row.short_code]))
  const sectorName = new Map((sectors.data ?? []).map((row) => [row.id, row.name]))
  const hours = new Map<string, number>()
  for (const row of readings.data ?? []) {
    if (!hours.has(row.machine_id)) hours.set(row.machine_id, row.reading)
  }

  const others = [
    ...new Set(
      tasks.flatMap((t) => (t.assigned_to && t.assigned_to !== me.id ? [t.assigned_to] : [])),
    ),
  ]
  const { data: people } =
    others.length > 0
      ? await supabase.from('profiles').select('id, full_name').in('id', others)
      : { data: [] }
  const nameOf = new Map((people ?? []).map((row) => [row.id, row.full_name]))

  const label = (machineId: string) => {
    const machine = machineById.get(machineId)
    return machine ? `${areaCode.get(machine.working_area_id) ?? ''} · ${machine.name}` : ''
  }
  const assigneeOf = (id: string | null): Assignee => {
    if (!id) return { kind: 'none' }
    if (id === me.id) return { kind: 'person', name: me.fullName, initials: me.initials }
    const name = nameOf.get(id)
    return name ? { kind: 'person', name, initials: initialsOf(name) } : { kind: 'hidden' }
  }

  const rows: MyTask[] = tasks.flatMap((task) => {
    const machine = machineById.get(task.machine_id)
    const plan = planById.get(task.plan_id)
    if (!machine?.is_active || !plan || !isOpen(task.status)) return []
    const current = hours.get(task.machine_id)
    return [
      {
        id: task.id,
        status: task.status,
        title: plan.name,
        intervalDays: plan.interval_days,
        intervalHours: plan.interval_hours,
        machineId: machine.id,
        machineLabel: label(machine.id),
        sectorId: machine.sector_id,
        sectorName: sectorName.get(machine.sector_id) ?? '',
        areaId: machine.working_area_id,
        dueAt: task.due_at,
        hoursLeft:
          task.due_hours !== null && current !== undefined ? task.due_hours - current : null,
        assignee: assigneeOf(task.assigned_to),
        assignedToMe: task.assigned_to === me.id,
      },
    ]
  })

  const mine = rows.filter((row) => row.assignedToMe).sort(bySoonest)
  const inSectors = rows
    .filter(
      (row) =>
        !row.assignedToMe && accessIds.has(row.sectorId) && SECTOR_STATUSES.includes(row.status),
    )
    .sort(bySoonest)

  const machineCount = new Map<string, number>()
  if (accessIds.size > 0) {
    const { data: sectorMachines } = await supabase
      .from('machines')
      .select('sector_id')
      .eq('is_active', true)
      .in('sector_id', [...accessIds])
    for (const row of sectorMachines ?? []) {
      machineCount.set(row.sector_id, (machineCount.get(row.sector_id) ?? 0) + 1)
    }
  }

  const accessSectors = (sectors.data ?? []).filter((sector) => accessIds.has(sector.id))
  return {
    today: mine.filter((row) => isForToday(row, now)),
    upcoming: mine.filter((row) => !isForToday(row, now)),
    sectors: accessSectors.flatMap((sector) => {
      const sectorTasks = inSectors.filter((row) => row.sectorId === sector.id)
      return sectorTasks.length > 0
        ? [{ id: sector.id, name: sector.name, tasks: sectorTasks }]
        : []
    }),
    doneThisWeek: done.map((log) => ({
      logId: log.id,
      title: planById.get(log.plan_id)?.name ?? '',
      machineLabel: label(log.machine_id),
      recordedAt: log.recorded_at,
    })),
    access: accessSectors.map((sector) => ({
      id: sector.id,
      name: sector.name,
      machines: machineCount.get(sector.id) ?? 0,
    })),
  }
})
