import { formatEnvError, publicEnvSchema, type PublicEnv } from './schema'

let cached: PublicEnv | undefined

/**
 * Public environment, safe in Server and Client Components. Each variable is referenced by
 * its full name so Next.js can inline it into the client bundle.
 */
export function getPublicEnv(): PublicEnv {
  if (cached) return cached
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  })
  if (!parsed.success) throw new Error(formatEnvError('public', parsed.error))
  cached = parsed.data
  return cached
}
