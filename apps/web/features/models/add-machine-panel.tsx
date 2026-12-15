'use client'

import { Calendar, Gauge, Info } from 'lucide-react'
import type { Route } from 'next'
import { useRouter, useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useRef, useState, useTransition } from 'react'

import { lisbonDate } from '@inotool/domain'

import { Banner } from '@/components/states/banner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectItem } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import { machineLabel, type FloorNavSector } from '@/features/floor/types'
import { PagePanel } from '@/features/shell/right-panel'
import { formatHours, formatShortDate } from '@/lib/format'

import { createMachineAction, type MachineResult } from './machine-actions'
import {
  firstDue,
  MACHINE_NAME_MAX,
  needsHours,
  readMachineDraft,
  type MachineDraft,
  type MachineError,
  type MachineField,
  type MachinePlanInput,
  type StartDraft,
} from './machine-form'
import type { MachineModel } from './types'
import { useSettingsHref } from './use-settings-href'

type Translate = ReturnType<typeof useTranslations<'models'>>

const MACHINE_ERROR: Record<MachineError, Parameters<Translate>[0]> = {
  areaRequired: 'errorMachineArea',
  templateRequired: 'errorMachineModel',
  nameRequired: 'errorMachineName',
  nameTooLong: 'errorMachineNameLong',
  hoursRequired: 'errorHoursRequired',
  hoursInvalid: 'errorHoursInvalid',
  startDateRequired: 'errorStartDate',
  startDateFuture: 'errorStartDateFuture',
  startHoursRequired: 'errorStartHours',
  startHoursInvalid: 'errorHoursInvalid',
  startHoursAbove: 'errorStartHoursAbove',
}

/** The first choices: the sector and area asked for (from Setores), else the open model's. */
export function initialMachineDraft(
  floor: readonly FloorNavSector[],
  models: readonly MachineModel[],
  wanted: { sectorId: string | null; areaId: string | null; templateId: string | null },
): MachineDraft {
  const wantedModel = models.find((model) => model.id === wanted.templateId)
  const sector =
    floor.find((candidate) => candidate.id === wanted.sectorId) ??
    floor.find((candidate) => candidate.id === wantedModel?.sectorId) ??
    floor.find((candidate) => candidate.areas.length > 0) ??
    floor[0]
  const sectorId = sector?.id ?? ''
  const area = sector?.areas.find((candidate) => candidate.id === wanted.areaId) ?? sector?.areas[0]
  const model =
    wantedModel?.sectorId === sectorId
      ? wantedModel
      : models.find((candidate) => candidate.sectorId === sectorId)
  return {
    sectorId,
    areaId: area?.id ?? '',
    templateId: model?.id ?? '',
    name: '',
    hours: '',
    startToday: true,
    starts: {},
  }
}

function planInputs(model: MachineModel | undefined): MachinePlanInput[] {
  return (model?.plans ?? []).map((plan) => ({
    id: plan.id,
    intervalDays: plan.intervalDays,
    intervalHours: plan.intervalHours,
    warnDays: plan.warnDays,
    warnHours: plan.warnHours,
  }))
}

/**
 * TL-07 «Adicionar máquina» (Figma 155:2785): sector and area, the name with its area prefix,
 * the model, the starting counter, and the first deadline each plan will get. With «Começar os
 * planos hoje» off, each plan asks for its last maintenance (not drawn: TD-031).
 */
