import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { Logo } from '@/features/shell/logo'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('privacy')
  return { title: t('title') }
}

/**
 * Privacy (design request R3). INOVAFIL supplies the text (brief Q5, due 8 Jan 2027); until
 * then this page says so and lists the data InoTooL keeps (TD-016).
 */
export default async function PrivacyPage() {
  const t = await getTranslations('privacy')

  return (
    <main className="mx-auto flex min-h-dvh max-w-content-max flex-col gap-8 px-4 py-6 tablet:px-6">
      <Logo />
      <div className="flex max-w-160 flex-col gap-4">
        <h1 className="type-m-title text-text-primary tablet:type-title-l">{t('title')}</h1>
        <p className="type-m-body text-text-secondary tablet:type-body">{t('lead')}</p>
        <p className="rounded-md bg-bg-subtle p-4 type-body text-text-primary">{t('pending')}</p>
        <h2 className="type-m-heading text-text-primary tablet:type-heading">{t('whatTitle')}</h2>
        <p className="type-m-body text-text-secondary tablet:type-body">{t('what')}</p>
        <p>
          <Link href="/sign-in" className="type-label text-text-brand underline underline-offset-4">
            {t('back')}
          </Link>
        </p>
      </div>
    </main>
  )
}
