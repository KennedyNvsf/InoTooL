import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

import type { Database } from '@inotool/db-types'

import { APP_SESSION_COOKIE } from '@/features/auth/cookies'
import { getPublicEnv } from '@/lib/env/public'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Why this request found its app session over: idle on a shared device, or revoked. */
export type SessionEnded = 'timeout' | 'revoked' | null

/**
 * Refreshes the Supabase session on every request so Server Components always see a valid one
 * (they can't write cookies themselves). Returns the response to continue with and the user,
 * if any. Optimistic only: real permission checks happen in server code and RLS.
 *
 * It is also the server's check of this browser's app session (#26): each request records the
 * use, and a shared session idle longer than `idleMs`, or one revoked («Não fui eu», sign-out),
 * is signed out here, so its cookies are cleared even if the browser timer never ran.
 */
export async function refreshSession(
  request: NextRequest,
  {
    idleMs,
    requestHeaders = {},
  }: {
    idleMs: number
    /** Extra request headers for the page render, e.g. the CSP that carries the nonce (#30). */
    requestHeaders?: Record<string, string>
  },
) {
  // Re-read the request each time: setAll below updates its cookies.
  const forward = () => {
    const headers = new Headers(request.headers)
    for (const [name, value] of Object.entries(requestHeaders)) headers.set(name, value)
    return NextResponse.next({ request: { headers } })
  }
  let response = forward()
  const env = getPublicEnv()

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet, headers) => {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
          response = forward()
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options)
          }
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
        },
      },
    },
  )

  // getUser() checks the token with Supabase (getSession() would trust the cookie).
  const {
    data: { user },
  } = await supabase.auth.getUser()

  let ended: SessionEnded = null
  const appSessionId = request.cookies.get(APP_SESSION_COOKIE)?.value
  if (user && appSessionId && uuid.test(appSessionId)) {
    const { data: state } = await supabase.rpc('touch_app_session', {
      p_session_id: appSessionId,
      p_idle: `${Math.round(idleMs / 1000)} seconds`,
    })
    if (state === 'expired' || state === 'revoked') {
      ended = state === 'expired' ? 'timeout' : 'revoked'
      // Clears the Supabase cookies through setAll (the Auth session may already be gone).
      await supabase.auth.signOut({ scope: 'local' })
      response.cookies.delete(APP_SESSION_COOKIE)
    }
  }

  return { response, user: ended ? null : user, ended }
}
