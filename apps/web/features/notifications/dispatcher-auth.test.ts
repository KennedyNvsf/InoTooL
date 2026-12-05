import { describe, expect, it } from 'vitest'

import { isDispatcherAuthorised } from './dispatcher-auth'

const secret = 'x'.repeat(40)

describe('isDispatcherAuthorised', () => {
  it('accepts the right bearer secret', () => {
    expect(isDispatcherAuthorised(`Bearer ${secret}`, secret)).toBe(true)
  })

  it.each([
    ['no header', null],
    ['a wrong secret', `Bearer ${'y'.repeat(40)}`],
    ['a shorter secret', 'Bearer x'],
    ['no Bearer prefix', secret],
  ])('refuses %s', (_label, header) => {
    expect(isDispatcherAuthorised(header, secret)).toBe(false)
  })
})
