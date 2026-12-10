'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useId, useRef, useState, useTransition } from 'react'

import type { TemplateField } from '@inotool/validation'
import { FIELD_TYPES, type FieldType } from '@inotool/validation/field-types'

import { Banner } from '@/components/states/banner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectItem } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import { PagePanel } from '@/features/shell/right-panel'

import { createModelAction, removeFieldAction, saveFieldAction, type ModelResult } from './actions'
import { FieldPreview } from './field-preview'
import { readFieldParam, type MachineModel } from './types'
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
 * or `?field=new`) and «Adicionar modelo» (`?edit=new-model`, not drawn in Figma: TD-027). Docked
 * beside the content from 1440 px, floating at 1280–1439 px, a sheet below.
 */
export function ModelPanels({
  model,
  sectors,
}: {
  model: MachineModel | null
  sectors: readonly { id: string; name: string }[]
}) {
  const params = useSearchParams()
  const router = useRouter()
  const hrefWith = useSettingsHref()
  const close = () => {
    router.replace(hrefWith({ field: null, edit: null }), { scroll: false })
  }

  if (params.get('edit') === 'new-model' && sectors.length > 0) {
    return <NewModelPanel sectors={sectors} defaultSectorId={model?.sectorId} onClose={close} />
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
