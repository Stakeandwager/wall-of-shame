# Deployment

_Nothing has been deployed. Paid infrastructure, domains and making the site public all require founder approval._

## Requirements

- Node.js 20+ host able to run `next start` (or a platform that runs Next.js).
- PostgreSQL 16 with the `pgcrypto`, `citext` and `pg_trgm` extensions.
- Environment variables from `.env.example`, set in the host — never committed.

## Steps

1. `npm ci && npm run build`
2. `npm run db:migrate` against the production database.
3. Set `WOS_ENV=production`. This hides demonstration data, refuses to load it, and **disables the development editor sign-in**.
4. Configure managed authentication for editors (**not yet implemented** — required before launch). Candidates: a hosted identity provider with multi-factor authentication. The editor role mapping stays in the `editors` table.
5. Leave `WOS_ALLOW_INDEXING` unset until the founder approves public launch; until then every page is `noindex`.
6. Run `npm run demo:verify-clean` against production. It must pass.

## Backups and recovery (to be set up)

- Daily automated PostgreSQL backups with point-in-time recovery, retained ≥30 days.
- A tested restore procedure, documented here once performed.
- Because history tables are append-only, restores should be to a new database, then verified.

## Monitoring (to be set up)

Basic uptime checks on `/` and error logging from the Next.js server.
