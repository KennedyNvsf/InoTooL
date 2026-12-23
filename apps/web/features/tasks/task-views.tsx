import { ChevronRight, ClipboardCheck, Wrench } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/states/empty-state'
import { StatusBadge } from '@/components/status/status-badge'
import { Avatar } from '@/components/ui/avatar'
import { nextLong } from '@/features/shell/machine-list'
import { formatHours, formatShortDate } from '@/lib/format'
import { listItemStyle } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { panelTriggerKey, withPanel } from '@/features/shell/panel-url'

import { taskHealth, type DoneTask, type MyTask, type MyTasks, type TaskGroupKey } from './types'

type Shell = Awaited<ReturnType<typeof getTranslations<'shell'>>>
type Translate = Awaited<ReturnType<typeof getTranslations<'tasks'>>>
type Models = Awaited<ReturnType<typeof getTranslations<'models'>>>

/** A task opens in the panel (TC-03, #90), keeping the group filter. */
function taskHref(task: MyTask, group: TaskGroupKey | null): Route {
  const params = new URLSearchParams(group ? { group } : {})
  return `/my-tasks${withPanel(params, { kind: 'task', taskId: task.id })}` as Route
}

/** «A cada 90 dias», «A cada 1500 h», «A cada 30 dias ou 600 h». */
function interval(tm: Models, task: MyTask, numbers: Intl.NumberFormat): string {
  const days = task.intervalDays
  const hours = task.intervalHours
  if (days !== null && hours !== null) {
    return tm('planEvery', {
      interval: tm('planOr', {
        a: tm('planDays', { count: days }),
        b: tm('planHours', { count: numbers.format(hours) }),
      }),
    })
  }
  if (hours !== null)
    return tm('planEvery', { interval: tm('planHours', { count: numbers.format(hours) }) })
  return tm('planEvery', { interval: tm('planDays', { count: days ?? 0 }) })
}

/** The deadline as a date and «hoje / em 2 dias / há 3 dias», or the hours left. */
function due(ts: Shell, task: MyTask, locale: 'pt' | 'en', now: Date) {
  if (task.dueAt) {
    return { date: formatShortDate(task.dueAt, locale), relative: nextLong(ts, task.dueAt, now) }
  }
  if (task.hoursLeft !== null) {
    const hours = formatHours(Math.abs(task.hoursLeft), locale)
    return {
      date: null,
      relative:
        task.hoursLeft >= 0 ? ts('next.hoursLeft', { hours }) : ts('next.hoursOver', { hours }),
    }
  }
  return { date: null, relative: ts('next.none') }
}

/**
 * One task: a card on phones (Figma Task card, TC-02 63:330), a row from tablets (Task row,
 * TC-08 65:1080), switched by the list's own width.
 */
function TaskItem({
  task,
  group,
  selected,
  index,
  ts,
  t,
  tm,
  locale,
  now,
  numbers,
}: {
  task: MyTask
  group: TaskGroupKey | null
  selected: boolean
  index: number
  ts: Shell
  t: Translate
  tm: Models
  locale: 'pt' | 'en'
  now: Date
  numbers: Intl.NumberFormat
}) {
  const deadline = due(ts, task, locale, now)
  const subtitle = interval(tm, task, numbers)
  const assignee =
    task.assignee.kind === 'person'
      ? task.assignee
      : task.assignee.kind === 'hidden'
        ? { name: ts('assignedHidden'), initials: null }
        : { name: ts('unassigned'), initials: null }

  return (
    <li className="animate-list-in" style={listItemStyle(index)}>
      <Link
        href={taskHref(task, group)}
        scroll={false}
        aria-current={selected ? 'true' : undefined}
        data-panel-trigger={panelTriggerKey({ kind: 'task', taskId: task.id })}
        className={cn(
          'flex items-center gap-3 rounded-md border border-border-default px-4 py-3 transition-colors duration-(--duration-hover) ease-standard @2xl:gap-4',
          selected ? 'bg-bg-selected' : 'bg-bg-default hover:bg-bg-subtle active:bg-bg-pressed',
        )}
      >
        <span
          aria-hidden="true"
          className="hidden size-8 shrink-0 items-center justify-center rounded-sm border border-border-default text-icon-default @2xl:flex [&_svg]:size-4"
        >
          <Wrench />
        </span>
        {/* Phone: badge and deadline above the title. */}
        <span className="flex min-w-0 flex-1 flex-col gap-1.5 @2xl:gap-0.5">
          <span className="flex items-center justify-between gap-2 @2xl:hidden">
            <StatusBadge health={taskHealth(task.status)} />
            <span className="type-mono-sm text-text-secondary">{deadline.relative}</span>
          </span>
          <span className="type-body break-words text-text-primary @2xl:truncate">
            {task.title}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 type-body-sm text-text-secondary">
            <span className="type-mono text-text-primary @2xl:hidden">{task.machineLabel}</span>
            <span>{subtitle}</span>
          </span>
          {!task.assignedToMe && task.assignee.kind !== 'none' ? (
            <span className="flex items-center gap-2 type-body-sm text-text-secondary @2xl:hidden">
              {assignee.initials ? <Avatar initials={assignee.initials} size="sm" /> : null}
              {t('assignedTo', { name: assignee.name })}
            </span>
          ) : null}
        </span>
        {/* Tablet and up: the row's columns. */}
        <span className="hidden w-28 shrink-0 type-mono text-text-primary @2xl:block">
          {task.machineLabel}
        </span>
        <span className="hidden w-32 shrink-0 flex-col @2xl:flex">
          <span className="type-mono text-text-primary">{deadline.date ?? deadline.relative}</span>
          {deadline.date ? (
            // On the selected (bg/selected) row tertiary drops below 4.5:1 (TD-014).
            <span
              className={cn(
                'type-mono-sm',
                selected ? 'text-text-secondary' : 'text-text-tertiary',
              )}
            >
              {deadline.relative}
            </span>
          ) : null}
        </span>
        <span className="hidden w-28 shrink-0 @2xl:flex">
          <StatusBadge health={taskHealth(task.status)} />
        </span>
        <span className="hidden w-40 shrink-0 items-center gap-2 @4xl:flex">
          {assignee.initials ? <Avatar initials={assignee.initials} size="sm" /> : null}
          <span className="truncate type-body-dense text-text-primary">{assignee.name}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-icon-default" />
      </Link>
    </li>
  )
}

