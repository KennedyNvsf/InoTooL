import type { EmailEvent } from './index'
import type { EmailLocale } from './messages'
import { EmailTemplateError } from './render'
import { logVoidedPayload } from './templates/log-voided'
import { taskAlertPayload, taskUrl, type TaskAlertPayload } from './templates/task-alert'

/**
 * Push copy (Figma N-03 `71:73`: the WhatsApp templates, push since design request R1). The
 * title names the event; the body is N-03's text; a tap opens the task.
 */
export type RenderedPush = {
  title: string
  body: string
  /** Opened when the notification is tapped. */
  url: string
  /** One notification per task and event on the device: a newer one replaces it. */
  tag: string
}

export type PushContext = { locale: EmailLocale; recipientName: string; appUrl: string }

const tag = (locale: EmailLocale) => (locale === 'pt' ? 'pt-PT' : 'en-GB')

function day(locale: EmailLocale, iso: string): string {
  return new Intl.DateTimeFormat(tag(locale), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Lisbon',
  }).format(new Date(iso))
}

function due(locale: EmailLocale, data: TaskAlertPayload): string {
  const parts = [
    data.dueAt ? day(locale, data.dueAt) : null,
    data.dueHours === null
      ? null
      : `${new Intl.NumberFormat(tag(locale), { useGrouping: 'always' }).format(data.dueHours)} h`,
  ].filter((part): part is string => part !== null)
  const joiner = locale === 'pt' ? ' ou ' : ' or '
  return parts.join(joiner) || '—'
}

const copy = {
  pt: {
    task_assigned: {
      title: 'Tarefa atribuída',
      body: (d: TaskAlertPayload, name: string, when: string) =>
        `Olá ${name}, tem uma nova tarefa de manutenção: ${d.title} na máquina ${d.machineLabel}. Prazo: ${when}.${d.assignedBy ? ` Atribuída por ${d.assignedBy}.` : ''} Abra a tarefa para ver os guias.`,
    },
    task_due_soon: {
      title: 'A vencer',
      body: (d: TaskAlertPayload, _name: string, when: string) =>
        `Lembrete: a tarefa ${d.title} na máquina ${d.machineLabel} vence ${when}. Abra a tarefa para ver o guia e registar a intervenção.`,
    },
    task_overdue: {
      title: 'Em atraso',
      body: (d: TaskAlertPayload, _name: string, when: string) =>
        `Atenção: a tarefa ${d.title} na máquina ${d.machineLabel} está em atraso desde ${when}. Se já foi feita, registe-a no InoTooL.`,
    },
  },
  en: {
    task_assigned: {
      title: 'Task assigned',
      body: (d: TaskAlertPayload, name: string, when: string) =>
        `Hi ${name}, you have a new maintenance task: ${d.title} on machine ${d.machineLabel}. Due: ${when}.${d.assignedBy ? ` Assigned by ${d.assignedBy}.` : ''} Open the task to see the guides.`,
    },
    task_due_soon: {
      title: 'Due soon',
      body: (d: TaskAlertPayload, _name: string, when: string) =>
        `Reminder: the task ${d.title} on machine ${d.machineLabel} is due ${when}. Open the task to see the guide and log the work.`,
    },
    task_overdue: {
      title: 'Overdue',
      body: (d: TaskAlertPayload, _name: string, when: string) =>
        `Overdue: the task ${d.title} on machine ${d.machineLabel} has been overdue since ${when}. If it is already done, log it in InoTooL.`,
    },
  },
} as const

const voidedCopy = {
  pt: {
    title: 'Registo anulado',
    body: (by: string | null, task: string, machine: string, reason: string) =>
      `${by ?? 'O Team Lead'} anulou o seu registo de ${task} na máquina ${machine}. Motivo: ${reason}`,
  },
  en: {
    title: 'Log voided',
    body: (by: string | null, task: string, machine: string, reason: string) =>
      `${by ?? 'The Team Lead'} voided your log of ${task} on machine ${machine}. Reason: ${reason}`,
  },
} as const

/** «Registo anulado» as push (#112, R7). */
function renderVoidedPush(payload: unknown, context: PushContext): RenderedPush {
  const parsed = logVoidedPayload.safeParse(payload)
  if (!parsed.success) throw new EmailTemplateError('Invalid payload for log_voided')
  const data = parsed.data
  const text = voidedCopy[context.locale]
  return {
    title: text.title,
    body: text.body(data.voidedBy, data.title, data.machineLabel, data.reason),
    url: data.taskId ? taskUrl(context.appUrl, data.taskId) : context.appUrl,
    tag: `log_voided:${data.logId}`,
  }
}

/** The push for an outbox row: task events and voided logs (brief §11). */
export function renderPush(
  event: EmailEvent,
  payload: unknown,
  context: PushContext,
): RenderedPush {
  if (event === 'log_voided') return renderVoidedPush(payload, context)
  if (event !== 'task_assigned' && event !== 'task_due_soon' && event !== 'task_overdue') {
    throw new EmailTemplateError(`No push for ${event}`)
  }
  const parsed = taskAlertPayload.safeParse(payload)
  if (!parsed.success) throw new EmailTemplateError(`Invalid payload for ${event}`)
  const data = parsed.data
  const text = copy[context.locale][event]
  return {
    title: text.title,
    body: text.body(data, context.recipientName, due(context.locale, data)),
    url: taskUrl(context.appUrl, data.taskId),
    tag: `${event}:${data.taskId}`,
  }
}
