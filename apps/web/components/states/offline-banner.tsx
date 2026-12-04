'use client'

import { useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'

import { Banner, BannerPresence } from './banner'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

/** Whether the browser reports a network connection. Online during server rendering. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  )
}

/**
 * «Sem ligação» (Figma Banner · Offline 160:1403; States 168:996): shown while the device is
 * offline, pinned under the top bar by the app shell. Logging keeps working offline; the
 * banner says so. Slides in when the connection drops, fades out when it returns.
 */
export function OfflineBanner({ className }: { className?: string }) {
  const t = useTranslations('states')
  const online = useOnline()

  return (
    <BannerPresence>
      {online ? null : (
        <Banner
          key="offline"
          tone="offline"
          title={t('offlineTitle')}
          description={t('offlineBody')}
          className={className}
        />
      )}
    </BannerPresence>
  )
}
