import type { HealthState } from '@inotool/domain'

import { machineLabel, type FloorSector } from '@/features/floor/types'
import type { MyTask, OpenTaskStatus } from '@/features/tasks/types'

/**
 * TL-01 «Visão geral» (#113): the Team Lead's start. Pure helpers, unit-tested; the queries and
 * the view live beside them.
 */

const URGENCY: Record<OpenTaskStatus, number> = { overdue: 0, due: 1, due_soon: 2, scheduled: 3 }

/** «Requer atenção»: overdue first, then due, then due soon; within each, the soonest first. */
export function byUrgency(a: MyTask, b: MyTask): number {
  const rank = URGENCY[a.status] - URGENCY[b.status]
  if (rank !== 0) return rank
  if (a.dueAt && b.dueAt) return a.dueAt.localeCompare(b.dueAt)
  if (a.dueAt) return -1
  if (b.dueAt) return 1
  return (a.hoursLeft ?? Infinity) - (b.hoursLeft ?? Infinity)
}

/** The statuses «Requer atenção» shows by default; `?tasks=all` shows every open task. */
export const ATTENTION_STATUSES: readonly OpenTaskStatus[] = ['overdue', 'due', 'due_soon']

export function readTaskScope(value: string | null | undefined): 'attention' | 'all' {
  return value === 'all' ? 'all' : 'attention'
}

/** One health card: how many machines, and the first few by name («F1 · Lam3, F2 · Lam6»). */
export type HealthCard = { health: HealthState; count: number; machines: string[] }

/** The four cards in Figma's order (em atraso, a vencer, em dia, sem plano). */
export const CARD_ORDER: readonly HealthState[] = ['overdue', 'due_soon', 'ok', 'no_plan']

export function healthCards(sectors: readonly FloorSector[], listed = 3): HealthCard[] {
  const byHealth = new Map<HealthState, string[]>(CARD_ORDER.map((health) => [health, []]))
  for (const sector of sectors) {
    for (const area of sector.areas) {
      for (const machine of area.machines) {
        byHealth.get(machine.health)?.push(machineLabel(area.shortCode, machine.name))
      }
    }
  }
  return CARD_ORDER.map((health) => {
    const all = byHealth.get(health) ?? []
    return { health, count: all.length, machines: all.slice(0, listed) }
  })
}

/** «Atividade recente»: what people did on the floor, newest first. */
export type Activity =
  | { kind: 'logged'; at: string; who: string; task: string; machine: string; voided: boolean }
  | { kind: 'note'; at: string; who: string; machine: string; body: string }
  | { kind: 'assigned'; at: string; who: string; task: string; machine: string; to: string }
  | { kind: 'hours'; at: string; who: string; machine: string; reading: number }

export function latestActivity(items: readonly Activity[], limit = 6): Activity[] {
  return [...items].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit)
}
