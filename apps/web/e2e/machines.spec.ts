import { expect, test } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

import { hasLocalSupabase, NO_SUPABASE_REASON, storageStateFor } from './harness/people'

/**
 * Setores on real data (ticket #64) against the development seed: a sector added on Setores
 * shows in the tree at once; the machine panel shows plans and hours; «Record hours» opens the hours step
 * (TC-12, #93), which checks the reading; a técnico outside the machine's sector sees health but not deadlines or the form.
 * Desktop Chromium drives it (it writes to the database).
 */
const LAMINADORES = '00000000-0000-4000-8000-000000001001'
const CONTINUOS = '00000000-0000-4000-8000-000000001002'
const F1 = '00000000-0000-4000-8000-000000002001'
const F2 = '00000000-0000-4000-8000-000000002002'
const LAM1 = '00000000-0000-4000-8000-000000004001'
const CONT4 = '00000000-0000-4000-8000-000000004006'

const panelUrl = (sector: string, area: string, machine: string) =>
  `/sectors?sector=${sector}&area=${area}&panel=machine&machine=${machine}`

test.describe('machines on real data', () => {
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || viewport?.width !== 1440,
    'Desktop Chromium only: it writes to the database.',
  )

  test('a new sector shows in the tree straight away', async ({ browser, baseURL }, testInfo) => {
    const name = `Penteadeiras T${`${testInfo.retry}${Date.now()}`.slice(-6)}`
    const lead = await browser.newContext({ storageState: storageStateFor('team_lead') })
    await lead.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await lead.newPage()
    await page.goto('/sectors?edit=new-sector')
    await page.getByRole('complementary').getByLabel('Nome do setor').fill(name)
    await page.getByRole('complementary').getByRole('button', { name: 'Adicionar setor' }).click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    const tree = page.getByRole('navigation', { name: 'Máquinas' })
    await expect(tree.getByRole('button', { name: new RegExp(name) })).toBeVisible()
    await lead.close()
  })

  test('a Team Lead records hours, and a reading below the last one is refused', async ({
    browser,
    baseURL,
  }) => {
    const lead = await browser.newContext({ storageState: storageStateFor('team_lead') })
    await lead.addCookies([{ name: LOCALE_COOKIE, value: 'en', url: baseURL ?? '' }])
    const page = await lead.newPage()
    await page.goto(panelUrl(CONTINUOS, F2, CONT4))
    const panel = page.getByRole('complementary')
    await expect(panel.getByRole('heading', { level: 2, name: 'F2 · Cont4' })).toBeVisible()
    await expect(panel.getByText('Lubrificação dos fusos')).toBeVisible()
    await expect(panel.getByText('Every 90 days or 1,500 h')).toBeVisible()

    // Earlier runs may have raised the counter: read it, go above it, then try below it.
    const recordHours = panel.getByRole('link', { name: 'Record hours' })
    await recordHours.click()
    await expect(panel.getByRole('heading', { level: 2, name: 'Record hours' })).toBeVisible()
    const helper = await panel.getByText(/^Previous: /).textContent()
    const last = Number(/Previous: ([\d,.]+) h/.exec(helper ?? '')?.[1]?.replace(/,/g, '') ?? '0')
    const next = Math.floor(last) + 25
    const field = panel.getByLabel('Counter reading (h)')
    await field.fill(String(next))
    await panel.getByRole('button', { name: 'Save reading' }).click()
    await expect(page.getByText(`Hours recorded: ${next.toLocaleString('en-GB')} h`)).toBeVisible()
    await expect(
      panel.getByText(new RegExp(`^${next.toLocaleString('en-GB')} h · read on`)),
    ).toBeVisible()

    await recordHours.click()
    await field.fill(String(next - 10))
    await panel.getByRole('button', { name: 'Save reading' }).click()
    await expect(panel.getByText(/can't be below the last one/)).toBeVisible()
    await expect(field).toBeFocused()
    await lead.close()
  })

  test('a técnico sees deadlines and the form only in their own sector', async ({
    browser,
    baseURL,
  }) => {
    // João has access to Laminadores, not Contínuos (seed).
    const context = await browser.newContext({ storageState: storageStateFor('tecnico') })
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'en', url: baseURL ?? '' }])
    const page = await context.newPage()
    const panel = page.getByRole('complementary')

    await page.goto(panelUrl(LAMINADORES, F1, LAM1))
    await expect(panel.getByRole('heading', { level: 2, name: 'F1 · Lam1' })).toBeVisible()
    await expect(panel.getByRole('link', { name: 'Record hours' })).toBeVisible()

    await page.goto(panelUrl(CONTINUOS, F2, CONT4))
    await expect(panel.getByRole('heading', { level: 2, name: 'F2 · Cont4' })).toBeVisible()
    await expect(
      panel.getByText('Deadlines show only to people with access to this sector.'),
    ).toBeVisible()
    await expect(panel.getByRole('link', { name: 'Record hours' })).toHaveCount(0)
    await context.close()
  })
})
