import 'server-only'

import { cache } from 'react'

import type { Database } from '@inotool/db-types'

import { createSupabaseServerClient } from '@/lib/supabase/server'

export type CurrentPerson = {
  id: string
  fullName: string
  initials: string
  role: Database['public']['Enums']['app_role']
}

/** "Ana Ribeiro" → "AR"; one name → its first two letters. */
export function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  const first = parts[0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1] ?? '') : ''
  const letters = last ? `${first.charAt(0)}${last.charAt(0)}` : first.slice(0, 2)
  return letters.toUpperCase()
}

/**
 * The signed-in, active person, or null. Reads through RLS with the person's own session, so a
 * deactivated account gets null even while its session cookie is still valid. Cached per request.
 */
export const getCurrentPerson = cache(async (): Promise<CurrentPerson | null> => {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, role')
    .eq('id', user.id)
    .maybeSingle()
  if (!profile) return null

  return {
    id: profile.id,
    fullName: profile.full_name,
    initials: initialsOf(profile.full_name),
    role: profile.role,
  }
})
