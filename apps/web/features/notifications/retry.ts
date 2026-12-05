/**
 * Retry rules for a failed send. The database stores the decision (fail_notification); the
 * rules live here so they are unit-tested. Guide: docs/guides/notifications.md
 */
export type SendFailureKind =
  /** Never succeeds as it is (bad payload, no template, address refused): fail now. */
  | 'permanent'
  /** Provider or network trouble, or a misconfigured key: back off and retry. */
  | 'transient'
  /** Too many requests per second: retry in a minute. */
  | 'rate_limited'
  /** Daily or monthly quota used up (Resend Free: 100/day): retry hourly until it frees. */
  | 'quota'

export type SendFailure = { kind: SendFailureKind; message: string }

/** Attempts before a transient or rate-limited failure is given up (matches claim_notifications). */
export const MAX_ATTEMPTS = 6

const BACKOFF_MINUTES = [1, 5, 15, 60, 180] as const
const MINUTE = 60_000

/** When to try again, or null to mark the notification failed («Aviso não entregue»). */
export function retryAt(failure: SendFailure, attempts: number, now: Date): Date | null {
  switch (failure.kind) {
    case 'permanent':
      return null
    case 'quota':
      return new Date(now.getTime() + 60 * MINUTE)
    case 'rate_limited':
      return attempts >= MAX_ATTEMPTS ? null : new Date(now.getTime() + MINUTE)
    case 'transient': {
      if (attempts >= MAX_ATTEMPTS) return null
      const minutes = BACKOFF_MINUTES[Math.min(attempts, BACKOFF_MINUTES.length) - 1] ?? 1
      return new Date(now.getTime() + minutes * MINUTE)
    }
  }
}
