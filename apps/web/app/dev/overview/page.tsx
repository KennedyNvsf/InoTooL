import { notFound } from 'next/navigation'

import type { HealthState } from '@inotool/domain'

import type { FloorArea, FloorSector } from '@/features/floor/types'
import { OverviewView } from '@/features/overview/overview-view'
import { readTaskScope, type Activity } from '@/features/overview/types'
import { MachineTree } from '@/features/shell/machine-tree'
import type { MyTask } from '@/features/tasks/types'
import { devRoutesEnabled } from '@/lib/dev-routes'

const DAY = 86_400_000
/** Read once when the module loads, not during render. */
const NOW = Date.now()
const inDays = (days: number) => new Date(NOW + days * DAY).toISOString()

function area(id: string, name: string, code: string, rows: [string, HealthState][]): FloorArea {
  return {
    id,
    name,
    shortCode: code,
    machines: rows.map(([machine, health]) => ({
      id: `${id}-${machine}`,
      name: machine,
      health,
      templateId: 't',
      model: 'Laminador · Rieter',
      nextDueAt: health === 'no_plan' ? null : inDays(health === 'overdue' ? -2 : 12),
    })),
  }
}

/** Figma TL-01 (30:71): two sectors, 30 machines. */
const SECTORS: FloorSector[] = [
  {
    id: 's1',
    name: 'Laminadores',
    createdAt: '',
    createdBy: null,
    models: [],
    areas: [
      area('a1', 'Fiação 1', 'F1', [
        ['Lam1', 'ok'],
        ['Lam2', 'due_soon'],
        ['Lam3', 'overdue'],
        ['Lam4', 'ok'],
        ['Lam5', 'no_plan'],
        ['Lam6', 'ok'],
        ['Lam8', 'ok'],
        ['Lam9', 'due_soon'],
        ['Lam10', 'ok'],
      ]),
      area('a2', 'Fiação 2', 'F2', [
        ['Lam1', 'ok'],
        ['Lam2', 'ok'],
        ['Lam3', 'due_soon'],
        ['Lam5', 'ok'],
        ['Lam6', 'overdue'],
        ['Lam7', 'ok'],
        ['Lam8', 'ok'],
      ]),
    ],
  },
  {
    id: 's2',
    name: 'Contínuos',
    createdAt: '',
    createdBy: null,
    models: [],
    areas: [
      area('a3', 'Fiação 1', 'F1', [
        ['Cont1', 'ok'],
        ['Cont2', 'ok'],
        ['Cont3', 'due_soon'],
        ['Cont4', 'ok'],
        ['Cont5', 'ok'],
        ['Cont6', 'ok'],
      ]),
      area('a4', 'Fiação 2', 'F2', [
        ['Cont1', 'ok'],
        ['Cont2', 'ok'],
        ['Cont3', 'ok'],
        ['Cont4', 'due_soon'],
        ['Cont5', 'overdue'],
        ['Cont6', 'ok'],
        ['Cont7', 'ok'],
        ['Cont8', 'ok'],
      ]),
    ],
  },
]

function task(
  id: string,
  title: string,
  machineLabel: string,
  status: MyTask['status'],
  days: number,
  person: [string, string],
): MyTask {
  return {
    id,
    status,
    title,
    intervalDays: 90,
    intervalHours: null,
    machineId: `m-${id}`,
    machineLabel,
    sectorId: 's1',
    sectorName: 'Laminadores',
    areaId: 'a1',
    dueAt: inDays(days),
    hoursLeft: null,
    assignee: { kind: 'person', name: person[0], initials: person[1] },
    assignedToMe: false,
  }
}

const TASKS: MyTask[] = [
  task('t1', 'Substituição de correias', 'F1 · Lam3', 'overdue', -2, ['A. Martins', 'AM']),
  task('t2', 'Revisão do sistema de aspiração', 'F2 · Cont5', 'overdue', -1, ['S. Pinto', 'SP']),
  task('t3', 'Lubrificação dos fusos', 'F2 · Cont4', 'due_soon', 2, ['J. Ferreira', 'JF']),
  task('t4', 'Ajuste dos anéis e cursores', 'F1 · Cont3', 'due_soon', 4, ['J. Ferreira', 'JF']),
]

const ACTIVITY: Activity[] = [
  {
    kind: 'logged',
    at: inDays(-0.08),
    who: 'J. Ferreira',
    task: 'Verificação de rolamentos',
    machine: 'F1 · Lam2',
    voided: false,
  },
  {
    kind: 'note',
    at: inDays(-0.12),
    who: 'A. Martins',
    machine: 'F1 · Lam3',
    body: 'Correia gasta: trocar na próxima paragem.',
  },
  {
    kind: 'assigned',
    at: inDays(-0.2),
    who: 'N. Silva',
    task: 'Lubrificação dos fusos',
    machine: 'F2 · Cont4',
    to: 'J. Ferreira',
  },
  { kind: 'hours', at: inDays(-0.9), who: 'R. Costa', machine: 'F2 · Lam6', reading: 1960 },
  {
    kind: 'logged',
    at: inDays(-1.1),
    who: 'S. Pinto',
    task: 'Limpeza geral',
    machine: 'F1 · Cont1',
    voided: false,
  },
]

type PreviewProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * Dev-only preview of TL-01 (#113) with the Figma example floor, for screenshots and the harness:
 * `?tasks=all`, `?empty=1` for no machines and no tasks. 404 in deployed builds.
 */
export default async function OverviewPreviewPage({ searchParams }: PreviewProps) {
  if (!devRoutesEnabled()) notFound()
  const params = await searchParams
  const empty = params['empty'] === '1'
  const scope = readTaskScope(typeof params['tasks'] === 'string' ? params['tasks'] : null)
  return (
    <div className="relative flex h-dvh overflow-hidden">
      <MachineTree sectors={empty ? [] : SECTORS} basePath="/dev/machines" />
      <main className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 tablet:px-6 desktop:px-8 desktop:py-8">
        <OverviewView
          sectors={empty ? [] : SECTORS}
          tasks={empty ? [] : TASKS}
          scope={scope}
          activity={empty ? [] : ACTIVITY}
        />
      </main>
    </div>
  )
}
