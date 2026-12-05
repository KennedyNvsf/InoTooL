import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { PAGE_PANEL_SLOT } from '@/features/shell/panel-url'
import { PageHeader } from '@/features/shell/page-header'
import { AddPersonButton, TeamView } from '@/features/team/team-view'
import type { TeamPerson } from '@/features/team/types'
import { devRoutesEnabled } from '@/lib/dev-routes'

const SECTORS = [
  { id: '00000000-0000-4000-8000-000000001001', name: 'Laminadores' },
  { id: '00000000-0000-4000-8000-000000001002', name: 'Contínuos' },
]

function person(
  id: string,
  fullName: string,
  workIdLast4: string,
  role: TeamPerson['role'],
  sectorIds: string[] = [],
  isActive = true,
): TeamPerson {
  const [first = '', last = ''] = fullName.split(' ')
  return {
    id,
    fullName,
    initials: `${first.charAt(0)}${last.charAt(0)}`,
    email: `${first.toLowerCase()}.${last.toLowerCase()}@example.test`,
    workIdLast4,
    role,
    isActive,
    sectorIds,
    addedBy: 'Ana Ribeiro',
    addedAt: '2026-10-02T09:00:00Z',
  }
}

const PEOPLE: TeamPerson[] = [
  person('p1', 'Ana Ribeiro', '1001', 'team_lead'),
  person('p2', 'Carla Lopes', '3001', 'consulta'),
  person('p3', 'João Ferreira', '2087', 'tecnico', [SECTORS[1]?.id ?? '']),
  person(
    'p4',
    'Rui Costa',
    '2054',
    'tecnico',
    SECTORS.map((sector) => sector.id),
  ),
  person('p5', 'Sara Pinto', '2112', 'tecnico', [SECTORS[0]?.id ?? '']),
  person('p6', 'Tiago Alves', '2133', 'tecnico'),
  person('p7', 'Hugo Sousa', '2160', 'tecnico', [], false),
]

/**
 * Dev-only preview of Team TL-03 (#29) with demo people, for screenshots and the harness: open a
 * person with `?person=p3`, the add form with `?person=new`. 404 in deployed builds.
 */
export default async function TeamPreviewPage() {
  if (!devRoutesEnabled()) notFound()
  const t = await getTranslations('team')
  return (
    <div className="flex h-dvh">
      <main className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 tablet:px-6 desktop:px-8 desktop:py-8">
        <PageHeader
          overline={t('overline')}
          title={t('title')}
          summary={t('summary', { people: 6, tecnicos: 4, leads: 1, consulta: 1 })}
          actions={<AddPersonButton />}
        />
        <TeamView people={PEOPLE} sectors={SECTORS} meId="p1" />
      </main>
      <div id={PAGE_PANEL_SLOT} className="contents" />
    </div>
  )
}
