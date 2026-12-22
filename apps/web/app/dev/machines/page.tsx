import type { Route } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import type { HealthState } from '@inotool/domain'

import {
  machineLabel,
  type AreaMachine,
  type FloorSector,
  type MachineDetail,
  type MachinePlan,
} from '@/features/floor/types'
import { MachineManage } from '@/features/floor/machine-manage'
import { MachineList } from '@/features/shell/machine-list'
import {
  HoursPanelBody,
  HoursPanelFooter,
  hoursPanelHeading,
  MachinePanelBody,
  MachinePanelFooter,
  machinePanelHeading,
} from '@/features/shell/machine-panel'
import { MachineTree } from '@/features/shell/machine-tree'
import { PageHeader } from '@/features/shell/page-header'
import { PAGE_PANEL_SLOT, readPanel, withPanel } from '@/features/shell/panel-url'
import { RightPanel } from '@/features/shell/right-panel'
import { devRoutesEnabled } from '@/lib/dev-routes'

const DAY = 86_400_000
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString()

const SECTOR = '00000000-0000-4000-8000-0000000d1002'
const F2 = '00000000-0000-4000-8000-0000000d2002'

/** Contínuos · Fiação 2 as in Figma TL-02 (41:907). */
const ROWS: [string, HealthState, number | null][] = [
  ['Cont1', 'ok', 15],
  ['Cont2', 'ok', 22],
  ['Cont3', 'ok', 9],
  ['Cont4', 'due_soon', 2],
  ['Cont5', 'overdue', -1],
  ['Cont6', 'no_plan', null],
]

const MACHINES: AreaMachine[] = ROWS.map(([name, health, days], index) => ({
  id: `00000000-0000-4000-8000-0000000d40${String(index + 1).padStart(2, '0')}`,
  name,
  health,
  templateId: '00000000-0000-4000-8000-0000000d3002',
  model: 'Contínuo · Rieter',
  nextDueAt: days === null ? null : inDays(days),
  lastDoneAt: days === null ? null : inDays(days - 30),
  hoursLeft: health === 'no_plan' ? null : 102 + index * 40,
  assignee:
    index === 3 ? { kind: 'person', name: 'J. Ferreira', initials: 'JF' } : { kind: 'none' },
}))

const SECTORS: FloorSector[] = [
  {
    id: '00000000-0000-4000-8000-0000000d1001',
    name: 'Laminadores',
    createdAt: '2026-11-02T09:00:00Z',
    createdBy: 'Ana Ribeiro',
    models: ['Laminador · Rieter'],
    areas: [
      {
        id: '00000000-0000-4000-8000-0000000d2001',
        name: 'Fiação 1',
        shortCode: 'F1',
        machines: [],
      },
    ],
  },
  {
    id: SECTOR,
    name: 'Contínuos',
    createdAt: '2026-11-02T09:05:00Z',
    createdBy: 'Ana Ribeiro',
    models: ['Contínuo · Rieter'],
    areas: [{ id: F2, name: 'Fiação 2', shortCode: 'F2', machines: MACHINES }],
  },
]

/** The plans of Contínuo · Rieter in Figma TL-02. */
const PLANS: MachinePlan[] = [
  {
    id: 'p1',
    name: 'Lubrificação dos fusos',
    intervalDays: 90,
    intervalHours: 1500,
    task: { status: 'due_soon', dueAt: inDays(2), dueHours: 38492, progress: 0.95 },
  },
  {
    id: 'p2',
    name: 'Limpeza geral',
    intervalDays: 30,
    intervalHours: null,
    task: { status: 'scheduled', dueAt: inDays(12), dueHours: null, progress: 0.6 },
  },
  {
    id: 'p3',
    name: 'Substituição de anéis e cursores',
    intervalDays: null,
    intervalHours: 4000,
    task: { status: 'scheduled', dueAt: null, dueHours: 40180, progress: 0.55 },
  },
]

