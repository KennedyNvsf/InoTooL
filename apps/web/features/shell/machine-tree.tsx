'use client'

import { ChevronDown } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'

import { HealthMark } from '@/components/status/status-badge'
import { cn } from '@/lib/utils'

import { DEMO_SECTORS, findMachine, machineCount, type DemoMachine } from './demo-data'
import { panelTriggerKey, readPanel, withPanel } from './panel-url'

/**
 * Sidebar tree (Figma Tree item 19:100): Sector → Working area → Machine, desktop only
 * (1280 px and up). Sectors and areas start closed and fold open on click, with a count; only
 * the path to a machine selected through the URL starts open (#50). A machine shows
 * its health mark and the time to its next maintenance, and opens its panel. The area prefix
 * is implied by the tree, so machines show only their name here. Indents of 24 and 44 px are
 * the drawn values.
 */
export function MachineTree() {
  const t = useTranslations('shell')
  const params = useSearchParams()
  const panel = readPanel(params)
  const selected = findMachine(panel?.machineId)

  return (
    <nav
      aria-label={t('machinesNav')}
      className="hidden w-sidebar shrink-0 overflow-y-auto border-r border-border-default px-2 py-4 desktop:block"
    >
      <ul className="flex flex-col gap-0.5">
        {DEMO_SECTORS.map((sector) => (
          <Branch
            key={sector.id}
            label={sector.name}
            count={machineCount(sector)}
            level="sector"
            defaultOpen={selected?.sector.id === sector.id}
          >
            {sector.areas.map((area) => (
              <Branch
                key={area.id}
                label={area.name}
                count={area.machines.length}
                level="area"
                defaultOpen={selected?.area.id === area.id}
              >
                {area.machines.map((machine) => (
                  <MachineLeaf
                    key={machine.id}
                    machine={machine}
                    href={withPanel(params, { kind: 'machine', machineId: machine.id })}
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

const rowClasses =
  'flex h-control-sm w-full items-center gap-2 rounded-sm pr-2 text-left transition-colors duration-(--duration-hover) ease-standard'

function Branch({
  label,
  count,
  level,
  defaultOpen,
  children,
}: {
  label: string
  count: number
  level: 'sector' | 'area'
  /** Closed unless it holds the machine selected in the URL. */
  defaultOpen: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <li>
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
        <ChevronDown
          aria-hidden="true"
          className={cn('size-4 shrink-0 text-icon-default', !open && '-rotate-90')}
        />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="type-mono-sm text-text-tertiary">{count}</span>
      </button>
      {open ? <ul className="flex flex-col gap-0.5 pt-0.5">{children}</ul> : null}
    </li>
  )
}

function MachineLeaf({
  machine,
  href,
  selected,
}: {
  machine: DemoMachine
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
          {nextShort(t, machine)}
        </span>
      </Link>
    </li>
  )
}

type NextTranslator = (key: 'short' | 'overdueShort' | 'none', values?: { days: number }) => string

export function nextShort(t: NextTranslator, machine: DemoMachine): string {
  if (machine.nextInDays === null) return t('none')
  if (machine.nextInDays < 0) return t('overdueShort', { days: Math.abs(machine.nextInDays) })
  return t('short', { days: machine.nextInDays })
}
