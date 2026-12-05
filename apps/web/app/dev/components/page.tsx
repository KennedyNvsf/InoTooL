import { Mail, Plus } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { devRoutesEnabled } from '@/lib/dev-routes'

import {
  IconButtonDemo,
  LoadingButtonDemo,
  SelectDemo,
  SharedSessionDemo,
  StatusDemo,
  SwitchDemo,
  TabsDemo,
} from './gallery-demos'
import {
  BannerDemo,
  DialogDemo,
  EmptyDemo,
  MenuDemo,
  SheetDemo,
  SkeletonDemo,
  ToastDemo,
} from './overlay-demos'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('gallery')
  return { title: t('title') }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-border-default pt-6">
      <h2 className="type-m-heading text-text-primary tablet:type-heading">{title}</h2>
      {children}
    </section>
  )
}

/**
 * Dev-only gallery of the base components (ticket #5), checked by the e2e harness at every
 * viewport and language. 404 in deployed builds (`lib/dev-routes.ts`).
 */
export default async function ComponentGalleryPage() {
  if (!devRoutesEnabled()) notFound()
  const t = await getTranslations('gallery')
  const variants = ['primary', 'secondary', 'ghost', 'destructive'] as const

  return (
    <main className="mx-auto flex max-w-content-max flex-col gap-8 px-4 py-8 tablet:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="type-m-title text-text-primary tablet:type-title-l">{t('title')}</h1>
        <p className="type-m-body text-text-secondary tablet:type-body">{t('lead')}</p>
      </header>

      <Section title={t('buttons')}>
        {(['md', 'lg'] as const).map((size) => (
          <div key={size} className="flex flex-wrap items-center gap-3">
            {variants.map((variant) => (
              <Button key={variant} variant={variant} size={size}>
                {t(variant)}
              </Button>
            ))}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button icon={<Plus />}>{t('add')}</Button>
          {variants.map((variant) => (
            <Button key={variant} variant={variant} disabled>
              {t('disabled')}
            </Button>
          ))}
        </div>
        <LoadingButtonDemo />
        <IconButtonDemo />
      </Section>

      <Section title={t('forms')}>
        <div className="grid gap-6 tablet:grid-cols-2">
          <Input
            label={t('emailLabel')}
            helper={t('emailHelper')}
            placeholder={t('emailPlaceholder')}
            type="email"
            icon={<Mail />}
          />
          <Input
            label={t('emailLabel')}
            error={t('emailError')}
            defaultValue={t('emailPlaceholder')}
            type="email"
          />
          <Input
            label={t('workIdLabel')}
            helper={t('workIdDisabledHelper')}
            defaultValue="40213"
            disabled
          />
          <Input label={t('workIdLabel')} size="md" inputMode="numeric" />
        </div>
        <SelectDemo />
        <div className="flex flex-col">
          <Checkbox label={t('beltsChecked')} />
          <Checkbox label={t('keepSignedIn')} defaultChecked />
          <Checkbox label={t('lockedItem')} disabled />
          <Checkbox label={t('lockedItem')} defaultChecked disabled />
        </div>
        <SwitchDemo />
      </Section>

      <Section title={t('status')}>
        <StatusDemo />
      </Section>

      <Section title={t('tabs')}>
        <TabsDemo />
      </Section>

      <Section title={t('overlays')}>
        <DialogDemo />
        <SheetDemo />
        <MenuDemo />
        <ToastDemo />
      </Section>

      <Section title={t('sharedSession')}>
        <SharedSessionDemo />
      </Section>

      <Section title={t('states')}>
        <BannerDemo />
        <EmptyDemo />
        <SkeletonDemo />
      </Section>
    </main>
  )
}