function detailFor(machine: AreaMachine, tasksVisible: boolean): MachineDetail {
  return {
    id: machine.id,
    name: machine.name,
    areaId: F2,
    areaCode: 'F2',
    areaName: 'Fiação 2',
    sectorId: SECTOR,
    sectorName: 'Contínuos',
    templateId: machine.templateId,
    openTasks: machine.health === 'no_plan' ? 0 : 2,
    canDelete: false,
    model: machine.model,
    health: machine.health,
    nextDueAt: machine.nextDueAt,
    lastDoneAt: machine.lastDoneAt,
    currentHours: { reading: 38390, readAt: inDays(-1) },
    tasksVisible,
    assignee: machine.assignee,
    canRecordHours: tasksVisible,
    // Outside the técnico's sectors, tasks RLS returns none: plans show without deadlines.
    plans: (machine.health === 'no_plan' ? [] : PLANS).map((plan) =>
      tasksVisible ? plan : { ...plan, task: null },
    ),
  }
}

type PreviewProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * Dev-only preview of an area's machines and the machine panel (#64) with the Figma example
 * data, for screenshots and the harness: `?panel=machine&machine=<id>` opens a panel, `&as=tecnico`
 * shows it to a técnico outside the sector. 404 in deployed builds.
 */
export default async function MachinesPreviewPage({ searchParams }: PreviewProps) {
  if (!devRoutesEnabled()) notFound()
  const t = await getTranslations('shell')
  const raw = await searchParams
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') params.set(key, value)
  }
  params.set('sector', SECTOR)
  params.set('area', F2)
  const panel = readPanel(params)
  const machine = MACHINES.find(
    (candidate) => panel?.kind === 'machine' && candidate.id === panel.machineId,
  )
  const detail = machine ? detailFor(machine, params.get('as') !== 'tecnico') : null
  const stepHref = (step: string | null) => {
    const next = new URLSearchParams(params)
    if (step) next.set('step', step)
    else next.delete('step')
    return `/dev/machines?${next.toString()}` as Route
  }
  const hoursStep = detail?.canRecordHours === true && params.get('step') === 'hours'

  return (
    <div className="relative flex h-dvh overflow-hidden">
      <MachineTree sectors={SECTORS} />
      <main className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 tablet:px-6 desktop:px-8 desktop:py-8">
        <PageHeader
          overline="Contínuos"
          title="Fiação 2"
          summary={t('areaSummary', { machines: MACHINES.length, dueSoon: 1, overdue: 1 })}
        />
        <MachineList
          machines={MACHINES.map((machine) => ({ ...machine, areaCode: 'F2' }))}
          hrefFor={(machineId) => withPanel(params, { kind: 'machine', machineId }) as Route}
          selectedId={detail?.id ?? null}
        />
      </main>
      <div id={PAGE_PANEL_SLOT} className="contents" />
      <RightPanel
        content={
          detail && hoursStep
            ? {
                ...(await hoursPanelHeading(detail)),
                body: <HoursPanelBody machine={detail} backHref={stepHref(null)} />,
                footer: <HoursPanelFooter />,
              }
            : detail
              ? {
                  ...machinePanelHeading(detail),
                  body: (
                    <div className="flex flex-col gap-6">
                      <MachinePanelBody machine={detail} hoursHref={stepHref('hours')} />
                      {params.get('as') !== 'tecnico' ? (
                        <MachineManage
                          machine={{
                            id: detail.id,
                            label: machineLabel(detail.areaCode, detail.name),
                            sectorId: detail.sectorId,
                            areaId: detail.areaId,
                            openTasks: detail.openTasks,
                            canDelete: detail.health === 'no_plan',
                          }}
                          editHref={'/dev/machines'}
                        />
                      ) : null}
                    </div>
                  ),
                  footer: <MachinePanelFooter templateId={detail.templateId} />,
                }
              : null
        }
      />
    </div>
  )
}
