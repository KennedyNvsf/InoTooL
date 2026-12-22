/**
 * The right panel lives in the URL (CLAUDE.md, Rendering): `?panel=machine&machine=<machine id>`
 * on Setores, `?panel=task&task=<task id>` on As minhas tarefas (#90). A reload, a shared link,
 * an email or a push notification opens the same panel. Other query parameters (the selected
 * area, filters) are kept.
 */
export const PANEL_PARAM = 'panel'

export type PanelKind = 'machine' | 'task'

export type PanelState = { kind: 'machine'; machineId: string } | { kind: 'task'; taskId: string }

const PANEL_KEYS: Record<PanelKind, string> = { machine: 'machine', task: 'task' }

export function readPanel(params: URLSearchParams): PanelState | null {
  const kind = params.get(PANEL_PARAM)
  if (kind === 'machine') {
    const machineId = params.get(PANEL_KEYS.machine)
    return machineId ? { kind, machineId } : null
  }
  if (kind === 'task') {
    const taskId = params.get(PANEL_KEYS.task)
    return taskId ? { kind, taskId } : null
  }
  return null
}

function panelId(panel: PanelState): string {
  return panel.kind === 'machine' ? panel.machineId : panel.taskId
}

export function withPanel(params: URLSearchParams, panel: PanelState): string {
  const next = new URLSearchParams(params)
  next.set(PANEL_PARAM, panel.kind)
  next.set(PANEL_KEYS[panel.kind], panelId(panel))
  return `?${next.toString()}`
}

/** A task panel's step (`log`, `done`) and the saved log's id, cleared with the panel (#91). */
const PANEL_EXTRA_KEYS = ['step', 'log'] as const

export function withoutPanel(params: URLSearchParams): string {
  const next = new URLSearchParams(params)
  next.delete(PANEL_PARAM)
  for (const key of Object.values(PANEL_KEYS)) next.delete(key)
  for (const key of PANEL_EXTRA_KEYS) next.delete(key)
  const query = next.toString()
  return query ? `?${query}` : ''
}

/**
 * The element that opened a panel carries `data-panel-trigger` with this key, so focus can
 * return to it when the panel closes.
 */
export function panelTriggerKey(panel: PanelState): string {
  return `${panel.kind}:${panelId(panel)}`
}

/** Where a page's own panel renders, beside the content like the right panel (app layout). */
export const PAGE_PANEL_SLOT = 'page-panel-slot'