export function AddMachinePanel({
  floor,
  models,
  initial,
  onClose,
}: {
  floor: readonly FloorNavSector[]
  models: readonly MachineModel[]
  initial: MachineDraft
  onClose: () => void
}) {
  const t = useTranslations('models')
  const locale = useLocale() === 'en' ? 'en' : 'pt'
  const router = useRouter()
  const hrefWith = useSettingsHref()
  const fromSectors = useSearchParams().get('from') === 'sectors'
  const formRef = useRef<HTMLDivElement>(null)
  const [now] = useState(() => new Date())
  const [draft, setDraft] = useState<MachineDraft>(initial)
  const [fieldError, setFieldError] = useState<{ field: MachineField; message: string } | null>(
    null,
  )
  const [error, setError] = useState<string | null>(null)
  const [adding, startAdding] = useTransition()

  const sector = floor.find((candidate) => candidate.id === draft.sectorId)
  const area = sector?.areas.find((candidate) => candidate.id === draft.areaId)
  const sectorModels = models.filter((model) => model.sectorId === draft.sectorId)
  const model = sectorModels.find((candidate) => candidate.id === draft.templateId)
  const plans = planInputs(model)
  const hoursNeeded = needsHours(plans)
  const today = lisbonDate(now)

  const set = <K extends keyof MachineDraft>(key: K, value: MachineDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }
  const setStart = (planId: string, part: keyof StartDraft, value: string) => {
    setDraft((current) => ({
      ...current,
      starts: {
        ...current.starts,
        [planId]: { ...(current.starts[planId] ?? { date: '', hours: '' }), [part]: value },
      },
    }))
  }
  const errorOf = (field: MachineField) =>
    fieldError?.field === field ? fieldError.message : undefined

  const chooseSector = (sectorId: string) => {
    const next = floor.find((candidate) => candidate.id === sectorId)
    setDraft((current) => ({
      ...current,
      sectorId,
      areaId: next?.areas[0]?.id ?? '',
      templateId: models.find((candidate) => candidate.sectorId === sectorId)?.id ?? '',
    }))
    setFieldError(null)
  }

  const showError = (field: MachineField, error: MachineError | 'duplicate') => {
    const message =
      error === 'duplicate'
        ? t('errorMachineDuplicate', { area: area?.name ?? '' })
        : t(MACHINE_ERROR[error])
    setFieldError({ field, message })
    formRef.current?.querySelector<HTMLInputElement>(`input[name="${field}"]`)?.focus()
  }

  const fail = (result: MachineResult) => {
    if (result.ok) return
    if ('field' in result) {
      showError(result.field, result.error)
      return
    }
    setError(result.error === 'invalid' ? t('errorMachineStale') : t('errorGeneric'))
    if (result.error === 'invalid') router.refresh()
  }

  const add = () => {
    setError(null)
    const checked = readMachineDraft(draft, plans, new Date())
    if (!checked.ok) {
      showError(checked.field, checked.error)
      return
    }
    setFieldError(null)
    startAdding(async () => {
      const result = await createMachineAction(draft)
      if (!result.ok) {
        fail(result)
        return
      }
      toast.success(
        t('machineAdded', {
          machine: machineLabel(area?.shortCode ?? '', checked.value.name),
          plans: result.plans,
        }),
      )
      if (fromSectors) {
        // Back where the Team Lead started (#78): the new machine's panel in its area.
        const params = new URLSearchParams({
          sector: checked.value.sectorId,
          area: checked.value.areaId,
          panel: 'machine',
          machine: result.id,
        })
        router.push(`/sectors?${params.toString()}` as Route)
        return
      }
      router.replace(
        hrefWith({
          model: checked.value.templateId,
          tab: 'machines',
          edit: null,
          sector: null,
          area: null,
          from: null,
          field: null,
          plan: null,
        }),
        { scroll: false },
      )
      router.refresh()
    })
  }

  const nameShown = draft.name.trim()
  const subtitle = [sector?.name, area?.name].filter(Boolean).join(' · ')

  return (
    <PagePanel
      open
      title={t('addMachine')}
      subtitle={subtitle || undefined}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button className="flex-1" onClick={add} loading={adding} disabled={!model}>
            {t('addMachine')}
          </Button>
        </>
      }
    >
      <div ref={formRef} className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <div className="grid grid-cols-2 gap-3">
          <Select label={t('sector')} value={draft.sectorId} onValueChange={chooseSector}>
            {floor.map((candidate) => (
              <SelectItem key={candidate.id} value={candidate.id}>
                {candidate.name}
              </SelectItem>
            ))}
          </Select>
          <Select
            label={t('area')}
            placeholder={t('chooseArea')}
            value={draft.areaId}
            error={errorOf('area')}
            disabled={!sector || sector.areas.length === 0}
            onValueChange={(areaId) => {
              set('areaId', areaId)
            }}
          >
            {(sector?.areas ?? []).map((candidate) => (
              <SelectItem key={candidate.id} value={candidate.id}>
                {candidate.name}
              </SelectItem>
            ))}
          </Select>
        </div>
        {sector?.areas.length === 0 ? (
          <Banner
            tone="info"
            icon={<Info />}
            title={t('noAreaForMachine', { sector: sector.name })}
          />
        ) : null}
        <Input
          name="name"
          label={t('machineName')}
          value={draft.name}
          maxLength={MACHINE_NAME_MAX}
          error={errorOf('name')}
          helper={
            area
              ? t('machineNameHelper', {
                  label: machineLabel(area.shortCode, nameShown || t('machineNameSample')),
                })
              : undefined
          }
          onChange={(event) => {
            set('name', event.target.value)
          }}
          autoComplete="off"
          required
        />
        {sectorModels.length === 0 ? (
          <Banner
            tone="info"
            icon={<Info />}
            title={t('noModelForMachine', { sector: sector?.name ?? '' })}
            description={t('noModelForMachineBody')}
          />
        ) : (
          <Select
            label={t('machineModel')}
            value={draft.templateId}
            error={errorOf('template')}
            helper={
              model
                ? t('machineModelHelper', {
                    fields: model.fields.length,
                    plans: model.plans.length,
                  })
                : undefined
            }
            onValueChange={(templateId) => {
              set('templateId', templateId)
              setFieldError(null)
            }}
          >
            {sectorModels.map((candidate) => (
              <SelectItem key={candidate.id} value={candidate.id}>
                {candidate.name}
              </SelectItem>
            ))}
          </Select>
        )}
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h3 className="type-overline text-text-tertiary">{t('startingPoint')}</h3>
            <Input
              name="hours"
              label={t('counterNow')}
              icon={<Gauge />}
              inputMode="decimal"
              value={draft.hours}
              error={errorOf('hours')}
              helper={hoursNeeded ? undefined : t('counterOptional')}
              onChange={(event) => {
                set('hours', event.target.value)
              }}
              autoComplete="off"
              required={hoursNeeded}
            />
          </div>
          {plans.length > 0 ? (
            <Switch
              label={t('startToday')}
              description={t('startTodayBody')}
              checked={draft.startToday}
              onCheckedChange={(checked) => {
                set('startToday', checked)
                setFieldError(null)
              }}
            />
          ) : null}
          {!draft.startToday && model ? (
            <ul className="flex flex-col gap-4">
              {model.plans.map((plan) => {
                const start = draft.starts[plan.id] ?? { date: '', hours: '' }
                return (
                  <li
                    key={plan.id}
                    className="flex flex-col gap-2 rounded-md border border-border-default p-3"
                  >
                    <span className="type-label break-words text-text-primary">{plan.name}</span>
                    <div className="flex flex-col gap-3">
                      {plan.intervalDays !== null ? (
                        <Input
                          name={`date:${plan.id}`}
                          type="date"
                          label={t('lastDate')}
                          icon={<Calendar />}
                          max={today}
                          value={start.date}
                          error={errorOf(`date:${plan.id}`)}
                          onChange={(event) => {
                            setStart(plan.id, 'date', event.target.value)
                          }}
                          required
                        />
                      ) : null}
                      {plan.intervalHours !== null ? (
                        <Input
                          name={`hours:${plan.id}`}
                          label={t('lastHours')}
                          icon={<Gauge />}
                          inputMode="decimal"
                          value={start.hours}
                          error={errorOf(`hours:${plan.id}`)}
                          onChange={(event) => {
                            setStart(plan.id, 'hours', event.target.value)
                          }}
                          autoComplete="off"
                          required
                        />
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : null}
        </section>
        {model ? (
          <section className="flex flex-col gap-1 border-t border-border-default pt-6">
            <h3 className="type-overline text-text-tertiary">{t('plansCreated')}</h3>
            {model.plans.length === 0 ? (
              <p className="type-body-sm text-text-secondary">{t('plansCreatedNone')}</p>
            ) : (
              <dl className="flex flex-col">
                {model.plans.map((plan, index) => {
                  const due = firstDue(plans[index] ?? plan, draft, now)
                  const parts = [
                    due.dueAt ? formatShortDate(due.dueAt, locale) : null,
                    due.dueHours !== null ? `${formatHours(due.dueHours, locale)} h` : null,
                  ].filter((part): part is string => part !== null)
                  return (
                    <div
                      key={plan.id}
                      className="flex items-start gap-3 border-b border-border-default py-2.5"
                    >
                      <dt className="min-w-0 flex-1 type-body-sm break-words text-text-secondary">
                        {plan.name}
                      </dt>
                      <dd className="shrink-0 text-right type-mono text-text-primary">
                        {parts.length === 2
                          ? t('planOr', { a: parts[0] ?? '', b: parts[1] ?? '' })
                          : (parts[0] ?? '—')}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            )}
          </section>
        ) : null}
      </div>
    </PagePanel>
  )
}
