# Environments

Three Supabase environments, one per stage of a change. Set up on 3 Dec 2026 (ticket #3).

| Environment | Supabase                                               | Used by                                    | Data                                |
| ----------- | ------------------------------------------------------ | ------------------------------------------ | ----------------------------------- |
| Local       | `pnpm db:start` (Docker, ports 544xx)                  | `pnpm dev`, unit and db tests, CI          | `supabase/seed.sql` (dev only)      |
| Staging     | Project **`InoTool-staging`** (`abowprjjiqcaopyeclnd`) | Every Vercel **preview**, including `main` | Test data only, entered by the team |
| Production  | Not created yet (M6)                                   | Vercel production (off until M6)           | INOVAFIL's real data                |

## Who owns staging

The free-project limit is counted per member who is owner or admin, and NortBrand's
organization was already at its limit. Staging therefore lives in its own Supabase account,
created for INOVAFIL and held by NortBrand during the build:

- Account: the dedicated InoTooL Gmail address (in the password manager), organization
  **INOVAFIL**, Free plan.
- Region **eu-west-1 (Ireland)**, the same EU region as NortBrand's projects. Production uses the
  same region so latency and data residency match.
- Transferred to INOVAFIL's own account at handoff (`docs/ownership.md`).
- Team members join that organization as **Developer**, never Owner or Administrator, so it
  doesn't count against their own free-project limit.

## Keys

- **API keys:** the new publishable (`sb_publishable_…`) and secret (`sb_secret_…`) keys.
  The legacy anon and service_role keys are not used (ADR-003).
- **JWT signing:** asymmetric (ES256). Public keys are published at
  `https://abowprjjiqcaopyeclnd.supabase.co/auth/v1/.well-known/jwks.json`, so the server can
  verify sessions without a shared secret.
- **Where they live:** the Vercel **preview** environment (the secret key encrypted) and the
  password manager. Never in chat, the repository or `.env.example`. The project URL and
  publishable key are public by design; the secret key and the database password are not.

## Migrations

`supabase/migrations/` is the only way schema reaches staging. Every push to a remote
project needs the lead's approval (CLAUDE.md, Approvals):

```bash
pnpm exec supabase link --project-ref abowprjjiqcaopyeclnd   # once per machine
pnpm exec supabase db push --remote --dry-run                # show what would run
pnpm exec supabase db push --remote                          # after approval
```

`supabase link` needs a CLI login (`supabase login`) that is a member of the INOVAFIL
organization; the database password is not needed. Without `--remote`, CLI 3.x targets the
local stack. The CLI labels the linked project "production"; that is its own wording, and
this project is staging.

The Supabase MCP connector is authorised per organization: to use it on staging, reconnect it
and tick INOVAFIL as well as NortBrand.
`seed.sql` never runs against staging or production.

## Checking that staging is up

```bash
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" \
  https://abowprjjiqcaopyeclnd.supabase.co/auth/v1/health        # 200
```

The REST root (`/rest/v1/`) answers 401 to a publishable key on purpose: listing the schema
needs the secret key. Once tables exist, a request for a table the anonymous role can read
is the REST check.

Free projects **pause after a week without traffic**. If previews start failing, open the
project in the Supabase dashboard and restore it (TD-004).

## Extending

- **New staging value:** add it to the Vercel preview environment, then to the password
  manager. For a new variable name, follow `docs/guides/deployments.md` › Extending.
- **Production (M6):** a second project in the same INOVAFIL organization, same region, with
  its own keys in the Vercel production environment only.
