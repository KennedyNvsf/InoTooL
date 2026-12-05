import { describe, expect, it } from 'vitest'

import { deliveryPolicy, resolveRecipient } from './delivery'

const inbox = 'test-inbox@example.test'

describe('deliveryPolicy', () => {
  it('sends to real people only on production with EMAIL_DELIVERY=live', () => {
    expect(
      deliveryPolicy({ EMAIL_DELIVERY: 'live', VERCEL_ENV: 'production', EMAIL_TEST_INBOX: inbox }),
    ).toEqual({ mode: 'live' })
  })

  it.each([
    [
      'a preview, even with live',
      { EMAIL_DELIVERY: 'live' as const, VERCEL_ENV: 'preview' as const },
    ],
    ['local, even with live', { EMAIL_DELIVERY: 'live' as const }],
    ['production without live', { VERCEL_ENV: 'production' as const }],
  ])('uses the test inbox on %s', (_label, env) => {
    expect(deliveryPolicy({ ...env, EMAIL_TEST_INBOX: inbox })).toEqual({
      mode: 'test-inbox',
      inbox,
    })
  })

  it('sends nothing when there is no test inbox outside live production', () => {
    expect(deliveryPolicy({ VERCEL_ENV: 'preview' }).mode).toBe('blocked')
  })
})

describe('resolveRecipient', () => {
  it('keeps the recipient in live mode', () => {
    expect(resolveRecipient({ mode: 'live' }, 'ana@example.test', 'Assunto')).toEqual({
      to: 'ana@example.test',
      subject: 'Assunto',
    })
  })

  it('redirects to the test inbox and names the real recipient in the subject', () => {
    expect(resolveRecipient({ mode: 'test-inbox', inbox }, 'ana@example.test', 'Assunto')).toEqual({
      to: inbox,
      subject: '[Teste → ana@example.test] Assunto',
    })
  })

  it('blocks when the policy is blocked', () => {
    expect(
      resolveRecipient({ mode: 'blocked', reason: 'no inbox' }, 'ana@example.test', 'x'),
    ).toEqual({ blocked: 'no inbox' })
  })
})
