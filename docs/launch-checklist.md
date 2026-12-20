# Launch checklist

Target: 1 January 2027. Accuracy, security and safeguarding take priority over the date.

## Engineering

- [x] Repository foundation, CI, secret scanning
- [x] Database schema with enforced hard rules
- [x] Homepage, categories, archive, daily register, search, incident pages
- [x] Submission, review, request-information, accept/reject, corrections, revision history, audit log
- [x] Evidence stars with independence checks; separate incident/attribution scoring
- [x] Demonstration incident: full workflow tested (automated + browser)
- [x] Demonstration removal and clean-database verification (scripted and tested)
- [ ] **Managed editor authentication** (blocking)
- [ ] Rate limiting / abuse protection on submissions and status lookups (blocking)
- [ ] Evidence file upload to private storage, validation, redaction (Milestone 6)
- [ ] Public actor pages; filters by country and date (Milestones 5, 7)
- [ ] Editor account management UI (Milestone 8)
- [ ] Hosting, backups, restore test, monitoring
- [ ] Run `demo:remove` and `demo:verify-clean` on production

## Founder decisions

- [ ] Hosting provider and budget
- [ ] Domain name
- [ ] Software licence, and licence for published records
- [ ] Legal advice on defamation and data protection before any real allegation is published
- [ ] Legal home/jurisdiction of the project
- [ ] Editorial team: who are the editors and senior editors
- [ ] Confirm adult-only submissions (currently 18+)
- [ ] Security contact address
- [ ] Approval to make the production site public and indexable
