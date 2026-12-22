import { BookOpen, Gauge } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { daysUntil } from '@inotool/domain'

import { StatusBadge } from '@/components/status/status-badge'
import { Button } from '@/components/ui/button'
import { DetailRow } from '@/components/ui/detail-row'
import {
  machineLabel,
  planHealth,
  type MachineDetail,
  type MachinePlan,
} from '@/features/floor/types'
import { formatHours, formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'

import { HOURS_FORM_ID, RecordHoursForm, type HoursPlan } from './record-hours-form'

type Translate = Awaited<ReturnType<typeof getTranslations<'shell'>>>
type AppLocale = 'pt' | 'en'

/** Title and subtitle of a machine's panel: «F1 · Lam3», «Laminadores · Fiação 1». */
export function machinePanelHeading(machine: MachineDetail): { title: string; subtitle: string } {
  return {
    title: machineLabel(machine.areaCode, machine.name),
    subtitle: `${machine.sectorName} · ${machine.areaName}`,
  }
}

function whenLabel(t: Translate, dueAt: string, now: Date): string {
  const days = daysUntil(new Date(dueAt), now)
  if (days < 0) return t('next.overdue', { days: Math.abs(days) })
  if (days === 0) return t('next.today')
  return t('next.inDays', { days })
}

/** «A cada 90 dias ou 1500 h». */
function planInterval(t: Translate, plan: MachinePlan, locale: AppLocale): string {
  const days = plan.intervalDays ? t('panel.planDays', { count: plan.intervalDays }) : null
  const hours = plan.intervalHours
    ? t('panel.planHours', { hours: formatHours(plan.intervalHours, locale) })
    : null
  const interval = days && hours ? t('panel.planOr', { a: days, b: hours }) : (days ?? hours ?? '')
  return t('panel.planEvery', { interval })
}

/** «21/10/2026 · em 2 dias», or the hours left when the plan is by hours only. */
function planDue(
  t: Translate,
  plan: MachinePlan,
  machine: MachineDetail,
  locale: AppLocale,
  now: Date,
): string {
  const task = plan.task
  if (!task) return t('panel.planNoTask')
  if (task.dueAt) return `${formatShortDate(task.dueAt, locale)} · ${whenLabel(t, task.dueAt, now)}`
  if (task.dueHours !== null && machine.currentHours) {
    const left = task.dueHours - machine.currentHours.reading
    return left >= 0
      ? t('next.hoursLeft', { hours: formatHours(left, locale) })
      : t('next.hoursOver', { hours: formatHours(-left, locale) })
  }
  return t('next.none')
}

const BAR_CLASS = {
  ok: 'bg-status-ok-dot',
  due_soon: 'bg-status-warning-dot',
  overdue: 'bg-status-danger-dot',
  no_plan: 'bg-status-neutral-dot',
} as const

/** One plan (Figma TL-02 «Planos de manutenção» row): name, interval, bar, due, status. */
function PlanRow({
  plan,
  machine,
  t,
  locale,
  now,
}: {
  plan: MachinePlan
  machine: MachineDetail
  t: Translate
  locale: AppLocale
  now: Date
}) {
  const health = planHealth(plan.task)
  const progress = plan.task?.progress ?? null
  return (
    <li className="flex flex-col gap-2 border-b border-border-default py-3 last:border-b-0">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="type-body text-text-primary">{plan.name}</span>
          <span className="type-body-sm text-text-secondary">{planInterval(t, plan, locale)}</span>
        </div>
        {plan.task ? <StatusBadge health={health} /> : null}
      </div>
      {progress !== null ? (
        <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-bg-muted">
          <div
            className={cn('h-full rounded-full', BAR_CLASS[health])}
            style={{ width: `${String(Math.round(progress * 100))}%` }}
          />
        </div>
      ) : null}
      {machine.tasksVisible ? (
        <span className="type-mono-sm text-text-secondary">
          {planDue(t, plan, machine, locale, now)}
        </span>
      ) : null}
    </li>
  )
}

/**
 * The machine panel (#64; Figma TL-02 41:907 «Detalhes» and «Planos de manutenção»): health and
 * the next deadline, the machine's facts, each plan with its open deadline, and «Registar horas»
 * (TC-12, a step of this panel) for people who may record hours. Server-rendered.
 */
export async function MachinePanelBody({
  machine,
  hoursHref,
}: {
  machine: MachineDetail
  /** TC-12, the panel's «Registar horas» step (#93). */
  hoursHref?: Route
}) {
  const t = await getTranslations('shell')
  const locale: AppLocale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const now = new Date()
  const assignee =
    machine.assignee.kind === 'person'
      ? machine.assignee.name
      : machine.assignee.kind === 'hidden'
        ? t('assignedHidden')
        : t('unassigned')

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <StatusBadge health={machine.health} />
        {machine.nextDueAt ? (
          <span className="type-mono-sm text-text-secondary">
            {t('panel.nextLine', {
              date: formatShortDate(machine.nextDueAt, locale),
              when: whenLabel(t, machine.nextDueAt, now),
            })}
          </span>
        ) : null}
      </div>

      <section className="flex flex-col">
        <h3 className="pb-1 type-overline text-text-tertiary">{t('panel.details')}</h3>
        <dl>
          <DetailRow
            label={t('panel.machine')}
            value={machineLabel(machine.areaCode, machine.name)}
            mono
          />
          <DetailRow label={t('panel.model')} value={machine.model} />
          <DetailRow
            label={t('panel.hours')}
            value={
              machine.currentHours
                ? t('panel.hoursRead', {
                    hours: formatHours(machine.currentHours.reading, locale),
                    date: formatShortDate(machine.currentHours.readAt, locale),
                  })
                : t('panel.noHours')
            }
            mono
          />
          {machine.tasksVisible ? (
            <>
              <DetailRow label={t('panel.assignee')} value={assignee} />
              <DetailRow
                label={t('panel.last')}
                value={
                  machine.lastDoneAt ? formatShortDate(machine.lastDoneAt, locale) : t('next.none')
                }
                mono
              />
            </>
          ) : null}
        </dl>
      </section>

      <section className="flex flex-col">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 pb-1">
          <h3 className="type-overline text-text-tertiary">{t('panel.plans')}</h3>
          {machine.plans.length > 1 ? (
            <span className="type-body-sm text-text-secondary">{t('panel.plansNote')}</span>
          ) : null}
        </div>
        {machine.plans.length === 0 ? (
          <p className="type-body-sm text-text-secondary">{t('panel.noPlans')}</p>
        ) : (
          <ul>
            {machine.plans.map((plan) => (
              <PlanRow
                key={plan.id}
                plan={plan}
                machine={machine}
                t={t}
                locale={locale}
                now={now}
              />
            ))}
          </ul>
        )}
        {machine.tasksVisible ? null : (
          <p className="pt-2 type-body-sm text-text-secondary">{t('panel.plansHidden')}</p>
        )}
      </section>

      {machine.canRecordHours && hoursHref ? (
        <Button variant="secondary" asChild className="self-start">
          <Link href={hoursHref} scroll={false}>
            <Gauge aria-hidden="true" />
            {t('panel.recordHours')}
          </Link>
        </Button>
      ) : null}
    </div>
  )
}

