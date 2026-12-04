'use client'

import { BookOpen } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'

import { StatusBadge } from '@/components/status/status-badge'
import { Button } from '@/components/ui/button'
import { formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'

import { findMachine } from './demo-data'

/** Title and subtitle of a machine's panel, or null when the id isn't a known machine. */
export function useMachinePanelHeading(
  machineId: string | null,
): { title: string; subtitle: string } | null {
  const found = findMachine(machineId)
  if (!found) return null
  return {
    title: `${found.area.prefix} · ${found.machine.name}`,
    subtitle: `${found.sector.name} · ${found.area.name}`,
  }
}

/** Key/value line in panels (Figma Detail row 35:651): mono values for IDs, dates and hours. */
function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="flex items-start gap-3 border-b border-border-default py-2">
      <dt className="w-28 shrink-0 type-body-dense text-text-secondary">{label}</dt>
      <dd
        className={cn('min-w-0 flex-1 text-text-primary', mono ? 'type-mono' : 'type-body-dense')}
      >
        {value}
      </dd>
    </div>
  )
}

/**
 * Demo machine panel (ticket #7): health and the machine's key facts. The real panel (plans,
 * guides, history, notes) comes with the floor model in M3.
 */
export function MachinePanelBody({ machineId }: { machineId: string }) {
  const t = useTranslations('shell')
  const locale = useLocale()
  const found = findMachine(machineId)
  if (!found) return null
  const { machine, area } = found

  const next =
    machine.nextInDays === null
      ? t('next.none')
      : machine.nextInDays < 0
        ? t('next.overdue', { days: Math.abs(machine.nextInDays) })
        : t('next.inDays', { days: machine.nextInDays })

  return (
    <div className="flex flex-col gap-4">
      <div>
        <StatusBadge health={machine.health} />
      </div>
      <dl>
        <DetailRow label={t('panel.machine')} value={`${area.prefix} · ${machine.name}`} mono />
        <DetailRow label={t('panel.model')} value={machine.model} />
        <DetailRow label={t('panel.last')} value={formatShortDate(machine.lastDone, locale)} mono />
        <DetailRow
          label={t('panel.next')}
          value={
            machine.nextInHours === null
              ? next
              : `${next} · ${t('next.orHours', { hours: machine.nextInHours })}`
          }
          mono
        />
        <DetailRow label={t('panel.assignee')} value={machine.assignee?.name ?? t('unassigned')} />
      </dl>
      <p className="type-body-sm text-text-tertiary">{t('panel.demoNote')}</p>
    </div>
  )
}

/** One secondary and one primary that fills the rest (Figma Panel footer 35:675). */
export function MachinePanelFooter() {
  const t = useTranslations('shell')

  return (
    <>
      <Button variant="secondary" icon={<BookOpen />}>
        {t('panel.viewGuide')}
      </Button>
      <Button>{t('panel.logMaintenance')}</Button>
    </>
  )
}
