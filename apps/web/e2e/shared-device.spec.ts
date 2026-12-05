import { expect, test, type Browser } from '@playwright/test'

import { E2E_SHARED_IDLE_MS } from '@/features/auth/shared-session'
import { LOCALE_COOKIE } from '@/i18n/locale'

import {
  hasLocalSupabase,
  NO_SUPABASE_REASON,
  signInThroughForm,
  uniqueClientIp,
  storageStateFor,
} from './harness/people'

/**
 * Shared-device sign-out (ticket #26, Figma Top bar · Device=Shared 61:946, AC-03 166:190)
 * against local Supabase. In e2e the 15 minutes are 30 seconds (E2E_MODE). Uses Sara Pinto
 * from the seed, whom no other test signs in as. Desktop Chromium: the top bar shows from 1024.
 */
const SARA = { email: 'sara.pinto@example.test', workId: '2002' }

async function sharedSignIn(browser: Browser, baseURL: string, seed: string) {
  const context = await browser.newContext()
  await context.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL }])
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': uniqueClientIp(seed) })
  const page = await context.newPage()
  await page.goto('/sign-in')
  await signInThroughForm(page, SARA)
  await expect(page).not.toHaveURL(/\/sign-in/)
  return { context, page }
}

test.describe('shared device', () => {
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || viewport?.width !== 1440,
    'Desktop Chromium only.',
  )
  test.setTimeout(E2E_SHARED_IDLE_MS * 3)

  test('shows «Partilhado», counts down and signs out to «Sessão terminada»', async ({
    browser,
    baseURL,
  }, testInfo) => {
    const { context, page } = await sharedSignIn(
      browser,
      baseURL ?? '',
      `shared-timer|${testInfo.retry}|${Date.now()}`,
    )
    const banner = page.getByRole('banner')
    await expect(banner.getByText('Partilhado', { exact: true })).toBeVisible()
    await expect(banner.getByRole('button', { name: 'Sair' })).toBeVisible()

    // The last third of the window shows the countdown, then the browser signs out.
    await expect(banner.getByText('Partilhado · sessão termina em 1 min')).toBeVisible({
      timeout: E2E_SHARED_IDLE_MS,
    })
    await expect(page).toHaveURL(/\/sign-in\?reason=timeout/, { timeout: E2E_SHARED_IDLE_MS })
    await expect(page.getByText('Sessão terminada')).toBeVisible()

    // Signed out for real: the app sends this browser back to sign-in.
    await page.goto('/my-tasks')
    await expect(page).toHaveURL(/\/sign-in/)
    await context.close()
  })

  test('the server ends an idle shared session even if the browser timer never ran', async ({
    browser,
    baseURL,
  }, testInfo) => {
    const { context, page } = await sharedSignIn(
      browser,
      baseURL ?? '',
      `shared-server|${testInfo.retry}|${Date.now()}`,
    )
    // Close the app: no timer runs while the browser keeps the session cookies.
    await page.close()
    await new Promise((resolve) => setTimeout(resolve, E2E_SHARED_IDLE_MS + 2_000))

    const again = await context.newPage()
    await again.goto('/my-tasks')
    await expect(again).toHaveURL(/\/sign-in\?.*reason=timeout/)
    await expect(again.getByText('Sessão terminada')).toBeVisible()
    await context.close()
  })

  test('a personal device has no countdown', async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor('team_lead') })
    const page = await context.newPage()
    await page.goto('/')
    await expect(page.getByRole('banner').getByText('Partilhado')).toHaveCount(0)
    await context.close()
  })
})
