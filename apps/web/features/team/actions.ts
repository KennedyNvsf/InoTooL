'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

/**
 * Team TL-03 / TL-13 (#29). Every write goes through the Team Lead's own session, and the
 * database refuses anyone else: `team_*` functions check an active Team Lead, and sector_access
 * has a Team Lead-only write policy. The checks here only avoid useless work.
 */

export type TeamResult =
  { ok: true; id: string } | { ok: false; error: 'duplicate' | 'invalid' | 'generic' }

const role = z.enum(['tecnico', 'team_lead', 'consulta'])
const person = z.object({
  fullName: z.string().trim().min(1).max(120),
  role,
  sectorIds: z.array(z.uuid()).max(50),
})
const newPerson = person.extend({
  email: z.email().trim().toLowerCase(),
  workId: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z-]{1,32}$/),
})

async function requireTeamLead() {
  const me = await getCurrentPerson()
  return me?.role === 'team_lead' ? me : null
}

/** Makes sector access match `sectorIds` (técnicos only; other roles see every sector). */
async function syncSectorAccess(
  profileId: string,
  grantedBy: string,
  sectorIds: readonly string[],
): Promise<boolean> {
  const supabase = await createSupabaseServerClient()
  const { data: current, error } = await supabase
    .from('sector_access')
    .select('sector_id')
    .eq('profile_id', profileId)
  if (error) return false

  const have = new Set(current.map((row) => row.sector_id))
  const want = new Set(sectorIds)
  const add = [...want].filter((id) => !have.has(id))
  const remove = [...have].filter((id) => !want.has(id))

  if (add.length > 0) {
    const { error: insertError } = await supabase.from('sector_access').insert(
      add.map((sectorId) => ({
        profile_id: profileId,
        sector_id: sectorId,
        granted_by: grantedBy,
      })),
    )
    if (insertError) return false
  }
  if (remove.length > 0) {
    const { error: deleteError } = await supabase
      .from('sector_access')
      .delete()
      .eq('profile_id', profileId)
      .in('sector_id', remove)
    if (deleteError) return false
  }
  return true
}

/**
 * «Adicionar pessoa»: the sign-in user (Auth admin), then the profile through
 * `team_create_profile` as the Team Lead. If the profile is refused, the sign-in user is removed
 * again, so nobody is left able to sign in without a profile.
 */
export async function addPersonAction(input: unknown): Promise<TeamResult> {
  const me = await requireTeamLead()
  if (!me) return { ok: false, error: 'generic' }
  const parsed = newPerson.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const { fullName, email, workId, role: newRole, sectorIds } = parsed.data

  const admin = createSupabaseAdminClient()
  const { data: created, error: userError } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
  })
  if (userError) {
    return {
      ok: false,
      error: userError.code === 'email_exists' ? 'duplicate' : 'generic',
    }
  }

  const supabase = await createSupabaseServerClient()
  const { error: profileError } = await supabase.rpc('team_create_profile', {
    p_id: created.user.id,
    p_full_name: fullName,
    p_email: email,
    p_work_id: workId,
    p_role: newRole,
  })
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id)
    return { ok: false, error: profileError.code === '23505' ? 'duplicate' : 'generic' }
  }

  if (newRole === 'tecnico' && sectorIds.length > 0) {
    await syncSectorAccess(created.user.id, me.id, sectorIds)
  }
  revalidatePath('/team')
  return { ok: true, id: created.user.id }
}

/** «Guardar alterações»: name, role and (for técnicos) sector access. */
export async function savePersonAction(id: string, input: unknown): Promise<TeamResult> {
  const me = await requireTeamLead()
  if (!me || !z.uuid().safeParse(id).success) return { ok: false, error: 'generic' }
  const parsed = person.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid' }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.rpc('team_update_person', {
    p_id: id,
    p_full_name: parsed.data.fullName,
    p_role: parsed.data.role,
  })
  if (error) return { ok: false, error: 'generic' }

  const synced = await syncSectorAccess(
    id,
    me.id,
    parsed.data.role === 'tecnico' ? parsed.data.sectorIds : [],
  )
  revalidatePath('/team')
  return synced ? { ok: true, id } : { ok: false, error: 'generic' }
}

/** TL-13: deactivate (signs the person out everywhere at once) or reactivate. */
export async function setActiveAction(id: string, active: boolean): Promise<TeamResult> {
  const me = await requireTeamLead()
  if (!me || !z.uuid().safeParse(id).success) return { ok: false, error: 'generic' }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.rpc('team_set_active', { p_id: id, p_active: active })
  revalidatePath('/team')
  return error ? { ok: false, error: 'generic' } : { ok: true, id }
}
