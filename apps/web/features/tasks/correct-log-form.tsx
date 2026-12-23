'use client'

import { Calendar, Clock, Gauge, TriangleAlert } from 'lucide-react'
import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useRef, useState, useTransition, type SyntheticEvent } from 'react'

import { checkLogValues, lisbonDate } from '@inotool/domain'
import type { TemplateField } from '@inotool/validation'

import { Banner } from '@/components/states/banner'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectItem } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import { formatHours, formatShortDate } from '@/lib/format'

import { correctLogAction, type CorrectResult } from './correct-actions'
import { fieldLabel, isValueError, textOf, VALUE_ERROR } from './log-fields'
import { CORRECT_FORM_ID, type LogCorrectionDraft } from './types'

const REASON = '_reason'
const DURATION = '_duration'

function isCounter(field: TemplateField): boolean {
  return field.type === 'number' && field.updatesHours === true
}

/**
 * «Corrigir registo» (TC-14, Figma 177:4238; #94). Starts from the log as saved; the reason is
 * required and kept with the previous version (`log_revisions`). A field that changed shows
 * what it was («Antes: 250»). The date and the counter reading drive the schedule, so they are
 * shown but locked (deviation from Figma, which draws them editable: a void and a new log
 * change those, M5). Online only: a correction is not queued on the device (TD-036).
 */
