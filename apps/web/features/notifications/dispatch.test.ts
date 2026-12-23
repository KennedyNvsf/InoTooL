import { EmailTemplateError } from '@inotool/emails'
import { describe, expect, it, vi } from 'vitest'

import {
  DAILY_EMAIL_CAP,
  dispatchPending,
  nextEmailDay,
  type ClaimedNotification,
  type DispatchDeps,
  type OutboxStore,
} from './dispatch'
import type { EmailProvider, PushDevice, PushProvider, PushResult } from './provider'

const now = new Date('2026-12-05T10:00:00Z')

function notification(overrides: Partial<ClaimedNotification> = {}): ClaimedNotification {
  return {
    id: 'n-1',
    event: 'test_email',
    channel: 'email',
    payload: { environment: 'staging', sentAt: '2026-12-05T10:00:00Z' },
    attempts: 1,
    recipientId: 'p-1',
    recipientEmail: 'ana@example.test',
    recipientName: 'Ana Ribeiro',
    recipientLocale: 'pt',
    recipientActive: true,
    ...overrides,
  }
}

/** An in-memory outbox whose claim hands each row out once, like `for update skip locked`. */
function memoryStore(rows: ClaimedNotification[], sentToday = 0, devices: PushDevice[] = []) {
  const queue = [...rows]
  const store = {
    claim: vi.fn((limit: number) => Promise.resolve(queue.splice(0, limit))),
    complete: vi.fn(() => Promise.resolve()),
    fail: vi.fn(() => Promise.resolve()),
    sentToday: vi.fn(() => Promise.resolve(sentToday)),
    devices: vi.fn((_recipientId: string) => Promise.resolve(devices)),
    removeDevice: vi.fn((_deviceId: string) => Promise.resolve()),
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

    expect(summary).toEqual({
      claimed: 1,
      sent: 1,
      retrying: 0,
      failed: 0,
      deferred: 0,
      sentToday: 1,
    })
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

    expect(summary).toEqual({
      claimed: 1,
      sent: 0,
      retrying: 1,
      failed: 0,
      deferred: 0,
      sentToday: 0,
    })
    expect(store.fail).toHaveBeenCalledWith('n-1', 'timeout', new Date('2026-12-05T10:05:00Z'))
  })

  it.each([
    [
      'a deactivated recipient',
      notification({ recipientActive: false }),
      'Recipient is deactivated',
    ],
    ['a push for an account email', notification({ channel: 'push' }), 'No push for test_email'],
    ['an unknown event', notification({ event: 'nope' }), 'Unknown event nope'],
    [
      'a payload the template refuses',
      notification({ payload: {} }),
      'Invalid payload for test_email',
    ],
  ])('fails %s for good without sending', async (_label, row, message) => {
    const store = memoryStore([row])
    const provider = okProvider()
    const summary = await dispatchPending(deps(store, provider, { push: pushProvider() }))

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

describe('the daily email cap', () => {
  it('holds emails until 00:05 Lisbon tomorrow once the cap is reached', async () => {
    const store = memoryStore([notification(), notification({ id: 'n-2' })], DAILY_EMAIL_CAP - 1)
    const provider = okProvider()
    const summary = await dispatchPending(deps(store, provider))
    expect(provider.send).toHaveBeenCalledTimes(1)
    expect(summary).toMatchObject({ sent: 1, deferred: 1, sentToday: DAILY_EMAIL_CAP })
    expect(store.fail).toHaveBeenCalledWith(
      'n-2',
      expect.stringContaining('Daily email cap'),
      new Date('2026-12-06T00:05:00Z'),
    )
  })

  it('warns once when the day passes the warning level', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const store = memoryStore([notification(), notification({ id: 'n-2' })], 79)
    await dispatchPending(deps(store, okProvider()))
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[0]).toContain('80 emails sent today')
    warn.mockRestore()
  })

  it('does not read the count when nothing is due', async () => {
    const store = memoryStore([])
    await dispatchPending(deps(store, okProvider()))
    expect(store.sentToday).not.toHaveBeenCalled()
  })

  it('finds the next Lisbon day across summer time', () => {
    expect(nextEmailDay(new Date('2026-07-01T23:30:00Z'))).toEqual(new Date('2026-07-02T23:05:00Z'))
  })
})

