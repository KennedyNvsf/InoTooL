'use client'

import { ChevronDown } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'

import { daysUntil } from '@inotool/domain'

import { HealthMark } from '@/components/status/status-badge'
import type { FloorMachine, FloorSector } from '@/features/floor/types'
import { sectorMachines } from '@/features/floor/types'
import { cn } from '@/lib/utils'

import { panelTriggerKey, readPanel, withPanel } from './panel-url'

/**
 * Sidebar tree (Figma Tree item 19:100): Sector → Working area → Machine, desktop only
 * (1280 px and up), from the database (#64): a sector or area added on Setores shows here on
 * the next render. Sectors and areas start closed and fold open on click, with a count; only
 * the path to a machine selected through the URL starts open (#50). A machine shows its health
 * mark and the days to its next maintenance, and opens its panel. The area code is implied by
 * the tree, so machines show only their name here. Indents of 24 and 44 px are the drawn values.
 */
export function MachineTree({ sectors }: { sectors: readonly FloorSector[] }) {
  const t = useTranslations('shell')
  const params = useSearchParams()
  const panel = readPanel(params)
  const selected = findMachine(sectors, panel?.machineId)
  const currentSector = params.get('sector')
  const currentArea = params.get('area')

  /** The middle view follows the URL's sector and area (#53): a machine link moves it there. */
  const areaParams = (sectorId: string, areaId: string) => {
    const next = new URLSearchParams(params)
    next.set('sector', sectorId)
    next.set('area', areaId)
    next.delete('edit')
    return next
  }

  return (
    <nav
      aria-label={t('machinesNav')}
      className="hidden w-sidebar shrink-0 overflow-y-auto border-r border-border-default px-2 py-4 desktop:block"
    >
      <ul className="flex flex-col gap-0.5">
        {sectors.map((sector) => (
          <Branch
            key={sector.id}
            label={sector.name}
            count={sectorMachines(sector).length}
            level="sector"
            defaultOpen={selected?.sectorId === sector.id}
          >
            {sector.areas.map((area) => (
              <Branch
                key={area.id}
                label={area.name}
                count={area.machines.length}
                level="area"
                defaultOpen={selected?.sectorId === sector.id && selected.areaId === area.id}
                href={`?${new URLSearchParams({ sector: sector.id, area: area.id }).toString()}`}
                current={currentSector === sector.id && currentArea === area.id}
              >
                {area.machines.map((machine) => (
                  <MachineLeaf
                    key={machine.id}
                    machine={machine}
                    href={withPanel(areaParams(sector.id, area.id), {
                      kind: 'machine',
                      machineId: machine.id,
                    })}
                    selected={selected?.machine.id === machine.id}
                  />
                ))}
              </Branch>
            ))}
          </Branch>
        ))}
      </ul>
    </nav>
  )
}

function findMachine(sectors: readonly FloorSector[], machineId: string | undefined) {
  for (const sector of sectors) {
    for (const area of sector.areas) {
      const machine = area.machines.find((candidate) => candidate.id === machineId)
      if (machine) return { sectorId: sector.id, areaId: area.id, machine }
    }
  }
  return null
}

const rowClasses =
  'flex h-control-sm w-full items-center gap-2 rounded-sm pr-2 text-left transition-colors duration-(--duration-hover) ease-standard'

function Branch({
  label,
  count,
  level,
  defaultOpen,
  href,
  current = false,
  children,
}: {
  label: string
  count: number
  level: 'sector' | 'area'
  /** Closed unless it holds the machine selected in the URL. */
  defaultOpen: boolean
  /** Areas: the name shows that area in the middle view; the chevron only folds (#53). */
  href?: string
  current?: boolean
  children: ReactNode
}) {
  const t = useTranslations('shell')
  const [open, setOpen] = useState(defaultOpen)
  const chevron = (
    <ChevronDown
      aria-hidden="true"
      className={cn('size-4 shrink-0 text-icon-default', !open && '-rotate-90')}
    />
  )
  // On the current (bg/selected) row tertiary drops below 4.5:1, so it steps up (TD-014).
  const countLabel = (
    <span className={cn('type-mono-sm', current ? 'text-text-secondary' : 'text-text-tertiary')}>
      {count}
    </span>
  )

  return (
    <li>
      {href ? (
        <div className={cn(rowClasses, 'gap-0 pr-0 pl-4')}>
          <button
            type="button"
            aria-expanded={open}
            aria-label={t('toggleArea', { name: label })}
            onClick={() => {
              setOpen((value) => !value)
            }}
            className="flex size-control-sm shrink-0 items-center justify-center rounded-sm hover:bg-bg-muted"
          >
            {chevron}
          </button>
          <Link
            href={href as Route}
            scroll={false}
            aria-current={current ? 'page' : undefined}
            onClick={() => {
              setOpen(true)
            }}
            className={cn(
              'flex h-full min-w-0 flex-1 items-center gap-2 rounded-sm pr-2 pl-1 type-body-dense',
              current ? 'bg-bg-selected text-text-brand' : 'text-text-primary hover:bg-bg-muted',
            )}
          >
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {countLabel}
          </Link>
        </div>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            setOpen((value) => !value)
          }}
          className={cn(
            rowClasses,
            level === 'sector' ? 'pl-2 type-label-sm' : 'pl-6 type-body-dense',
            'text-text-primary hover:bg-bg-muted',
          )}
        >
          {chevron}
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {countLabel}
        </button>
      )}
      {open ? <ul className="flex flex-col gap-0.5 pt-0.5">{children}</ul> : null}
    </li>
  )
}

function MachineLeaf({
  machine,
  href,
  selected,
}: {
  machine: FloorMachine
  href: string
  selected: boolean
}) {
  const t = useTranslations('shell.next')

  return (
    <li>
      <Link
        href={href as Route}
        scroll={false}
        aria-current={selected ? 'true' : undefined}
        data-panel-trigger={panelTriggerKey({ kind: 'machine', machineId: machine.id })}
        className={cn(
          rowClasses,
          'pl-11',
          selected ? 'bg-bg-selected text-text-brand' : 'text-text-primary hover:bg-bg-muted',
        )}
      >
        <HealthMark health={machine.health} />
        <span className="min-w-0 flex-1 truncate type-mono">{machine.name}</span>
        {/* On the selected (bg/selected) row tertiary drops below 4.5:1, so it steps up (TD-014). */}
        <span
          className={cn(
            'type-mono-sm whitespace-nowrap',
            selected ? 'text-text-secondary' : 'text-text-tertiary',
          )}
        >
          {nextShort(t, machine.nextDueAt)}
        </span>
      </Link>
    </li>
  )
}

type NextTranslator = (
  key: 'short' | 'shortToday' | 'overdueShort' | 'none',
  values?: { days: number },
) => string

/** «em 3 d», «hoje», «2 d atraso», «—»: the nearest day-based deadline, in Lisbon days. */
export function nextShort(t: NextTranslator, nextDueAt: string | null, now = new Date()): string {
  if (!nextDueAt) return t('none')
  const days = daysUntil(new Date(nextDueAt), now)
  if (days < 0) return t('overdueShort', { days: Math.abs(days) })
  if (days === 0) return t('shortToday')
  return t('short', { days })
}
