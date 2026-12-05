'use server'

import { redirect } from 'next/navigation'

import { createSupabaseServerClient } from '@/lib/supabase/server'

export type FirstAccessState = { status: 'idle' } | { status: 'error' }

/**
 * «Começar» on AC-06 (#27): saves the email alerts choice and marks first access done, through
 * the person's own session (`complete_first_access` acts on the caller only).
 */
export async function completeFirstAccessAction(
  _previous: FirstAccessState,
  form: FormData,
): Promise<FirstAccessState> {
  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.rpc('complete_first_access', {
    p_email_enabled: form.get('emailEnabled') === 'on',
  })
  if (error) {
    console.error(`[first-access] complete failed — ${error.code} ${error.message}`)
    return { status: 'error' }
  }
  redirect('/')
}
