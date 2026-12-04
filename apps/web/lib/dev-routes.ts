import 'server-only'

import { getServerEnv } from '@/lib/env/server'

/**
 * Dev-only routes (the component gallery) exist in `next dev` and in the e2e run
 * (`E2E_MODE=1`), never in a deployed build: elsewhere they answer 404.
 */
export function devRoutesEnabled(): boolean {
  return process.env.NODE_ENV === 'development' || getServerEnv().E2E_MODE === '1'
}
