# Contributing to WOS

## Branches

- `main` — stable, reviewed code only. Never force-push.
- `develop` — integration.
- `feature/<short-name>` — one task each, merged into `develop` by pull request.

## Before every commit

1. `npm test` — all tests pass.
2. `npm run lint && npm run format:check && npm run typecheck`.
3. `npm run secrets:scan` — no secrets, credentials or private evidence.
4. Update the relevant document in `docs/`.

## Rules that code must never break

See the "Hard rules" in `docs/product-requirements.md`. Where possible, enforce a rule in the database (`database/migrations/`) as well as in code, and add a test that fails if the rule is broken.

## Data

- Never commit real evidence files, submitter details or personal information.
- Test fixtures must be clearly fictional: no real names, use `example.org` URLs and the `XX` country code.
- Never add seed incidents or statistics.

## Editorial authority

Code changes do not change editorial policy. Changes to the evidence protocol, attribution rules or publication rules need founder approval.
