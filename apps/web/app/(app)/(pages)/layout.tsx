import type { ReactNode } from 'react'

import { ShellMain } from '@/features/shell/shell-main'

/** Pages without a sector context: no sidebar. */
export default function PagesLayout({ children }: { children: ReactNode }) {
  return <ShellMain>{children}</ShellMain>
}
