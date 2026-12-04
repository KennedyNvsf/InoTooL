import type { BrowserContext } from '@playwright/test'

import { HTML_LANG, LOCALE_COOKIE, PSEUDO_LOCALE_COOKIE } from '@/i18n/locale'

/**
 * The languages every screen is checked in. `pseudo` is English accented and about 30 %
 * longer (Figma Accessibility `15:187`), to catch labels that a longer translation would cut.
 * It needs `E2E_PSEUDO_LOCALE=1` on the server, which `playwright.config.ts` sets.
 */
export type HarnessLocale = {
  name: 'pt' | 'en' | 'pseudo'
  /** Expected `<html lang>`. */
  lang: string
  cookies: Record<string, string>
}

export const harnessLocales: readonly HarnessLocale[] = [
  { name: 'pt', lang: HTML_LANG.pt, cookies: { [LOCALE_COOKIE]: 'pt' } },
  { name: 'en', lang: HTML_LANG.en, cookies: { [LOCALE_COOKIE]: 'en' } },
  { name: 'pseudo', lang: HTML_LANG.en, cookies: { [PSEUDO_LOCALE_COOKIE]: '1' } },
]

export async function useLocale(
  context: BrowserContext,
  baseURL: string,
  locale: HarnessLocale,
): Promise<void> {
  await context.addCookies(
    Object.entries(locale.cookies).map(([name, value]) => ({ name, value, url: baseURL })),
  )
}
