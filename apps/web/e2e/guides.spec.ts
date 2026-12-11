import { expect, test } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

import { hasLocalSupabase, NO_SUPABASE_REASON, storageStateFor } from './harness/people'

/**
 * Guides TL-10 (ticket #63) against local Supabase and its Storage. The seed's Team Lead uploads
 * a PDF for Contínuo · Rieter, links it to a plan and saves; the plan panel lists it and «Abrir
 * PDF» answers with a short signed link. A file that only claims to be a PDF is refused on the
 * server. A técnico sees the guide without the actions. Desktop Chromium drives it (it writes).
 */
const MODEL = '00000000-0000-4000-8000-000000003001'
const PLAN = '00000000-0000-4000-8000-000000005002' // Limpeza geral

/** The smallest valid one-page PDF. */
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
)

test.describe('guides', () => {
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || viewport?.width !== 1440,
    'Desktop Chromium only: it uploads a guide.',
  )

  test('a Team Lead uploads a PDF guide, links it to a plan and opens it', async ({
    browser,
    baseURL,
  }, testInfo) => {
    const title = `Limpeza dos cilindros ${`${testInfo.retry}${Date.now()}`.slice(-6)}`
    const lead = await browser.newContext({ storageState: storageStateFor('team_lead') })
    await lead.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const page = await lead.newPage()
    await page.goto(`/guides?model=${MODEL}&edit=new`)
    const panel = page.getByRole('complementary')
    await expect(panel.getByRole('heading', { name: 'Adicionar guia' })).toBeVisible()

    // A file named .pdf that isn't one: uploaded, then refused by the server's check.
    await panel.getByLabel('Título').fill(title)
    await panel.getByLabel('Escolher PDF').setInputFiles({
      name: 'falso.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('not a pdf at all'),
    })
    await expect(panel.getByText(/PDF · \d/)).toBeVisible()
    await panel.getByRole('button', { name: 'Guardar guia' }).click()
    await expect(
      panel.getByText('Este ficheiro não é um PDF. Escolha um ficheiro PDF.'),
    ).toBeVisible()

    // The real PDF, linked to «Limpeza geral».
    await panel.getByLabel('Escolher PDF').setInputFiles({
      name: 'Limpeza_rev1.pdf',
      mimeType: 'application/pdf',
      buffer: PDF,
    })
    await expect(panel.getByText('Limpeza_rev1.pdf')).toBeVisible()
    await expect(panel.getByText(/PDF · \d/)).toBeVisible()
    await panel.getByRole('checkbox', { name: 'Limpeza geral' }).check()
    await panel.getByRole('button', { name: 'Guardar guia' }).click()
    await expect(page.getByText(`Guia adicionado: ${title}.`)).toBeVisible()

    // Open in the panel; «Abrir PDF» redirects to a signed link in the private bucket.
    await expect(page).toHaveURL(/guide=/)
    const guideId = new URL(page.url()).searchParams.get('guide') ?? ''
    await expect(panel.getByRole('heading', { name: title })).toBeVisible()
    await expect(panel.getByText('Limpeza geral')).toBeVisible()
    const response = await page.request.get(`/guides/${guideId}/pdf`, { maxRedirects: 0 })
    expect(response.status()).toBe(303)
    expect(response.headers()['location']).toContain('/storage/v1/object/sign/guides/')

    // The plan panel on TL-06 lists it.
    await page.goto(`/settings/models?model=${MODEL}&tab=plans&plan=${PLAN}`)
    await expect(
      page.getByRole('complementary').getByRole('link', { name: new RegExp(title) }),
    ).toBeVisible()

    // A técnico reads it, without the actions.
    const tecnico = await browser.newContext({ storageState: storageStateFor('tecnico') })
    await tecnico.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    const other = await tecnico.newPage()
    await other.goto(`/guides?guide=${guideId}`)
    await expect(
      other.getByRole('complementary').getByRole('heading', { name: title }),
    ).toBeVisible()
    await expect(other.getByRole('link', { name: 'Adicionar guia' })).toHaveCount(0)
    await expect(other.getByRole('link', { name: 'Editar guia' })).toHaveCount(0)
    await tecnico.close()

    // Removing it deletes the file too.
    await page.goto(`/guides?edit=${guideId}`)
    await page.getByRole('complementary').getByRole('button', { name: 'Remover guia' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Deixa de aparecer em 1 plano.')).toBeVisible()
    await dialog.getByRole('button', { name: 'Remover guia' }).click()
    await expect(page.getByText(`Guia removido: ${title}.`)).toBeVisible()
    await lead.close()
  })
})
