import type { NextRequest } from 'next/server'

import { refreshSession } from '@/lib/supabase/proxy'

/**
 * Next.js 16 proxy (formerly middleware). For now it only keeps the Supabase session fresh.
 * Redirecting signed-out people to sign-in arrives with the sign-in screens (#23), so the app is
 * never locked without a way in. Guide: docs/guides/auth.md
 */
export async function proxy(request: NextRequest) {
  const { response } = await refreshSession(request)
  return response
}

export const config = {
  // Everything except build files, the service worker, icons, the manifest and static files.
  matcher: [
    '/((?!_next/static|_next/image|serwist|icons|manifest.webmanifest|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico|txt)$).*)',
  ],
}
