import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

/**
 * The shared screen checks (definition of done, CLAUDE.md "Accessibility"). Each one returns
 * a list of problems in plain words, empty when the page passes, so a failure says what is
 * wrong and where without opening the trace. `harness.spec.ts` runs them on every screen;
 * `harness-self-test.spec.ts` proves each one catches a deliberate violation.
 */

/** axe rule tags for WCAG 2.2 AA (2.0, 2.1 and 2.2, levels A and AA). */
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] as const

/** How many elements a message lists before summarising the rest. */
const MAX_LISTED = 3

function listed(items: readonly string[]): string {
  const shown = items.slice(0, MAX_LISTED).join(', ')
  const rest = items.length - MAX_LISTED
  return rest > 0 ? `${shown} and ${rest} more` : shown
}

export async function axeProblems(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags([...WCAG_TAGS]).analyze()
  return results.violations.map((violation) => {
    const targets = violation.nodes.map((node) => node.target.join(' '))
    return `axe ${violation.id} (${violation.impact ?? 'unknown'}): ${violation.help} — ${listed(targets)}. ${violation.helpUrl}`
  })
}

export async function headingProblems(page: Page): Promise<string[]> {
  const headings = await page.locator('h1').allInnerTexts()
  if (headings.length === 1) return []
  if (headings.length === 0) return ['Expected exactly one <h1>, found none.']
  return [
    `Expected exactly one <h1>, found ${headings.length}: ${listed(headings.map((text) => `"${text.trim()}"`))}.`,
  ]
}

export async function langProblems(page: Page, expected: string): Promise<string[]> {
  const lang = await page.locator('html').getAttribute('lang')
  return lang === expected
    ? []
    : [
        `Expected <html lang="${expected}">, found ${lang === null ? 'no lang attribute' : `"${lang}"`}.`,
      ]
}

/** Short CSS-like description of an element for messages, e.g. `button.primary "Guardar"`. */
const describeElementSource = `
  function describeElement(element) {
    const tag = element.tagName.toLowerCase()
    const id = element.id ? '#' + element.id : ''
    const className = typeof element.className === 'string' && element.className.trim()
      ? '.' + element.className.trim().split(/\\s+/).slice(0, 2).join('.')
      : ''
    const text = (element.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40)
    return tag + id + className + (text ? ' "' + text + '"' : '')
  }
`

export async function overflowProblems(page: Page): Promise<string[]> {
  return page.evaluate(`(() => {
    ${describeElementSource}
    const root = document.documentElement
    const overflow = root.scrollWidth - root.clientWidth
    if (overflow <= 0) return []
    const viewport = root.clientWidth
    const wide = [...document.body.querySelectorAll('*')]
      .filter((element) => element.getBoundingClientRect().right > viewport + 1)
      // Keep the innermost offenders: they are the ones to fix.
      .filter((element, _, all) => !all.some((other) => other !== element && element.contains(other)))
      .map(describeElement)
    return ['The page scrolls sideways by ' + overflow + ' px at ' + viewport + ' px wide. Wider than the viewport: ' + wide.slice(0, 3).join(', ') + (wide.length > 3 ? ' and ' + (wide.length - 3) + ' more' : '') + '.']
  })()`)
}

/** Text cut by `overflow: hidden`, `text-overflow: ellipsis` or a line clamp. */
export async function clippedTextProblems(page: Page): Promise<string[]> {
  return page.evaluate(`(() => {
    ${describeElementSource}
    const problems = []
    for (const element of document.body.querySelectorAll('*')) {
      const hasText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
      if (!hasText) continue
      const style = getComputedStyle(element)
      // Visually hidden on purpose (sr-only: a 1 px clipped box), e.g. a skip link until focused.
      const box = element.getBoundingClientRect()
      if (box.width <= 1 && box.height <= 1) continue
      const clipsX = ['hidden', 'clip'].includes(style.overflowX) || style.textOverflow === 'ellipsis'
      const clipsY = ['hidden', 'clip'].includes(style.overflowY) || style.webkitLineClamp !== 'none'
      const cutX = clipsX && element.scrollWidth > element.clientWidth + 1
      const cutY = clipsY && element.scrollHeight > element.clientHeight + 1
      if (cutX || cutY) problems.push('Text is cut ' + (cutX ? 'horizontally' : 'vertically') + ': ' + describeElement(element) + '.')
    }
    return problems
  })()`)
}

/**
 * Waits for entrance animations (list stagger, panel slide, fades) to finish, so the checks see
 * the settled page: contrast and clipping are measured at full opacity. Endless animations
 * (loaders, skeletons) are skipped (#81).
 */
export async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(`Promise.all(
    document.getAnimations()
      .filter((animation) => animation.effect && animation.effect.getTiming().iterations !== Infinity)
      .map((animation) => animation.finished.catch(() => undefined)),
  )`)
}

const TRANSFORM_PROPERTIES = ['transform', 'translate', 'scale', 'rotate']

/**
 * With `prefers-reduced-motion: reduce`, nothing may move: only opacity changes (150 ms).
 * Checks running animations (CSS and Web Animations, which Motion uses) and declared
 * transitions on every element.
 */
