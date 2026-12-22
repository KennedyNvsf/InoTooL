import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { sharedIdleMs } from '@/features/auth/shared-session'
import { SharedSessionTimer } from '@/features/auth/shared-session-timer'
import { getFloorNav } from '@/features/floor/queries'
import { BottomTabBar, PhoneAppBar } from '@/features/shell/phone-bars'
import { SentryUser } from '@/features/shell/sentry-user'
import { Rail } from '@/features/shell/rail'
import { PAGE_PANEL_SLOT } from '@/features/shell/panel-url'
import { SkipLink } from '@/features/shell/skip-link'
import { TopBar } from '@/features/shell/top-bar'
import { getCurrentPerson } from '@/lib/auth/current-person'
import { SyncEngine } from '@/features/logs/sync-status'
import { getServerEnv } from '@/lib/env/server'

/**
 * The app shell (Figma 04 — Templates: T-01 desktop, T-02 tablet, T-03/T-04 phone). Bars are
 * fixed by layout, not by `position: fixed`: the page fills the viewport and only the main
 * area scrolls. Behind sign-in (proxy.ts redirects; this layout checks the person on the server).
 * Guide: docs/guides/app-shell.md.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  // The real check (the proxy's is optimistic): no active person, no app. A deactivated
  // account's session still exists but reads no profile through RLS, so it lands here too.
  const person = await getCurrentPerson()
  if (!person) redirect('/sign-in')
  // First access AC-05/AC-06 comes before the app, once (#27).
  if (!person.onboarded) redirect('/first-access')
  const user = { name: person.fullName, initials: person.initials }
  // The top-bar switcher lists the real sectors and areas (#64); refreshes with each change.
  const floor = await getFloorNav()
  // Shared device: signs out after 15 minutes without use (#26).
  const idleMs = person.sessionShared ? sharedIdleMs(getServerEnv().E2E_MODE === '1') : null

  return (
    <SharedSessionTimer idleMs={idleMs}>
      <div className="flex h-dvh flex-col bg-bg-default">
        <SentryUser id={person.id} />
        {/* Sends the device's log queue (#92). */}
        <SyncEngine personId={person.id} />
        <SkipLink />
        <TopBar user={user} floor={floor} />
        <PhoneAppBar user={user} />
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <Rail />
          {children}
          {/* Panels (the machine panel, a page's own panel) render here, beside the content. */}
          <div id={PAGE_PANEL_SLOT} className="contents" />
        </div>
        <BottomTabBar />
      </div>
    </SharedSessionTimer>
  )
}
