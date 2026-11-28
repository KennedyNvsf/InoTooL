/**
 * Runs once when a server instance starts: a missing or malformed variable stops the
 * server with a clear message instead of failing on the first request that needs it.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const [{ getPublicEnv }, { getServerEnv }] = await Promise.all([
    import('./lib/env/public'),
    import('./lib/env/server'),
  ])
  getPublicEnv()
  getServerEnv()
}
