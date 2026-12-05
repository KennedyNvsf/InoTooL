import { createClient } from '@supabase/supabase-js'
import { expect, test, type Browser } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

import {
  hasLocalSupabase,
  NO_SUPABASE_REASON,
  signInThroughForm,
  uniqueClientIp,
} from './harness/people'

/**
 * New-device email and «Não fui eu» (ticket #25, Figma N-04 172:27, N-05 172:119) against local
 * Supabase. Uses Rui Costa from the seed, whom no other test signs in as, because «Não fui eu»
 * signs that person out everywhere. Desktop Chromium only: the projects run in parallel and
 * would sign the same person out under each other.
 */
const RUI = {
  id: '00000000-0000-4000-8000-000000000203',
  email: 'rui.costa@example.test',
  workId: '2003',
}
const TEAM_LEAD_ID = '00000000-0000-4000-8000-000000000101'

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('Local Supabase env is missing')
  return createClient(url, key, { auth: { persistSession: false } })
}

async function signedInDevice(browser: Browser, baseURL: string, seed: string) {
  const context = await browser.newContext()
  await context.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL }])
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': uniqueClientIp(seed) })
  const page = await context.newPage()
  await page.goto('/sign-in')
  await signInThroughForm(page, RUI, { keepSignedIn: true })
  await expect(page).not.toHaveURL(/\/sign-in/)
  return { context, page }
}

test.describe('não fui eu', () => {
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || viewport?.width !== 1440,
    'Desktop Chromium only: it signs a person out.',
  )

  test('a new device queues N-04; its link signs the person out everywhere, once', async ({
    browser,
    baseURL,
  }, testInfo) => {
    const run = `${testInfo.retry}|${Date.now()}`
    const startedAt = new Date().toISOString()
    const db = admin()

    // Two devices: the second is new for Rui, so it queues the new-device email.
    const first = await signedInDevice(browser, baseURL ?? '', `not-me-a|${run}`)
    const second = await signedInDevice(browser, baseURL ?? '', `not-me-b|${run}`)

    const { data: alerts } = await db
      .from('notifications')
      .select('payload, created_at')
      .eq('recipient_id', RUI.id)
      .eq('event', 'new_device')
      .gte('created_at', startedAt)
      .order('created_at', { ascending: false })
    const payload = alerts?.[0]?.payload as { notMeUrl?: string; isShared?: boolean } | undefined
    expect(payload?.notMeUrl, 'N-04 is queued with a «Não fui eu» link').toBeTruthy()
    expect(payload?.isShared).toBe(false)

    // Opening the link only shows the confirmation (mail scanners open links too).
    const link = new URL(payload?.notMeUrl ?? '')
    const visitor = await browser.newPage()
    await visitor.goto(`${link.pathname}${link.search}`)
    await expect(visitor.getByRole('heading', { level: 1, name: 'Não foi você?' })).toBeVisible()
    await first.page.reload()
    await expect(first.page).not.toHaveURL(/\/sign-in/)

    // Confirming ends every session and shows N-05.
    await visitor.getByRole('button', { name: 'Terminar sessões' }).click()
    await expect(
      visitor.getByRole('heading', { level: 1, name: 'Sessões terminadas' }),
    ).toBeVisible()
    await expect(visitor.getByText('avisámos Ana Ribeiro, o seu Team Lead')).toBeVisible()

    for (const device of [first, second]) {
      await device.page.reload()
      await expect(device.page).toHaveURL(/\/sign-in/)
    }

    // N-06 to the Team Lead.
    const { count } = await db
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', TEAM_LEAD_ID)
      .eq('event', 'unrecognised_sign_in')
      .gte('created_at', startedAt)
    expect(count).toBe(1)

    // The link works once.
    await visitor.goto(`${link.pathname}${link.search}`)
    await visitor.getByRole('button', { name: 'Terminar sessões' }).click()
    await expect(
      visitor.getByRole('heading', { level: 1, name: 'Este link já foi usado' }),
    ).toBeVisible()

    await Promise.all([first.context.close(), second.context.close(), visitor.close()])
  })

  test('an altered link is refused', async ({ page }) => {
    await page.goto('/nao-fui-eu?token=0f8fad5b-d9cb-469f-a165-70867728950e.forged')
    await page.getByRole('button', { name: 'Terminar sessões' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Link inválido' })).toBeVisible()
  })
})
