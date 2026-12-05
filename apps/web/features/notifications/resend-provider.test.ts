import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const { failureKindForResendError } = await import('./resend-provider')

describe('failureKindForResendError', () => {
  it.each([
    ['rate_limit_exceeded', 'rate_limited'],
    ['daily_quota_exceeded', 'quota'],
    ['monthly_quota_exceeded', 'quota'],
    ['internal_server_error', 'transient'],
    ['invalid_api_key', 'transient'],
    ['validation_error', 'permanent'],
    ['invalid_from_address', 'permanent'],
    ['something_new', 'permanent'],
  ])('maps %s to %s', (name, kind) => {
    expect(failureKindForResendError(name)).toBe(kind)
  })
})
