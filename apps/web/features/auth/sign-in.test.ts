import { describe, expect, it, vi } from 'vitest'

import { signIn, type SignInDeps } from './sign-in'

const input = { email: 'joao@inovafil.pt', workId: '2001', keepSignedIn: false }
const context = { ipHash: 'ip-hash', deviceKey: 'device-1', userAgent: 'UA', os: 'iPhone' }

function deps(overrides: Partial<SignInDeps> = {}): SignInDeps {
  return {
    verify: vi.fn().mockResolvedValue({ outcome: 'ok', profileId: 'profile-1' }),
    issueSession: vi.fn().mockResolvedValue(undefined),
    openSession: vi
      .fn()
      .mockResolvedValue({ sessionId: 'session-1', isNewDevice: true, isFirstSignIn: false }),
    alertNewDevice: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('signIn', () => {
  it('signs in: issues the session, then records it as shared when not kept signed in', async () => {
    const d = deps()
    const result = await signIn(input, context, d)

    expect(result).toEqual({
      status: 'signed-in',
      profileId: 'profile-1',
      session: { sessionId: 'session-1', isNewDevice: true, isFirstSignIn: false },
    })
    expect(d.verify).toHaveBeenCalledWith('joao@inovafil.pt', '2001', 'ip-hash')
    expect(d.issueSession).toHaveBeenCalledWith('joao@inovafil.pt')
    expect(d.openSession).toHaveBeenCalledWith({
      profileId: 'profile-1',
      deviceKey: 'device-1',
      isShared: true,
      userAgent: 'UA',
      os: 'iPhone',
    })
  })

  it('records a personal device when «Manter sessão iniciada» is checked', async () => {
    const d = deps()
    await signIn({ ...input, keepSignedIn: true }, context, d)
    expect(d.openSession).toHaveBeenCalledWith(expect.objectContaining({ isShared: false }))
  })

  it('returns invalid without issuing a session', async () => {
    const d = deps({ verify: vi.fn().mockResolvedValue({ outcome: 'invalid' }) })
    expect(await signIn(input, context, d)).toEqual({ status: 'invalid' })
    expect(d.issueSession).not.toHaveBeenCalled()
  })

  it('returns deactivated (both fields right, account off) without issuing a session', async () => {
    const d = deps({ verify: vi.fn().mockResolvedValue({ outcome: 'deactivated' }) })
    expect(await signIn(input, context, d)).toEqual({ status: 'deactivated' })
    expect(d.issueSession).not.toHaveBeenCalled()
  })

  it('returns locked with the time the pause lifts', async () => {
    const d = deps({
      verify: vi.fn().mockResolvedValue({ outcome: 'locked', retryAfter: '2026-12-05T10:05:00Z' }),
    })
    expect(await signIn(input, context, d)).toEqual({
      status: 'locked',
      retryAfter: '2026-12-05T10:05:00Z',
    })
    expect(d.issueSession).not.toHaveBeenCalled()
  })

  it.each([
    ['the check fails', { verify: vi.fn().mockRejectedValue(new Error('db down')) }],
    ['issuing the session fails', { issueSession: vi.fn().mockRejectedValue(new Error('auth')) }],
    ['recording the session fails', { openSession: vi.fn().mockRejectedValue(new Error('rpc')) }],
  ])('returns unavailable when %s', async (_label, overrides) => {
    expect(await signIn(input, context, deps(overrides))).toEqual({ status: 'unavailable' })
  })

  it('reports which step failed, so the cause shows in the server log', async () => {
    const reportError = vi.fn()
    const failure = new Error('auth down')
    await signIn(
      input,
      context,
      deps({ reportError, issueSession: vi.fn().mockRejectedValue(failure) }),
    )
    expect(reportError).toHaveBeenCalledWith('issue-session', failure)
  })

  it('queues the new-device email for a new device that is not the first sign-in', async () => {
    const d = deps()
    await signIn(input, context, d)
    expect(d.alertNewDevice).toHaveBeenCalledWith({
      profileId: 'profile-1',
      sessionId: 'session-1',
      isShared: true,
      userAgent: 'UA',
      os: 'iPhone',
    })
  })

  it.each([
    ['the very first sign-in', { isNewDevice: true, isFirstSignIn: true }],
    [
      'a known device (e.g. after the 15-minute timeout)',
      { isNewDevice: false, isFirstSignIn: false },
    ],
  ])('sends no new-device email on %s', async (_label, flags) => {
    const d = deps({
      openSession: vi.fn().mockResolvedValue({ sessionId: 'session-1', ...flags }),
    })
    expect((await signIn(input, context, d)).status).toBe('signed-in')
    expect(d.alertNewDevice).not.toHaveBeenCalled()
  })

  it('still signs in when the new-device email cannot be queued, and reports it', async () => {
    const reportError = vi.fn()
    const d = deps({ alertNewDevice: vi.fn().mockRejectedValue(new Error('db down')), reportError })
    expect((await signIn(input, context, d)).status).toBe('signed-in')
    expect(reportError).toHaveBeenCalledWith('new-device-alert', expect.any(Error))
  })
})
