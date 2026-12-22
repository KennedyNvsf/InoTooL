import { notFound } from 'next/navigation'

import { PageHeader } from '@/features/shell/page-header'
import { PAGE_PANEL_SLOT, readPanel } from '@/features/shell/panel-url'
import { RightPanel } from '@/features/shell/right-panel'
import { TaskPanelBody, TaskPanelFooter, taskPanelHeading } from '@/features/tasks/task-panel'
import { MyTaskGroups } from '@/features/tasks/task-views'
import { TasksSidebar } from '@/features/tasks/tasks-sidebar'
import { readTaskGroup, type MyTask, type MyTasks, type TaskDetail } from '@/features/tasks/types'
import { devRoutesEnabled } from '@/lib/dev-routes'

const DAY_MS = 86_400_000
const ME = { kind: 'person', name: 'J. Ferreira', initials: 'JF' } as const

function task(
  id: string,
  title: string,
  machineLabel: string,
  status: MyTask['status'],
  days: number,
  intervalDays: number,
  assignedToMe = true,
): MyTask {
  return {
    id,
    status,
    title,
    intervalDays,
    intervalHours: null,
    machineId: `m-${id}`,
    machineLabel,
    sectorId: 's-continuos',
    sectorName: 'Contínuos',
    areaId: 'a-f2',
    dueAt: new Date(Date.now() + days * DAY_MS).toISOString(),
    hoursLeft: null,
    assignee: assignedToMe ? ME : { kind: 'person', name: 'S. Pinto', initials: 'SP' },
    assignedToMe,
  }
}

/** The example in Figma TC-02 (63:330) and TC-08 (65:1080). */
const TASKS: MyTasks = {
  today: [task('t1', 'Lubrificação dos fusos', 'F2 · Cont4', 'due_soon', 0, 90)],
  upcoming: [task('t2', 'Ajuste dos anéis e cursores', 'F1 · Cont3', 'due_soon', 2, 30)],
  sectors: [
    {
      id: 's-continuos',
      name: 'Contínuos',
      tasks: [
        task('t3', 'Revisão do sistema de aspiração', 'F2 · Cont5', 'overdue', -3, 90, false),
      ],
    },
  ],
  doneThisWeek: [
    {
      logId: 'l1',
      title: 'Limpeza geral',
      machineLabel: 'F2 · Cont2',
      recordedAt: new Date().toISOString(),
    },
  ],
  access: [{ id: 's-continuos', name: 'Contínuos', machines: 14 }],
}

/** TC-03 (63:491): «Lubrificação dos fusos» on F2 · Cont4. */
const DETAIL: TaskDetail = {
  id: 't1',
  status: 'due_soon',
  title: 'Lubrificação dos fusos',
  intervalDays: 90,
  intervalHours: 1500,
  machineId: 'm-t1',
  machineLabel: 'F2 · Cont4',
  model: 'Contínuo · Rieter',
  sectorId: 's-continuos',
  areaId: 'a-f2',
  dueAt: new Date().toISOString(),
  dueHours: 38492,
  currentHours: { reading: 38390, readAt: new Date(Date.now() - DAY_MS).toISOString() },
  assignee: ME,
  lastDone: { at: new Date(Date.now() - 90 * DAY_MS).toISOString(), hours: 36992 },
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
  canLog: true,
  templateVersionId: null,
}

const EMPTY: MyTasks = { ...TASKS, today: [], upcoming: [] }

type PreviewProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * Dev-only preview of As minhas tarefas (#89) with the Figma example data, for screenshots and
 * the harness: `?group=`, `?empty=1` for TC-09, and `?panel=task&task=t1` for TC-03. 404 in deployed builds.
 */
export default async function MyTasksPreviewPage({ searchParams }: PreviewProps) {
  if (!devRoutesEnabled()) notFound()
  const params = await searchParams
  const tasks = params['empty'] === '1' ? EMPTY : TASKS
  const group = readTaskGroup(typeof params['group'] === 'string' ? params['group'] : null)
  const panel = readPanel(
    new URLSearchParams(
      Object.entries(params).flatMap(([key, value]) =>
        typeof value === 'string' ? [[key, value]] : [],
      ),
    ),
  )
  const open = panel?.kind === 'task' ? DETAIL : null
  return (
    <div className="relative flex h-dvh overflow-hidden">
      <TasksSidebar
        counts={{
          all: 3,
          today: tasks.today.length,
          upcoming: tasks.upcoming.length,
          sector: 1,
          done: 1,
        }}
        access={tasks.access}
      />
      <main className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 tablet:px-6 desktop:px-8 desktop:py-8">
        <PageHeader
          overline="Quarta-feira · 21 out 2026"
          title="As minhas tarefas"
          summary="J. Ferreira · 2 atribuídas a si · acesso: Contínuos"
        />
        <MyTaskGroups tasks={tasks} group={group} selectedId={open ? 't1' : null} />
      </main>
      <RightPanel
        content={
          open
            ? {
                ...(await taskPanelHeading(open)),
                body: <TaskPanelBody task={open} />,
                footer: <TaskPanelFooter task={open} />,
              }
            : null
        }
      />
      <div id={PAGE_PANEL_SLOT} className="contents" />
    </div>
  )
}
