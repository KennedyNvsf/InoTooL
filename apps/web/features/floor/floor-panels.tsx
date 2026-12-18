'use client'

import { ArrowDown, ArrowUp, Info, Pencil } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'

import { Banner } from '@/components/states/banner'
import { Button, IconButton } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RadioCards } from '@/components/ui/radio-cards'
import { Select, SelectItem } from '@/components/ui/select'
import { toast } from '@/components/ui/toaster'
import { PagePanel } from '@/features/shell/right-panel'

import {
  addAreaAction,
  createSectorAction,
  moveAreaAction,
  moveSectorAction,
  renameAreaAction,
  renameSectorAction,
  type FloorResult,
} from './actions'
import { EditMachinePanel, type EditableMachine } from './machine-manage'
import { readFloorEdit, type FloorSector, type WorkingArea } from './types'

type Translate = ReturnType<typeof useTranslations<'floor'>>

function errorFor(
  t: Translate,
  result: FloorResult,
  duplicate: 'errorDuplicateSector' | 'errorDuplicateLink',
) {
  if (result.ok) return null
  if (result.error === 'duplicate') return t(duplicate)
  if (result.error === 'duplicateCode') return t('errorDuplicateCode')
  if (result.error === 'invalid') return t('errorInvalid')
  return t('errorGeneric')
}

/**
 * The Team Lead's sector and area forms (#59). Figma draws no form for these, so they use the
 * nearest drawn pattern, the right panel (sheet below 1280 px) as on Team TL-03 (TD-025). Which
 * panel is open lives in the URL (`?edit=new-sector | new-area | sector:<id> | area:<id>`), and
 * since #80 `machine:<id>` for «Editar máquina».
 */
