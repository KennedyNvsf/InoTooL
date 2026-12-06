/**
 * Content-Security-Policy (brief §8, ticket #30). Built per request in `proxy.ts` with a fresh
 * nonce; Next.js reads the nonce from the request's CSP header and adds it to its own scripts
 * (every HTML page is dynamic, so each gets one). Guide: docs/guides/security.md
 */

export type CspOptions = {
  nonce: string
  /** NEXT_PUBLIC_SUPABASE_URL: the browser talks to it (auth refresh, data, realtime-free). */
  supabaseUrl: string
  /** Development: React needs `eval` for its debugging stacks. */
  dev: boolean
  /** Served over HTTPS: upgrade any stray http:// subresource. Off on the local e2e server. */
  https: boolean
  /** NEXT_PUBLIC_SENTRY_DSN: the browser sends error reports to its ingest host (#11). */
  sentryDsn?: string
}

export function buildCsp({ nonce, supabaseUrl, dev, https, sentryDsn }: CspOptions): string {
  const supabase = new URL(supabaseUrl).origin
  const sentry = sentryDsn ? new URL(sentryDsn).origin : null
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // Only scripts carrying this request's nonce, and what they load ('strict-dynamic').
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    // Motion, Radix and Sonner set inline styles at runtime; a nonce can't cover those, so inline
    // styles stay allowed. Styles can't run code, and scripts stay locked to the nonce.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'blob:', 'data:'],
    'font-src': ["'self'"],
    'connect-src': ["'self'", supabase, ...(sentry ? [sentry] : [])],
    // Guide videos from the company YouTube channel, privacy-enhanced mode (M3).
    'frame-src': ['https://www.youtube-nocookie.com'],
    'worker-src': ["'self'"],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  }
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(' ')}`)
  if (https) policy.push('upgrade-insecure-requests')
  return policy.join('; ')
}

/** 128 random bits, base64. A new one for every request. */
export function createNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes))
}

export type CspMode = 'enforce' | 'report-only'

/**
 * Report-only first on Vercel previews (violations are logged in the browser, nothing is
 * blocked) until `CSP_MODE=enforce` is set there; enforced everywhere else, including local and
 * e2e, so the harness fails on any violation.
 */
export function cspMode(env: { VERCEL_ENV?: string; CSP_MODE?: string }): CspMode {
  if (env.CSP_MODE === 'enforce' || env.CSP_MODE === 'report-only') return env.CSP_MODE
  return env.VERCEL_ENV === 'preview' ? 'report-only' : 'enforce'
}

export function cspHeaderName(mode: CspMode): string {
  return mode === 'enforce' ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only'
}
