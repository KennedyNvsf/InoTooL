import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// Smoke test for the bootstrap. The shared harness ticket (M1) generalises these checks
// to every screen: axe, one H1, no overflow at 390 in PT and EN, reduced motion.
for (const locale of ['pt', 'en'] as const) {
  test.describe(`home (${locale})`, () => {
    test.beforeEach(async ({ context, baseURL }) => {
      await context.addCookies([{ name: 'inotool-locale', value: locale, url: baseURL ?? '' }])
    })

    test('renders one H1 in the chosen language with no axe violations', async ({ page }) => {
      await page.goto('/')
      await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt' ? 'pt-PT' : 'en')
      await expect(page.locator('h1')).toHaveCount(1)

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(results.violations).toEqual([])
    })

    test('has no horizontal overflow', async ({ page }) => {
      await page.goto('/')
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBe(0)
    })
  })
}