export function FloorPanels({
  sectors,
  areas,
  editMachine = null,
  machineModels = [],
}: {
  sectors: readonly FloorSector[]
  areas: readonly WorkingArea[]
  /** The machine `?edit=machine:<id>` opens (#80), read by the page. */
  editMachine?: EditableMachine | null
  /** Models of that machine's sector, for its model picker. */
  machineModels?: readonly { id: string; name: string }[]
}) {
  const params = useSearchParams()
  const router = useRouter()
  const edit = readFloorEdit(params.get('edit'))

  const hrefWith = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    const query = next.toString()
    return `/sectors${query ? `?${query}` : ''}` as Route
  }
  const close = () => {
    router.replace(hrefWith({ edit: null }), { scroll: false })
  }

  if (edit?.kind === 'new-sector') {
    return (
      <NewSectorPanel
        onClose={close}
        onAdded={(id) => {
          router.replace(hrefWith({ edit: null, sector: id }), { scroll: false })
        }}
      />
    )
  }
  if (edit?.kind === 'new-area' && sectors.length > 0) {
    const preset = sectors.find((sector) => sector.id === params.get('sector'))
    return (
      <NewAreaPanel
        sectors={sectors}
        areas={areas}
        defaultSectorId={preset?.id ?? null}
        onClose={close}
      />
    )
  }
  if (edit?.kind === 'sector') {
    const index = sectors.findIndex((candidate) => candidate.id === edit.id)
    const sector = sectors[index]
    if (sector) {
      return (
        <EditSectorPanel
          key={sector.id}
          sector={sector}
          isFirst={index === 0}
          isLast={index === sectors.length - 1}
          areaHref={(areaId) => hrefWith({ edit: `area:${areaId}` })}
          onClose={close}
        />
      )
    }
  }
  if (edit?.kind === 'area') {
    const area = areas.find((candidate) => candidate.id === edit.id)
    if (area) {
      const sharedBy = sectors.filter((sector) =>
        sector.areas.some((candidate) => candidate.id === area.id),
      ).length
      return <EditAreaPanel key={area.id} area={area} sharedBy={sharedBy} onClose={close} />
    }
  }
  if (edit?.kind === 'machine' && editMachine?.id === edit.id) {
    return (
      <EditMachinePanel
        key={editMachine.id}
        machine={editMachine}
        areas={sectors.find((sector) => sector.id === editMachine.sectorId)?.areas ?? []}
        models={machineModels}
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

function NewSectorPanel({
  onClose,
  onAdded,
}: {
  onClose: () => void
  onAdded: (id: string) => void
}) {
  const t = useTranslations('floor')
  const router = useRouter()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [adding, startAdding] = useTransition()

  const add = () => {
    setError(null)
    startAdding(async () => {
      const result = await createSectorAction({ name })
      if (result.ok) {
        toast.success(t('sectorAdded', { name: name.trim() }))
        router.refresh()
        onAdded(result.id)
      } else setError(errorFor(t, result, 'errorDuplicateSector'))
    })
  }

  return (
    <PagePanel
      open
      title={t('newSectorTitle')}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button onClick={add} loading={adding}>
            {t('addSector')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <Input
          label={t('sectorName')}
          helper={t('sectorNameHelper')}
          value={name}
          maxLength={80}
          onChange={(event) => {
            setName(event.target.value)
          }}
          autoComplete="off"
          required
        />
      </div>
    </PagePanel>
  )
}

function NewAreaPanel({
  sectors,
  areas,
  defaultSectorId,
  onClose,
}: {
  sectors: readonly FloorSector[]
  areas: readonly WorkingArea[]
  defaultSectorId: string | null
  onClose: () => void
}) {
  const t = useTranslations('floor')
  const router = useRouter()
  const [sectorId, setSectorId] = useState(defaultSectorId ?? sectors[0]?.id ?? '')
  const [choice, setChoice] = useState('new')
  const [name, setName] = useState('')
  const [shortCode, setShortCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [adding, startAdding] = useTransition()

  const sector = sectors.find((candidate) => candidate.id === sectorId)
  const linked = new Set(sector?.areas.map((area) => area.id) ?? [])
  const available = areas.filter((area) => !linked.has(area.id))
  const current = choice === 'new' || available.some((area) => area.id === choice) ? choice : 'new'

  const add = () => {
    setError(null)
    startAdding(async () => {
      const result = await addAreaAction(
        current === 'new'
          ? { mode: 'new', sectorId, name, shortCode }
          : { mode: 'existing', sectorId, areaId: current },
      )
      if (result.ok) {
        toast.success(t('areaAdded', { sector: sector?.name ?? '' }))
        router.refresh()
        onClose()
      } else setError(errorFor(t, result, 'errorDuplicateLink'))
    })
  }

  return (
    <PagePanel
      open
      title={t('newAreaTitle')}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button onClick={add} loading={adding}>
            {t('addArea')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <Select
          label={t('sector')}
          placeholder={t('chooseSector')}
          value={sectorId}
          onValueChange={setSectorId}
        >
          {sectors.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.name}
            </SelectItem>
          ))}
        </Select>
        <section className="flex flex-col gap-2">
          <h3 className="type-overline text-text-tertiary">{t('area')}</h3>
          <RadioCards
            label={t('area')}
            value={current}
            options={[
              ...available.map((area) => ({
                value: area.id,
                label: `${area.shortCode} · ${area.name}`,
                description: t('existingArea'),
              })),
              { value: 'new', label: t('newArea'), description: t('newAreaBody') },
            ]}
            onChange={setChoice}
          />
        </section>
        {current === 'new' ? (
          <>
            <Input
              label={t('areaName')}
              value={name}
              maxLength={80}
              onChange={(event) => {
                setName(event.target.value)
              }}
              autoComplete="off"
              required
            />
            <Input
              label={t('shortCode')}
              helper={t('shortCodeHelper')}
              value={shortCode}
              maxLength={8}
              onChange={(event) => {
                setShortCode(event.target.value.toUpperCase())
              }}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
            />
          </>
        ) : null}
      </div>
    </PagePanel>
  )
}

function EditSectorPanel({
  sector,
  isFirst,
  isLast,
  areaHref,
  onClose,
}: {
  sector: FloorSector
  isFirst: boolean
  isLast: boolean
  areaHref: (areaId: string) => Route
  onClose: () => void
}) {
  const t = useTranslations('floor')
  const router = useRouter()
  const [name, setName] = useState(sector.name)
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()
  const [moving, startMoving] = useTransition()

  const save = () => {
    setError(null)
    startSaving(async () => {
      const result = await renameSectorAction(sector.id, { name })
      if (result.ok) {
        toast.success(t('saved'))
        router.refresh()
      } else setError(errorFor(t, result, 'errorDuplicateSector'))
    })
  }
  const run = (action: () => Promise<FloorResult>) => {
    startMoving(async () => {
      const result = await action()
      if (result.ok) router.refresh()
      else toast.error(t('errorGeneric'))
    })
  }

  return (
    <PagePanel
      open
      title={t('editSector')}
      subtitle={sector.name}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button onClick={save} loading={saving}>
            {t('save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <Input
          label={t('sectorName')}
          value={name}
          maxLength={80}
          onChange={(event) => {
            setName(event.target.value)
          }}
          autoComplete="off"
          required
        />
        <section className="flex flex-col gap-2">
          <h3 className="type-overline text-text-tertiary">{t('order')}</h3>
          <p className="type-body-sm text-text-secondary">
            {t('orderBody', { name: sector.name })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              icon={<ArrowUp />}
              disabled={isFirst || moving}
              onClick={() => {
                run(() => moveSectorAction(sector.id, 'up'))
              }}
            >
              {t('moveUp')}
            </Button>
            <Button
              variant="secondary"
              icon={<ArrowDown />}
              disabled={isLast || moving}
              onClick={() => {
                run(() => moveSectorAction(sector.id, 'down'))
              }}
            >
              {t('moveDown')}
            </Button>
          </div>
        </section>
        <section className="flex flex-col">
          <h3 className="pb-2 type-overline text-text-tertiary">{t('areas')}</h3>
          {sector.areas.length === 0 ? (
            <p className="type-body-sm text-text-secondary">{t('noAreas')}</p>
          ) : (
            <ul>
              {sector.areas.map((area, index) => (
                <li
                  key={area.id}
                  className="flex min-h-control-lg items-center gap-2 border-b border-border-default"
                >
                  <span className="w-10 shrink-0 type-mono-sm text-text-secondary">
                    {area.shortCode}
                  </span>
                  <span className="min-w-0 flex-1 truncate type-body-dense text-text-primary">
                    {area.name}
                  </span>
                  <IconButton
                    label={t('moveAreaUp', { name: area.name })}
                    icon={<ArrowUp />}
                    disabled={index === 0 || moving}
                    onClick={() => {
                      run(() => moveAreaAction(sector.id, area.id, 'up'))
                    }}
                  />
                  <IconButton
                    label={t('moveAreaDown', { name: area.name })}
                    icon={<ArrowDown />}
                    disabled={index === sector.areas.length - 1 || moving}
                    onClick={() => {
                      run(() => moveAreaAction(sector.id, area.id, 'down'))
                    }}
                  />
                  <Link
                    href={areaHref(area.id)}
                    scroll={false}
                    aria-label={t('editArea', { name: area.name })}
                    className="flex size-control-lg shrink-0 items-center justify-center rounded-sm text-icon-default hover:bg-bg-muted desktop:size-control-md [&_svg]:size-4"
                  >
                    <Pencil aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PagePanel>
  )
}

function EditAreaPanel({
  area,
  sharedBy,
  onClose,
}: {
  area: WorkingArea
  sharedBy: number
  onClose: () => void
}) {
  const t = useTranslations('floor')
  const router = useRouter()
  const [name, setName] = useState(area.name)
  const [shortCode, setShortCode] = useState(area.shortCode)
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()

  const save = () => {
    setError(null)
    startSaving(async () => {
      const result = await renameAreaAction(area.id, { name, shortCode })
      if (result.ok) {
        toast.success(t('saved'))
        router.refresh()
      } else setError(errorFor(t, result, 'errorDuplicateLink'))
    })
  }

  return (
    <PagePanel
      open
      title={t('editAreaTitle')}
      subtitle={`${area.shortCode} · ${area.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button onClick={save} loading={saving}>
            {t('save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        {sharedBy > 1 ? (
          <Banner tone="info" icon={<Info />} title={t('areaShared', { count: sharedBy })} />
        ) : null}
        <Input
          label={t('areaName')}
          value={name}
          maxLength={80}
          onChange={(event) => {
            setName(event.target.value)
          }}
          autoComplete="off"
          required
        />
        <Input
          label={t('shortCode')}
          helper={t('shortCodeHelper')}
          value={shortCode}
          maxLength={8}
          onChange={(event) => {
            setShortCode(event.target.value.toUpperCase())
          }}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
        />
      </div>
    </PagePanel>
  )
}
