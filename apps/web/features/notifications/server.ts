import 'server-only'

import { after } from 'next/server'

import type { Json } from '@inotool/db-types'
import { lisbonDate, lisbonWallTime } from '@inotool/domain'
import type { EmailEvent } from '@inotool/emails'

import { getPublicEnv } from '@/lib/env/public'
import { getServerEnv } from '@/lib/env/server'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

import { deliveryPolicy } from './delivery'
import { dispatchPending, type DispatchSummary, type OutboxStore } from './dispatch'
import { createResendProvider } from './resend-provider'
import { createWebPushProvider } from './web-push-provider'

/** The outbox through the secret-key client: the functions are callable by service_role only. */
function createOutboxStore(): OutboxStore {
  const db = createSupabaseAdminClient()
  return {
    async claim(limit) {
      const { data, error } = await db.rpc('claim_notifications', { p_limit: limit })
      if (error) throw new Error(`claim_notifications failed: ${error.message}`)
      return data.map((row) => ({
        id: row.id,
        event: row.event,
        channel: row.channel,
        payload: row.payload,
        attempts: row.attempts,
        recipientId: row.recipient_id,
        recipientEmail: row.recipient_email,
        recipientName: row.recipient_name,
        recipientLocale: row.recipient_locale,
        recipientActive: row.recipient_active,
      }))
    },
    async complete(id, providerMessageId) {
      const { error } = await db.rpc('complete_notification', {
        p_id: id,
        p_provider_message_id: providerMessageId,
      })
      if (error) throw new Error(`complete_notification failed: ${error.message}`)
    },
    async fail(id, message, retryAt) {
      const { error } = await db.rpc('fail_notification', {
        p_id: id,
        p_error: message,
        ...(retryAt ? { p_retry_at: retryAt.toISOString() } : {}),
      })
      if (error) throw new Error(`fail_notification failed: ${error.message}`)
    },
    async sentToday() {
      // Since 00:00 Lisbon: Resend's day for this account (brief §12).
      const { count, error } = await db
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('channel', 'email')
        .eq('status', 'sent')
        .gte('sent_at', lisbonWallTime(lisbonDate(new Date()), 0).toISOString())
      if (error) throw new Error(`sent-today count failed: ${error.message}`)
      return count ?? 0
    },
    async devices(recipientId) {
      const { data, error } = await db
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .eq('profile_id', recipientId)
      if (error) throw new Error(`push devices failed: ${error.message}`)
      return data
    },
    async removeDevice(deviceId) {
      const { error } = await db.from('push_subscriptions').delete().eq('id', deviceId)
      if (error) throw new Error(`remove push device failed: ${error.message}`)
    },
  }
}

/** Sends what's due now. Used by the dispatcher route and right after enqueueing. */
export async function runDispatcher(): Promise<DispatchSummary> {
  const env = getServerEnv()
  return dispatchPending({
    store: createOutboxStore(),
    provider: createResendProvider(env.RESEND_API_KEY),
    push: createWebPushProvider({
      subject: env.VAPID_SUBJECT,
      publicKey: getPublicEnv().NEXT_PUBLIC_VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
    }),
    policy: deliveryPolicy(env),
    from: env.EMAIL_FROM,
    appUrl: getPublicEnv().NEXT_PUBLIC_APP_URL,
    now: () => new Date(),
  })
}

export type EnqueueEmail = {
  event: EmailEvent
  /** Identifies the domain event, e.g. `new_device:<session id>`: never sent twice. */
  dedupeKey: string
  recipientId: string
  /** JSON object; validated by the event's template when it renders. */
  payload: Record<string, Json | undefined>
}

/**
 * Puts an email in the outbox and dispatches it after the response is sent, so the person
 * never waits for the provider. If that run fails, the pg_cron backstop sends it within
 * 5 minutes. Returns the notification id.
 */
export async function enqueueEmail({ event, dedupeKey, recipientId, payload }: EnqueueEmail) {
  const { data, error } = await createSupabaseAdminClient().rpc('enqueue_notification', {
    p_event: event,
    p_dedupe_key: dedupeKey,
    p_recipient_id: recipientId,
    p_channel: 'email',
    p_payload: payload,
  })
  if (error) throw new Error(`enqueue_notification failed: ${error.message}`)

  scheduleDispatch()
  return data
}

/**
 * Runs the dispatcher after the response is sent. For emails queued by a database function
 * (e.g. N-06 from `use_not_me_link`); `enqueueEmail` calls it itself.
 */
export function scheduleDispatch(): void {
  after(async () => {
    try {
      await runDispatcher()
    } catch (dispatchError) {
      const detail = dispatchError instanceof Error ? dispatchError.message : String(dispatchError)
      console.error(`[notifications] immediate dispatch failed — ${detail}`)
    }
  })
}
