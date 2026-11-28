import { describe, expect, it } from 'vitest'

import en from './en.json'
import pt from './pt.json'

function keys(messages: object, prefix = ''): string[] {
  return Object.entries(messages).flatMap(([key, value]: [string, unknown]) =>
    typeof value === 'object' && value !== null
      ? keys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )
}

describe('message files', () => {
  it('PT and EN have exactly the same keys', () => {
    expect(keys(en).sort()).toEqual(keys(pt).sort())
  })

  it('no message is empty', () => {
    for (const messages of [pt, en]) {
      for (const key of keys(messages)) {
        const value = key
          .split('.')
          .reduce<unknown>(
            (node, part) => (node as Record<string, unknown> | undefined)?.[part],
            messages,
          )
        expect(typeof value === 'string' && value.trim().length > 0, key).toBe(true)
      }
    }
  })
})
