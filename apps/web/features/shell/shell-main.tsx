import type { ReactNode } from 'react'

import { OfflineBanner } from '@/components/states/offline-banner'
import { SyncBanner } from '@/features/logs/sync-status'
import { InstallBanner } from '@/features/pwa/install-banner'

/**
 * The scrolling content area (Figma T-01 Main 62:114): 16 px padding on phones, 24 on
 * tablets, 32 on desktop, content up to 1120 px. It is the only part that scrolls, so the top
 * bar and tab bar never cover content or focus. «Sem ligação» and the sync counter (#92) stay
 * pinned at its top; the install offer (#97) leads the content and scrolls away with it.
 */
export function ShellMain({ children }: { children: ReactNode }) {
  return (
    <main id="main" tabIndex={-1} className="min-w-0 flex-1 overflow-y-auto outline-none">
      <div className="sticky top-0 z-10">
        <OfflineBanner className="mx-4 mt-4 tablet:mx-6 desktop:mx-8" />
        <SyncBanner className="mx-4 mt-4 tablet:mx-6 desktop:mx-8" />
      </div>
      <div className="mx-auto flex max-w-content-max flex-col gap-5 p-4 tablet:p-6 desktop:p-8">
        <InstallBanner />
        {children}
      </div>
    </main>
  )
}
