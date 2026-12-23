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

/** A channel provider (ADR-007): Resend for email, web push (#96); WhatsApp in phase 2. */
export type EmailProvider = { send: (message: EmailMessage) => Promise<SendResult> }

/** A browser subscribed to web push (`push_subscriptions`). */
export type PushDevice = { id: string; endpoint: string; p256dh: string; auth: string }

export type PushMessage = { title: string; body: string; url: string; tag: string }

/** `gone`: the push service says the subscription no longer exists (404/410): remove it. */
export type PushResult = { ok: true } | { ok: false; gone: boolean; failure: SendFailure }

export type PushProvider = {
  send: (device: PushDevice, message: PushMessage) => Promise<PushResult>
}
