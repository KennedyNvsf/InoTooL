import { describe, expect, it } from 'vitest'

import { isSameOrigin } from './same-origin'

const headers = (values: Record<string, string>) => new Headers(values)

describe('isSameOrigin', () => {
  it('accepts a page of this app', () => {
    expect(isSameOrigin(headers({ origin: 'http://127.0.0.1:3100', host: '127.0.0.1:3100' }))).toBe(
      true,
    )
  })

  it('uses the forwarded host behind a proxy', () => {
    expect(
      isSameOrigin(
        headers({
          origin: 'https://inotool.example.test',
          host: 'internal:3000',
          'x-forwarded-host': 'inotool.example.test',
        }),
      ),
    ).toBe(true)
  })

  it('refuses another site', () => {
    expect(
      isSameOrigin(headers({ origin: 'https://evil.example', host: 'inotool.example.test' })),
    ).toBe(false)
    expect(
      isSameOrigin(
        headers({ origin: 'http://inotool.example.test:8080', host: 'inotool.example.test' }),
      ),
    ).toBe(false)
  })

  it('refuses an origin it cannot read, or no host to compare with', () => {
    expect(isSameOrigin(headers({ origin: 'null', host: 'inotool.example.test' }))).toBe(false)
    expect(isSameOrigin(headers({ origin: 'https://inotool.example.test' }))).toBe(false)
  })

  it('allows a request without Origin (the other checks still apply)', () => {
    expect(isSameOrigin(headers({ host: 'inotool.example.test' }))).toBe(true)
  })
})
