import { addDays, lisbonDate, lisbonWallTime } from '@inotool/domain'
import {
  EmailTemplateError,
  isEmailEvent,
  renderEmail,
  renderPush,
  type EmailLocale,
} from '@inotool/emails'

import { resolveRecipient, type DeliveryPolicy } from './delivery'
import type { EmailProvider, PushDevice, PushProvider } from './provider'
import { retryAt, type SendFailure } from './retry'

export type ClaimedNotification = {
  id: string
  event: string
  channel: 'email' | 'push'
  payload: unknown
  attempts: number
  recipientId: string
  recipientEmail: string
  recipientName: string
  recipientLocale: EmailLocale
  recipientActive: boolean
}

/** The outbox in the database (claim_notifications, complete_notification, fail_notification). */
export type OutboxStore = {
  claim: (limit: number) => Promise<ClaimedNotification[]>
  complete: (id: string, providerMessageId: string) => Promise<void>
  fail: (id: string, error: string, retryAt: Date | null) => Promise<void>
  /** Emails sent since 00:00 Lisbon. */
  sentToday: () => Promise<number>
  /** The person's subscribed browsers, for push. */
  devices: (recipientId: string) => Promise<PushDevice[]>
  /** Forgets a browser the push service says is gone. */
  removeDevice: (deviceId: string) => Promise<void>
}

/**
 * Resend Free sends 100 emails a day (brief §12, §24). At the cap the dispatcher holds emails
 * until the next Lisbon day instead of letting Resend refuse them; at the warning level it logs
 * once per run, so the count shows in the logs before the cap is reached.
 */
export const DAILY_EMAIL_CAP = 100
export const DAILY_EMAIL_WARNING = 80

/** 00:05 Lisbon tomorrow: just after the provider's day resets. */
export function nextEmailDay(now: Date): Date {
  return new Date(lisbonWallTime(addDays(lisbonDate(now), 1), 0).getTime() + 5 * 60_000)
}

export type DispatchDeps = {
  store: OutboxStore
  provider: EmailProvider
  /** Web push (#96). Without it (VAPID keys not set) push rows retry until it is configured. */
  push?: PushProvider
  policy: DeliveryPolicy
  from: string
  appUrl: string
  now: () => Date
  render?: typeof renderEmail
}

export type DispatchSummary = {
  claimed: number
  sent: number
  retrying: number
  failed: number
  /** Held until tomorrow because the daily cap was reached. */
  deferred: number
  /** Emails sent today, after this run. */
  sentToday: number
}

type Outcome = 'sent' | 'retrying' | 'failed' | 'deferred'

/**
 * Claims due notifications and sends each once. The claim is atomic in the database, so
 * concurrent calls (the immediate trigger and the pg_cron backstop) never send the same row.
 * Guide: docs/guides/notifications.md
 */
export async function dispatchPending(
  deps: DispatchDeps,
  { limit = 20 }: { limit?: number } = {},
): Promise<DispatchSummary> {
  const claimed = await deps.store.claim(limit)
  const summary: DispatchSummary = {
    claimed: claimed.length,
    sent: 0,
    retrying: 0,
    failed: 0,
    deferred: 0,
    sentToday: claimed.length > 0 ? await deps.store.sentToday() : 0,
  }
  let warned = false

  // One at a time: Resend Free allows 2 requests a second, and batches are small.
  for (const notification of claimed) {
    if (notification.channel === 'email' && summary.sentToday >= DAILY_EMAIL_CAP) {
      await deps.store.fail(
        notification.id,
        `Daily email cap (${String(DAILY_EMAIL_CAP)}) reached; sent tomorrow`,
        nextEmailDay(deps.now()),
      )
      summary.deferred += 1
      continue
    }
    const outcome = await deliver(notification, deps)
    summary[outcome] += 1
    if (outcome === 'sent' && notification.channel === 'email') summary.sentToday += 1
    if (!warned && summary.sentToday >= DAILY_EMAIL_WARNING) {
      warned = true
      console.warn(
        `[notifications] ${String(summary.sentToday)} emails sent today (cap ${String(DAILY_EMAIL_CAP)})`,
      )
    }
  }
  return summary
}

async function deliver(notification: ClaimedNotification, deps: DispatchDeps): Promise<Outcome> {
  const failWith = async (failure: SendFailure): Promise<Outcome> => {
    const next = retryAt(failure, notification.attempts, deps.now())
    await deps.store.fail(notification.id, failure.message, next)
    return next ? 'retrying' : 'failed'
  }

  if (!notification.recipientActive) {
    return failWith({ kind: 'permanent', message: 'Recipient is deactivated' })
  }
  if (!isEmailEvent(notification.event)) {
    return failWith({ kind: 'permanent', message: `Unknown event ${notification.event}` })
  }
  if (notification.channel === 'push') return deliverPush(notification, deps, failWith)

  let email: Awaited<ReturnType<typeof renderEmail>>
  try {
    email = await (deps.render ?? renderEmail)(notification.event, notification.payload, {
      locale: notification.recipientLocale,
      recipientName: notification.recipientName,
      appUrl: deps.appUrl,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Rendering failed'
    return failWith({
      kind: error instanceof EmailTemplateError ? 'permanent' : 'transient',
      message,
    })
  }

  const recipient = resolveRecipient(deps.policy, notification.recipientEmail, email.subject)
  // A missing test inbox is a configuration problem: retry, so the email goes once it's fixed.
  if ('blocked' in recipient) return failWith({ kind: 'transient', message: recipient.blocked })

  const result = await deps.provider.send({
    to: recipient.to,
    from: deps.from,
    subject: recipient.subject,
    html: email.html,
    text: email.text,
    idempotencyKey: notification.id,
  })
  if (!result.ok) return failWith(result.failure)

  await deps.store.complete(notification.id, result.id)
  return 'sent'
}

/**
 * Web push to every browser the person subscribed (#96). Sent when at least one device takes
 * it; devices the push service reports gone are removed. No device left: failed for good.
 */
async function deliverPush(
  notification: ClaimedNotification,
  deps: DispatchDeps,
  failWith: (failure: SendFailure) => Promise<Outcome>,
): Promise<Outcome> {
  if (!deps.push) return failWith({ kind: 'transient', message: 'Web push is not configured' })
  if (!isEmailEvent(notification.event)) {
    return failWith({ kind: 'permanent', message: `Unknown event ${notification.event}` })
  }

  let message: ReturnType<typeof renderPush>
  try {
    message = renderPush(notification.event, notification.payload, {
      locale: notification.recipientLocale,
      recipientName: notification.recipientName,
      appUrl: deps.appUrl,
    })
  } catch (error) {
    const text = error instanceof Error ? error.message : 'Rendering failed'
    return failWith({
      kind: error instanceof EmailTemplateError ? 'permanent' : 'transient',
      message: text,
    })
  }

  const devices = await deps.store.devices(notification.recipientId)
  if (devices.length === 0) {
    return failWith({ kind: 'permanent', message: 'No subscribed device' })
  }

  let delivered = 0
  let lastFailure: SendFailure | null = null
  for (const device of devices) {
    const result = await deps.push.send(device, message)
    if (result.ok) {
      delivered += 1
    } else if (result.gone) {
      await deps.store.removeDevice(device.id)
    } else {
      lastFailure = result.failure
    }
  }

  if (delivered > 0) {
    await deps.store.complete(notification.id, `push:${String(delivered)}`)
    return 'sent'
  }
  return failWith(lastFailure ?? { kind: 'permanent', message: 'Every device has unsubscribed' })
}
