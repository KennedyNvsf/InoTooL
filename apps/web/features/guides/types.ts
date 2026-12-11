/**
 * The guide library (Guias, TL-10, #63): each guide belongs to a machine model and may hold a
 * PDF, a YouTube video, or both; the library shows one card per PDF and one per video.
 */

export type Guide = {
  id: string
  title: string
  templateId: string
  modelName: string
  file: { name: string; size: number } | null
  /** Object name in the private bucket; useless without a signed URL from the server. */
  storagePath: string | null
  youtubeUrl: string | null
  /** Plans whose tasks show this guide («Ligar aos planos»). */
  planIds: string[]
}

export type GuideKind = 'pdf' | 'video'

/** One card in the library: a guide's PDF or its video. */
export type GuideCard = { guide: Guide; kind: GuideKind }

/** Sidebar filters, in the URL: `?model=<id>` and `?type=pdf|video`. */
export type GuideFilter = { modelId: string | null; kind: GuideKind | null }

export function readGuideFilter(params: {
  model: string | null
  type: string | null
}): GuideFilter {
  return {
    modelId: params.model,
    kind: params.type === 'pdf' || params.type === 'video' ? params.type : null,
  }
}

export function guideCards(guides: readonly Guide[]): GuideCard[] {
  return guides.flatMap((guide) => [
    ...(guide.file ? [{ guide, kind: 'pdf' as const }] : []),
    ...(guide.youtubeUrl ? [{ guide, kind: 'video' as const }] : []),
  ])
}

/** Cards that pass the filter, grouped by model in the models' order. */
export function groupCards(
  cards: readonly GuideCard[],
  filter: GuideFilter,
  modelOrder: readonly string[],
): { templateId: string; modelName: string; cards: GuideCard[] }[] {
  const shown = cards.filter(
    (card) =>
      (!filter.modelId || card.guide.templateId === filter.modelId) &&
      (!filter.kind || card.kind === filter.kind),
  )
  return modelOrder.flatMap((templateId) => {
    const mine = shown.filter((card) => card.guide.templateId === templateId)
    const first = mine[0]
    return first ? [{ templateId, modelName: first.guide.modelName, cards: mine }] : []
  })
}

/** «1,1 MB», «0,5 MB», «820 KB». */
export function formatFileSize(bytes: number, locale: 'pt' | 'en'): string {
  const format = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  })
  if (bytes < 1_000_000) {
    return `${new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT').format(Math.max(1, Math.round(bytes / 1000)))} KB`
  }
  return `${format.format(bytes / 1_000_000)} MB`
}
