import { Boxes, Calendar, Clock, Factory, Gauge, Info, Plus } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { Banner } from '@/components/states/banner'
import { EmptyState } from '@/components/states/empty-state'
import { Button } from '@/components/ui/button'
import { TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tag } from '@/components/ui/tag'
import type { ModelMachineRow } from '@/features/floor/types'
import { MachineList } from '@/features/shell/machine-list'
import { PageHeader } from '@/features/shell/page-header'
import { listItemStyle } from '@/lib/motion'

import { FieldList } from './field-list'
import { DuplicateModelButton, ModelSwitcher, ModelTabs, PlanRowLink } from './model-controls'
import { planModeOf } from './plan-form'
import type { MachineModel, ModelPlan, ModelTab } from './types'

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

/**
 * «A cada 90 dias ou 1 500 h · o que vier primeiro», «A cada 30 dias», «A cada 4 000 h de
 * funcionamento» (Figma TL-06 155:2007).
 */
function planInterval(t: Translate, plan: ModelPlan, numbers: Intl.NumberFormat) {
  const { intervalDays: days, intervalHours: hours } = plan
  if (days !== null && hours !== null) {
    const both = t('planOr', {
      a: t('planDays', { count: days }),
      b: t('planHours', { count: numbers.format(hours) }),
    })
    return t('planFirst', { interval: t('planEvery', { interval: both }) })
  }
  if (hours !== null) {
    return t('planEvery', { interval: t('planHoursRun', { count: numbers.format(hours) }) })
  }
  return t('planEvery', { interval: t('planDays', { count: days ?? 0 }) })
}

/** «7 d ou 150 h antes», «3 d antes», «Sem aviso». */
function planWarning(t: Translate, plan: ModelPlan, numbers: Intl.NumberFormat) {
  const { warnDays: days, warnHours: hours } = plan
  if (days !== null && hours !== null) {
    return t('warnBoth', { days, hours: numbers.format(hours) })
  }
  if (days !== null) return t('warnDaysShort', { count: days })
  if (hours !== null) return t('warnHoursShort', { count: numbers.format(hours) })
  return t('warnNone')
}

const PLAN_ICON = { days: Calendar, hours: Gauge, both: Clock } as const

/** The machine's panel on Setores, where its plans, tasks and health show. */
function machineHref(machine: ModelMachineRow): Route {
  const params = new URLSearchParams({
    sector: machine.sectorId,
    area: machine.areaId,
    panel: 'machine',
    machine: machine.id,
  })
  return `/sectors?${params.toString()}` as Route
}

/** The header's primary action follows the tab: a field, a plan or a machine. */
function AddAction({ model, tab, t }: { model: MachineModel; tab: ModelTab; t: Translate }) {
  const targets: Record<ModelTab, { params: Record<string, string>; label: string }> = {
    fields: { params: { model: model.id, field: 'new' }, label: t('addField') },
    plans: { params: { model: model.id, tab: 'plans', plan: 'new' }, label: t('addPlan') },
    machines: {
      params: { model: model.id, tab: 'machines', edit: 'new-machine' },
      label: t('addMachine'),
    },
  }
  const target = targets[tab]
  return (
    <Button asChild>
      <Link href={href(target.params)} scroll={false}>
        <Plus aria-hidden="true" />
        {target.label}
      </Link>
    </Button>
  )
}

/**
 * TL-05 (Figma 88:1634): one machine model with its fields, plans (TL-06) and machines (TL-07).
 * `machines` is read only when the Máquinas tab is open.
 */
