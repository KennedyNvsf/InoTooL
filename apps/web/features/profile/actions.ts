'use server'

import { cookies } from 'next/headers'
import { z } from 'zod'

import { APP_SESSION_COOKIE } from '@/features/auth/cookies'
import { LOCALE_COOKIE, localeCookieOptions } from '@/i18n/locale'
import { createSupabaseServerClient } from '@/lib/supabase/server'

/**
 * Profile TC-13 (#28). Each change goes through the person's own session, so RLS (own row
 * only) and the column grants (only `locale` on profiles) decide what is allowed.
 */

const locale = z.enum(['pt', 'en'])
const uuid = z.uuid()
const NIL_UUID = '00000000-0000-0000-0000-000000000000'

/** Saves the language in the profile and the cookie; the caller refreshes the page. */
export async function setLocaleAction(next: string): Promise<{ ok: boolean }> {
  const parsed = locale.safeParse(next)
  if (!parsed.success) return { ok: false }

  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false }

  const { error } = await supabase
    .from('profiles')
    .update({ locale: parsed.data })
    .eq('id', user.id)
  if (error) return { ok: false }

  ;(await cookies()).set(LOCALE_COOKIE, parsed.data, localeCookieOptions)
  return { ok: true }
}

/** Email alerts for tasks (assigned, due soon, overdue). Security emails always go out. */
export async function setEmailAlertsAction(enabled: boolean): Promise<{ ok: boolean }> {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false }

  const { error } = await supabase
    .from('notification_prefs')
    .upsert({ profile_id: user.id, email_enabled: enabled })
  return { ok: !error }
}

/** «Terminar as outras sessões»: every device but this one is signed out. */
export async function endOtherSessionsAction(): Promise<{ ok: boolean; ended: number }> {
  const keep = (await cookies()).get(APP_SESSION_COOKIE)?.value
  const supabase = await createSupabaseServerClient()
  // Without this browser's session cookie, nothing is kept (the nil UUID matches no session).
  const { data, error } = await supabase.rpc('end_other_sessions', {
    p_keep_session: keep && uuid.safeParse(keep).success ? keep : NIL_UUID,
  })
  if (error) return { ok: false, ended: 0 }
  return { ok: true, ended: data }
}
