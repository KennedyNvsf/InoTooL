import { describe, expect, it } from 'vitest'

import { matchesFilter, readFilter, type TeamPerson } from './types'

const base: TeamPerson = {
  id: '1',
  fullName: 'Ana',
  initials: 'AN',
  email: 'ana@example.test',
  workIdLast4: '1',
  role: 'tecnico',
  isActive: true,
  sectorIds: [],
  addedBy: null,
  addedAt: '2026-12-05T10:00:00Z',
}

describe('team filters', () => {
  it('shows active people under every filter that fits, and only those', () => {
    expect(matchesFilter(base, 'all')).toBe(true)
    expect(matchesFilter(base, 'tecnico')).toBe(true)
    expect(matchesFilter(base, 'no-access')).toBe(true)
    expect(matchesFilter({ ...base, sectorIds: ['s'] }, 'no-access')).toBe(false)
    expect(matchesFilter({ ...base, role: 'team_lead' }, 'no-access')).toBe(false)
    expect(matchesFilter(base, 'consulta')).toBe(false)
  })

  it('keeps deactivated people out of the lists except «Desativados»', () => {
    const gone = { ...base, isActive: false }
    expect(matchesFilter(gone, 'all')).toBe(false)
    expect(matchesFilter(gone, 'tecnico')).toBe(false)
    expect(matchesFilter(gone, 'inactive')).toBe(true)
  })

  it('reads unknown filters as all', () => {
    expect(readFilter('inactive')).toBe('inactive')
    expect(readFilter('nope')).toBe('all')
    expect(readFilter(null)).toBe('all')
  })
})
