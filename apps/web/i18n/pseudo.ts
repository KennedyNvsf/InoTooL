/**
 * Pseudo-localisation: accented letters and text about 30 % longer (Figma Accessibility
 * `15:187`), so a label that would be cut in a longer translation is cut here first.
 *
 * ICU syntax survives: arguments (`{name}`), plural and select keywords, `#` and rich-text
 * tags (`<b>…</b>`) are copied unchanged; only the message text is transformed.
 */

const ACCENTED: Record<string, string> = {
  a: 'á',
  c: 'ç',
  e: 'é',
  i: 'í',
  n: 'ñ',
  o: 'ó',
  u: 'ú',
  y: 'ý',
  A: 'Á',
  C: 'Ç',
  E: 'É',
  I: 'Í',
  N: 'Ñ',
  O: 'Ó',
  U: 'Ú',
  Y: 'Ý',
}

/** Extra length added to every message, as a share of its visible text. */
export const PSEUDO_EXPANSION = 0.3

/** Padding comes in short words so it wraps like real text instead of one unbreakable run. */
const PADDING_WORD = '~~~~'

function padding(visibleLength: number): string {
  const extra = Math.ceil(visibleLength * PSEUDO_EXPANSION)
  if (extra === 0) return ''
  const words: string[] = []
  let remaining = extra - 1 // the leading space counts
  while (remaining > 0) {
    const word = PADDING_WORD.slice(0, Math.min(PADDING_WORD.length, remaining))
    words.push(word)
    remaining -= word.length + 1
  }
  return words.length > 0 ? ` ${words.join(' ')}` : ''
}

export function pseudoLocalise(message: string): string {
  let result = ''
  let depth = 0
  let inTag = false
  let visibleLength = 0

  for (const char of message) {
    if (inTag) {
      result += char
      if (char === '>') inTag = false
      continue
    }
    if (char === '{') depth += 1
    else if (char === '}') depth -= 1
    else if (char === '<' && depth % 2 === 0) inTag = true

    // Even depth is message text (0 = top level, 2 = inside a plural/select branch);
    // odd depth is argument syntax such as `count, plural, one`.
    const isText = depth % 2 === 0 && char !== '{' && char !== '}' && char !== '#' && !inTag
    if (isText) {
      result += ACCENTED[char] ?? char
      visibleLength += 1
    } else {
      result += char
    }
  }

  return `${result}${padding(visibleLength)}`
}

type MessageTree = { [key: string]: string | MessageTree }

/** Applies `pseudoLocalise` to every string in a message tree, keeping its shape and keys. */
export function pseudoLocaliseMessages<T extends MessageTree>(messages: T): T {
  const entries = Object.entries(messages).map(([key, value]) => [
    key,
    typeof value === 'string' ? pseudoLocalise(value) : pseudoLocaliseMessages(value),
  ])
  return Object.fromEntries(entries) as T
}
