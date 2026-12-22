'use client'

import { Calendar, Clock, Gauge, TriangleAlert } from 'lucide-react'
import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type SyntheticEvent } from 'react'

import {
  checkLogValues,
  hoursFromLogValues,
  lisbonDate,
  lisbonWallTime,
  type LogValueError,
} from '@inotool/domain'
import type { SyncResult, TemplateField } from '@inotool/validation'

import { Banner } from '@/components/states/banner'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectItem } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import { formatHours, formatShortDate } from '@/lib/format'

import { dropFromQueue, enqueue, flushQueue } from '@/features/logs/queue'
import type { LocalLogSummary } from '@/features/logs/queue-logic'

import { markQueued, QueuedLogDone } from './queued-done'
import { LOG_FORM_ID } from './types'

type Translate = ReturnType<typeof useTranslations<'logForm'>>

const VALUE_ERROR: Record<LogValueError, Parameters<Translate>[0]> = {
  required: 'errorRequired',
  notTicked: 'errorNotTicked',
  notANumber: 'errorNumber',
  tooManyDecimals: 'errorDecimals',
  belowMin: 'errorMin',
  aboveMax: 'errorMax',
  tooLong: 'errorTooLong',
  notAnOption: 'errorRequired',
  notADate: 'errorDate',
}

