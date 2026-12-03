# MANAGEMENT UPDATE — development baseline

Production baseline: 7383e82a4eadee684a63c5f915d4470874013c50 (all-updates-rc1-hardening1).
Development and testing approved; production deployment, live DB migrations, main merge and live notification changes require separate approval.

## Requirements
- Every active member is expected to have exactly one primary manager; optional one distinct deputy. Existing members start unassigned; report coverage and allow rollout without blocking login or existing activities.
- Managers are explicitly designated operations staff. A dedicated scoped identity must not inherit broad legacy admin routes merely by being a manager. Existing administrators retain separately granted authority; manager assignment alone never escalates it. Review identity/session schema before selecting implementation.
- Only system administrators and explicitly authorized management supervisors may assign/reassign/revoke. No self-grant. Validate active account status and member/manager separation. Suspension/revocation immediately blocks scoped access; preserve assignment history.
- Manager Center: assigned members only, aggregate activity, scheduling and event links, private manager-member communication, optional meeting plans and notes, handover records, workload and unassigned alerts for supervisors.
- Members can see their current managers and communicate with them. Assignment and meeting participation do not constrain independent streaming or other agency contracts.
- Personal goals remain private by default; share only explicit member-selected items. Existing support requests and private messages must not automatically become visible to managers. Define record-level sharing/retention and member-visible vs restricted notes.
- Existing support-case assignment is distinct from member-manager assignment.
- Do not expose manager names publicly by default or send unsolicited Discord messages.
- No sensitive health records in ordinary management notes. Minimize collected data. No hard deletion of audit history. No unauthorized access via direct URL, forged IDs, stale forms or race conditions.

## Milestones
M1: identity/authorization design and schema, lifecycle and audit.
M2: system-admin/supervisor assignment UI, coverage and history.
M3: dedicated manager center, member-facing assignment view.
M4: scoped communications, meeting and handover workflows.
M5: explicit support/event/schedule integration and oversight.
M6: isolated SQLite/D1-compatible tests, Worker route tests, regression and release runbook. Test revoked/suspended managers, deputy changes, cross-member access, CSRF, concurrent updates, account archive/delete, legacy admin routes and rollback.
M7: candidate freeze and release gate; separate production authorization.

## Current status
Development branch only. No production changes. Implementation and tests pending. Previous RC1 live acceptance and restore rehearsal were waived; do not treat that as evidence of runtime correctness for this update.
