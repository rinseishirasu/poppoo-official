# POPPŌ SYSTEM — INTEGRATED UPDATE RC3
Approved scope: all twelve workstreams. Baseline RC2 ecddc9da272ddf624fd28806bfb82aa47cbaf96b; isolated CI 47449693138 passed. Preserve RC2 PR #7 and RC1 PR #6; RC3 includes both, one combined release only. Do not merge intermediate PRs separately. No main or production changes in development.

## Architecture and sequencing
Use existing Cloudflare Worker/D1 and public GitHub site, no new paid dependencies. Reuse stable account IDs, audit, current assignment scope, existing notifications, official projects, publication queues and department work. Separate public data from private records. Default new flags off; additive migrations only; no production grants, synthetic fixture data or external notifications. Free-tier actual load still needs verification.

| Phase | Workstream | Reuse and new scope | Acceptance |
|---|---|---|---|
| 1 | Onboarding | Accounts/invitations, member dossier, profile approvals, managers, tasks. Add checklist, initial guidance and rule-confirmation tracking (not presumed agreement). | Own/admin scope, pending/unknown distinguished, no automatic grants |
| 1 | Lifecycle | Existing pause/resume/leave applications and published activity status, account state separate; explicit lifecycle transitions with review and history. | No automatic suspension/deletion/public changes from request acceptance; offboarding checklist |
| 2 | Event center | Official projects, participant approvals, existing event masters/publication and department tasks. Add preparation milestones, timetable, post-event review. | No duplicate event registrations, optional participation, existing publishing guards |
| 2 | Talent analytics | Activity logs, goals and event data. Add own aggregate trends and explicitly scoped shared metrics. | No invented REALITY metrics, no private text, no rankings by default |
| 3 | Support desk | Existing member support requests/messages, manager cases and departmental requests; extend routing rather than duplicate. | Separate technical/operational inquiry scope, ticket ID, status, no default cross-department access |
| 3 | Knowledge center | Existing member support resources and staff resources; search/categories and audience separation. | Only published/authorized text; no private staff content in member search |
| 4 | Partnership center | Department partnership cases/notes; extend partner directory and controlled linkage. | No automatic external outreach; scoped contact access |
| 4 | Creative assets | Existing public assets and approved resource metadata, links and version history. | No new R2 requirement; no arbitrary upload or secret-bearing links |
| 5 | Member voice | Surveys, requests; add optional feedback proposal workflow and moderation. | Opt-in visibility, no forced public voting or personal data |
| 5 | Achievements | Existing activity/anniversary/public achievement fields; add evidence-backed earned records, optional publication via approval. | No automatic public badges; avoid competitive ranking |
| 6 | Incident center | System monitor, diagnostics, recovery center and operational tasks; add incident timeline and follow-up. | No auto restore, retry or production mutation |
| 6 | Existing improvements | Review i18n, CSV with formula injection protection, org hierarchy, delegation, calendar collisions/ICS, digital card styling/verification, staff-only notifications, config history. | Scope each increment, reuse existing gates, no external identity claim |
| 7 | Integrated release | RC2 remaining hardening, RC3 feature gates, CI, full migration rehearsal, backup/restore plan, production readiness and rollback. | Explicitly track unresolved items, one release, no intermediate deployment |

## Phase 1 increment
Read-only onboarding overview using existing account, profile approval, current manager, application and first held-meeting metadata. PORTAL_LIFECYCLE_ENABLED defaults off. Admin sees paginated member accounts and own account states; member sees own checklist only. No email, private application text or reflection text. An approved profile request does not prove current public profile publication. Accepted pause/resume/leave applications do not determine actual activity state; no automatic lifecycle transition. Manual rule confirmation, onboarding assignment workflow and explicit lifecycle state/history are pending; do not represent them as implemented. No new migration in this increment.
