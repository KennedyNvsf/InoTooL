#!/usr/bin/env node
/**
 * Fails when server-only secrets reach browser output (CLAUDE.md, Environment variables).
 * Run after `pnpm build`. Scans the client bundle (.next/static) and public/ for:
 *  - the names of server-only variables (a sign that server code was bundled for the client);
 *  - Supabase secret keys (`sb_secret_…`) and legacy service-role JWTs;
 *  - the actual value of SUPABASE_SECRET_KEY when it is set in this environment.
 */
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'

const root = join(import.meta.dirname, '..')
const scanRoots = ['apps/web/.next/static', 'apps/web/public'].map((dir) => join(root, dir))

const SERVER_ONLY_NAMES = [
  'SUPABASE_SECRET_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'RESEND_API_KEY',
  'VAPID_PRIVATE_KEY',
  'DISPATCHER_SECRET',
  'NAO_FUI_EU_TOKEN_SECRET',
  'SENTRY_AUTH_TOKEN',
]

const patterns = [
  ...SERVER_ONLY_NAMES.map((name) => ({ label: `variable name ${name}`, test: name })),
  { label: 'Supabase secret key', test: /sb_secret_[A-Za-z0-9_-]{8,}/ },
  { label: 'service_role JWT', test: /"role"\s*:\s*"service_role"/ },
]

const secretValue = process.env.SUPABASE_SECRET_KEY
if (secretValue) patterns.push({ label: 'SUPABASE_SECRET_KEY value', test: secretValue })
const sentryToken = process.env.SENTRY_AUTH_TOKEN
if (sentryToken) patterns.push({ label: 'SENTRY_AUTH_TOKEN value', test: sentryToken })

async function* files(dir) {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* files(path)
    else if (/\.(m?js|css|html|json|map|txt)$/.test(entry.name)) yield path
  }
}

const staticDir = scanRoots[0]
let scanned = 0
const findings = []

for (const dir of scanRoots) {
  for await (const file of files(dir)) {
    scanned += 1
    const content = await readFile(file, 'utf8')
    for (const { label, test } of patterns) {
      const hit = typeof test === 'string' ? content.includes(test) : test.test(content)
      if (hit) findings.push(`${relative(root, file)}: ${label}`)
    }
  }
}

if (scanned === 0 || !(await readdir(staticDir).catch(() => null))) {
  console.error(`No client output found in ${relative(root, staticDir)}. Run \`pnpm build\` first.`)
  process.exit(1)
}

if (findings.length > 0) {
  console.error('Server-only secrets found in client output:')
  for (const finding of findings) console.error(`  - ${finding}`)
  process.exit(1)
}

console.log(`Bundle secret check passed: ${scanned} client files scanned, no server secrets.`)
