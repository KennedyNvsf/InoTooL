import { join } from 'node:path'

import type { Page } from '@playwright/test'

/**
 * The development seed's people (supabase/seed.sql), used to sign in during e2e. Only exists in
 * local Supabase: CI starts it for the e2e jobs and sets E2E_SUPABASE=1
 * (scripts/supabase-local-env.mjs). Without it, signed-in tests skip.
 */
export const SEED_PEOPLE = {
  team_lead: { email: 'ana.ribeiro@example.test', workId: '1001', name: 'Ana Ribeiro' },
  tecnico: { email: 'joao.ferreira@example.test', workId: '2001', name: 'João Ferreira' },
  consulta: { email: 'carla.lopes@example.test', workId: '3001', name: 'Carla Lopes' },
} as const

export type Role = keyof typeof SEED_PEOPLE

export const ROLES = Object.keys(SEED_PEOPLE) as Role[]

export const hasLocalSupabase = process.env['E2E_SUPABASE'] === '1'

export const NO_SUPABASE_REASON =
  'Needs local Supabase (Docker): CI starts it for e2e; locally run `pnpm db:start` and set E2E_SUPABASE=1.'

/** Saved signed-in session per role, written by auth.setup.ts. */
export function storageStateFor(role: Role): string {
  return join(import.meta.dirname, '..', '.auth', `${role}.json`)
}

/**
 * A unique client address per test. The sign-in rate limit counts failures per IP; the e2e
 * server sees every test as 127.0.0.1, so without this one test's failures would lock out the
 * rest. On Vercel the header is set by Vercel, so it can't be spoofed there.
 */
export function uniqueClientIp(seed: string): string {
  let hash = 0
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return `198.51.${(hash >> 8) % 256}.${hash % 256}`
}

/** Fill the sign-in form and submit. */
export async function signInThroughForm(
  page: Page,
  person: { email: string; workId: string },
  { keepSignedIn = false }: { keepSignedIn?: boolean } = {},
) {
  await page.getByLabel(/^Email$/).fill(person.email)
  await page.getByLabel(/Nº de trabalhador|Work ID/).fill(person.workId)
  if (keepSignedIn) await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: /^(Entrar|Sign in)$/ }).click()
}
