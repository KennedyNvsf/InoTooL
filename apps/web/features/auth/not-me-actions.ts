'use server'

import { cookies } from 'next/headers'

import { scheduleDispatch } from '@/features/notifications/server'
import { getServerEnv } from '@/lib/env/server'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import { APP_SESSION_COOKIE } from './cookies'
import { confirmNotMe, type NotMeOutcome } from './not-me'

export type NotMeFormState = { status: 'idle' } | NotMeOutcome

/** The confirm button on /nao-fui-eu. Guide: docs/guides/auth.md («Não fui eu»). */
export async function confirmNotMeAction(
  _previous: NotMeFormState,
  form: FormData,
): Promise<NotMeFormState> {
  const token = form.get('token')
  const outcome = await confirmNotMe(typeof token === 'string' ? token : '', {
    secret: getServerEnv().NAO_FUI_EU_TOKEN_SECRET,
    async spendLink(linkId) {
      const { data, error } = await createSupabaseAdminClient()
        .rpc('use_not_me_link', { p_link_id: linkId })
        .single()
      if (error) throw error
      return { outcome: data.outcome, teamLeadName: data.team_lead_name }
    },
    dispatch: scheduleDispatch,
    reportError(error) {
      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
      console.error(`[not-me] use link failed — ${detail}`)
    },
  })

  if (outcome.status === 'done') {
    // This browser too: its Supabase session row is gone, so clear the cookies it still holds.
    try {
      const supabase = await createSupabaseServerClient()
      await supabase.auth.signOut({ scope: 'local' })
    } catch {
      // Already signed out server-side; nothing else to do.
    }
    ;(await cookies()).delete(APP_SESSION_COOKIE)
  }

  return outcome
}
