import type { Route } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import type { HealthState } from '@inotool/domain'

import { EmptyState } from '@/components/states/empty-state'
import { HealthMark } from '@/components/status/status-badge'
import { Avatar } from '@/components/ui/avatar'
import { floorTotals, type FloorSector } from '@/features/floor/types'
import { PageHeader } from '@/features/shell/page-header'
import { withPanel } from '@/features/shell/panel-url'
import { TaskRows } from '@/features/tasks/task-views'
import type { MyTask } from '@/features/tasks/types'
import { initialsOf } from '@/lib/auth/current-person'
import { formatHours } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CircleCheck } from 'lucide-react'

import { healthCards, type Activity, type HealthCard } from './types'

type Translate = Awaited<ReturnType<typeof getTranslations<'overview'>>>

const CARD_COUNT_CLASS: Record<HealthState, string> = {
  overdue: 'text-status-danger-fg',
  due_soon: 'text-text-primary',
  ok: 'text-text-primary',
  no_plan: 'text-text-primary',
}

/** Chips on the floor map: colour only adds to the mark and the word in its accessible name. */
const CHIP_CLASS: Record<HealthState, string> = {
  overdue: 'border-transparent bg-status-danger-bg',
  due_soon: 'border-transparent bg-status-warning-bg',
  ok: 'border-border-default bg-bg-default',
  no_plan: 'border-border-default bg-bg-subtle',
}

function machineHref(sectorId: string, areaId: string, machineId: string): Route {
  return `/sectors${withPanel(new URLSearchParams({ sector: sectorId, area: areaId }), {
    kind: 'machine',
    machineId,
  })}` as Route
}

