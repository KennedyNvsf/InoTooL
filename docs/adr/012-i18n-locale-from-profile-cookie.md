# ADR-012 — i18n with next-intl, locale from the profile, no locale in URLs

Status: accepted · 28 November 2026 · brief §5

## Context

The app ships in Portuguese (default) and English from day one, and each person picks a language
in their profile. Emails and push link to screens, and those links must work for anyone.

## Decision

Use next-intl without i18n routing. The locale is read from the `inotool-locale` cookie in
`i18n/request.ts`, and falls back to `pt`. Sign-in sets the cookie from the profile, and the
profile screen changes it. URLs never contain a locale. Messages live in
`apps/web/messages/{pt,en}.json`. A unit test keeps their keys identical, and the release guard
fails on untranslated keys. `<html lang>` is `pt-PT` or `en`.

## Alternatives

- **`/[locale]/` URL segments:** one URL per language per screen, which complicates links from
  emails and push for no SEO benefit in an internal app.

## Consequences

- Reading the cookie makes every page dynamic. The sign-in shell, 404 and Privacy pages are
  rendered dynamically, which is cheap. The offline page is precached by the service worker in
  the device's language (ADR-008).
- Business timezone for formatting is `Europe/Lisbon`.
