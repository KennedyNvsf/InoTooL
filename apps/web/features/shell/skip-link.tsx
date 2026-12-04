import { getTranslations } from 'next-intl/server'

/** First focusable element: jumps past the bars and navigation to the main content. */
export async function SkipLink() {
  const t = await getTranslations('shell')

  return (
    <a
      href="#main"
      className="sr-only rounded-sm bg-bg-default type-label text-text-primary shadow-menu focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2"
    >
      {t('skipToContent')}
    </a>
  )
}
