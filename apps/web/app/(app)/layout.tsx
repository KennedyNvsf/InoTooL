import type { ReactNode } from 'react'

import { BottomTabBar, PhoneAppBar } from '@/features/shell/phone-bars'
import { Rail } from '@/features/shell/rail'
import { RightPanel } from '@/features/shell/right-panel'
import { SkipLink } from '@/features/shell/skip-link'
import { TopBar } from '@/features/shell/top-bar'

/**
 * The app shell (Figma 04 — Templates: T-01 desktop, T-02 tablet, T-03/T-04 phone). Bars are
 * fixed by layout, not by `position: fixed`: the page fills the viewport and only the main
 * area scrolls. Behind sign-in from M2. Guide: docs/guides/app-shell.md.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col bg-bg-default">
      <SkipLink />
      <TopBar />
      <PhoneAppBar />
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <Rail />
        {children}
        <RightPanel />
      </div>
      <BottomTabBar />
    </div>
  )
}
