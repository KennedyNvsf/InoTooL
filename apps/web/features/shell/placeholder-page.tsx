import { Construction } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/states/empty-state'

import { PageHeader } from './page-header'

export type PlaceholderSection = 'overview' | 'myTasks' | 'tasks' | 'guides' | 'team' | 'profile'

export async function placeholderMetadata(section: PlaceholderSection): Promise<Metadata> {
  const t = await getTranslations('shell.pages')
  return { title: t(`${section}.title`) }
}

/**
 * A shell section whose screen arrives in a later milestone (brief §26). It says so plainly
 * instead of showing a dead end or invented content.
 */
export async function PlaceholderPage({ section }: { section: PlaceholderSection }) {
  const t = await getTranslations('shell.pages')

  return (
    <>
      <PageHeader title={t(`${section}.title`)} summary={t(`${section}.summary`)} />
      <EmptyState
        icon={<Construction />}
        title={t('comingTitle')}
        description={t(`${section}.coming`)}
      />
    </>
  )
}
