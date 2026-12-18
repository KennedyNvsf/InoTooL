import { ChevronRight, Factory, Pencil, Plus } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { lisbonDate, type HealthState } from '@inotool/domain'

import { EmptyState } from '@/components/states/empty-state'
import { ToneMark } from '@/components/status/tone-mark'
import { TONE_BY_HEALTH } from '@/components/status/tone'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/features/shell/page-header'
import { formatShortDate } from '@/lib/format'
import { listItemStyle } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { RestoreMachineButton } from './machine-manage'
import {
  floorTotals,
  HEALTH_ORDER,
  healthCounts,
  machineLabel,
  sectorMachines,
  type ArchivedMachine,
  type FloorArea,
  type FloorSector,
} from './types'

type Translate = Awaited<ReturnType<typeof getTranslations<'floor'>>>

const COUNT_KEY = {
  ok: 'countOk',
  due_soon: 'countDueSoon',
  overdue: 'countOverdue',
  no_plan: 'countNoPlan',
} as const satisfies Record<HealthState, string>

const BAR_CLASS: Record<HealthState, string> = {
  ok: 'bg-status-ok-dot',
  due_soon: 'bg-status-warning-dot',
  overdue: 'bg-status-danger-dot',
  no_plan: 'bg-status-neutral-dot',
}

function hrefFor(params: Record<string, string>): Route {
  return `/sectors?${new URLSearchParams(params).toString()}` as Route
}

/** The bare health shape, decorative: the words beside it carry the meaning. */
function Mark({ health }: { health: HealthState }) {
  return (
    <span aria-hidden="true" className="inline-grid size-2.5 shrink-0">
      <ToneMark tone={TONE_BY_HEALTH[health]} variant="bare" />
    </span>
  )
}

