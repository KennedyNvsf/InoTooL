'use client'

import { Calendar, ChevronDown, Gauge } from 'lucide-react'
import { useTranslations } from 'next-intl'

import type { TemplateField } from '@inotool/validation'

/**
 * «Como o técnico vê» (Figma TL-05 panel): a still picture of the field as the log form will show
 * it, so the Team Lead sees the effect of each setting. Not interactive: the real controls are the
 * log form's (M4). Hidden from assistive tech; the form above already says everything.
 */
export function FieldPreview({ field }: { field: TemplateField }) {
  const t = useTranslations('models')
  const box =
    'flex min-h-control-md items-center gap-2 rounded-sm border border-border-default bg-bg-default px-3 type-body text-text-primary'

  return (
    <div aria-hidden="true" className="flex flex-col gap-2 rounded-md bg-bg-subtle p-3">
      <p className="type-label-sm text-text-primary">
        {field.label || '—'}
        {field.required ? ' *' : ''}
      </p>
      {field.type === 'number' ? (
        <div className={box}>
          {field.updatesHours ? <Gauge className="size-4 text-icon-default" /> : null}
          <span className="flex-1">{(0).toFixed(field.decimals ?? 0)}</span>
          {field.unit ? <span className="text-text-secondary">{field.unit}</span> : null}
        </div>
      ) : null}
      {field.type === 'check' ? (
        <div className="flex items-center gap-2 type-body text-text-primary">
          <span className="size-4 rounded-xs border border-border-strong bg-bg-default" />
          {t('previewYes')}
        </div>
      ) : null}
      {field.type === 'text' ? <div className={`${box} min-h-16`} /> : null}
      {field.type === 'choice' ? (
        <div className={box}>
          <span className="flex-1 text-text-tertiary">{t('previewChoose')}</span>
          <ChevronDown className="size-4 text-icon-default" />
        </div>
      ) : null}
      {field.type === 'date' ? (
        <div className={box}>
          <Calendar className="size-4 text-icon-default" />
          <span className="flex-1 text-text-tertiary">dd/mm/aaaa</span>
        </div>
      ) : null}
      {field.help ? <p className="type-body-sm text-text-secondary">{field.help}</p> : null}
    </div>
  )
}
