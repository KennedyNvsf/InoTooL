import { BookOpen, Plus } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/states/empty-state'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/features/shell/page-header'
import { listItemStyle } from '@/lib/motion'

import { GuideCard, guideHref } from './guide-card'
import { GuideFilterSelect } from './guide-filter-select'
import {
  formatFileSize,
  groupCards,
  guideCards,
  type GuideCard as Card,
  type Guide,
  type GuideFilter,
} from './types'

type Translate = Awaited<ReturnType<typeof getTranslations<'guides'>>>

/** «PDF · 1,1 MB», «Vídeo · YouTube». */
export function cardMeta(t: Translate, card: Card, locale: 'pt' | 'en'): string {
  return card.kind === 'pdf'
    ? t('metaPdf', { size: formatFileSize(card.guide.file?.size ?? 0, locale) })
    : t('metaVideo')
}

/**
 * TL-10 (Figma 161:3246): the guide library, grouped by machine model, one card per PDF and per
 * video. Filters come from the sidebar (desktop) or the picker (below 1280 px).
 */
export async function GuideLibrary({
  guides,
  models,
  filter,
  selectedId,
  isLead,
}: {
  guides: readonly Guide[]
  models: readonly { id: string; name: string }[]
  filter: GuideFilter
  selectedId: string | null
  isLead: boolean
}) {
  const t = await getTranslations('guides')
  const locale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const cards = guideCards(guides)
  const groups = groupCards(
    cards,
    filter,
    models.map((model) => model.id),
  )
  const query = new URLSearchParams({
    ...(filter.modelId ? { model: filter.modelId } : {}),
    ...(filter.kind ? { type: filter.kind } : {}),
  })
  const addHref =
    `/guides?${new URLSearchParams({ ...Object.fromEntries(query), edit: 'new' }).toString()}` as Route

  return (
    <>
      <GuideFilterSelect
        models={models.filter((model) => cards.some((card) => card.guide.templateId === model.id))}
      />
      <PageHeader
        overline={t('overline')}
        title={t('title')}
        summary={t('summary', {
          // Figma counts what the library shows: each PDF and each video is one guide.
          guides: cards.length,
          pdf: cards.filter((card) => card.kind === 'pdf').length,
          video: cards.filter((card) => card.kind === 'video').length,
        })}
        actions={
          isLead ? (
            <Button asChild>
              <Link href={addHref} scroll={false}>
                <Plus aria-hidden="true" />
                {t('addGuide')}
              </Link>
            </Button>
          ) : undefined
        }
      />
      {groups.length === 0 ? (
        <EmptyState
          icon={<BookOpen />}
          title={guides.length === 0 ? t('empty') : t('emptyFiltered')}
          description={
            guides.length === 0
              ? isLead
                ? t('emptyLead')
                : t('emptyOther')
              : t('emptyFilteredBody')
          }
          action={
            guides.length === 0 && isLead ? (
              <Button asChild>
                <Link href={addHref} scroll={false}>
                  <Plus aria-hidden="true" />
                  {t('addGuide')}
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        groups.map((group) => (
          <section key={group.templateId} className="@container flex flex-col gap-3">
            <h2 className="type-overline text-text-tertiary">{group.modelName}</h2>
            <ul className="grid grid-cols-1 gap-3 @xl:grid-cols-2">
              {group.cards.map((card, index) => (
                <li
                  key={`${card.guide.id}:${card.kind}`}
                  className="animate-list-in"
                  style={listItemStyle(index)}
                >
                  <GuideCard
                    href={guideHref(card.guide.id, query)}
                    kind={card.kind}
                    title={card.guide.title}
                    meta={cardMeta(t, card, locale)}
                    selected={card.guide.id === selectedId}
                    className="h-full"
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  )
}