/** Health share bar and legend (Figma 161:2941 / 161:2946); nothing for a sector without machines. */
function HealthSummary({ sector, t }: { sector: FloorSector; t: Translate }) {
  const counts = healthCounts(sectorMachines(sector))
  const present = HEALTH_ORDER.filter((health) => counts[health] > 0)
  if (present.length === 0) return null
  return (
    <>
      <div aria-hidden="true" className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
        {present.map((health) => (
          <div
            key={health}
            className={cn('h-full min-w-px', BAR_CLASS[health])}
            style={{ flexGrow: counts[health], flexBasis: 0 }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {present.map((health) => (
          <li key={health} className="flex items-center gap-1.5">
            <Mark health={health} />
            <span className="type-body-sm text-text-secondary">
              {t(COUNT_KEY[health], { count: counts[health] })}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

/**
 * One area row: name, a mark per machine, and the count (Figma 161:2964). With `href` (TL-09) the
 * row opens the area's machines, the way to them on screens without the tree.
 */
function AreaRow({ area, t, href }: { area: FloorArea; t: Translate; href?: Route }) {
  const content = (
    <>
      <span className="sr-only">
        {t('areaMachines', { area: area.name, count: area.machines.length })}
      </span>
      <span aria-hidden="true" className="w-18 shrink-0 truncate type-label-sm text-text-primary">
        {area.name}
      </span>
      <span aria-hidden="true" className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
        {area.machines.length === 0 ? (
          <span className="type-body-sm text-text-tertiary">{t('areaEmpty')}</span>
        ) : (
          area.machines.map((machine) => <Mark key={machine.id} health={machine.health} />)
        )}
      </span>
      <span aria-hidden="true" className="type-mono-sm text-text-secondary">
        {area.machines.length}
      </span>
    </>
  )
  return (
    <li className="border-t border-border-default">
      {href ? (
        <Link
          href={href}
          className="flex min-h-control-lg items-center gap-2.5 rounded-sm py-2.5 transition-colors duration-(--duration-hover) ease-standard hover:bg-bg-subtle active:bg-bg-pressed desktop:min-h-0"
        >
          {content}
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-icon-default" />
        </Link>
      ) : (
        <div className="flex items-center gap-2.5 py-2.5">{content}</div>
      )}
    </li>
  )
}

function modelLine(sector: FloorSector, t: Translate) {
  return sector.models.length === 0
    ? t('noModel')
    : t('models', { count: sector.models.length, names: sector.models.join(', ') })
}

/** A sector card on TL-08 (Figma 161:2936). */
function SectorCard({ sector, t }: { sector: FloorSector; t: Translate }) {
  const machines = sectorMachines(sector).length
  return (
    <article className="flex flex-col gap-3.5 rounded-md border border-border-default bg-bg-default p-5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h2 className="min-w-0 flex-1 type-heading break-words text-text-primary">{sector.name}</h2>
        <span className="type-mono-sm whitespace-nowrap text-text-secondary">
          {t('machines', { count: machines })}
        </span>
      </div>
      <p className="type-body-sm text-text-secondary">{modelLine(sector, t)}</p>
      <HealthSummary sector={sector} t={t} />
      {sector.areas.length > 0 ? (
        <ul className="flex flex-col">
          {sector.areas.map((area) => (
            <AreaRow key={area.id} area={area} t={t} />
          ))}
        </ul>
      ) : null}
      <Button variant="ghost" asChild className="self-start">
        <Link href={hrefFor({ sector: sector.id })}>
          {t('openSector')}
          <span className="sr-only"> · {sector.name}</span>
        </Link>
      </Button>
    </article>
  )
}

/** Header actions for the Team Lead: «Adicionar área» and the one primary «Adicionar setor». */
function OverviewActions({ t, hasSectors }: { t: Translate; hasSectors: boolean }) {
  return (
    <>
      {hasSectors ? (
        <Button variant="secondary" asChild>
          <Link href={hrefFor({ edit: 'new-area' })} scroll={false}>
            {t('addArea')}
          </Link>
        </Button>
      ) : null}
      <Button asChild>
        <Link href={hrefFor({ edit: 'new-sector' })} scroll={false}>
          <Plus aria-hidden="true" className="size-4" />
          {t('addSector')}
        </Link>
      </Button>
    </>
  )
}

/** TL-08 Setores (Figma 161:2797): every sector as a card with its areas and health. */
export async function SectorsOverview({
  sectors,
  isLead,
}: {
  sectors: readonly FloorSector[]
  isLead: boolean
}) {
  const t = await getTranslations('floor')
  const totals = floorTotals(sectors)
  return (
    <>
      <PageHeader
        overline={t('overline')}
        title={t('title')}
        summary={t('summary', totals)}
        actions={isLead ? <OverviewActions t={t} hasSectors={sectors.length > 0} /> : undefined}
      />
      {sectors.length === 0 ? (
        <EmptyState
          icon={<Factory />}
          title={t('emptyFloor')}
          description={isLead ? t('emptyFloorLead') : t('emptyFloorOther')}
        />
      ) : (
        <div className="grid items-start gap-4 tablet:grid-cols-2 desktop:grid-cols-3">
          {sectors.map((sector, index) => (
            <div key={sector.id} className="animate-list-in" style={listItemStyle(index)}>
              <SectorCard sector={sector} t={t} />
            </div>
          ))}
        </div>
      )}
    </>
  )
}

function createdLine(sector: FloorSector, t: Translate, locale: 'pt' | 'en') {
  const today = lisbonDate(new Date(sector.createdAt)) === lisbonDate(new Date())
  const date = formatShortDate(sector.createdAt, locale)
  if (sector.createdBy) {
    return today
      ? t('createdToday', { name: sector.createdBy })
      : t('createdOn', { date, name: sector.createdBy })
  }
  return today ? t('createdTodayAnon') : t('createdOnAnon', { date })
}

/**
 * «Adicionar máquina» opens TL-07 on Modelos de máquina, where the panel is drawn, with this
 * sector and area chosen (#62). `from=sectors` sends the Team Lead back here: to the new
 * machine's panel after saving, or to this sector or area on Cancelar (#78).
 */
export function addMachineHref(sectorId: string, areaId: string): Route {
  const params = new URLSearchParams({
    edit: 'new-machine',
    sector: sectorId,
    area: areaId,
    from: 'sectors',
  })
  return `/settings/models?${params.toString()}` as Route
}

/** TL-09 (Figma 161:3090): one sector; the empty state until its first machine. */
export async function SectorDetail({
  sector,
  isLead,
  archived = [],
}: {
  sector: FloorSector
  isLead: boolean
  /** The Team Lead's «Máquinas arquivadas» (#80); empty for everyone else. */
  archived?: readonly ArchivedMachine[]
}) {
  const t = await getTranslations('floor')
  const locale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const machines = sectorMachines(sector).length
  const firstArea = sector.areas[0]
  const summary = [
    createdLine(sector, t, locale),
    t('areaCount', { count: sector.areas.length }),
    t('machineCount', { count: machines }),
  ].join(' · ')

  const emptyBody = !isLead
    ? t('emptySectorOther')
    : firstArea
      ? t('emptySectorBody', { area: firstArea.name })
      : t('emptySectorNoArea')

  return (
    <>
      <PageHeader
        overline={t('sectorOverline')}
        title={sector.name}
        summary={summary}
        actions={
          isLead ? (
            <>
              <Button variant="secondary" asChild>
                <Link
                  href={hrefFor({ sector: sector.id, edit: `sector:${sector.id}` })}
                  scroll={false}
                >
                  <Pencil aria-hidden="true" className="size-4" />
                  {t('editSector')}
                </Link>
              </Button>
              {/* An empty sector offers it in its empty state instead (#78). */}
              {machines > 0 && firstArea ? (
                <Button asChild>
                  <Link href={addMachineHref(sector.id, firstArea.id)}>
                    <Plus aria-hidden="true" className="size-4" />
                    {t('addMachine')}
                  </Link>
                </Button>
              ) : null}
            </>
          ) : undefined
        }
      />
      {machines === 0 ? (
        <div className="flex min-h-80 items-center justify-center rounded-md border border-dashed border-border-default">
          <EmptyState
            title={t('emptySector', { name: sector.name })}
            description={emptyBody}
            action={
              !isLead ? undefined : firstArea ? (
                <Button asChild>
                  <Link href={addMachineHref(sector.id, firstArea.id)}>
                    <Plus aria-hidden="true" className="size-4" />
                    {t('addMachine')}
                  </Link>
                </Button>
              ) : (
                <Button asChild>
                  <Link href={hrefFor({ sector: sector.id, edit: 'new-area' })} scroll={false}>
                    <Plus aria-hidden="true" className="size-4" />
                    {t('addArea')}
                  </Link>
                </Button>
              )
            }
          />
        </div>
      ) : (
        <section className="flex flex-col gap-3.5 rounded-md border border-border-default p-5">
          <h2 className="type-overline text-text-tertiary">
            {t('sectorAreas', { name: sector.name })}
          </h2>
          <HealthSummary sector={sector} t={t} />
          <ul className="flex flex-col">
            {sector.areas.map((area) => (
              <AreaRow
                key={area.id}
                area={area}
                t={t}
                href={hrefFor({ sector: sector.id, area: area.id })}
              />
            ))}
          </ul>
        </section>
      )}
      {archived.length > 0 ? (
        <section className="flex flex-col gap-3 rounded-md border border-border-default p-5">
          <h2 className="type-overline text-text-tertiary">
            {t('archivedMachines', { count: archived.length })}
          </h2>
          <ul className="flex flex-col">
            {archived.map((machine) => {
              const label = machineLabel(machine.areaCode, machine.name)
              return (
                <li
                  key={machine.id}
                  className="flex flex-wrap items-center gap-3 border-b border-border-default py-3 last:border-b-0"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="type-mono-strong text-text-primary">{label}</span>
                    <span className="type-body-sm text-text-secondary">
                      {machine.model} ·{' '}
                      {machine.archivedBy
                        ? t('archivedOnBy', {
                            date: formatShortDate(machine.archivedAt, locale),
                            name: machine.archivedBy,
                          })
                        : t('archivedOn', { date: formatShortDate(machine.archivedAt, locale) })}
                    </span>
                  </span>
                  <RestoreMachineButton id={machine.id} label={label} />
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </>
  )
}
