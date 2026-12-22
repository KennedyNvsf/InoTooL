import { Download, Plus } from 'lucide-react'
import type { Metadata, Route } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/states/empty-state'
import { Button } from '@/components/ui/button'
import { FloorPanels } from '@/features/floor/floor-panels'
import { addMachineHref, SectorDetail, SectorsOverview } from '@/features/floor/floor-views'
import { MachineManage } from '@/features/floor/machine-manage'
import {
  getArchivedMachines,
  getAreaMachines,
  getMachineDetail,
} from '@/features/floor/machine-queries'
import { getFloor } from '@/features/floor/queries'
import { isUuid, machineLabel, readFloorEdit, type FloorSector } from '@/features/floor/types'
import { getModels } from '@/features/models/queries'
import { MachineList } from '@/features/shell/machine-list'
import {
  HoursPanelBody,
  HoursPanelFooter,
  hoursPanelHeading,
  MachinePanelBody,
  MachinePanelFooter,
  machinePanelHeading,
} from '@/features/shell/machine-panel'
import { PageHeader } from '@/features/shell/page-header'
import { readPanel, withPanel } from '@/features/shell/panel-url'
import { RightPanel } from '@/features/shell/right-panel'
import { getCurrentPerson } from '@/lib/auth/current-person'

type SectorsPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

function toParams(raw: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') params.set(key, value)
  }
  return params
}

/**
 * The sector and area the URL points at. Areas are shared between sectors (Fiação 2 is in
 * Laminadores and in Contínuos), so an area needs its sector; an old link with only `?area=`
 * falls back to the first sector that has it.
 */
function resolvePlace(sectors: readonly FloorSector[], params: URLSearchParams) {
  const sectorId = params.get('sector')
  const areaId = params.get('area')
  const sector =
    sectors.find((candidate) => candidate.id === sectorId) ??
    (areaId && !sectorId
      ? sectors.find((candidate) => candidate.areas.some((area) => area.id === areaId))
      : undefined)
  const area = areaId ? sector?.areas.find((candidate) => candidate.id === areaId) : undefined
  return { sectorId, areaId, sector, area }
}

export async function generateMetadata({ searchParams }: SectorsPageProps): Promise<Metadata> {
  const params = toParams(await searchParams)
  const { sectors } = await getFloor()
  const { sector, area } = resolvePlace(sectors, params)
  if (area) return { title: area.name }
  if (sector) return { title: sector.name }
  const t = await getTranslations('floor')
  return { title: t('title') }
}

/**
 * Setores. TL-08, every sector (Figma 161:2797); TL-09, one sector (`?sector=<id>`, 161:3090);
 * with `&area=<id>`, that area's machines (Figma T-01 62:114). Everything from the database
 * (#59, #64). A machine's panel opens from the URL on any of them
 * (`panel=machine&machine=<id>`); the Team Lead's forms open with `?edit=…`.
 */
