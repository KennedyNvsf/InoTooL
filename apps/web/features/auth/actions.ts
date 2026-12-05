'use server'

import { randomUUID } from 'node:crypto'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'

import { enqueueEmail } from '@/features/notifications/server'
import { getPublicEnv } from '@/lib/env/public'
import { LOCALE_COOKIE, localeCookieOptions } from '@/i18n/locale'
import { getServerEnv } from '@/lib/env/server'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import {
  APP_SESSION_COOKIE,
  appSessionCookieOptions,
  DEVICE_COOKIE,
  deviceCookieOptions,
} from './cookies'
import { notMeUrl, signNotMeToken } from './not-me-token'
import { browserFromUserAgent, clientIp, hashIp, osFromUserAgent } from './request-meta'
import { signIn, type SignInDeps, type VerifyResult } from './sign-in'
import { parseSignInForm, safeNextPath } from './sign-in-input'

/** State returned to the sign-in form (useActionState). Success redirects instead. */
export type SignInFormState = {
  /** Kept after an error so the person doesn't retype it (Figma 166:159). */
  email: string
} & (
  | { status: 'idle' }
  | { status: 'invalid' }
  | { status: 'deactivated' }
  | { status: 'locked'; retryAfter: string }
  | { status: 'unavailable' }
)

const uuid = z.uuid()

function realDeps(): SignInDeps {
  const admin = createSupabaseAdminClient()

  return {
    reportError(step, error) {
      // Step and error only: no email, work ID or IP in logs.
      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
      console.error(`[sign-in] ${step} failed — ${detail}`)
    },

    async verify(email, workId, ipHash): Promise<VerifyResult> {
      const { data, error } = await admin
        .rpc('verify_sign_in', { p_email: email, p_work_id: workId, p_ip_hash: ipHash })
        .single()
      if (error) throw error
      if (data.outcome === 'ok' && data.profile_id) {
        return { outcome: 'ok', profileId: data.profile_id }
      }
      if (data.outcome === 'locked' && data.retry_after) {
        return { outcome: 'locked', retryAfter: data.retry_after }
      }
      if (data.outcome === 'deactivated') return { outcome: 'deactivated' }
      return { outcome: 'invalid' }
    },

    async issueSession(email) {
      // A magic-link token, generated and verified here; Supabase never emails it.
      const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
      if (error) throw error
      const supabase = await createSupabaseServerClient()
      const { error: verifyError } = await supabase.auth.verifyOtp({
        type: 'magiclink',
        token_hash: data.properties.hashed_token,
      })
      if (verifyError) throw verifyError
    },

    async openSession({ profileId, deviceKey, isShared, userAgent, os }) {
      const { data, error } = await admin
        .rpc('open_app_session', {
          p_profile_id: profileId,
          p_device_key: deviceKey,
          p_is_shared: isShared,
          p_user_agent: userAgent,
          p_os: os,
        })
        .single()
      if (error) throw error
      return {
        sessionId: data.session_id,
        isNewDevice: data.is_new_device,
        isFirstSignIn: data.is_first_sign_in,
      }
    },

    async alertNewDevice({ profileId, sessionId, isShared, userAgent, os }) {
      const browser = browserFromUserAgent(userAgent)
      const { data: linkId, error } = await admin.rpc('create_not_me_link', {
        p_session_id: sessionId,
        p_browser: browser,
      })
      if (error) throw error

      const { data: profile, error: profileError } = await admin
        .from('profiles')
        .select('work_id_last4')
        .eq('id', profileId)
        .single()
      if (profileError) throw profileError

      const token = signNotMeToken(linkId, getServerEnv().NAO_FUI_EU_TOKEN_SECRET)
      await enqueueEmail({
        event: 'new_device',
        dedupeKey: `new_device:${sessionId}`,
        recipientId: profileId,
        payload: {
          signedInAt: new Date().toISOString(),
          browser,
          os,
          workIdLast4: profile.work_id_last4,
          isShared,
          notMeUrl: notMeUrl(getPublicEnv().NEXT_PUBLIC_APP_URL, token),
        },
      })
    },
  }
}