/**
 * One secondary and one primary that fills the rest (Figma Panel footer 35:675). «Ver guia»
 * opens Guias on the machine's model (#63); logging maintenance arrives with the técnico screens
 * (M4) and keeps its place.
 */
export async function MachinePanelFooter({ templateId }: { templateId: string }) {
  const t = await getTranslations('shell')

  return (
    <>
      <Button variant="secondary" asChild>
        <Link href={`/guides?model=${templateId}` as Route}>
          <BookOpen aria-hidden="true" />
          {t('panel.viewGuide')}
        </Link>
      </Button>
      <Button>{t('panel.logMaintenance')}</Button>
    </>
  )
}

/** TC-12's heading: «Registar horas», the machine and its model. */
export async function hoursPanelHeading(
  machine: MachineDetail,
): Promise<{ title: string; subtitle: string }> {
  const t = await getTranslations('shell')
  return {
    title: t('panel.recordHours'),
    subtitle: `${machineLabel(machine.areaCode, machine.name)} · ${machine.model}`,
  }
}

/** TC-12 (#93): the reading form, with the machine's hour-based plans and their open deadline. */
export function HoursPanelBody({ machine, backHref }: { machine: MachineDetail; backHref: Route }) {
  const plans: HoursPlan[] = machine.tasksVisible
    ? machine.plans.flatMap((plan) =>
        plan.intervalHours !== null && plan.task !== null && plan.task.dueHours !== null
          ? [{ id: plan.id, name: plan.name, dueHours: plan.task.dueHours }]
          : [],
      )
    : []
  return (
    <RecordHoursForm
      key={machine.currentHours?.readAt ?? 'none'}
      machineId={machine.id}
      lastReading={machine.currentHours}
      plans={plans}
      backHref={backHref}
    />
  )
}

/** «Guardar leitura» fills the action bar and submits the form in the body. */
export async function HoursPanelFooter() {
  const t = await getTranslations('shell')
  return (
    <Button type="submit" form={HOURS_FORM_ID}>
      {t('panel.saveReading')}
    </Button>
  )
}
