import type { Breadcrumb, Event } from '@sentry/nextjs'

/**
 * Removes personal data from error reports before they leave the device or server (brief §18,
 * #11). Sentry also collects as little as possible (`sentry-options.ts`); this is the second
 * line: whatever reaches an event (a message, a URL, a breadcrumb, extra data) passes through it.
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
// Query values that are credentials or personal: the «Não fui eu» token, auth codes, emails.
// Matches in a full URL (after ? or &) and in a bare query string (at the start).
const SENSITIVE_QUERY =
  /((?:^|[?&])(?:token|code|access_token|refresh_token|email|work_?id)=)[^&#\s]*/gi
const SENSITIVE_KEY = /(?:e-?mail|work_?id|password|token|secret|cookie|authorization|session)/i

export const REDACTED = '[redacted]'

export function scrubText(value: string): string {
  return value.replace(EMAIL, REDACTED).replace(SENSITIVE_QUERY, `$1${REDACTED}`)
}

/** Recursively scrubs strings and drops values under sensitive keys (depth-limited). */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return scrubText(value)
  if (depth > 6 || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1))
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key) ? REDACTED : scrubValue(item, depth + 1),
    ]),
  )
}

/** Scrubs each value of a record, keeping its type (only strings change, sensitive keys go). */
function scrubRecord<R extends Record<string, unknown>>(record: R): R {
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(record)) {
    next[key] = SENSITIVE_KEY.test(key) ? REDACTED : scrubValue(value, 1)
  }
  return next as R
}

export function scrubBreadcrumb<T extends Breadcrumb>(breadcrumb: T): T {
  const next = { ...breadcrumb }
  if (next.message) next.message = scrubText(next.message)
  if (next.data) next.data = scrubRecord(next.data)
  return next
}

/** People are identified by profile UUID only; no email, name, username or IP address. */
export function scrubEvent<T extends Event>(event: T): T {
  const next = { ...event }
  if (next.message) next.message = scrubText(next.message)
  if (next.user) next.user = next.user.id === undefined ? {} : { id: next.user.id }
  if (next.request) {
    const { cookies: _cookies, data: _data, headers, url, query_string, ...rest } = next.request
    next.request = {
      ...rest,
      ...(url ? { url: scrubText(url) } : {}),
      ...(typeof query_string === 'string' ? { query_string: scrubText(query_string) } : {}),
      ...(headers
        ? {
            headers: Object.fromEntries(
              Object.entries(headers).filter(([name]) => !SENSITIVE_KEY.test(name)),
            ),
          }
        : {}),
    }
  }
  if (next.exception?.values) {
    next.exception = {
      ...next.exception,
      values: next.exception.values.map((value) =>
        value.value ? { ...value, value: scrubText(value.value) } : value,
      ),
    }
  }
  if (next.extra) next.extra = scrubRecord(next.extra)
  if (next.contexts) next.contexts = scrubRecord(next.contexts)
  if (next.tags) next.tags = scrubRecord(next.tags)
  if (next.breadcrumbs) next.breadcrumbs = next.breadcrumbs.map(scrubBreadcrumb)
  return next
}
