'use client'

import { Calendar, Gauge } from 'lucide-react'
import type { Route } from 'next'
import { useRouter, useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useId, useRef, useState, useTransition, type RefObject } from 'react'

import type { TemplateField } from '@inotool/validation'
import { FIELD_TYPES, type FieldType } from '@inotool/validation/field-types'

import { Banner } from '@/components/states/banner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { RadioCards } from '@/components/ui/radio-cards'
import { Select, SelectItem } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import type { FloorNavSector } from '@/features/floor/types'
import { GuideCard, guideHref } from '@/features/guides/guide-card'
import { formatFileSize } from '@/features/guides/types'
import { PagePanel } from '@/features/shell/right-panel'

import {
  createModelAction,
  removeFieldAction,
  removePlanAction,
  saveFieldAction,
  savePlanAction,
  type ModelResult,
  type PlanResult,
} from './actions'
import { AddMachinePanel, initialMachineDraft } from './add-machine-panel'
import { FieldPreview } from './field-preview'
import {
  draftFromPlan,
  readPlanDraft,
  type PlanDraft,
  type PlanError,
  type PlanField,
  type PlanMode,
} from './plan-form'
import { readFieldParam, type MachineModel, type ModelPlan } from './types'
import { useSettingsHref } from './use-settings-href'

type Translate = ReturnType<typeof useTranslations<'models'>>

function errorFor(t: Translate, result: ModelResult): string | null {
  if (result.ok) return null
  const key = {
    duplicate: 'errorDuplicate',
    invalid: 'errorInvalid',
    stale: 'errorStale',
    lastField: 'errorLastField',
    generic: 'errorGeneric',
  } as const
  return t(key[result.error])
}

/**
 * The Team Lead's panels on Modelos de máquina (#60): the field editor of TL-05 (`?field=<id>`
 * or `?field=new`), «Adicionar modelo» (`?edit=new-model`, not drawn in Figma: TD-027) and
 * TL-07 «Adicionar máquina» (`?edit=new-machine`, optionally `&sector=&area=` from Setores, #62).
 * Docked beside the content from 1440 px, floating at 1280–1439 px, a sheet below.
 */
export function ModelPanels({
  model,
  models,
  sectors,
  floor,
}: {
  model: MachineModel | null
  models: readonly MachineModel[]
  sectors: readonly { id: string; name: string }[]
  floor: readonly FloorNavSector[]
}) {
  const params = useSearchParams()
  const router = useRouter()
  const hrefWith = useSettingsHref()
  const close = () => {
    // Opened from Setores (#78): Cancelar goes back to that sector or area.
    const sector = params.get('sector')
    if (params.get('from') === 'sectors' && sector) {
      const back = new URLSearchParams({ sector })
      const area = params.get('area')
      if (area) back.set('area', area)
      router.push(`/sectors?${back.toString()}` as Route)
      return
    }
    router.replace(
      hrefWith({ field: null, plan: null, edit: null, sector: null, area: null, from: null }),
      { scroll: false },
    )
  }

  if (params.get('edit') === 'new-model' && sectors.length > 0) {
    return <NewModelPanel sectors={sectors} defaultSectorId={model?.sectorId} onClose={close} />
  }
  if (params.get('edit') === 'new-machine' && floor.length > 0) {
    const wanted = {
      sectorId: params.get('sector'),
      areaId: params.get('area'),
      templateId: model?.id ?? null,
    }
    return (
      <AddMachinePanel
        key={`${wanted.sectorId ?? ''}:${wanted.areaId ?? ''}:${wanted.templateId ?? ''}`}
        floor={floor}
        models={models}
        initial={initialMachineDraft(floor, models, wanted)}
        onClose={close}
      />
    )
  }
  const planParam = params.get('plan')
  if (model && planParam) {
    const plan =
      planParam === 'new' ? null : model.plans.find((candidate) => candidate.id === planParam)
    if (plan !== undefined) {
      return (
        <PlanPanel
          key={`${model.id}:${plan?.id ?? 'new'}`}
          model={model}
          plan={plan}
          onClose={close}
        />
      )
    }
  }
  const field = model ? readFieldParam(params.get('field'), model.fields) : null
  if (model && field) {
    return (
      <FieldPanel
        key={`${model.id}:${field === 'new' ? 'new' : field.id}:${String(model.version)}`}
        model={model}
        field={field === 'new' ? null : field}
        onClose={close}
      />
    )
  }
  // Keeps the panel mounted so it can animate out.
  return (
    <PagePanel open={false} title="" onClose={close} footer={null}>
      {null}
    </PagePanel>
  )
}