export async function ModelView({
  model,
  models,
  isLead,
  tab,
  machines,
}: {
  model: MachineModel
  models: readonly MachineModel[]
  isLead: boolean
  tab: ModelTab
  machines: readonly ModelMachineRow[]
}) {
  const t = await getTranslations('models')
  const locale = await getLocale()
  const numbers = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT')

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
              <AddAction model={model} tab={tab} t={t} />
            </>
          ) : null
        }
      />
      {isLead ? null : (
        <Banner tone="info" icon={<Info />} title={t('onlyLead')} description={t('onlyLeadBody')} />
      )}
      <ModelTabs value={tab}>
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
        <TabsContent value="plans" className="flex flex-col gap-4 pt-5">
          {model.plans.length === 0 ? (
            <EmptyState
              icon={<Clock />}
              title={t('noPlans')}
              description={t('noPlansBody')}
              action={
                isLead ? (
                  <Button asChild>
                    <Link
                      href={href({ model: model.id, tab: 'plans', plan: 'new' })}
                      scroll={false}
                    >
                      <Plus aria-hidden="true" />
                      {t('addPlan')}
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <PlanList model={model} isLead={isLead} t={t} numbers={numbers} />
          )}
          <p className="type-body-sm text-text-secondary">
            {t('plansNote', { machines: model.machines.length })}
          </p>
        </TabsContent>
        <TabsContent value="machines" className="pt-5">
          {model.machines.length === 0 ? (
            <EmptyState
              icon={<Factory />}
              title={t('noMachines')}
              description={isLead ? t('noMachinesLead') : t('noMachinesOther')}
              action={isLead ? <AddAction model={model} tab="machines" t={t} /> : undefined}
            />
          ) : (
            <MachineList
              machines={machines}
              hrefFor={(machineId) => {
                const machine = machines.find((candidate) => candidate.id === machineId)
                return machine ? machineHref(machine) : '/sectors'
              }}
              selectedId={null}
            />
          )}
        </TabsContent>
      </ModelTabs>
    </>
  )
}

/**
 * The plans of a model (Figma TL-06 155:2007): icon by how it comes due, name and interval, and
 * the «A vencer» warning. For the Team Lead each row opens the plan in the panel.
 */
function PlanList({
  model,
  isLead,
  t,
  numbers,
}: {
  model: MachineModel
  isLead: boolean
  t: Translate
  numbers: Intl.NumberFormat
}) {
  return (
    <ul className="@container overflow-hidden rounded-md border border-border-default bg-bg-default">
      {model.plans.map((plan, index) => {
        const Icon = PLAN_ICON[planModeOf(plan)]
        const body = (
          <>
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-sm border border-border-default bg-bg-default text-icon-default [&_svg]:size-4"
            >
              <Icon />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="type-body break-words text-text-primary">{plan.name}</span>
              <span className="type-body-sm text-text-secondary">
                {planInterval(t, plan, numbers)}
              </span>
              <span className="type-mono-sm text-text-secondary @lg:hidden">
                {t('warnLabel')}: {planWarning(t, plan, numbers)} · {t('guidesLabel')}:{' '}
                {plan.guides.length}
              </span>
            </span>
            <span className="hidden w-40 shrink-0 flex-col gap-0.5 @lg:flex">
              {/* text/secondary: tertiary drops below 4.5:1 on the open (bg/selected) row (TD-014). */}
              <span className="type-overline text-text-secondary">{t('warnLabel')}</span>
              <span className="type-mono-sm text-text-primary">
                {planWarning(t, plan, numbers)}
              </span>
            </span>
            <span className="hidden w-16 shrink-0 flex-col gap-0.5 @lg:flex">
              <span className="type-overline text-text-secondary">{t('guidesLabel')}</span>
              <span className="type-mono-sm text-text-primary">{plan.guides.length}</span>
            </span>
          </>
        )
        return (
          <li
            key={plan.id}
            className="animate-list-in border-b border-border-default last:border-b-0"
            style={listItemStyle(index)}
          >
            {isLead ? (
              <PlanRowLink modelId={model.id} planId={plan.id}>
                {body}
              </PlanRowLink>
            ) : (
              <div className="flex min-h-16 items-center gap-3 px-3 py-2.5">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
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
