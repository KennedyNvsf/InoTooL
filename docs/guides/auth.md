# Authentication

InoTooL signs people in with **company email + work ID, no password or code** (ADR-005, a client
decision). Supabase Auth has no such method, so a server-side check issues a normal Supabase
session. RLS and `auth.uid()` then work as usual (`docs/guides/database.md`). Ticket #22 built
the server flow; the screens (#23), shared-device sign-out (#26), the new-device email and
«Não fui eu» (#25) build on it.

**Accepted risk:** email + work ID is guessable by colleagues. The mitigations are the rate
limit, neutral errors, the 15-minute shared-device sign-out, the new-device email, «Não fui eu»
and instant deactivation. The client accepted it, with a review after the first month (TD-002).

## The flow

```
form (email, work ID, «Manter sessão iniciada»)
  → signInAction (Server Action, features/auth/actions.ts)
      1. Zod: parseSignInForm — any problem → "invalid"
      2. hashIp(client IP)                    keyed SHA-256, never the address itself
      3. verify_sign_in(email, work ID, ip)   database: rate limit → lookup → bcrypt → attempt row
            locked  → { status: 'locked', retryAfter }
            invalid → { status: 'invalid' }   unknown email, wrong work ID, deactivated: identical
            ok      → profile id
      4. issue the session                    admin.generateLink(magiclink) + verifyOtp(token_hash)
                                              → @supabase/ssr sets the session cookies; nothing is emailed
      5. open_app_session(profile, device…)   device + session rows; is new device? first sign-in?
      6. cookies: inotool-device, inotool-session → redirect to `next` (same-site only) or /my-tasks
```

The steps live in `features/auth/sign-in.ts` as a function that takes its dependencies, so
every branch is unit-tested with fakes. `actions.ts` wires in Supabase.

## Database functions

Both are callable **only with the secret key** (`service_role`); anon and signed-in users
can't execute them (pgTAP checks this).

| Function                                                                        | Does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify_sign_in(p_email, p_work_id, p_ip_hash)`                                 | Normalises the email. **Locked** when 5 failures for the email (since its last success) or for the IP fall in the last 5 minutes; the pause lifts 5 minutes after the 5th most recent failure. Locked attempts aren't recorded, so retrying doesn't extend the pause. Otherwise it looks up the active profile and compares the bcrypt hash. An unknown email still costs one bcrypt check, so timing doesn't reveal accounts. Records the attempt and returns `ok` / `invalid` / `locked`. |
| `open_app_session(p_profile_id, p_device_key, p_is_shared, p_user_agent, p_os)` | In one transaction: creates or updates the device for (person, device key), creates the session, sets `first_signed_in_at` on the first sign-in. Returns the session and device ids plus `is_new_device` and `is_first_sign_in` (the new-device email skips the first sign-in, #25).                                                                                                                                                                                                        |

Sign-in attempts are purged after 30 days by a daily `pg_cron` job (`purge-sign-in-attempts`).

## Cookies

| Cookie                    | Holds                                                              | Flags                                                                                              |
| ------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Supabase session (`sb-…`) | Access and refresh tokens                                          | Set by `@supabase/ssr`                                                                             |
| `inotool-device`          | Long-lived random device key, separate from the session (brief §8) | 1 year, not httpOnly: the sign-in page mirrors it in localStorage and restores it if cleared (#23) |
| `inotool-session`         | This browser's `app_sessions` id                                   | httpOnly, for shared-device sign-out (#26) and «Não fui eu» (#25)                                  |

The device key survives the 15-minute shared sign-out, so a known laptop doesn't look like a new
device and trigger the email.

## Supabase clients

| File                     | Key                                | Use                                                                           |
| ------------------------ | ---------------------------------- | ----------------------------------------------------------------------------- |
| `lib/supabase/server.ts` | Publishable + the person's cookies | Server Components, Actions, Route Handlers; RLS applies. One per request      |
| `lib/supabase/admin.ts`  | **Secret**: bypasses RLS           | Only system work: sign-in checks, issuing sessions, team admin. `server-only` |
| `lib/supabase/proxy.ts`  | Publishable                        | The proxy's session refresh                                                   |

`proxy.ts` (Next.js 16's middleware) refreshes the session on every request, because Server
Components can't write cookies. It uses `getUser()`, which checks the token with Supabase,
rather than `getSession()`, which trusts the cookie. It's an optimistic layer only: real checks
are in server code and RLS. **Redirecting signed-out people to sign-in arrives with the screens
(#23)**, so the app is never locked without a way in.

## Sign out

`signOutAction` marks this browser's `app_sessions` row `revoked_reason = 'sign_out'`, ends the
Supabase session and clears `inotool-session`. The device key stays.

## Testing

- **Unit:** `features/auth/*.test.ts`: input parsing and the `next` redirect guard, IP hashing
  and OS names, and every branch of the sign-in steps.
- **pgTAP:** `supabase/tests/database/020_sign_in.test.sql`: outcomes, email and IP lockouts and
  the unlock time, the window and reset, attempts not recorded while locked, session recording,
  execute privileges, the purge job.
- **End to end** (sign in through the form against local Supabase) arrives with the screens (#23).

## Local accounts

`supabase/seed.sql` creates five people (Team Lead, three técnicos, Consulta) with work IDs
1001–3001 (`docs/guides/database.md`). Staging has no accounts until the team screens (#29) or a
bootstrap of the first Team Lead.
