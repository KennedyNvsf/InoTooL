import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

import {
  hasLocalSupabase,
  NO_SUPABASE_REASON,
  signInThroughForm,
  uniqueClientIp,
} from './harness/people'

/**
 * First access (ticket #27, Figma AC-05 167:252, AC-06 167:318) against local Supabase, with
 * Tiago Mendes from the seed: the only person who hasn't done it. Desktop Chromium only, since
 * it can run once per database. Layout and axe for both steps are checked by the harness on
 * /dev/first-access.
 */
const TIAGO = {
  id: '00000000-0000-4000-8000-000000000204',
  email: 'tiago.mendes@example.test',
  workId: '2004',
}

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('Local Supabase env is missing')
  return createClient(url, key, { auth: { persistSession: false } })
}

test.describe('first access', () => {
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || viewport?.width !== 1440,
    'Desktop Chromium only: it changes the person once.',
  )

  test('shown once after the first sign-in; the alerts choice is saved', async ({
    page,
    context,
    baseURL,
  }, testInfo) => {
    const db = admin()
    // Retries start from a person who hasn't done first access.
    await db.from('profiles').update({ onboarded_at: null }).eq('id', TIAGO.id)

    await context.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    await context.setExtraHTTPHeaders({
      'x-forwarded-for': uniqueClientIp(`first-access|${testInfo.retry}|${Date.now()}`),
    })
    await page.goto('/sign-in')
    await signInThroughForm(page, TIAGO, { keepSignedIn: true })

    // AC-05: the details the Team Lead entered.
    await expect(page).toHaveURL(/\/first-access$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Bem-vindo, Tiago Mendes' }),
    ).toBeVisible()
    await expect(page.getByText('PRIMEIRO ACESSO · 1 DE 2', { exact: false })).toBeVisible()
    await expect(page.getByRole('definition').filter({ hasText: 'Contínuos' })).toBeVisible()
    await expect(page.getByRole('definition').filter({ hasText: 'Ana Ribeiro' })).toBeVisible()

    // The app itself waits until first access is done.
    await page.goto('/my-tasks')
    await expect(page).toHaveURL(/\/first-access$/)

    await page.getByRole('link', { name: 'Continuar' }).click()

    // AC-06: email alerts on by default; push arrives in M4.
    await expect(
      page.getByRole('heading', { level: 1, name: 'Como quer ser avisado?' }),
    ).toBeVisible()
    const email = page.getByRole('switch', { name: 'Email da empresa' })
    await expect(email).toBeChecked()
    await expect(page.getByRole('switch', { name: 'Notificações no telemóvel' })).toBeDisabled()
    await email.click()
    await expect(email).not.toBeChecked()

    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page).not.toHaveURL(/\/first-access/)

    const { data: prefs } = await db
      .from('notification_prefs')
      .select('email_enabled')
      .eq('profile_id', TIAGO.id)
      .single()
    expect(prefs?.email_enabled).toBe(false)

    // Shown once.
    await page.goto('/first-access')
    await expect(page).not.toHaveURL(/\/first-access/)
  })
})
