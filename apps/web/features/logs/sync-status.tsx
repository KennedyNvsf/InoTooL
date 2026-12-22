'use client'

import { CloudUpload } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useSyncExternalStore } from 'react'

import { Banner, BannerPresence } from '@/components/states/banner'
import { toast } from '@/components/ui/toaster'

import { flushQueue, QUEUE_EVENT, readQueue } from './queue'
import { QUEUE_RETRY_MS, queueStatus, type QueueStatus } from './queue-logic'

/**
 * Sync status (ADR-008, brief §10, #92). `SyncEngine` runs once in the app layout: it sends the
 * queue when the app opens, when the connection returns, when the tab comes back, and every
 * 30 s while anything is pending (no Background Sync: iOS has none). `SyncBanner` shows the
 * counter under «Sem ligação». Figma draws no counter: it reuses the Banner and TC-11's
 * «Por enviar» icon (TD-035).
 */

const EMPTY: QueueStatus = { pending: 0, failed: 0, stale: false }
let current: QueueStatus = EMPTY
const listeners = new Set<() => void>()

function publish(next: QueueStatus) {
  if (
    next.pending === current.pending &&
    next.failed === current.failed &&
    next.stale === current.stale
  ) {
    return
  }
  current = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useQueueStatus(): QueueStatus {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => EMPTY,
  )
}

export function SyncEngine({ personId }: { personId: string }) {
  const t = useTranslations('sync')
  const router = useRouter()

  useEffect(() => {
    let stopped = false
    let timer: number | undefined

    const refresh = async () => {
      const status = queueStatus(await readQueue(), personId, new Date())
      if (!stopped) publish(status)
      return status
    }

    const send = async () => {
      if (!navigator.onLine) return
      const before = current.pending
      const result = await flushQueue(personId)
      if (stopped) return
      // The log is saved as an extra one: say so, the Team Lead reviews it (offline conflict).
      for (const _ of result.conflicts) toast.success(t('conflict'))
      const status = await refresh()
      // Logs saved in the background change the lists: read them again.
      if (result.reached && status.pending < before) router.refresh()
    }

    const schedule = () => {
      window.clearInterval(timer)
      timer = window.setInterval(() => {
        if (current.pending > 0) void send()
      }, QUEUE_RETRY_MS)
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') void send()
    }
    const onChange = () => {
      void refresh()
    }
    const onOnline = () => {
      void send()
    }

    void refresh().then(() => send())
    schedule()
    window.addEventListener('online', onOnline)
    window.addEventListener(QUEUE_EVENT, onChange)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.removeEventListener('online', onOnline)
      window.removeEventListener(QUEUE_EVENT, onChange)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [personId, router, t])

  return null
}

/** «2 registos por enviar», the 12-hour warning, or logs the server refused. */
export function SyncBanner({ className }: { className?: string }) {
  const t = useTranslations('sync')
  const { pending, failed, stale } = useQueueStatus()

  const banner =
    failed > 0 ? (
      <Banner
        key="failed"
        tone="error"
        title={t('failedTitle', { count: failed })}
        description={t('failedBody')}
        className={className}
      />
    ) : stale ? (
      <Banner
        key="stale"
        tone="warning"
        title={t('staleTitle', { count: pending })}
        description={t('staleBody')}
        className={className}
      />
    ) : pending > 0 ? (
      <Banner
        key="pending"
        tone="info"
        icon={<CloudUpload />}
        title={t('pendingTitle', { count: pending })}
        description={t('pendingBody')}
        className={className}
      />
    ) : null

  return <BannerPresence>{banner}</BannerPresence>
}
