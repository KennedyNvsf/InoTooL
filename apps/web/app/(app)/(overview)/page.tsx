import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { getFloor } from '@/features/floor/queries'
import { getOverviewTasks, getRecentActivity } from '@/features/overview/queries'
import { OverviewView } from '@/features/overview/overview-view'
import { readTaskScope } from '@/features/overview/types'
import { PlaceholderPage } from '@/features/shell/placeholder-page'
import { getCurrentPerson } from '@/lib/auth/current-person'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('overview')
  return { title: t('title') }
}

type OverviewPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * «/»: TL-01 for the Team Lead (#113). A técnico's start is «As minhas tarefas»; Consulta keeps the
 * placeholder until CO-01 (#118), which reads the floor without people's names.
 */
export default async function OverviewPage({ searchParams }: OverviewPageProps) {
  const me = await getCurrentPerson()
  if (!me) redirect('/sign-in')
  if (me.role === 'tecnico') redirect('/my-tasks')
  if (me.role !== 'team_lead') return <PlaceholderPage section="overview" />

  const params = await searchParams
  const scope = readTaskScope(typeof params['tasks'] === 'string' ? params['tasks'] : null)
  const [{ sectors }, tasks, activity] = await Promise.all([
    getFloor(),
    getOverviewTasks(me, scope),
    getRecentActivity(),
  ])
  return <OverviewView sectors={sectors} tasks={tasks} scope={scope} activity={activity} />
}
