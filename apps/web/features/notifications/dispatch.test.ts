import { EmailTemplateError } from '@inotool/emails'
import { describe, expect, it, vi } from 'vitest'

import {
  dispatchPending,
  type ClaimedNotification,
  type DispatchDeps,
  type OutboxStore,
} from './dispatch'
import type { EmailProvider } from './provider'

const now = new Date('2026-12-05T10:00:00Z')

function notification(overrides: Partial<ClaimedNotification> = {}): ClaimedNotification {
  return {
    id: 'n-1',
    event: 'test_email',
    channel: 'email',
    payload: { environment: 'staging', sentAt: '2026-12-05T10:00:00Z' },
    attempts: 1,
    recipientEmail: 'ana@example.test',
    recipientName: 'Ana Ribeiro',
    recipientLocale: 'pt',
    recipientActive: true,
    ...overrides,
  }
}

/** An in-memory outbox whose claim hands each row out once, like `for update skip locked`. */
function memoryStore(rows: ClaimedNotification[]) {
  const queue = [...rows]
  const store = {
    claim: vi.fn((limit: number) => Promise.resolve(queue.splice(0, limit))),
    complete: vi.fn(() => Promise.resolve()),
    fail: vi.fn(() => Promise.resolve()),
  } satisfies OutboxStore
  return store
}

function deps(
  store: OutboxStore,
  provider: EmailProvider,
  overrides: Partial<DispatchDeps> = {},
): DispatchDeps {
  return {
    store,
    provider,
    policy: { mode: 'test-inbox', inbox: 'inbox@example.test' },
    from: 'InoTooL <avisos@example.test>',
    appUrl: 'https://inotool.example.test',
    now: () => now,
    ...overrides,
  }
}

const okProvider = () => ({
  send: vi.fn<EmailProvider['send']>(() => Promise.resolve({ ok: true, id: 'msg-1' })),
})

describe('dispatchPending', () => {
  it('renders, sends to the test inbox with the notification id as idempotency key, and completes', async () => {
    const store = memoryStore([notification()])
    const provider = okProvider()
    const summary = await dispatchPending(deps(store, provider))

    expect(summary).toEqual({ claimed: 1, sent: 1, retrying: 0, failed: 0 })
    const message = provider.send.mock.calls[0]?.[0]
    expect(message).toMatchObject({
      to: 'inbox@example.test',
      subject: '[Teste → ana@example.test] Email de teste do InoTooL',
      idempotencyKey: 'n-1',
    })
    expect(message?.html).toContain('Olá Ana Ribeiro')
    expect(store.complete).toHaveBeenCalledWith('n-1', 'msg-1')
  })

  it('sends a row once even when two dispatchers run at the same time', async () => {
    const store = memoryStore([notification({ id: 'a' }), notification({ id: 'b' })])
    const provider = okProvider()
    const [first, second] = await Promise.all([
      dispatchPending(deps(store, provider), { limit: 20 }),
      dispatchPending(deps(store, provider), { limit: 20 }),
    ])

    expect(first.sent + second.sent).toBe(2)
    expect(provider.send).toHaveBeenCalledTimes(2)
    expect(provider.send.mock.calls.map(([message]) => message.idempotencyKey).sort()).toEqual([
      'a',
      'b',
    ])
  })

  it('never sends to the real address in test-inbox mode', async () => {
    const provider = okProvider()
    await dispatchPending(deps(memoryStore([notification()]), provider))
    expect(provider.send.mock.calls[0]?.[0].to).toBe('inbox@example.test')
  })

  it('does not send when no test inbox is configured, and retries later', async () => {
    const store = memoryStore([notification()])
    const provider = okProvider()
    const summary = await dispatchPending(
      deps(store, provider, { policy: { mode: 'blocked', reason: 'no inbox' } }),
    )

    expect(provider.send).not.toHaveBeenCalled()
    expect(summary.retrying).toBe(1)
    expect(store.fail).toHaveBeenCalledWith('n-1', 'no inbox', new Date('2026-12-05T10:01:00Z'))
  })

  it('records a transient provider failure for retry', async () => {
    const store = memoryStore([notification({ attempts: 2 })])
    const provider = {
      send: vi.fn<EmailProvider['send']>(() =>
        Promise.resolve({ ok: false, failure: { kind: 'transient', message: 'timeout' } }),
      ),
    }
    const summary = await dispatchPending(deps(store, provider))

    expect(summary).toEqual({ claimed: 1, sent: 0, retrying: 1, failed: 0 })
    expect(store.fail).toHaveBeenCalledWith('n-1', 'timeout', new Date('2026-12-05T10:05:00Z'))
  })

  it.each([
    [
      'a deactivated recipient',
      notification({ recipientActive: false }),
      'Recipient is deactivated',
    ],
    [
      'a push notification (M4)',
      notification({ channel: 'push' }),
      'Push notifications arrive in M4',
    ],
    ['an unknown event', notification({ event: 'nope' }), 'Unknown event nope'],
    [
      'a payload the template refuses',
      notification({ payload: {} }),
      'Invalid payload for test_email',
    ],
  ])('fails %s for good without sending', async (_label, row, message) => {
    const store = memoryStore([row])
    const provider = okProvider()
    const summary = await dispatchPending(deps(store, provider))

    expect(provider.send).not.toHaveBeenCalled()
    expect(summary.failed).toBe(1)
    expect(store.fail).toHaveBeenCalledWith(row.id, message, null)
  })

  it('treats an unexpected render error as transient', async () => {
    const store = memoryStore([notification()])
    const render: DispatchDeps['render'] = () => Promise.reject(new Error('boom'))
    const summary = await dispatchPending(deps(store, okProvider(), { render }))
    expect(summary.retrying).toBe(1)
  })

  it('treats a template error from render as permanent', async () => {
    const store = memoryStore([notification()])
    const render: DispatchDeps['render'] = () =>
      Promise.reject(new EmailTemplateError('no template'))
    const summary = await dispatchPending(deps(store, okProvider(), { render }))
    expect(summary.failed).toBe(1)
  })
})
