import type { ReactNode } from 'react'

import { getModels } from '@/features/models/queries'
import { SettingsSidebar } from '@/features/models/settings-sidebar'
import { ShellMain } from '@/features/shell/shell-main'
import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

/** Definições (Figma TL-05 88:1634): the settings sidebar beside the content (desktop). */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const supabase = await createSupabaseServerClient()
  const [me, models, { count }] = await Promise.all([
    getCurrentPerson(),
    getModels(),
    supabase.from('sectors').select('id', { count: 'exact', head: true }),
  ])
  return (
    <>
      <SettingsSidebar
        models={models.map((model) => ({
          id: model.id,
          name: model.name,
          machines: model.machines.length,
        }))}
        sectorCount={count ?? 0}
        canAdd={me?.role === 'team_lead'}
      />
      <ShellMain>{children}</ShellMain>
    </>
  )
}
