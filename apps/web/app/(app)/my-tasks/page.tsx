import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'

import { PageHeader } from '@/features/shell/page-header'
import { getMyTasks } from '@/features/tasks/queries'
import { MyTaskGroups } from '@/features/tasks/task-views'
import { readTaskGroup } from '@/features/tasks/types'
import { getCurrentPerson } from '@/lib/auth/current-person'

type MyTasksPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('tasks')
  return { title: t('title') }
}

/**
 * As minhas tarefas (#89): TC-02 (phone 63:330), TC-07 (tablet 65:710), TC-08 (laptop 65:1080),
 * empty TC-09 (163:1121) and loading TC-10 (163:1245, loading.tsx). The group filter lives in the
 * URL (`?group=today | upcoming | sector | done`).
 */
export default async function MyTasksPage({ searchParams }: MyTasksPageProps) {
  const me = await getCurrentPerson()
  if (!me) redirect('/sign-in')
  const raw = (await searchParams)['group']
  const group = readTaskGroup(typeof raw === 'string' ? raw : null)
  const [tasks, t, locale] = await Promise.all([
    getMyTasks(me),
    getTranslations('tasks'),
    getLocale(),
  ])

  const date = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Lisbon',
  }).format(new Date())
  const assigned = tasks.today.length + tasks.upcoming.length
  const summary = [
    me.fullName,
    t('assignedCount', { count: assigned }),
    ...(tasks.access.length > 0
      ? [t('accessTo', { sectors: tasks.access.map((sector) => sector.name).join(', ') })]
      : []),
  ].join(' · ')

  return (
    <>
      <PageHeader overline={date} title={t('title')} summary={summary} />
      <MyTaskGroups tasks={tasks} group={group} />
    </>
  )
}
