import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { duration, ease } from './motion'

const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8')

function cssVariable(name: string): string {
  const match = new RegExp(`--${name}:\\s*([^;]+);`).exec(css)
  if (!match?.[1]) throw new Error(`--${name} not found in globals.css`)
  return match[1].trim()
}

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
}

describe('motion tokens', () => {
  it.each(Object.entries(duration))('duration %s matches globals.css', (name, value) => {
    expect(cssVariable(`duration-${kebab(name)}`)).toBe(`${value}ms`)
  })

  it.each(Object.entries(ease).filter(([name]) => name !== 'standard'))(
    'ease %s matches globals.css',
    (name, curve) => {
      expect(cssVariable(`ease-${kebab(name)}`)).toBe(`cubic-bezier(${curve.join(', ')})`)
    },
  )

  it('ease standard is the CSS `ease` curve', () => {
    expect(cssVariable('ease-standard')).toBe('ease')
    expect(ease.standard).toEqual([0.25, 0.1, 0.25, 1])
  })
})
