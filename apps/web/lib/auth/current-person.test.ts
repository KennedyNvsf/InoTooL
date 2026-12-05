import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: vi.fn() }))

const { cookies } = await import('next/headers')
const { createSupabaseServerClient } = await import('@/lib/supabase/server')
const { getCurrentPerson, initialsOf } = await import('./current-person')

const SESSION_ID = '0f8fad5b-d9cb-469f-a165-70867728950e'

/** A signed-in Supabase client whose tables return the given rows. */
function fakeSupabase(rows: Record<string, unknown>) {
  return {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'person-1' } } }) },
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: () => Promise.resolve({ data: rows[table] ?? null }),
      }
      return query
    },
  }
}

function givenRequest(rows: Record<string, unknown>, sessionCookie?: string) {
  vi.mocked(createSupabaseServerClient).mockResolvedValue(
    fakeSupabase(rows) as unknown as Awaited<ReturnType<typeof createSupabaseServerClient>>,
  )
  vi.mocked(cookies).mockResolvedValue({
    get: (name: string) =>
      name === 'inotool-session' && sessionCookie ? { name, value: sessionCookie } : undefined,
  } as unknown as Awaited<ReturnType<typeof cookies>>)
}

const profile = {
  id: 'person-1',
  full_name: 'Ana Ribeiro',
  role: 'tecnico',
  onboarded_at: '2026-12-01T10:00:00Z',
}

describe('getCurrentPerson', () => {
  it('returns the active person with an open app session', async () => {
    givenRequest(
      { profiles: profile, app_sessions: { revoked_at: null, is_shared: false } },
      SESSION_ID,
    )
    expect(await getCurrentPerson()).toMatchObject({
      id: 'person-1',
      initials: 'AR',
      sessionShared: false,
    })
  })

  it('says whether first access is done (#27)', async () => {
    givenRequest({ profiles: { ...profile, onboarded_at: null } })
    expect(await getCurrentPerson()).toMatchObject({ onboarded: false })
  })

  it('says when the session is on a shared device (#26)', async () => {
    givenRequest(
      { profiles: profile, app_sessions: { revoked_at: null, is_shared: true } },
      SESSION_ID,
    )
    expect(await getCurrentPerson()).toMatchObject({ sessionShared: true })
  })

  it("returns null once this browser's app session is revoked («Não fui eu»)", async () => {
    givenRequest(
      { profiles: profile, app_sessions: { revoked_at: '2026-12-05T10:00:00Z' } },
      SESSION_ID,
    )
    expect(await getCurrentPerson()).toBeNull()
  })

  it('does not depend on the app-session cookie being present', async () => {
    givenRequest({ profiles: profile })
    expect(await getCurrentPerson()).not.toBeNull()
  })

  it('returns null for a deactivated account (no profile through RLS)', async () => {
    givenRequest({}, SESSION_ID)
    expect(await getCurrentPerson()).toBeNull()
  })
})

describe('initialsOf', () => {
  it.each([
    ['Ana Ribeiro', 'AR'],
    ['João Pedro Ferreira', 'JF'],
    ['  sara   pinto ', 'SP'],
    ['Rui', 'RU'],
    ['', ''],
  ])('%s → %s', (name, initials) => {
    expect(initialsOf(name)).toBe(initials)
  })
})
