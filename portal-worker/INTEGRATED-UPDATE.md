# POPPŌ SYSTEM integrated update
Development baseline: MANAGEMENT UPDATE RC1 9fb41f704b5d7f6d36c0bdb9477c1a79f7a82bee; keep PR #5 unchanged. No live D1, Worker, main, or public site changes before separate production approval.

## Organization / STAFF PORTAL
- Departments and role catalog are independently managed; multiple assignments per account, including cross-department concurrent posts. No hard-coded real names or automatic appointment. No department tree initially; flat departments and role sort order.
- Organization staff designation is explicit, separate from public profile role text and legacy admin rights. Every active organization staff member must already be explicitly appointed as manager; bind organization designation to the current management_staff revision. A revoked/suspended manager loses staff access immediately; reappointment requires renewed staff designation. Staff-only accounts are not automatically created, and legacy admin roles are not granted by this feature.
- System administrators manage departments, positions, staff designations and appointments, with password reauthentication, CSRF, optimistic revisions and audit. Department/position leadership is organizational metadata, not permission escalation. Explicit future scoped permissions for tasks/communication.
- Department and position disabling is blocked while active dependent assignments exist; staff revocation invalidates appointments. No deletion of audit records. Names and labels are escaped at rendering. Existing public profile settings remain authoritative until separate approved publication integration.
- First implement schema, live views, isolated tests, then admin UI; staff portal and scoped access, dashboard, calendar, operational workflows and analytics follow.
- Candidate release must reconcile latest main, run regressions and real D1 rehearsal, verify backup/restore and acceptance, and retain original production flags. Do not merge management PR #5 separately.

## Integrated phases
1 Organization; 2 STAFF PORTAL; 3 dashboards; 4 calendar; 5 operations and partnerships; 6 communications; 7 profile and analytics; 8 hardening and tests; 9 integrated candidate; 10 separately approved deployment.

## Account integration (priority before dashboard rollout)
Existing dual admin/member accounts require one login, separate scoped role contexts and preservation of existing account IDs and data. Implement secure approved linking and lifecycle/session handling before integrated candidate; see ACCOUNT-INTEGRATION-UPDATE.md. No live account consolidation or automatic matches.

## Public calendar and upgrade rehearsal

With `PORTAL_CALENDAR_ENABLED=true`, each portal links to its monthly calendar. ADMIN CENTER and STAFF PORTAL show all public members, MANAGER CENTER shows current assignments, and MEMBER PORTAL shows the signed-in member. The calendar uses JST and includes participation events that overlap the selected month. It reads the public site and does not publish changes. The flag is off by default.

The integrated workflow rehearses migrations 0034–0042 against a synthetic SQLite database at revision 0033, compares all pre-existing table rows, restores its pre-upgrade snapshot, and repeats the upgrade. A separate isolated Cloudflare D1 rehearsal and recovery-point verification are still required before production.

## Department tasks, partnership cases and handover

Migration 0042 adds empty case, permission and note tables. Enable `PORTAL_DEPARTMENT_WORK_ENABLED` in a validation environment with the existing management, organization and staff flags. In ORGANIZATION CENTER a system administrator can explicitly grant or revoke 部署タスク and 営業案件 separately per position after reauthentication. Existing ADMIN CENTER tasks keep their scope. No real staff or grants are seeded.

Qualified staff open 部署の業務・営業管理 in STAFF PORTAL. Each department and work type has its own list and eligible assignees. The list supports deadlines, next actions, progress, closure, reopening and reassignment. Partnership records include a counterparty. Case members with current department/type access can append and read handover notes, including notes written before their appointment. Notes remain on the case and have no external notifications. Permission and case changes record the actor and target in the existing audit log.

The staff handover feed at `/staff/updates` shows other contributors’ case notes across the viewer’s currently permitted departments and work types, newest first. The private member report at `/activity/summary` counts activity entries and distinct activity dates for six JST calendar months through today, excluding anniversaries and future dates. Both reuse existing data and feature settings.

## Integrated RC1 acceptance

Identify the Worker candidate by `integrated-update-rc1` on the health endpoint. Freeze the exact passing development commit when preparing the isolated Cloudflare rehearsal. The management-only runbook covers 0034–0037; this integrated candidate additionally requires 0038–0042 in order. Keep the existing production feature settings and record binding identifiers and rollback version before release.

The remaining acceptance evidence is a restore in an isolated D1 database, application of the nine migrations there, and browser login, role switching, revocation and recovery with test accounts. Confirm active-account counts, foreign-key integrity, recovery of the original snapshot and preservation of previously published data. Live cutover is a separate approval.

### Maintenance-mode health verification
`/health` exposes `workSchemaReady` and `recoverySchemaReady` independently of the feature enable flags, alongside `managementSchemaReady`, `organizationSchemaReady`, `accountLinkSchemaReady` and `accountLinkAuthSchemaReady`. After applying 0034–0042, require all six to be true before reopening. In maintenance mode `departmentWorkEnabled` and `calendarEnabled` are expected to remain false even after the schema is ready. Do not infer schema readiness from a disabled feature or the aggregate `schemaReady` alone. These checks do not replace a database recovery point or Cloudflare runtime checks.
