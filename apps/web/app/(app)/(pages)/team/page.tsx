import { Users } from 'lucide-react'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/states/empty-state'
import { PageHeader } from '@/features/shell/page-header'
import { AddPersonButton, TeamView } from '@/features/team/team-view'
import type { TeamPerson } from '@/features/team/types'
import { getCurrentPerson, initialsOf } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('team')
  return { title: t('title') }
}

/**
 * Team TL-03 / TL-13 (#29). Only Team Leads manage the team (brief §3): RLS lets them read every
 * profile and grant, and the writes check them again in the database. Others see why they can't.
 * Guide: docs/guides/team.md.
 */
export default async function TeamPage() {
  const me = await getCurrentPerson()
  if (!me) redirect('/sign-in')
  const t = await getTranslations('team')

  if (me.role !== 'team_lead') {
    return (
      <>
        <PageHeader overline={t('overline')} title={t('title')} />
        <EmptyState icon={<Users />} title={t('onlyLead')} description={t('onlyLeadBody')} />
      </>
    )
  }

  const supabase = await createSupabaseServerClient()
  const [{ data: profiles }, { data: access }, { data: sectors }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, email, work_id_last4, role, is_active, created_at, created_by')
      .order('full_name'),
    supabase.from('sector_access').select('profile_id, sector_id'),
    supabase.from('sectors').select('id, name, position').order('position'),
  ])

  const names = new Map((profiles ?? []).map((row) => [row.id, row.full_name]))
  const people: TeamPerson[] = (profiles ?? []).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    initials: initialsOf(row.full_name),
    email: row.email,
    workIdLast4: row.work_id_last4,
    role: row.role,
    isActive: row.is_active,
    sectorIds: (access ?? [])
      .filter((grant) => grant.profile_id === row.id)
      .map((grant) => grant.sector_id),
    addedBy: row.created_by ? (names.get(row.created_by) ?? null) : null,
    addedAt: row.created_at,
  }))
  const active = people.filter((person) => person.isActive)
  const count = (role: TeamPerson['role']) => active.filter((person) => person.role === role).length

  return (
    <>
      <PageHeader
        overline={t('overline')}
        title={t('title')}
        summary={t('summary', {
          people: active.length,
          tecnicos: count('tecnico'),
          leads: count('team_lead'),
          consulta: count('consulta'),
        })}
        actions={<AddPersonButton />}
      />
      <TeamView
        people={people}
        sectors={(sectors ?? []).map((sector) => ({ id: sector.id, name: sector.name }))}
        meId={me.id}
      />
    </>
  )
}
