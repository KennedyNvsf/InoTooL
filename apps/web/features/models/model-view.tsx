import { Boxes, Info, Plus } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { Banner } from '@/components/states/banner'
import { EmptyState } from '@/components/states/empty-state'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tag } from '@/components/ui/tag'
import { PageHeader } from '@/features/shell/page-header'

import { FieldList } from './field-list'
import { DuplicateModelButton, ModelSwitcher } from './model-controls'
import type { MachineModel, ModelPlan } from './types'

type Translate = Awaited<ReturnType<typeof getTranslations<'models'>>>

function href(params: Record<string, string>): Route {
  return `/settings/models?${new URLSearchParams(params).toString()}` as Route
}

/** «14 máquinas · Fiação 1, Fiação 2 · 7 campos · 4 planos». */
function summary(t: Translate, model: MachineModel, locale: string) {
  const areas = [...new Set(model.machines.map((machine) => machine.areaName))]
  return t('summary', {
    machines: model.machines.length,
    areas:
      areas.length === 0
        ? 'none'
        : new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(areas),
    fields: model.fields.length,
    plans: model.plans.length,
  })
}

/** «A cada 30 dias ou 600 h». */
function planInterval(t: Translate, plan: ModelPlan) {
  const days = plan.intervalDays ? t('planDays', { count: plan.intervalDays }) : null
  const hours = plan.intervalHours ? t('planHours', { count: plan.intervalHours }) : null
  const interval = days && hours ? t('planOr', { a: days, b: hours }) : (days ?? hours ?? '')
  return t('planEvery', { interval })
}

/** TL-05 (Figma 88:1634): one machine model with its fields, plans and machines. */
export async function ModelView({
  model,
  models,
  isLead,
}: {
  model: MachineModel
  models: readonly MachineModel[]
  isLead: boolean
}) {
  const t = await getTranslations('models')
  const locale = await getLocale()

  return (
    <>
      <ModelSwitcher
        models={models.map((candidate) => ({ id: candidate.id, name: candidate.name }))}
        selectedId={model.id}
        isLead={isLead}
      />
      <PageHeader
        overline={t('overline')}
        title={model.name}
        summary={summary(t, model, locale)}
        actions={
          isLead ? (
            <>
              <DuplicateModelButton modelId={model.id} modelName={model.name} />
              <Button asChild>
                <Link href={href({ model: model.id, field: 'new' })} scroll={false}>
                  <Plus aria-hidden="true" />
                  {t('addField')}
                </Link>
              </Button>
            </>
          ) : null
        }
      />
      {isLead ? null : (
        <Banner tone="info" icon={<Info />} title={t('onlyLead')} description={t('onlyLeadBody')} />
      )}
      <Tabs defaultValue="fields" key={model.id}>
        <TabsList className="gap-4 overflow-x-auto border-b border-border-default">
          <TabsTrigger value="fields">{t('tabFields', { count: model.fields.length })}</TabsTrigger>
          <TabsTrigger value="plans">{t('tabPlans', { count: model.plans.length })}</TabsTrigger>
          <TabsTrigger value="machines">
            {t('tabMachines', { count: model.machines.length })}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="fields" className="flex flex-col gap-4 pt-5">
          <FixedFields t={t} />
          {model.fields.length === 0 ? (
            <EmptyState
              icon={<Plus />}
              title={t('noFields')}
              description={t('noFieldsBody')}
              action={
                isLead ? (
                  <Button asChild>
                    <Link href={href({ model: model.id, field: 'new' })} scroll={false}>
                      <Plus aria-hidden="true" />
                      {t('addField')}
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <FieldList
              key={`${model.id}:${String(model.version)}`}
              modelId={model.id}
              version={model.version}
              fields={model.fields}
              isLead={isLead}
            />
          )}
          <p className="type-body-sm text-text-secondary">{t('versioningNote')}</p>
        </TabsContent>
        <TabsContent value="plans" className="pt-5">
          {model.plans.length === 0 ? (
            <p className="type-body text-text-secondary">{t('noPlans')}</p>
          ) : (
            <ul className="overflow-hidden rounded-md border border-border-default bg-bg-default">
              {model.plans.map((plan) => (
                <li
                  key={plan.id}
                  className="flex min-h-14 flex-col justify-center border-b border-border-default px-4 py-2 last:border-b-0"
                >
                  <span className="type-body text-text-primary">{plan.name}</span>
                  <span className="type-body-sm text-text-secondary">{planInterval(t, plan)}</span>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
        <TabsContent value="machines" className="pt-5">
          {model.machines.length === 0 ? (
            <p className="type-body text-text-secondary">{t('noMachines')}</p>
          ) : (
            <ul className="overflow-hidden rounded-md border border-border-default bg-bg-default">
              {model.machines.map((machine) => (
                <li
                  key={machine.id}
                  className="flex min-h-control-lg items-center border-b border-border-default px-4 type-body text-text-primary last:border-b-0"
                >
                  {machine.areaCode} · {machine.name}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </>
  )
}

/** «Campos fixos: Data · Duração · Técnico · Máquina estão em todos os registos». */
function FixedFields({ t }: { t: Translate }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md bg-bg-subtle px-4 py-3">
      <span className="type-overline text-text-secondary">{t('fixedFields')}</span>
      <Tag>{t('fixedDate')}</Tag>
      <Tag>{t('fixedDuration')}</Tag>
      <Tag>{t('fixedTecnico')}</Tag>
      <Tag>{t('fixedMachine')}</Tag>
      <span className="type-body-sm text-text-secondary">{t('fixedHint')}</span>
    </div>
  )
}

/** Before the first model: the Team Lead creates one; everyone else is told who does. */
export async function NoModels({ isLead }: { isLead: boolean }) {
  const t = await getTranslations('models')
  return (
    <>
      <PageHeader title={t('title')} />
      <EmptyState
        icon={<Boxes />}
        title={t('noModels')}
        description={isLead ? t('noModelsLead') : t('noModelsOther')}
        action={
          isLead ? (
            <Button asChild>
              <Link href={'/settings/models?edit=new-model'} scroll={false}>
                <Plus aria-hidden="true" />
                {t('addModel')}
              </Link>
            </Button>
          ) : undefined
        }
      />
    </>
  )
}
