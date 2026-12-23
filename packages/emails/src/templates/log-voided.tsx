import { z } from 'zod'

import { DetailList, EmailButton, EmailLayout, EmailNote } from '../layout'
import { formatWhen, messages, type EmailLocale } from '../messages'
import { taskUrl } from './task-alert'

const instant = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Not a date')

/** Written by `private.notify_log_voided` (migration 20261224110000). */
export const logVoidedPayload = z.object({
  logId: z.uuid(),
  taskId: z.uuid().nullable(),
  title: z.string().min(1).max(80),
  machineLabel: z.string().min(1).max(120),
  recordedAt: instant,
  reason: z.string().min(1).max(500),
  voidedBy: z.string().max(120).nullable(),
})

export type LogVoidedPayload = z.infer<typeof logVoidedPayload>

type Props = LogVoidedPayload & { locale: EmailLocale; recipientName: string; appUrl: string }

/**
 * «Registo anulado» to the log's author (#112, design request R7, not drawn yet: N-01's layout
 * with our own copy, TD-040). The log stays in the history, marked voided; the button opens the
 * task, which may be open again.
 */
export function LogVoidedEmail({ locale, recipientName, appUrl, ...data }: Props) {
  const copy = messages[locale].logVoided
  const when = formatWhen(locale, data.recordedAt)
  return (
    <EmailLayout
      locale={locale}
      preview={copy.preview(data.voidedBy, when, data.reason)}
      overline={copy.overline}
      heading={data.title}
      intro={copy.intro(recipientName, data.voidedBy, data.machineLabel)}
      footerReason={messages[locale].footerTeam}
    >
      <DetailList
        rows={[
          { label: copy.machine, value: data.machineLabel, mono: true },
          { label: copy.logged, value: when, mono: true },
          { label: copy.reason, value: data.reason },
        ]}
      />
      {data.taskId ? (
        <EmailButton href={taskUrl(appUrl, data.taskId)}>{copy.open}</EmailButton>
      ) : null}
      <EmailNote>{copy.note}</EmailNote>
    </EmailLayout>
  )
}

export function logVoidedSubject(locale: EmailLocale, data: LogVoidedPayload): string {
  return messages[locale].logVoided.subject(data.title, data.machineLabel)
}
