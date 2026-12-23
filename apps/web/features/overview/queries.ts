import 'server-only'

import { cache } from 'react'

import type { Assignee } from '@/features/floor/types'
import type { MyTask, OpenTaskStatus } from '@/features/tasks/types'
import { initialsOf, type CurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import { ATTENTION_STATUSES, byUrgency, latestActivity, type Activity } from './types'

const OPEN: readonly OpenTaskStatus[] = ['scheduled', 'due_soon', 'due', 'overdue']

function isOpen(status: string): status is OpenTaskStatus {
  return (OPEN as readonly string[]).includes(status)
}

type Lookups = {
  label: (machineId: string) => string
  planName: (planId: string) => string
  nameOf: (personId: string | null) => string
}

/** Machine labels («F1 · Lam3»), plan names and people's names for a set of ids. */
async function lookups(
  machineIds: string[],
  planIds: string[],
  people: string[],
): Promise<Lookups> {
  const supabase = await createSupabaseServerClient()
  const [machines, plans, areas, profiles] = await Promise.all([
    machineIds.length > 0
      ? supabase.from('machines').select('id, name, working_area_id').in('id', machineIds)
      : Promise.resolve({ data: [] }),
    planIds.length > 0
      ? supabase.from('plans').select('id, name').in('id', planIds)
      : Promise.resolve({ data: [] }),
    supabase.from('working_areas').select('id, short_code'),
    people.length > 0
      ? supabase.from('profiles').select('id, full_name').in('id', people)
      : Promise.resolve({ data: [] }),
  ])
  const areaCode = new Map((areas.data ?? []).map((row) => [row.id, row.short_code]))
  const machineById = new Map((machines.data ?? []).map((row) => [row.id, row]))
  const planById = new Map((plans.data ?? []).map((row) => [row.id, row.name]))
  const personById = new Map((profiles.data ?? []).map((row) => [row.id, row.full_name]))
  return {
    label: (id) => {
      const machine = machineById.get(id)
      return machine ? `${areaCode.get(machine.working_area_id) ?? ''} · ${machine.name}` : ''
    },
    planName: (id) => planById.get(id) ?? '',
    nameOf: (id) => (id ? (personById.get(id) ?? '') : ''),
  }
}

/**
 * «Requer atenção» (TL-01, #113): open tasks on active machines, by urgency. By default overdue,
 * due and due soon; `all` lists every open task (the old «Tarefas» page, folded in here). Read with
 * the Team Lead's own session (RLS: every task).
 */
export const getOverviewTasks = cache(
  async (me: CurrentPerson, scope: 'attention' | 'all'): Promise<MyTask[]> => {
    const supabase = await createSupabaseServerClient()
    const { data: tasks } = await supabase
      .from('tasks')
      .select('id, status, due_at, due_hours, assigned_to, machine_id, plan_id')
      .in('status', [...(scope === 'all' ? OPEN : ATTENTION_STATUSES)])
    const open = (tasks ?? []).filter((row) => isOpen(row.status))
    if (open.length === 0) return []

    const machineIds = [...new Set(open.map((row) => row.machine_id))]
    const planIds = [...new Set(open.map((row) => row.plan_id))]
    const [machines, plans, areas, sectors, readings, people] = await Promise.all([
      supabase
        .from('machines')
        .select('id, name, sector_id, working_area_id, is_active')
        .in('id', machineIds),
      supabase.from('plans').select('id, name, interval_days, interval_hours').in('id', planIds),
      supabase.from('working_areas').select('id, short_code'),
      supabase.from('sectors').select('id, name'),
      supabase
        .from('hour_readings')
        .select('machine_id, reading, read_at')
        .in('machine_id', machineIds)
        // Readings from a voided log don't count (#112).
        .is('voided_at', null)
        .order('read_at', { ascending: false }),
      supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', [...new Set(open.flatMap((row) => (row.assigned_to ? [row.assigned_to] : [])))]),
    ])
    const machineById = new Map((machines.data ?? []).map((row) => [row.id, row]))
    const planById = new Map((plans.data ?? []).map((row) => [row.id, row]))
    const areaCode = new Map((areas.data ?? []).map((row) => [row.id, row.short_code]))
    const sectorName = new Map((sectors.data ?? []).map((row) => [row.id, row.name]))
    const nameOf = new Map((people.data ?? []).map((row) => [row.id, row.full_name]))
    const hours = new Map<string, number>()
    for (const row of readings.data ?? []) {
      if (!hours.has(row.machine_id)) hours.set(row.machine_id, row.reading)
    }
    const assigneeOf = (id: string | null): Assignee => {
      if (!id) return { kind: 'none' }
      const name = id === me.id ? me.fullName : nameOf.get(id)
      return name ? { kind: 'person', name, initials: initialsOf(name) } : { kind: 'hidden' }
    }

    return open
      .flatMap((task): MyTask[] => {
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
            machineLabel: `${areaCode.get(machine.working_area_id) ?? ''} · ${machine.name}`,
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
      .sort(byUrgency)
  },
)

/**
 * «Atividade recente» (TL-01): the latest logs, notes, assignments and standalone hours readings,
 * newest first. Each source is read to the same limit, then merged.
 */
export const getRecentActivity = cache(async (limit = 6): Promise<Activity[]> => {
  const supabase = await createSupabaseServerClient()
  const [logs, notes, assignments, readings] = await Promise.all([
    supabase
      .from('maintenance_logs')
      .select('author_id, machine_id, plan_id, received_at, voided_at')
      .order('received_at', { ascending: false })
      .limit(limit),
    supabase
      .from('machine_notes')
      .select('author_id, machine_id, body, created_at')
      .order('created_at', { ascending: false })
      .limit(limit),
    supabase
      .from('tasks')
      .select('assigned_by, assigned_to, machine_id, plan_id, assigned_at')
      .not('assigned_at', 'is', null)
      .not('assigned_by', 'is', null)
      .order('assigned_at', { ascending: false })
      .limit(limit),
    // Standalone readings only: a log's reading shows as the log.
    supabase
      .from('hour_readings')
      .select('recorded_by, machine_id, reading, created_at')
      .is('log_id', null)
      .is('voided_at', null)
      .eq('source', 'manual')
      .order('created_at', { ascending: false })
      .limit(limit),
  ])

  const machineIds = [
    ...(logs.data ?? []).map((row) => row.machine_id),
    ...(notes.data ?? []).map((row) => row.machine_id),
    ...(assignments.data ?? []).map((row) => row.machine_id),
    ...(readings.data ?? []).map((row) => row.machine_id),
  ]
  const planIds = [
    ...(logs.data ?? []).map((row) => row.plan_id),
    ...(assignments.data ?? []).map((row) => row.plan_id),
  ]
  const people = [
    ...(logs.data ?? []).map((row) => row.author_id),
    ...(notes.data ?? []).flatMap((row) => (row.author_id ? [row.author_id] : [])),
    ...(assignments.data ?? []).flatMap((row) =>
      [row.assigned_by, row.assigned_to].filter((id): id is string => id !== null),
    ),
    ...(readings.data ?? []).flatMap((row) => (row.recorded_by ? [row.recorded_by] : [])),
  ]
  const look = await lookups([...new Set(machineIds)], [...new Set(planIds)], [...new Set(people)])

  return latestActivity(
    [
      ...(logs.data ?? []).map((row): Activity => ({
        kind: 'logged',
        at: row.received_at,
        who: look.nameOf(row.author_id),
        task: look.planName(row.plan_id),
        machine: look.label(row.machine_id),
        voided: row.voided_at !== null,
      })),
      ...(notes.data ?? []).map((row): Activity => ({
        kind: 'note',
        at: row.created_at,
        who: look.nameOf(row.author_id),
        machine: look.label(row.machine_id),
        body: row.body,
      })),
      ...(assignments.data ?? []).flatMap((row): Activity[] =>
        row.assigned_at
          ? [
              {
                kind: 'assigned',
                at: row.assigned_at,
                who: look.nameOf(row.assigned_by),
                task: look.planName(row.plan_id),
                machine: look.label(row.machine_id),
                to: look.nameOf(row.assigned_to),
              },
            ]
          : [],
      ),
      ...(readings.data ?? []).map((row): Activity => ({
        kind: 'hours',
        at: row.created_at,
        who: look.nameOf(row.recorded_by),
        machine: look.label(row.machine_id),
        reading: row.reading,
      })),
    ],
    limit,
  )
})
