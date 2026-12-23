import type { Metadata, Route } from 'next'
import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'

import { isUuid } from '@/features/floor/types'
import { PageHeader } from '@/features/shell/page-header'
import { readPanel, withPanel } from '@/features/shell/panel-url'
import { RightPanel } from '@/features/shell/right-panel'
import { CorrectLogForm } from '@/features/tasks/correct-log-form'
import { LogForm } from '@/features/tasks/log-form'
import {
  getLogCorrectionDraft,
  getLogSummary,
  getTemplateFields,
} from '@/features/tasks/log-queries'
import {
  CorrectLogFooter,
  LogDoneBody,
  LogDoneFooter,
  LogFormFooter,
  TaskPanelBody,
  TaskPanelFooter,
  taskPanelHeading,
} from '@/features/tasks/task-panel'
import { getTaskDetail } from '@/features/tasks/task-queries'
import { getMyTasks } from '@/features/tasks/queries'
import { MyTaskGroups } from '@/features/tasks/task-views'
import { readTaskGroup } from '@/features/tasks/types'
import { getCurrentPerson } from '@/lib/auth/current-person'

type PanelContent = { title: string; subtitle?: string; body: ReactNode; footer: ReactNode }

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
  const [tasks, t, tl, locale] = await Promise.all([
    getMyTasks(me),
    getTranslations('tasks'),
    getTranslations('logForm'),
    getLocale(),
  ])
  const step = params['step']
  const logParam = params['log']

  // Links inside the panel keep the group filter.
  const base = new URLSearchParams(group ? { group } : {})
  const taskUrl = (taskId: string, extra: Record<string, string> = {}): Route => {
    const next = new URLSearchParams(withPanel(base, { kind: 'task', taskId }).slice(1))
    for (const [key, value] of Object.entries(extra)) next.set(key, value)
    return `/my-tasks?${next.toString()}` as Route
  }
  const listUrl = `/my-tasks${base.size > 0 ? `?${base.toString()}` : ''}` as Route

  let content: PanelContent | null = null
  if (open && step === 'log' && open.canLog && open.templateVersionId) {
    const fields = await getTemplateFields(open.templateVersionId)
    if (fields) {
      content = {
        title: tl('title'),
        subtitle: `${open.machineLabel} · ${open.title}`,
        body: (
          <LogForm
            taskId={open.id}
            templateVersionId={open.templateVersionId}
            model={open.model}
            fields={fields}
            previousReading={open.currentHours}
            author={{ id: me.id, name: me.fullName }}
            machineLabel={open.machineLabel}
            title={open.title}
            doneHref={taskUrl(open.id, { step: 'done', log: '{log}' }).replace(
              '%7Blog%7D',
              '{log}',
            )}
          />
        ),
        footer: <LogFormFooter taskId={open.id} backHref={taskUrl(open.id)} listHref={listUrl} />,
      }
    }
  } else if (open && step === 'done' && typeof logParam === 'string' && isUuid(logParam)) {
    const log = await getLogSummary(logParam, me)
    if (log) {
      const next = [
        ...tasks.today,
        ...tasks.upcoming,
        ...tasks.sectors.flatMap((s) => s.tasks),
      ].find((candidate) => candidate.id !== open.id)
      content = {
        title: log.title,
        subtitle: `${log.machineLabel} · ${tl('doneSubtitle')}`,
        body: (
          <LogDoneBody log={log} correctHref={taskUrl(open.id, { step: 'correct', log: log.id })} />
        ),
        footer: <LogDoneFooter listHref={listUrl} nextHref={next ? taskUrl(next.id) : null} />,
      }
    }
  } else if (open && step === 'correct' && typeof logParam === 'string' && isUuid(logParam)) {
    // TC-14 (#94): only when this person may correct the log; otherwise the task panel.
    const draft = await getLogCorrectionDraft(logParam, me)
    if (draft?.taskId === open.id) {
      const doneHref = taskUrl(open.id, { step: 'done', log: draft.id })
      content = {
        title: tl('correctTitle'),
        subtitle: `${draft.machineLabel} · ${draft.title}`,
        body: <CorrectLogForm key={draft.id} draft={draft} doneHref={doneHref} />,
        footer: <CorrectLogFooter backHref={doneHref} />,
      }
    }
  }
  if (open && !content) {
    content = {
      ...(await taskPanelHeading(open)),
      body: <TaskPanelBody task={open} />,
      footer: <TaskPanelFooter task={open} logHref={taskUrl(open.id, { step: 'log' })} />,
    }
  }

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
      <RightPanel content={content} />
    </>
  )
}
