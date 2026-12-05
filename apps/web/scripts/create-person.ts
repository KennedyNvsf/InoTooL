#!/usr/bin/env node
/**
 * Create a person who can sign in (ticket #23): the first Team Lead on staging, or anyone before
 * the Team screen (#29) exists. Run by the lead, never by CI:
 *
 *   INOTOOL_SUPABASE_URL=https://<ref>.supabase.co \
 *   INOTOOL_SUPABASE_SECRET_KEY=sb_secret_... \
 *   pnpm --filter @inotool/web people:create --name "Ana Ribeiro" --email ana@inovafil.pt --role team_lead
 *
 * The target is given explicitly (not read from .env.local) so it can't hit the wrong database.
 * The work ID is asked at a prompt, so it never lands in shell history. It is hashed in the
 * database (create_profile); the plain value isn't stored or logged.
 */
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'

import { createClient } from '@supabase/supabase-js'

import type { Database } from '@inotool/db-types'

const ROLES = ['tecnico', 'team_lead', 'consulta'] as const
type Role = (typeof ROLES)[number]

function fail(message: string): never {
  console.error(`✖ ${message}`)
  process.exit(1)
}

const { values } = parseArgs({
  options: {
    name: { type: 'string' },
    email: { type: 'string' },
    role: { type: 'string', default: 'tecnico' },
  },
})

const url = process.env['INOTOOL_SUPABASE_URL']
const secretKey = process.env['INOTOOL_SUPABASE_SECRET_KEY']
if (!url || !secretKey)
  fail('Set INOTOOL_SUPABASE_URL and INOTOOL_SUPABASE_SECRET_KEY for the target project.')
if (!values.name?.trim()) fail('--name is required.')
if (!values.email?.includes('@')) fail('--email is required (company email).')
if (!ROLES.includes(values.role as Role)) fail(`--role must be one of: ${ROLES.join(', ')}.`)

const prompt = createInterface({ input: process.stdin, output: process.stdout })
const target = new URL(url).host
const confirm = await prompt.question(
  `Create ${values.role} "${values.name}" <${values.email}> on ${target}? Type the host to confirm: `,
)
if (confirm.trim() !== target) {
  prompt.close()
  fail('Host did not match; nothing was created.')
}
const workId = (await prompt.question('Work ID (as printed on the badge): ')).trim()
prompt.close()
if (!workId) fail('A work ID is required.')

const admin = createClient<Database>(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const email = values.email.trim().toLowerCase()
const { data: created, error: userError } = await admin.auth.admin.createUser({
  email,
  email_confirm: true,
})
if (userError) fail(`Could not create the sign-in user: ${userError.message}`)

const { error: profileError } = await admin.rpc('create_profile', {
  p_id: created.user.id,
  p_full_name: values.name.trim(),
  p_email: email,
  p_work_id: workId,
  p_role: values.role as Role,
})
if (profileError) {
  // Don't leave a sign-in user without a profile behind.
  await admin.auth.admin.deleteUser(created.user.id)
  fail(`Could not create the profile, so the user was removed again: ${profileError.message}`)
}

console.log(`✔ ${values.name} can now sign in on ${target} with ${email} and their work ID.`)
