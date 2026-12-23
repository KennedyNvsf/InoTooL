import { notFound } from 'next/navigation'

import { PageHeader } from '@/features/shell/page-header'
import { PAGE_PANEL_SLOT, readPanel } from '@/features/shell/panel-url'
import { RightPanel } from '@/features/shell/right-panel'
import type { TemplateField } from '@inotool/validation'

import { OfflineBanner } from '@/components/states/offline-banner'
import { SyncBanner, SyncEngine } from '@/features/logs/sync-status'
import { InstallBanner } from '@/features/pwa/install-banner'
import { CorrectLogForm } from '@/features/tasks/correct-log-form'
import { LogForm } from '@/features/tasks/log-form'
import {
  CorrectLogFooter,
  LogDoneBody,
  LogDoneFooter,
  LogFormFooter,
  TaskPanelBody,
  TaskPanelFooter,
  taskPanelHeading,
} from '@/features/tasks/task-panel'
import { MyTaskGroups } from '@/features/tasks/task-views'
import { TasksSidebar } from '@/features/tasks/tasks-sidebar'
import {
  readTaskGroup,
  type LogCorrectionDraft,
  type LogSummary,
  type MyTask,
  type MyTasks,
  type TaskDetail,
} from '@/features/tasks/types'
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

/** TC-05 (64:592): the Contínuo · Rieter log fields. */
const FIELDS: TemplateField[] = [
  { id: 'fusos', type: 'check', label: 'Fusos lubrificados', required: true },
  { id: 'oleo', type: 'check', label: 'Nível de óleo verificado', required: true },
  { id: 'fugas', type: 'check', label: 'Fugas inspecionadas', required: true },
  { id: 'zona', type: 'check', label: 'Zona dos fusos limpa', required: false },
  {
    id: 'contador',
    type: 'number',
    label: 'Leitura do contador',
    required: true,
    decimals: 0,
    updatesHours: true,
  },
  {
    id: 'lubrificante',
    type: 'number',
    label: 'Lubrificante aplicado',
    required: false,
    unit: 'ml',
  },
]

/** TC-06 (64:728). */
const SUMMARY: LogSummary = {
  id: 'l1',
  machineLabel: 'F2 · Cont4',
  title: 'Lubrificação dos fusos',
  authorName: 'J. Ferreira',
  recordedAt: new Date().toISOString(),
  receivedAt: new Date().toISOString(),
  hours: 38412,
  durationMinutes: 45,
  notes: 'Ruído no fuso 112 resolvido após lubrificação. Sem fugas.',
  checks: { done: 4, total: 4 },
  values: [{ label: 'Lubrificante aplicado', value: '250 ml' }],
  isExtra: false,
  correction: { until: new Date(Date.now() + 20 * 3_600_000).toISOString() },
  next: {
    status: 'scheduled',
    dueAt: new Date(Date.now() + 90 * DAY_MS).toISOString(),
    dueHours: 39912,
  },
}

/** Read once when the module loads, not during render. */
const PREVIOUS_READING = {
  reading: 36992,
  readAt: new Date(Date.now() - 90 * DAY_MS).toISOString(),
}

/** TC-14 (177:4238): the same log, opened for correction. */
const DRAFT: LogCorrectionDraft = {
  id: '00000000-0000-4000-8000-00000000c001',
  taskId: 't1',
  machineLabel: 'F2 · Cont4',
  title: 'Lubrificação dos fusos',
  fields: FIELDS,
  values: { fusos: true, oleo: true, fugas: true, zona: true, contador: 38412, lubrificante: 250 },
  notes: SUMMARY.notes,
  durationMinutes: 45,
  recordedAt: SUMMARY.recordedAt,
  hours: 38412,
  previousReading: PREVIOUS_READING,
  until: SUMMARY.correction?.until ?? null,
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
        {/* The device's queue and its counter, as in the app shell (#92). */}
        <SyncEngine personId="p1" />
        <OfflineBanner />
        <SyncBanner />
        <InstallBanner />
        <PageHeader
          overline="Quarta-feira · 21 out 2026"
          title="As minhas tarefas"
          summary="J. Ferreira · 2 atribuídas a si · acesso: Contínuos"
        />
        <MyTaskGroups tasks={tasks} group={group} selectedId={open ? 't1' : null} />
      </main>
      <RightPanel
        content={
          !open
            ? null
            : params['step'] === 'log'
              ? {
                  title: 'Registar manutenção',
                  subtitle: 'F2 · Cont4 · Lubrificação dos fusos',
                  body: (
                    <LogForm
                      taskId="t1"
                      templateVersionId="00000000-0000-4000-8000-0000000d7001"
                      model="Contínuo · Rieter"
                      fields={FIELDS}
                      previousReading={PREVIOUS_READING}
                      author={{ id: 'p1', name: 'J. Ferreira' }}
                      machineLabel="F2 · Cont4"
                      title="Lubrificação dos fusos"
                      doneHref="/dev/my-tasks?panel=task&task=t1&step=done&log={log}"
                    />
                  ),
                  footer: (
                    <LogFormFooter
                      taskId="t1"
                      backHref="/dev/my-tasks?panel=task&task=t1"
                      listHref="/dev/my-tasks"
                    />
                  ),
                }
              : params['step'] === 'correct'
                ? {
                    title: 'Corrigir registo',
                    subtitle: 'F2 · Cont4 · Lubrificação dos fusos',
                    body: (
                      <CorrectLogForm
                        draft={DRAFT}
                        doneHref="/dev/my-tasks?panel=task&task=t1&step=done&log=l1"
                      />
                    ),
                    footer: (
                      <CorrectLogFooter backHref="/dev/my-tasks?panel=task&task=t1&step=done&log=l1" />
                    ),
                  }
                : params['step'] === 'done'
                  ? {
                      title: SUMMARY.title,
                      subtitle: 'F2 · Cont4 · Concluída',
                      body: (
                        <LogDoneBody
                          log={SUMMARY}
                          correctHref="/dev/my-tasks?panel=task&task=t1&step=correct&log=l1"
                        />
                      ),
                      footer: (
                        <LogDoneFooter
                          listHref="/dev/my-tasks"
                          nextHref="/dev/my-tasks?panel=task&task=t1"
                        />
                      ),
                    }
                  : {
                      ...(await taskPanelHeading(open)),
                      body: <TaskPanelBody task={open} />,
                      footer: (
                        <TaskPanelFooter
                          task={open}
                          logHref="/dev/my-tasks?panel=task&task=t1&step=log"
                        />
                      ),
                    }
        }
      />
      <div id={PAGE_PANEL_SLOT} className="contents" />
    </div>
  )
}