function Section({
  title,
  hint,
  action,
  children,
  className,
}: {
  title: string
  hint?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn('flex flex-col gap-4 rounded-lg border border-border-default p-5', className)}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="type-heading text-text-primary">{title}</h2>
          {hint ? <p className="type-body-sm text-text-secondary">{hint}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

function Card({ card, t }: { card: HealthCard; t: Translate }) {
  const detail =
    card.count === 0
      ? t('cardNone')
      : card.health === 'ok'
        ? t('cardOk')
        : card.count > card.machines.length
          ? t('cardMore', {
              list: card.machines.join(', '),
              count: card.count - card.machines.length,
            })
          : card.machines.join(', ')
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border-default p-5">
      <span className="flex items-center gap-2 type-label-sm text-text-primary">
        <HealthMark health={card.health} />
        {t(`cards.${card.health}`)}
      </span>
      <span className={cn('type-title-l tabular-nums', CARD_COUNT_CLASS[card.health])}>
        {card.count}
      </span>
      <span className="type-body-sm text-text-secondary">{detail}</span>
    </li>
  )
}

function FloorMap({ sectors, t }: { sectors: readonly FloorSector[]; t: Translate }) {
  if (floorTotals(sectors).machines === 0) {
    return <p className="type-body-sm text-text-secondary">{t('mapEmpty')}</p>
  }
  return (
    <div className="flex flex-col divide-y divide-border-default">
      {sectors.map((sector) =>
        sector.areas.some((area) => area.machines.length > 0) ? (
          <div key={sector.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
            <h3 className="type-overline text-text-tertiary">{sector.name}</h3>
            {sector.areas.map((area) =>
              area.machines.length > 0 ? (
                <div key={area.id} className="flex flex-col gap-2 @xl:flex-row @xl:gap-4">
                  <span className="w-20 shrink-0 pt-1.5 type-body-sm text-text-secondary">
                    {area.name}
                  </span>
                  <ul className="flex flex-wrap gap-2">
                    {area.machines.map((machine) => (
                      <li key={machine.id}>
                        <Link
                          href={machineHref(sector.id, area.id, machine.id)}
                          className={cn(
                            'flex min-h-control-md items-center gap-2 rounded-sm border px-2.5 type-mono text-text-primary transition-colors duration-(--duration-hover) ease-standard hover:border-border-strong',
                            CHIP_CLASS[machine.health],
                          )}
                        >
                          <HealthMark health={machine.health} />
                          {machine.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null,
            )}
          </div>
        ) : null,
      )}
    </div>
  )
}

function ActivityList({
  items,
  t,
  locale,
}: {
  items: readonly Activity[]
  t: Translate
  locale: 'pt' | 'en'
}) {
  if (items.length === 0) {
    return <p className="type-body-sm text-text-secondary">{t('activityEmpty')}</p>
  }
  const when = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Lisbon',
  })
  const text = (item: Activity): string => {
    const who = item.who || t('someone')
    switch (item.kind) {
      case 'logged':
        return t(item.voided ? 'loggedVoided' : 'logged', { who, task: item.task })
      case 'note':
        return t('note', { who })
      case 'assigned':
        return t('assigned', { who, task: item.task, to: item.to || t('someone') })
      case 'hours':
        return t('hours', { who, reading: formatHours(item.reading, locale) })
    }
  }
  return (
    <ul className="flex flex-col divide-y divide-border-default">
      {items.map((item, index) => (
        <li key={`${item.kind}-${item.at}-${String(index)}`} className="flex gap-3 py-3 first:pt-0">
          <Avatar initials={item.who ? initialsOf(item.who) : '?'} size="sm" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="type-body-sm text-text-primary">{text(item)}</span>
            {item.kind === 'note' ? (
              <span className="line-clamp-2 type-body-sm text-text-secondary">{item.body}</span>
            ) : null}
            <span className="type-mono-sm text-text-secondary">
              {item.machine} · {when.format(new Date(item.at))}
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}

/**
 * TL-01 «Visão geral» (Figma 30:71, #113): the floor at a glance for the Team Lead. Cards by
 * health, the floor map (each machine opens its panel in Setores), recent activity, and the tasks
 * that need attention (`?tasks=all` for every open task, the former «Tarefas» page).
 */
export async function OverviewView({
  sectors,
  tasks,
  scope,
  activity,
}: {
  sectors: readonly FloorSector[]
  tasks: readonly MyTask[]
  scope: 'attention' | 'all'
  activity: readonly Activity[]
}) {
  const t = await getTranslations('overview')
  const locale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const cards = healthCards(sectors)
  const totals = floorTotals(sectors)
  const count = (health: HealthState) => cards.find((card) => card.health === health)?.count ?? 0
  const date = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Lisbon',
  }).format(new Date())

  return (
    <>
      <PageHeader
        overline={date}
        title={t('title')}
        summary={t('summary', {
          machines: totals.machines,
          sectors: totals.sectors,
          overdue: count('overdue'),
          dueSoon: count('due_soon'),
        })}
      />
      <ul className="grid grid-cols-1 gap-4 tablet:grid-cols-2 desktop:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.health} card={card} t={t} />
        ))}
      </ul>
      <div className="grid grid-cols-1 gap-4 desktop:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Section title={t('map')} hint={t('mapHint')} className="@container">
          <FloorMap sectors={sectors} t={t} />
        </Section>
        <Section title={t('activity')}>
          <ActivityList items={activity} t={t} locale={locale} />
        </Section>
      </div>
      <Section
        title={scope === 'all' ? t('allTasks') : t('attention')}
        hint={scope === 'all' ? t('allTasksHint') : t('attentionHint')}
        action={
          <Link
            href={scope === 'all' ? '/' : '/?tasks=all'}
            className="rounded-sm type-label-sm text-text-brand underline-offset-4 hover:underline"
          >
            {scope === 'all' ? t('seeAttention') : t('seeAll')}
          </Link>
        }
      >
        {tasks.length > 0 ? (
          <TaskRows tasks={tasks} />
        ) : (
          <EmptyState
            icon={<CircleCheck />}
            title={scope === 'all' ? t('tasksEmpty') : t('attentionEmpty')}
            description={t('attentionEmptyBody')}
          />
        )}
      </Section>
    </>
  )
}
