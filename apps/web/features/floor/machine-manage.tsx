'use client'

import { Archive, Info, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useRef, useState, useTransition } from 'react'

import { Banner } from '@/components/states/banner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectItem } from '@/components/ui/select'
import { toast } from '@/components/ui/toaster'
import { PagePanel } from '@/features/shell/right-panel'

import {
  archiveMachineAction,
  deleteMachineAction,
  restoreMachineAction,
  updateMachineAction,
  type MachineManageResult,
} from './machine-actions'
import { machineLabel } from './types'

type Translate = ReturnType<typeof useTranslations<'floor'>>

function messageFor(t: Translate, result: MachineManageResult): string {
  if (result.ok) return ''
  const key = {
    duplicate: 'errorMachineNameTaken',
    invalid: 'errorMachineInvalid',
    notFound: 'errorMachineGone',
    hasHistory: 'errorMachineHasHistory',
    generic: 'errorGeneric',
  } as const
  return t(key[result.error])
}

function areaHref(sectorId: string, areaId: string): Route {
  return `/sectors?${new URLSearchParams({ sector: sectorId, area: areaId }).toString()}` as Route
}

/**
 * «Gerir máquina» at the foot of the machine panel, for the Team Lead (#80): edit, archive (open
 * tasks cancelled, history kept) and, when nothing was ever done on it, delete for good. Figma
 * draws none of this; the confirmations follow TL-12 (175:5067) and TL-13 (TD-033).
 */
