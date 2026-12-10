import { expect, test } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

import { hasLocalSupabase, NO_SUPABASE_REASON, storageStateFor } from './harness/people'

/**
 * Machine models TL-05 / TL-11 (ticket #60) against local Supabase. The seed's Team Lead adds a
 * model, gives it two fields, edits one and removes the other after the TL-11 question; every
 * change publishes a new version. A técnico sees the model without the actions or the panel.
 * Desktop Chromium drives it (it writes to the database).
 */
test.describe('machine models', () => {
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || viewport?.width !== 1440,
    'Desktop Chromium only: it adds a model.',
  )

  test('a Team Lead adds a model, adds and edits fields, and removes one', async ({
    browser,
    baseURL,
  }, testInfo) => {
    const name = `Carda · Trützschler ${`${testInfo.retry}${Date.now()}`.slice(-6)}`
    const lead = await browser.newContext({ storageState: storageStateFor('team_lead') })
    await lead.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await lead.newPage()
    await page.goto('/settings/models?edit=new-model')
    const main = page.getByRole('main')
    const panel = page.getByRole('complementary')

    // «Adicionar modelo» opens the new model on its first field.
    await panel.getByLabel('Nome do modelo').fill(name)
    await panel.getByRole('button', { name: 'Adicionar modelo' }).click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await expect(main.getByText('Este modelo ainda não tem campos')).toBeVisible()

    // A check field; the preview follows the form.
    await panel.getByLabel('Nome do campo').fill('Correias verificadas')
    await expect(panel.getByText('Correias verificadas *')).toBeVisible()
    await panel.getByRole('button', { name: 'Guardar campo' }).click()
    await expect(main.getByRole('link', { name: /Correias verificadas/ })).toBeVisible()

    // A number field that updates the hours.
    await page.goto(page.url().replace(/field=[^&]+/, 'field=new'))
    await panel.getByLabel('Nome do campo').fill('Leitura do contador')
    await panel.getByRole('combobox', { name: 'Tipo' }).click()
    await page.getByRole('option', { name: 'Número' }).click()
    await panel.getByLabel('Unidade').fill('h')
    await panel.getByRole('switch', { name: 'Atualiza as horas da máquina' }).click()
    await panel.getByRole('button', { name: 'Guardar campo' }).click()
    await expect(main.getByText('Número · h · atualiza as horas da máquina')).toBeVisible()
    await expect(page.getByText(/· 2 campos ·/)).toBeVisible()

    // Edit the first field: it stops being required.
    await main.getByRole('link', { name: /Correias verificadas/ }).click()
    // Wait for the panel to swap to the clicked field before touching its controls.
    await expect(panel.getByLabel('Nome do campo')).toHaveValue('Correias verificadas')
    await panel.getByRole('switch', { name: 'Obrigatório' }).click()
    await panel.getByRole('button', { name: 'Guardar campo' }).click()
    await expect(
      main.getByRole('link', { name: /Correias verificadas/ }).getByText('Obrigatório'),
    ).toHaveCount(0)

    // TL-11: removing asks first and says saved logs keep the field.
    await main.getByRole('link', { name: /Leitura do contador/ }).click()
    await expect(panel.getByLabel('Nome do campo')).toHaveValue('Leitura do contador')
    await panel.getByRole('button', { name: 'Remover campo' }).click()
    const dialog = page.getByRole('dialog')
    await expect(
      dialog.getByText('Os registos já guardados mantêm o campo e o valor.', { exact: false }),
    ).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Remover campo' }).click()
    await expect(main.getByRole('link', { name: /Leitura do contador/ })).toHaveCount(0)
    await expect(page.getByText(/· 1 campo ·/)).toBeVisible()
    await lead.close()
  })

  test('a técnico sees the models but not the actions or the panel', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ storageState: storageStateFor('tecnico') })
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await context.newPage()
    await page.goto(
      '/settings/models?model=00000000-0000-4000-8000-000000003001&field=leitura-do-contador',
    )
    const main = page.getByRole('main')
    await expect(page.getByRole('heading', { level: 1, name: 'Contínuo · Rieter' })).toBeVisible()
    await expect(main.getByText('Leitura do contador')).toBeVisible()
    await expect(main.getByText('Só o Team Lead altera as definições')).toBeVisible()
    await expect(main.getByRole('link', { name: 'Adicionar campo' })).toHaveCount(0)
    await expect(page.getByRole('complementary').getByLabel('Nome do campo')).toHaveCount(0)
    await context.close()
  })
})
