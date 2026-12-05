# POPPŌ SYSTEM — INTEGRATED UPDATE RC4
Status: candidate scope and development plan, not feature implementation. Baseline RC3 258f943ff883ec2d0f32aacf8372071366a4999c, integrated isolated CI 47466705210 succeeded. Preserve RC1–RC3 branches and existing PRs. RC4 extends RC3; only a single combined production release after all release gates and explicit final approval. No production or main mutations during development.

## Constraints
Existing Cloudflare Worker/D1 and GitHub Pages; no new paid service assumption. Prefer additive migrations starting 0062, default-off feature flags, existing authentication, CSRF, revision, audit and publication safeguards. Scope every read/write by current identity, assignment and appointment, and never introduce new implicit privileges. No automatic external notifications or public data changes in development. Measure D1 query/row/storage usage and real free-tier capacity before release; no unverified free-tier guarantees.

## Candidate workstreams
| Phase | Item | Scope and overlap | Acceptance |
|---|---|---|---|
| 1 | Unified dashboard | Reuse existing member/admin/staff overview, queues and deadlines; role-specific actionable summary | Counts and links reflect current permissions, no private content leakage |
| 1 | Approval center | Index existing review queues, not a second approval store | Current authorization per queue, link to original approvals; no bulk bypass |
| 2 | Handover | Extend existing manager assignments, offboarding and work notes | Explicit limited handover, no automatic access to former assignee private messages |
| 2 | Organization permissions | Review department hierarchy, role visibility, time-bound delegation | No inherited permissions by default; expiry and revocation checked on every operation |
| 2 | Recurring operations | Reuse department and operations tasks; templates, cadence, idempotent occurrence generation | JST, bounded occurrences, no surprise duplicates, no external send |
| 3 | Member activity plan | Reuse goals, reflections and calendar, explicitly shared monthly plan | Owner-only by default, current-assignment consent |
| 3 | Unified search | Search authorized datasets only; bounded results and query length | No broad private data index, hidden/draft rows scoped |
| 4 | Public CMS | Reuse publication queue, preview/diff/history | No extra publish path; stale revision protections, no secret-bearing data |
| 4 | Localization | Expand UI dictionaries and missing-translation visibility | Japanese fallback, preserve stored content, no machine translation of private content |
| 4 | Achievements | Extend RC3 label badges with optional visual assets, controlled revocation and removal request | No silent public mutation; explicit consent and publication approval, retained audit |
| 5 | Data governance | Scoped exports, retention policy review and account deletion safeguards | No automatic irreversible deletion; export formula-injection protection; explicit retention decisions |
| 5 | UX and performance | Mobile, accessibility, pagination, D1 query bounds and measurements | Regression checks and documented measurements; no unverified optimization claims |
| 6 | Integrated release preparation | RC1–RC4 flag inventory, migrations, release notes, backup/restore and rollback | Isolated CI green, D1 compatibility, production readiness and final approval |

Implement incrementally on RC4 branch; candidate items may be narrowed based on actual dependencies and security requirements. All remaining limitations must be recorded explicitly. Phase 6 release gate must cover outstanding RC3 release-preparation items, not waive them.

## Phase 1 — BUSINESS NAVIGATION
Add default-off PORTAL_BUSINESS_NAVIGATION_ENABLED and role-specific action-center routes for member/admin/staff/manager; admin and staff approval-center views reuse existing queues and authorization. Counts only, no duplicate queue records, no bulk operations or automatic approval. Admin legacy operational roles retain existing access; system-only official projects and incidents are separately gated. Staff approvals exclude self and linked-account requests and apply live department permissions; manager counts join current assignment revision. Zero values hidden by default; failures shown as unavailable. No migration. All writes remain at the existing source screens. Integration tests cover navigation flags, category isolation and read-only behavior. Detailed queue pagination and additional filters remain owned by source pages.

## Phase 2 — member-controlled handover
Migration 0062 introduces explicit member-authored handover checklist items to one current manager/slot/assignment revision, with acknowledgement, completion and owner withdrawal. No old private records are copied and admins have no implicit reading access. Former managers lose access immediately; members retain their own history for the given manager/slot URL. Default-off PORTAL_HANDOVER_ENABLED, existing management and session gates, audit and optimistic revisions. Latest 100 displayed per scope; 500 lifetime items per member. No automatic forwarding, notification or offboarding completion. Organization and recurring tasks remain separate phase 2 work.

## Phase 2 — recurring operations
Migration 0063, default-off PORTAL_RECURRING_OPERATIONS_ENABLED: system-admin-only immutable template definitions with enable/disable. Daily, weekly anchor weekday and monthly anchor day (clamp to last day); explicitly generate one occurrence at a time within +/-31 days of current JST date. Unique template/date, atomic trigger inserts ordinary operations task and audit, no scheduled generation, external messages or duplicate tasks. Completion tracked in existing operations tasks. Template cap 100, recent 100 occurrences shown. Department-specific recurrence and automatic scheduler not included. Organization permission improvements remain pending.

Recurring templates retain an immutable assignee identifier without a cascading foreign key: account deletion is not blocked, and generation is denied if the referenced administrator is no longer active. Handover reads recheck the assignment revision before returning private content.

## Phase 2 — organization hierarchy
Migration 0064 introduces presentation-only parent department metadata and audited revisions. System administrators reauthenticate to edit; cycle prevention at DB level. Staff with current qualification can view nested department names; existing role/permission charts remain separate. No inherited authority. Disabled parents' active children appear at root. Default-off PORTAL_ORGANIZATION_ADVANCE_ENABLED. Time-limited support delegation follows separately.

## Phase 2 — limited support delegation
Migration 0065 extends existing ticket-level read/reply delegations with 1, 3, 7, 14 or 30-day validity from grant time. Default-off PORTAL_DELEGATION_EXPIRY_ENABLED controls new timed grants; migrated access view always enforces non-null expiry, including if the flag is switched off. Existing grants without expiry remain unchanged. No implicit cross-department permissions, role inheritance or general administrator delegation. New grant/revoke revisions retain metadata-only history; previous grants are not retroactively reconstructed. Expired grants require explicit regrant with the feature enabled; existing authorization and publication guards remain intact.

## Phase 3 — monthly activity plan
Migration 0066: member-only monthly text and activity-day target, compare with own activity logs and deadline-month goals, links to previous private reflection and public calendar when enabled. Separate per-manager/slot consent bound to current assignment revision and plan revision; editing the plan revokes visibility until explicitly re-shared. Manager sees only shared plan text and target, not actual logs or private reflections. Max 240 monthly plans per member. Default-off PORTAL_MONTHLY_PLAN_ENABLED. No automated planning or publication.

## Phase 3 — unified search
Default-off PORTAL_UNIFIED_SEARCH_ENABLED. Separate member/admin/staff/manager search routes, case-insensitive literal substring on title fields, 80-character input and 20 results per category; no new index, migration or writes. Member searches own activity, event, goal and ticket titles and published support resources. Admin searches existing operational tasks/tickets, and system-only incident/project titles. Staff searches authorized department work, enabled resources, current ticket delegations (including expiry); manager searches only currently shared goal titles. No private messages, note bodies, reflection text, plan text, account data or global private index. Result links open the existing detail or list pages; not all source screens support direct item links or matching filters. Empty and unavailable states distinct. Production D1 resource measurements remain pending.