export default async function SectorsPage({ searchParams }: SectorsPageProps) {
  const me = await getCurrentPerson()
  if (!me) redirect('/sign-in')
  const isLead = me.role === 'team_lead'
  const params = toParams(await searchParams)
  const { sectors, areas } = await getFloor()
  const { sectorId, areaId, sector, area } = resolvePlace(sectors, params)
  if ((sectorId && !sector) || (areaId && !area)) notFound()

  const panel = readPanel(params)
  const edit = isLead ? readFloorEdit(params.get('edit')) : null
  const machineId =
    edit?.kind === 'machine' ? edit.id : panel?.kind === 'machine' ? panel.machineId : undefined
  const machine = machineId && isUuid(machineId) ? await getMachineDetail(machineId) : null
  // «Editar máquina» replaces the machine panel while it's open (#80).
  const editing = edit?.kind === 'machine' && machine ? machine : null
  const [models, archived] = await Promise.all([
    editing ? getModels() : Promise.resolve([]),
    isLead && sector && !area ? getArchivedMachines(sector.id) : Promise.resolve([]),
  ])
  // TC-12 is a step of the machine panel (#93): `&step=hours`, and back without it.
  const stepHref = (step: string | null) => {
    const next = new URLSearchParams(params)
    if (step) next.set('step', step)
    else next.delete('step')
    return `/sectors?${next.toString()}` as Route
  }
  const hoursStep = machine?.canRecordHours === true && params.get('step') === 'hours'

  const editHref = (id: string) => {
    const next = new URLSearchParams(params)
    next.set('edit', `machine:${id}`)
    return `/sectors?${next.toString()}` as Route
  }

  return (
    <>
      {sector && area ? (
        <AreaView
          sector={sector}
          areaId={area.id}
          params={params}
          selectedId={machine?.id ?? null}
          isLead={isLead}
        />
      ) : sector ? (
        <SectorDetail sector={sector} isLead={isLead} archived={archived} />
      ) : (
        <SectorsOverview sectors={sectors} isLead={isLead} />
      )}
      {isLead ? (
        <FloorPanels
          sectors={sectors}
          areas={areas}
          editMachine={
            editing
              ? {
                  id: editing.id,
                  name: editing.name,
                  sectorId: editing.sectorId,
                  sectorName: editing.sectorName,
                  areaId: editing.areaId,
                  templateId: editing.templateId,
                  openTasks: editing.openTasks,
                }
              : null
          }
          machineModels={models
            .filter((model) => model.sectorId === editing?.sectorId)
            .map((model) => ({ id: model.id, name: model.name }))}
        />
      ) : null}
      <RightPanel
        content={
          machine && !editing && hoursStep
            ? {
                ...(await hoursPanelHeading(machine)),
                body: <HoursPanelBody machine={machine} backHref={stepHref(null)} />,
                footer: <HoursPanelFooter />,
              }
            : machine && !editing
              ? {
                  ...machinePanelHeading(machine),
                  body: (
                    <div className="flex flex-col gap-6">
                      <MachinePanelBody machine={machine} hoursHref={stepHref('hours')} />
                      {isLead ? (
                        <MachineManage
                          machine={{
                            id: machine.id,
                            label: machineLabel(machine.areaCode, machine.name),
                            sectorId: machine.sectorId,
                            areaId: machine.areaId,
                            openTasks: machine.openTasks,
                            canDelete: machine.canDelete,
                          }}
                          editHref={editHref(machine.id)}
                        />
                      ) : null}
                    </div>
                  ),
                  footer: <MachinePanelFooter templateId={machine.templateId} />,
                }
              : null
        }
      />
    </>
  )
}

/** One area of one sector: its machines (Figma T-01 62:114). */
async function AreaView({
  sector,
  areaId,
  params,
  selectedId,
  isLead,
}: {
  sector: FloorSector
  areaId: string
  params: URLSearchParams
  selectedId: string | null
  isLead: boolean
}) {
  const t = await getTranslations('shell')
  const area = sector.areas.find((candidate) => candidate.id === areaId)
  const machines = await getAreaMachines(sector.id, areaId)
  if (!area || !machines) notFound()
  const dueSoon = machines.filter((machine) => machine.health === 'due_soon').length
  const overdue = machines.filter((machine) => machine.health === 'overdue').length

  return (
    <>
      <PageHeader
        overline={sector.name}
        title={area.name}
        summary={t('areaSummary', { machines: machines.length, dueSoon, overdue })}
        actions={
          <>
            {/* An empty area offers it in its empty state instead (#78). */}
            {isLead && machines.length > 0 ? (
              <Button variant="secondary" asChild>
                <Link href={addMachineHref(sector.id, area.id)}>
                  <Plus aria-hidden="true" />
                  {t('addMachine')}
                </Link>
              </Button>
            ) : null}
            <Button variant="secondary" icon={<Download />}>
              {t('export')}
            </Button>
            <Button icon={<Plus />}>{t('assignTask')}</Button>
          </>
        }
      />
      {machines.length === 0 ? (
        <div className="flex min-h-80 items-center justify-center rounded-md border border-dashed border-border-default">
          <EmptyState
            title={t('areaEmpty', { area: area.name })}
            description={t('areaEmptyBody')}
            action={
              isLead ? (
                <Button asChild>
                  <Link href={addMachineHref(sector.id, area.id)}>
                    <Plus aria-hidden="true" />
                    {t('addMachine')}
                  </Link>
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <MachineList
          machines={machines.map((machine) => ({ ...machine, areaCode: area.shortCode }))}
          hrefFor={(machineId) => withPanel(params, { kind: 'machine', machineId }) as Route}
          selectedId={selectedId}
        />
      )}
    </>
  )
}
