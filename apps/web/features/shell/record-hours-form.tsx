'use client'

import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useRef, useState, useTransition, type SyntheticEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toaster'
import { recordHoursAction, type HoursResult } from '@/features/floor/hours-actions'
import { formatHours } from '@/lib/format'

/** «1 420,5» or «1420.5» → 1420.5; anything else → null. */
function parseReading(value: string): number | null {
  const normalised = value.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d)?$/.test(normalised)) return null
  return Number(normalised)
}

/**
 * «Registar horas» in the machine panel (#64): a standalone counter reading (brief §3). The
 * database refuses a reading below the latest one and anyone without access; the message says
 * which. Errors pair the field's error text with focus back on the field.
 */
export function RecordHoursForm({
  machineId,
  lastReading,
}: {
  machineId: string
  lastReading: number | null
}) {
  const t = useTranslations('shell.panel')
  const locale = useLocale() === 'en' ? 'en' : 'pt'
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()
  const last = lastReading === null ? null : formatHours(lastReading, locale)

  const messageFor = (result: HoursResult): string | null => {
    if (result.ok) return null
    if (result.error === 'belowPrevious') return t('errorBelow', { hours: last ?? '0' })
    if (result.error === 'forbidden') return t('errorForbidden')
    if (result.error === 'invalid') return t('errorInvalid')
    return t('errorGeneric')
  }

  const fail = (message: string) => {
    setError(message)
    inputRef.current?.focus()
  }

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()
    const reading = parseReading(value)
    if (reading === null) {
      fail(t('errorInvalid'))
      return
    }
    if (lastReading !== null && reading < lastReading) {
      fail(t('errorBelow', { hours: last ?? '0' }))
      return
    }
    setError(null)
    startSaving(async () => {
      const result = await recordHoursAction({ machineId, reading })
      const message = messageFor(result)
      if (message) {
        fail(message)
        return
      }
      toast.success(t('hoursSaved', { hours: formatHours(reading, locale) }))
      setValue('')
      router.refresh()
    })
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="type-overline text-text-tertiary">{t('recordHours')}</h3>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <Input
          ref={inputRef}
          label={t('reading')}
          helper={last ? t('readingHelper', { hours: last }) : t('readingHelperNone')}
          error={error ?? undefined}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
          }}
        />
        <Button type="submit" variant="secondary" loading={saving} className="self-start">
          {t('saveReading')}
        </Button>
      </form>
    </section>
  )
}
