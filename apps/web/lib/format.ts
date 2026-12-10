import { BUSINESS_TIME_ZONE } from '@inotool/domain'
import type { Locale } from '@inotool/validation'

/**
 * Formatting locale per app language. EN uses British English, so dates read day first in
 * both languages («08/10/2026»), as people on the floor expect; plain `en` would print
 * American month-first dates.
 */
const FORMAT_LOCALE: Record<Locale, string> = { pt: 'pt-PT', en: 'en-GB' }

/** Short date, dd/mm/yyyy, in the business time zone (Europe/Lisbon). */
export function formatShortDate(value: Date | string, locale: Locale): string {
  const date = typeof value === 'string' ? new Date(value) : value
  return new Intl.DateTimeFormat(FORMAT_LOCALE[locale], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: BUSINESS_TIME_ZONE,
  }).format(date)
}

/** Time of day, 24-hour HH:MM, in the business time zone («09:47»). */
export function formatTime(value: Date | string, locale: Locale): string {
  const date = typeof value === 'string' ? new Date(value) : value
  return new Intl.DateTimeFormat(FORMAT_LOCALE[locale], {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: BUSINESS_TIME_ZONE,
  }).format(date)
}

/** Operating hours with grouped thousands and at most one decimal («38 390», «1 420,5»). */
export function formatHours(value: number, locale: Locale): string {
  return new Intl.NumberFormat(FORMAT_LOCALE[locale], { maximumFractionDigits: 1 }).format(value)
}
