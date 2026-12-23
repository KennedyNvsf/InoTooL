import { notFound } from 'next/navigation'
import { getLocale } from 'next-intl/server'

import { ProfileView } from '@/features/profile/profile-view'
import { devRoutesEnabled } from '@/lib/dev-routes'

/**
 * Dev-only preview of profile TC-13 (#28) with demo data, for screenshots and the harness (the
 * real page is also in the harness, signed in). 404 in deployed builds.
 */
export default async function ProfilePreviewPage() {
  if (!devRoutesEnabled()) notFound()
  const locale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const pt = locale === 'pt'
  return (
    <main className="px-4 py-6 tablet:px-6 desktop:px-8 desktop:py-8">
      <ProfileView
        fullName="João Ferreira"
        initials="JF"
        roleLabel={pt ? 'Técnico' : 'Technician'}
        workIdLast4="2087"
        email="joao.ferreira@example.test"
        sectors="Contínuos"
        lead="Ana Ribeiro"
        emailEnabled
        locale={locale}
        vapidKey="BExampleVapidPublicKeyForThePreviewOnly"
        sessions={[
          {
            id: 'here',
            current: true,
            shared: false,
            mobile: true,
            browser: 'Safari',
            os: 'iPhone',
            when: pt ? 'agora' : 'now',
          },
          {
            id: 'laptop',
            current: false,
            shared: true,
            mobile: false,
            browser: 'Chrome',
            os: 'Windows',
            when: '05/12 · 07:58',
          },
        ]}
      />
    </main>
  )
}
