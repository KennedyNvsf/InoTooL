'use client'

import { Download, Share } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'

import { Banner, BannerPresence } from '@/components/states/banner'

import {
  INSTALL_DISMISSED_KEY,
  installOffer,
  isAppleMobile,
  isSafari,
  type InstallContext,
} from './install-logic'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function isInstallPrompt(event: Event): event is BeforeInstallPromptEvent {
  return 'prompt' in event && typeof event.prompt === 'function'
}

/**
 * The browser's install offer, kept from the moment this module loads: Chrome can fire
 * `beforeinstallprompt` before React mounts the banner, and it fires only once per page.
 */
let deferred: BeforeInstallPromptEvent | null = null
/** Dismissed during this visit, even where storage is blocked. */
let dismissedNow = false
const listeners = new Set<() => void>()
const emit = () => {
  for (const listener of listeners) listener()
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    if (!isInstallPrompt(event)) return
    // Our banner offers it instead of the browser's mini-infobar.
    event.preventDefault()
    deferred = event
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    emit()
  })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function readContext(): InstallContext {
  const nav = navigator as Navigator & { standalone?: boolean }
  let dismissed = dismissedNow
  try {
    dismissed ||= localStorage.getItem(INSTALL_DISMISSED_KEY) === '1'
  } catch {
    // Storage blocked (private mode): the banner shows; dismissing hides it for this visit.
  }
  return {
    standalone: window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true,
    dismissed,
    canPrompt: deferred !== null,
    appleMobile: isAppleMobile(navigator.userAgent, navigator.maxTouchPoints),
    safari: isSafari(navigator.userAgent),
  }
}

/**
 * «Instale o InoTooL» (#97, design request R2: not drawn yet, so it is the Banner pattern; see
 * TD-039). Android and desktop Chrome: «Instalar» opens the browser's dialog. Safari on iPhone
 * and iPad: how to add it to the home screen. Hidden once installed; «Agora não» hides it on this
 * device for good.
 */
export function InstallBanner({ className }: { className?: string }) {
  const t = useTranslations('install')
  // A string or null, so the snapshot is stable; nothing on the server (device facts are
  // browser-only), so the banner appears after hydration without a mismatch.
  const offer = useSyncExternalStore(
    subscribe,
    () => installOffer(readContext()),
    () => null,
  )

  const dismiss = () => {
    dismissedNow = true
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, '1')
    } catch {
      // Not remembered on the device; it hides for this visit.
    }
    emit()
  }

  const install = async () => {
    const prompt = deferred
    if (!prompt) return
    await prompt.prompt()
    const { outcome } = await prompt.userChoice
    deferred = null
    emit()
    if (outcome === 'accepted') dismiss()
  }

  return (
    <BannerPresence>
      {offer ? (
        <Banner
          key={offer}
          tone="info"
          icon={offer === 'ios' ? <Share /> : <Download />}
          title={t('title')}
          description={offer === 'ios' ? t('iosBody') : t('promptBody')}
          action={
            offer === 'prompt'
              ? {
                  label: t('install'),
                  onClick: () => {
                    void install()
                  },
                }
              : undefined
          }
          dismiss={{ label: t('dismiss'), onDismiss: dismiss }}
          className={className}
        />
      ) : null}
    </BannerPresence>
  )
}
