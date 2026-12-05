import { LOADER_DELAY_MS } from '@/components/ui/loader'

/** After this long, AC-08 says it's taking longer than usual and offers to try again. */
export const SLOW_AFTER_MS = 8000

export type OpeningPhase = 'hidden' | 'opening' | 'slow'

/**
 * The opening screen's phase after `elapsedMs` (Figma AC-07/09 → AC-08): nothing for the first
 * 300 ms (fast loads never flash it), then the loader, then the slow message after 8 s.
 */
export function openingPhase(elapsedMs: number): OpeningPhase {
  if (elapsedMs < LOADER_DELAY_MS) return 'hidden'
  if (elapsedMs < SLOW_AFTER_MS) return 'opening'
  return 'slow'
}
