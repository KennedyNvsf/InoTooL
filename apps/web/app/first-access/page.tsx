import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { APP_SESSION_COOKIE } from '@/features/auth/cookies'
import { FirstAccessView } from '@/features/first-access/first-access-view'
import { getCurrentPerson } from '@/lib/auth/current-person'
import { getPublicEnv } from '@/lib/env/public'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('firstAccess')
  return { title: t('pageTitle') }
}

type FirstAccessPageProps = { searchParams: Promise<{ step?: string }> }

/**
 * First access (#27), shown once before the app: the (app) layout sends people here until
 * `onboarded_at` is set. Guide: docs/guides/auth.md.
 */
export default async function FirstAccessPage({ searchParams }: FirstAccessPageProps) {
  const person = await getCurrentPerson()
  if (!person) redirect('/sign-in')
  if (person.onboarded) redirect('/')

  const { step } = await searchParams
  const t = await getTranslations('firstAccess')
  const supabase = await createSupabaseServerClient()
  const sessionId = (await cookies()).get(APP_SESSION_COOKIE)?.value ?? null

  const [{ data: profile }, { data: access }, { data: leads }, { data: session }] =
    await Promise.all([
      supabase.from('profiles').select('email, work_id_last4').eq('id', person.id).single(),
      supabase.from('sector_access').select('sectors(name, position)').eq('profile_id', person.id),
      // A técnico can't read other profiles through RLS; only the Team Lead names are needed.
      createSupabaseAdminClient()
        .from('profiles')
        .select('full_name')
        .eq('role', 'team_lead')
        .eq('is_active', true)
        .neq('id', person.id)
        .order('full_name'),
      sessionId
        ? supabase.from('app_sessions').select('is_shared').eq('id', sessionId).maybeSingle()
        : Promise.resolve({ data: null }),
    ])

  const sectorNames = (access ?? [])
    .map((row) => row.sectors)
    .sort((a, b) => a.position - b.position)
    .map((sector) => sector.name)

  return (
    <FirstAccessView
      step={step === '2' ? 2 : 1}
      fullName={person.fullName}
      initials={person.initials}
      role={person.role}
      email={profile?.email ?? ''}
      workIdLast4={profile?.work_id_last4 ?? ''}
      sectors={
        person.role === 'tecnico' ? sectorNames.join(', ') || t('noSectors') : t('allSectors')
      }
      lead={leads && leads.length > 0 ? leads.map((row) => row.full_name).join(', ') : null}
      sharedDevice={session?.is_shared ?? false}
      vapidKey={getPublicEnv().NEXT_PUBLIC_VAPID_PUBLIC_KEY}
    />
  )
}