const taskPayload = {
  taskId: '00000000-0000-4000-8000-000000005001',
  title: 'Lubrificação dos fusos',
  machineLabel: 'F2 · Cont4',
  intervalDays: 90,
  intervalHours: null,
  dueAt: '2026-10-21T05:00:00+00:00',
  dueHours: null,
  assignedBy: 'N. Silva',
}
const pushRow = (overrides: Partial<ClaimedNotification> = {}) =>
  notification({
    id: 'p-n',
    event: 'task_assigned',
    channel: 'push',
    payload: taskPayload,
    ...overrides,
  })
const phone: PushDevice = {
  id: 'd-1',
  endpoint: 'https://push.example.test/1',
  p256dh: 'k',
  auth: 'a',
}
const tablet: PushDevice = {
  id: 'd-2',
  endpoint: 'https://push.example.test/2',
  p256dh: 'k',
  auth: 'a',
}

function pushProvider(results: PushResult[] = []) {
  return {
    send: vi.fn<PushProvider['send']>(() => Promise.resolve(results.shift() ?? { ok: true })),
  }
}

describe('web push', () => {
  it('sends N-03 to every subscribed device and completes', async () => {
    const store = memoryStore([pushRow()], 0, [phone, tablet])
    const push = pushProvider()
    const summary = await dispatchPending(deps(store, okProvider(), { push }))
    expect(push.send).toHaveBeenCalledTimes(2)
    expect(push.send.mock.calls[0]?.[1]).toMatchObject({
      title: 'Tarefa atribuída',
      url: 'https://inotool.example.test/my-tasks?panel=task&task=00000000-0000-4000-8000-000000005001',
    })
    expect(store.complete).toHaveBeenCalledWith('p-n', 'push:2')
    expect(summary.sent).toBe(1)
  })

  it('removes a device the push service says is gone, and still counts the other', async () => {
    const store = memoryStore([pushRow()], 0, [phone, tablet])
    const gone: PushResult = {
      ok: false,
      gone: true,
      failure: { kind: 'permanent', message: '410' },
    }
    await dispatchPending(deps(store, okProvider(), { push: pushProvider([gone]) }))
    expect(store.removeDevice).toHaveBeenCalledWith('d-1')
    expect(store.complete).toHaveBeenCalledWith('p-n', 'push:1')
  })

  it('fails for good when no device is subscribed', async () => {
    const store = memoryStore([pushRow()])
    await dispatchPending(deps(store, okProvider(), { push: pushProvider() }))
    expect(store.fail).toHaveBeenCalledWith('p-n', 'No subscribed device', null)
  })

  it('retries a push service error', async () => {
    const store = memoryStore([pushRow()], 0, [phone])
    const down: PushResult = {
      ok: false,
      gone: false,
      failure: { kind: 'transient', message: '503' },
    }
    const summary = await dispatchPending(deps(store, okProvider(), { push: pushProvider([down]) }))
    expect(summary.retrying).toBe(1)
  })

  it('retries while push is not configured', async () => {
    const store = memoryStore([pushRow()], 0, [phone])
    const summary = await dispatchPending(deps(store, okProvider()))
    expect(summary.retrying).toBe(1)
  })

  it('does not count push against the daily email cap', async () => {
    const store = memoryStore([pushRow()], DAILY_EMAIL_CAP, [phone])
    const summary = await dispatchPending(deps(store, okProvider(), { push: pushProvider() }))
    expect(summary).toMatchObject({ sent: 1, deferred: 0, sentToday: DAILY_EMAIL_CAP })
  })
})
