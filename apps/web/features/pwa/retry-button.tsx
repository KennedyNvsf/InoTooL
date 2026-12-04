'use client'

import { RefreshCw } from 'lucide-react'

import { Button } from '@/components/ui/button'

/** Reloads the page the person was trying to open. */
export function RetryButton({ label }: { label: string }) {
  return (
    <Button
      icon={<RefreshCw />}
      onClick={() => {
        window.location.reload()
      }}
    >
      {label}
    </Button>
  )
}
