# WOS automated test report

Generated: 2026-12-20T11:48:42.067Z  
Code version: uncommitted

## Unit and integration tests: 76/76 passed

### casualties.test.ts

- PASS — casualty figures keeps every estimate separate and never sums them
- PASS — casualty figures excludes figures that have not been accepted
- PASS — casualty figures formats single figures and ranges

### database-rules.test.ts

- PASS — database hard rules revisions cannot be edited or deleted
- PASS — database hard rules audit history cannot be edited or deleted
- PASS — database hard rules editorial reviews cannot be edited or deleted
- PASS — database hard rules the demonstration purge switch cannot delete real history
- PASS — database hard rules an incident cannot be published without an editor's publish review
- PASS — database hard rules an allegation cannot be inserted as established or changed without a review
- PASS — database hard rules submissions cannot skip review and jump to accepted
- PASS — database hard rules a confirmed figure cannot include missing people or be a range
- PASS — database hard rules every casualty figure needs a source and an uncertainty explanation
- PASS — database hard rules permanent identifiers cannot be changed
- PASS — database hard rules issues sequential permanent identifiers and separate demonstration identifiers
- PASS — database hard rules assigns the register by incident date: 1 Jan 2027 onward is daily, earlier is historical
- PASS — database hard rules a historical incident submitted in 2027 stays historical
- PASS — database hard rules rejects an end date before the start date

### demonstration-workflow.test.ts

- PASS — Demonstration incident: complete workflow 1. A visitor opens WOS: cause categories load and no demonstration data appears in statistics
- PASS — Demonstration incident: complete workflow 2. The visitor navigates to the cause category and finds the demonstration incident
- PASS — Demonstration incident: complete workflow 3. The visitor opens the demonstration incident
- PASS — Demonstration incident: complete workflow 4. The page shows date, location, description and casualty information — figures kept separate
- PASS — Demonstration incident: complete workflow 5. The page shows a clearly labelled demonstration actor attribution, still only alleged
- PASS — Demonstration incident: complete workflow 6. The page shows the sample evidence sources
- PASS — Demonstration incident: complete workflow 7. Evidence strength is calculated and explained — separately for incident and attribution
- PASS — Demonstration incident: complete workflow 7b. Responsibility cannot be established on that one-star evidence
- PASS — Demonstration incident: complete workflow 8. A visitor submits a correction and additional information
- PASS — Demonstration incident: complete workflow 8b. Submissions about demonstration incidents are refused when demonstrations are hidden
- PASS — Demonstration incident: complete workflow 9. The submission enters the private editorial queue and is not public
- PASS — Demonstration incident: complete workflow 10. An editor reviews the submission
- PASS — Demonstration incident: complete workflow 11a. The editor requests more information; the submitter responds
- PASS — Demonstration incident: complete workflow 11b. The editor rejects an unsupported submission
- PASS — Demonstration incident: complete workflow 11c. The editor accepts the correction
- PASS — Demonstration incident: complete workflow 12. The approved change appears on the page and in the incident's revision history
- PASS — Demonstration incident: complete workflow 13. The system records who made each editorial decision and when
- PASS — Demonstration isolation is never counted in public statistics
- PASS — Demonstration isolation is invisible to every public read when demonstrations are hidden (production)
- PASS — Demonstration removal removes the demonstration incident and every associated record
- PASS — Demonstration removal verifies that no demonstration records remain
- PASS — Demonstration removal keeps a permanent record that the purge happened
- PASS — Demonstration removal refuses to load demonstration data in production

### evidence-stars.test.ts

- PASS — evidence stars gives zero stars when nothing has been accepted
- PASS — evidence stars gives one star for one accepted source
- PASS — evidence stars gives two stars for two independent sources
- PASS — evidence stars does not let a republished copy increase strength
- PASS — evidence stars treats many articles repeating one original as a single source
- PASS — evidence stars merges chains of republication transitively
- PASS — evidence stars does not merge sources that merely cite each other
- PASS — evidence stars gives three stars for three independent sources
- PASS — evidence stars gives three stars for an accepted authoritative finding
- PASS — evidence stars ignores an authoritative finding that has not been accepted
- PASS — evidence stars explains every level in ordinary language
- PASS — evidence stars depends only on sources — the function takes no deaths, votes or popularity input

### permissions-and-privacy.test.ts

- PASS — publication accepted new incidents are drafts and not public
- PASS — publication an ordinary editor cannot publish
- PASS — publication a senior editor cannot publish without an accepted source
- PASS — publication a demonstration account cannot act on real records
- PASS — publication only senior editors may mark an authoritative finding
- PASS — publication a senior editor publishes once a source is accepted
- PASS — attribution new attributions always start as alleged
- PASS — attribution an ordinary editor cannot establish responsibility
- PASS — attribution a senior editor can establish responsibility on two independent sources
- PASS — attribution establishing responsibility of a living person requires an admin
- PASS — attribution status changes require a written explanation
- PASS — attribution one incident with several actors does not change its casualty or evidence totals
- PASS — privacy never exposes submitter contact details or private source notes publicly
- PASS — privacy shows only accepted sources publicly
- PASS — search and duplicates finds published incidents by text and by permanent ID
- PASS — search and duplicates filters by register
- PASS — search and duplicates flags likely duplicates by similar title or same country and date
- PASS — search and duplicates a new submission is told about likely duplicates

### validation.test.ts

- PASS — submission validation accepts incomplete information and never requires naming anyone responsible
- PASS — submission validation allows anonymous submissions
- PASS — submission validation requires adult confirmation
- PASS — submission validation rejects bot-filled honeypot fields
- PASS — submission validation rejects non-http source links
- PASS — submission validation rejects proposed changes to fields that submissions cannot change

## Browser end-to-end workflow: 14/14 passed (run 2026-12-20T11:46:44.025Z)

- PASS — 1. Visitor opens WOS
- PASS — 2. Visitor navigates to the cause category
- PASS — 3. Visitor opens the demonstration incident
- PASS — 4. Page shows date, location, description and separated casualty figures
- PASS — 5. Page shows the labelled demonstration actor attribution as alleged
- PASS — 6. Page shows the evidence sources
- PASS — 7. Evidence strength is calculated and explained separately
- PASS — 8. Visitor submits a correction
- PASS — 9. Submission enters the private editorial queue; public page unchanged
- PASS — 10. An editor reviews the submission
- PASS — 11. Editor requests more information, submitter answers, editor accepts
- PASS — 12. Approved change appears on the page and in the revision history
- PASS — 13. System records who made each decision and when
- PASS — Mobile layout renders the incident page
