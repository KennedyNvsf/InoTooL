import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { GuideLibrary } from '@/features/guides/guide-library'
import { GuidePanels } from '@/features/guides/guide-panels'
import { getGuides } from '@/features/guides/queries'
import { readGuideFilter } from '@/features/guides/types'
import { getModels } from '@/features/models/queries'
import { getCurrentPerson } from '@/lib/auth/current-person'

type GuidesPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

function readParam(raw: Record<string, string | string[] | undefined>, key: string) {
  const value = raw[key]
  return typeof value === 'string' ? value : null
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('guides')
  return { title: t('title') }
}

/**
 * Guias (#63). TL-10 (Figma 161:3246): the library by machine model (`?model=`, `?type=pdf|video`),
 * a guide open in the panel (`?guide=<id>`), and the Team Lead adding or editing one
 * (`?edit=new | <id>`). Everyone active may look; only the Team Lead sees the actions.
 */
export default async function GuidesPage({ searchParams }: GuidesPageProps) {
  const me = await getCurrentPerson()
  if (!me) redirect('/sign-in')
  const isLead = me.role === 'team_lead'
  const raw = await searchParams
  const [guides, models] = await Promise.all([getGuides(), getModels()])

  return (
    <>
      <GuideLibrary
        guides={guides}
        models={models.map((model) => ({ id: model.id, name: model.name }))}
        filter={readGuideFilter({ model: readParam(raw, 'model'), type: readParam(raw, 'type') })}
        selectedId={readParam(raw, 'guide')}
        isLead={isLead}
      />
      <GuidePanels
        guides={guides}
        models={models.map((model) => ({
          id: model.id,
          name: model.name,
          machines: model.machines.length,
          plans: model.plans.map((plan) => ({ id: plan.id, name: plan.name })),
        }))}
        isLead={isLead}
      />
    </>
  )
}
