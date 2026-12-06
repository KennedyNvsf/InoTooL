import * as Sentry from '@sentry/nextjs'

/**
 * Runs once when a server instance starts: a missing or malformed variable stops the
 * server with a clear message instead of failing on the first request that needs it. Then
 * Sentry starts for the runtime (#11; off without a DSN).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config')
    return
  }
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const [{ getPublicEnv }, { getServerEnv }] = await Promise.all([
    import('./lib/env/public'),
    import('./lib/env/server'),
  ])
  getPublicEnv()
  getServerEnv()
  await import('./sentry.server.config')
}

// Errors from Server Components, Route Handlers and the proxy.
export const onRequestError = Sentry.captureRequestError
