# ADR-013 — Audit PDFs with @react-pdf/renderer

Status: accepted · 28 November 2026 · brief §2, §5

## Context

Team Leads and Consulta export one log record, and a machine's history for a date range, as PDF
for audits.

## Decision

Generate PDFs with `@react-pdf/renderer` in a Node Route Handler, reusing the app's typography
(Inter, Geist Mono) and i18n messages. Layouts follow design request R8.

## Alternatives

- **A headless browser (Playwright, Puppeteer):** heavy on serverless and slow to cold-start.
- **Browser print CSS:** inconsistent output, and not a real file for audits.

## Consequences

Machine history PDF is first on the cut line if the schedule slips (brief §2); the record PDF
stays.