function DoneItem({ task, index, locale }: { task: DoneTask; index: number; locale: 'pt' | 'en' }) {
  return (
    <li
      className="flex animate-list-in items-center gap-3 rounded-md border border-border-default bg-bg-default px-4 py-3"
      style={listItemStyle(index)}
    >
      <ClipboardCheck aria-hidden="true" className="size-4 shrink-0 text-icon-default" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="type-body break-words text-text-primary">{task.title}</span>
        <span className="type-mono-sm text-text-secondary">{task.machineLabel}</span>
      </span>
      <span className="type-mono text-text-primary">
        {formatShortDate(task.recordedAt, locale)}
      </span>
    </li>
  )
}

function Group({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="type-overline text-text-tertiary">{title}</span>
        {hint ? <span className="type-body-sm text-text-secondary">{hint}</span> : null}
      </h2>
      {children}
    </section>
  )
}

/**
 * TC-02 / TC-07 / TC-08 (#89): the técnico's open tasks. `group` (the sidebar's filter, `?group=`)
 * shows one group; without it, today, the next days and each granted sector, then nothing else.
 * TC-09: «Para hoje» empty still shows the sector groups below it.
 */
export async function MyTaskGroups({
  tasks,
  group,
  selectedId = null,
}: {
  tasks: MyTasks
  group: TaskGroupKey | null
  /** The task open in the panel, marked in the list. */
  selectedId?: string | null
}) {
  const t = await getTranslations('tasks')
  const ts = await getTranslations('shell')
  const tm = await getTranslations('models')
  const locale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const numbers = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT')
  const now = new Date()
  const show = (key: TaskGroupKey) => group === null || group === key

  const list = (items: readonly MyTask[]) => (
    <ul className="@container flex flex-col gap-2">
      {items.map((task, index) => (
        <TaskItem
          key={task.id}
          task={task}
          group={group}
          selected={task.id === selectedId}
          index={index}
          ts={ts}
          t={t}
          tm={tm}
          locale={locale}
          now={now}
          numbers={numbers}
        />
      ))}
    </ul>
  )

  const nothingMine = tasks.today.length === 0 && tasks.upcoming.length === 0

  return (
    <div className="flex flex-col gap-6">
      {show('today') ? (
        tasks.today.length > 0 ? (
          <Group title={t('today')}>{list(tasks.today)}</Group>
        ) : group === 'today' || nothingMine ? (
          <EmptyState
            icon={<ClipboardCheck />}
            title={t('emptyTitle')}
            description={t('emptyBody')}
          />
        ) : null
      ) : null}
      {show('upcoming') && tasks.upcoming.length > 0 ? (
        <Group title={t('upcoming')}>{list(tasks.upcoming)}</Group>
      ) : null}
      {show('sector')
        ? tasks.sectors.map((sector) => (
            <Group
              key={sector.id}
              title={t('inSector', { sector: sector.name })}
              hint={t('inSectorHint')}
            >
              {list(sector.tasks)}
            </Group>
          ))
        : null}
      {group === 'done' ? (
        tasks.doneThisWeek.length > 0 ? (
          <Group title={t('doneWeek')}>
            <ul className="flex flex-col gap-2">
              {tasks.doneThisWeek.map((task, index) => (
                <DoneItem key={task.logId} task={task} index={index} locale={locale} />
              ))}
            </ul>
          </Group>
        ) : (
          <EmptyState
            icon={<ClipboardCheck />}
            title={t('doneEmpty')}
            description={t('doneEmptyBody')}
          />
        )
      ) : null}
    </div>
  )
}

/**
 * Task rows without the técnico's grouping (TL-01 «Requer atenção», #113): the same row as As
 * minhas tarefas, opening the task in its panel there.
 */
export async function TaskRows({ tasks }: { tasks: readonly MyTask[] }) {
  const t = await getTranslations('tasks')
  const ts = await getTranslations('shell')
  const tm = await getTranslations('models')
  const locale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const numbers = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT')
  const now = new Date()
  return (
    <ul className="@container flex flex-col gap-2">
      {tasks.map((task, index) => (
        <TaskItem
          key={task.id}
          task={task}
          group={null}
          selected={false}
          index={index}
          ts={ts}
          t={t}
          tm={tm}
          locale={locale}
          now={now}
          numbers={numbers}
        />
      ))}
    </ul>
  )
}
