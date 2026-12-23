import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const { pushResultForStatus } = await import('./web-push-provider')

describe('pushResultForStatus', () => {
  it('forgets a device the push service says is gone', () => {
    expect(pushResultForStatus(410, 'x')).toMatchObject({ ok: false, gone: true })
    expect(pushResultForStatus(404, 'x')).toMatchObject({ ok: false, gone: true })
  })

  it('retries rate limits and server errors', () => {
    expect(pushResultForStatus(429, 'x')).toMatchObject({
      gone: false,
      failure: { kind: 'rate_limited' },
    })
    expect(pushResultForStatus(503, 'x')).toMatchObject({
      gone: false,
      failure: { kind: 'transient' },
    })
  })

  it('fails other refusals for good', () => {
    expect(pushResultForStatus(400, 'x')).toMatchObject({
      gone: false,
      failure: { kind: 'permanent' },
    })
  })
})
