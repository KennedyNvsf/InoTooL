import { expect, test } from '@playwright/test'

import {
  axeProblems,
  clippedTextProblems,
  focusProblems,
  headingProblems,
  langProblems,
  overflowProblems,
  reducedMotionProblems,
} from './harness/checks'

/**
 * Proves each harness check catches a deliberate violation and explains it. If a check
 * stops finding problems here, the screen harness would pass broken screens. Runs once, at
 * the desktop size: the checks themselves don't depend on viewport.
 */
test.describe('harness self-test', () => {
  test.beforeEach(() => {
    test.skip(
      test.info().project.name !== 'desktop-chromium',
      'Self-test runs once, on desktop Chromium.',
    )
  })

  const page = (body: string, head = '') =>
    `<!doctype html><html lang="en"><head><title>Fixture</title>${head}</head><body><main>${body}</main></body></html>`

  test('one H1: flags a second H1 and a missing one', async ({ page: browser }) => {
    await browser.setContent(page('<h1>Machines</h1><h1>Tasks</h1>'))
    expect(await headingProblems(browser)).toEqual([
      'Expected exactly one <h1>, found 2: "Machines", "Tasks".',
    ])

    await browser.setContent(page('<p>No heading</p>'))
    expect(await headingProblems(browser)).toEqual(['Expected exactly one <h1>, found none.'])
  })

  test('lang: flags a wrong language', async ({ page: browser }) => {
    await browser.setContent(page('<h1>Máquinas</h1>'))
    expect(await langProblems(browser, 'pt-PT')).toEqual([
      'Expected <html lang="pt-PT">, found "en".',
    ])
  })

  test('overflow: names the element wider than the viewport', async ({ page: browser }) => {
    await browser.setViewportSize({ width: 390, height: 844 })
    await browser.setContent(
      page('<h1>Wide</h1><div class="table" style="width: 600px">F1 · Lam1</div>'),
    )
    const problems = await overflowProblems(browser)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('scrolls sideways')
    expect(problems[0]).toContain('div.table "F1 · Lam1"')
  })

  test('cut text: flags an ellipsis that hides text', async ({ page: browser }) => {
    await browser.setContent(
      page(
        '<h1>Cut</h1><button style="width: 60px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis">Guardar registo</button>',
      ),
    )
    expect(await clippedTextProblems(browser)).toEqual([
      'Text is cut horizontally: button "Guardar registo".',
    ])

    // A visually hidden element (sr-only skip link) is clipped on purpose and not reported.
    await browser.setContent(
      page(
        '<h1>Hidden</h1><a href="#main" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap">Saltar para o conteúdo</a>',
      ),
    )
    expect(await clippedTextProblems(browser)).toEqual([])
  })

  test('axe: reports the rule, the element and the help link', async ({ page: browser }) => {
    await browser.setContent(page('<h1>Form</h1><input type="text" id="work-id">'))
    const problems = await axeProblems(browser)
    expect(problems.some((problem) => problem.startsWith('axe label (critical)'))).toBe(true)
    expect(problems.join('\n')).toContain('#work-id')
  })

  test('reduced motion: flags a moving animation and a transform transition', async ({
    page: browser,
  }) => {
    await browser.emulateMedia({ reducedMotion: 'reduce' })
    await browser.setContent(
      page(
        '<h1>Motion</h1><div class="slide">Panel</div><button class="press">Abrir</button>',
        `<style>
          @keyframes slide { from { transform: translateX(-20px) } to { transform: none } }
          .slide { animation: slide 10s infinite }
          .press { transition: transform 120ms }
        </style>`,
      ),
    )
    const problems = await reducedMotionProblems(browser)
    expect(problems).toContain('Reduced motion: an animation moves transform on div.slide "Panel".')
    expect(problems).toContain(
      'Reduced motion: transition on transform for button.press "Abrir". Use opacity only.',
    )
  })

  test('focus: flags a missing ring and an element hidden under a fixed bar', async ({
    page: browser,
  }) => {
    await browser.setViewportSize({ width: 390, height: 400 })
    await browser.setContent(
      page(
        `<h1>Focus</h1>
         <button class="bare" style="outline: none">Sem anel</button>
         <div style="height: 1000px"></div>
         <a href="#end" class="last">Fim</a>
         <nav style="position: fixed; bottom: 0; left: 0; right: 0; height: 120px; background: white">Tab bar</nav>`,
        '<style>:focus-visible { outline: 2px solid blue; outline-offset: 2px }</style>',
      ),
    )
    const problems = await focusProblems(browser, 'Tab')
    expect(problems).toContain(
      'Focus is not visible on button.bare "Sem anel": no 2 px outline or ring.',
    )
    expect(
      problems.some((problem) => problem.startsWith('Focused element is hidden under nav')),
    ).toBe(true)
  })
})
