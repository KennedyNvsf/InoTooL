import 'server-only'

import { formatEnvError, serverEnvSchema, type ServerEnv } from './schema'

let cached: ServerEnv | undefined

/** Server-only environment. Importing this module from a Client Component fails the build. */
export function getServerEnv(): ServerEnv {
  if (cached) return cached
  const parsed = serverEnvSchema.safeParse(process.env)
  if (!parsed.success) throw new Error(formatEnvError('server', parsed.error))
  cached = parsed.data
  return cached
}
