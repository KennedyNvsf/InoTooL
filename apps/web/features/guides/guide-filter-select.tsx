'use client'

import type { Route } from 'next'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { Select, SelectItem } from '@/components/ui/select'

const ALL = 'all'

/**
 * Below 1280 px the sidebar is hidden, so the library is filtered here: everything, a model, or
 * PDFs or videos only. Hidden on desktop. The choice lives in the URL, like the sidebar's.
 */
export function GuideFilterSelect({ models }: { models: readonly { id: string; name: string }[] }) {
  const t = useTranslations('guides')
  const router = useRouter()
  const params = useSearchParams()
  const model = params.get('model')
  const type = params.get('type')
  const value = model ? `model:${model}` : type === 'pdf' || type === 'video' ? `type:${type}` : ALL

  return (
    <div className="desktop:hidden">
      <Select
        label={t('show')}
        value={value}
        onValueChange={(next) => {
          const [kind, id] = next.split(':')
          const query =
            kind === 'model' && id ? `?model=${id}` : kind === 'type' && id ? `?type=${id}` : ''
          router.push(`/guides${query}` as Route, { scroll: false })
        }}
      >
        <SelectItem value={ALL}>{t('all')}</SelectItem>
        {models.map((candidate) => (
          <SelectItem key={candidate.id} value={`model:${candidate.id}`}>
            {candidate.name}
          </SelectItem>
        ))}
        <SelectItem value="type:pdf">{t('kindPdf')}</SelectItem>
        <SelectItem value="type:video">{t('kindVideo')}</SelectItem>
      </Select>
    </div>
  )
}
