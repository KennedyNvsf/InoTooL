import { z } from 'zod'

/** Interface languages (ADR-012). Portuguese is the default; each person picks in their profile. */
export const LOCALES = ['pt', 'en'] as const
export const DEFAULT_LOCALE = 'pt' satisfies (typeof LOCALES)[number]

export const localeSchema = z.enum(LOCALES)

export type Locale = z.infer<typeof localeSchema>
