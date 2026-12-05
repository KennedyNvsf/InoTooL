import { describe, expect, it } from 'vitest'

import { parseSignInForm, safeNextPath } from './sign-in-input'

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

describe('parseSignInForm', () => {
  it('normalises the email and trims the work ID', () => {
    const result = parseSignInForm(
      form({ email: '  Joao.Ferreira@INOVAFIL.pt ', workId: ' 2001 ' }),
    )
    expect(result.success && result.data).toMatchObject({
      email: 'joao.ferreira@inovafil.pt',
      workId: '2001',
      keepSignedIn: false,
    })
  })

  it('reads «Manter sessão iniciada» as keepSignedIn', () => {
    const result = parseSignInForm(form({ email: 'a@b.pt', workId: '1', keepSignedIn: 'on' }))
    expect(result.success && result.data.keepSignedIn).toBe(true)
  })

  it.each([
    [{ email: 'not-an-email', workId: '1' }],
    [{ email: 'a@b.pt', workId: '   ' }],
    [{ email: '', workId: '1' }],
    [{ email: 'a@b.pt', workId: 'x'.repeat(33) }],
  ])('rejects %j', (fields) => {
    expect(parseSignInForm(form(fields)).success).toBe(false)
  })
})

describe('safeNextPath', () => {
  it('keeps same-site paths', () => {
    expect(safeNextPath('/sectors?area=lam-f1')).toBe('/sectors?area=lam-f1')
  })

  it.each(['https://evil.example', '//evil.example', '/\\evil.example', 'sectors', undefined])(
    'falls back to /my-tasks for %s',
    (next) => {
      expect(safeNextPath(next)).toBe('/my-tasks')
    },
  )
})
