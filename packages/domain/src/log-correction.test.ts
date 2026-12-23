import { describe, expect, it } from 'vitest'

import { correctionRight, type CorrectionInput } from './log-correction'

const received = new Date('2026-12-21T09:12:00Z')
const base: CorrectionInput = {
  role: 'tecnico',
  isAuthor: true,
  inSector: false,
  receivedAt: received,
  voided: false,
  now: new Date('2026-12-21T15:00:00Z'),
}

describe('correctionRight', () => {
  it('lets the author correct within 24 hours, and says until when', () => {
    expect(correctionRight(base)).toEqual({
      allowed: true,
      until: new Date('2026-12-22T09:12:00Z'),
    })
  })

  it('closes the author window at 24 hours', () => {
    expect(correctionRight({ ...base, now: new Date('2026-12-22T09:12:00Z') })).toEqual({
      allowed: false,
    })
  })

  it('lets a técnico with sector access correct at any time', () => {
    expect(
      correctionRight({
        ...base,
        isAuthor: false,
        inSector: true,
        now: new Date('2027-01-10T00:00:00Z'),
      }),
    ).toEqual({ allowed: true, until: null })
  })

  it('refuses another técnico outside the sector', () => {
    expect(correctionRight({ ...base, isAuthor: false })).toEqual({ allowed: false })
  })

  it('lets a Team Lead correct, but never Consulta', () => {
    expect(correctionRight({ ...base, role: 'team_lead', isAuthor: false })).toEqual({
      allowed: true,
      until: null,
    })
    expect(correctionRight({ ...base, role: 'consulta' })).toEqual({ allowed: false })
  })

  it('never allows a voided log', () => {
    expect(correctionRight({ ...base, role: 'team_lead', voided: true })).toEqual({
      allowed: false,
    })
  })
})
