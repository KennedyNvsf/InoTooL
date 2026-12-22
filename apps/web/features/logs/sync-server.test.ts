import { describe, expect, it, vi } from 'vitest'

import type { SyncBatch } from '@inotool/validation'

import { syncLogs } from './sync-server'

vi.mock('server-only', () => ({}))

const VERSION = '11111111-1111-4111-8111-111111111111'
const FIELDS = [
  { id: 'fusos', type: 'check', label: 'Fusos lubrificados', required: true },
  {
    id: 'contador',
    type: 'number',
    label: 'Leitura do contador',
    required: true,
    decimals: 0,
    updatesHours: true,
  },
]

function log(id: string, recordedAt: string, values: Record<string, unknown>) {
  return {
    id,
    taskId: '22222222-2222-4222-8222-222222222222',
    templateVersionId: VERSION,
    values,
    recordedAt,
  }
}

type RpcResult = { data: unknown; error: { code: string; message: string } | null }

/** A Supabase stand-in: the template version read and a scripted `submit_log`. */
function fakeSupabase(rpc: (args: Record<string, unknown>) => RpcResult) {
  const calls: Record<string, unknown>[] = []
  const client = {
    from: () => ({
      select: () => ({
        in: () => Promise.resolve({ data: [{ id: VERSION, fields: FIELDS }], error: null }),
      }),
    }),
    rpc: (_name: string, args: Record<string, unknown>) => {
      calls.push(args)
      return Promise.resolve(rpc(args))
    },
  }
  return { client: client as never, calls }
}

const saved = (id: string): RpcResult => ({
  data: [{ log_id: id, outcome: 'saved', next_task_id: 'next' }],
  error: null,
})

describe('syncLogs', () => {
  it('applies logs in the order the work was done', async () => {
    const { client, calls } = fakeSupabase((args) => saved(String(args['p_id'])))
    const batch: SyncBatch = {
      logs: [
        log('b', '2027-01-05T10:00:00Z', { fusos: true, contador: 100 }),
        log('a', '2027-01-05T09:00:00Z', { fusos: true, contador: 90 }),
      ],
    }
    const results = await syncLogs(client, batch, null)
    expect(calls.map((call) => call['p_id'])).toEqual(['a', 'b'])
    expect(results).toEqual([
      { id: 'a', status: 'saved', nextTaskId: 'next' },
      { id: 'b', status: 'saved', nextTaskId: 'next' },
    ])
  })

  it('sends the hours from the field that updates them, and the session when known', async () => {
    const { client, calls } = fakeSupabase((args) => saved(String(args['p_id'])))
    await syncLogs(
      client,
      { logs: [log('a', '2027-01-05T09:00:00Z', { fusos: true, contador: 39912 })] },
      'session-1',
    )
    expect(calls[0]).toMatchObject({ p_hours: 39912, p_app_session_id: 'session-1' })
  })

  it('refuses invalid values without calling the database, and goes on with the rest', async () => {
    const { client, calls } = fakeSupabase((args) => saved(String(args['p_id'])))
    const results = await syncLogs(
      client,
      {
        logs: [
          log('a', '2027-01-05T09:00:00Z', { contador: 'abc' }),
          log('b', '2027-01-05T10:00:00Z', { fusos: true, contador: 1 }),
        ],
      },
      null,
    )
    expect(results[0]).toEqual({
      id: 'a',
      status: 'invalid',
      errors: { fusos: 'notTicked', contador: 'notANumber' },
    })
    expect(results[1]).toMatchObject({ id: 'b', status: 'saved' })
    expect(calls).toHaveLength(1)
  })

  it('maps database refusals to what the device should do', async () => {
    const codes = ['42501', 'P0002', '23514', '23505', 'XX000']
    const { client } = fakeSupabase((args) => ({
      data: null,
      error: { code: codes[Number(String(args['p_id']))] ?? 'XX000', message: 'x' },
    }))
    const results = await syncLogs(
      client,
      {
        logs: codes.map((_, index) =>
          log(String(index), `2027-01-05T0${String(index)}:00:00Z`, { fusos: true, contador: 1 }),
        ),
      },
      null,
    )
    expect(results.map((result) => result.status)).toEqual([
      'forbidden',
      'notFound',
      'hoursBelowPrevious',
      'idTaken',
      'retry',
    ])
  })
})
