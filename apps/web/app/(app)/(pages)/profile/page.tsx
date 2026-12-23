import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'

import { APP_SESSION_COOKIE } from '@/features/auth/cookies'
import { browserFromUserAgent } from '@/features/auth/request-meta'
import { ProfileView } from '@/features/profile/profile-view'
import { getCurrentPerson } from '@/lib/auth/current-person'
import { getPublicEnv } from '@/lib/env/public'
import { formatShortDate, formatTime } from '@/lib/format'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('shell.pages')
  return { title: t('profile.title') }
}

const MOBILE_OS = new Set(['iPhone', 'iPad', 'Android'])

/**
 * Profile TC-13 (#28): the signed-in person's data for `ProfileView`. Reached from the user menu
 * and the phone's Perfil tab. Guide: docs/guides/auth.md.
 */
export default async function ProfilePage() {
  const person = await getCurrentPerson()
  if (!person) redirect('/sign-in')

  const t = await getTranslations('profile')
  const tFirst = await getTranslations('firstAccess')
  const locale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const currentSession = (await cookies()).get(APP_SESSION_COOKIE)?.value
  const supabase = await createSupabaseServerClient()

  const [
    { data: profile },
    { data: access },
    { data: prefs },
    { data: sessions },
    { data: leads },
  ] = await Promise.all([
    supabase.from('profiles').select('email, work_id_last4').eq('id', person.id).single(),
    supabase.from('sector_access').select('sectors(name, position)').eq('profile_id', person.id),
    supabase
      .from('notification_prefs')
      .select('email_enabled')
      .eq('profile_id', person.id)
      .maybeSingle(),
    supabase
      .from('app_sessions')
      .select('id, last_seen_at, is_shared, app_devices(os, user_agent)')
      .eq('profile_id', person.id)
      .is('revoked_at', null)
      .order('last_seen_at', { ascending: false }),
    // A técnico can't read other profiles through RLS; only the Team Lead names are needed.
    createSupabaseAdminClient()
      .from('profiles')
      .select('full_name')
      .eq('role', 'team_lead')
      .eq('is_active', true)
      .neq('id', person.id)
      .order('full_name'),
  ])

  const sectorNames = (access ?? [])
    .map((row) => row.sectors)
    .sort((a, b) => a.position - b.position)
    .map((sector) => sector.name)

  return (
    <ProfileView
      fullName={person.fullName}
      initials={person.initials}
      roleLabel={tFirst(`roles.${person.role}`)}
      workIdLast4={profile?.work_id_last4 ?? ''}
      email={profile?.email ?? ''}
      sectors={
        person.role === 'tecnico'
          ? sectorNames.join(', ') || tFirst('noSectors')
          : tFirst('allSectors')
      }
      lead={leads && leads.length > 0 ? leads.map((row) => row.full_name).join(', ') : null}
      emailEnabled={prefs?.email_enabled ?? true}
      locale={locale}
      vapidKey={getPublicEnv().NEXT_PUBLIC_VAPID_PUBLIC_KEY}
      sessions={(sessions ?? [])
        .map((session) => {
          const current = session.id === currentSession
          const os = session.app_devices.os ?? '—'
          return {
            id: session.id,
            current,
            shared: session.is_shared,
            mobile: MOBILE_OS.has(os),
            browser: browserFromUserAgent(session.app_devices.user_agent ?? ''),
            os,
            when: current
              ? t('now')
              : `${formatShortDate(session.last_seen_at, locale)} · ${formatTime(session.last_seen_at, locale)}`,
          }
        })
        .sort((a, b) => Number(b.current) - Number(a.current))}
    />
  )
}
