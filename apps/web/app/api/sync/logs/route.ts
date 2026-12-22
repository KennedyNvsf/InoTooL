import { cookies } from 'next/headers'
import { z } from 'zod'

import { syncBatchSchema } from '@inotool/validation'

import { APP_SESSION_COOKIE } from '@/features/auth/cookies'
import { syncLogs } from '@/features/logs/sync-server'
import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

/** A full batch of 50 logs with notes fits well within this. */
const MAX_BODY_BYTES = 512 * 1024

/**
 * `POST /api/sync/logs` (ADR-008, #88): every log, online or offline, reaches the server here.
 * Same-origin JSON only (the session cookie is SameSite=Lax, and a cross-site JSON POST needs a
 * preflight this route never answers); the person's own session; one result per log in
 * recorded order. Guide: docs/guides/logging-and-sync.md
 */
export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return Response.json({ error: 'unsupported media type' }, { status: 415 })
  }
  const length = Number(request.headers.get('content-length') ?? '0')
  if (length > MAX_BODY_BYTES) {
    return Response.json({ error: 'too large' }, { status: 413 })
  }

  const me = await getCurrentPerson()
  if (!me) return Response.json({ error: 'unauthorised' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'invalid json' }, { status: 400 })
  }
  const batch = syncBatchSchema.safeParse(body)
  if (!batch.success) return Response.json({ error: 'invalid batch' }, { status: 400 })

  const sessionCookie = (await cookies()).get(APP_SESSION_COOKIE)?.value
  const appSessionId = z.uuid().safeParse(sessionCookie).success ? (sessionCookie ?? null) : null

  const supabase = await createSupabaseServerClient()
  const results = await syncLogs(supabase, batch.data, appSessionId)
  return Response.json({ results }, { headers: { 'Cache-Control': 'no-store' } })
}