/** What the form holds while the Team Lead edits; numbers stay text until saved. */
type Draft = {
  type: FieldType
  label: string
  required: boolean
  help: string
  unit: string
  decimals: string
  updatesHours: boolean
  options: string
}

function draftFrom(field: TemplateField | null): Draft {
  return {
    type: field?.type ?? 'check',
    label: field?.label ?? '',
    required: field?.required ?? true,
    help: field?.help ?? '',
    unit: field?.type === 'number' ? (field.unit ?? '') : '',
    decimals:
      field?.type === 'number' && field.decimals !== undefined ? String(field.decimals) : '',
    updatesHours: field?.type === 'number' ? (field.updatesHours ?? false) : false,
    options: field?.type === 'choice' ? field.options.join(', ') : '',
  }
}

function splitOptions(options: string): string[] {
  return options
    .split(',')
    .map((option) => option.trim())
    .filter(Boolean)
}

function decimalsOf(draft: Draft): number | undefined {
  if (draft.decimals.trim() === '') return undefined
  const value = Number(draft.decimals)
  return Number.isInteger(value) ? value : undefined
}

/** The draft as the log form will receive it, for «Como o técnico vê». */
function previewOf(draft: Draft): TemplateField {
  const base = {
    id: 'preview',
    label: draft.label.trim(),
    required: draft.required,
    ...(draft.help.trim() ? { help: draft.help.trim() } : {}),
  }
  switch (draft.type) {
    case 'number': {
      const decimals = decimalsOf(draft)
      return {
        ...base,
        type: 'number',
        unit: draft.unit.trim() || undefined,
        decimals: decimals === undefined ? undefined : Math.min(3, Math.max(0, decimals)),
        updatesHours: draft.updatesHours,
      }
    }
    case 'choice':
      return { ...base, type: 'choice', options: splitOptions(draft.options) }
    case 'check':
    case 'text':
    case 'date':
      return { ...base, type: draft.type }
  }
}

