import { notFound } from 'next/navigation'

import { OpeningScreen } from '@/features/shell/opening-screen'
import { devRoutesEnabled } from '@/lib/dev-routes'

type Props = { searchParams: Promise<{ phase?: string }> }

/**
 * Dev-only preview of the opening screen (#40): AC-07/09 by default, AC-08 with `?phase=slow`,
 * for screenshots and the harness. 404 in deployed builds.
 */
export default async function LoadingPreviewPage({ searchParams }: Props) {
  if (!devRoutesEnabled()) notFound()
  const { phase } = await searchParams
  return (
    <main>
      <h1 className="sr-only">InoTooL</h1>
      <OpeningScreen startPhase={phase === 'slow' ? 'slow' : 'opening'} />
    </main>
  )
}
