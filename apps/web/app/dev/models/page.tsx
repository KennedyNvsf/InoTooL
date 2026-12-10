import { notFound } from 'next/navigation'

import type { TemplateField } from '@inotool/validation'

import { ModelPanels } from '@/features/models/model-panels'
import { ModelView } from '@/features/models/model-view'
import { SettingsSidebar } from '@/features/models/settings-sidebar'
import type { MachineModel } from '@/features/models/types'
import { PAGE_PANEL_SLOT } from '@/features/shell/panel-url'
import { devRoutesEnabled } from '@/lib/dev-routes'

const check = (id: string, label: string): TemplateField => ({
  id,
  type: 'check',
  label,
  required: true,
})

const machines = (code: string, area: string, from: number, count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `${code}-${String(from + index)}`,
    name: `Cont${String(from + index)}`,
    areaCode: code,
    areaName: area,
  }))

/** The example in Figma TL-05 (88:1634) and TL-11 (175:4996). */
const MODELS: MachineModel[] = [
  {
    id: '00000000-0000-4000-8000-0000000d3001',
    name: 'Laminador · Rieter',
    sectorId: '00000000-0000-4000-8000-0000000d1001',
    sectorName: 'Laminadores',
    version: 2,
    fields: [check('cilindros-limpos', 'Cilindros limpos')],
    plans: [],
    machines: [...machines('F1', 'Fiação 1', 1, 9), ...machines('F2', 'Fiação 2', 10, 7)],
  },
  {
    id: '00000000-0000-4000-8000-0000000d3002',
    name: 'Contínuo · Rieter',
    sectorId: '00000000-0000-4000-8000-0000000d1002',
    sectorName: 'Contínuos',
    version: 7,
    fields: [
      check('fusos-lubrificados', 'Fusos lubrificados'),
      check('nivel-de-oleo-verificado', 'Nível de óleo verificado'),
      check('fugas-inspecionadas', 'Fugas inspecionadas'),
      check('zona-dos-fusos-limpa', 'Zona dos fusos limpa'),
      {
        id: 'leitura-do-contador',
        type: 'number',
        label: 'Leitura do contador',
        required: true,
        unit: 'h',
        decimals: 0,
        updatesHours: true,
        help: 'Mostrar a leitura anterior',
      },
      {
        id: 'lubrificante-aplicado',
        type: 'number',
        label: 'Lubrificante aplicado',
        required: false,
        unit: 'ml',
      },
      { id: 'notas', type: 'text', label: 'Notas', required: false },
    ],
    plans: [
      {
        id: 'p1',
        name: 'Lubrificação',
        intervalDays: 7,
        intervalHours: null,
        warnDays: 1,
        warnHours: null,
      },
      {
        id: 'p2',
        name: 'Inspeção',
        intervalDays: 30,
        intervalHours: 600,
        warnDays: 3,
        warnHours: 50,
      },
      {
        id: 'p3',
        name: 'Limpeza geral',
        intervalDays: 14,
        intervalHours: null,
        warnDays: 2,
        warnHours: null,
      },
      {
        id: 'p4',
        name: 'Revisão',
        intervalDays: null,
        intervalHours: 2000,
        warnDays: null,
        warnHours: 100,
      },
    ],
    machines: [...machines('F1', 'Fiação 1', 1, 6), ...machines('F2', 'Fiação 2', 7, 8)],
  },
]

const SECTORS = [
  { id: '00000000-0000-4000-8000-0000000d1001', name: 'Laminadores' },
  { id: '00000000-0000-4000-8000-0000000d1002', name: 'Contínuos' },
]

type PreviewProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * Dev-only preview of Modelos de máquina TL-05 / TL-11 (#60) with the Figma example data, for
 * screenshots and the harness: a model with `?model=<id>`, a field with `?field=<id> | new`, the
 * new-model form with `?edit=new-model`. `?as=tecnico` shows the read-only view. 404 in deployed
 * builds. Its links lead to the real page, which needs sign-in.
 */
export default async function ModelsPreviewPage({ searchParams }: PreviewProps) {
  if (!devRoutesEnabled()) notFound()
  const { model: modelId, as } = await searchParams
  const isLead = as !== 'tecnico'
  const model = MODELS.find((candidate) => candidate.id === modelId) ?? MODELS[1]
  if (!model) notFound()
  return (
    <div className="flex h-dvh">
      <SettingsSidebar
        models={MODELS.map((candidate) => ({
          id: candidate.id,
          name: candidate.name,
          machines: candidate.machines.length,
        }))}
        sectorCount={SECTORS.length}
        canAdd={isLead}
      />
      <main className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 tablet:px-6 desktop:px-8 desktop:py-8">
        <ModelView model={model} models={MODELS} isLead={isLead} />
        {isLead ? <ModelPanels model={model} sectors={SECTORS} /> : null}
      </main>
      <div id={PAGE_PANEL_SLOT} className="contents" />
    </div>
  )
}
