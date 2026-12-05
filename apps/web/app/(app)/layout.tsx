import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { BottomTabBar, PhoneAppBar } from '@/features/shell/phone-bars'
import { Rail } from '@/features/shell/rail'
import { RightPanel } from '@/features/shell/right-panel'
import { SkipLink } from '@/features/shell/skip-link'
import { TopBar } from '@/features/shell/top-bar'
import { getCurrentPerson } from '@/lib/auth/current-person'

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
  const user = { name: person.fullName, initials: person.initials }

  return (
    <div className="flex h-dvh flex-col bg-bg-default">
      <SkipLink />
      <TopBar user={user} />
      <PhoneAppBar user={user} />
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <Rail />
        {children}
        <RightPanel />
      </div>
      <BottomTabBar />
    </div>
  )
}
