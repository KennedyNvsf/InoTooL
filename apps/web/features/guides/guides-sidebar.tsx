'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { cn } from '@/lib/utils'

const rowClasses =
  'flex h-8 w-full items-center gap-2 rounded-sm px-2 type-body-dense transition-colors duration-(--duration-hover) ease-standard'

function Row({
  href,
  label,
  count,
  current,
}: {
  href: Route
  label: string
  count: number
  current: boolean
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={current ? 'page' : undefined}
        className={cn(
          rowClasses,
          current ? 'bg-bg-selected text-text-brand' : 'text-text-primary hover:bg-bg-muted',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span
          className={cn('type-mono-sm', current ? 'text-text-secondary' : 'text-text-tertiary')}
        >
          {count}
        </span>
      </Link>
    </li>
  )
}

/**
 * Guias sidebar (Figma TL-10 161:3246), desktop: everything, each model with guides, then by kind.
 * The filters live in the URL (`?model=`, `?type=`), so a link opens the same view.
 */
export function GuidesSidebar({
  total,
  models,
  pdf,
  video,
}: {
  total: number
  models: readonly { id: string; name: string; count: number }[]
  pdf: number
  video: number
}) {
  const t = useTranslations('guides')
  const params = useSearchParams()
  const model = params.get('model')
  const type = params.get('type')

  return (
    <nav
      aria-label={t('filters')}
      className="hidden w-sidebar shrink-0 overflow-y-auto border-r border-border-default px-2 py-4 desktop:block"
    >
      <h2 className="px-2 pb-2 type-overline text-text-tertiary">{t('sidebarTitle')}</h2>
      <ul className="flex flex-col gap-0.5">
        <Row href="/guides" label={t('all')} count={total} current={!model && !type} />
        {models.map((candidate) => (
          <Row
            key={candidate.id}
            href={`/guides?model=${candidate.id}` as Route}
            label={candidate.name}
            count={candidate.count}
            current={model === candidate.id}
          />
        ))}
      </ul>
      <h2 className="px-2 pt-4 pb-2 type-overline text-text-tertiary">{t('kind')}</h2>
      <ul className="flex flex-col gap-0.5">
        <Row href="/guides?type=pdf" label={t('kindPdf')} count={pdf} current={type === 'pdf'} />
        <Row
          href="/guides?type=video"
          label={t('kindVideo')}
          count={video}
          current={type === 'video'}
        />
      </ul>
    </nav>
  )
}
