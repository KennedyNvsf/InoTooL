# Authentication

InoTooL signs people in with **company email + work ID, no password or code** (ADR-005, a client
decision). Supabase Auth has no such method, so a server-side check issues a normal Supabase
session. RLS and `auth.uid()` then work as usual (`docs/guides/database.md`). Ticket #22 built
the server flow and #23 the screens and route protection; shared-device sign-out (#26), the
new-device email and «Não fui eu» (#25) build on them.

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
            invalid → { status: 'invalid' }   unknown email or wrong work ID: identical
            deactivated → { status: 'deactivated' }   only when email AND work ID are right (#23)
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
are in server code and RLS.

## Route protection (#23)

- **`proxy.ts`** sends signed-out people from the app's sections (`SIGNED_IN_PATHS` in
  `features/shell/navigation.ts`: the rail and tab items) to `/sign-in?next=<path>`. Everything
  else stays public: sign-in, privacy, offline, dev routes, and unknown URLs, which still get
  the 404 page.
- **`app/(app)/layout.tsx`** checks the person on the server (`getCurrentPerson`). No active
  profile means a redirect to sign-in. A deactivated account's session cookie may still be
  valid, but RLS returns no profile, so it lands there too.
- `/sign-in` sends an already signed-in, active person straight on to `next` (or `/my-tasks`).

## Sign-in screens (#23)

`app/sign-in/page.tsx` and `features/auth/sign-in-form.tsx` (Figma AC-01 `28:4`, AC-02,
AC-03 `166:190`, AC-04 `167:172`, errors `166:159`).

- **Layout:** the split card with the floor-photo placeholder from 1280 px; the form card on
  tablets; full screen on phones, with «Entrar» in the action bar.
- **Errors** follow `166:159`:
  - wrong details turn both fields red, with one neutral message under the work ID;
  - a deactivated account gets its own message (both fields right);
  - a lockout shows the time it lifts, with «Entrar» disabled until then;
  - no connection and a server failure show as banners (the latter with «Tentar de novo»).
  - Focus moves to the email field and the typed email is kept. Messages use `role="alert"`.
- `?reason=timeout` shows «Sessão terminada» (AC-03), used by the shared-device sign-out (#26).
- **Footer:** language (sets the cookie and refreshes; the offline page re-caches), Privacy
  (placeholder until INOVAFIL's text, TD-016) and Help.
- `DeviceKeySync` mirrors the device key in localStorage and restores the cookie if it was
  cleared.
- The form posts to the Server Action with `useActionState`, so it works before JavaScript
  loads. React Hook Form isn't used: two fields don't need it, and its Zod resolver isn't an
  approved dependency. It stays for the log form (M4).

## Creating the first Team Lead (staging)

Until Team (#29) exists, people are created with a script **the lead runs**, never CI:

```bash
INOTOOL_SUPABASE_URL=https://abowprjjiqcaopyeclnd.supabase.co \
INOTOOL_SUPABASE_SECRET_KEY=sb_secret_...   # from the password manager \
pnpm --filter @inotool/web people:create --name "Nome Apelido" --email nome@inovafil.pt --role team_lead
```

The script:

- asks you to type the target host to confirm;
- asks for the work ID at a prompt, so it never lands in shell history;
- creates the auth user with the Admin API, then the profile with `create_profile`, which hashes
  the work ID;
- removes the user again if the profile can't be created.

## Sign out

`signOutAction` marks this browser's `app_sessions` row `revoked_reason = 'sign_out'`, ends the
Supabase session and clears `inotool-session`. The device key stays.

## New-device email and «Não fui eu» (#25)

The mitigations for a guessable sign-in (ADR-005): people hear about sign-ins from new devices
and can cut off misuse with one tap.

```
sign-in on a device not seen for this person (and not their very first sign-in)
  └─ create_not_me_link(session, browser)        single-use link, expires in 7 days
  └─ enqueueEmail('new_device')                  N-04 with «Não fui eu» → /nao-fui-eu?token=…

/nao-fui-eu?token=…   (public page)
  GET   → confirmation «Não foi você?»           opening the link changes nothing
  POST  «Terminar sessões» → verify HMAC → use_not_me_link(link)
          ├─ link spent (used_at)                second use → «Este link já foi usado»
          ├─ every app_sessions row revoked      revoked_reason = 'not_me'
          ├─ auth.sessions deleted               refresh tokens go too: no device can renew
          └─ N-06 queued to each active Team Lead (not the person)
        → N-05 «Sessões terminadas»
```

- **Token:** `<link id>.<HMAC-SHA256>` signed with `NAO_FUI_EU_TOKEN_SECRET`
  (`features/auth/not-me-token.ts`). The signature stops forged or guessed links; the
  `not_me_links` row makes it single-use and expiring. Nobody signed in can read that table.
- **Why a confirm step:** mail scanners (Outlook Safe Links and others) open links in emails.
  If opening the link signed people out, a scanner would do it. Only the button spends it. The
  step isn't drawn in Figma yet (TD-018).
- **Immediate effect:** `getCurrentPerson` also checks this browser's `inotool-session` row, so
  a revoked browser is signed out on its next request, not when its access token expires.
- **Not sent:** on the very first sign-in, and on a known device (the device key survives the
  15-minute shared sign-out). A failure to queue N-04 is logged and never blocks sign-in.
- **N-06 details:** the person, last 4 of the work ID, when and on what device the session
  started, and the logs to review. Logs store their session from M4; until then the count is 0
  and the «Rever registos» button (TL-15, M5) is left out (TD-018).

| Function                                             | Does                                                                                                                                           |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `create_not_me_link(p_session_id, p_browser, p_ttl)` | Creates the link for a session; 7 days by default.                                                                                             |
| `use_not_me_link(p_link_id)`                         | In one transaction: spends the link, revokes every session, deletes Auth sessions, queues N-06. Returns `ok` / `used` / `expired` / `invalid`. |

Both are callable with the secret key only.

## Shared-device sign-out (#26)

Workshop laptops and section tablets are shared. Unchecking «Manter sessão iniciada» makes the
session **shared** (`app_sessions.is_shared`): it ends after **15 minutes without use** and
returns to AC-03 «Sessão terminada». Personal sessions keep their refresh tokens.

```
browser (features/auth/shared-session-timer.tsx)        server (proxy.ts, every request)
  any input in any tab → localStorage time                 touch_app_session(session, idle)
  heartbeat ≤ 1/min while working without navigating ─►      records the use (≤ 1 write / 30 s)
  15 min idle → signOutAfterTimeoutAction                     idle shared session → revoked 'timeout'
     → revoked 'timeout', Supabase sign-out                   revoked or expired → Supabase sign-out,
     → /sign-in?reason=timeout                                  cookies cleared, → ?reason=timeout
```

- **Two checks:** the browser signs out on time; the server refuses a stale shared session
  even if the browser timer never ran (closed laptop lid, killed tab).
- **Server Actions aren't redirected:** both checks use the same window, so the timer's own
  sign-out often reaches the proxy just after it ended the session. The proxy clears the
  cookies but lets the action run, and the action navigates to «Sessão terminada» itself.
- **Tabs:** the last-use time is shared in `localStorage` (`inotool-last-activity`), so a
  forgotten tab never signs out a busy one.
- **Long forms:** filling a log doesn't navigate, so a heartbeat (`touchSessionAction`) tells
  the server about the use at most once a minute.
- **Top bar** (Figma Top bar · Device=Shared `61:946`, tablet and up): «Partilhado», the
  countdown in the last 5 minutes («Partilhado · sessão termina em 4 min»), a one-tap «Sair»,
  and the short search. Screen readers hear the countdown when it appears and at 1 minute.
- **Device key survives:** sign-out keeps `inotool-device`, so signing in again on the same
  laptop isn't a new device and sends no N-04.
- **e2e:** with `E2E_MODE` the 15 minutes are 30 seconds (`sharedIdleMs`); the database clamps
  the window to 10 s – 15 min, so a caller can shorten it but never stretch it.

| Function                                  | Does                                                                                                                                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `touch_app_session(p_session_id, p_idle)` | Signed-in callers, own session only. Returns `active` (use recorded), `expired` (shared and idle: revoked `timeout`), `revoked` or `unknown`. pgTAP: `060_touch_app_session.test.sql`. |

## First access (#27)

The two steps on a person's first visit, before the app (Figma AC-05 `167:252`, AC-06
`167:318`). The `(app)` layout sends anyone whose `profiles.onboarded_at` is empty to
`/first-access`; once it's set, `/first-access` sends them home.

1. **AC-05 «Bem-vindo»:** work ID (last 4), email, role, sectors and Team Lead as Detail rows
   (`components/ui/detail-row.tsx`), «Só o Team Lead o pode alterar», and what the role can do.
   Team Lead names come from the secret-key client, because a técnico can't read other profiles
   through RLS; only names are read.
2. **AC-06 «Como quer ser avisado?»:** company email alerts, on by default. The approved design
   change turns the WhatsApp card into push; push arrives in M4, so its switch is off and
   disabled with «chega no M4» (TD-020). «Começar» calls `complete_first_access`.

- **Why `onboarded_at`:** `first_signed_in_at` is set at sign-in and decides the new-device
  email (#25), so finishing first access needs its own column.
- **`complete_first_access(p_email_enabled)`:** signed-in callers, own row only. Saves
  `notification_prefs.email_enabled` and sets `onboarded_at` once (running it again keeps the
  first date). People can change the choice later in their profile (#28).
- **Preview:** `/dev/first-access` (and `?step=2`) renders the same view with demo data, for the
  harness and screenshots. 404 in deployed builds.

## Profile (#28)

The person's own page (Figma TC-13 `176:1390`), from the user menu and the phone's Perfil tab.

- **Details** (read-only): email, sectors, Team Lead; «Só o Team Lead pode alterar estes dados».
- **Alerts:** the company email switch saves on change to `notification_prefs.email_enabled`
  (own row through RLS). The push row waits for M4 (TD-020). Security emails (N-04) always go out.
- **Language:** two radio cards. Choosing one updates `profiles.locale` (the only column a
  person may update) and the `inotool-locale` cookie, then the page re-renders. The offline page
  re-caches in the new language (`features/pwa/offline-cache-sync.tsx`).
- **Language follows the person:** sign-in now sets the cookie from `profiles.locale`, so the
  choice comes back on any device after the next sign-in (ADR-012).
- **Signed-in sessions:** the person's open sessions, «Este dispositivo» first by last use, with
  browser and OS from the device row. «Terminar as outras sessões» calls `end_other_sessions`.
- **Terminar sessão** signs out like the user menu.

| Function                             | Does                                                                                                                                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `end_other_sessions(p_keep_session)` | Signed-in callers, own sessions only. Revokes every other app session (`sign_out`) and deletes every other Auth session (the current one is the token's `session_id`). pgTAP: `080_end_other_sessions.test.sql`. |

## Testing

- **Unit:** `features/auth/*.test.ts`: input parsing and the `next` redirect guard, IP hashing,
  OS and browser names, every branch of the sign-in steps (including when N-04 is queued), the
  «Não fui eu» token (forged, altered, other secret) and its outcomes; `lib/auth` checks a
  revoked session reads as signed out.
- **pgTAP:** `050_not_me_links.test.sql`: privileges, single use, expiry, every session revoked,
  Auth sessions deleted, other people untouched, N-06 queued once.
- **pgTAP:** `supabase/tests/database/020_sign_in.test.sql`: outcomes, email and IP lockouts and
  the unlock time, the window and reset, attempts not recorded while locked, session recording,
  execute privileges, the purge job.
- **End to end:** `e2e/sign-in.spec.ts` against local Supabase:
  - signed out → redirected to sign-in with `next`; unknown URLs still 404;
  - sign in lands on `next`;
  - wrong details give the neutral message, both fields red, email kept and focused;
  - an unknown email gets the same message;
  - 5 failures lock sign-in with the unlock time and «Entrar» disabled;
  - sign out ends the session.
  - `e2e/not-me.spec.ts`: a second device queues N-04; opening its link only asks; confirming
    signs both devices out, shows N-05 and queues N-06; the link then says it was used; an
    altered link is refused. Uses Rui Costa from the seed, whom no other test signs in as.
  - `e2e/shared-device.spec.ts`: a shared sign-in shows «Partilhado» and «Sair», counts down
    and signs out to «Sessão terminada»; the server ends an idle session with no browser timer
    running; a personal device has no countdown. Uses Sara Pinto from the seed.
  - `e2e/first-access.spec.ts`: Tiago Mendes (the only seed person without first access) is
    sent to AC-05 after sign-in and from any app page; AC-06 saves email alerts off; first
    access isn't shown again. pgTAP: `070_first_access.test.sql`.
  - `e2e/profile.spec.ts`: Marta Sousa's profile shows her details and this device; email
    alerts save on change; English switches the app at once and comes back after signing out
    and in again.
    Each test sends its own `x-forwarded-for`, so lockouts never leak between tests.

## Local accounts

`supabase/seed.sql` creates five people (Team Lead, three técnicos, Consulta) with work IDs
1001–3001 (`docs/guides/database.md`). Staging has no accounts until the team screens (#29) or a
bootstrap of the first Team Lead.
