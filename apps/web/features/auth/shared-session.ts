/**
 * Shared-device sign-out timing (ADR-005, #26). Pure, so the browser timer and its tests share
 * it. A session started without «Manter sessão iniciada» is shared and ends after 15 minutes
 * without use; e2e shortens it so the test doesn't wait 15 minutes.
 */

export const SHARED_IDLE_MS = 15 * 60_000
export const E2E_SHARED_IDLE_MS = 30_000

/** Where tabs of the same browser share the time of the last use. */
export const LAST_ACTIVITY_KEY = 'inotool-last-activity'

export function sharedIdleMs(e2e: boolean): number {
  return e2e ? E2E_SHARED_IDLE_MS : SHARED_IDLE_MS
}

export function remainingMs(lastActivity: number, now: number, idleMs: number): number {
  return Math.max(0, idleMs - (now - lastActivity))
}

/** The countdown shows in the last third: the last 5 minutes of 15 (Figma Top bar 61:985). */
export function countdownVisible(remaining: number, idleMs: number): boolean {
  return remaining <= idleMs / 3
}

/** Whole minutes left, rounded up, never below 1 while time remains («termina em 1 min»). */
export function minutesLeft(remaining: number): number {
  return Math.max(1, Math.ceil(remaining / 60_000))
}

/**
 * Whether to tell the server about recent use: at most once a minute (a quarter of the window
 * in e2e), so someone filling a long form without navigating isn't signed out by the server.
 */
export function heartbeatDue(lastHeartbeat: number, now: number, idleMs: number): boolean {
  return now - lastHeartbeat >= Math.min(60_000, idleMs / 4)
}
