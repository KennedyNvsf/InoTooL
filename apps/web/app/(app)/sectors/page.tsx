import { Download, Plus } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { Button } from '@/components/ui/button'
import { FloorPanels } from '@/features/floor/floor-panels'
import { SectorDetail, SectorsOverview } from '@/features/floor/floor-views'
import { getFloor } from '@/features/floor/queries'
import { findArea } from '@/features/shell/demo-data'
import { MachineList } from '@/features/shell/machine-list'
import { PageHeader } from '@/features/shell/page-header'
import { readPanel } from '@/features/shell/panel-url'
import { getCurrentPerson } from '@/lib/auth/current-person'

type SectorsPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

function toParams(raw: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') params.set(key, value)
  }
  return params
}

export async function generateMetadata({ searchParams }: SectorsPageProps): Promise<Metadata> {
  const params = toParams(await searchParams)
  if (params.has('area')) {
    const { area } = findArea(params.get('area') ?? undefined)
    return { title: area.name }
  }
  const sectorId = params.get('sector')
  if (sectorId) {
    const { sectors } = await getFloor()
    const sector = sectors.find((candidate) => candidate.id === sectorId)
    if (sector) return { title: sector.name }
  }
  const t = await getTranslations('floor')
  return { title: t('title') }
}

/**
 * Setores (#59). With no area: TL-08, every sector (Figma 161:2797), or TL-09, one sector
 * (`?sector=<id>`, Figma 161:3090), from the database, with the Team Lead's forms in the panel
 * (`?edit=…`). With `?area=`: the working area's machines (Figma T-01 62:4), still static demo
 * data until #64 puts machines and their panel on real data.
 */
export default async function SectorsPage({ searchParams }: SectorsPageProps) {
  const params = toParams(await searchParams)
  if (!params.has('area')) return <Floor params={params} />
  const t = await getTranslations('shell')
  const { sector, area } = findArea(params.get('area') ?? undefined)
  const panel = readPanel(params)
  const dueSoon = area.machines.filter((machine) => machine.health === 'due_soon').length
  const overdue = area.machines.filter((machine) => machine.health === 'overdue').length

  return (
    <>
      <PageHeader
        overline={sector.name}
        title={area.name}
        summary={t('areaSummary', { machines: area.machines.length, dueSoon, overdue })}
        actions={
          <>
            <Button variant="secondary" icon={<Download />}>
              {t('export')}
            </Button>
            <Button icon={<Plus />}>{t('assignTask')}</Button>
          </>
        }
      />
      <MachineList area={area} params={params} selectedId={panel?.machineId ?? null} />
    </>
  )
}

async function Floor({ params }: { params: URLSearchParams }) {
  const me = await getCurrentPerson()
  if (!me) redirect('/sign-in')
  const isLead = me.role === 'team_lead'
  const { sectors, areas } = await getFloor()
  const sectorId = params.get('sector')
  const sector = sectorId ? sectors.find((candidate) => candidate.id === sectorId) : undefined
  if (sectorId && !sector) notFound()

  return (
    <>
      {sector ? (
        <SectorDetail sector={sector} isLead={isLead} />
      ) : (
        <SectorsOverview sectors={sectors} isLead={isLead} />
      )}
      {isLead ? <FloorPanels sectors={sectors} areas={areas} /> : null}
    </>
  )
}
