import 'server-only'

import { cookies } from 'next/headers'
import { cache } from 'react'
import { z } from 'zod'

import type { Database } from '@inotool/db-types'

import { APP_SESSION_COOKIE } from '@/features/auth/cookies'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export type CurrentPerson = {
  id: string
  fullName: string
  initials: string
  role: Database['public']['Enums']['app_role']
  /** Signed in without «Manter sessão iniciada»: ends after 15 minutes without use (#26). */
  sessionShared: boolean
  /** Finished first access AC-05/AC-06 (#27); until then the app shows it instead. */
  onboarded: boolean
}

/** "Ana Ribeiro" → "AR"; one name → its first two letters. */
export function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  const first = parts[0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1] ?? '') : ''
  const letters = last ? `${first.charAt(0)}${last.charAt(0)}` : first.slice(0, 2)
  return letters.toUpperCase()
}

const uuid = z.uuid()

/**
 * The signed-in, active person, or null. Reads through RLS with the person's own session, so a
 * deactivated account gets null even while its session cookie is still valid. A browser whose
 * app session was revoked («Não fui eu», sign-out) also gets null at once, without waiting for
 * its access token to expire. Cached per request.
 */
export const getCurrentPerson = cache(async (): Promise<CurrentPerson | null> => {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, role, onboarded_at')
    .eq('id', user.id)
    .maybeSingle()
  if (!profile) return null

  let sessionShared = false
  const appSessionId = (await cookies()).get(APP_SESSION_COOKIE)?.value
  if (appSessionId && uuid.safeParse(appSessionId).success) {
    const { data: appSession } = await supabase
      .from('app_sessions')
      .select('revoked_at, is_shared')
      .eq('id', appSessionId)
      .maybeSingle()
    if (appSession?.revoked_at) return null
    sessionShared = appSession?.is_shared ?? false
  }

  return {
    id: profile.id,
    fullName: profile.full_name,
    initials: initialsOf(profile.full_name),
    role: profile.role,
    sessionShared,
    onboarded: profile.onboarded_at !== null,
  }
})