export function MachineManage({
  machine,
  editHref,
}: {
  machine: {
    id: string
    label: string
    sectorId: string
    areaId: string
    openTasks: number
    canDelete: boolean
  }
  editHref: Route
}) {
  const t = useTranslations('floor')
  const router = useRouter()
  const [archiving, setArchiving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, startBusy] = useTransition()

  const run = (
    action: (id: string) => Promise<MachineManageResult>,
    done: string,
    close: () => void,
  ) => {
    setError(null)
    startBusy(async () => {
      const result = await action(machine.id)
      close()
      if (!result.ok) {
        setError(messageFor(t, result))
        return
      }
      toast.success(done)
      router.replace(areaHref(machine.sectorId, machine.areaId), { scroll: false })
      router.refresh()
    })
  }

  return (
    <section className="flex flex-col gap-3 border-t border-border-default pt-5">
      <h3 className="type-overline text-text-tertiary">{t('manageMachine')}</h3>
      {error ? <Banner tone="error" title={error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" asChild>
          <Link href={editHref} scroll={false}>
            <Pencil aria-hidden="true" />
            {t('editMachine')}
          </Link>
        </Button>
        <ConfirmDialog
          open={archiving}
          onOpenChange={setArchiving}
          trigger={
            <Button variant="secondary" icon={<Archive />}>
              {t('archiveMachine')}
            </Button>
          }
          tone="neutral"
          title={t('archiveTitle', { machine: machine.label })}
          message={t('archiveMessage')}
          impact={t('archiveImpact', { count: machine.openTasks })}
          confirmLabel={t('archiveMachine')}
          cancelLabel={t('cancel')}
          confirming={busy}
          onConfirm={() => {
            run(archiveMachineAction, t('archived', { machine: machine.label }), () => {
              setArchiving(false)
            })
          }}
        />
        {machine.canDelete ? (
          <ConfirmDialog
            open={deleting}
            onOpenChange={setDeleting}
            trigger={
              <Button variant="secondary" icon={<Trash2 />}>
                {t('deleteMachine')}
              </Button>
            }
            tone="destructive"
            title={t('deleteTitle', { machine: machine.label })}
            message={t('deleteMessage')}
            impact={t('deleteImpact')}
            confirmLabel={t('deleteMachine')}
            cancelLabel={t('cancel')}
            confirming={busy}
            onConfirm={() => {
              run(deleteMachineAction, t('deleted', { machine: machine.label }), () => {
                setDeleting(false)
              })
            }}
          />
        ) : null}
      </div>
      <p className="type-body-sm text-text-secondary">
        {machine.canDelete ? t('manageHelp') : t('manageHelpNoDelete')}
      </p>
    </section>
  )
}

export type EditableMachine = {
  id: string
  name: string
  sectorId: string
  sectorName: string
  areaId: string
  templateId: string
  openTasks: number
}

/** «Editar máquina» (#80): name, area within its sector, model. Not drawn in Figma (TD-033). */
export function EditMachinePanel({
  machine,
  areas,
  models,
  onClose,
}: {
  machine: EditableMachine
  areas: readonly { id: string; name: string; shortCode: string }[]
  models: readonly { id: string; name: string }[]
  onClose: () => void
}) {
  const t = useTranslations('floor')
  const router = useRouter()
  const nameRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(machine.name)
  const [areaId, setAreaId] = useState(machine.areaId)
  const [templateId, setTemplateId] = useState(machine.templateId)
  const [nameError, setNameError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()
  const area = areas.find((candidate) => candidate.id === areaId)
  const modelChanged = templateId !== machine.templateId

  const save = () => {
    setError(null)
    const trimmed = name.trim()
    if (!trimmed || trimmed.length > 40) {
      setNameError(trimmed ? t('errorMachineNameLong') : t('errorMachineName'))
      nameRef.current?.focus()
      return
    }
    setNameError(null)
    startSaving(async () => {
      const result = await updateMachineAction({
        id: machine.id,
        name: trimmed,
        areaId,
        templateId,
      })
      if (!result.ok) {
        if (result.error === 'duplicate') {
          setNameError(t('errorMachineNameTaken'))
          nameRef.current?.focus()
          return
        }
        setError(messageFor(t, result))
        return
      }
      toast.success(t('machineSaved', { machine: machineLabel(area?.shortCode ?? '', trimmed) }))
      const next = new URLSearchParams({
        sector: machine.sectorId,
        area: areaId,
        panel: 'machine',
        machine: machine.id,
      })
      router.replace(`/sectors?${next.toString()}` as Route, { scroll: false })
      router.refresh()
    })
  }

  return (
    <PagePanel
      open
      title={t('editMachine')}
      subtitle={[machine.sectorName, area?.name].filter(Boolean).join(' · ')}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button className="flex-1" onClick={save} loading={saving}>
            {t('save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <Input
          ref={nameRef}
          label={t('machineName')}
          value={name}
          maxLength={40}
          error={nameError ?? undefined}
          helper={
            area
              ? t('machineNameHelper', { label: machineLabel(area.shortCode, name.trim() || '…') })
              : undefined
          }
          onChange={(event) => {
            setName(event.target.value)
          }}
          autoComplete="off"
          required
        />
        <Select label={t('machineArea')} value={areaId} onValueChange={setAreaId}>
          {areas.map((candidate) => (
            <SelectItem key={candidate.id} value={candidate.id}>
              {candidate.name}
            </SelectItem>
          ))}
        </Select>
        <Select label={t('machineModel')} value={templateId} onValueChange={setTemplateId}>
          {models.map((candidate) => (
            <SelectItem key={candidate.id} value={candidate.id}>
              {candidate.name}
            </SelectItem>
          ))}
        </Select>
        {modelChanged ? (
          <Banner
            tone="info"
            icon={<Info />}
            title={t('modelChangeTitle')}
            description={t('modelChangeBody', { count: machine.openTasks })}
          />
        ) : null}
      </div>
    </PagePanel>
  )
}

/** «Restaurar» on an archived machine (#80). */
export function RestoreMachineButton({ id, label }: { id: string; label: string }) {
  const t = useTranslations('floor')
  const router = useRouter()
  const [restoring, startRestoring] = useTransition()
  return (
    <Button
      variant="secondary"
      icon={<RotateCcw />}
      loading={restoring}
      aria-label={t('restoreMachineNamed', { machine: label })}
      onClick={() => {
        startRestoring(async () => {
          const result = await restoreMachineAction(id)
          if (result.ok) {
            toast.success(t('restored', { machine: label }))
            router.refresh()
          } else {
            toast.error(
              result.error === 'duplicate' ? t('errorRestoreNameTaken') : messageFor(t, result),
            )
          }
        })
      }}
    >
      {t('restoreMachine')}
    </Button>
  )
}
