# Database

PostgreSQL on Supabase (ADR-003). One company, so there is no tenant column (ADR-002): access
is by **role** (`tecnico`, `team_lead`, `consulta`) and **per-sector grant**, enforced in the
database with row-level security (RLS), never only in the UI. Ticket #21 created the access
schema; later milestones add machines, tasks and logs on top.

## Tables (access schema)

| Table                | Holds                                                                                                                  | Written by                                                                 |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `profiles`           | One row per person (id = `auth.users.id`): name, email, work ID hash and last 4, role, language, active, first sign-in | Server functions (sign-in #22, team #29); the person changes only `locale` |
| `sectors`            | Laminadores, Contínuos…                                                                                                | Team Lead (M3 screens)                                                     |
| `working_areas`      | Fiação 1 (`F1`)…; the short code prefixes machine names ("F1 · Lam1")                                                  | Team Lead (M3 screens)                                                     |
| `sector_access`      | Which sectors a técnico may work in beyond their own tasks                                                             | Team Lead                                                                  |
| `app_devices`        | A device as seen for one person (device key from its own cookie)                                                       | Server (service role)                                                      |
| `app_sessions`       | Each signed-in session: shared or personal, last seen, revoked and why                                                 | Server (service role)                                                      |
| `sign_in_attempts`   | Rate limit (5 failures per email or IP → 5-minute pause); purged after 30 days                                         | Server only; no one signed in can read it                                  |
| `notification_prefs` | Email and push on or off per person                                                                                    | The person                                                                 |

Notes:

- **Email** is unique case-insensitively (`lower(email)` index); sign-in looks people up by it.
- **Work ID** is stored as a bcrypt hash (`pgcrypto`, `extensions.crypt`). Nobody signed in can
  read the hash, Team Leads included (column privileges). The last 4 characters are shown
  instead.
- **Devices** are unique per (person, device key), not globally: a shared workshop laptop is
  used by several people. (The brief listed `id = device ID`; this is the one deviation.)
- **Times** are `timestamptz` in UTC; Europe/Lisbon is applied when showing them.

## How access is enforced

Three layers, from coarse to fine:

1. **Privileges.** `anon` has none. `authenticated` may read the tables through RLS, update only
   `profiles.locale` and its own preferences, and write sectors, areas and sector access (RLS
   then limits that to Team Leads). `work_id_hash` isn't in the granted columns at all.
2. **RLS policies**, one per action and audience, for example `profiles_select_own` and
   `profiles_select_team_lead`.
3. **Helper functions** in the `private` schema, which the API can't reach:
   `current_app_role()`, `is_active_user()`, `is_team_lead()`, `has_sector_access(sector)`.
   They are `security definer` (so they can read `profiles` without recursing into its RLS),
   use `search_path = ''`, and only ever check the **caller** (`auth.uid()`).

Policies call helpers as `(select private.is_team_lead())`, so Postgres evaluates them once per
query instead of once per row.

| Who                       | Profiles   | Sectors, areas | Sector access     | Devices, sessions | Preferences | Sign-in attempts |
| ------------------------- | ---------- | -------------- | ----------------- | ----------------- | ----------- | ---------------- |
| Técnico (± sector access) | Own        | Read           | Own               | Own               | Own         | —                |
| Team Lead                 | All (read) | Read + write   | All, read + write | All (read)        | Own         | —                |
| Consulta                  | Own        | Read           | Own (none)        | Own               | Own         | —                |
| Deactivated person        | —          | —              | —                 | —                 | —           | —                |
| Not signed in (`anon`)    | —          | —              | —                 | —                 | —           | —                |

A deactivated person loses everything at once, because every policy checks `is_active_user()`.

## Migrations

All schema changes are migrations in `supabase/migrations/` (CLAUDE.md, Data model):

```bash
pnpm db:start                                   # local Supabase (Docker Desktop must run)
pnpm exec supabase migration new <name>         # new file, then write SQL
pnpm db:reset                                   # re-apply migrations + seed locally
pnpm db:test                                    # pgTAP
pnpm db:types                                   # regenerate packages/db-types from local
```

Pushing to staging needs the lead's approval each time (`docs/guides/environments.md`):
`pnpm exec supabase db push --remote --dry-run`, then without `--dry-run`. Without Docker, types
can be generated from the linked project: `pnpm exec supabase gen types typescript --linked`.

## Tests (pgTAP)

`supabase/tests/database/*.test.sql`, run by `pnpm db:test` and by CI's database job whenever
`supabase/**` changes.

- Each file runs in a transaction and rolls back. Fixtures use fixed id prefixes
  (`11111111-…` people, `22222222-…` sectors…), and counts are scoped to them, because the
  database may also hold seed rows.
- `pg_temp.act_as(<uuid>)` switches to the `authenticated` role with that person's JWT claims;
  `act_as_anon()` to `anon`. Both reset the role first.
- `010_access_rls.test.sql` covers every policy per role and sector (46 checks), plus "every
  table has RLS" and "anon has no privileges".

**Every new table gets RLS in the same migration and pgTAP for each role** (definition of done).

## Seed (development only)

`supabase/seed.sql` loads on `pnpm db:reset`, locally only. Never against staging data you want
to keep, never production.

| Person        | Email                        | Work ID | Role      | Sector access |
| ------------- | ---------------------------- | ------- | --------- | ------------- |
| Ana Ribeiro   | `ana.ribeiro@example.test`   | 1001    | Team Lead | —             |
| João Ferreira | `joao.ferreira@example.test` | 2001    | Técnico   | Laminadores   |
| Sara Pinto    | `sara.pinto@example.test`    | 2002    | Técnico   | Contínuos     |
| Rui Costa     | `rui.costa@example.test`     | 2003    | Técnico   | none          |
| Carla Lopes   | `carla.lopes@example.test`   | 3001    | Consulta  | —             |

Two sectors (Laminadores, Contínuos) and two areas (Fiação 1 `F1`, Fiação 2 `F2`).

## Extending

- **New table:** migration with the table, indexes on every foreign key, `enable row level
security`, explicit grants (start from none), one policy per action and audience using the
  `private` helpers, and pgTAP cases per role in the same PR.
- **New rule-bearing write** (logs, corrections, team changes): a `security definer` function
  that checks the caller's role and the rules in one transaction (ADR-003), exposed only to the
  roles that may call it.
