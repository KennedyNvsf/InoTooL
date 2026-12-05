import { describe, expect, it, vi } from 'vitest'

import { confirmNotMe, type NotMeDeps } from './not-me'
import { signNotMeToken } from './not-me-token'

const secret = 's'.repeat(32)
const linkId = '0f8fad5b-d9cb-469f-a165-70867728950e'
const token = signNotMeToken(linkId, secret)

function deps(outcome = 'ok', teamLeadName: string | null = 'Nuno Silva') {
  return {
    secret,
    spendLink: vi.fn<NotMeDeps['spendLink']>(() => Promise.resolve({ outcome, teamLeadName })),
    dispatch: vi.fn(),
    reportError: vi.fn(),
  }
}

describe('confirmNotMe', () => {
  it('spends the link, dispatches N-06 and names the Team Lead', async () => {
    const d = deps()
    expect(await confirmNotMe(token, d)).toEqual({ status: 'done', teamLeadName: 'Nuno Silva' })
    expect(d.spendLink).toHaveBeenCalledWith(linkId)
    expect(d.dispatch).toHaveBeenCalledOnce()
  })

  it('refuses a forged or altered token without touching the database', async () => {
    const d = deps()
    expect(await confirmNotMe(`${token}x`, d)).toEqual({ status: 'invalid' })
    expect(await confirmNotMe(signNotMeToken(linkId, 'other'.repeat(8)), d)).toEqual({
      status: 'invalid',
    })
    expect(d.spendLink).not.toHaveBeenCalled()
  })

  it.each([
    ['used', { status: 'used' }],
    ['expired', { status: 'expired' }],
    ['invalid', { status: 'invalid' }],
  ] as const)('maps the %s outcome and dispatches nothing', async (outcome, expected) => {
    const d = deps(outcome, null)
    expect(await confirmNotMe(token, d)).toEqual(expected)
    expect(d.dispatch).not.toHaveBeenCalled()
  })

  it('reports a database failure as a retryable error', async () => {
    const d = deps()
    d.spendLink.mockRejectedValue(new Error('down'))
    expect(await confirmNotMe(token, d)).toEqual({ status: 'error' })
    expect(d.reportError).toHaveBeenCalled()
  })
})