export async function reducedMotionProblems(page: Page): Promise<string[]> {
  return page.evaluate(
    `((transformProperties) => {
      ${describeElementSource}
      const problems = []
      for (const animation of document.getAnimations()) {
        const effect = animation.effect
        if (!effect || typeof effect.getKeyframes !== 'function') continue
        const moved = effect.getKeyframes().flatMap((frame) => Object.keys(frame)).filter((key) => transformProperties.includes(key))
        if (moved.length === 0) continue
        const target = effect.target ? describeElement(effect.target) : 'an element'
        problems.push('Reduced motion: an animation moves ' + [...new Set(moved)].join(', ') + ' on ' + target + '.')
      }
      for (const element of document.querySelectorAll('*')) {
        const style = getComputedStyle(element)
        const properties = style.transitionProperty.split(',').map((value) => value.trim())
        const durations = style.transitionDuration.split(',').map((value) => parseFloat(value))
        const moving = properties.filter((property, index) => {
          const duration = durations[index % durations.length] ?? 0
          return duration > 0 && (property === 'all' || transformProperties.includes(property))
        })
        if (moving.length > 0) problems.push('Reduced motion: transition on ' + moving.join(', ') + ' for ' + describeElement(element) + '. Use opacity only.')
      }
      return problems
    })(${JSON.stringify(TRANSFORM_PROPERTIES)})`,
  )
}

/** Upper bound on Tab presses, so a page with a focus trap still finishes. */
const MAX_TAB_STOPS = 60

/**
 * Tabs through the page. Every element that receives focus must show the focus ring (2 px
 * outline or a ring shadow) and be visible, not hidden under a fixed layer (WCAG 2.4.11).
 */
export async function focusProblems(page: Page, tabKey: string): Promise<string[]> {
  const problems: string[] = []
  const seen = new Set<string>()
  let emptyStops = 0

  for (let stop = 0; stop < MAX_TAB_STOPS; stop += 1) {
    await page.keyboard.press(tabKey)
    const result = await page.evaluate<{
      key: string
      problem: string | null
    } | null>(`(async () => {
      ${describeElementSource}
      // Let the browser finish scrolling the focused element into view (WebKit does it a frame later).
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const element = document.activeElement
      if (!element || element === document.body) return null
      const description = describeElement(element)
      // Tag each element once so a revisit is recognised without scanning the DOM.
      if (!element.dataset.harnessFocus) element.dataset.harnessFocus = String(document.querySelectorAll('[data-harness-focus]').length + 1)
      const key = element.dataset.harnessFocus
      const style = getComputedStyle(element)
      const ring = (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2) || style.boxShadow !== 'none'
      if (!ring) return { key, problem: 'Focus is not visible on ' + description + ': no 2 px outline or ring.' }
      const rect = element.getBoundingClientRect()
      const x = rect.left + rect.width / 2
      const y = rect.top + rect.height / 2
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { key, problem: 'Focused element is off screen: ' + description + '.' }
      const top = document.elementFromPoint(x, y)
      if (top && top !== element && !element.contains(top) && !top.contains(element)) {
        return { key, problem: 'Focused element is hidden under ' + describeElement(top) + ': ' + description + '.' }
      }
      return { key, problem: null }
    })()`)
    // Focus on the document again: wrapped round, or the page has nothing focusable.
    if (result === null) {
      emptyStops += 1
      if (seen.size > 0 || emptyStops > 1) break
      continue
    }
    if (seen.has(result.key)) break // came round again
    seen.add(result.key)
    if (result.problem) problems.push(result.problem)
  }

  return problems
}

/**
 * Guards the pseudo-locale run itself: without `E2E_MODE=1` on the server the page
 * falls back to a normal language and the run would pass without testing longer text.
 */
export async function pseudoActiveProblems(page: Page): Promise<string[]> {
  const text = await page.locator('body').innerText()
  return text.includes('~~')
    ? []
    : ['The pseudo-locale is not active: is E2E_MODE=1 set for the server?']
}

/** Formats problems for an assertion message. */
export function report(check: string, problems: readonly string[]): string {
  return `${check}: ${problems.length} problem(s)\n${problems.map((problem) => `  - ${problem}`).join('\n')}`
}

/**
 * Content-Security-Policy violations (#30). Start watching before the page loads; the returned
 * function lists every violation the browser reported, from the console and the
 * `securitypolicyviolation` event.
 */
export async function watchCspViolations(page: Page): Promise<() => Promise<string[]>> {
  const fromConsole: string[] = []
  page.on('console', (message) => {
    const text = message.text()
    if (text.includes('Content Security Policy')) fromConsole.push(text.slice(0, 300))
  })
  await page.addInitScript(() => {
    const seen: string[] = []
    ;(window as unknown as { __cspViolations: string[] }).__cspViolations = seen
    document.addEventListener('securitypolicyviolation', (event) => {
      seen.push(`${event.violatedDirective} blocked ${event.blockedURI || 'inline'}`)
    })
  })
  return async () => {
    const fromEvents = await page.evaluate(
      () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? [],
    )
    return [...new Set([...fromEvents, ...fromConsole])]
  }
}
