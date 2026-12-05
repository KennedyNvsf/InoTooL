'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Loader } from '@/components/ui/loader'

import { openingPhase, SLOW_AFTER_MS, type OpeningPhase } from './opening-phase'

/**
 * Opening screen (Figma AC-07 phone, AC-09 desktop): the loader, the wordmark and «A preparar as
 * suas tarefas…». After 8 s it becomes AC-08: «Está a demorar mais do que o normal», «Tentar de
 * novo» and the reassurance that logs saved on the device aren't lost. Not yet wired as a route
 * fallback: a root loading.tsx streams every page and the shell flickers through it (TD-023);
 * it is shown by the offline app start in M4. `startPhase` lets the preview show a phase at once.
 */
export function OpeningScreen({ startPhase }: { startPhase?: OpeningPhase }) {
  const t = useTranslations('loading')
  const [phase, setPhase] = useState<OpeningPhase>(startPhase ?? 'hidden')

  useEffect(() => {
    if (startPhase) return
    const started = Date.now()
    const tick = () => {
      setPhase(openingPhase(Date.now() - started))
    }
    const timers = [window.setTimeout(tick, 300), window.setTimeout(tick, SLOW_AFTER_MS)]
    return () => {
      for (const timer of timers) window.clearTimeout(timer)
    }
  }, [startPhase])

  return (
    <div
      role="status"
      aria-busy={phase !== 'slow'}
      className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-bg-default px-4 text-center"
    >
      {phase === 'hidden' ? null : (
        <>
          <Loader size="lg" immediate />
          <span className="font-logo text-[1rem] leading-none font-bold text-text-primary">
            InoTooL
          </span>
          {phase === 'opening' ? (
            <p className="type-body-sm text-text-tertiary">{t('preparing')}</p>
          ) : (
            <>
              <p className="type-body-sm text-text-tertiary">{t('slow')}</p>
              <Button
                variant="secondary"
                onClick={() => {
                  window.location.reload()
                }}
              >
                {t('retry')}
              </Button>
              <p className="type-body-sm text-text-tertiary">{t('kept')}</p>
            </>
          )}
        </>
      )}
    </div>
  )
}
