'use client'

import { ChevronDown } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { Route } from 'next'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'

import { daysUntil } from '@inotool/domain'

import { HealthMark } from '@/components/status/status-badge'
import type { FloorMachine, FloorSector } from '@/features/floor/types'
import { sectorMachines } from '@/features/floor/types'
import { duration, ease, reducedMotionTransition, seconds } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { panelTriggerKey, readPanel, withPanel } from './panel-url'

/**
 * Sidebar tree (Figma Tree item 19:100): Sector → Working area → Machine, desktop only
 * (1280 px and up), from the database (#64). «Todos os setores» opens the overview. On sectors
 * and areas the name opens that view and the chevron only folds (#53, #77). Branches start
 * closed; the path to what the URL shows (sector, area, machine) opens and stays in step as the
 * URL changes (#77). A machine shows its health mark and the days to its next maintenance, and
 * opens its panel. Indents of 24 and 44 px are the drawn values.
 */
export function MachineTree({
  sectors,
  basePath = '',
}: {
  sectors: readonly FloorSector[]
  /** Where the tree's links go: the current page (Setores) by default, `/sectors` from elsewhere. */
  basePath?: string
}) {
  const t = useTranslations('shell')
  const params = useSearchParams()
  const panel = readPanel(params)
  const selected = findMachine(sectors, panel?.kind === 'machine' ? panel.machineId : undefined)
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
        <li>
          <Link
            href="/sectors"
            scroll={false}
            aria-current={!currentSector ? 'page' : undefined}
            className={cn(
              rowClasses,
              'pl-2 type-label-sm',
              !currentSector
                ? 'bg-bg-selected text-text-brand'
                : 'text-text-primary hover:bg-bg-muted',
            )}
          >
            <span className="min-w-0 flex-1 truncate">{t('allSectors')}</span>
          </Link>
        </li>
        {sectors.map((sector) => {
          const inSector = currentSector === sector.id || selected?.sectorId === sector.id
          return (
            <Branch
              key={sector.id}
              label={sector.name}
              toggleLabel={t('toggleSector', { name: sector.name })}
              count={sectorMachines(sector).length}
              level="sector"
              active={inSector}
              href={`${basePath}?${new URLSearchParams({ sector: sector.id }).toString()}`}
              current={currentSector === sector.id && !currentArea}
            >
              {sector.areas.map((area) => {
                const inArea =
                  (currentSector === sector.id && currentArea === area.id) ||
                  (selected?.sectorId === sector.id && selected.areaId === area.id)
                return (
                  <Branch
                    key={area.id}
                    label={area.name}
                    toggleLabel={t('toggleArea', { name: area.name })}
                    count={area.machines.length}
                    level="area"
                    active={inArea}
                    href={`${basePath}?${new URLSearchParams({ sector: sector.id, area: area.id }).toString()}`}
                    current={currentSector === sector.id && currentArea === area.id}
                  >
                    {area.machines.map((machine) => (
                      <MachineLeaf
                        key={machine.id}
                        machine={machine}
                        href={`${basePath}${withPanel(areaParams(sector.id, area.id), {
                          kind: 'machine',
                          machineId: machine.id,
                        })}`}
                        selected={selected?.machine.id === machine.id}
                      />
                    ))}
                  </Branch>
                )
              })}
            </Branch>
          )
        })}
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
  toggleLabel,
  count,
  level,
  active,
  href,
  current,
  children,
}: {
  label: string
  /** Accessible name of the chevron, which only folds. */
  toggleLabel: string
  count: number
  level: 'sector' | 'area'
  /** On the path to what the URL shows: opens when it becomes so (#77). */
  active: boolean
  /** The name opens this sector or area in the middle view. */
  href: string
  current: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(active)
  const reduceMotion = useReducedMotion()
  // Follow the URL: when this branch comes onto the selected path, open it. Adjusting state
  // during render (not in an effect) avoids a closed frame; a manual fold stays until the path
  // changes again.
  const [wasActive, setWasActive] = useState(active)
  if (active !== wasActive) {
    setWasActive(active)
    if (active) setOpen(true)
  }

  // On the current (bg/selected) row tertiary drops below 4.5:1, so it steps up (TD-014).
  const countLabel = (
    <span className={cn('type-mono-sm', current ? 'text-text-secondary' : 'text-text-tertiary')}>
      {count}
    </span>
  )

  return (
    <li>
      <div className={cn(rowClasses, 'gap-0 pr-0', level === 'sector' ? 'pl-0' : 'pl-4')}>
        <button
          type="button"
          aria-expanded={open}
          aria-label={toggleLabel}
          onClick={() => {
            setOpen((value) => !value)
          }}
          className="flex size-control-sm shrink-0 items-center justify-center rounded-sm hover:bg-bg-muted"
        >
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'size-4 shrink-0 text-icon-default transition-transform duration-(--duration-micro) ease-out motion-reduce:transition-none',
              !open && '-rotate-90',
            )}
          />
        </button>
        <Link
          href={href as Route}
          scroll={false}
          aria-current={current ? 'page' : undefined}
          onClick={() => {
            setOpen(true)
          }}
          className={cn(
            'flex h-full min-w-0 flex-1 items-center gap-2 rounded-sm pr-2 pl-1',
            level === 'sector' ? 'type-label-sm' : 'type-body-dense',
            current ? 'bg-bg-selected text-text-brand' : 'text-text-primary hover:bg-bg-muted',
          )}
        >
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {countLabel}
        </Link>
      </div>
      {/* Folding grows and shrinks the branch (brief §13); branches open on load don't animate.
          Reduced motion: opacity only. */}
      <AnimatePresence initial={false}>
        {open ? (
          <motion.ul
            key="children"
            initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={
              reduceMotion
                ? { opacity: 1, transition: reducedMotionTransition }
                : {
                    height: 'auto',
                    opacity: 1,
                    transition: { duration: seconds(duration.micro), ease: ease.out },
                  }
            }
            exit={
              reduceMotion
                ? { opacity: 0, transition: reducedMotionTransition }
                : {
                    height: 0,
                    opacity: 0,
                    transition: { duration: seconds(duration.popoverExit), ease: ease.out },
                  }
            }
            className="flex flex-col gap-0.5 overflow-hidden pt-0.5"
          >
            {children}
          </motion.ul>
        ) : null}
      </AnimatePresence>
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
