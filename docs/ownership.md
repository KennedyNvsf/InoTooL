# Ownership register

Accounts are held by NortBrand during the build and transferred to INOVAFIL at handoff
(lead's decision, 28 November 2026). Credentials live in the password manager, never in chat
or in this repository.

| Account                       | Purpose                      | Owner now                                                      | Owner after handoff                   | Billing                   | Renewal         | Access                                        |
| ----------------------------- | ---------------------------- | -------------------------------------------------------------- | ------------------------------------- | ------------------------- | --------------- | --------------------------------------------- |
| GitHub repository `inotool`   | Code, issues, CI             | Lead's personal GitHub account (NortBrand has no organization) | INOVAFIL org, via repository transfer | Free                      | —               | Lead (admin); add a second admin collaborator |
| Vercel project                | Hosting                      | NortBrand (Hobby)                                              | INOVAFIL team                         | Free → review 15 Jan 2027 | Monthly if paid | NortBrand                                     |
| Supabase staging + production | Database, auth, storage      | NortBrand org                                                  | INOVAFIL org (project transfer)       | Free → review 15 Jan 2027 | Monthly if paid | NortBrand                                     |
| Resend                        | Transactional email          | NortBrand                                                      | INOVAFIL                              | Free                      | —               | NortBrand                                     |
| VAPID key pair                | Web push                     | Generated in the app's env                                     | Stays with the production project     | —                         | —               | Server env only                               |
| Sentry (if confirmed)         | Error tracking               | NortBrand                                                      | INOVAFIL                              | Free                      | —               | NortBrand                                     |
| DNS `inovafil.pt`             | App subdomain, email records | INOVAFIL                                                       | INOVAFIL                              | INOVAFIL                  | INOVAFIL        | INOVAFIL contact (to be named)                |

Transfer steps are part of `docs/guides/go-live.md`.
