import { z } from 'zod'

import { DetailList, EmailButton, EmailLayout, EmailNote } from '../layout'
import { messages, type EmailLocale } from '../messages'

export const testEmailPayload = z.object({
  /** Where it was sent from, e.g. "staging". */
  environment: z.string().min(1).max(40),
  /** ISO time the email was queued. */
  sentAt: z.iso.datetime({ offset: true }),
})

export type TestEmailPayload = z.infer<typeof testEmailPayload>

type Props = TestEmailPayload & { locale: EmailLocale; recipientName: string; appUrl: string }

/** Smoke-test email: proves the key, the sender and the layout work in an environment. */
export function TestEmail({ locale, recipientName, appUrl, environment, sentAt }: Props) {
  const copy = messages[locale].testEmail
  const sent = new Intl.DateTimeFormat(locale === 'pt' ? 'pt-PT' : 'en-GB', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Lisbon',
  }).format(new Date(sentAt))

  return (
    <EmailLayout
      locale={locale}
      preview={copy.preview}
      overline={copy.overline}
      heading={copy.heading}
      intro={copy.intro(recipientName)}
    >
      <DetailList
        rows={[
          { label: copy.environment, value: environment },
          { label: copy.sentAt, value: sent, mono: true },
        ]}
      />
      <EmailButton href={appUrl}>{copy.open}</EmailButton>
      <EmailNote>{copy.note}</EmailNote>
    </EmailLayout>
  )
}

export function testEmailSubject(locale: EmailLocale): string {
  return messages[locale].testEmail.subject
}
