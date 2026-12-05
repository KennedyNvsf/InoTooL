import { describe, expect, it } from 'vitest'

import { notMeUrl, signNotMeToken, verifyNotMeToken } from './not-me-token'

const secret = 'a'.repeat(32)
const linkId = '0f8fad5b-d9cb-469f-a165-70867728950e'

describe('«Não fui eu» token', () => {
  it('round-trips a signed link id', () => {
    expect(verifyNotMeToken(signNotMeToken(linkId, secret), secret)).toBe(linkId)
  })

  it('refuses a token signed with another secret', () => {
    expect(verifyNotMeToken(signNotMeToken(linkId, 'b'.repeat(32)), secret)).toBeNull()
  })

  it('refuses a forged id with a copied signature', () => {
    const [, sig] = signNotMeToken(linkId, secret).split('.')
    expect(verifyNotMeToken(`1b4e28ba-2fa1-41d2-883f-0016d3cca427.${sig}`, secret)).toBeNull()
  })

  it.each(['', 'nope', linkId, `${linkId}.`, `not-a-uuid.abc`, `${linkId}.abc.def`])(
    'refuses the malformed token %j',
    (token) => {
      expect(verifyNotMeToken(token, secret)).toBeNull()
    },
  )

  it('refuses a truncated signature', () => {
    const token = signNotMeToken(linkId, secret)
    expect(verifyNotMeToken(token.slice(0, -4), secret)).toBeNull()
  })

  it('builds the link on the app URL', () => {
    expect(notMeUrl('https://inotool.example.test', 'x.y')).toBe(
      'https://inotool.example.test/nao-fui-eu?token=x.y',
    )
  })
})
