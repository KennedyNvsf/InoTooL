'use client'

import { ChevronRight, GripVertical } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useId, useState, useTransition, type KeyboardEvent } from 'react'

import type { TemplateField } from '@inotool/validation'

import { Tag } from '@/components/ui/tag'
import { toast } from '@/components/ui/toaster'
import { cn } from '@/lib/utils'

import { reorderFieldsAction } from './actions'
import { FieldIcon } from './field-icon'
import { moveField, orderFields } from './types'
import { useSettingsHref } from './use-settings-href'

type Translate = ReturnType<typeof useTranslations<'models'>>

/** «Número · h · atualiza as horas da máquina», «Escolha · 3 opções». */
export function fieldSummary(t: Translate, field: TemplateField): string {
  const parts = [t(`type.${field.type}`)]
  if (field.type === 'number') {
    if (field.unit) parts.push(field.unit)
    if (field.updatesHours) parts.push(t('updatesHoursShort'))
  }
  if (field.type === 'choice') parts.push(t('optionsCount', { count: field.options.length }))
  return parts.join(' · ')
}

/**
 * The log fields of a model (Figma TL-05 88:1634). For the Team Lead each row opens the field in
 * the panel, and the grip reorders: drag with a mouse, or Alt + ↑/↓ on the focused grip. Each new
 * order publishes a new version; the list shows the new order at once and rolls back on failure.
 */
export function FieldList({
  modelId,
  version,
  fields,
  isLead,
}: {
  modelId: string
  version: number
  fields: readonly TemplateField[]
  isLead: boolean
}) {
  const t = useTranslations('models')
  const router = useRouter()
  const hrefWith = useSettingsHref()
  const selectedId = useSearchParams().get('field')
  const hintId = useId()
  const [order, setOrder] = useState<readonly TemplateField[]>(fields)
  const [dragging, setDragging] = useState<string | null>(null)
  const [, startSaving] = useTransition()

  const save = (next: TemplateField[], focusId?: string) => {
    const previous = order
    setOrder(next)
    if (focusId) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>(`[data-field-grip="${focusId}"]`)?.focus()
      })
    }
    startSaving(async () => {
      const result = await reorderFieldsAction(
        modelId,
        version,
        next.map((field) => field.id),
      )
      if (result.ok) {
        toast.success(t('moved'))
      } else {
        setOrder(previous)
        toast.error(result.error === 'stale' ? t('errorStale') : t('errorGeneric'))
      }
      router.refresh()
    })
  }

  const onGripKey = (event: KeyboardEvent, id: string) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
    event.preventDefault()
    const next = moveField(order, id, event.key === 'ArrowUp' ? 'up' : 'down')
    if (next.some((field, index) => field.id !== order[index]?.id)) save(next, id)
  }

  const onDrop = (targetId: string) => {
    if (!dragging || dragging === targetId) return
    const ids = order.map((field) => field.id).filter((id) => id !== dragging)
    const from = order.findIndex((field) => field.id === dragging)
    const to = order.findIndex((field) => field.id === targetId)
    ids.splice(ids.indexOf(targetId) + (from < to ? 1 : 0), 0, dragging)
    save(orderFields(order, ids))
  }

  return (
    <>
      {isLead ? (
        <p id={hintId} className="sr-only">
          {t('moveHint')}
        </p>
      ) : null}
      <ul className="overflow-hidden rounded-md border border-border-default bg-bg-default">
        {order.map((field) => {
          const selected = field.id === selectedId
          const body = (
            <>
              <FieldIcon type={field.type} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="type-body break-words text-text-primary">{field.label}</span>
                <span className="type-body-sm text-text-secondary">{fieldSummary(t, field)}</span>
              </span>
              {field.required ? <Tag>{t('required')}</Tag> : null}
            </>
          )
          return (
            <li
              key={field.id}
              onDragOver={(event) => {
                if (dragging) event.preventDefault()
              }}
              onDrop={(event) => {
                event.preventDefault()
                onDrop(field.id)
              }}
              className={cn(
                'flex items-center border-b border-border-default last:border-b-0',
                selected && 'bg-bg-selected',
                dragging === field.id && 'opacity-50',
              )}
            >
              {isLead ? (
                <button
                  type="button"
                  draggable
                  data-field-grip={field.id}
                  aria-label={t('moveField', { name: field.label })}
                  aria-describedby={hintId}
                  onKeyDown={(event) => {
                    onGripKey(event, field.id)
                  }}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move'
                    setDragging(field.id)
                  }}
                  onDragEnd={() => {
                    setDragging(null)
                  }}
                  className="flex h-full min-h-control-lg w-11 shrink-0 cursor-grab items-center justify-center self-stretch text-icon-default desktop:w-8 [&_svg]:size-4"
                >
                  <GripVertical aria-hidden="true" />
                </button>
              ) : null}
              {isLead ? (
                <Link
                  href={hrefWith({ model: modelId, field: field.id, edit: null })}
                  scroll={false}
                  aria-current={selected ? 'true' : undefined}
                  className={cn(
                    'flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pr-3',
                    !selected && 'hover:bg-bg-muted',
                  )}
                >
                  {body}
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-icon-default" />
                </Link>
              ) : (
                <div className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-2">
                  {body}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
