# ADR-009 — Versioned machine templates

Status: accepted · 28 November 2026 · brief §4, §9

## Context

Team Leads change a template's log fields over time. Saved logs are audit records and must keep
the fields they were filled in with.

## Decision

`template_versions` holds the field definitions as Zod-validated JSON, with a version number.
Every log stores the `template_version_id` it was saved with. Editing fields creates a new
version that applies to new logs only. Removing a field keeps it on saved logs. The log form and
its Zod schema are built at runtime from the version's fields, by a builder in `packages/domain`.

## Alternatives

- **Editing fields in place:** old logs would lose or misread their values.
- **One column per field:** every template change would need a migration.

## Consequences

PDFs and history render each log against its own version.
