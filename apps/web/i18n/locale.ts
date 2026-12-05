import { DEFAULT_LOCALE, localeSchema, type Locale } from '@inotool/validation'

/**
 * The locale lives in a cookie, never in the URL (ADR-012). Sign-in sets it from the
 * profile; a person changes it in their profile (TC-13). Readable by the client so the
 * service worker's offline page and the profile switcher can see it.
 */
export const LOCALE_COOKIE = 'inotool-locale'

/** Readable by the client (offline page sync, sign-in switch); one year. */
export const localeCookieOptions = {
  httpOnly: false,
  secure: (process.env.NEXT_PUBLIC_APP_URL ?? 'https://').startsWith('https://'),
  sameSite: 'lax',
  path: '/',
  maxAge: 60 * 60 * 24 * 365,
} as const

/**
 * Test only: with `E2E_MODE=1` on the server, this cookie shows English text
 * pseudo-localised (`i18n/pseudo.ts`). Without the server flag the cookie does nothing.
 */
export const PSEUDO_LOCALE_COOKIE = 'inotool-pseudo'

/** HTML `lang` per locale (Figma Accessibility: lang="pt-PT"). */
export const HTML_LANG: Record<Locale, string> = {
  pt: 'pt-PT',
  en: 'en',
}

export function resolveLocale(cookieValue: string | undefined): Locale {
  const parsed = localeSchema.safeParse(cookieValue)
  return parsed.success ? parsed.data : DEFAULT_LOCALE
}
