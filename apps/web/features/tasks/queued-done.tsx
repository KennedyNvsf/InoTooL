'use client'

import { CloudUpload } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'

import { Button } from '@/components/ui/button'
import { DetailRow } from '@/components/ui/detail-row'
import type { LocalLogSummary } from '@/features/logs/queue-logic'
import { formatHours } from '@/lib/format'

import { LOG_FORM_ID } from './types'

/**
 * TC-11 «Guardado sem ligação» (Figma 163:1334, #92): the log is on the device and the
 * técnico is done; it is sent when the connection returns. Drawn on the device from what was
 * typed: the server hasn't seen the log, so the next deadline isn't known yet (TD-035).
 *
 * The panel's footer is rendered apart from the form, so the form tells it through this
 * small store which task was just saved on the device.
 */

let queuedTask: string | null = null
const listeners = new Set<() => void>()

export function markQueued(taskId: string | null) {
  queuedTask = taskId
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function useQueuedTask(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => queuedTask,
    () => null,
  )
}

export function QueuedLogDone({ summary }: { summary: LocalLogSummary }) {
  const t = useTranslations('logForm')
  const locale = useLocale() === 'en' ? 'en' : 'pt'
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
        role="status"
        className="flex flex-col gap-1.5 rounded-md border border-border-default bg-bg-subtle p-4"
      >
        <h3 className="flex items-center gap-2 type-heading text-text-primary">
          <CloudUpload aria-hidden="true" className="size-5 shrink-0 text-icon-default" />
          {t('queuedTitle')}
        </h3>
        <p className="type-body text-text-primary">{t('queuedBody')}</p>
      </section>
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-xs bg-bg-muted px-2 py-0.5 type-label-xs text-text-secondary">
          <CloudUpload aria-hidden="true" className="size-3.5 shrink-0" />
          {t('notSent')}
        </span>
      </div>
      <section className="flex flex-col">
        <h3 className="pb-1 type-overline text-text-tertiary">{t('log')}</h3>
        <dl>
          <DetailRow
            label={t('loggedBy')}
            value={`${summary.authorName} · ${time.format(new Date(summary.recordedAt))}`}
          />
          {summary.hours !== null ? (
            <DetailRow
              label={t('counter')}
              value={`${formatHours(summary.hours, locale)} h`}
              mono
            />
          ) : null}
          {summary.durationMinutes !== null ? (
            <DetailRow
              label={t('duration')}
              value={t('minutesValue', { count: summary.durationMinutes })}
              mono
            />
          ) : null}
          {summary.checks.total > 0 ? (
            <DetailRow
              label={t('verification')}
              value={t('checksDone', { done: summary.checks.done, total: summary.checks.total })}
            />
          ) : null}
          {summary.values.map((value) => (
            <DetailRow key={value.label} label={value.label} value={value.value} />
          ))}
          {summary.notes ? <DetailRow label={t('notes')} value={summary.notes} /> : null}
        </dl>
      </section>
    </div>
  )
}

/**
 * TC-05's action bar: «Voltar» and «Guardar registo» (which submits the form in the panel body
 * through the `form` attribute); once the log is saved on the device, «Tarefas» only.
 */
export function LogFormActions({
  taskId,
  backHref,
  listHref,
}: {
  taskId: string
  backHref: Route
  listHref: Route
}) {
  const t = useTranslations('logForm')
  const queued = useQueuedTask() === taskId

  if (queued) {
    return (
      <Button variant="secondary" asChild>
        <Link href={listHref} scroll={false}>
          {t('toTasks')}
        </Link>
      </Button>
    )
  }
  return (
    <>
      <Button variant="secondary" asChild>
        <Link href={backHref} scroll={false}>
          {t('back')}
        </Link>
      </Button>
      <Button type="submit" form={LOG_FORM_ID}>
        {t('save')}
      </Button>
    </>
  )
}
