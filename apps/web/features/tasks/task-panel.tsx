import { BookOpen, ClipboardPen } from 'lucide-react'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { StatusBadge } from '@/components/status/status-badge'
import { Button } from '@/components/ui/button'
import { DetailRow } from '@/components/ui/detail-row'
import { GuideCard, guideHref } from '@/features/guides/guide-card'
import { formatFileSize } from '@/features/guides/types'
import { nextLong } from '@/features/shell/machine-list'
import { formatHours, formatShortDate } from '@/lib/format'

import { taskHealth, type TaskDetail } from './types'

/** «Lubrificação dos fusos» · «F2 · Cont4 · A cada 90 dias». */
export async function taskPanelHeading(task: TaskDetail) {
  const tm = await getTranslations('models')
  const locale = await getLocale()
  const numbers = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT')
  return { title: task.title, subtitle: `${task.machineLabel} · ${interval(tm, task, numbers)}` }
}

type Models = Awaited<ReturnType<typeof getTranslations<'models'>>>

function interval(tm: Models, task: TaskDetail, numbers: Intl.NumberFormat): string {
  const { intervalDays: days, intervalHours: hours } = task
  if (days !== null && hours !== null) {
    return tm('planEvery', {
      interval: tm('planOr', {
        a: tm('planDays', { count: days }),
        b: tm('planHours', { count: numbers.format(hours) }),
      }),
    })
  }
  if (hours !== null) {
    return tm('planEvery', { interval: tm('planHours', { count: numbers.format(hours) }) })
  }
  return tm('planEvery', { interval: tm('planDays', { count: days ?? 0 }) })
}

/**
 * TC-03 (Figma 63:491; tablet panel in TC-07 65:710): the task's status and deadline, its
 * details, and the plan's guides. Notes and «Atribuída por» come with M5 (TD-034).
 */
export async function TaskPanelBody({ task }: { task: TaskDetail }) {
  const t = await getTranslations('tasks')
  const ts = await getTranslations('shell')
  const tg = await getTranslations('guides')
  const tm = await getTranslations('models')
  const locale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const numbers = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT')
  const now = new Date()

  const deadline = [
    task.dueAt ? formatShortDate(task.dueAt, locale) : null,
    task.dueHours !== null ? `${formatHours(task.dueHours, locale)} h` : null,
  ].filter((part): part is string => part !== null)
  const assignee =
    task.assignee.kind === 'person'
      ? task.assignee.name
      : task.assignee.kind === 'hidden'
        ? ts('assignedHidden')
        : ts('unassigned')

  return (
    <div className="flex flex-col gap-6">
      {task.status !== 'done' && task.status !== 'cancelled' ? (
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge health={taskHealth(task.status)} />
          <span className="type-mono-sm text-text-secondary">
            {[
              task.dueAt ? formatShortDate(task.dueAt, locale) : null,
              nextLong(ts, task.dueAt, now),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      ) : (
        <p className="type-body text-text-secondary">{t('closed')}</p>
      )}
      <section className="flex flex-col">
        <h3 className="pb-1 type-overline text-text-tertiary">{t('details')}</h3>
        <dl>
          <DetailRow label={t('machine')} value={task.machineLabel} mono />
          <DetailRow label={t('model')} value={task.model} />
          <DetailRow label={t('plan')} value={`${task.title} · ${interval(tm, task, numbers)}`} />
          <DetailRow
            label={t('deadline')}
            value={
              deadline.length === 2
                ? t('or', { a: deadline[0] ?? '', b: deadline[1] ?? '' })
                : (deadline[0] ?? '—')
            }
            mono
          />
          <DetailRow
            label={t('hoursNow')}
            value={
              task.currentHours
                ? t('hoursRead', {
                    hours: formatHours(task.currentHours.reading, locale),
                    date: formatShortDate(task.currentHours.readAt, locale),
                  })
                : '—'
            }
            mono
          />
          <DetailRow label={t('assignee')} value={assignee} />
          <DetailRow
            label={t('last')}
            value={
              task.lastDone
                ? [
                    formatShortDate(task.lastDone.at, locale),
                    task.lastDone.hours !== null
                      ? `${formatHours(task.lastDone.hours, locale)} h`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : '—'
            }
            mono
          />
        </dl>
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="type-overline text-text-tertiary">
          {t('guides', { count: task.guides.length })}
        </h3>
        {task.guides.length === 0 ? (
          <p className="type-body-sm text-text-secondary">{t('guidesNone')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {task.guides.map((guide) => (
              <li key={`${guide.guideId}:${guide.kind}`}>
                <GuideCard
                  href={guideHref(guide.guideId)}
                  kind={guide.kind}
                  title={guide.title}
                  meta={
                    guide.kind === 'pdf'
                      ? tg('metaPdf', { size: formatFileSize(guide.size ?? 0, locale) })
                      : tg('metaVideo')
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

/**
 * «Ver guia» (the plan's first guide) and «Registar manutenção» (the log form, #91), one
 * secondary and one primary (Figma Action bar). Only someone who may log the task sees the
 * primary action.
 */
export async function TaskPanelFooter({ task }: { task: TaskDetail }) {
  const t = await getTranslations('tasks')
  const first = task.guides[0]
  return (
    <>
      {first ? (
        <Button variant="secondary" asChild>
          <Link href={guideHref(first.guideId)}>
            <BookOpen aria-hidden="true" />
            {t('viewGuide')}
          </Link>
        </Button>
      ) : null}
      {/* The log form arrives with #91; until then the action keeps its place, disabled. */}
      {task.canLog ? (
        <Button icon={<ClipboardPen />} disabled>
          {t('logMaintenance')}
        </Button>
      ) : null}
    </>
  )
}
