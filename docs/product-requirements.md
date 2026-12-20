# Product requirements

Source of truth: _WOS Revised Master Build Specification v2.0_. This file records how it is implemented.

## Mission

A public international record of human deaths, the events that caused them, documented responsibility where established, and the evidence supporting every claim.

## Fixed product decisions

| Decision                            | Implementation                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------ |
| Public browsing                     | Yes — all published records, no account needed                                             |
| Public submissions                  | Yes — anonymous allowed, adults only, all reviewed                                         |
| Automatic publication               | Never — enforced by database triggers                                                      |
| Historical archive / Daily Register | Split by incident date (before / from 1 Jan 2027)                                          |
| Initial scope                       | Human deaths                                                                               |
| Evidence indicators                 | 0–3 stars, separate from death figures                                                     |
| Comments, voting                    | Not built                                                                                  |
| Child-friendly access               | Educational page only; no participation features (see safeguarding.md)                     |
| Accusation without evidence         | Not publishable — claims start "alleged"; "established" needs ≥2 stars and a senior editor |

## Hard rules and where they are enforced

| Rule                                 | Database                                                                        | Code                                                               | Test                                     |
| ------------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------- |
| Submissions never auto-publish       | submission status transitions; publication requires a `publish_incident` review | `publishIncident` (senior editor, ≥1 accepted source)              | database-rules, permissions              |
| Allegations never auto-establish     | attribution status change requires new `set_attribution_status` review          | `setAttributionStatus` (≥2 stars, senior; admin for living people) | database-rules, workflow 7b, permissions |
| Duplicate sources never add strength | `source_relationships`                                                          | `assessEvidence` union-find                                        | evidence-stars, workflow 7               |
| Estimates never combined             | separate `casualty_reports` rows; confirmed = single figure, no missing         | `groupCasualtyReports`                                             | casualties, workflow 4                   |
| Corrections never erase history      | `revisions`, `editorial_reviews`, `audit_log` append-only                       | every change writes a revision                                     | database-rules, workflow 12              |
| Private evidence never public        | private columns never selected by public queries                                | `getPublicIncident`                                                | permissions (privacy)                    |
| Demonstration never in production    | `is_demonstration` + `WOS-DEMO-` IDs; purge only deletes flagged rows           | hidden when `WOS_ENV=production`; load refused                     | workflow (isolation, removal)            |
| No fabricated seeds                  | only the cause taxonomy is seeded                                               | —                                                                  | review                                   |

## Milestones

0 Foundation ✔ · 1 Visual ✔ · 2 Database ✔ · 3 Demonstration ✔ · 4 Workflow ✔ · 5 Actors (core done; actor pages pending) · 6 Evidence files · 7 Archive/register (core done; filters pending) · 8 Dashboard (core done; editor management pending) · 9 Demo removal (scripted and tested) · 10 Release candidate
