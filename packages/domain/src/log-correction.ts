/** How long the author of a log may correct it on their own (brief §4, TC-14). */
export const CORRECTION_WINDOW_MS = 24 * 60 * 60 * 1000

export type CorrectionInput = {
  role: 'tecnico' | 'team_lead' | 'consulta'
  isAuthor: boolean
  /** The técnico has access to the log's sector. */
  inSector: boolean
  /** When the server received the log (the window counts from here, not from the work). */
  receivedAt: Date
  voided: boolean
  now: Date
}

export type CorrectionRight =
  | { allowed: false }
  /** `until` is set when only the author's 24-hour window allows it. */
  | { allowed: true; until: Date | null }

/**
 * Who may correct a log, mirroring `private.can_correct_log` (which decides; this only shapes the
 * screen): a Team Lead always; a técnico with access to the sector always; the author within 24 h
 * of the log reaching the server. Never a voided log, never Consulta.
 */
export function correctionRight(input: CorrectionInput): CorrectionRight {
  if (input.voided) return { allowed: false }
  if (input.role === 'team_lead') return { allowed: true, until: null }
  if (input.role !== 'tecnico') return { allowed: false }
  if (input.inSector) return { allowed: true, until: null }
  const until = new Date(input.receivedAt.getTime() + CORRECTION_WINDOW_MS)
  return input.isAuthor && input.now < until ? { allowed: true, until } : { allowed: false }
}
