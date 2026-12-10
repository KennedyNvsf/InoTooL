import { expect, test } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

import {
  hasLocalSupabase,
  NO_SUPABASE_REASON,
  SEED_PEOPLE,
  signInThroughForm,
  uniqueClientIp,
} from './harness/people'

/**
 * Sign-in (ticket #23, Figma AC-01 to AC-04, errors 166:159) against local Supabase and the
 * development seed. Each test gets its own client IP, so failures in one never lock another out.
 * Desktop and phone Chromium; the harness covers layout, axe and motion.
 */
test.describe('sign-in', () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(
      !['desktop-chromium', 'phone-chromium'].includes(testInfo.project.name),
      'Behaviour: desktop and phone Chromium are enough.',
    )
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    // Unique per test, project and retry: desktop and phone run in parallel, and a lockout
    // persists in the database for 5 minutes, so nothing may be shared between runs.
    await context.setExtraHTTPHeaders({
      'x-forwarded-for': uniqueClientIp(
        `${testInfo.titlePath.join(' ')}|${testInfo.project.name}|${testInfo.retry}|${Date.now()}`,
      ),
    })
  })

  test('signed out, an app page sends you to sign-in and remembers where you were going', async ({
    page,
  }) => {
    await page.goto('/sectors?area=lam-f1')
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fsectors%3Farea%3Dlam-f1$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('unknown URLs still 404 instead of asking to sign in', async ({ page }) => {
    const response = await page.goto('/this-page-does-not-exist')
    expect(response?.status()).toBe(404)
  })

  test('a Team Lead signs in and lands on the page they asked for', async ({ page }) => {
    test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
    // The seed's Laminadores · Fiação 1 (#64).
    const target =
      '/sectors?sector=00000000-0000-4000-8000-000000001001&area=00000000-0000-4000-8000-000000002001'
    await page.goto(`/sign-in?next=${encodeURIComponent(target)}`)
    await signInThroughForm(page, SEED_PEOPLE.team_lead)
    await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === target)
    await expect(page.getByRole('heading', { level: 1, name: 'Fiação 1' })).toBeVisible()
  })

  test('wrong details: both fields red, one neutral message, email kept, focus on email', async ({
    page,
  }) => {
    test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
    await page.goto('/sign-in')
    await signInThroughForm(page, { email: SEED_PEOPLE.tecnico.email, workId: '9999' })

    const message = page
      .getByRole('alert')
      .filter({ hasText: 'Email ou nº de trabalhador incorretos' })
    await expect(message).toBeVisible()
    const email = page.getByLabel(/^Email$/)
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByLabel('Nº de trabalhador')).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toHaveValue(SEED_PEOPLE.tecnico.email)
    await expect(email).toBeFocused()
  })

  test('an unknown email gets exactly the same message', async ({ page }) => {
    test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
    await page.goto('/sign-in')
    await signInThroughForm(page, { email: 'nobody@example.test', workId: '2001' })
    await expect(
      page.getByRole('alert').filter({ hasText: 'Email ou nº de trabalhador incorretos' }),
    ).toBeVisible()
  })

  test('5 failures lock sign-in and show the time it lifts, with «Entrar» disabled', async ({
    page,
  }, testInfo) => {
    test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
    await page.goto('/sign-in')
    const person = {
      email: `lockout-${testInfo.project.name}-${testInfo.retry}-${Date.now()}@example.test`,
      workId: 'x',
    }
    // Each attempt shows the same message, so wait for the form's server response rather than
    // the message, or attempts would overlap.
    const submit = async () => {
      const answered = page.waitForResponse(
        (response) => response.request().method() === 'POST' && response.url().includes('/sign-in'),
      )
      await signInThroughForm(page, person)
      await answered
    }

    for (let attempt = 0; attempt < 5; attempt += 1) await submit()
    await expect(page.getByText('Email ou nº de trabalhador incorretos')).toBeVisible()

    // The 6th attempt finds 5 failures in the window: locked, with the time it lifts.
    await submit()
    await expect(
      page.getByText(/Demasiadas tentativas\. Pode tentar de novo às \d{2}:\d{2}\./),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeDisabled()
  })

  test('sign out ends the session: app pages ask to sign in again', async ({ page }) => {
    test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
    await page.goto('/sign-in')
    await signInThroughForm(page, SEED_PEOPLE.consulta)
    await expect(page).toHaveURL(/\/my-tasks$/)

    await page
      .getByRole('button', { name: /Menu de Carla Lopes/ })
      .filter({ visible: true })
      .click()
    await page.getByRole('menuitem', { name: 'Sair' }).click()
    await expect(page).toHaveURL(/\/sign-in$/)

    await page.goto('/my-tasks')
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fmy-tasks$/)
  })
})
