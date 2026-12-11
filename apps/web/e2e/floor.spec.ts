import { expect, test } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

import { hasLocalSupabase, NO_SUPABASE_REASON, storageStateFor } from './harness/people'

/**
 * Sectors and areas TL-08 / TL-09 (ticket #59) against local Supabase. The seed's Team Lead adds a
 * sector, links the existing Fiação 1 area to it, renames it and moves it up; a técnico sees the
 * same overview without the forms. Desktop Chromium drives it (it writes to the database).
 */
test.describe('sectors and areas', () => {
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || viewport?.width !== 1440,
    'Desktop Chromium only: it adds a sector.',
  )

  test('a Team Lead adds a sector, gives it an area, renames it and moves it up', async ({
    browser,
    baseURL,
  }, testInfo) => {
    const suffix = `${testInfo.retry}${Date.now()}`.slice(-6)
    const name = `Penteadeiras ${suffix}`
    const renamed = `Penteadeiras R${suffix}`

    const lead = await browser.newContext({ storageState: storageStateFor('team_lead') })
    await lead.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await lead.newPage()
    await page.goto('/sectors')
    const main = page.getByRole('main')
    await expect(page.getByRole('heading', { level: 1, name: 'Setores' })).toBeVisible()
    await expect(main.getByRole('heading', { level: 2, name: 'Laminadores' })).toBeVisible()

    // TL-08 → «Adicionar setor».
    await main.getByRole('link', { name: 'Adicionar setor' }).click()
    const panel = page.getByRole('complementary')
    await panel.getByLabel('Nome do setor').fill(name)
    await panel.getByRole('button', { name: 'Adicionar setor' }).click()

    // TL-09: the new sector, empty, asks for an area first.
    await expect(page).toHaveURL(/sector=/)
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await expect(main.getByText(/Criado hoje por .* · sem áreas · sem máquinas/)).toBeVisible()
    await expect(
      main.getByRole('heading', { name: `Ainda não há máquinas em ${name}` }),
    ).toBeVisible()

    // Link the existing Fiação 1 area.
    await main.getByRole('link', { name: 'Adicionar área' }).click()
    await panel.getByRole('radio', { name: /F1 · Fiação 1/ }).click()
    await panel.getByRole('button', { name: 'Adicionar área' }).click()
    await expect(main.getByText(/· 1 área · sem máquinas/)).toBeVisible()
    await expect(
      main.getByText('Adicione a primeira máquina à área Fiação 1.', { exact: false }),
    ).toBeVisible()

    // Rename and move it above the others.
    await main.getByRole('link', { name: 'Editar setor' }).click()
    await panel.getByLabel('Nome do setor').fill(renamed)
    await panel.getByRole('button', { name: 'Guardar alterações' }).click()
    await expect(page.getByRole('heading', { level: 1, name: renamed })).toBeVisible()
    // Up until it's first (earlier local runs may have left other sectors behind).
    const up = panel.getByRole('button', { name: 'Subir', exact: true })
    const down = panel.getByRole('button', { name: 'Descer', exact: true })
    await expect(up).toBeEnabled()
    for (let step = 0; step < 50 && (await up.isEnabled()); step += 1) {
      await up.click()
      // Both buttons are disabled while a move saves; «Descer» comes back once it has (the
      // sector is no longer last), so «Subir» is only read after each move lands.
      await expect(down).toBeEnabled()
    }
    await expect(up).toBeDisabled()

    // Back on TL-08 the renamed sector comes first, with Fiação 1 and no machines.
    await page.goto('/sectors')
    await expect(main.getByRole('heading', { level: 2 }).first()).toHaveText(renamed)
    const card = main.getByRole('article').filter({ hasText: renamed })
    await expect(card.getByText('Fiação 1: sem máquinas')).toBeAttached()
    await expect(card.getByText('Sem modelo de máquina ainda')).toBeVisible()
    await lead.close()
  })

  test('a técnico sees the sectors but not the forms', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ storageState: storageStateFor('tecnico') })
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await context.newPage()
    await page.goto('/sectors')
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 2, name: 'Laminadores' })).toBeVisible()
    await expect(main.getByRole('link', { name: 'Adicionar setor' })).toHaveCount(0)

    await page.goto('/sectors?edit=new-sector')
    await expect(page.getByRole('complementary').getByLabel('Nome do setor')).toHaveCount(0)
    await context.close()
  })
})
