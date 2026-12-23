/**
 * Whether a request comes from a page of this app (#98). The browser sets `Origin` itself; it is
 * compared with the host the request was sent to (`x-forwarded-host` behind Vercel's proxy, else
 * `host`), as Next.js does for server actions. Not `request.url`: behind the server its host can
 * differ from the one the browser used (127.0.0.1 against localhost, a second domain), which
 * refused genuine requests. No `Origin` (same-origin GET, older browsers): allowed; the caller's
 * other checks (session, JSON content type) still apply.
 */
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get('origin')
  if (origin === null) return true
  // The first value if a proxy chain lists several; an empty one falls back to `host`.
  const forwarded = headers.get('x-forwarded-host')?.split(',')[0]?.trim() ?? ''
  const host = forwarded === '' ? headers.get('host') : forwarded
  if (!host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}
