import { isDispatcherAuthorised } from '@/features/notifications/dispatcher-auth'
import { runDispatcher } from '@/features/notifications/server'
import { getServerEnv } from '@/lib/env/server'

/**
 * Dispatcher (ADR-007): sends due notifications. Called by the pg_cron backstop through pg_net,
 * with `Authorization: Bearer <DISPATCHER_SECRET>`. Guide: docs/guides/notifications.md
 */
export async function POST(request: Request) {
  if (
    !isDispatcherAuthorised(request.headers.get('authorization'), getServerEnv().DISPATCHER_SECRET)
  ) {
    return Response.json({ error: 'unauthorised' }, { status: 401 })
  }

  try {
    const summary = await runDispatcher()
    return Response.json(summary)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    console.error(`[notifications] dispatcher failed — ${detail}`)
    return Response.json({ error: 'dispatch failed' }, { status: 500 })
  }
}
