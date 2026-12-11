import { notFound } from 'next/navigation'

import { GuideLibrary } from '@/features/guides/guide-library'
import { GuidePanels, type GuideModel } from '@/features/guides/guide-panels'
import { GuidesSidebar } from '@/features/guides/guides-sidebar'
import { guideCards, readGuideFilter, type Guide } from '@/features/guides/types'
import { PAGE_PANEL_SLOT } from '@/features/shell/panel-url'
import { devRoutesEnabled } from '@/lib/dev-routes'

const CONTINUO = '00000000-0000-4000-8000-0000000d3002'
const LAMINADOR = '00000000-0000-4000-8000-0000000d3001'

const MODELS: GuideModel[] = [
  {
    id: LAMINADOR,
    name: 'Laminador · Rieter',
    machines: 16,
    plans: [{ id: '00000000-0000-4000-8000-0000000d5011', name: 'Calibração mensal' }],
  },
  {
    id: CONTINUO,
    name: 'Contínuo · Rieter',
    machines: 14,
    plans: [
      { id: '00000000-0000-4000-8000-0000000d5001', name: 'Substituição de anéis e cursores' },
      { id: '00000000-0000-4000-8000-0000000d5002', name: 'Lubrificação dos fusos' },
      { id: '00000000-0000-4000-8000-0000000d5003', name: 'Limpeza geral' },
      { id: '00000000-0000-4000-8000-0000000d5004', name: 'Revisão elétrica' },
    ],
  },
]

const VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'

function guide(
  index: number,
  templateId: string,
  title: string,
  file: { name: string; size: number } | null,
  youtubeUrl: string | null,
  planIds: string[] = [],
): Guide {
  const id = `00000000-0000-4000-8000-0000000d90${String(index).padStart(2, '0')}`
  return {
    id,
    title,
    templateId,
    modelName: MODELS.find((model) => model.id === templateId)?.name ?? '',
    file,
    storagePath: file ? `${templateId}/${id}.pdf` : null,
    youtubeUrl,
    planIds,
  }
}

/** The example in Figma TL-10 (161:3246). */
const GUIDES: Guide[] = [
  guide(
    1,
    CONTINUO,
    'Lubrificação dos fusos',
    { name: 'Lubrificacao_fusos.pdf', size: 1_100_000 },
    VIDEO,
    ['00000000-0000-4000-8000-0000000d5002'],
  ),
  guide(2, CONTINUO, 'Limpeza geral', { name: 'Limpeza_geral.pdf', size: 500_000 }, null, [
    '00000000-0000-4000-8000-0000000d5003',
  ]),
  guide(
    3,
    LAMINADOR,
    'Calibração do autolevelling',
    { name: 'Autolevelling.pdf', size: 2_000_000 },
    VIDEO,
  ),
  guide(4, LAMINADOR, 'Substituição de correias', { name: 'Correias.pdf', size: 800_000 }, null),
  guide(5, LAMINADOR, 'Limpeza do trem de estiragem', null, VIDEO),
]

type PreviewProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * Dev-only preview of Guias TL-10 (#63) with the Figma example data, for screenshots and the
 * harness: filters with `?model=` and `?type=`, a guide with `?guide=<id>`, the editor with
 * `?edit=new | <id>`, and `?as=tecnico` for the read-only view. 404 in deployed builds.
 */
export default async function GuidesPreviewPage({ searchParams }: PreviewProps) {
  if (!devRoutesEnabled()) notFound()
  const { model, type, guide: selected, as } = await searchParams
  const isLead = as !== 'tecnico'
  const cards = guideCards(GUIDES)
  return (
    <div className="relative flex h-dvh overflow-hidden">
      <GuidesSidebar
        total={cards.length}
        models={MODELS.map((candidate) => ({
          id: candidate.id,
          name: candidate.name,
          count: cards.filter((card) => card.guide.templateId === candidate.id).length,
        }))}
        pdf={cards.filter((card) => card.kind === 'pdf').length}
        video={cards.filter((card) => card.kind === 'video').length}
      />
      <main className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 tablet:px-6 desktop:px-8 desktop:py-8">
        <GuideLibrary
          guides={GUIDES}
          models={[...MODELS]
            .reverse()
            .map((candidate) => ({ id: candidate.id, name: candidate.name }))}
          filter={readGuideFilter({
            model: typeof model === 'string' ? model : null,
            type: typeof type === 'string' ? type : null,
          })}
          selectedId={typeof selected === 'string' ? selected : null}
          isLead={isLead}
        />
        <GuidePanels guides={GUIDES} models={MODELS} isLead={isLead} />
      </main>
      <div id={PAGE_PANEL_SLOT} className="contents" />
    </div>
  )
}