/** What the técnico typed for a field, as text (values hold strings until checked). */
function textOf(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

function isValueError(code: string): code is LogValueError {
  return Object.hasOwn(VALUE_ERROR, code)
}

/** The form's own fields, after the template's: date, duration, notes. */
const DATE = '_date'
const DURATION = '_duration'

function label(field: TemplateField): string {
  const unit = field.type === 'number' && field.unit ? ` (${field.unit})` : ''
  return `${field.label}${unit}${field.required ? ' *' : ''}`
}

/**
 * «Registar manutenção» (TC-05, Figma 64:592; #91), built from the task's template version
 * (ADR-009). Checks run as in the sync endpoint (`checkLogValues`); the first field in error
 * gets focus. The log id is made once per form, so sending again after a dropped connection
 * can never save twice (ADR-008). Every log is put in the device's queue first (#92), then sent:
 * saved → the done state (TC-06); not sent → TC-11 in place, sent later by the sync engine.
 */
export function LogForm({
  taskId,
  templateVersionId,
  model,
  fields,
  previousReading,
  doneHref,
  author,
  machineLabel,
  title,
}: {
  taskId: string
  templateVersionId: string
  model: string
  fields: readonly TemplateField[]
  previousReading: { reading: number; readAt: string } | null
  /** The done state's URL, with `{log}` for the saved log's id. */
  doneHref: string
  author: { id: string; name: string }
  machineLabel: string
  title: string
}) {
  const t = useTranslations('logForm')
  const locale = useLocale() === 'en' ? 'en' : 'pt'
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const logId = useRef<string | null>(null)
  const saving = useRef(false)
  const [today] = useState(() => lisbonDate(new Date()))
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(fields.filter((f) => f.type === 'check').map((f) => [f.id, false])),
  )
  const [date, setDate] = useState(today)
  const [duration, setDuration] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [queued, setQueued] = useState<LocalLogSummary | null>(null)

  // Leaving the form (another task, closing the panel) resets the footer.
  useEffect(
    () => () => {
      markQueued(null)
    },
    [],
  )

  const checks = fields.filter((field) => field.type === 'check')
  const others = fields.filter((field) => field.type !== 'check')
  const set = (id: string, value: unknown) => {
    setValues((current) => ({ ...current, [id]: value }))
  }

  const focusFirst = (failed: Record<string, string>) => {
    const order = [...fields.map((field) => field.id), DATE, DURATION]
    const first = order.find((id) => failed[id])
    if (!first) return
    formRef.current
      ?.querySelector<HTMLElement>(`[data-field="${first}"] input, [data-field="${first}"] button`)
      ?.focus()
  }

  const counterHelper = (field: TemplateField) => {
    if (field.type !== 'number' || !field.updatesHours || !previousReading) return undefined
    const typed = Number(textOf(values[field.id]).replace(',', '.'))
    const previous = t('previousReading', {
      hours: formatHours(previousReading.reading, locale),
      date: formatShortDate(previousReading.readAt, locale),
    })
    if (!Number.isFinite(typed) || textOf(values[field.id]).trim() === '') return previous
    const diff = typed - previousReading.reading
    return `${previous} (${diff >= 0 ? '+' : '−'}${formatHours(Math.abs(diff), locale)} h)`
  }

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault()
    if (saving.current) return
    setBanner(null)

    const failed: Record<string, string> = {}
    const checked = checkLogValues(fields, values)
    if (!checked.ok) {
      for (const [id, code] of Object.entries(checked.errors)) failed[id] = t(VALUE_ERROR[code])
    }
    if (!date || date > today) failed[DATE] = t('errorDateFuture')
    const minutes = duration.trim() === '' ? undefined : Number(duration)
    if (minutes !== undefined && (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)) {
      failed[DURATION] = t('errorDuration')
    }
    setErrors(failed)
    if (Object.keys(failed).length > 0 || !checked.ok) {
      focusFirst(failed)
      return
    }

    logId.current ??= crypto.randomUUID()
    const id = logId.current
    const recordedAt =
      date === today ? new Date().toISOString() : lisbonWallTime(date, 12).toISOString()
    const trimmed = notes.trim()
    const summary: LocalLogSummary = {
      taskId,
      machineLabel,
      title,
      authorName: author.name,
      recordedAt,
      hours: hoursFromLogValues(fields, checked.values),
      durationMinutes: minutes ?? null,
      notes: trimmed || null,
      checks: {
        done: checks.filter((field) => checked.values[field.id] === true).length,
        total: checks.length,
      },
      values: others.flatMap((field) => {
        if (field.type === 'number' && field.updatesHours) return []
        const value = checked.values[field.id]
        if (value === undefined || value === '') return []
        const unit = field.type === 'number' && field.unit ? ` ${field.unit}` : ''
        return [{ label: field.label, value: `${String(value)}${unit}` }]
      }),
    }

    saving.current = true
    setBusy(true)
    try {
      // Every log goes through the device's queue first (ADR-008): nothing typed is lost if
      // the connection drops mid-request.
      await enqueue({
        log: {
          id,
          taskId,
          templateVersionId,
          values: checked.values,
          recordedAt,
          ...(trimmed ? { notes: trimmed } : {}),
          ...(minutes === undefined ? {} : { durationMinutes: minutes }),
        },
        authorId: author.id,
        summary,
        queuedAt: new Date().toISOString(),
        state: 'pending',
      })
    } catch {
      setBanner(t('errorStorage'))
      saving.current = false
      setBusy(false)
      return
    }

    const sent = await flushQueue(author.id)
    const result = sent.results.get(id)
    saving.current = false
    setBusy(false)
    if (!result || result.status === 'retry') {
      // Not sent: kept on the device and sent when the connection returns (TC-11).
      setQueued(summary)
      markQueued(taskId)
      return
    }
    if (result.status !== 'saved' && result.status !== 'duplicate' && result.status !== 'extra') {
      // Refused while the técnico is still here: take it back into the form to fix.
      await dropFromQueue(id)
    }
    handle(result)
  }

  const handle = (result: SyncResult) => {
    switch (result.status) {
      case 'saved':
      case 'duplicate':
      case 'extra':
        toast.success(result.status === 'extra' ? t('savedExtra') : t('saved'))
        router.replace(doneHref.replace('{log}', result.id) as Route, { scroll: false })
        router.refresh()
        return
      case 'invalid': {
        const failed: Record<string, string> = {}
        for (const [id, code] of Object.entries(result.errors)) {
          if (id === '_') continue
          failed[id] = isValueError(code) ? t(VALUE_ERROR[code]) : t('errorRequired')
        }
        setErrors(failed)
        if (result.errors['_']) setBanner(t('errorRules'))
        focusFirst(failed)
        return
      }
      case 'hoursBelowPrevious': {
        const field = fields.find(
          (candidate) => candidate.type === 'number' && candidate.updatesHours,
        )
        if (field) {
          setErrors({ [field.id]: t('errorHoursBelow') })
          focusFirst({ [field.id]: 'x' })
        } else setBanner(t('errorHoursBelow'))
        return
      }
      case 'forbidden':
        setBanner(t('errorForbidden'))
        return
      case 'notFound':
        setBanner(t('errorGone'))
        return
      case 'idTaken':
        logId.current = null
        setBanner(t('errorOffline'))
        return
      case 'retry':
        setBanner(t('errorOffline'))
    }
  }

  if (queued) return <QueuedLogDone summary={queued} />

  return (
    <form
      id={LOG_FORM_ID}
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        void submit(event)
      }}
      aria-busy={busy}
      className="flex flex-col gap-6"
    >
      <p className="type-body-sm text-text-secondary">{t('fieldsOf', { model })}</p>
      {banner ? <Banner tone="error" title={banner} /> : null}
      <fieldset disabled={busy} className="contents">
        {checks.length > 0 ? (
          <section className="flex flex-col">
            <h3 className="pb-1 type-overline text-text-tertiary">
              {t('verification')}
              {checks.some((field) => field.required) ? ' *' : ''}
            </h3>
            <ul className="flex flex-col">
              {checks.map((field) => (
                <li
                  key={field.id}
                  data-field={field.id}
                  className="border-b border-border-default py-1 last:border-b-0"
                >
                  <Checkbox
                    label={field.label}
                    checked={values[field.id] === true}
                    onCheckedChange={(checked) => {
                      set(field.id, checked === true)
                    }}
                  />
                  {errors[field.id] ? (
                    <p
                      role="alert"
                      className="flex items-center gap-1.5 pb-1 type-body-sm text-status-danger-fg"
                    >
                      <TriangleAlert
                        aria-hidden="true"
                        className="size-3.5 shrink-0 text-status-danger-dot"
                      />
                      {errors[field.id]}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <section className="flex flex-col gap-4">
          <h3 className="type-overline text-text-tertiary">{t('values')}</h3>
          {others.map((field) => (
            <div key={field.id} data-field={field.id}>
              {field.type === 'choice' ? (
                <Select
                  label={label(field)}
                  placeholder={t('choose')}
                  value={textOf(values[field.id])}
                  error={errors[field.id]}
                  helper={field.help}
                  onValueChange={(value) => {
                    set(field.id, value)
                  }}
                >
                  {field.options.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </Select>
              ) : (
                <Input
                  label={label(field)}
                  type={field.type === 'date' ? 'date' : 'text'}
                  inputMode={field.type === 'number' ? 'decimal' : undefined}
                  icon={
                    field.type === 'number' && field.updatesHours ? (
                      <Gauge />
                    ) : field.type === 'date' ? (
                      <Calendar />
                    ) : undefined
                  }
                  value={textOf(values[field.id])}
                  error={errors[field.id]}
                  helper={counterHelper(field) ?? field.help}
                  onChange={(event) => {
                    set(field.id, event.target.value)
                  }}
                  autoComplete="off"
                  required={field.required}
                />
              )}
            </div>
          ))}
          <div className="grid grid-cols-2 gap-3">
            <div data-field={DATE}>
              <Input
                label={t('date')}
                type="date"
                icon={<Calendar />}
                max={today}
                value={date}
                error={errors[DATE]}
                onChange={(event) => {
                  setDate(event.target.value)
                }}
                required
              />
            </div>
            <div data-field={DURATION}>
              <Input
                label={t('duration')}
                inputMode="numeric"
                icon={<Clock />}
                placeholder={t('minutes')}
                value={duration}
                error={errors[DURATION]}
                onChange={(event) => {
                  setDuration(event.target.value)
                }}
                autoComplete="off"
              />
            </div>
          </div>
        </section>
        <Textarea
          label={t('notes')}
          helper={t('notesHelp')}
          maxLength={2000}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value)
          }}
        />
      </fieldset>
    </form>
  )
}
