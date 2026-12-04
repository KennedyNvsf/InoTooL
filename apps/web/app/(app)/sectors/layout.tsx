import type { ReactNode } from 'react'

import { MachineTree } from '@/features/shell/machine-tree'
import { ShellMain } from '@/features/shell/shell-main'

/** Sector pages: the sector → area → machine tree beside the content (desktop). */
export default function SectorsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <MachineTree />
      <ShellMain>{children}</ShellMain>
    </>
  )
}
