# Security policy

## Reporting a vulnerability

Please do not open a public issue. Contact the WOS founder privately through the repository owner's GitHub profile until a dedicated security contact is set up (see docs/launch-checklist.md).

Include what you found, how to reproduce it, and its likely impact. Please do not access or modify data that is not yours.

## Sensitive areas

- Submitter contact details and private editorial notes are stored privately and must never appear on public pages.
- Original evidence files (Milestone 6) must remain in private storage; only reviewed, redacted material may become public.
- The append-only history tables (`revisions`, `editorial_reviews`, `audit_log`) must never permit edits or deletion of real records.

## Current limitations (pre-launch)

- Editor sign-in is a development-only token method. It is disabled when `WOS_ENV=production`. Managed authentication must be added before launch.
- No rate limiting yet on public submissions or the submission status lookup.
- Evidence file upload is not yet implemented.