export function CorrectLogForm({
  draft,
  doneHref,
}: {
  draft: LogCorrectionDraft
  doneHref: Route
}) {
  const t = useTranslations('logForm')
  const locale = useLocale() === 'en' ? 'en' : 'pt'
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [saving, startSaving] = useTransition()
  const [reason, setReason] = useState('')
  const [values, setValues] = useState<Record<string, unknown>>(() => ({
    ...Object.fromEntries(
      draft.fields.filter((field) => field.type === 'check').map((field) => [field.id, false]),
    ),
    ...draft.values,
  }))
  const [duration, setDuration] = useState(
    draft.durationMinutes === null ? '' : String(draft.durationMinutes),
  )
  const [notes, setNotes] = useState(draft.notes ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [banner, setBanner] = useState<string | null>(null)

  const checks = draft.fields.filter((field) => field.type === 'check')
  const others = draft.fields.filter((field) => field.type !== 'check')
  const set = (id: string, value: unknown) => {
    setValues((current) => ({ ...current, [id]: value }))
  }

  const time = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Lisbon',
  })
  const day = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Europe/Lisbon',
  })

  /** «Antes: 250» under a value that no longer matches the saved log. */
  const before = (field: TemplateField): string | undefined => {
    const saved = draft.values[field.id]
    if (textOf(values[field.id]) === textOf(saved)) return undefined
    const shown = textOf(saved)
    return shown === '' ? t('beforeEmpty') : t('before', { value: shown })
  }

  const counterHelper = (): string | undefined => {
    if (!draft.previousReading || draft.hours === null) return t('lockedHelp')
    const diff = draft.hours - draft.previousReading.reading
    const previous = t('previousReading', {
      hours: formatHours(draft.previousReading.reading, locale),
      date: formatShortDate(draft.previousReading.readAt, locale),
    })
    return `${previous} (${diff >= 0 ? '+' : '−'}${formatHours(Math.abs(diff), locale)} h)`
  }

  const focusFirst = (failed: Record<string, string>) => {
    const order = [REASON, ...draft.fields.map((field) => field.id), DURATION]
    const first = order.find((id) => failed[id])
    if (!first) return
    formRef.current
      ?.querySelector<HTMLElement>(
        `[data-field="${first}"] textarea, [data-field="${first}"] input, [data-field="${first}"] button`,
      )
      ?.focus()
  }

  const show = (failed: Record<string, string>) => {
    setErrors(failed)
    focusFirst(failed)
  }

  const messageFor = (result: Exclude<CorrectResult, { ok: true }>): string | null => {
    switch (result.error) {
      case 'forbidden':
        return t('errorCorrectForbidden')
      case 'notFound':
        return t('errorGone')
      case 'invalid':
        return result.fields ? null : t('errorRules')
      case 'reason':
        return null
      case 'generic':
        return t('errorCorrectOffline')
    }
  }

  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (saving) return
    setBanner(null)

    const failed: Record<string, string> = {}
    if (reason.trim().length < 3) failed[REASON] = t('errorReason')
    const checked = checkLogValues(draft.fields, values)
    if (!checked.ok) {
      for (const [id, code] of Object.entries(checked.errors)) failed[id] = t(VALUE_ERROR[code])
    }
    const minutes = duration.trim() === '' ? undefined : Number(duration)
    if (minutes !== undefined && (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)) {
      failed[DURATION] = t('errorDuration')
    }
    if (Object.keys(failed).length > 0 || !checked.ok) {
      show(failed)
      return
    }
    setErrors({})

    startSaving(async () => {
      let result: CorrectResult
      try {
        result = await correctLogAction({
          logId: draft.id,
          reason: reason.trim(),
          values: checked.values,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          ...(minutes === undefined ? {} : { durationMinutes: minutes }),
        })
      } catch {
        // The action never reached the server (no network): nothing was changed.
        setBanner(t('errorCorrectOffline'))
        return
      }
      if (result.ok) {
        toast.success(t('corrected'))
        router.replace(doneHref, { scroll: false })
        router.refresh()
        return
      }
      if (result.error === 'reason') {
        show({ [REASON]: t('errorReason') })
        return
      }
      if (result.fields) {
        const fieldErrors: Record<string, string> = {}
        for (const [id, code] of Object.entries(result.fields)) {
          fieldErrors[id] = isValueError(code) ? t(VALUE_ERROR[code]) : t('errorRequired')
        }
        show(fieldErrors)
        return
      }
      setBanner(messageFor(result))
    })
  }

  return (
    <form
      id={CORRECT_FORM_ID}
      ref={formRef}
      noValidate
      onSubmit={submit}
      aria-busy={saving}
      className="flex flex-col gap-6"
    >
      <Banner
        tone="info"
        icon={<Clock />}
        title={
          draft.until
            ? t('correctUntil', {
                date: day.format(new Date(draft.until)),
                time: time.format(new Date(draft.until)),
              })
            : t('correctTitle')
        }
        description={t('correctIntro')}
      />
      {banner ? <Banner tone="error" title={banner} /> : null}
      <fieldset disabled={saving} className="contents">
        <div data-field={REASON}>
          <Textarea
            label={`${t('reason')} *`}
            helper={t('reasonHelp')}
            error={errors[REASON]}
            maxLength={2000}
            rows={3}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value)
              setErrors(({ [REASON]: _cleared, ...rest }) => rest)
            }}
            required
          />
        </div>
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
                  label={fieldLabel(field)}
                  placeholder={t('choose')}
                  value={textOf(values[field.id])}
                  error={errors[field.id]}
                  helper={before(field) ?? field.help}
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
              ) : isCounter(field) ? (
                <Input
                  label={fieldLabel(field)}
                  icon={<Gauge />}
                  value={draft.hours === null ? '' : `${formatHours(draft.hours, locale)} h`}
                  helper={counterHelper()}
                  disabled
                  readOnly
                />
              ) : (
                <Input
                  label={fieldLabel(field)}
                  type={field.type === 'date' ? 'date' : 'text'}
                  inputMode={field.type === 'number' ? 'decimal' : undefined}
                  icon={field.type === 'date' ? <Calendar /> : undefined}
                  value={textOf(values[field.id])}
                  error={errors[field.id]}
                  helper={before(field) ?? field.help}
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
            <Input
              label={t('date')}
              type="date"
              icon={<Calendar />}
              value={lisbonDate(new Date(draft.recordedAt))}
              disabled
              readOnly
            />
            <div data-field={DURATION}>
              <Input
                label={t('duration')}
                inputMode="numeric"
                icon={<Clock />}
                placeholder={t('minutes')}
                value={duration}
                error={errors[DURATION]}
                helper={
                  duration === (draft.durationMinutes === null ? '' : String(draft.durationMinutes))
                    ? undefined
                    : draft.durationMinutes === null
                      ? t('beforeEmpty')
                      : t('before', { value: t('minutesValue', { count: draft.durationMinutes }) })
                }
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
