import { expect, test, type Page } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

/**
 * Overlay behaviour on the dev gallery (ticket #6): focus starts in the right place, stays
 * inside while open, Esc closes, and focus returns to the trigger. Runs on desktop and phone
 * Chromium; the screen harness covers axe, layout and motion.
 */
test.describe('overlays', () => {
  test.beforeEach(async ({ context, baseURL, page }, testInfo) => {
    test.skip(
      !['desktop-chromium', 'phone-chromium'].includes(testInfo.project.name),
      'Behaviour, not layout: desktop and phone Chromium are enough.',
    )
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'en', url: baseURL ?? '' }])
    await page.goto('/dev/components')
  })

  /** Tab repeatedly; focus must never leave the open dialog. */
  async function expectFocusTrapped(page: Page) {
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press('Tab')
      const inside = await page.evaluate(
        () => document.activeElement?.closest('[role="dialog"]') !== null,
      )
      expect(inside, `focus left the dialog after ${step + 1} Tab presses`).toBe(true)
    }
  }

  test('confirmation dialog: focus on Cancel, trapped, Esc closes, focus returns', async ({
    page,
  }) => {
    const trigger = page.getByRole('button', { name: 'Remove field' })
    await trigger.click()

    const dialog = page.getByRole('dialog', { name: 'Remove the «Lubricant» field?' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await expectFocusTrapped(page)

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test('sheet: focus moves in, trapped, Esc closes, focus returns', async ({ page }) => {
    const trigger = page.getByRole('button', { name: 'Open task' })
    await trigger.click()

    const sheet = page.getByRole('dialog', { name: 'Spindle lubrication' })
    await expect(sheet).toBeVisible()
    await expectFocusTrapped(page)

    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test('sheet: the close button closes it', async ({ page }) => {
    await page.getByRole('button', { name: 'Open task' }).click()
    const sheet = page.getByRole('dialog', { name: 'Spindle lubrication' })
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(sheet).toBeHidden()
  })

  test('menu: opens from its trigger, Esc closes, focus returns', async ({ page }) => {
    const trigger = page.getByRole('button', { name: 'More actions' })
    await trigger.click()
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test('toast: announced in a live region', async ({ page }) => {
    await page.getByRole('button', { name: 'Show error' }).click()
    const toast = page.getByText("Couldn't save. Check the connection.")
    await expect(toast).toBeVisible()
    // Sonner renders toasts inside a polite live region.
    await expect(page.locator('section[aria-live="polite"]')).toContainText("Couldn't save")
  })

  test('errors are announced: field error and error banner use role="alert"', async ({ page }) => {
    await expect(
      page.getByRole('alert').filter({ hasText: 'This email is not registered.' }),
    ).toBeVisible()
    await expect(
      page.getByRole('alert').filter({ hasText: "Couldn't load the tasks" }),
    ).toBeVisible()
  })
})
