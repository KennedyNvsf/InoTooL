import 'server-only'

import { Resend } from 'resend'

import type { EmailProvider, SendResult } from './provider'
import type { SendFailureKind } from './retry'

/** Resend error names → retry kind (resend 6 `RESEND_ERROR_CODE_KEY`). */
const KIND_BY_ERROR: Record<string, SendFailureKind> = {
  rate_limit_exceeded: 'rate_limited',
  concurrent_idempotent_requests: 'rate_limited',
  daily_quota_exceeded: 'quota',
  monthly_quota_exceeded: 'quota',
  application_error: 'transient',
  internal_server_error: 'transient',
  // A wrong or restricted key is fixed in configuration; retrying then delivers.
  missing_api_key: 'transient',
  invalid_api_key: 'transient',
  restricted_api_key: 'transient',
  invalid_access: 'transient',
}

export function failureKindForResendError(name: string): SendFailureKind {
  return KIND_BY_ERROR[name] ?? 'permanent'
}

/** Email through Resend (ADR-007). Server-only: the API key never reaches the browser. */
export function createResendProvider(apiKey: string): EmailProvider {
  const resend = new Resend(apiKey)
  return {
    async send(message): Promise<SendResult> {
      try {
        const { data, error } = await resend.emails.send(
          {
            from: message.from,
            to: message.to,
            subject: message.subject,
            html: message.html,
            text: message.text,
          },
          { idempotencyKey: message.idempotencyKey },
        )
        if (error) {
          return {
            ok: false,
            failure: {
              kind: failureKindForResendError(error.name),
              message: `${error.name}: ${error.message}`,
            },
          }
        }
        // Resend's response is a union: without an error, data is set.
        return { ok: true, id: data.id }
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        return {
          ok: false,
          failure: { kind: 'transient', message: `Resend request failed: ${detail}` },
        }
      }
    },
  }
}
