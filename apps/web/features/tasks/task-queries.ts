import 'server-only'

import { initialsOf, type CurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import type { Assignee } from '@/features/floor/types'

import type { TaskDetail } from './types'

/**
 * One task for its panel (TC-03, #90), read with the person's own session: RLS decides whether
 * they may see it (null otherwise). The guides are the plan's («Ligar aos planos», #63); the last
 * maintenance is the latest log on this machine and plan the reader may see.
 */
export async function getTaskDetail(taskId: string, me: CurrentPerson): Promise<TaskDetail | null> {
  const supabase = await createSupabaseServerClient()
  const { data: task } = await supabase
    .from('tasks')
    .select('id, status, due_at, due_hours, assigned_to, machine_id, plan_id')
    .eq('id', taskId)
    .maybeSingle()
  if (!task) return null

  const [machine, plan, reading, lastLog, links, access] = await Promise.all([
    supabase
      .from('machines')
      .select(
        'id, name, sector_id, working_area_id, template_id, working_areas (short_code), machine_templates!machines_template_in_sector_fkey (model_name)',
      )
      .eq('id', task.machine_id)
      .maybeSingle(),
    supabase
      .from('plans')
      .select('id, name, interval_days, interval_hours')
      .eq('id', task.plan_id)
      .maybeSingle(),
    supabase
      .from('hour_readings')
      .select('reading, read_at')
      .eq('machine_id', task.machine_id)
      // Readings from a voided log don't count (#112).
      .is('voided_at', null)
      .order('read_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('maintenance_logs')
      .select('recorded_at, hours_reading')
      .eq('machine_id', task.machine_id)
      .eq('plan_id', task.plan_id)
      .is('voided_at', null)
      .order('recorded_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from('guide_plans').select('guide_id').eq('plan_id', task.plan_id),
    me.role === 'tecnico'
      ? supabase.from('sector_access').select('sector_id').eq('profile_id', me.id)
      : Promise.resolve({ data: [] as { sector_id: string }[] }),
  ])
  const machineRow = machine.data
  const planRow = plan.data
  if (!machineRow || !planRow) return null

  const guideIds = (links.data ?? []).map((link) => link.guide_id)
  const [guides, version, assigneeRow] = await Promise.all([
    guideIds.length > 0
      ? supabase
          .from('guides')
          .select('id, title, storage_path, file_size, youtube_url')
          .in('id', guideIds)
          .order('title')
      : Promise.resolve({ data: [] }),
    supabase
      .from('template_versions')
      .select('id')
      .eq('template_id', machineRow.template_id)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle(),
    task.assigned_to && task.assigned_to !== me.id
      ? supabase.from('profiles').select('full_name').eq('id', task.assigned_to).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const assignee: Assignee = !task.assigned_to
    ? { kind: 'none' }
    : task.assigned_to === me.id
      ? { kind: 'person', name: me.fullName, initials: me.initials }
      : assigneeRow.data
        ? {
            kind: 'person',
            name: assigneeRow.data.full_name,
            initials: initialsOf(assigneeRow.data.full_name),
          }
        : { kind: 'hidden' }

  const inSector = (access.data ?? []).some((row) => row.sector_id === machineRow.sector_id)
  const open = ['scheduled', 'due_soon', 'due', 'overdue'].includes(task.status)

  return {
    id: task.id,
    status: task.status,
    title: planRow.name,
    intervalDays: planRow.interval_days,
    intervalHours: planRow.interval_hours,
    machineId: machineRow.id,
    machineLabel: `${machineRow.working_areas.short_code} · ${machineRow.name}`,
    model: machineRow.machine_templates.model_name,
    sectorId: machineRow.sector_id,
    areaId: machineRow.working_area_id,
    dueAt: task.due_at,
    dueHours: task.due_hours,
    currentHours: reading.data
      ? { reading: reading.data.reading, readAt: reading.data.read_at }
      : null,
    assignee,
    lastDone: lastLog.data
      ? { at: lastLog.data.recorded_at, hours: lastLog.data.hours_reading }
      : null,
    guides: (guides.data ?? []).flatMap((guide) => [
      ...(guide.storage_path
        ? [{ guideId: guide.id, title: guide.title, kind: 'pdf' as const, size: guide.file_size }]
        : []),
      ...(guide.youtube_url
        ? [{ guideId: guide.id, title: guide.title, kind: 'video' as const, size: null }]
        : []),
    ]),
    canLog:
      open &&
      (me.role === 'team_lead' ||
        (me.role === 'tecnico' && (task.assigned_to === me.id || inSector))),
    templateVersionId: version.data?.id ?? null,
  }
}
