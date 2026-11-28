/**
 * Machine health (brief §9): the worst state among the machine's open tasks.
 * Em atraso > A vencer > Em dia; a machine with no open task has no plan ("Sem plano").
 */
export const HEALTH_STATES = ['overdue', 'due_soon', 'ok', 'no_plan'] as const

export type HealthState = (typeof HEALTH_STATES)[number]

/**
 * Task statuses that keep a task open (done and cancelled tasks do not count).
 * [A] A task that is due today but not yet overdue shows as "A vencer"; confirm in M3.
 */
export type OpenTaskStatus = 'scheduled' | 'due_soon' | 'due' | 'overdue'

const HEALTH_BY_TASK_STATUS: Record<OpenTaskStatus, Exclude<HealthState, 'no_plan'>> = {
  overdue: 'overdue',
  due: 'due_soon',
  due_soon: 'due_soon',
  scheduled: 'ok',
}

const SEVERITY: Record<HealthState, number> = {
  overdue: 3,
  due_soon: 2,
  ok: 1,
  no_plan: 0,
}

export function machineHealth(openTaskStatuses: readonly OpenTaskStatus[]): HealthState {
  let worst: HealthState = 'no_plan'
  for (const status of openTaskStatuses) {
    const health = HEALTH_BY_TASK_STATUS[status]
    if (SEVERITY[health] > SEVERITY[worst]) worst = health
  }
  return worst
}
