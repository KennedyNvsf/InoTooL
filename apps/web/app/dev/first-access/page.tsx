import { notFound } from 'next/navigation'

import { FirstAccessView } from '@/features/first-access/first-access-view'
import { devRoutesEnabled } from '@/lib/dev-routes'

type Props = { searchParams: Promise<{ step?: string }> }

/**
 * Dev-only preview of first access (#27) with demo data, so the harness checks AC-05 and AC-06
 * at every size and language without a fresh account. 404 in deployed builds.
 */
export default async function FirstAccessPreviewPage({ searchParams }: Props) {
  if (!devRoutesEnabled()) notFound()
  const { step } = await searchParams
  return (
    <FirstAccessView
      step={step === '2' ? 2 : 1}
      fullName="João Ferreira"
      initials="JF"
      role="tecnico"
      email="joao.ferreira@example.test"
      workIdLast4="2087"
      sectors="Contínuos"
      lead="Ana Ribeiro"
      sharedDevice={false}
      vapidKey="BExampleVapidPublicKeyForThePreviewOnly"
    />
  )
}
