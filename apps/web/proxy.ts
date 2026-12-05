import { NextResponse, type NextRequest } from 'next/server'

import { APP_SESSION_COOKIE } from '@/features/auth/cookies'
import { sharedIdleMs } from '@/features/auth/shared-session'
import { requiresSignIn } from '@/features/shell/navigation'
import { refreshSession } from '@/lib/supabase/proxy'

/**
 * Next.js 16 proxy (formerly middleware). Keeps the Supabase session fresh and sends signed-out
 * people from the app's sections to sign-in, remembering where they were going. Optimistic only:
 * the (app) layout checks the person on the server, and RLS guards the data. Guide:
 * docs/guides/auth.md
 */
export async function proxy(request: NextRequest) {
  const { response, user, ended } = await refreshSession(request, {
    idleMs: sharedIdleMs(process.env['E2E_MODE'] === '1'),
  })

  // A Server Action (e.g. the timer's own sign-out) is never answered with a redirect: the
  // session is already cleared above, and the action finishes and navigates itself (#26).
  const isServerAction = request.headers.has('next-action')

  if (!user && !isServerAction && requiresSignIn(request.nextUrl.pathname)) {
    const signIn = new URL('/sign-in', request.url)
    signIn.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`)
    // AC-03 «Sessão terminada» when a shared device timed out (#26).
    if (ended === 'timeout') signIn.searchParams.set('reason', 'timeout')
    const redirect = NextResponse.redirect(signIn)
    // Keep the cleared session cookies on the redirect.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie)
    if (ended) redirect.cookies.delete(APP_SESSION_COOKIE)
    return redirect
  }

  return response
}

export const config = {
  // Everything except build files, the service worker, icons, the manifest and static files.
  matcher: [
    '/((?!_next/static|_next/image|serwist|icons|manifest.webmanifest|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico|txt)$).*)',
  ],
}
