import { expect, test } from '@playwright/test'

import {
  axeProblems,
  clippedTextProblems,
  focusProblems,
  headingProblems,
  langProblems,
  overflowProblems,
  pseudoActiveProblems,
  reducedMotionProblems,
  settleAnimations,
  report,
  watchCspViolations,
} from './harness/checks'
import { harnessLocales, useLocale } from './harness/locales'
import { hasLocalSupabase, NO_SUPABASE_REASON, storageStateFor } from './harness/people'
import { screens } from './screens'

/**
 * The shared screen harness: every screen in `screens.ts`, in every harness locale, at every
 * viewport (one Playwright project per viewport). Guide: docs/guides/testing.md.
 */
for (const screen of screens) {
  for (const locale of harnessLocales) {
    test.describe(`${screen.name} · ${locale.name}`, () => {
      const role = screen.role
      if (role) {
        // Signed-in screens reuse the session saved by the setup project (auth.setup.ts).
        test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
        test.use({ storageState: storageStateFor(role) })
      }

      test.beforeEach(async ({ context, baseURL }) => {
        await useLocale(context, baseURL ?? '', locale)
      })

      test('accessibility and layout', async ({ page }) => {
        const cspViolations = await watchCspViolations(page)
        const response = await page.goto(screen.path)
        expect(response?.status(), `HTTP status of ${screen.path}`).toBe(screen.status ?? 200)
        await settleAnimations(page)

        // Soft assertions: one run reports every failing check, not just the first.
        const checks = {
          'lang attribute': await langProblems(page, locale.lang),
          'one H1': await headingProblems(page),
          'horizontal overflow': await overflowProblems(page),
          'cut text': await clippedTextProblems(page),
          'CSP violations': await cspViolations(),
          ...(locale.name === 'pseudo'
            ? { 'pseudo-locale active': await pseudoActiveProblems(page) }
            : { 'axe WCAG 2.2 AA': await axeProblems(page) }),
        }
        for (const [check, problems] of Object.entries(checks)) {
          expect.soft(problems, report(check, problems)).toEqual([])
        }
      })

      test('keyboard focus', async ({ page, browserName }) => {
        // One round trip per Tab stop: pages with many controls need more than the default time.
        test.slow()
        test.skip(locale.name !== 'en', 'Focus does not depend on language: checked once, in EN.')
        await page.goto(screen.path)
        // WebKit moves to links only with Option/Alt+Tab, like Safari's default setting.
        const problems = await focusProblems(page, browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
        expect(problems, report('keyboard focus', problems)).toEqual([])
      })

      test('reduced motion', async ({ page }) => {
        test.skip(locale.name !== 'en', 'Motion does not depend on language: checked once, in EN.')
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto(screen.path)
        const problems = await reducedMotionProblems(page)
        expect(problems, report('reduced motion', problems)).toEqual([])
      })
    })
  }
}
