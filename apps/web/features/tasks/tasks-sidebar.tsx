'use client'

import { ChevronRight } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { cn } from '@/lib/utils'

const rowClasses =
  'flex h-8 w-full items-center gap-2 rounded-sm px-2 type-body-dense transition-colors duration-(--duration-hover) ease-standard'

function Row({
  href,
  label,
  count,
  current,
  icon,
}: {
  href: Route
  label: string
  count: number
  current: boolean
  icon?: boolean
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={current ? 'page' : undefined}
        className={cn(
          rowClasses,
          current
            ? 'bg-bg-selected text-text-brand'
            : 'text-text-primary hover:bg-bg-muted active:bg-bg-pressed',
        )}
      >
        {icon ? (
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-icon-default" />
        ) : null}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span
          className={cn('type-mono-sm', current ? 'text-text-secondary' : 'text-text-tertiary')}
        >
          {count}
        </span>
      </Link>
    </li>
  )
}

/**
 * «As minhas tarefas» sidebar (Figma TC-08 65:1080), desktop: the groups as filters
 * (`?group=`), then the sectors the técnico has access to, each opening on Setores.
 */
export function TasksSidebar({
  counts,
  access,
}: {
  counts: { all: number; today: number; upcoming: number; sector: number; done: number }
  access: readonly { id: string; name: string; machines: number }[]
}) {
  const t = useTranslations('tasks')
  const group = useSearchParams().get('group')

  return (
    <nav
      aria-label={t('filters')}
      className="hidden w-sidebar shrink-0 overflow-y-auto border-r border-border-default px-2 py-4 desktop:block"
    >
      <h2 className="px-2 pb-2 type-overline text-text-tertiary">{t('title')}</h2>
      <ul className="flex flex-col gap-0.5">
        <Row href="/my-tasks" label={t('all')} count={counts.all} current={!group} />
        <Row
          href="/my-tasks?group=today"
          label={t('todayNav')}
          count={counts.today}
          current={group === 'today'}
        />
        <Row
          href="/my-tasks?group=upcoming"
          label={t('upcomingNav')}
          count={counts.upcoming}
          current={group === 'upcoming'}
        />
        <Row
          href="/my-tasks?group=sector"
          label={t('sectorNav')}
          count={counts.sector}
          current={group === 'sector'}
        />
        <Row
          href="/my-tasks?group=done"
          label={t('doneNav')}
          count={counts.done}
          current={group === 'done'}
        />
      </ul>
      {access.length > 0 ? (
        <>
          <h2 className="px-2 pt-4 pb-2 type-overline text-text-tertiary">
            {t('mySectors', { count: access.length })}
          </h2>
          <ul className="flex flex-col gap-0.5">
            {access.map((sector) => (
              <Row
                key={sector.id}
                href={`/sectors?sector=${sector.id}` as Route}
                label={sector.name}
                count={sector.machines}
                current={false}
                icon
              />
            ))}
          </ul>
        </>
      ) : null}
    </nav>
  )
}
