import type { NextConfig } from 'next'
import { withSerwist } from '@serwist/turbopack'
import createNextIntlPlugin from 'next-intl/plugin'

const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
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

export default withSerwist(withNextIntl(nextConfig))
