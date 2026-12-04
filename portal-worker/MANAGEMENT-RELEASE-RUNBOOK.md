# MANAGEMENT UPDATE RC1 — production gate / release runbook
Status: candidate; not authorized for production. Do not merge main, deploy Workers, migrate live D1, enable flags, or send notifications before explicit release approval.

## Scope and prerequisites
- Cloudflare Worker `poppoo-member-portal`, D1 `poppoo-member-portal`. Not AWS SYSTEM 2.0. Preserve separate CMS OAuth Worker.
- Candidate revision `management-update-rc1`; flag `PORTAL_MANAGEMENT_ENABLED` defaults off. No new secrets, external notification destinations or cron jobs. Existing feature flags unchanged.
- Previous live revision was reported as all-updates-rc1-hardening1; verify live health, exact deployed version and environment first. Do not infer live state from GitHub.
- Candidate branch began at 7383e82a4eadee684a63c5f915d4470874013c50; main subsequently moved to b603d879498a37e844fbf4492926e2fb416bfd72 (public dataset, share page and sitemap updates). Recompare current main and candidate before approval. Merge without overwriting current public data; reject overlapping Worker/migration changes until reconciled and retested.
- Freeze exact candidate SHA, verify 16 CI steps successful at that SHA, inspect changed files, verify migration files and Worker SHA-256 from that immutable ref.
- Establish restorable D1 recovery point and secure export, verify restoration in isolated D1 and rehearse migrations and Worker using fake accounts and no live GitHub publish token or Discord. Do not upload exports to GitHub or this chat. Test actual D1 and Cloudflare request limits, browser CSRF and session flows, not just local SQLite.
- Confirm privacy/retention policy for messages and shared meeting notes before enabling. Contact records and read receipts currently immutable; no redaction/retention expiry UI. Member archive survives assignment changes; historical account IDs are opaque and retained. No automatic disclosure to new managers. Legacy admins retain existing separate powers; manager appointment alone adds no legacy admin rights.

## Release sequence after approval
1. Record existing health/version, flags, database identity, table/trigger/view counts, active-account counts, FK check and existing publication counts. Confirm no unresolved publication jobs. Record rollback version and recovery timestamp; backup/restore rehearsal must pass.
2. Stop writes with maintenance and disable publication and Discord as needed; preserve exact prior values for restoration. Verify actual maintenance mode and ensure scheduled work/other writers stopped. Keep management flag false.
3. Apply migrations in sequence exactly once to intended D1: 0034_management_core.sql, 0035_management_contact.sql, 0036_management_contact_reads.sql, 0037_management_goal_shares.sql. Do not apply install-v1.sql again. On any failure stop; inspect partial state and restore/reconcile rather than rerun blindly. Expected additive deltas: 7 tables, 5 views, 29 triggers, 2 named indexes (excluding SQLite internal objects). Verify foreign_key_check empty and original record counts unchanged. All new staff/assignments start empty.
4. Deploy pinned Worker source with management flag false, preserve secrets/bindings and old config. Verify /health revision, managementSchemaReady=true, managementEnabled=false, schemaReady=true, old functionality and no unexpected notification delivery. Maintenance health flags reflect intentional stops.
5. Merge only the approved candidate with latest main using a non-destructive merge. Validate Pages workflows and current public dataset preservation. No need to change public JSON for management feature.
6. In isolated or controlled acceptance environment check role gates, member/manager impersonation and direct URL access, CSRF, password reauth, supervisor assignment, stale form rejection, revoke/suspend/restore, member archive, goal sharing/withdrawal/archiving, pagination and receipt batch. Verify no shared/private goal descriptions, no public JSON writes. Do not seed production with test records.
7. Restore previous production/publication/Discord flags and remove maintenance at approved reopening. Enable PORTAL_MANAGEMENT_ENABLED=true only after acceptance and privacy sign-off. Check /health managementEnabled=true, managementSchemaReady=true and existing feature flags. Check actual browser flows with consenting staff/member accounts. Verify normal login even if no assignment.
8. System administrators appoint actual managers, optionally appoint operations administrators as supervisors, assign primary for each active member and optional distinct deputy. Confirm coverage, workloads, and member view. Do not appoint all accounts indiscriminately. No external notifications are sent by new functionality.

## Rollback
- Disable PORTAL_MANAGEMENT_ENABLED immediately, stop writes if needed. This disables new management routes without deleting their data.
- If Worker rollback is needed, restore exact verified previous Worker version and flags. New additive tables may remain; new lifecycle triggers still run, so verify legacy account operations. Do not drop tables casually.
- A full D1 restore may discard changes since the recovery point; coordinate maintenance, backup current state, and reconcile any post-backup writes before restoring. Never restore over a live DB while writes continue. Keep published GitHub datasets and D1 reconciliation consistent.
- Do not revert main blindly: preserve unrelated public site/member updates. Record incident, exact version and verification outcome.

## Known limitations / acceptance gates
- No native manager-only account issuance; appoint an existing account (including member accounts). Legacy admin role is independent and still broad. Supervisor must already be operations admin; no self-appointment.
- No external Discord alerts, automated interview reminders, meeting cancellation/status workflow, dedicated handover case or formal handover acknowledgement. Handover uses member-authored messages. No manager access to legacy private member dossiers or support case bodies; public schedules/events and explicitly shared goal summary only.
- Active primary coverage is reported rather than enforced at login; intentional to prevent member lockout. ID-only public schedule association; legacy name-only schedules omitted.
- Current pages cap rosters at 500, goal lists at 200, history at 200, public event/schedule rows at 30. Contact and archive paginate in 100-record pages. Actual Cloudflare capacity and backup restoration require rehearsal.
- No claim of live acceptance, D1 migration or restore success from CI alone.
