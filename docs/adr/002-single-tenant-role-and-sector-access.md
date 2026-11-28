# ADR-002 — Single tenant; access by role and sector

Status: accepted · 28 November 2026 · brief §3, §9

## Context

InoTooL serves one company on one site. Permissions depend on a role (`tecnico`, `team_lead`,
`consulta`) plus per-sector grants that widen what a técnico can read and write.

## Decision

There is no tenant column (`business_id`). Access is decided by the role on `profiles` and the
rows in `sector_access`, and enforced in PostgreSQL. RLS runs on every table, through helper
functions `current_role()` and `has_sector_access(sector)`. The UI only mirrors these rules.

## Alternatives

- **Multi-tenant schema "just in case":** adds a column, indexes and policy clauses to every
  table for a second customer that does not exist.
- **Checks only in the application:** one missed check leaks data. The database is the boundary.

## Reasoning

A simpler schema, plus policies that read like the permission table in brief §3.

## Consequences

- nb-se sections 42–44 and 89 (multi-tenancy) apply as role and sector isolation.
- pgTAP covers every policy for every role, with and without sector access.
- Supporting a second company later would need a migration that adds a tenant key.
