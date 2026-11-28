import Link from 'next/link'
import { useTranslations } from 'next-intl'

/** 404 (design request R3). Nearest drawn pattern until the page lands in Figma (TD-008). */
export default function NotFound() {
  const t = useTranslations('notFound')

  return (
    <main className="mx-auto flex min-h-dvh max-w-content-max flex-col justify-center gap-2 px-4 tablet:px-6">
      <h1 className="type-m-title tablet:type-title-l">{t('title')}</h1>
      <p className="type-m-body text-text-secondary tablet:type-body">{t('body')}</p>
      <p className="mt-4">
        <Link
          href="/"
          className="type-m-label text-text-brand underline underline-offset-4 tablet:type-label"
        >
          {t('back')}
        </Link>
      </p>
    </main>
  )
}
