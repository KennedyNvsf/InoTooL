'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

/**
 * Editing, archiving, restoring and deleting a machine (#80). Every call uses the Team Lead's
 * own session. Editing is a plain update under the Team Lead's write policy: the area must be
 * linked to the machine's sector (FK), the name unique among active machines in the area, and a
 * new model replaces the open tasks (`machines_sync_tasks`). Archive, restore and delete go
 * through the functions of #79, which check the role and the rules again.
 */

export type MachineManageResult =
  | { ok: true; id: string }
  | { ok: false; error: 'duplicate' | 'invalid' | 'notFound' | 'hasHistory' | 'generic' }

const uuid = z.uuid()

const machineEdit = z.object({
  id: uuid,
  name: z.string().trim().min(1).max(40),
  areaId: uuid,
  templateId: uuid,
})

async function isTeamLead(): Promise<boolean> {
  return (await getCurrentPerson())?.role === 'team_lead'
}

function refresh() {
  revalidatePath('/sectors')
  revalidatePath('/settings/models')
}

/** «Guardar» on «Editar máquina»: name, area (within its sector) and model. */
export async function updateMachineAction(raw: unknown): Promise<MachineManageResult> {
  if (!(await isTeamLead())) return { ok: false, error: 'generic' }
  const parsed = machineEdit.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('machines')
    .update({
      name: parsed.data.name,
      working_area_id: parsed.data.areaId,
      template_id: parsed.data.templateId,
    })
    .eq('id', parsed.data.id)
    .eq('is_active', true)
    .select('id')
    .maybeSingle()
  if (error) {
    if (error.code === '23505') return { ok: false, error: 'duplicate' }
    return { ok: false, error: error.code === '23503' ? 'invalid' : 'generic' }
  }
  if (!data) return { ok: false, error: 'notFound' }
  refresh()
  return { ok: true, id: data.id }
}

type LifecycleRpc = 'archive_machine' | 'restore_machine' | 'delete_machine'

async function lifecycle(fn: LifecycleRpc, id: string): Promise<MachineManageResult> {
  if (!(await isTeamLead()) || !uuid.safeParse(id).success) {
    return { ok: false, error: 'generic' }
  }
  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.rpc(fn, { p_machine_id: id })
  if (error) {
    const byCode: Record<string, MachineManageResult> = {
      P0002: { ok: false, error: 'notFound' },
      '23505': { ok: false, error: 'duplicate' },
      '55000': { ok: false, error: 'hasHistory' },
    }
    return byCode[error.code] ?? { ok: false, error: 'generic' }
  }
  refresh()
  return { ok: true, id }
}

/** «Arquivar máquina»: leaves the floor, open tasks cancelled, history kept. */
export async function archiveMachineAction(id: string): Promise<MachineManageResult> {
  return lifecycle('archive_machine', id)
}

/** «Restaurar»: back on the floor, new cycles from today. */
export async function restoreMachineAction(id: string): Promise<MachineManageResult> {
  return lifecycle('restore_machine', id)
}

/** «Eliminar máquina»: only for a machine with no maintenance done. */
export async function deleteMachineAction(id: string): Promise<MachineManageResult> {
  return lifecycle('delete_machine', id)
}
