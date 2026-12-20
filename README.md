# WOS — The Human Casualty Register

**Every death deserves a record. Every attribution deserves evidence.**

WOS records who died, what happened, who was responsible where evidence establishes it, and where the information comes from. It is not a social network, a voting platform, a leaderboard, a game or a news aggregator, and it never declares anyone guilty automatically.

> **Status:** pre-launch. Milestones 0–4 are built and tested (foundation, visual identity, database, demonstration incident, full incident workflow). See [`docs/build-reports/`](docs/build-reports/) for checkpoint reports and [`docs/launch-checklist.md`](docs/launch-checklist.md) for what remains before public launch.

## What is here

| Path                   | Contents                                                               |
| ---------------------- | ---------------------------------------------------------------------- |
| `frontend/`            | Next.js website (public pages and the editorial dashboard)             |
| `backend/src/`         | Domain logic shared by the website, scripts and tests                  |
| `database/migrations/` | PostgreSQL schema. Many hard rules are enforced here, not only in code |
| `database/seeds/`      | Reference data only. **No incident data is ever seeded.**              |
| `tests/`               | Automated tests, including the full demonstration workflow             |
| `scripts/`             | Migrations, demonstration load/remove/verify, secret scan, reports     |
| `docs/`                | Product, policy, data and deployment documentation                     |

## Run it locally

Requirements: Node 20+ and PostgreSQL 16.

```bash
npm install
cp .env.example .env.local          # then fill in values; never commit this file
npm run db:local                    # optional: starts a throwaway local PostgreSQL and prints URLs
export $(grep -v '^#' .env.local | xargs)
npm run db:migrate
npm run editor:create -- you@example.org "Your Name" senior_editor
npm run demo:load                   # optional: fictional demonstration incident (refused in production)
npm run dev
```

Open http://localhost:3000. Editors sign in at `/editor/sign-in` with `WOS_DEV_EDITOR_TOKEN` (development only — disabled in production).

## Tests

```bash
npm test                 # unit, integration and database-rule tests (needs TEST_DATABASE_URL or db:local)
npm run test:report      # same, and writes reports/test-report.md
npx tsx tests/e2e/demonstration-workflow.e2e.ts   # browser walkthrough of the 13-step workflow
npm run lint && npm run typecheck && npm run secrets:scan
```

## Before launch: remove demonstration data

```bash
npm run demo:remove          # deletes every demonstration record, keeps a permanent note that it did
npm run demo:verify-clean    # fails if anything demonstration-related remains
```

## Ground rules

- Submissions are never published automatically.
- Allegations never automatically become established facts.
- Duplicate sources never increase evidence strength.
- Casualty estimates are never combined.
- Corrections never erase history.
- Private evidence and submitter details are never public.
- No fabricated records, figures or statistics — empty sections say research is underway.

Product owner and final authority: WOS Founder. Built with AI assistance (ChatGPT by OpenAI for the specification; Claude by Anthropic for this implementation).
