# Architecture decision records

One file per decision: `NNN-short-title.md` with Context, Decision, Alternatives, Reasoning,
Consequences. ADR-001 to ADR-013 are written in K0 from `docs/technical-architecture-brief.md`
§21. A later change amends or supersedes an ADR; it is never edited silently.

| ADR                                                | Decision                                                     | Status                                          |
| -------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------- |
| [001](001-one-pwa-for-every-device.md)             | One PWA for every device; native app is phase 2              | Accepted                                        |
| [002](002-single-tenant-role-and-sector-access.md) | Single tenant; access by role and sector, enforced by RLS    | Accepted                                        |
| [003](003-supabase-and-security-definer-writes.md) | Supabase; rule-bearing writes via security-definer functions | Accepted, amended (publishable/secret API keys) |
| [004](004-pnpm-monorepo.md)                        | pnpm monorepo: `apps/web` and shared packages                | Accepted                                        |
| [005](005-sign-in-with-email-and-work-id.md)       | Sign-in with email and work ID; accepted risk                | Accepted, review 26 Feb 2027                    |
| [006](006-no-payments.md)                          | No payments                                                  | Accepted                                        |
| [007](007-notifications-outbox.md)                 | Notifications through an outbox; email and web push          | Accepted                                        |
| [008](008-offline-queue-and-sync.md)               | Offline queue, idempotent ordered sync                       | Accepted, amended (`@serwist/turbopack`)        |
| [009](009-versioned-templates.md)                  | Versioned machine templates                                  | Accepted                                        |
| [010](010-hour-readings-append-only.md)            | Operating hours as append-only readings                      | Accepted                                        |
| [011](011-vercel-and-supabase-free-tiers.md)       | Vercel and Supabase on free tiers until 15 Jan 2027          | Accepted                                        |
| [012](012-i18n-locale-from-profile-cookie.md)      | next-intl; locale from the profile cookie, no locale in URLs | Accepted                                        |
| [013](013-audit-pdfs-with-react-pdf.md)            | Audit PDFs with @react-pdf/renderer                          | Accepted                                        |
