# ADR-001 — One PWA for every device

Status: accepted · 28 November 2026 · brief §1, §5, §17

## Context

InoTooL runs on the workshop laptop, shared section tablets and técnicos' company phones
(mixed iOS and Android). The build has about seven working weeks, holidays included. The floor
has one Wi-Fi network, so offline use is normal.

## Decision

Ship one responsive, installable web app (Next.js PWA) for every device. Breakpoints come from
Figma: 390 phone (bottom tab bar), 1024 tablet (rail, right panel as a sheet), 1280–1440
desktop. A native Expo app is phase 2 and is built only if a trigger in brief §17 is met.

## Alternatives

- **Native app plus web admin:** two codebases, store review and slower delivery for one mill.
- **Expo for everything (with web):** weaker desktop admin and more complex offline storage on web.

## Reasoning

One codebase meets the deadline. Service worker and IndexedDB cover offline logging. iOS 16.4+
supports web push for installed apps.

## Consequences

- iOS can evict the storage of a home-screen app left unused for weeks. Mitigations: sync on
  every open and warn when anything stays unsynced for more than 12 h (ADR-008).
- On iPhone, push works only once the app is installed. Email stays the always-on channel (ADR-007).
- `packages/domain`, `validation` and `db-types` stay framework-free so a native app can reuse them.
