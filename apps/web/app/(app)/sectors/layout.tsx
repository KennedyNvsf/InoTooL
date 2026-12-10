import type { ReactNode } from 'react'

import { getFloor } from '@/features/floor/queries'
import { MachineTree } from '@/features/shell/machine-tree'
import { ShellMain } from '@/features/shell/shell-main'

/**
 * Sector pages: the sector → area → machine tree beside the content (desktop). The floor is read
 * here and in the page from one cached request (#64); `router.refresh()` after a change
 * re-renders this layout too, so a new sector or area shows in the tree at once.
 */
export default async function SectorsLayout({ children }: { children: ReactNode }) {
  const { sectors } = await getFloor()
  return (
    <>
      <MachineTree sectors={sectors} />
      <ShellMain>{children}</ShellMain>
    </>
  )
}
