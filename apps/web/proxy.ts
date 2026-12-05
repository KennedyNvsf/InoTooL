import { NextResponse, type NextRequest } from 'next/server'

import { requiresSignIn } from '@/features/shell/navigation'
import { refreshSession } from '@/lib/supabase/proxy'

/**
 * Next.js 16 proxy (formerly middleware). Keeps the Supabase session fresh and sends signed-out
 * people from the app's sections to sign-in, remembering where they were going. Optimistic only:
 * the (app) layout checks the person on the server, and RLS guards the data. Guide:
 * docs/guides/auth.md
 */
export async function proxy(request: NextRequest) {
  const { response, user } = await refreshSession(request)

  if (!user && requiresSignIn(request.nextUrl.pathname)) {
    const signIn = new URL('/sign-in', request.url)
    signIn.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`)
    return NextResponse.redirect(signIn)
  }

  return response
}

export const config = {
  // Everything except build files, the service worker, icons, the manifest and static files.
  matcher: [
    '/((?!_next/static|_next/image|serwist|icons|manifest.webmanifest|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico|txt)$).*)',
  ],
}
