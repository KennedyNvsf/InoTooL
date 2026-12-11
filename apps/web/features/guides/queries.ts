import 'server-only'

import { cache } from 'react'

import { createSupabaseServerClient } from '@/lib/supabase/server'

import type { Guide } from './types'

/**
 * Every guide with its model and linked plans (#63), read with the person's own session: RLS
 * lets everyone active read guides and their plan links (brief §3). Cached per request: the
 * guides layout (sidebar counts) and the page share one read.
 */
export const getGuides = cache(async (): Promise<Guide[]> => {
  const supabase = await createSupabaseServerClient()
  const [guides, links, templates] = await Promise.all([
    supabase
      .from('guides')
      .select('id, title, template_id, storage_path, file_name, file_size, youtube_url')
      .order('position')
      .order('title'),
    supabase.from('guide_plans').select('guide_id, plan_id'),
    supabase.from('machine_templates').select('id, model_name'),
  ])
  const modelName = new Map((templates.data ?? []).map((row) => [row.id, row.model_name]))
  return (guides.data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    templateId: row.template_id,
    modelName: modelName.get(row.template_id) ?? '',
    file: row.file_name && row.file_size ? { name: row.file_name, size: row.file_size } : null,
    storagePath: row.storage_path,
    youtubeUrl: row.youtube_url,
    planIds: (links.data ?? [])
      .filter((link) => link.guide_id === row.id)
      .map((link) => link.plan_id),
  }))
})
