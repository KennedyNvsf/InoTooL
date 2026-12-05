import { z } from 'zod'

import { DetailList, EmailButton, EmailLayout, EmailNote } from '../layout'
import { deviceLabel, formatWhen, messages, type EmailLocale } from '../messages'

export const newDevicePayload = z.object({
  signedInAt: z.iso.datetime({ offset: true }),
  browser: z.string().min(1).max(64),
  os: z.string().min(1).max(64),
  workIdLast4: z.string().min(1).max(4),
  isShared: z.boolean(),
  /** The signed, single-use «Não fui eu» link (features/auth/not-me-token.ts). */
  notMeUrl: z.url(),
})

export type NewDevicePayload = z.infer<typeof newDevicePayload>

type Props = NewDevicePayload & { locale: EmailLocale; recipientName: string }

/** N-04 Novo início de sessão (Figma `172:27`): always sent, can't be turned off. */
export function NewDeviceEmail({
  locale,
  recipientName,
  signedInAt,
  browser,
  os,
  workIdLast4,
  isShared,
  notMeUrl,
}: Props) {
  const copy = messages[locale].newDevice
  const when = formatWhen(locale, signedInAt)
  const device = deviceLabel(locale, browser, os)

  return (
    <EmailLayout
      locale={locale}
      preview={copy.preview(device, when)}
      overline={copy.overline}
      heading={copy.heading}
      intro={copy.intro(recipientName)}
      footerReason={copy.footer}
    >
      <DetailList
        rows={[
          { label: copy.when, value: when, mono: true },
          { label: copy.device, value: device },
          { label: copy.workId, value: workIdLast4, mono: true },
          { label: copy.kind, value: isShared ? copy.shared : copy.personal },
        ]}
      />
      <EmailButton href={notMeUrl}>{copy.notMe}</EmailButton>
      <EmailNote>{copy.note}</EmailNote>
    </EmailLayout>
  )
}

export function newDeviceSubject(locale: EmailLocale): string {
  return messages[locale].newDevice.subject
}
