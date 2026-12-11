import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'

import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

/** How long the link to the file works: enough to open it, too short to share. */
const SIGNED_SECONDS = 300

/**
 * «Abrir PDF» (#63): sends the signed-in person to a 5-minute signed URL for the guide's PDF, so
 * the browser or the phone's own viewer opens it. The guide is read with the person's session
 * (RLS: everyone active); the file itself stays in the private bucket and is never public.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) return new NextResponse(null, { status: 404 })
  const me = await getCurrentPerson()
  if (!me) return NextResponse.redirect(new URL('/sign-in', request.url))

  const supabase = await createSupabaseServerClient()
  const { data: guide } = await supabase
    .from('guides')
    .select('storage_path')
    .eq('id', id)
    .maybeSingle()
  if (!guide?.storage_path) return new NextResponse(null, { status: 404 })

  const { data, error } = await supabase.storage
    .from('guides')
    .createSignedUrl(guide.storage_path, SIGNED_SECONDS)
  if (error) return new NextResponse(null, { status: 502 })
  const response = NextResponse.redirect(data.signedUrl, 303)
  response.headers.set('Cache-Control', 'no-store')
  return response
}
