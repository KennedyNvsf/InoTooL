import type { NextConfig } from 'next'
import { withSentryConfig } from '@sentry/nextjs/config'
import { withSerwist } from '@serwist/turbopack'
import createNextIntlPlugin from 'next-intl/plugin'

/**
 * Static security headers on every response (brief §8). The Content-Security-Policy needs a
 * fresh nonce per request, so it is set in proxy.ts instead (docs/guides/security.md).
 */
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Legacy browsers; modern ones use the CSP's frame-ancestors 'none' (proxy.ts, #30).
  { key: 'X-Frame-Options', value: 'DENY' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
  // No other site can keep a handle on an InoTooL window it opened.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
]

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  // Workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: [
    '@inotool/domain',
    '@inotool/validation',
    '@inotool/db-types',
    '@inotool/emails',
  ],
  headers() {
    return Promise.resolve([
      { source: '/:path*', headers: securityHeaders },
      // The service worker must never be cached by the browser or a CDN, so a new deploy is
      // seen at the next visit (ADR-008).
      {
        source: '/serwist/:path*',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      },
    ])
  },
}

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

/**
 * Sentry (#11): uploads source maps from the production build when SENTRY_AUTH_TOKEN, SENTRY_ORG
 * and SENTRY_PROJECT are set (Vercel), then deletes the client maps so they are never served.
 * Without them the build runs as before. docs/guides/observability.md
 */
export default withSentryConfig(withSerwist(withNextIntl(nextConfig)), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  sourcemaps: { upload: Boolean(process.env.SENTRY_AUTH_TOKEN), delete: true },
  // No tunnel through our own domain (out of scope, #11): the SDK would otherwise add a
  // /sentry-tunnel route on Vercel builds. The browser reports straight to the EU ingest host,
  // which the CSP allows when a DSN is set. `false` is the SDK's only switch for this; its
  // replacement (`tunnel: true`) turns a tunnel on, not off.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  tunnelRoute: false,
  telemetry: false,
})
