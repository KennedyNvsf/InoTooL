import { getTranslations } from 'next-intl/server'

/** TL-17 (Figma 205:5532): the overview's shape while it loads (cards, two panels, rows). */
export default async function OverviewLoading() {
  const t = await getTranslations('tasks')
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <span className="sr-only" role="status">
        {t('loading')}
      </span>
      <div className="flex flex-col gap-2" aria-hidden="true">
        <span className="h-2.5 w-28 animate-skeleton rounded-full bg-bg-muted" />
        <span className="h-7 w-48 animate-skeleton rounded-sm bg-bg-muted" />
        <span className="h-3 w-80 max-w-full animate-skeleton rounded-full bg-bg-muted" />
      </div>
      <div
        className="grid grid-cols-1 gap-4 tablet:grid-cols-2 desktop:grid-cols-4"
        aria-hidden="true"
      >
        {[0, 1, 2, 3].map((card) => (
          <span key={card} className="h-28 animate-skeleton rounded-lg bg-bg-subtle" />
        ))}
      </div>
      <div
        className="grid grid-cols-1 gap-4 desktop:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]"
        aria-hidden="true"
      >
        <span className="h-64 animate-skeleton rounded-lg bg-bg-subtle" />
        <span className="h-64 animate-skeleton rounded-lg bg-bg-subtle" />
      </div>
      <div className="flex flex-col gap-2" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((row) => (
          <span key={row} className="h-14 animate-skeleton rounded-md bg-bg-subtle" />
        ))}
      </div>
    </div>
  )
}
