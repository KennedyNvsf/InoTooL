import 'server-only'

import { sendNotification, setVapidDetails, WebPushError } from 'web-push'

import type { PushProvider, PushResult } from './provider'

/** A day: an alert older than that isn't worth showing (the email covers it). */
const TTL_SECONDS = 24 * 60 * 60

/** Push service status → what the dispatcher does (RFC 8030). */
export function pushResultForStatus(status: number, message: string): PushResult {
  if (status === 404 || status === 410) {
    return { ok: false, gone: true, failure: { kind: 'permanent', message } }
  }
  if (status === 429) return { ok: false, gone: false, failure: { kind: 'rate_limited', message } }
  if (status >= 500) return { ok: false, gone: false, failure: { kind: 'transient', message } }
  return { ok: false, gone: false, failure: { kind: 'permanent', message } }
}

/**
 * Web push with VAPID (ADR-007, #96). Server-only: the private key never reaches the browser.
 * The payload is encrypted for the device's keys, so the push service can't read it.
 */
export function createWebPushProvider(vapid: {
  subject: string
  publicKey: string
  privateKey: string
}): PushProvider {
  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey)
  return {
    async send(device, message) {
      try {
        await sendNotification(
          { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
          JSON.stringify(message),
          { TTL: TTL_SECONDS, topic: message.tag.replace(/[^\w-]/g, '').slice(0, 32) },
        )
        return { ok: true }
      } catch (error) {
        if (error instanceof WebPushError) {
          return pushResultForStatus(error.statusCode, `Push service ${String(error.statusCode)}`)
        }
        const text = error instanceof Error ? error.message : 'Push failed'
        return { ok: false, gone: false, failure: { kind: 'transient', message: text } }
      }
    },
  }
}
