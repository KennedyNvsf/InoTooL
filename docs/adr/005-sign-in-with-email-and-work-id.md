# ADR-005 — Sign-in with company email and work ID

Status: accepted (accepted risk) · 28 November 2026 · review 26 February 2027 · brief §8

## Context

INOVAFIL and the design chose sign-in with company email plus the work ID printed on the
badge: no password and no code. Supabase Auth has no such method.

## Decision

A Server Action validates email and work ID with Zod and applies a Postgres rate limit (5
failures per email or IP → 5-minute pause). It looks up the active profile and compares the
work ID in constant time. It then creates a normal Supabase session server-side: a magic-link
token is generated and verified on the server, never emailed. It records an `app_sessions` row
and, for a new device (not the first sign-in ever), enqueues the new-device email. Errors
follow Figma `166:159` and never say which field is wrong.

## Alternatives

- **Password or OTP:** rejected by the client for floor use with gloves, on shared tablets.
- **SSO:** INOVAFIL has no identity provider available for this project.

## Reasoning

A real Supabase session keeps `auth.uid()` and RLS working everywhere.

## Consequences (accepted risk)

Colleagues can guess both values. Mitigations: lockout, neutral errors, 15-minute sign-out on
shared devices, new-device email, "Não fui eu" (revokes every session and alerts the Team
Lead), and immediate deactivation. Logged as TD-002, with a review after the first month.
