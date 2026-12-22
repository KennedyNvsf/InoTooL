import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'

import { isUuid } from '@/features/floor/types'
import { PageHeader } from '@/features/shell/page-header'
import { readPanel } from '@/features/shell/panel-url'
import { RightPanel } from '@/features/shell/right-panel'
import { TaskPanelBody, TaskPanelFooter, taskPanelHeading } from '@/features/tasks/task-panel'
import { getTaskDetail } from '@/features/tasks/task-queries'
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
 * URL (`?group=today | upcoming | sector | done`); a task opens in the panel (TC-03,
 * `?panel=task&task=<id>`, #90).
 */
export default async function MyTasksPage({ searchParams }: MyTasksPageProps) {
  const me = await getCurrentPerson()
  if (!me) redirect('/sign-in')
  const params = await searchParams
  const raw = params['group']
  const group = readTaskGroup(typeof raw === 'string' ? raw : null)
  const panel = readPanel(
    new URLSearchParams(
      Object.entries(params).flatMap(([key, value]) =>
        typeof value === 'string' ? [[key, value]] : [],
      ),
    ),
  )
  const open =
    panel?.kind === 'task' && isUuid(panel.taskId) ? await getTaskDetail(panel.taskId, me) : null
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
      <MyTaskGroups tasks={tasks} group={group} selectedId={open?.id ?? null} />
      <RightPanel
        content={
          open
            ? {
                ...(await taskPanelHeading(open)),
                body: <TaskPanelBody task={open} />,
                footer: <TaskPanelFooter task={open} />,
              }
            : null
        }
      />
    </>
  )
}