/** TL-05 field editor and TL-11 «Remover campo» (Figma 88:1634, 175:4996). */
function FieldPanel({
  model,
  field,
  onClose,
}: {
  model: MachineModel
  field: TemplateField | null
  onClose: () => void
}) {
  const t = useTranslations('models')
  const router = useRouter()
  const hrefWith = useSettingsHref()
  const requiredId = useId()
  const hoursId = useId()
  const labelRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<Draft>(() => draftFrom(field))
  const [labelError, setLabelError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [saving, startSaving] = useTransition()
  const [removing, startRemoving] = useTransition()

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }
  const index = field ? model.fields.findIndex((candidate) => candidate.id === field.id) : -1
  const otherTypes = FIELD_TYPES.filter((type) => type !== draft.type)
    .map((type) => t(`typeOption.${type}`))
    .join(', ')

  const fail = (result: ModelResult) => {
    setError(errorFor(t, result))
    if (!result.ok && result.error === 'stale') router.refresh()
  }

  const save = () => {
    setError(null)
    if (!draft.label.trim()) {
      setLabelError(t('errorName'))
      labelRef.current?.focus()
      return
    }
    setLabelError(null)
    startSaving(async () => {
      const result = await saveFieldAction(model.id, model.version, {
        ...(field ? { id: field.id } : {}),
        type: draft.type,
        label: draft.label.trim(),
        required: draft.required,
        help: draft.help,
        unit: draft.unit,
        decimals: decimalsOf(draft),
        updatesHours: draft.updatesHours,
        options: splitOptions(draft.options),
      })
      if (result.ok) {
        toast.success(t('fieldSaved', { name: draft.label.trim() }))
        router.replace(hrefWith({ model: model.id, field: result.id }), { scroll: false })
        router.refresh()
      } else fail(result)
    })
  }

  const remove = () => {
    if (!field) return
    startRemoving(async () => {
      const result = await removeFieldAction(model.id, model.version, field.id)
      setConfirming(false)
      if (result.ok) {
        toast.success(t('fieldRemoved', { name: field.label }))
        onClose()
        router.refresh()
      } else fail(result)
    })
  }

  return (
    <PagePanel
      open
      title={field ? field.label : t('fieldTitleNew')}
      subtitle={
        field
          ? t('fieldSubtitle', { n: index + 1, total: model.fields.length, model: model.name })
          : t('fieldSubtitleNew', { model: model.name })
      }
      onClose={onClose}
      footer={
        <>
          {field ? (
            <ConfirmDialog
              open={confirming}
              onOpenChange={setConfirming}
              trigger={<Button variant="secondary">{t('removeField')}</Button>}
              tone="destructive"
              title={t('removeTitle', { name: field.label })}
              message={t('removeMessage', { machines: model.machines.length })}
              impact={
                field.type === 'number' && field.updatesHours ? t('removeHoursImpact') : undefined
              }
              confirmLabel={t('removeField')}
              cancelLabel={t('cancel')}
              onConfirm={remove}
              confirming={removing}
            />
          ) : (
            <Button variant="secondary" onClick={onClose}>
              {t('cancel')}
            </Button>
          )}
          <Button className="flex-1" onClick={save} loading={saving}>
            {t('saveField')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <Input
          ref={labelRef}
          label={t('fieldName')}
          value={draft.label}
          maxLength={80}
          error={labelError ?? undefined}
          onChange={(event) => {
            set('label', event.target.value)
          }}
          autoComplete="off"
          required
        />
        <Select
          label={t('fieldType')}
          helper={t('fieldTypeHelper', { others: otherTypes })}
          value={draft.type}
          onValueChange={(value) => {
            const type = FIELD_TYPES.find((candidate) => candidate === value)
            if (type) set('type', type)
          }}
        >
          {FIELD_TYPES.map((type) => (
            <SelectItem key={type} value={type}>
              {t(`typeOption.${type}`)}
            </SelectItem>
          ))}
        </Select>
        {draft.type === 'number' ? (
          <div className="grid grid-cols-2 gap-3">
            <Input
              label={t('unit')}
              value={draft.unit}
              maxLength={16}
              onChange={(event) => {
                set('unit', event.target.value)
              }}
              autoComplete="off"
            />
            <Input
              label={t('decimals')}
              type="number"
              inputMode="numeric"
              min={0}
              max={3}
              step={1}
              value={draft.decimals}
              onChange={(event) => {
                set('decimals', event.target.value)
              }}
            />
          </div>
        ) : null}
        {draft.type === 'choice' ? (
          <Input
            label={t('options')}
            helper={t('optionsHelper')}
            value={draft.options}
            onChange={(event) => {
              set('options', event.target.value)
            }}
            autoComplete="off"
          />
        ) : null}
        <section className="flex flex-col">
          <h3 className="pb-2 type-overline text-text-tertiary">{t('rules')}</h3>
          <div className="flex flex-col border-b border-border-default pb-3">
            <Switch
              label={t('requiredRule')}
              checked={draft.required}
              onCheckedChange={(checked) => {
                set('required', checked)
              }}
              aria-describedby={requiredId}
            />
            <p id={requiredId} className="type-body-sm text-text-secondary">
              {t('requiredBody')}
            </p>
          </div>
          {draft.type === 'number' ? (
            <div className="flex flex-col border-b border-border-default py-3">
              <Switch
                label={t('hoursRule')}
                checked={draft.updatesHours}
                onCheckedChange={(checked) => {
                  set('updatesHours', checked)
                }}
                aria-describedby={hoursId}
              />
              <p id={hoursId} className="type-body-sm text-text-secondary">
                {t('hoursBody')}
              </p>
            </div>
          ) : null}
        </section>
        <Input
          label={t('help')}
          value={draft.help}
          maxLength={160}
          onChange={(event) => {
            set('help', event.target.value)
          }}
          autoComplete="off"
        />
        <section className="flex flex-col gap-2">
          <h3 className="type-overline text-text-tertiary">{t('preview')}</h3>
          <FieldPreview field={previewOf(draft)} />
        </section>
      </div>
    </PagePanel>
  )
}

/** «Adicionar modelo»: a name and a sector; the new model opens on its first field. */
function NewModelPanel({
  sectors,
  defaultSectorId,
  onClose,
}: {
  sectors: readonly { id: string; name: string }[]
  defaultSectorId: string | undefined
  onClose: () => void
}) {
  const t = useTranslations('models')
  const router = useRouter()
  const hrefWith = useSettingsHref()
  const [name, setName] = useState('')
  const [sectorId, setSectorId] = useState(defaultSectorId ?? sectors[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)
  const [adding, startAdding] = useTransition()

  const add = () => {
    setError(null)
    startAdding(async () => {
      const result = await createModelAction({ sectorId, name })
      if (result.ok) {
        toast.success(t('modelAdded', { name: name.trim() }))
        router.replace(hrefWith({ model: result.id, field: 'new', edit: null }), { scroll: false })
        router.refresh()
      } else setError(errorFor(t, result))
    })
  }

  return (
    <PagePanel
      open
      title={t('newModelTitle')}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button onClick={add} loading={adding}>
            {t('addModel')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <Input
          label={t('modelName')}
          helper={t('modelNameHelper')}
          value={name}
          maxLength={80}
          onChange={(event) => {
            setName(event.target.value)
          }}
          autoComplete="off"
          required
        />
        <Select
          label={t('sector')}
          placeholder={t('chooseSector')}
          value={sectorId}
          onValueChange={setSectorId}
        >
          {sectors.map((sector) => (
            <SelectItem key={sector.id} value={sector.id}>
              {sector.name}
            </SelectItem>
          ))}
        </Select>
      </div>
    </PagePanel>
  )
}

const PLAN_ERROR: Record<PlanError, Parameters<Translate>[0]> = {
  nameRequired: 'errorPlanName',
  intervalDaysRange: 'errorIntervalDays',
  intervalHoursRange: 'errorIntervalHours',
  warnDaysRange: 'errorWarnDays',
  warnHoursRange: 'errorWarnHours',
}

/** «7 dias ou 150 h» for the warning sentence; null when no warning is set. */
function warnWhen(t: Translate, draft: PlanDraft): string | null {
  const days = draft.mode !== 'hours' && draft.warnDays.trim() ? Number(draft.warnDays) : null
  const hours = draft.mode !== 'days' && draft.warnHours.trim() ? draft.warnHours.trim() : null
  const dayText = days !== null && Number.isInteger(days) ? t('whenDays', { count: days }) : null
  const hourText = hours ? t('whenHours', { count: hours }) : null
  if (dayText && hourText) return t('planOr', { a: dayText, b: hourText })
  return dayText ?? hourText
}

/** TL-06 plan editor and TL-12 «Remover plano» (Figma 155:2007, 175:5067). */
function PlanPanel({
  model,
  plan,
  onClose,
}: {
  model: MachineModel
  plan: ModelPlan | null
  onClose: () => void
}) {
  const t = useTranslations('models')
  const router = useRouter()
  const hrefWith = useSettingsHref()
  const helpId = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  const intervalDaysRef = useRef<HTMLInputElement>(null)
  const intervalHoursRef = useRef<HTMLInputElement>(null)
  const warnDaysRef = useRef<HTMLInputElement>(null)
  const warnHoursRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<PlanDraft>(() => draftFromPlan(plan))
  const [fieldError, setFieldError] = useState<{ field: PlanField; message: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [saving, startSaving] = useTransition()
  const [removing, startRemoving] = useTransition()

  const set = <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }
  const errorOf = (field: PlanField) =>
    fieldError?.field === field ? fieldError.message : undefined
  const usesDays = draft.mode !== 'hours'
  const usesHours = draft.mode !== 'days'
  const when = warnWhen(t, draft)

  const fail = (result: PlanResult) => {
    if (result.ok) return
    if (result.error === 'notFound') {
      setError(t('errorPlanGone'))
      router.refresh()
      return
    }
    setError(result.error === 'invalid' ? t('errorInvalid') : t('errorGeneric'))
  }

  const save = () => {
    setError(null)
    const checked = readPlanDraft(draft)
    if (!checked.ok) {
      setFieldError({ field: checked.field, message: t(PLAN_ERROR[checked.error]) })
      const inputFor: Record<PlanField, RefObject<HTMLInputElement | null>> = {
        name: nameRef,
        intervalDays: intervalDaysRef,
        intervalHours: intervalHoursRef,
        warnDays: warnDaysRef,
        warnHours: warnHoursRef,
      }
      inputFor[checked.field].current?.focus()
      return
    }
    setFieldError(null)
    startSaving(async () => {
      const result = await savePlanAction(model.id, { ...draft, ...(plan ? { id: plan.id } : {}) })
      if (!result.ok) {
        fail(result)
        return
      }
      const name = checked.value.name
      toast.success(
        plan
          ? t('planSaved', { name, machines: result.machines })
          : t('planAdded', { name, machines: result.machines }),
      )
      router.replace(hrefWith({ model: model.id, tab: 'plans', plan: result.id }), {
        scroll: false,
      })
      router.refresh()
    })
  }

  const remove = () => {
    if (!plan) return
    startRemoving(async () => {
      const result = await removePlanAction(model.id, plan.id)
      setConfirming(false)
      if (result.ok) {
        toast.success(t('planRemoved', { name: plan.name }))
        onClose()
        router.refresh()
      } else fail(result)
    })
  }

  const modes: { value: PlanMode; label: string; description: string }[] = [
    { value: 'days', label: t('modeDays'), description: t('modeDaysBody') },
    { value: 'hours', label: t('modeHours'), description: t('modeHoursBody') },
    { value: 'both', label: t('modeBoth'), description: t('modeBothBody') },
  ]

  return (
    <PagePanel
      open
      title={plan ? plan.name : t('planTitleNew')}
      subtitle={t('planSubtitle', { model: model.name, machines: model.machines.length })}
      onClose={onClose}
      footer={
        <>
          {plan ? (
            <ConfirmDialog
              open={confirming}
              onOpenChange={setConfirming}
              trigger={<Button variant="secondary">{t('removePlan')}</Button>}
              tone="destructive"
              title={t('removePlanTitle', { name: plan.name })}
              message={t('removePlanMessage', { machines: model.machines.length })}
              impact={t('removePlanImpact', { count: plan.openTasks })}
              confirmLabel={t('removePlan')}
              cancelLabel={t('cancel')}
              onConfirm={remove}
              confirming={removing}
            />
          ) : (
            <Button variant="secondary" onClick={onClose}>
              {t('cancel')}
            </Button>
          )}
          <Button className="flex-1" onClick={save} loading={saving}>
            {t('savePlan')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <Input
          ref={nameRef}
          label={t('planName')}
          value={draft.name}
          maxLength={80}
          error={errorOf('name')}
          onChange={(event) => {
            set('name', event.target.value)
          }}
          autoComplete="off"
          required
        />
        <section className="flex flex-col gap-2">
          <h3 className="type-overline text-text-tertiary">{t('due')}</h3>
          <RadioCards
            label={t('due')}
            value={draft.mode}
            options={modes}
            onChange={(mode) => {
              set('mode', mode)
              setFieldError(null)
            }}
          />
        </section>
        <div className="grid grid-cols-2 gap-3">
          {usesDays ? (
            <Input
              ref={intervalDaysRef}
              label={t('everyDays')}
              icon={<Calendar />}
              inputMode="numeric"
              value={draft.intervalDays}
              error={errorOf('intervalDays')}
              onChange={(event) => {
                set('intervalDays', event.target.value)
              }}
              autoComplete="off"
              required
            />
          ) : null}
          {usesHours ? (
            <Input
              ref={intervalHoursRef}
              label={t('everyHours')}
              icon={<Gauge />}
              inputMode="numeric"
              value={draft.intervalHours}
              error={errorOf('intervalHours')}
              onChange={(event) => {
                set('intervalHours', event.target.value)
              }}
              autoComplete="off"
              required
            />
          ) : null}
        </div>
        <section className="flex flex-col gap-2">
          <h3 className="type-overline text-text-tertiary">{t('warnSection')}</h3>
          <div className="grid grid-cols-2 gap-3">
            {usesDays ? (
              <Input
                ref={warnDaysRef}
                label={t('warnDaysLabel')}
                inputMode="numeric"
                value={draft.warnDays}
                error={errorOf('warnDays')}
                aria-describedby={helpId}
                onChange={(event) => {
                  set('warnDays', event.target.value)
                }}
                autoComplete="off"
              />
            ) : null}
            {usesHours ? (
              <Input
                ref={warnHoursRef}
                label={t('warnHoursLabel')}
                inputMode="numeric"
                value={draft.warnHours}
                error={errorOf('warnHours')}
                aria-describedby={helpId}
                onChange={(event) => {
                  set('warnHours', event.target.value)
                }}
                autoComplete="off"
              />
            ) : null}
          </div>
          <p id={helpId} className="type-body-sm text-text-secondary">
            {when ? t('warnHelp', { when }) : t('warnHelpNone')}
          </p>
        </section>
        {plan ? <PlanGuides plan={plan} /> : null}
      </div>
    </PagePanel>
  )
}

/** «Guias do plano · 2» (Figma TL-06 155:2007): the guides that show on this plan's tasks. */
function PlanGuides({ plan }: { plan: ModelPlan }) {
  const t = useTranslations('models')
  const tg = useTranslations('guides')
  const locale = useLocale() === 'en' ? 'en' : 'pt'
  return (
    <section className="flex flex-col gap-2">
      <h3 className="type-overline text-text-tertiary">
        {t('planGuides', { count: plan.guides.length })}
      </h3>
      {plan.guides.length === 0 ? (
        <p className="type-body-sm text-text-secondary">{t('planGuidesNone')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {plan.guides.map((guide) => (
            <li key={`${guide.guideId}:${guide.kind}`}>
              <GuideCard
                href={guideHref(guide.guideId)}
                kind={guide.kind}
                title={guide.title}
                meta={
                  guide.kind === 'pdf'
                    ? tg('metaPdf', { size: formatFileSize(guide.size ?? 0, locale) })
                    : tg('metaVideo')
                }
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
