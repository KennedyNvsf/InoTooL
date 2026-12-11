import { notFound } from 'next/navigation'

import type { HealthState } from '@inotool/domain'
import type { TemplateField } from '@inotool/validation'

import type { FloorNavSector, ModelMachineRow } from '@/features/floor/types'

import { ModelPanels } from '@/features/models/model-panels'
import { ModelView } from '@/features/models/model-view'
import { SettingsSidebar } from '@/features/models/settings-sidebar'
import { readModelTab, type MachineModel } from '@/features/models/types'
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
    // Figma TL-06 (155:2007).
    plans: [
      {
        id: 'p1',
        name: 'Lubrificação dos fusos',
        intervalDays: 90,
        intervalHours: 1500,
        warnDays: 7,
        warnHours: 150,
        openTasks: 14,
        guides: [
          {
            guideId: '00000000-0000-4000-8000-0000000d9001',
            title: 'Lubrificação dos fusos',
            kind: 'pdf',
            size: 1_100_000,
          },
          {
            guideId: '00000000-0000-4000-8000-0000000d9001',
            title: 'Lubrificação dos fusos',
            kind: 'video',
            size: null,
          },
        ],
      },
      {
        id: 'p2',
        name: 'Limpeza geral',
        intervalDays: 30,
        intervalHours: null,
        warnDays: 3,
        warnHours: null,
        openTasks: 14,
        guides: [],
      },
      {
        id: 'p3',
        name: 'Substituição de anéis e cursores',
        intervalDays: null,
        intervalHours: 4000,
        warnDays: null,
        warnHours: 200,
        openTasks: 14,
        guides: [],
      },
      {
        id: 'p4',
        name: 'Revisão elétrica',
        intervalDays: 365,
        intervalHours: null,
        warnDays: 30,
        warnHours: null,
        openTasks: 3,
        guides: [],
      },
    ],
    machines: [...machines('F1', 'Fiação 1', 1, 6), ...machines('F2', 'Fiação 2', 7, 8)],
  },
]

const SECTORS = [
  { id: '00000000-0000-4000-8000-0000000d1001', name: 'Laminadores' },
  { id: '00000000-0000-4000-8000-0000000d1002', name: 'Contínuos' },
]

const AREAS = [
  { id: '00000000-0000-4000-8000-0000000d2001', name: 'Fiação 1', shortCode: 'F1' },
  { id: '00000000-0000-4000-8000-0000000d2002', name: 'Fiação 2', shortCode: 'F2' },
]

const FLOOR: FloorNavSector[] = SECTORS.map((sector) => ({ ...sector, areas: AREAS }))

const DAY_MS = 86_400_000

/** Health and next deadline per machine, as on Figma TL-07 (155:2785). */
const MACHINE_STATES: [HealthState, number, number][] = [
  ['ok', 14, 610],
  ['ok', 20, 820],
  ['due_soon', 2, 95],
  ['ok', 9, 410],
  ['due_soon', 5, 240],
  ['ok', 23, 1020],
  ['ok', 12, 530],
  ['ok', 21, 900],
  ['ok', 16, 700],
  ['ok', 29, 1310],
  ['ok', 26, 1150],
  ['ok', 10, 450],
  ['overdue', -1, -20],
  ['ok', 18, 760],
]

function machineRows(model: MachineModel): ModelMachineRow[] {
  const now = Date.now()
  return model.machines.map((machine, index) => {
    const [health, days, hours] = MACHINE_STATES[index % MACHINE_STATES.length] ?? ['ok', 10, 400]
    const area = AREAS.find((candidate) => candidate.shortCode === machine.areaCode) ?? AREAS[0]
    return {
      id: machine.id,
      name: machine.name,
      health,
      templateId: model.id,
      model: model.name,
      nextDueAt: new Date(now + days * DAY_MS).toISOString(),
      lastDoneAt: new Date(now - (30 - days) * DAY_MS).toISOString(),
      hoursLeft: hours,
      assignee: { kind: 'none' },
      areaCode: machine.areaCode,
      sectorId: model.sectorId,
      areaId: area?.id ?? '',
    }
  })
}

type PreviewProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * Dev-only preview of Modelos de máquina TL-05 / TL-11 (#60) with the Figma example data, for
 * screenshots and the harness: a model with `?model=<id>`, a field with `?field=<id> | new`, the
 * new-model form with `?edit=new-model`, the plans with `?tab=plans` and a plan with `&plan=<id> | new`, the machines with `?tab=machines`
 * and TL-07 «Adicionar máquina» with `&edit=new-machine` (#62). `?as=tecnico` shows the read-only view. 404 in deployed
 * builds. Its links lead to the real page, which needs sign-in.
 */
export default async function ModelsPreviewPage({ searchParams }: PreviewProps) {
  if (!devRoutesEnabled()) notFound()
  const { model: modelId, as, tab, plan, field } = await searchParams
  const isLead = as !== 'tecnico'
  const model = MODELS.find((candidate) => candidate.id === modelId) ?? MODELS[1]
  if (!model) notFound()
  return (
    <div className="relative flex h-dvh overflow-hidden">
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
        <ModelView
          model={model}
          models={MODELS}
          isLead={isLead}
          tab={readModelTab({
            tab: typeof tab === 'string' ? tab : null,
            plan: typeof plan === 'string' ? plan : null,
            field: typeof field === 'string' ? field : null,
          })}
          machines={machineRows(model)}
        />
        {isLead ? (
          <ModelPanels model={model} models={MODELS} sectors={SECTORS} floor={FLOOR} />
        ) : null}
      </main>
      <div id={PAGE_PANEL_SLOT} className="contents" />
    </div>
  )
}
