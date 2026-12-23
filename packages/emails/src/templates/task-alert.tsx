import { z } from 'zod'

import { DetailList, EmailButton, EmailLayout, EmailNote } from '../layout'
import { messages, type EmailLocale } from '../messages'

/** A timestamp as Postgres writes it into JSON (`2026-12-23T10:41:21.123456+00:00`). */
const instant = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Not a date')

/** Written by `private.task_email_payload` (migration 20261223100000). */
export const taskAlertPayload = z.object({
  taskId: z.uuid(),
  title: z.string().min(1).max(80),
  machineLabel: z.string().min(1).max(120),
  intervalDays: z.number().int().positive().nullable(),
  intervalHours: z.number().int().positive().nullable(),
  dueAt: instant.nullable(),
  dueHours: z.number().nullable(),
  assignedBy: z.string().max(120).nullable(),
  /** The Team Lead's note when assigning (#111); absent in rows written before it. */
  note: z.string().max(500).nullish(),
})

export type TaskAlertPayload = z.infer<typeof taskAlertPayload>

export type TaskAlertKind = 'assigned' | 'dueSoon' | 'overdue'

type Props = TaskAlertPayload & {
  kind: TaskAlertKind
  locale: EmailLocale
  recipientName: string
  appUrl: string
}

function tag(locale: EmailLocale): string {
  return locale === 'pt' ? 'pt-PT' : 'en-GB'
}

/** «21/10/2026» in Lisbon time. */
function day(locale: EmailLocale, iso: string): string {
  return new Intl.DateTimeFormat(tag(locale), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Lisbon',
  }).format(new Date(iso))
}

/** «38 492 h» (Figma groups thousands in PT too). */
function hours(locale: EmailLocale, value: number): string {
  return `${new Intl.NumberFormat(tag(locale), { useGrouping: 'always', maximumFractionDigits: 1 }).format(value)} h`
}

/** «21/10/2026 ou 38 492 h», whichever the plan has. */
function dueText(locale: EmailLocale, data: TaskAlertPayload): string {
  const copy = messages[locale].task
  const parts = [
    data.dueAt ? day(locale, data.dueAt) : null,
    data.dueHours === null ? null : hours(locale, data.dueHours),
  ].filter((part): part is string => part !== null)
  const [first = '—', second] = parts
  return second ? copy.or(first, second) : first
}

/** «A cada 90 dias ou 1 500 h». */
function intervalText(locale: EmailLocale, data: TaskAlertPayload): string {
  const copy = messages[locale].task
  const days = data.intervalDays === null ? null : copy.days(data.intervalDays)
  const hrs = data.intervalHours === null ? null : hours(locale, data.intervalHours)
  return copy.every(days && hrs ? copy.or(days, hrs) : (days ?? hrs ?? ''))
}

/** The task's panel in As minhas tarefas, so the email opens it directly. */
export function taskUrl(appUrl: string, taskId: string): string {
  return `${appUrl.replace(/\/$/, '')}/my-tasks?panel=task&task=${taskId}`
}

/**
 * N-01 Nova tarefa (Figma `71:15`), and the «A vencer» / «Em atraso» emails with N-02's subject
 * and preview (`71:51`). Only N-01 is drawn, so the other two reuse its layout with their own
 * overline and intro (TD-037). The «Nota» row shows the Team Lead's note when there is one (#111).
 */
export function TaskAlertEmail({ kind, locale, recipientName, appUrl, ...data }: Props) {
  const copy = messages[locale].task
  const due = dueText(locale, data)
  const event = copy[kind]
  const preview =
    kind === 'assigned'
      ? copy.assigned.preview(due, data.assignedBy)
      : kind === 'overdue'
        ? copy.overdue.preview(due)
        : copy.dueSoon.preview
  const intro =
    kind === 'assigned'
      ? copy.assigned.intro(recipientName, data.assignedBy, data.machineLabel)
      : copy[kind].intro(recipientName, data.machineLabel)

  return (
    <EmailLayout
      locale={locale}
      preview={preview}
      overline={event.overline}
      heading={data.title}
      intro={intro}
      footerReason={messages[locale].footerTeam}
    >
      <DetailList
        rows={[
          { label: copy.machine, value: data.machineLabel, mono: true },
          { label: copy.plan, value: intervalText(locale, data) },
          { label: copy.due, value: due, mono: true },
          ...(data.note ? [{ label: copy.noteLabel, value: data.note }] : []),
        ]}
      />
      <EmailButton href={taskUrl(appUrl, data.taskId)}>{copy.open}</EmailButton>
      <EmailNote>{copy.note}</EmailNote>
    </EmailLayout>
  )
}

export function taskAlertSubject(
  kind: TaskAlertKind,
  locale: EmailLocale,
  data: TaskAlertPayload,
): string {
  const copy = messages[locale].task
  switch (kind) {
    case 'assigned':
      return copy.assigned.subject(data.title, data.machineLabel)
    case 'dueSoon':
      return copy.dueSoon.subject(dueText(locale, data), data.title, data.machineLabel)
    case 'overdue':
      return copy.overdue.subject(data.title, data.machineLabel)
  }
}
