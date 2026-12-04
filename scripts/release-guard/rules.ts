/**
 * Release guard rules (ticket #8, CLAUDE.md "Content, translation and assets"). Each rule is a
 * pure function over file contents and returns findings; `check-release.ts` feeds it the repo.
 * Fixture tests for every rule: `rules.test.ts`. Guide: docs/guides/ci.md.
 */

export type Finding = {
  rule: RuleId
  file: string
  /** 1-based line, when the finding points at one. */
  line?: number
  message: string
}

export type RuleId =
  | 'messages-parity'
  | 'messages-empty'
  | 'messages-pseudo'
  | 'placeholder-text'
  | 'code-markers'
  | 'spacing-scale'
  | 'removed-utility'

export type SourceFile = { path: string; content: string }

type MessageTree = Record<string, unknown>

function flatten(tree: MessageTree, prefix = ''): Map<string, unknown> {
  const entries = new Map<string, unknown>()
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      for (const [inner, innerValue] of flatten(value as MessageTree, path)) {
        entries.set(inner, innerValue)
      }
    } else {
      entries.set(path, value)
    }
  }
  return entries
}

/** Every key exists in every language, and no message is empty. */
export function checkMessages(files: readonly SourceFile[]): Finding[] {
  const findings: Finding[] = []
  const flat = files.map((file) => ({
    file: file.path,
    keys: flatten(JSON.parse(file.content) as MessageTree),
  }))
  const allKeys = new Set(flat.flatMap(({ keys }) => [...keys.keys()]))

  for (const { file, keys } of flat) {
    for (const key of allKeys) {
      if (!keys.has(key)) {
        findings.push({ rule: 'messages-parity', file, message: `Missing key "${key}".` })
        continue
      }
      const value = keys.get(key)
      if (typeof value !== 'string' || value.trim() === '') {
        findings.push({ rule: 'messages-empty', file, message: `Empty message "${key}".` })
      }
    }
  }
  return findings
}

/**
 * The e2e pseudo-locale pads text with "~~~~" (apps/web/i18n/pseudo.ts). A message containing
 * it was copied from a pseudo-localised screen and would ship as gibberish.
 */
const PSEUDO_MARKER = /~{2,}/

export function checkPseudoMessages(files: readonly SourceFile[]): Finding[] {
  return files.flatMap((file) =>
    [...flatten(JSON.parse(file.content) as MessageTree)]
      .filter(([, value]) => typeof value === 'string' && PSEUDO_MARKER.test(value))
      .map(([key]) => ({
        rule: 'messages-pseudo' as const,
        file: file.path,
        message: `Pseudo-localised text in "${key}".`,
      })),
  )
}

function lineFindings(
  file: SourceFile,
  rule: RuleId,
  pattern: RegExp,
  describe: (match: string) => string,
): Finding[] {
  const findings: Finding[] = []
  file.content.split('\n').forEach((text, index) => {
    for (const match of text.matchAll(pattern)) {
      findings.push({ rule, file: file.path, line: index + 1, message: describe(match[0]) })
    }
  })
  return findings
}

/** Placeholder copy that must never reach people: lorem ipsum, TBD, xxx. */
const PLACEHOLDER = /lorem ipsum|\bTBD\b|\bx{3,}\b/gi

export function checkPlaceholders(file: SourceFile): Finding[] {
  return lineFindings(
    file,
    'placeholder-text',
    PLACEHOLDER,
    (match) => `Placeholder text "${match}".`,
  )
}

/** Unfinished-work markers in source. Case-sensitive: "todo" in copy is fine. */
const MARKERS = /\b(?:TODO|FIXME|XXX)\b/g

export function checkMarkers(file: SourceFile): Finding[] {
  return lineFindings(
    file,
    'code-markers',
    MARKERS,
    (match) => `"${match}" left in the code: finish it, or log it in docs/tech-debt.md.`,
  )
}

/**
 * Figma Foundations › Spacing (15:2): 2/4/6/8/12/16/20/24/32/40/48/64 px, Tailwind steps of
 * 4 px. See docs/guides/design-tokens.md.
 */
export const SPACING_SCALE = new Set([0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16])

/**
 * Values drawn in Figma off the scale (TD-009), each with where it comes from. A new
 * off-scale value fails until it is confirmed in Figma and added here and to the tokens guide.
 */
export const DRAWN_SPACING: ReadonlyMap<number, string> = new Map([
  [2.5, '10 px: checkbox gap 18:151, badge and menu padding 18:172, 69:1035'],
  [3.5, '14 px: phone checklist row gap 60:1045'],
  [7, '28 px: TC-13 content gap 176:1415'],
  [9, '36 px: input text after a 16 px icon, 12 + 16 + 8 (Input 18:150)'],
  [11, '44 px: machine indent in the sidebar tree 19:85'],
])

const SPACING_UTILITY =
  /(?<![\w-])-?(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|scroll-[pm][xytrblse]?)-(\d+(?:\.\d+)?)(?![\w.[-])/g

export function checkSpacing(file: SourceFile): Finding[] {
  const findings: Finding[] = []
  file.content.split('\n').forEach((text, index) => {
    for (const match of text.matchAll(SPACING_UTILITY)) {
      const step = Number(match[1])
      if (SPACING_SCALE.has(step) || DRAWN_SPACING.has(step)) continue
      findings.push({
        rule: 'spacing-scale',
        file: file.path,
        line: index + 1,
        message: `"${match[0]}" (${step * 4} px) is not on the Figma spacing scale.`,
      })
    }
  })
  return findings
}

const TAILWIND_PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'

/**
 * Tailwind defaults that `globals.css` clears (`--text-*`, `--radius-*`, `--shadow-*`,
 * `--color-*`, `--ease-*: initial`): they produce no CSS, so a class using them silently does
 * nothing. Use the Figma names instead (type-*, rounded-xs…lg, shadow-menu…, bg-bg-*).
 */
const REMOVED_UTILITY = new RegExp(
  [
    String.raw`(?<![\w-])text-(?:xs|sm|base|lg|[2-9]?xl)(?![\w-])`,
    String.raw`(?<![\w-])rounded(?:-[trblse]{1,2})?-(?:xl|2xl|3xl|4xl)(?![\w-])`,
    String.raw`(?<![\w-])shadow-(?:2xs|xs|sm|md|lg|xl|2xl|inner)(?![\w-])`,
    String.raw`(?<![\w-])(?:bg|text|border|ring|fill|stroke|outline|divide|placeholder|accent|caret|decoration|from|via|to)-(?:${TAILWIND_PALETTE})-(?:50|[1-9]00|950)(?![\w-])`,
    String.raw`(?<![\w-])ease-(?:in|linear)(?![\w-])`,
  ].join('|'),
  'g',
)

export function checkRemovedUtilities(file: SourceFile): Finding[] {
  return lineFindings(
    file,
    'removed-utility',
    REMOVED_UTILITY,
    (match) => `"${match}" is a removed Tailwind default and does nothing; use the Figma token.`,
  )
}
