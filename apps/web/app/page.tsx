import { useTranslations } from 'next-intl'

/**
 * Temporary entry page for the bootstrap. The app shell ticket (M1) replaces it with the
 * signed-in layout; sign-in (M2) puts it behind authentication.
 */
export default function HomePage() {
  const t = useTranslations('home')

  return (
    <main className="mx-auto flex min-h-dvh max-w-content-max flex-col justify-center gap-2 px-4 tablet:px-6">
      <h1 className="type-m-title tablet:type-title-l">{t('title')}</h1>
      <p className="type-m-body text-text-secondary tablet:type-body">{t('lead')}</p>
    </main>
  )
}
