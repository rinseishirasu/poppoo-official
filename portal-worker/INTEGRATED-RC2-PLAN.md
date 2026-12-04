# INTEGRATED UPDATE RC2 — development plan
Baseline: RC1 commit 4fb0b59eff6fc6cc2f89a097b8bcd74141586dc8; CI 47388097717 passed. Preserve RC1 / PR #6; RC2 development only, no main merge or production changes until separately approved.

## Workstreams
1. Public site: reuse existing member search and filters. Public team roster uses only expressly published, non-retired members marked isManagement by site admin; never reads private organization tables. Show anniversary counts on the month grid, keep it visible by default on mobile, respect manual collapse. Remaining: schedule/event usability, mobile browser checks.
2. ADMIN CENTER: review scoped permissions, roster bulk actions, integrity diagnostics, audit search, notices.
3. STAFF PORTAL: meeting/minutes, interdepartment requests, approvals, resource sharing, work dashboard.
4. MANAGER CENTER: interview scheduling, handover, cases, workload summaries; reuse existing manager records.
5. MEMBER PORTAL: requests, collaboration, goals, dashboard, digital ID (private, not authentication).
6. Communications: scope by department/position, acknowledgement, reminder/Discord opt-in; no external deliveries until explicit feature activation.
7. SYSTEM CORE: diagnostics, recovery support, configuration and cost/security review.

Each workstream requires authorization boundaries, additive migrations where needed, feature flags and tests. Avoid duplicating existing features, avoid new paid dependencies, preserve public data. RC2 is not a release candidate until all agreed scopes and regression checks are complete. No real account changes or automatic appointment.

## Phase 1 / Phase 2 increment
Schedule page places participation events below stream schedules with an in-page shortcut when events exist. Active events sort before upcoming events on that page; event stream preview links use public participant resolution and date/member filters, and show the actual related count rather than the five-row preview count. Admin audit now accepts exact action, actor and target filters, with bound SQL, escaped fields, a 200-row display cap and unchanged admin-only access. No new migrations. Remaining: mobile browser verification, broader admin diagnostics and permissions.

## Phase 2: read-only diagnostics and staff roster filters
System administrators can open /admin/diagnostics from ADMIN CENTER. Seven fixed aggregate checks report in-flight publication operations, missing primary managers, active staff without a role, and active managers without an organization designation. Disabled optional scopes and failed reads are explicitly distinguished from zero; in-flight jobs and intentional manager-only appointments are review items rather than faults. No personal records, export, repair, or external API calls. Read-only access is also available during maintenance. ORGANIZATION CENTER supports all, appointed, pending/reappointment and unassigned-role roster filters with counts. No changes to mutation authorization or assignment semantics. Additional integration assertions cover roles, maintenance, disabled features and filter validation; actual D1 and browser validation remain pending.

## Phase 2 / 3: department meetings and role permission
Migration 0043 adds staff_meeting_permissions, staff_meeting_access and staff_meeting_records. PORTAL_STAFF_MEETINGS_ENABLED defaults off. System administrators grant/revoke the combined meeting read/create permission per active position via ORGANIZATION CENTER, with existing reauthentication and session guards. No auto grants. Current department-role access controls the private STAFF PORTAL meeting record list and append-only agenda/minutes creation; no external publishing or notifications. Records are retained and corrections are new records. This initial scope does not include attendance, invitations, calendar linkage, editing or separate read-only grants. Health reports meetingSchemaReady independently; require it before enabling. Rehearsal now covers 0034–0043. Production remains unchanged.
