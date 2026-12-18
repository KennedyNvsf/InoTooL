import { expect, test } from '@playwright/test'

import { addDays, lisbonDate } from '@inotool/domain'

import { LOCALE_COOKIE } from '@/i18n/locale'

import { hasLocalSupabase, NO_SUPABASE_REASON, storageStateFor } from './harness/people'

/**
 * Machine models TL-05 / TL-11 (ticket #60) against local Supabase. The seed's Team Lead adds a
 * model, gives it two fields, edits one and removes the other after the TL-11 question; every
 * change publishes a new version. A técnico sees the model without the actions or the panel.
 * Desktop Chromium drives it (it writes to the database).
 */
const MODEL = '00000000-0000-4000-8000-000000003001'
const CONTINUOS = '00000000-0000-4000-8000-000000001002'
const F2 = '00000000-0000-4000-8000-000000002002'
const CONT4 = '00000000-0000-4000-8000-000000004006'
/** Laminador · Rieter: one plan, «Limpeza e afinação», every 30 days (seed). */
const LAMINADOR = '00000000-0000-4000-8000-000000003002'
const LAMINADORES = '00000000-0000-4000-8000-000000001001'
const F1 = '00000000-0000-4000-8000-000000002001'

/** «16/12/2026»: a Lisbon calendar date as the app prints it. */
function shortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return `${day ?? ''}/${month ?? ''}/${year ?? ''}`
}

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

  test('a Team Lead adds a plan, changes it and removes it; the machines follow (#61)', async ({
    browser,
    baseURL,
  }, testInfo) => {
    const name = `Inspeção ${`${testInfo.retry}${Date.now()}`.slice(-6)}`
    const lead = await browser.newContext({ storageState: storageStateFor('team_lead') })
    await lead.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await lead.newPage()
    // Contínuo · Rieter: Cont3 and Cont4 are on it (seed).
    await page.goto(`/settings/models?model=${MODEL}&tab=plans`)
    const main = page.getByRole('main')
    const panel = page.getByRole('complementary')
    await expect(main.getByRole('tab', { name: /Planos/, selected: true })).toBeVisible()

    // TL-06 «Adicionar plano»: by date, 30 days, warned 3 days before.
    await main.getByRole('link', { name: 'Adicionar plano' }).click()
    await panel.getByLabel('Nome do plano').fill(name)
    await panel.getByLabel('A cada (dias)').fill('30')
    await panel.getByLabel('Dias antes').fill('3')
    await expect(panel.getByText('quando faltarem 3 dias')).toBeVisible()
    await panel.getByRole('button', { name: 'Guardar plano' }).click()
    await expect(
      page.getByText(`Plano adicionado: ${name} · 2 máquinas com prazo novo`),
    ).toBeVisible()
    await expect(main.getByRole('link', { name: new RegExp(name) })).toBeVisible()

    // A warning as long as the interval is refused, with focus on the field.
    await panel.getByLabel('Dias antes').fill('30')
    await panel.getByRole('button', { name: 'Guardar plano' }).click()
    await expect(
      panel.getByText('O aviso tem de ser menor do que o intervalo de dias.'),
    ).toBeVisible()
    await expect(panel.getByLabel('Dias antes')).toBeFocused()

    // Change it to date and hours: the open tasks are recalculated.
    await panel.getByLabel('Dias antes').fill('3')
    await panel.getByRole('radio', { name: /Por data e horas/ }).click()
    await panel.getByLabel('A cada (horas)').fill('600')
    await panel.getByRole('button', { name: 'Guardar plano' }).click()
    await expect(
      page.getByText(`Plano guardado: ${name} · prazos de 2 máquinas recalculados`),
    ).toBeVisible()
    await expect(
      main.getByText('A cada 30 dias ou 600 h · o que vier primeiro').first(),
    ).toBeVisible()

    // The machine panel shows the new plan.
    const machinePage = await lead.newPage()
    await machinePage.goto(`/sectors?sector=${CONTINUOS}&area=${F2}&panel=machine&machine=${CONT4}`)
    await expect(machinePage.getByRole('complementary').getByText(name)).toBeVisible()

    // TL-12: removing says how many open tasks are cancelled.
    await panel.getByRole('button', { name: 'Remover plano' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('2 tarefas abertas deste plano são canceladas.')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Remover plano' }).click()
    await expect(main.getByRole('link', { name: new RegExp(name) })).toHaveCount(0)

    await machinePage.reload()
    await expect(machinePage.getByRole('complementary').getByText(name)).toHaveCount(0)
    await lead.close()
  })

  test('a Team Lead adds a machine and sees its tasks and health (#62)', async ({
    browser,
    baseURL,
  }, testInfo) => {
    // «Nv…», not «Lam…»: other specs find seed machines like «Lam3» by name.
    const name = `Nv${`${testInfo.retry}${Date.now()}`.slice(-6)}`
    const lead = await browser.newContext({ storageState: storageStateFor('team_lead') })
    await lead.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await lead.newPage()
    await page.goto(`/settings/models?model=${LAMINADOR}&tab=machines`)
    const main = page.getByRole('main')
    const panel = page.getByRole('complementary')
    await expect(main.getByRole('tab', { name: /Máquinas/, selected: true })).toBeVisible()

    // TL-07: the model's sector and its first area are chosen; the name shows its prefix.
    await main.getByRole('link', { name: 'Adicionar máquina' }).click()
    await expect(panel.getByText('Laminadores · Fiação 1')).toBeVisible()
    await panel.getByLabel('Nome').fill(name)
    await expect(panel.getByText(`Aparece como F1 · ${name} em todo o InoTooL.`)).toBeVisible()
    await panel.getByLabel('Leitura atual do contador').fill('1200')
    const today = lisbonDate(new Date())
    await expect(panel.getByText(shortDate(addDays(today, 30)))).toBeVisible()

    // The machine was cleaned 25 days ago: its first deadline is in 5 days.
    await panel.getByRole('switch', { name: 'Começar os planos hoje' }).click()
    await panel.getByLabel('Última manutenção', { exact: true }).fill(addDays(today, -25))
    await expect(panel.getByText(shortDate(addDays(today, 5)))).toBeVisible()
    await panel.getByRole('button', { name: 'Adicionar máquina' }).click()
    await expect(page.getByText(`F1 · ${name} adicionada · 1 plano criado.`)).toBeVisible()

    // Its row: health from its new task; the row opens its panel on Setores with the plan.
    const row = main.getByRole('link', { name: new RegExp(`F1 · ${name}`) })
    await expect(row).toContainText('Em dia')
    await expect(row).toContainText('em 5 dias')
    await row.click()
    await expect(page).toHaveURL(/\/sectors\?.*panel=machine/)
    await expect(page.getByRole('complementary').getByText('Limpeza e afinação')).toBeVisible()

    // The same name in the same area is refused, with focus on the name.
    await page.goto(`/settings/models?model=${LAMINADOR}&tab=machines&edit=new-machine`)
    await panel.getByLabel('Nome').fill(name)
    await panel.getByRole('button', { name: 'Adicionar máquina' }).click()
    await expect(panel.getByText('Já existe uma máquina com este nome em Fiação 1.')).toBeVisible()
    await expect(panel.getByLabel('Nome')).toBeFocused()
    await lead.close()
  })

  test('a Team Lead adds a machine from a populated sector and lands on it (#78)', async ({
    browser,
    baseURL,
  }, testInfo) => {
    const name = `Nv${`${testInfo.retry}${Date.now()}`.slice(-5)}9`
    const lead = await browser.newContext({ storageState: storageStateFor('team_lead') })
    await lead.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await lead.newPage()
    await page.goto(`/sectors?sector=${LAMINADORES}`)
    const main = page.getByRole('main')

    // Cancelar goes back to the sector.
    await main.getByRole('link', { name: 'Adicionar máquina' }).click()
    const panel = page.getByRole('complementary')
    await expect(panel.getByText('Laminadores · Fiação 1')).toBeVisible()
    await panel.getByRole('button', { name: 'Cancelar' }).click()
    await expect(page).toHaveURL(
      (url) => url.pathname === '/sectors' && url.searchParams.get('sector') === LAMINADORES,
    )

    // Saving opens the new machine's panel in its area.
    await main.getByRole('link', { name: 'Adicionar máquina' }).click()
    await panel.getByLabel('Nome').fill(name)
    await panel.getByLabel('Leitura atual do contador').fill('800')
    await panel.getByRole('button', { name: 'Adicionar máquina' }).click()
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === '/sectors' &&
        url.searchParams.get('sector') === LAMINADORES &&
        url.searchParams.get('area') === F1 &&
        url.searchParams.get('panel') === 'machine',
    )
    await expect(
      page.getByRole('complementary').getByRole('heading', { name: `F1 · ${name}` }),
    ).toBeVisible()
    await lead.close()

    // A técnico sees the sector without the button.
    const tecnico = await browser.newContext({ storageState: storageStateFor('tecnico') })
    await tecnico.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const other = await tecnico.newPage()
    await other.goto(`/sectors?sector=${LAMINADORES}&area=${F1}`)
    await expect(other.getByRole('heading', { level: 1, name: 'Fiação 1' })).toBeVisible()
    await expect(other.getByRole('link', { name: 'Adicionar máquina' })).toHaveCount(0)
    await tecnico.close()
  })

  test('a Team Lead edits, archives, restores and deletes a machine (#80)', async ({
    browser,
    baseURL,
  }, testInfo) => {
    const name = `Ed${`${testInfo.retry}${Date.now()}`.slice(-5)}`
    const renamed = `${name}b`
    const lead = await browser.newContext({ storageState: storageStateFor('team_lead') })
    await lead.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await lead.newPage()
    const panel = page.getByRole('complementary')
    const dialog = page.getByRole('dialog')

    // A fresh machine, added from Laminadores.
    await page.goto(`/sectors?sector=${LAMINADORES}`)
    await page.getByRole('main').getByRole('link', { name: 'Adicionar máquina' }).click()
    await panel.getByLabel('Nome').fill(name)
    await panel.getByLabel('Leitura atual do contador').fill('10')
    await panel.getByRole('button', { name: 'Adicionar máquina' }).click()
    await expect(panel.getByRole('heading', { name: `F1 · ${name}` })).toBeVisible()

    // Edit: rename it.
    await panel.getByRole('link', { name: 'Editar máquina' }).click()
    await expect(panel.getByRole('heading', { name: 'Editar máquina' })).toBeVisible()
    await panel.getByLabel('Nome').fill(renamed)
    await panel.getByRole('button', { name: 'Guardar alterações' }).click()
    await expect(page.getByText(`F1 · ${renamed} guardada.`)).toBeVisible()
    await expect(panel.getByRole('heading', { name: `F1 · ${renamed}` })).toBeVisible()

    // Archive: it leaves the area and shows in the sector's archived list.
    await panel.getByRole('button', { name: 'Arquivar máquina' }).click()
    await expect(dialog.getByRole('heading', { name: `Arquivar F1 · ${renamed}?` })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Arquivar máquina' }).click()
    await expect(page.getByText(`F1 · ${renamed} arquivada.`)).toBeVisible()
    await expect(
      page.getByRole('main').getByRole('link', { name: new RegExp(`F1 · ${renamed}`) }),
    ).toHaveCount(0)

    // Restore it from the sector page.
    await page.goto(`/sectors?sector=${LAMINADORES}`)
    const archived = page
      .getByRole('main')
      .getByRole('listitem')
      .filter({ hasText: `F1 · ${renamed}` })
    await archived.getByRole('button', { name: `Restaurar F1 · ${renamed}` }).click()
    await expect(page.getByText(`F1 · ${renamed} restaurada.`)).toBeVisible()

    // Delete it: nothing was ever done on it.
    await page.goto(`/sectors?sector=${LAMINADORES}&area=${F1}`)
    await page
      .getByRole('main')
      .getByRole('link', { name: new RegExp(`F1 · ${renamed}`) })
      .click()
    await panel.getByRole('button', { name: 'Eliminar máquina' }).click()
    await expect(dialog.getByText('Não é possível desfazer.')).toBeVisible()
    await dialog.getByRole('button', { name: 'Eliminar máquina' }).click()
    await expect(page.getByText(`F1 · ${renamed} eliminada.`)).toBeVisible()
    await expect(
      page.getByRole('main').getByRole('link', { name: new RegExp(`F1 · ${renamed}`) }),
    ).toHaveCount(0)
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
