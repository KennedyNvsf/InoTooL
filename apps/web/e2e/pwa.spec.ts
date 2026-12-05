import { expect, test, type BrowserContext, type Page } from '@playwright/test'

import { OFFLINE_LOCALE_KEY } from '@/features/pwa/cache-rules'
import { LOCALE_COOKIE } from '@/i18n/locale'

/**
 * PWA (ticket #9) on desktop Chromium: installable, and offline page requests show the offline
 * page in the language of the locale cookie. Each test uses a fresh context, so the service
 * worker installs from scratch.
 */
test.describe('pwa', () => {
  test.beforeEach(() => {
    test.skip(
      test.info().project.name !== 'desktop-chromium',
      'Service worker checks run once, in Chromium.',
    )
  })

  async function setLocale(
    context: BrowserContext,
    baseURL: string | undefined,
    locale: 'pt' | 'en',
  ) {
    await context.addCookies([{ name: LOCALE_COOKIE, value: locale, url: baseURL ?? '' }])
  }

  /** Loads a page and waits until the service worker controls it. */
  async function openControlled(page: Page, path: string) {
    await page.goto(path)
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
        timeout: 15_000,
      })
      .toBe(true)
  }

  test('Chromium reports the app as installable', async ({ page, context, baseURL }) => {
    await setLocale(context, baseURL, 'pt')
    await openControlled(page, '/sign-in')

    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
    expect(new URL(scope).pathname).toBe('/')

    const cdp = await context.newCDPSession(page)
    const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as {
      installabilityErrors: { errorId: string }[]
    }
    expect(installabilityErrors.map((error) => error.errorId)).toEqual([])
  })

  test('offline, a page request shows the offline page in Portuguese', async ({
    page,
    context,
    baseURL,
  }) => {
    await setLocale(context, baseURL, 'pt')
    await openControlled(page, '/sign-in')

    await context.setOffline(true)
    await page.goto('/guides')
    await expect(page.getByRole('heading', { level: 1, name: 'Sem ligação' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
  })

  test('after switching to English, the offline page follows the cookie', async ({
    page,
    context,
    baseURL,
  }) => {
    await setLocale(context, baseURL, 'pt')
    await openControlled(page, '/sign-in')

    // The person changes language (profile, M2): the next page load re-caches /offline.
    await setLocale(context, baseURL, 'en')
    await page.reload()
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), OFFLINE_LOCALE_KEY))
      .toBe('en')

    await context.setOffline(true)
    await page.goto('/team')
    await expect(page.getByRole('heading', { level: 1, name: 'No connection' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })
})
