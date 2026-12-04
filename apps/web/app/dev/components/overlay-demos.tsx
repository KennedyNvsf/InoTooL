'use client'

import { Archive, Clock, Copy, Ellipsis, Pencil, Plus, SlidersHorizontal } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { Banner, BannerPresence } from '@/components/states/banner'
import { EmptyState, NoResults } from '@/components/states/empty-state'
import { Skeleton } from '@/components/states/skeleton'
import { Button, IconButton } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Menu, MenuItem, MenuSeparator, Popover } from '@/components/ui/menu'
import { Sheet, SheetBody, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { toast } from '@/components/ui/toaster'

/** Overlays and state patterns for the dev gallery (ticket #6). */

export function DialogDemo() {
  const t = useTranslations('gallery')
  const s = useTranslations('states')
  const [open, setOpen] = useState(false)

  return (
    <div className="flex flex-wrap gap-3">
      <ConfirmDialog
        tone="destructive"
        open={open}
        onOpenChange={setOpen}
        trigger={<Button variant="destructive">{t('removeField')}</Button>}
        title={t('removeFieldTitle')}
        message={t('removeFieldMessage')}
        impact={t('removeFieldImpact')}
        confirmLabel={t('removeField')}
        cancelLabel={s('cancel')}
        onConfirm={() => {
          setOpen(false)
        }}
      />
      <ConfirmDialog
        tone="neutral"
        trigger={<Button variant="secondary">{t('leave')}</Button>}
        title={t('leaveTitle')}
        message={t('leaveMessage')}
        confirmLabel={t('leave')}
        cancelLabel={s('cancel')}
        onConfirm={() => undefined}
      />
    </div>
  )
}

export function SheetDemo() {
  const t = useTranslations('gallery')
  const s = useTranslations('states')

  return (
    <div>
      <Sheet
        closeLabel={s('close')}
        trigger={<Button variant="secondary">{t('openSheet')}</Button>}
      >
        <SheetHeader title={t('sheetTitle')} subtitle={t('sheetSubtitle')} />
        <SheetBody>
          <p className="type-body text-text-secondary">{t('sheetBody')}</p>
        </SheetBody>
        <SheetFooter>
          <Button variant="secondary">{t('reassign')}</Button>
          <Button>{t('primary')}</Button>
        </SheetFooter>
      </Sheet>
    </div>
  )
}

export function MenuDemo() {
  const t = useTranslations('gallery')

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Menu trigger={<IconButton label={t('moreActions')} icon={<Ellipsis />} />} align="start">
        <MenuItem icon={<Pencil />}>{t('edit')}</MenuItem>
        <MenuItem icon={<Copy />}>{t('duplicate')}</MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Archive />} destructive>
          {t('archive')}
        </MenuItem>
      </Menu>
      <Popover
        label={t('filters')}
        trigger={
          <Button variant="secondary" icon={<SlidersHorizontal />}>
            {t('filters')}
          </Button>
        }
      >
        <p className="type-body text-text-secondary">{t('filtersBody')}</p>
      </Popover>
    </div>
  )
}

export function ToastDemo() {
  const t = useTranslations('gallery')
  const s = useTranslations('states')

  return (
    <div className="flex flex-wrap gap-3">
      <Button
        variant="secondary"
        onClick={() =>
          toast.success(t('toastSuccessText'), { label: t('viewLog'), onClick: () => undefined })
        }
      >
        {t('toastSuccess')}
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast.error(t('toastErrorText'), { label: s('retry'), onClick: () => undefined })
        }
      >
        {t('toastError')}
      </Button>
    </div>
  )
}

export function SkeletonDemo() {
  const t = useTranslations('gallery')
  const [round, setRound] = useState(0)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button
          variant="secondary"
          size="md"
          onClick={() => {
            setRound((value) => value + 1)
          }}
        >
          {t('showSkeleton')}
        </Button>
      </div>
      <div key={round} className="flex flex-col gap-6">
        <Skeleton type="row" count={2} label={t('loadingTasks')} />
        <div className="grid gap-4 tablet:grid-cols-2">
          <Skeleton type="card" label={t('loadingTasks')} />
          <Skeleton type="stat" label={t('loadingTasks')} />
        </div>
      </div>
    </div>
  )
}

export function EmptyDemo() {
  const t = useTranslations('gallery')
  const s = useTranslations('states')

  return (
    <div className="grid gap-6 rounded-md border border-border-default tablet:grid-cols-3">
      <EmptyState
        title={t('emptyTitle')}
        description={t('emptyBody')}
        action={<Button icon={<Plus />}>{t('addMachine')}</Button>}
      />
      <EmptyState title={t('emptyTitle')} description={t('emptyViewerBody')} />
      <NoResults
        title={s('noResultsTitle')}
        description={t('noResultsBody')}
        clearAction={<Button variant="secondary">{s('clearFilters')}</Button>}
      />
    </div>
  )
}

export function BannerDemo() {
  const t = useTranslations('gallery')
  const s = useTranslations('states')
  const [showError, setShowError] = useState(true)
  const noop = () => undefined

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Button
          variant="secondary"
          size="md"
          onClick={() => {
            setShowError((value) => !value)
          }}
        >
          {t('toggleBanner')}
        </Button>
      </div>
      <BannerPresence>
        {showError ? (
          <Banner
            key="error"
            tone="error"
            title={t('loadErrorTitle')}
            description={t('loadErrorBody')}
            action={{ label: s('retry'), onClick: noop }}
          />
        ) : null}
      </BannerPresence>
      <Banner
        tone="info"
        icon={<Clock />}
        title={t('sessionTitle')}
        description={t('sessionBody')}
        action={{ label: t('view'), onClick: noop }}
      />
      <Banner
        tone="warning"
        title={t('pendingTitle')}
        description={t('pendingBody')}
        action={{ label: t('sendNow'), onClick: noop }}
      />
      <Banner
        tone="success"
        title={t('sentTitle')}
        description={t('sentBody')}
        action={{ label: t('view'), onClick: noop }}
      />
      <Banner
        tone="offline"
        title={s('offlineTitle')}
        description={s('offlineBody')}
        action={{ label: t('view'), onClick: noop }}
      />
    </div>
  )
}
