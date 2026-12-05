'use client'

import { useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

import { signOutAfterTimeoutAction, touchSessionAction } from './actions'
import { heartbeatDue, LAST_ACTIVITY_KEY, remainingMs } from './shared-session'

type SharedSession = { idleMs: number; remaining: number }

const SharedSessionContext = createContext<SharedSession | null>(null)

/** The shared-device countdown, or null on a personal device. */
export function useSharedSession(): SharedSession | null {
  return useContext(SharedSessionContext)
}

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const

function readSharedActivity(): number {
  try {
    return Number(window.localStorage.getItem(LAST_ACTIVITY_KEY)) || 0
  } catch {
    return 0
  }
}

function writeSharedActivity(at: number) {
  try {
    window.localStorage.setItem(LAST_ACTIVITY_KEY, String(at))
  } catch {
    // Private mode without storage: this tab's own timer still works.
  }
}

/**
 * Shared-device sign-out in the browser (ADR-005, #26). Any input in any tab of this browser
 * counts as use (tabs share the time in localStorage), so an idle tab never signs out a busy
 * one. After `idleMs` without use it signs out to AC-03 «Sessão terminada». While someone works
 * without navigating, a heartbeat at most once a minute keeps the server's check (proxy.ts) in
 * step. On a personal device it renders its children only.
 */
export function SharedSessionTimer({
  idleMs,
  children,
}: {
  /** Null on a personal device. */
  idleMs: number | null
  children: ReactNode
}) {
  const [remaining, setRemaining] = useState(idleMs ?? 0)
  const lastActivity = useRef(0)
  const lastHeartbeat = useRef(0)
  const signingOut = useRef(false)
  const router = useRouter()

  useEffect(() => {
    if (idleMs === null) return

    const start = Date.now()
    lastActivity.current = start
    lastHeartbeat.current = start
    writeSharedActivity(start)

    const signOut = () => {
      if (signingOut.current) return
      signingOut.current = true
      // If the action can't reach the server (offline), still leave the app.
      signOutAfterTimeoutAction().catch(() => {
        router.replace('/sign-in?reason=timeout')
      })
    }

    const tick = () => {
      const latest = Math.max(lastActivity.current, readSharedActivity())
      lastActivity.current = latest
      const left = remainingMs(latest, Date.now(), idleMs)
      setRemaining(left)
      if (left === 0) signOut()
    }

    let lastWrite = 0
    const onActivity = () => {
      const now = Date.now()
      lastActivity.current = now
      if (now - lastWrite > 1000) {
        lastWrite = now
        writeSharedActivity(now)
      }
      if (heartbeatDue(lastHeartbeat.current, now, idleMs)) {
        lastHeartbeat.current = now
        void touchSessionAction().then((state) => {
          if (state === 'ended') router.replace('/sign-in?reason=timeout')
        })
      }
    }

    // A tablet woken from sleep: its timers were paused, so check at once.
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }

    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, onActivity, { passive: true, capture: true })
    }
    document.addEventListener('visibilitychange', onVisible)
    const interval = window.setInterval(tick, 1000)

    return () => {
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, onActivity, { capture: true })
      }
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(interval)
    }
  }, [idleMs, router])

  return (
    <SharedSessionContext value={idleMs === null ? null : { idleMs, remaining }}>
      {children}
    </SharedSessionContext>
  )
}

/** A fixed countdown for the dev gallery and its screenshots: no timer, never signs out. */
export function SharedSessionPreview({
  idleMs,
  remaining,
  children,
}: SharedSession & { children: ReactNode }) {
  return <SharedSessionContext value={{ idleMs, remaining }}>{children}</SharedSessionContext>
}
