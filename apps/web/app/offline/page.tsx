import { WifiOff } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

import { Logo } from '@/features/shell/logo'
import { RetryButton } from '@/features/pwa/retry-button'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('offline')
  return { title: t('title') }
}

/**
 * Offline page (ticket #9): what a page request gets when the device has no connection and the
 * page isn't stored. Cached by the service worker in the cookie's language. No app shell: the
 * shell needs data from the server. Nearest drawn pattern: Empty state 160:1330 with the
 * offline banner's icon and words (160:1403); a dedicated design is design request R3.
 */
export default async function OfflinePage() {
  const t = await getTranslations('offline')

  return (
    <main className="mx-auto flex min-h-dvh max-w-content-max flex-col px-4 py-4 tablet:px-6">
      <Logo />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <span
          aria-hidden="true"
          className="mb-1 flex size-12 items-center justify-center rounded-full border border-border-default bg-bg-subtle text-icon-default [&_svg]:size-[22px]"
        >
          <WifiOff />
        </span>
        <h1 className="type-m-title text-text-primary tablet:type-title-l">{t('title')}</h1>
        <p className="max-w-100 type-m-body text-text-secondary tablet:type-body">{t('body')}</p>
        <div className="pt-2">
          <RetryButton label={t('retry')} />
        </div>
      </div>
    </main>
  )
}
