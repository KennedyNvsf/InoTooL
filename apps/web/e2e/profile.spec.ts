import { createClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'

import type { Database } from '@inotool/db-types'

import { LOCALE_COOKIE } from '@/i18n/locale'

import {
  hasLocalSupabase,
  NO_SUPABASE_REASON,
  signInThroughForm,
  uniqueClientIp,
} from './harness/people'

/**
 * Profile TC-13 (ticket #28) against local Supabase, with Marta Sousa from the seed, whom no other
 * test signs in as (the language follows her to the next sign-in). Desktop Chromium only.
 * Layout and axe: the harness's «profile» screen.
 */
const MARTA = {
  id: '00000000-0000-4000-8000-000000000205',
  email: 'marta.sousa@example.test',
  workId: '2005',
}

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('Local Supabase env is missing')
  return createClient<Database>(url, key, { auth: { persistSession: false } })
}

async function signIn(page: Page) {
  await page.goto('/sign-in')
  await signInThroughForm(page, MARTA, { keepSignedIn: true })
  await expect(page).not.toHaveURL(/\/sign-in/)
}

test.describe('profile', () => {
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || viewport?.width !== 1440,
    'Desktop Chromium only: it changes the person.',
  )

  test.beforeEach(async () => {
    const db = admin()
    await db.from('profiles').update({ locale: 'pt' }).eq('id', MARTA.id)
    await db.from('notification_prefs').update({ email_enabled: true }).eq('profile_id', MARTA.id)
  })

  test('shows the details, saves alerts, and the language follows the person', async ({
    page,
    context,
    baseURL,
  }, testInfo) => {
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    await context.setExtraHTTPHeaders({
      'x-forwarded-for': uniqueClientIp(`profile|${testInfo.retry}|${Date.now()}`),
    })
    await signIn(page)
    await page.goto('/profile')

    await expect(page.getByRole('heading', { level: 1, name: 'Marta Sousa' })).toBeVisible()
    await expect(page.getByText('Nº 2005 · Técnico')).toBeVisible()
    await expect(page.getByRole('definition').filter({ hasText: 'Laminadores' })).toBeVisible()
    await expect(page.getByText('Este dispositivo', { exact: true })).toBeVisible()

    // Email alerts: saved on change.
    const email = page.getByRole('switch', { name: 'Email da empresa' })
    await expect(email).toBeChecked()
    await email.click()
    await expect(email).not.toBeChecked()
    await expect
      .poll(async () => {
        const { data } = await admin()
          .from('notification_prefs')
          .select('email_enabled')
          .eq('profile_id', MARTA.id)
          .single()
        return data?.email_enabled
      })
      .toBe(false)

    // Language: the app switches at once…
    await page.getByRole('radio', { name: /English/ }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Your details' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')

    // …and comes back with the next sign-in, even if this browser's cookie says Portuguese.
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/sign-in/)
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    await signIn(page)
    await page.goto('/profile')
    await expect(page.getByRole('heading', { level: 2, name: 'Your details' })).toBeVisible()
  })
})
