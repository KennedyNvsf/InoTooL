import type { Database } from '@inotool/db-types'

export type Role = Database['public']['Enums']['app_role']

/** A person on the Team page (TL-03), as the Team Lead sees them. */
export type TeamPerson = {
  id: string
  fullName: string
  initials: string
  email: string
  workIdLast4: string
  role: Role
  isActive: boolean
  sectorIds: string[]
  addedBy: string | null
  addedAt: string
}

export type TeamSector = { id: string; name: string }

export type TeamFilter = 'all' | 'tecnico' | 'team_lead' | 'consulta' | 'no-access' | 'inactive'

export const TEAM_FILTERS: readonly TeamFilter[] = [
  'all',
  'tecnico',
  'team_lead',
  'consulta',
  'no-access',
  'inactive',
]

/** Who a filter shows. Deactivated people only appear under «Desativados». */
export function matchesFilter(person: TeamPerson, filter: TeamFilter): boolean {
  if (filter === 'inactive') return !person.isActive
  if (!person.isActive) return false
  if (filter === 'all') return true
  if (filter === 'no-access') return person.role === 'tecnico' && person.sectorIds.length === 0
  return person.role === filter
}

export function readFilter(value: string | null): TeamFilter {
  return TEAM_FILTERS.find((filter) => filter === value) ?? 'all'
}
