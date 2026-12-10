'use client'

import { Copy, Plus } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useTransition } from 'react'

import { Button } from '@/components/ui/button'
import { Select, SelectItem } from '@/components/ui/select'
import { toast } from '@/components/ui/toaster'

import { duplicateModelAction } from './actions'
import { useSettingsHref } from './use-settings-href'

/** «Duplicar»: copies the model's fields and plans as «… (cópia)» and opens the copy. */
export function DuplicateModelButton({
  modelId,
  modelName,
}: {
  modelId: string
  modelName: string
}) {
  const t = useTranslations('models')
  const router = useRouter()
  const hrefWith = useSettingsHref()
  const [duplicating, startDuplicating] = useTransition()

  const duplicate = () => {
    const name = t('copyName', { name: modelName })
    startDuplicating(async () => {
      const result = await duplicateModelAction(modelId, name)
      if (result.ok) {
        toast.success(t('duplicated', { name }))
        router.push(hrefWith({ model: result.id, field: null, edit: null }), { scroll: false })
        router.refresh()
      } else {
        toast.error(result.error === 'duplicate' ? t('errorDuplicate') : t('errorGeneric'))
      }
    })
  }

  return (
    <Button variant="secondary" icon={<Copy />} loading={duplicating} onClick={duplicate}>
      {t('duplicate')}
    </Button>
  )
}

/**
 * Below 1280 px the settings sidebar is hidden, so the model is picked here; the Team Lead also
 * adds a model from here. Hidden on desktop, where the sidebar lists the models.
 */
export function ModelSwitcher({
  models,
  selectedId,
  isLead,
}: {
  models: readonly { id: string; name: string }[]
  selectedId: string
  isLead: boolean
}) {
  const t = useTranslations('models')
  const router = useRouter()
  const hrefWith = useSettingsHref()

  return (
    <div className="flex flex-wrap items-end gap-2 desktop:hidden">
      <Select
        className="min-w-0 flex-1"
        label={t('models')}
        value={selectedId}
        onValueChange={(id) => {
          router.push(hrefWith({ model: id, field: null, edit: null }), { scroll: false })
        }}
      >
        {models.map((model) => (
          <SelectItem key={model.id} value={model.id}>
            {model.name}
          </SelectItem>
        ))}
      </Select>
      {isLead ? (
        <Button variant="secondary" asChild>
          <Link href={hrefWith({ edit: 'new-model', field: null })} scroll={false}>
            <Plus aria-hidden="true" />
            {t('addModel')}
          </Link>
        </Button>
      ) : null}
    </div>
  )
}
