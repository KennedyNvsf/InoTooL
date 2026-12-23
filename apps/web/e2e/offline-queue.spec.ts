import { expect, test } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

import { axeProblems, overflowProblems, settleAnimations } from './harness/checks'

/**
 * Offline queue and TC-11 (#92) on the dev preview, which has no session: a log saved without
 * connection stays on the device, the panel shows «Guardado neste dispositivo», the shell
 * counts it, and it is still there after a reload. Sending a queued log to the real endpoint
 * and the conflict notice are covered with the M4 flow tests (#98).
 */
test.describe('offline queue', () => {
  test('a log saved offline is kept on the device and counted', async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])
    await page.goto('/dev/my-tasks?panel=task&task=t1&step=log')

    for (const id of ['fusos', 'oleo', 'fugas']) {
      await page.locator(`[data-field="${id}"] button`).first().click()
    }
    await page.locator('[data-field="contador"] input').fill('38412')
    await page.locator('[data-field="_duration"] input').fill('45')

    await context.setOffline(true)
    await page.getByRole('button', { name: 'Guardar registo' }).click()

    await expect(page.getByRole('heading', { name: 'Guardado neste dispositivo' })).toBeVisible()
    await expect(page.getByText('1 registo por enviar')).toBeVisible()
    await expect(page.getByText('Sem ligação', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Guardar registo' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Tarefas' })).toBeVisible()

    await settleAnimations(page)
    expect(await axeProblems(page)).toEqual([])
    expect(await overflowProblems(page)).toEqual([])

    // The preview has no session: the send is refused and the log stays queued. Back online, the
    // sync engine sends and refreshes the page, which can abort a navigation that starts at the
    // same moment: retry it until it lands.
    await context.setOffline(false)
    await expect(async () => {
      await page.goto('/dev/my-tasks')
    }).toPass({ timeout: 30_000 })
    await expect(page.getByText('1 registo por enviar')).toBeVisible()
  })
})
