import type { SendFailure } from './retry'

export type EmailMessage = {
  to: string
  from: string
  subject: string
  html: string
  text: string
  /** The notification id: the provider drops a repeat within 24 hours (crash after send). */
  idempotencyKey: string
}

export type SendResult = { ok: true; id: string } | { ok: false; failure: SendFailure }

/** A channel provider (ADR-007): Resend now; web push in M4; WhatsApp in phase 2. */
export type EmailProvider = { send: (message: EmailMessage) => Promise<SendResult> }
