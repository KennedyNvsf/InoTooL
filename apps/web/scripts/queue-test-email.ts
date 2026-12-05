#!/usr/bin/env node
/**
 * Queue a test email (ticket #24) to check an environment's email chain end to end: outbox →
 * pg_cron backstop → dispatcher → Resend → test inbox. Run by the lead, never by CI:
 *
 *   INOTOOL_SUPABASE_URL=https://<ref>.supabase.co \
 *   INOTOOL_SUPABASE_SECRET_KEY=sb_secret_... \
 *   pnpm --filter @inotool/web email:test --email ana@inovafil.pt
 *
 * The person must have a profile. Outside production the email goes to the test inbox, with
 * the person's address in the subject. It arrives within 5 minutes (the backstop's interval).
 */
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'

import { createClient } from '@supabase/supabase-js'

import type { Database } from '@inotool/db-types'

function fail(message: string): never {
  console.error(`✖ ${message}`)
  process.exit(1)
}

const { values } = parseArgs({
  options: { email: { type: 'string' }, environment: { type: 'string', default: 'staging' } },
})

const url = process.env['INOTOOL_SUPABASE_URL']
const secretKey = process.env['INOTOOL_SUPABASE_SECRET_KEY']
if (!url || !secretKey)
  fail('Set INOTOOL_SUPABASE_URL and INOTOOL_SUPABASE_SECRET_KEY for the target project.')
if (!values.email?.includes('@')) fail('--email is required (a person with a profile).')

const prompt = createInterface({ input: process.stdin, output: process.stdout })
const target = new URL(url).host
const confirm = await prompt.question(
  `Queue a test email for <${values.email}> on ${target}? Type the host to confirm: `,
)
prompt.close()
if (confirm.trim() !== target) fail('Host did not match; nothing was queued.')

const admin = createClient<Database>(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const { data: person, error: lookupError } = await admin
  .from('profiles')
  .select('id, full_name')
  .eq('email', values.email.trim().toLowerCase())
  .maybeSingle()
if (lookupError) fail(`Could not look up the person: ${lookupError.message}`)
if (!person) fail(`No profile with the email ${values.email}.`)

const sentAt = new Date().toISOString()
const { data: id, error } = await admin.rpc('enqueue_notification', {
  p_event: 'test_email',
  p_dedupe_key: `test_email:${sentAt}`,
  p_recipient_id: person.id,
  p_channel: 'email',
  p_payload: { environment: values.environment, sentAt },
})
if (error) fail(`Could not queue the email: ${error.message}`)

console.log(`✔ Test email ${id} queued for ${person.full_name}.`)
console.log('  It should reach the test inbox within 5 minutes. If not, check its status:')
console.log(`  select status, attempts, last_error from notifications where id = '${id}';`)
