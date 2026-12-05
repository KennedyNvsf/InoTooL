import { devices, expect, test } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

import {
  hasLocalSupabase,
  NO_SUPABASE_REASON,
  signInThroughForm,
  storageStateFor,
  uniqueClientIp,
} from './harness/people'

/**
 * Team TL-03 / TL-13 (ticket #29) against local Supabase: the M2 exit criterion. The seed's Team
 * Lead adds a técnico with a fresh email, the técnico signs in on a phone, and deactivating
 * signs them out at once. Desktop Chromium drives it; the técnico uses a Pixel 7 context.
 */
test.describe('team', () => {
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || viewport?.width !== 1440,
    'Desktop Chromium only: it adds a person.',
  )

  test('a Team Lead adds a técnico who signs in on a phone; deactivation signs them out', async ({
    browser,
    baseURL,
  }, testInfo) => {
    const run = `${testInfo.retry}-${Date.now()}`
    const newPerson = {
      name: `Bruno Teste ${run.slice(-6)}`,
      email: `bruno.${run}@example.test`,
      workId: `9${run.slice(-5)}`,
    }

    // The Team Lead.
    const lead = await browser.newContext({ storageState: storageStateFor('team_lead') })
    await lead.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await lead.newPage()
    await page.goto('/team')
    await expect(page.getByRole('heading', { level: 1, name: 'Equipa' })).toBeVisible()

    await page.getByRole('link', { name: 'Adicionar pessoa' }).click()
    const panel = page.getByRole('complementary')
    await panel.getByLabel('Nome').fill(newPerson.name)
    await panel.getByLabel('Email da empresa').fill(newPerson.email)
    await panel.getByLabel('Nº de trabalhador').fill(newPerson.workId)
    await panel.getByRole('switch', { name: 'Laminadores' }).click()
    await panel.getByRole('button', { name: 'Adicionar pessoa' }).click()

    // The new person opens in the panel, with Laminadores access.
    await expect(panel.getByRole('heading', { name: newPerson.name })).toBeVisible()
    await expect(panel.getByRole('switch', { name: 'Laminadores' })).toBeChecked()
    await expect(page.getByRole('link', { name: new RegExp(newPerson.name) })).toBeVisible()

    // The técnico signs in on a phone and lands on first access.
    const phone = await browser.newContext({ ...devices['Pixel 7'] })
    await phone.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    await phone.setExtraHTTPHeaders({ 'x-forwarded-for': uniqueClientIp(`team|${run}`) })
    const tecnico = await phone.newPage()
    await tecnico.goto('/sign-in')
    await signInThroughForm(tecnico, newPerson, { keepSignedIn: true })
    await expect(tecnico).toHaveURL(/\/first-access$/)
    await expect(
      tecnico.getByRole('heading', { level: 1, name: `Bem-vindo, ${newPerson.name}` }),
    ).toBeVisible()

    // TL-13: deactivate, confirming in the dialog (focus starts on Cancelar).
    await panel.getByRole('button', { name: 'Desativar acesso' }).click()
    const dialog = page.getByRole('dialog', { name: `Desativar o acesso de ${newPerson.name}?` })
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Desativar acesso' }).click()
    await expect(panel.getByRole('button', { name: 'Reativar acesso' })).toBeVisible()

    // Signed out at once, and can't sign in again.
    await tecnico.reload()
    await expect(tecnico).toHaveURL(/\/sign-in/)
    await signInThroughForm(tecnico, newPerson)
    await expect(tecnico.getByText('Esta conta foi desativada')).toBeVisible()

    await Promise.all([lead.close(), phone.close()])
  })
})
