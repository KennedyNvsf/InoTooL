import type { ReactNode } from 'react'

import { getFloor } from '@/features/floor/queries'
import { MachineTree } from '@/features/shell/machine-tree'
import { ShellMain } from '@/features/shell/shell-main'

/**
 * The overview (TL-01, #113) keeps the sector tree beside it, as in Figma 30:71. The tree's links
 * open Setores, where the machine panel lives.
 */
export default async function OverviewLayout({ children }: { children: ReactNode }) {
  const { sectors } = await getFloor()
  return (
    <>
      <MachineTree sectors={sectors} basePath="/sectors" />
      <ShellMain>{children}</ShellMain>
    </>
  )
}
