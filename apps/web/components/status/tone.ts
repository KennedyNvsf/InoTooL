import type { HealthState } from '@inotool/domain'

/**
 * Status tone (Figma Status badge 18:184, Health mark 19:35). Tone sets colour AND shape, never
 * colour alone: ● ok, ▲ warning, ■ danger, ○ neutral. Red is only for overdue.
 */
export type Tone = 'ok' | 'warning' | 'danger' | 'neutral'

export const TONE_BY_HEALTH: Record<HealthState, Tone> = {
  ok: 'ok',
  due_soon: 'warning',
  overdue: 'danger',
  no_plan: 'neutral',
}

/** Message key under `health` for each machine health word: Em dia, A vencer, Em atraso, Sem plano. */
export const HEALTH_MESSAGE_KEY: Record<HealthState, 'ok' | 'dueSoon' | 'overdue' | 'noPlan'> = {
  ok: 'ok',
  due_soon: 'dueSoon',
  overdue: 'overdue',
  no_plan: 'noPlan',
}

/** Badge background and text colour per tone. */
export const TONE_CLASSES: Record<Tone, string> = {
  ok: 'bg-status-ok-bg text-status-ok-fg',
  warning: 'bg-status-warning-bg text-status-warning-fg',
  danger: 'bg-status-danger-bg text-status-danger-fg',
  neutral: 'bg-status-neutral-bg text-status-neutral-fg',
}
