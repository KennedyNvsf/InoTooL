import { describe, expect, it } from 'vitest'

import { REDACTED, scrubBreadcrumb, scrubEvent, scrubText } from './scrub'

describe('scrubText', () => {
  it('removes email addresses', () => {
    expect(scrubText('No profile for ana.ribeiro@inovafil.pt')).toBe(`No profile for ${REDACTED}`)
  })

  it('removes the «Não fui eu» token and other credentials from URLs', () => {
    expect(scrubText('https://inotool.pt/nao-fui-eu?token=abc.def&x=1')).toBe(
      `https://inotool.pt/nao-fui-eu?token=${REDACTED}&x=1`,
    )
    expect(scrubText('/sign-in?next=%2F&email=a%40b.pt')).toBe(
      `/sign-in?next=%2F&email=${REDACTED}`,
    )
  })

  it('keeps ordinary text', () => {
    expect(scrubText('Failed to load chunk 42')).toBe('Failed to load chunk 42')
  })
})

describe('scrubEvent', () => {
  it('keeps only the profile UUID of the user, never email or IP', () => {
    const event = scrubEvent({
      user: { id: 'uuid-1', email: 'ana@inovafil.pt', ip_address: '203.0.113.7', username: 'ana' },
    })
    expect(event.user).toEqual({ id: 'uuid-1' })
  })

  it('drops cookies, auth headers and request bodies, and scrubs the URL', () => {
    const event = scrubEvent({
      request: {
        url: 'https://inotool.pt/nao-fui-eu?token=secret.sig',
        query_string: 'token=secret.sig',
        cookies: { 'sb-access-token': 'x' },
        headers: { cookie: 'a=b', authorization: 'Bearer x', 'user-agent': 'UA' },
        data: { workId: '2087' },
      },
    })
    expect(event.request).toEqual({
      url: `https://inotool.pt/nao-fui-eu?token=${REDACTED}`,
      query_string: `token=${REDACTED}`,
      headers: { 'user-agent': 'UA' },
    })
  })

  it('removes work IDs and emails from extra data and exception messages', () => {
    const event = scrubEvent({
      exception: { values: [{ value: 'Invalid email joao@inovafil.pt' }] },
      extra: { form: { workId: '2087', email: 'x@y.pt', step: 'verify' } },
    })
    expect(event.exception.values[0]?.value).toBe(`Invalid email ${REDACTED}`)
    expect(event.extra).toEqual({ form: { workId: REDACTED, email: REDACTED, step: 'verify' } })
  })

  it('scrubs breadcrumbs', () => {
    expect(
      scrubBreadcrumb({
        message: 'fetch /x?token=abc',
        data: { url: '/x?token=abc', session: 's' },
      }),
    ).toEqual({
      message: `fetch /x?token=${REDACTED}`,
      data: { url: `/x?token=${REDACTED}`, session: REDACTED },
    })
  })
})
