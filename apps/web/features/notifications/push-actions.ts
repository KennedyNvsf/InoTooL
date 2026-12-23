'use server'

import { z } from 'zod'

import { createSupabaseServerClient } from '@/lib/supabase/server'

/**
 * «Notificações no telemóvel» (#96). Saves or removes this browser's push subscription with the
 * person's own session; the functions set `notification_prefs.push_enabled` too. The endpoint
 * must be https (push services only); the database checks lengths again.
 */

const subscription = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  userAgent: z.string().max(300).optional(),
})

export async function savePushSubscriptionAction(raw: unknown): Promise<{ ok: boolean }> {
  const parsed = subscription.safeParse(raw)
  if (!parsed.success) return { ok: false }
  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.keys.p256dh,
    p_auth: parsed.data.keys.auth,
    ...(parsed.data.userAgent ? { p_user_agent: parsed.data.userAgent } : {}),
  })
  return { ok: !error }
}

export async function removePushSubscriptionAction(raw: unknown): Promise<{ ok: boolean }> {
  const parsed = z.url().max(1000).safeParse(raw)
  if (!parsed.success) return { ok: false }
  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.rpc('remove_push_subscription', { p_endpoint: parsed.data })
  return { ok: !error }
}
