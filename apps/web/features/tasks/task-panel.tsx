import { BookOpen, Check, ClipboardPen, PencilLine } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { StatusBadge } from '@/components/status/status-badge'
import { Button } from '@/components/ui/button'
import { DetailRow } from '@/components/ui/detail-row'
import { GuideCard, guideHref } from '@/features/guides/guide-card'
import { formatFileSize } from '@/features/guides/types'
import { nextLong } from '@/features/shell/machine-list'
import { formatHours, formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'

import { LogFormActions } from './queued-done'
import { CORRECT_FORM_ID, taskHealth, type LogSummary, type TaskDetail } from './types'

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
export async function TaskPanelFooter({ task, logHref }: { task: TaskDetail; logHref: Route }) {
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
      {task.canLog ? (
        <Button asChild>
          <Link href={logHref} scroll={false}>
            <ClipboardPen aria-hidden="true" />
            {t('logMaintenance')}
          </Link>
        </Button>
      ) : null}
    </>
  )
}

/** TC-05's action bar (switches to «Tarefas» once the log is saved on the device, TC-11). */
export function LogFormFooter({
  taskId,
  backHref,
  listHref,
}: {
  taskId: string
  backHref: Route
  listHref: Route
}) {
  return <LogFormActions taskId={taskId} backHref={backHref} listHref={listHref} />
}

/**
 * TC-06 (Figma 64:728, #91): «Manutenção registada», the machine's next deadline, and the log as
 * saved. An extra log (the task was already closed by another device) says so instead.
 */
export async function LogDoneBody({
  log,
  correctHref = null,
}: {
  log: LogSummary
  /** TC-14 (#94): shown when this person may still correct the log. */
  correctHref?: Route | null
}) {
  const t = await getTranslations('logForm')
  const ts = await getTranslations('shell')
  const locale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const now = new Date()
  const nextParts = log.next
    ? [
        log.next.dueAt ? formatShortDate(log.next.dueAt, locale) : null,
        log.next.dueHours !== null ? `${formatHours(log.next.dueHours, locale)} h` : null,
      ].filter((part): part is string => part !== null)
    : []
  const time = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Lisbon',
  })

  return (
    <div className="flex flex-col gap-6">
      <section
        className={cn(
          'flex flex-col gap-1.5 rounded-md p-4',
          log.isExtra ? 'bg-status-warning-bg' : 'bg-status-ok-bg',
        )}
      >
        <h3 className="flex items-center gap-2 type-heading text-text-primary">
          <Check aria-hidden="true" className="size-5 shrink-0 text-status-ok-dot" />
          {log.isExtra ? t('doneExtraTitle') : t('doneTitle')}
        </h3>
        <p className="type-body text-text-primary">
          {log.isExtra
            ? t('doneExtraBody')
            : nextParts.length > 0
              ? t('doneBody', {
                  machine: log.machineLabel,
                  next:
                    nextParts.length === 2
                      ? t('or', { a: nextParts[0] ?? '', b: nextParts[1] ?? '' })
                      : (nextParts[0] ?? ''),
                })
              : t('doneBodyNoNext', { machine: log.machineLabel })}
        </p>
      </section>
      {log.next ? (
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge health={taskHealth(log.next.status)} />
          <span className="type-mono-sm text-text-secondary">
            {[
              log.next.dueAt ? formatShortDate(log.next.dueAt, locale) : null,
              nextLong(ts, log.next.dueAt, now),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      ) : null}
      <section className="flex flex-col">
        <div className="flex items-center justify-between gap-2 pb-1">
          <h3 className="type-overline text-text-tertiary">{t('log')}</h3>
          {correctHref && log.correction ? (
            <Button variant="ghost" size="md" asChild>
              <Link href={correctHref} scroll={false}>
                <PencilLine aria-hidden="true" />
                {t('correct')}
              </Link>
            </Button>
          ) : null}
        </div>
        <dl>
          <DetailRow
            label={t('loggedBy')}
            value={`${log.authorName} · ${time.format(new Date(log.recordedAt))}`}
          />
          {log.hours !== null ? (
            <DetailRow label={t('counter')} value={`${formatHours(log.hours, locale)} h`} mono />
          ) : null}
          {log.durationMinutes !== null ? (
            <DetailRow
              label={t('duration')}
              value={t('minutesValue', { count: log.durationMinutes })}
              mono
            />
          ) : null}
          {log.checks.total > 0 ? (
            <DetailRow
              label={t('verification')}
              value={t('checksDone', { done: log.checks.done, total: log.checks.total })}
            />
          ) : null}
          {log.values.map((value) => (
            <DetailRow key={value.label} label={value.label} value={value.value} />
          ))}
          {log.notes ? <DetailRow label={t('notes')} value={log.notes} /> : null}
        </dl>
      </section>
    </div>
  )
}

/** «Tarefas» (back to the list) and «Próxima tarefa» when there is one. */
export async function LogDoneFooter({
  listHref,
  nextHref,
}: {
  listHref: Route
  nextHref: Route | null
}) {
  const t = await getTranslations('logForm')
  return (
    <>
      <Button variant="secondary" asChild>
        <Link href={listHref} scroll={false}>
          {t('toTasks')}
        </Link>
      </Button>
      {nextHref ? (
        <Button asChild>
          <Link href={nextHref} scroll={false}>
            {t('nextTask')}
          </Link>
        </Button>
      ) : null}
    </>
  )
}

/** TC-14's action bar: «Cancelar» back to the log, «Guardar correção» submits the form. */
export async function CorrectLogFooter({ backHref }: { backHref: Route }) {
  const t = await getTranslations('logForm')
  return (
    <>
      <Button variant="secondary" asChild>
        <Link href={backHref} scroll={false}>
          {t('cancel')}
        </Link>
      </Button>
      <Button type="submit" form={CORRECT_FORM_ID}>
        {t('saveCorrection')}
      </Button>
    </>
  )
}
