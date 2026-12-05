import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

import { expect, test as setup } from '@playwright/test'

import {
  hasLocalSupabase,
  NO_SUPABASE_REASON,
  ROLES,
  SEED_PEOPLE,
  signInThroughForm,
  storageStateFor,
  uniqueClientIp,
} from './harness/people'

/**
 * Signs in once per role through the real sign-in form and saves the session, so signed-in
 * screens in the harness and specs don't each repeat it (Playwright "setup" project).
 */
for (const role of ROLES) {
  setup(`sign in as ${role}`, async ({ browser, baseURL }) => {
    setup.skip(!hasLocalSupabase, NO_SUPABASE_REASON)

    const context = await browser.newContext({
      baseURL,
      extraHTTPHeaders: { 'x-forwarded-for': uniqueClientIp(`setup-${role}`) },
    })
    const page = await context.newPage()
    await page.goto('/sign-in')
    await signInThroughForm(page, SEED_PEOPLE[role], { keepSignedIn: true })
    await expect(page).toHaveURL(/\/my-tasks$/)

    const path = storageStateFor(role)
    mkdirSync(dirname(path), { recursive: true })
    await context.storageState({ path })
    await context.close()
  })
}
