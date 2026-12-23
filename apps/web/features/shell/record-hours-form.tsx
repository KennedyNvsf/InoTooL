'use client'

import { Gauge } from 'lucide-react'
import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useRef, useState, useTransition, type SyntheticEvent } from 'react'

import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toaster'
import { recordHoursAction, type HoursResult } from '@/features/floor/hours-actions'
import { formatHours, formatShortDate } from '@/lib/format'

/** The form's id: the panel footer's «Guardar leitura» submits it (`form` attribute). */
export const HOURS_FORM_ID = 'hours-form'

/** «1 420,5» or «1420.5» → 1420.5; anything else → null. */
export function parseReading(value: string): number | null {
  const normalised = value.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d)?$/.test(normalised)) return null
  return Number(normalised)
}

export type HoursPlan = { id: string; name: string; dueHours: number }

/**
 * TC-12 «Registar horas» (Figma 163:1453, #93): a counter reading without maintenance (brief §3).
 * Shows the previous reading and the difference as the técnico types, and how many hours each
 * hour-based plan has left at the typed value. The database refuses a reading below the latest
 * one and anyone without access; the message says which, on the field, with focus back on it.
 * Saved → back to the machine panel. Readings are not queued offline (only logs are, ADR-008).
 */
export function RecordHoursForm({
  machineId,
  lastReading,
  plans,
  backHref,
}: {
  machineId: string
  lastReading: { reading: number; readAt: string } | null
  plans: readonly HoursPlan[]
  backHref: Route
}) {
  const t = useTranslations('shell')
  const locale = useLocale() === 'en' ? 'en' : 'pt'
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()
  const last = lastReading === null ? null : formatHours(lastReading.reading, locale)
  const typed = parseReading(value)

  const helper = (() => {
    if (!lastReading || last === null) return t('panel.readingHelperNone')
    const previous = t('panel.previousReading', {
      hours: last,
      date: formatShortDate(lastReading.readAt, locale),
    })
    if (typed === null) return previous
    const diff = typed - lastReading.reading
    return `${previous} (${diff >= 0 ? '+' : '−'}${formatHours(Math.abs(diff), locale)} h)`
  })()

  const messageFor = (result: HoursResult): string | null => {
    if (result.ok) return null
    if (result.error === 'belowPrevious') return t('panel.errorBelow', { hours: last ?? '0' })
    if (result.error === 'forbidden') return t('panel.errorForbidden')
    if (result.error === 'invalid') return t('panel.errorInvalid')
    return t('panel.errorGeneric')
  }

  const fail = (message: string) => {
    setError(message)
    inputRef.current?.focus()
  }

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    if (typed === null) {
      fail(t('panel.errorInvalid'))
      return
    }
    if (lastReading !== null && typed < lastReading.reading) {
      fail(t('panel.errorBelow', { hours: last ?? '0' }))
      return
    }
    setError(null)
    startSaving(async () => {
      const result = await recordHoursAction({ machineId, reading: typed })
      const message = messageFor(result)
      if (message) {
        fail(message)
        return
      }
      toast.success(t('panel.hoursSaved', { hours: formatHours(typed, locale) }))
      router.replace(backHref, { scroll: false })
      router.refresh()
    })
  }

  // The hours each plan has left: at the typed value, or at the last reading until then.
  const at = typed ?? lastReading?.reading ?? null

  return (
    <form
      id={HOURS_FORM_ID}
      onSubmit={submit}
      noValidate
      aria-busy={saving}
      className="flex flex-col gap-6"
    >
      <p className="type-body text-text-secondary">{t('panel.hoursIntro')}</p>
      <fieldset disabled={saving} className="contents">
        <Input
          ref={inputRef}
          label={t('panel.reading')}
          icon={<Gauge />}
          helper={helper}
          error={error ?? undefined}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
          }}
        />
      </fieldset>
      {plans.length > 0 ? (
        <section className="flex flex-col">
          <h3 className="pb-1 type-overline text-text-tertiary">{t('panel.hoursPlans')}</h3>
          <dl aria-live="polite">
            {plans.map((plan) => {
              const left = at === null ? null : plan.dueHours - at
              return (
                <div
                  key={plan.id}
                  className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 border-b border-border-default py-2.5 last:border-b-0"
                >
                  <dt className="type-body-sm text-text-secondary">{plan.name}</dt>
                  <dd className="type-mono-sm text-text-primary">
                    {left === null
                      ? `${formatHours(plan.dueHours, locale)} h`
                      : left >= 0
                        ? t('next.hoursLeft', { hours: formatHours(left, locale) })
                        : t('next.hoursOver', { hours: formatHours(-left, locale) })}
                  </dd>
                </div>
              )
            })}
          </dl>
        </section>
      ) : null}
      <p className="type-body-sm text-text-secondary">{t('panel.hoursNote')}</p>
    </form>
  )
}
