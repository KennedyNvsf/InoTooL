import 'server-only'

import { createClient } from '@supabase/supabase-js'

import type { Database } from '@inotool/db-types'

import { getPublicEnv } from '@/lib/env/public'
import { getServerEnv } from '@/lib/env/server'

/**
 * Supabase client with the secret key: bypasses RLS. Server-only, for the few operations that
 * must act for the system rather than a person (sign-in checks, issuing sessions, team admin).
 * `server-only` makes importing it from a Client Component fail the build.
 */
export function createSupabaseAdminClient() {
  return createClient<Database>(
    getPublicEnv().NEXT_PUBLIC_SUPABASE_URL,
    getServerEnv().SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  )
}
