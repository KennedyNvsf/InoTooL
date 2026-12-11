import type { HealthState } from '@inotool/domain'
import { notFound } from 'next/navigation'

import { FloorPanels } from '@/features/floor/floor-panels'
import { SectorDetail, SectorsOverview } from '@/features/floor/floor-views'
import type { FloorArea, FloorSector, WorkingArea } from '@/features/floor/types'
import { PAGE_PANEL_SLOT } from '@/features/shell/panel-url'
import { devRoutesEnabled } from '@/lib/dev-routes'

const F1: WorkingArea = {
  id: '00000000-0000-4000-8000-0000000d2001',
  name: 'Fiação 1',
  shortCode: 'F1',
}
const F2: WorkingArea = {
  id: '00000000-0000-4000-8000-0000000d2002',
  name: 'Fiação 2',
  shortCode: 'F2',
}

function area(base: WorkingArea, prefix: string, healths: HealthState[]): FloorArea {
  return {
    ...base,
    machines: healths.map((health, index) => ({
      id: `${prefix}-${base.shortCode}-${String(index + 1)}`,
      name: `${prefix}${String(index + 1)}`,
      health,
      templateId: `${prefix}-model`,
      model: `${prefix === 'Lam' ? 'Laminador' : 'Contínuo'} · Rieter`,
      nextDueAt: null,
    })),
  }
}

/** The example in Figma TL-08 (161:2797) and TL-09 (161:3090). */
const SECTORS: FloorSector[] = [
  {
    id: '00000000-0000-4000-8000-0000000d1001',
    name: 'Laminadores',
    createdAt: '2026-11-02T09:00:00Z',
    createdBy: 'Ana Ribeiro',
    models: ['Laminador · Rieter'],
    areas: [
      area(F1, 'Lam', ['ok', 'ok', 'ok', 'ok', 'no_plan', 'ok', 'ok', 'overdue', 'ok']),
      area(F2, 'Lam', ['ok', 'ok', 'due_soon', 'ok', 'ok', 'ok', 'ok']),
    ],
  },
  {
    id: '00000000-0000-4000-8000-0000000d1002',
    name: 'Contínuos',
    createdAt: '2026-11-02T09:05:00Z',
    createdBy: 'Ana Ribeiro',
    models: ['Contínuo · Rieter'],
    areas: [
      area(F1, 'Cont', ['ok', 'ok', 'due_soon', 'ok', 'due_soon', 'ok']),
      area(F2, 'Cont', ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'overdue', 'due_soon']),
    ],
  },
  {
    id: '00000000-0000-4000-8000-0000000d1003',
    name: 'Penteadeiras',
    createdAt: new Date().toISOString(),
    createdBy: 'N. Silva',
    models: [],
    areas: [area(F1, 'Pent', [])],
  },
]

type PreviewProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * Dev-only preview of Setores TL-08 / TL-09 (#59) with the Figma example data, for screenshots
 * and the harness: one sector with `?sector=<id>`, a form with `?edit=…`. 404 in deployed builds.
 */
export default async function SectorsPreviewPage({ searchParams }: PreviewProps) {
  if (!devRoutesEnabled()) notFound()
  const { sector: sectorId } = await searchParams
  const sector = SECTORS.find((candidate) => candidate.id === sectorId)
  return (
    <div className="flex h-dvh">
      <main className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 tablet:px-6 desktop:px-8 desktop:py-8">
        {sector ? (
          <SectorDetail sector={sector} isLead />
        ) : (
          <SectorsOverview sectors={SECTORS} isLead />
        )}
        <FloorPanels sectors={SECTORS} areas={[F1, F2]} />
      </main>
      <div id={PAGE_PANEL_SLOT} className="contents" />
    </div>
  )
}
