import { z } from 'zod'

import { DetailList, EmailLayout, EmailNote } from '../layout'
import { deviceLabel, formatWhen, messages, type EmailLocale } from '../messages'

/** Built in SQL by `use_not_me_link` (migration 20261205140000). */
export const unrecognisedSignInPayload = z.object({
  personName: z.string().min(1).max(120),
  workIdLast4: z.string().min(1).max(4),
  signedInAt: z.iso.datetime({ offset: true }),
  browser: z.string().max(64),
  os: z.string().max(64),
  isShared: z.boolean(),
  logsToReview: z.number().int().min(0),
})

export type UnrecognisedSignInPayload = z.infer<typeof unrecognisedSignInPayload>

type Props = UnrecognisedSignInPayload & { locale: EmailLocale; recipientName: string }

/**
 * N-06 Início de sessão não reconhecido (Figma `172:74`), to the Team Lead. The «Rever registos»
 * button arrives with logs (M4) and the review screen TL-15 (M5); until then there is nothing to
 * review, so the email shows the count and no button (TD-018).
 */
export function UnrecognisedSignInEmail({
  locale,
  recipientName,
  personName,
  workIdLast4,
  signedInAt,
  browser,
  os,
  isShared,
  logsToReview,
}: Props) {
  const copy = messages[locale].unrecognisedSignIn
  const device = deviceLabel(locale, browser || '—', os || '—')

  return (
    <EmailLayout
      locale={locale}
      preview={copy.preview(logsToReview)}
      overline={copy.overline}
      heading={copy.heading}
      intro={copy.intro(recipientName, personName)}
      footerReason={copy.footer(personName)}
    >
      <DetailList
        rows={[
          { label: copy.logs, value: copy.logsValue(logsToReview), mono: true },
          { label: copy.worker, value: copy.workerValue(personName, workIdLast4) },
          { label: copy.when, value: formatWhen(locale, signedInAt), mono: true },
          { label: copy.device, value: isShared ? `${device} · ${copy.shared}` : device },
        ]}
      />
      {logsToReview > 0 ? <EmailNote>{copy.note(personName)}</EmailNote> : null}
    </EmailLayout>
  )
}

export function unrecognisedSignInSubject(locale: EmailLocale, personName: string): string {
  return messages[locale].unrecognisedSignIn.subject(personName)
}
