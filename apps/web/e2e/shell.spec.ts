import { expect, test } from '@playwright/test'

import { LOCALE_COOKIE } from '@/i18n/locale'

import { hasLocalSupabase, NO_SUPABASE_REASON, storageStateFor } from './harness/people'

/**
 * App shell behaviour (ticket #7, on real data since #64): the panel lives in the URL, Esc
 * closes it and returns focus, the skip link and landmarks are there. Runs on desktop (docked
 * panel), tablet (sheet) and phone (full-screen detail). The screen harness covers axe, layout
 * and motion. Ids are the development seed's (supabase/seed.sql).
 */
const LAMINADORES = '00000000-0000-4000-8000-000000001001'
const CONTINUOS = '00000000-0000-4000-8000-000000001002'
const F1 = '00000000-0000-4000-8000-000000002001'
const F2 = '00000000-0000-4000-8000-000000002002'
const LAM3 = '00000000-0000-4000-8000-000000004003'
const CONT4 = '00000000-0000-4000-8000-000000004006'
const AREA_URL = `/sectors?sector=${LAMINADORES}&area=${F1}`
const PANEL_URL = `${AREA_URL}&panel=machine&machine=${LAM3}`

test.describe('app shell', () => {
  // The shell is behind sign-in (#23): run as the Team Lead from the setup project.
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.use({ storageState: storageStateFor('team_lead') })

  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name === 'phone-webkit', 'Behaviour is covered by Chromium.')
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'en', url: baseURL ?? '' }])
  })

  test('opening a machine puts the panel in the URL, and it survives a reload', async ({
    page,
  }) => {
    await page.goto(AREA_URL)
    await page
      .getByRole('main')
      .getByRole('link', { name: /F1 · Lam3(?!\d)/ })
      .click()

    await expect(page).toHaveURL(new RegExp(`panel=machine&machine=${LAM3}`))
    const panelTitle = page.getByRole('heading', { name: 'F1 · Lam3', level: 2 })
    await expect(panelTitle).toBeVisible()

    await page.reload()
    await expect(page.getByRole('heading', { name: 'F1 · Lam3', level: 2 })).toBeVisible()
  })

  test('Esc closes the panel, clears the URL and returns focus to the row', async ({ page }) => {
    await page.goto(AREA_URL)
    const row = page.getByRole('main').getByRole('link', { name: /F1 · Lam3(?!\d)/ })
    await row.click()
    await expect(page.getByRole('heading', { name: 'F1 · Lam3', level: 2 })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'F1 · Lam3', level: 2 })).toBeHidden()
    await expect(page).not.toHaveURL(/panel=/)
    await expect(row).toBeFocused()
  })

  test('the close button closes the panel', async ({ page }) => {
    await page.goto(PANEL_URL)
    await page.getByRole('button', { name: 'Close' }).filter({ visible: true }).click()
    await expect(page).not.toHaveURL(/panel=/)
  })

  test('the sectors tree starts closed and the chevron folds without navigating (#50, #77)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'The tree shows from 1280 px.')
    await page.goto('/sectors')
    const tree = page.getByRole('navigation', { name: 'Machines' })
    await expect(tree.getByRole('link', { name: 'All sectors' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const chevron = tree.getByRole('button', { name: 'Show or hide the areas of Laminadores' })
    await expect(chevron).toHaveAttribute('aria-expanded', 'false')
    await expect(tree.getByRole('link', { name: /Fiação 1/ })).toHaveCount(0)
    await chevron.click()
    await expect(chevron).toHaveAttribute('aria-expanded', 'true')
    await expect(tree.getByRole('link', { name: /Fiação 1/ }).first()).toBeVisible()
    await expect(page).toHaveURL(/\/sectors$/)
  })

  test('a sector name in the tree opens that sector (#77)', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'The tree shows from 1280 px.')
    await page.goto('/sectors')
    const tree = page.getByRole('navigation', { name: 'Machines' })
    const sector = tree.getByRole('link', { name: /Contínuos/ })
    await sector.click()
    await expect(page).toHaveURL(new RegExp(`sector=${CONTINUOS}$`))
    await expect(page.getByRole('heading', { level: 1, name: 'Contínuos' })).toBeVisible()
    await expect(sector).toHaveAttribute('aria-current', 'page')
    await expect(tree.getByRole('link', { name: /Fiação 2/ })).toBeVisible()
  })

  test('a machine opened from the list opens and marks its path in the tree (#77)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'The tree shows from 1280 px.')
    await page.goto(`/sectors?sector=${CONTINUOS}&area=${F2}`)
    const tree = page.getByRole('navigation', { name: 'Machines' })
    await page
      .getByRole('main')
      .getByRole('link', { name: /F2 · Cont4/ })
      .click()
    await expect(page).toHaveURL(new RegExp(`machine=${CONT4}`))
    await expect(tree.getByRole('link', { name: /Cont4/ })).toHaveAttribute('aria-current', 'true')
  })

  test('a link to a machine opens its path in the tree (#50)', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'The tree shows from 1280 px.')
    await page.goto(PANEL_URL)
    const tree = page.getByRole('navigation', { name: 'Machines' })
    await expect(tree.getByRole('button', { name: /Laminadores/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    await expect(tree.getByRole('link', { name: /^Lam3(?!\d)/ })).toBeVisible()
  })

  test('a machine from another area moves the middle view to its area (#53)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'The tree shows from 1280 px.')
    await page.goto(AREA_URL)
    await expect(page.getByRole('heading', { level: 1, name: 'Fiação 1' })).toBeVisible()
    const tree = page.getByRole('navigation', { name: 'Machines' })
    await tree.getByRole('button', { name: /Contínuos/ }).click()
    // Fiação 2 is in both sectors, and Laminadores is open (the URL shows its F1, #77):
    // take the one under Contínuos.
    const continuos = tree.getByRole('listitem').filter({
      has: page.getByRole('link', { name: /^Contínuos/ }),
    })
    await continuos.getByRole('button', { name: 'Show or hide the machines in Fiação 2' }).click()
    await tree.getByRole('link', { name: /Cont4/ }).click()

    await expect(page).toHaveURL(new RegExp(`sector=${CONTINUOS}&area=${F2}`))
    await expect(page).toHaveURL(new RegExp(`machine=${CONT4}`))
    await expect(page.getByRole('heading', { level: 1, name: 'Fiação 2' })).toBeVisible()
    await expect(page.getByRole('main').getByText('Contínuos', { exact: true })).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: /F2 · Cont4/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  test('clicking an area in the tree shows it and marks it current (#53)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'The tree shows from 1280 px.')
    await page.goto(AREA_URL)
    const tree = page.getByRole('navigation', { name: 'Machines' })
    // Laminadores is open: the URL shows one of its areas (#77).
    const area = tree.getByRole('link', { name: /Fiação 2/ })
    await area.click()

    await expect(page).toHaveURL(new RegExp(`area=${F2}`))
    await expect(page.getByRole('heading', { level: 1, name: 'Fiação 2' })).toBeVisible()
    await expect(area).toHaveAttribute('aria-current', 'page')
    // Lam1 is also in Fiação 1, which stays open from the previous URL: check under Fiação 2.
    // The sector's item contains Fiação 2 too; the area's own item is the last match.
    const f2 = tree
      .getByRole('listitem')
      .filter({ has: page.getByRole('link', { name: /^Fiação 2/ }) })
      .last()
    await expect(f2.getByRole('link', { name: /Lam1/ })).toBeVisible()
  })

  test('the skip link is the first stop and moves focus to the main content', async ({ page }) => {
    await page.goto(AREA_URL)
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Skip to content' })
    await expect(skip).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
  })

  test('landmarks: one main, a navigation, and the current section marked', async ({ page }) => {
    await page.goto(AREA_URL)
    await expect(page.getByRole('main')).toHaveCount(1)
    const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true })
    await expect(nav).toHaveCount(1)
    await expect(nav.getByRole('link', { name: 'Sectors' })).toHaveAttribute('aria-current', 'page')
  })
})
