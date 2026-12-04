import { ChevronRight } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { StatusBadge } from '@/components/status/status-badge'
import { Avatar } from '@/components/ui/avatar'
import { formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { DemoArea } from './demo-data'
import { panelTriggerKey, withPanel } from './panel-url'

type MachineListProps = {
  area: DemoArea
  /** Current query, so opening a panel keeps the selected area. */
  params: URLSearchParams
  selectedId: string | null
}

/**
 * Machines of one area (Figma Machine row 20:118): health first, so the column reads as a
 * status scan; the machine ID always carries the area («F1 · Lam3»); «Próxima» shows the
 * nearer of date and hours. The whole row opens the machine's panel. Columns follow the
 * table's own width (container queries), so they also drop away when the panel narrows the
 * content: last maintenance from 512 px, next from 672 px, assignee from 896 px.
 */
export async function MachineList({ area, params, selectedId }: MachineListProps) {
  const t = await getTranslations('shell')
  const locale = await getLocale()

  return (
    <div className="@container overflow-hidden rounded-md border border-border-default">
      {/* Visual column labels; each row's link reads in full on its own. */}
      <div
        aria-hidden="true"
        className="hidden h-9 items-center gap-4 border-b border-border-default bg-bg-subtle px-4 type-label-xs text-text-secondary @lg:flex"
      >
        <span className="w-28">{t('columns.health')}</span>
        <span className="min-w-0 flex-1 @4xl:w-50 @4xl:flex-none">{t('columns.machine')}</span>
        <span className="w-30">{t('columns.last')}</span>
        <span className="hidden w-40 @2xl:block">{t('columns.next')}</span>
        <span className="hidden flex-1 @4xl:block">{t('columns.assignee')}</span>
        <span className="w-4" />
      </div>
      <ul>
        {area.machines.map((machine) => {
          const selected = machine.id === selectedId
          const label = `${area.prefix} · ${machine.name}`
          return (
            <li key={machine.id} className="border-b border-border-default last:border-b-0">
              <Link
                href={withPanel(params, { kind: 'machine', machineId: machine.id }) as Route}
                scroll={false}
                aria-current={selected ? 'true' : undefined}
                data-panel-trigger={panelTriggerKey({ kind: 'machine', machineId: machine.id })}
                className={cn(
                  'flex min-h-14 items-center gap-4 px-4 py-3 transition-colors duration-(--duration-hover) ease-standard',
                  selected ? 'bg-bg-selected' : 'bg-bg-default hover:bg-bg-subtle',
                )}
              >
                <span className="flex w-28 shrink-0">
                  <StatusBadge health={machine.health} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 @4xl:w-50 @4xl:flex-none">
                  <span
                    className={cn(
                      'truncate type-mono-strong',
                      selected ? 'text-text-brand' : 'text-text-primary',
                    )}
                  >
                    {label}
                  </span>
                  <span className="truncate type-body-sm text-text-secondary">{machine.model}</span>
                </span>
                <span className="hidden w-30 shrink-0 type-mono text-text-primary @lg:block">
                  {formatShortDate(machine.lastDone, locale)}
                </span>
                <span className="hidden w-40 shrink-0 flex-col gap-0.5 @2xl:flex">
                  <span className="type-mono text-text-primary">
                    {nextLong(t, machine.nextInDays)}
                  </span>
                  {machine.nextInHours !== null ? (
                    <span
                      className={cn(
                        'type-mono-sm',
                        selected ? 'text-text-secondary' : 'text-text-tertiary',
                      )}
                    >
                      {t('next.orHours', { hours: machine.nextInHours })}
                    </span>
                  ) : null}
                </span>
                <span className="hidden min-w-0 flex-1 items-center gap-2 @4xl:flex">
                  {machine.assignee ? (
                    <>
                      <Avatar initials={machine.assignee.initials} size="sm" />
                      <span className="truncate type-body-dense text-text-primary">
                        {machine.assignee.name}
                      </span>
                    </>
                  ) : (
                    <span className="type-body-dense text-text-tertiary">{t('unassigned')}</span>
                  )}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-icon-default" />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

type ShellTranslator = Awaited<ReturnType<typeof getTranslations<'shell'>>>

export function nextLong(t: ShellTranslator, days: number | null): string {
  if (days === null) return t('next.none')
  if (days < 0) return t('next.overdue', { days: Math.abs(days) })
  return t('next.inDays', { days })
}
