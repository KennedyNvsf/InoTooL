'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState, useTransition } from 'react'

import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import { cn } from '@/lib/utils'

import { removePushSubscriptionAction, savePushSubscriptionAction } from './push-actions'
import { pushSupport, vapidKeyBytes, type PushSupport } from './push-support'

type Status = PushSupport | 'checking'

function readSupport(): PushSupport {
  const nav = navigator as Navigator & { standalone?: boolean }
  return pushSupport({
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPushManager: 'PushManager' in window,
    hasNotification: 'Notification' in window,
    permission: 'Notification' in window ? Notification.permission : null,
    isAppleMobile:
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1),
    isStandalone:
      window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true,
  })
}

/** The app's service worker, or null where there is none (`next dev`, blocked by the browser). */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  return (await navigator.serviceWorker.getRegistration('/')) ?? null
}

/**
 * «Notificações no telemóvel» (#96, design request R1: the WhatsApp card becomes push). Turning
 * it on asks the browser's permission, subscribes this device with the VAPID key and saves the
 * subscription; off unsubscribes and removes it. The state is this device's only. Pages hide it
 * on shared devices (brief §11).
 */
export function usePushToggle(vapidKey: string) {
  const t = useTranslations('push')
  const [status, setStatus] = useState<Status>('checking')
  const [on, setOn] = useState(false)
  const [busy, startTransition] = useTransition()

  useEffect(() => {
    // An object, so the async check sees the cleanup's change after the component unmounts.
    const mounted = { current: true }
    const support = readSupport()
    void (async () => {
      if (support !== 'supported') {
        setStatus(support)
        return
      }
      const reg = await registration()
      const subscription = reg ? await reg.pushManager.getSubscription() : null
      if (!mounted.current) return
      setStatus(reg ? 'supported' : 'unsupported')
      setOn(subscription !== null)
    })()
    return () => {
      mounted.current = false
    }
  }, [])

  const turnOn = async () => {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      if (permission === 'denied') setStatus('denied')
      return
    }
    const reg = await registration()
    if (!reg) {
      setStatus('unsupported')
      return
    }
    const subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: vapidKeyBytes(vapidKey),
    })
    const json = subscription.toJSON()
    const { ok } = await savePushSubscriptionAction({
      endpoint: json.endpoint,
      keys: json.keys,
      userAgent: navigator.userAgent.slice(0, 300),
    })
    if (!ok) {
      await subscription.unsubscribe()
      throw new Error('save failed')
    }
    setOn(true)
  }

  const turnOff = async () => {
    const reg = await registration()
    const subscription = reg ? await reg.pushManager.getSubscription() : null
    if (subscription) {
      const { ok } = await removePushSubscriptionAction(subscription.endpoint)
      if (!ok) throw new Error('remove failed')
      await subscription.unsubscribe()
    }
    setOn(false)
  }

  return {
    on,
    disabled: status !== 'supported' || busy,
    title: t('title'),
    description:
      status === 'supported'
        ? on
          ? t('on')
          : t('off')
        : status === 'checking'
          ? t('off')
          : t(status),
    toggle: (next: boolean) => {
      startTransition(async () => {
        try {
          await (next ? turnOn() : turnOff())
        } catch {
          toast.error(t('error'))
        }
      })
    },
  }
}

/** The profile's row (TC-13), next to the email switch. */
export function PushToggle({ vapidKey, className }: { vapidKey: string; className?: string }) {
  const push = usePushToggle(vapidKey)
  return (
    <div className={cn('flex items-center gap-3 py-3', className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="type-m-label text-text-primary">{push.title}</span>
        <span className="type-body-sm text-text-secondary" aria-live="polite">
          {push.description}
        </span>
      </div>
      <Switch
        label={push.title}
        checked={push.on}
        disabled={push.disabled}
        className="[&>span:first-child]:sr-only"
        onCheckedChange={push.toggle}
      />
    </div>
  )
}
