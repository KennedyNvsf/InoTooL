import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

import { NotMeFlow } from '@/features/auth/not-me-flow'
import { Logo } from '@/features/shell/logo'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notMe')
  // The token is a capability: keep the page out of search engines and referrers.
  return { title: t('pageTitle'), robots: { index: false, follow: false }, referrer: 'no-referrer' }
}

type NotMePageProps = { searchParams: Promise<{ token?: string | string[] }> }

/**
 * «Não fui eu» (#25), opened from the N-04 email. Public: the person may be signed out, or on
 * another device. Phone: full screen with the action bar; tablet and up: a centred card, like
 * sign-in. Guide: docs/guides/auth.md.
 */
export default async function NotMePage({ searchParams }: NotMePageProps) {
  const { token } = await searchParams
  return (
    <main className="flex min-h-dvh flex-col bg-bg-default pb-actionbar tablet:items-center tablet:justify-center tablet:bg-bg-subtle tablet:p-6">
      <div className="flex w-full flex-1 flex-col bg-bg-default tablet:max-w-120 tablet:flex-none tablet:rounded-lg tablet:border tablet:border-border-default">
        <div className="px-4 pt-6 tablet:px-12 tablet:pt-10">
          <Logo />
        </div>
        <NotMeFlow token={typeof token === 'string' && token.length > 0 ? token : null} />
      </div>
    </main>
  )
}
