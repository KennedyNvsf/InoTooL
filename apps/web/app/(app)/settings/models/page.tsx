import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { getFloorNav } from '@/features/floor/queries'
import { getModelMachines } from '@/features/floor/machine-queries'
import { ModelPanels } from '@/features/models/model-panels'
import { ModelView, NoModels } from '@/features/models/model-view'
import { getModels, getSectorOptions } from '@/features/models/queries'
import { readModelTab } from '@/features/models/types'
import { getCurrentPerson } from '@/lib/auth/current-person'

type ModelsPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

function readParam(raw: Record<string, string | string[] | undefined>, key: string) {
  const value = raw[key]
  return typeof value === 'string' ? value : null
}

export async function generateMetadata({ searchParams }: ModelsPageProps): Promise<Metadata> {
  const modelId = readParam(await searchParams, 'model')
  const models = await getModels()
  const model = models.find((candidate) => candidate.id === modelId) ?? models[0]
  if (model) return { title: model.name }
  const t = await getTranslations('models')
  return { title: t('title') }
}

/**
 * Definições › Modelos de máquina (#60). TL-05 (Figma 88:1634): the selected model (`?model=`)
 * with its log fields, plans and machines; the Team Lead edits a field in the right panel
 * (`?field=<id> | new`) and TL-11 (175:4996) confirms a removal. TL-06 (155:2007): the plans,
 * edited in the panel (`?tab=plans&plan=<id> | new`); TL-12 (175:5067) confirms a removal (#61). TL-07 (155:2785): the model's
 * machines (`?tab=machines`) and «Adicionar máquina» (`?edit=new-machine`, #62). Everyone active may
 * look; only the Team Lead sees the actions and panels.
 */
export default async function ModelsPage({ searchParams }: ModelsPageProps) {
  const me = await getCurrentPerson()
  if (!me) redirect('/sign-in')
  const isLead = me.role === 'team_lead'
  const raw = await searchParams
  const [models, sectors, floor] = await Promise.all([
    getModels(),
    isLead ? getSectorOptions() : Promise.resolve([]),
    isLead ? getFloorNav() : Promise.resolve([]),
  ])
  const modelId = readParam(raw, 'model')
  const model = models.find((candidate) => candidate.id === modelId) ?? models[0]
  const tab = readModelTab({
    tab: readParam(raw, 'tab'),
    plan: readParam(raw, 'plan'),
    field: readParam(raw, 'field'),
  })
  const machines = model && tab === 'machines' ? await getModelMachines(model.id) : []

  return (
    <>
      {model ? (
        <ModelView model={model} models={models} isLead={isLead} tab={tab} machines={machines} />
      ) : (
        <NoModels isLead={isLead} />
      )}
      {isLead ? (
        <ModelPanels model={model ?? null} models={models} sectors={sectors} floor={floor} />
      ) : null}
    </>
  )
}
