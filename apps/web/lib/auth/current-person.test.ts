import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }))

const { initialsOf } = await import('./current-person')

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