/**
 * Sign in with company email + work ID (ADR-005). Any invalid input, unknown email, wrong work
 * ID or deactivated account returns the same `invalid` state (Figma 166:159).
 */
export async function signInAction(
  _previous: SignInFormState,
  form: FormData,
): Promise<SignInFormState> {
  const rawEmail = form.get('email')
  const typedEmail = typeof rawEmail === 'string' ? rawEmail : ''
  const parsed = parseSignInForm(form)
  if (!parsed.success) return { status: 'invalid', email: typedEmail }

  const requestHeaders = await headers()
  const cookieStore = await cookies()
  const existingKey = cookieStore.get(DEVICE_COOKIE)?.value
  const deviceKey = existingKey && uuid.safeParse(existingKey).success ? existingKey : randomUUID()
  const userAgent = requestHeaders.get('user-agent') ?? ''

  const result = await signIn(
    parsed.data,
    {
      ipHash: hashIp(clientIp(requestHeaders), getServerEnv().SUPABASE_SECRET_KEY),
      deviceKey,
      userAgent,
      os: osFromUserAgent(userAgent),
    },
    realDeps(),
  )

  if (result.status !== 'signed-in') return { ...result, email: typedEmail }

  cookieStore.set(DEVICE_COOKIE, deviceKey, deviceCookieOptions)
  cookieStore.set(APP_SESSION_COOKIE, result.session.sessionId, appSessionCookieOptions)
  // The language saved in the profile (TC-13) follows the person to every device (ADR-012).
  const { data: profile } = await createSupabaseAdminClient()
    .from('profiles')
    .select('locale')
    .eq('id', result.profileId)
    .maybeSingle()
  if (profile) cookieStore.set(LOCALE_COOKIE, profile.locale, localeCookieOptions)

  redirect(safeNextPath(parsed.data.next))
}

/** Ends this browser's app session with a reason, the Supabase session and the cookie. */
async function endThisSession(reason: 'sign_out' | 'timeout'): Promise<void> {
  const cookieStore = await cookies()
  const sessionId = cookieStore.get(APP_SESSION_COOKIE)?.value

  if (sessionId && uuid.safeParse(sessionId).success) {
    await createSupabaseAdminClient()
      .from('app_sessions')
      .update({ revoked_at: new Date().toISOString(), revoked_reason: reason })
      .eq('id', sessionId)
      .is('revoked_at', null)
  }

  const supabase = await createSupabaseServerClient()
  await supabase.auth.signOut()
  cookieStore.delete(APP_SESSION_COOKIE)
}

/** Sign out: ends the Supabase session and marks this browser's app session as signed out. */
export async function signOutAction(): Promise<void> {
  await endThisSession('sign_out')
  redirect('/sign-in')
}

/**
 * The browser timer on a shared device reached 15 minutes without use (#26): sign out and show
 * AC-03 «Sessão terminada». The device key stays, so the next sign-in isn't a new device.
 */
export async function signOutAfterTimeoutAction(): Promise<void> {
  await endThisSession('timeout')
  redirect('/sign-in?reason=timeout')
}

/**
 * Activity heartbeat from a shared device (#26): someone is working without navigating (e.g.
 * filling a log), so the server's idle check must not end the session. The proxy has already
 * recorded the use on this request; this reports whether the session is still open.
 */
export async function touchSessionAction(): Promise<'active' | 'ended'> {
  const sessionId = (await cookies()).get(APP_SESSION_COOKIE)?.value
  if (!sessionId || !uuid.safeParse(sessionId).success) return 'ended'
  const supabase = await createSupabaseServerClient()
  const { data: state } = await supabase.rpc('touch_app_session', { p_session_id: sessionId })
  return state === 'active' ? 'active' : 'ended'
}
