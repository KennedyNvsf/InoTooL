import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

import { createSerwistRoute } from '@serwist/turbopack'

/**
 * Serves the service worker at /serwist/sw.js (Serwist for Turbopack, ADR-008 amendment). It
 * is bundled with esbuild once, at build time (`force-static`), and sent with
 * `Service-Worker-Allowed: /` so it can control the whole app. No-cache headers are set in
 * next.config.ts, so devices pick up a new deploy at the next visit.
 */
function revision(): string {
  const fromVercel = process.env['VERCEL_GIT_COMMIT_SHA']
  if (fromVercel) return fromVercel
  const git = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf-8' })
  return git.status === 0 && git.stdout.trim() ? git.stdout.trim() : randomUUID()
}

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    swSrc: 'service-worker/sw.ts',
    // Native esbuild everywhere (Linux CI and Vercel default to esbuild-wasm, not installed).
    useNativeEsbuild: true,
    additionalPrecacheEntries: [{ url: '/manifest.webmanifest', revision: revision() }],
  },
)
