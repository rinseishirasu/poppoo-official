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

## Phase 1 — onboarding and lifecycle
The original overview lists account setup, profile approval, current primary manager, held meeting and pending lifecycle applications. Open a member's detail from this list to manage onboarding and internal activity history. Members enter via their own portal and see only their records.

- System administrators assign the actual guidance or rules text to a member. Each assignment keeps its version and exact text. Members explicitly acknowledge the current edition themselves. A replacement edition starts pending, and an unassigned item remains distinct from an unread one.
- Existing accounts have unknown activity status until an administrator verifies their starting state (active or paused). After ordinary application review, an administrator separately records an accepted pause, resume or leave for the same member. Repeated submissions, stale revisions and superseded applications cannot overwrite history. After leave, administrators can record handover and review of public listings in the offboarding checklist.
- All writes and corresponding audit entries are atomic. These records do not change account access, public listings, manager assignments or notification delivery.
- Migration `0052_member_lifecycle.sql` is additive. Apply it before enabling `PORTAL_LIFECYCLE_ENABLED` (default off). Health includes `lifecycleSchemaReady`. Integration tests cover both portal roles and the migration rehearsal upgrades from 0033, restores, and reapplies through 0052.

## Phase 2 — official project operations
Open an existing project in the system administrator portal to track preparation, set start/end times in JST, and keep retrospective notes. Accepted participants can open their timetable from the same project in the member portal. A withdrawn entry or cancelled project immediately loses timetable access. Preparation and review are private to system administrators. A cancelled project retains its operational records and permits retrospective edits.

Migration `0053_official_project_items.sql` attaches items to the existing project ID. The new `PORTAL_PROJECT_OPERATIONS_ENABLED` switch defaults off and requires official projects to be enabled. It leaves event masters, participant approval, public publishing, and notifications on their existing paths. Health reports `projectOperationsSchemaReady`; the integrated migration rehearsal now covers 0033 through 0053.

## Phase 2 — talent activity analytics
The member's existing monthly summary accepts an end month and shows six months of their activity records, distinct activity dates, newly created goals and registered events by start date. Totals include zero months, exclude cancelled events, and stop at the current JST date. The manager detail shows current active/completed counts for goals the member explicitly shared with this manager under the current assignment revision. Revoking a share or changing the assignment revokes the associated metrics. No text, private activity totals, rankings or REALITY platform metrics are added to shared data.

Enable `PORTAL_ACTIVITY_ANALYTICS_ENABLED` with member support for the expanded summary. The flag defaults off and requires no new migration. The existing monthly report remains available with its original behavior when disabled. Phase 2 implementation is complete on the development branch. Phase 3 covers inquiry routing and knowledge search.

## Phase 3 — knowledge search (first increment)
`PORTAL_KNOWLEDGE_CENTER_ENABLED` defaults off. Search existing member resource titles and descriptions within existing category and publication scope. Staff search is restricted to the selected authorized department, category and existing archive permissions, and retains filters across pagination. Search is literal substring matching, bounded to 100 characters, with no cross-audience index or new table. This increment does not complete inquiry routing.

## Phase 3 — support desk routing
Migration 0054 adds a route record to existing request IDs. New tickets choose activity, technical or operations; old requests remain unclassified until reviewed. The full stable existing request UUID is displayed with a POP-TKT prefix. Administrators can filter queues and change routes with optimistic revisions and atomic audit records; existing administrator assignment/priority and owner/admin message permissions are unchanged. Queue labels are not department permissions: no staff or manager is granted access by routing. Direct department-level delegation is not implemented in this increment. PORTAL_SUPPORT_DESK_ENABLED defaults off, requires member support and migration 0054, and reports schema and enabled status in health. No external messages or publication are triggered.

## Phase 3 — individual department delegation
Migration 0055 introduces one explicit assigned staff account and position per ticket, with read or reply permission and revocation. Only system administrators may delegate; a classification alone never grants access. Current appointment and route revisions are checked; inactive or closed tickets are hidden from staff. A reopened ticket may regain access if its previous grant is still current, so revoke the grant when ending the assignment. Replies share the original thread and survive revocation. The original message insert guard is replaced to retain owner/admin rules and allow an explicitly scoped delegate; no legacy data rows change. PORTAL_SUPPORT_DELEGATION_ENABLED defaults off and requires staff portal and support desk. No department-wide automatic access is granted.

## Phase 4 — partnership directory
Migration 0056 adds a department-scoped partner directory and links to existing partnership cases without changing their legacy partner text. Uses existing partnership work permissions (including session checks) for reading/writing. Names are unique per department, up to 200 partners; latest 100 cases can be linked/unlinked, with revisions and audit. Archived partners remain linked until explicitly unlinked. No external outreach or public writes. PORTAL_PARTNERSHIP_CENTER_ENABLED defaults off and requires department work. Creative asset management remains separate.
