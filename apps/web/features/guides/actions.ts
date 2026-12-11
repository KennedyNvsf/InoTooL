'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import {
  checkPdfFile,
  GUIDE_MAX_BYTES,
  readGuideDraft,
  type GuideError,
  type GuideField,
} from './guide-form'

/**
 * Guides TL-10 (#63). Every call uses the Team Lead's own session: RLS lets only the Team Lead
 * write `guides` and `guide_plans`, and the Storage policy lets only the Team Lead upload, into
 * an existing model's folder. The PDF goes from the browser straight to the private bucket
 * through a one-time signed upload URL (25 MB is far above a Server Action body); saving then
 * checks on the server that the object is really a PDF within the limit before the guide points
 * at it. Files are never public: viewing goes through a short-lived signed URL (route handler).
 */

const BUCKET = 'guides'
const uuid = z.uuid()

async function requireTeamLead() {
  const me = await getCurrentPerson()
  return me?.role === 'team_lead' ? me : null
}

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>

export type UploadResult =
  | { ok: true; path: string; signedUrl: string }
  | { ok: false; error: 'notPdf' | 'tooLarge' | 'empty' | 'generic' }

const uploadInput = z.object({
  templateId: uuid,
  name: z.string().min(1).max(200),
  type: z.string().max(100),
  size: z.number().int().nonnegative(),
})

/** Step 1: a one-time upload URL into the model's folder, after checking name, type and size. */
export async function prepareGuideUploadAction(raw: unknown): Promise<UploadResult> {
  if (!(await requireTeamLead())) return { ok: false, error: 'generic' }
  const parsed = uploadInput.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'generic' }
  const problem = checkPdfFile(parsed.data)
  if (problem) return { ok: false, error: problem }

  const path = `${parsed.data.templateId}/${crypto.randomUUID()}.pdf`
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path)
  if (error) return { ok: false, error: 'generic' }
  return { ok: true, path: data.path, signedUrl: data.signedUrl }
}

/** The first bytes of every PDF. */
const PDF_MAGIC = '%PDF-'

/**
 * The uploaded object as the bucket stored it: size from Storage, and its first bytes read
 * through a short signed URL, so a renamed .docx or an image never passes as a PDF.
 */
async function verifyPdf(supabase: Supabase, path: string): Promise<number | null> {
  const { data: info, error } = await supabase.storage.from(BUCKET).info(path)
  if (error) return null
  const size = typeof info.size === 'number' ? info.size : null
  if (size === null || size < 1 || size > GUIDE_MAX_BYTES) return null

  const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60)
  if (!signed) return null
  const response = await fetch(signed.signedUrl, { headers: { Range: 'bytes=0-4' } })
  if (!response.ok) return null
  const head = new Uint8Array(await response.arrayBuffer()).slice(0, PDF_MAGIC.length)
  return new TextDecoder().decode(head) === PDF_MAGIC ? size : null
}

export type GuideResult =
  | { ok: true; id: string }
  | { ok: false; error: GuideError; field: GuideField }
  | { ok: false; error: 'notPdf' | 'notFound' | 'generic' }

const guideInput = z.object({
  id: uuid.optional(),
  title: z.string().max(400),
  templateId: z.union([uuid, z.literal('')]),
  file: z
    .object({ path: z.string().max(200), name: z.string().min(1).max(200), size: z.number() })
    .nullable(),
  youtubeUrl: z.string().max(400),
  planIds: z.array(uuid).max(100),
})

/**
 * Step 2, «Guardar guia»: the guide row and its plan links. A new PDF must sit in the chosen
 * model's folder and pass `verifyPdf`; a replaced PDF is removed from the bucket afterwards.
 */
export async function saveGuideAction(raw: unknown): Promise<GuideResult> {
  const me = await requireTeamLead()
  if (!me) return { ok: false, error: 'generic' }
  const parsed = guideInput.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'generic' }
  const checked = readGuideDraft(parsed.data)
  if (!checked.ok) return { ok: false, error: checked.error, field: checked.field }
  const guide = checked.value
  const supabase = await createSupabaseServerClient()

  const { data: current } = parsed.data.id
    ? await supabase
        .from('guides')
        .select('id, template_id, storage_path')
        .eq('id', parsed.data.id)
        .maybeSingle()
    : { data: null }
  if (parsed.data.id && !current) return { ok: false, error: 'notFound' }

  let file: { storage_path: string; file_name: string; file_size: number } | null = null
  if (guide.file) {
    const isCurrent = current?.storage_path === guide.file.path
    if (!isCurrent && !guide.file.path.startsWith(`${guide.templateId}/`)) {
      return { ok: false, error: 'generic' }
    }
    const size = isCurrent ? guide.file.size : await verifyPdf(supabase, guide.file.path)
    if (size === null) {
      await supabase.storage.from(BUCKET).remove([guide.file.path])
      return { ok: false, error: 'notPdf' }
    }
    file = { storage_path: guide.file.path, file_name: guide.file.name, file_size: size }
  }

  const row = {
    title: guide.title,
    template_id: guide.templateId,
    youtube_url: guide.youtubeUrl,
    storage_path: file?.storage_path ?? null,
    file_name: file?.file_name ?? null,
    file_size: file?.file_size ?? null,
  }
  const { data: saved, error } = current
    ? await supabase.from('guides').update(row).eq('id', current.id).select('id').single()
    : await supabase
        .from('guides')
        .insert({ ...row, created_by: me.id })
        .select('id')
        .single()
  if (error) return { ok: false, error: error.code === '23514' ? 'notPdf' : 'generic' }

  // Plan links: replace with the ticked ones (all from the same model; the FK refuses others).
  const { error: unlinkError } = await supabase
    .from('guide_plans')
    .delete()
    .eq('guide_id', saved.id)
  if (unlinkError) return { ok: false, error: 'generic' }
  if (guide.planIds.length > 0) {
    const { error: linkError } = await supabase.from('guide_plans').insert(
      guide.planIds.map((planId) => ({
        guide_id: saved.id,
        plan_id: planId,
        template_id: guide.templateId,
      })),
    )
    if (linkError) return { ok: false, error: 'generic' }
  }

  if (current?.storage_path && current.storage_path !== file?.storage_path) {
    await supabase.storage.from(BUCKET).remove([current.storage_path])
  }
  revalidateGuides()
  return { ok: true, id: saved.id }
}

/** «Remover guia»: the row (and its plan links, by cascade), then its PDF. */
export async function removeGuideAction(id: string): Promise<GuideResult> {
  if (!(await requireTeamLead()) || !uuid.safeParse(id).success) {
    return { ok: false, error: 'generic' }
  }
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('guides')
    .delete()
    .eq('id', id)
    .select('id, storage_path')
    .maybeSingle()
  if (error) return { ok: false, error: 'generic' }
  if (!data) return { ok: false, error: 'notFound' }
  if (data.storage_path) await supabase.storage.from(BUCKET).remove([data.storage_path])
  revalidateGuides()
  return { ok: true, id }
}

/** A PDF uploaded and then dropped (× or Cancelar) before the guide was saved. */
export async function discardUploadAction(path: string): Promise<void> {
  if (!(await requireTeamLead())) return
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.pdf$/.test(path)) return
  const supabase = await createSupabaseServerClient()
  const { count } = await supabase
    .from('guides')
    .select('id', { count: 'exact', head: true })
    .eq('storage_path', path)
  if (count === 0) await supabase.storage.from(BUCKET).remove([path])
}

function revalidateGuides() {
  revalidatePath('/guides')
  revalidatePath('/settings/models')
  revalidatePath('/sectors')
}
