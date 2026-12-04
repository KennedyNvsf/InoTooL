import { Download, Plus } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

import { Button } from '@/components/ui/button'
import { findArea } from '@/features/shell/demo-data'
import { MachineList } from '@/features/shell/machine-list'
import { PageHeader } from '@/features/shell/page-header'
import { readPanel } from '@/features/shell/panel-url'

type SectorsPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

function toParams(raw: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') params.set(key, value)
  }
  return params
}

export async function generateMetadata({ searchParams }: SectorsPageProps): Promise<Metadata> {
  const { area } = findArea(toParams(await searchParams).get('area') ?? undefined)
  return { title: area.name }
}

/**
 * A working area (Figma T-01 62:4): page header with real counts and one primary action, then
 * its machines. The selected area and the open machine panel live in the URL. Static demo
 * data until the floor model (M3).
 */
export default async function SectorsPage({ searchParams }: SectorsPageProps) {
  const params = toParams(await searchParams)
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
