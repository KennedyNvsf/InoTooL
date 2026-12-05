import type { Route } from 'next'
import { z } from 'zod'

/**
 * Sign-in form input (ADR-005: company email + work ID, no password). Validation messages are
 * never shown field by field: any problem becomes the same neutral error (Figma 166:159).
 */
export const signInInput = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  workId: z.string().trim().min(1).max(32),
  // «Manter sessão iniciada»: unchecked means a shared device (15-minute idle sign-out).
  keepSignedIn: z.boolean(),
  next: z.string().optional(),
})

export type SignInInput = z.infer<typeof signInInput>

export function parseSignInForm(form: FormData) {
  return signInInput.safeParse({
    email: form.get('email'),
    workId: form.get('workId'),
    keepSignedIn: form.get('keepSignedIn') === 'on',
    next: form.get('next') ?? undefined,
  })
}

/** Where to go after signing in: only same-site paths, never another origin. */
export function safeNextPath(next: string | undefined, fallback: Route = '/my-tasks'): Route {
  // "//host" and "/\host" are protocol-relative URLs that browsers send to another origin.
  if (!next?.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  // A same-site path, checked above; Next resolves unknown paths to the 404 page.
  return next as Route
}
