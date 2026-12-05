#!/usr/bin/env node
/**
 * Prints the app's Supabase env vars for the local stack started by `supabase start`, as
 * KEY=value lines (CI appends them to $GITHUB_ENV for the e2e jobs). Reads `supabase status -o
 * json`; accepts the CLI's key spellings across versions. Prints key names, never values, to
 * stderr so the CI log shows what was found.
 */
import { execFileSync } from 'node:child_process'

const raw = execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'json'], {
  encoding: 'utf8',
  shell: process.platform === 'win32',
})
const start = raw.indexOf('{')
const status = JSON.parse(raw.slice(start))
const lower = Object.fromEntries(Object.entries(status).map(([k, v]) => [k.toLowerCase(), v]))
console.error(`supabase status keys: ${Object.keys(status).join(', ')}`)

function pick(...names) {
  for (const name of names) {
    const value = lower[name.toLowerCase()]
    if (typeof value === 'string' && value) return value
  }
  return undefined
}

const url = pick('API_URL', 'api_url')
const publishable = pick('PUBLISHABLE_KEY', 'publishable_key', 'ANON_KEY', 'anon_key')
const secret = pick('SECRET_KEY', 'secret_key', 'SERVICE_ROLE_KEY', 'service_role_key')

const problems = []
if (!url) problems.push('API URL')
if (!publishable?.startsWith('sb_publishable_')) problems.push('publishable key (sb_publishable_…)')
if (!secret?.startsWith('sb_secret_')) problems.push('secret key (sb_secret_…)')
if (problems.length > 0) {
  console.error(`Missing from supabase status: ${problems.join(', ')}`)
  process.exit(1)
}

console.log(`NEXT_PUBLIC_SUPABASE_URL=${url}`)
console.log(`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${publishable}`)
console.log(`SUPABASE_SECRET_KEY=${secret}`)
console.log('E2E_SUPABASE=1')
