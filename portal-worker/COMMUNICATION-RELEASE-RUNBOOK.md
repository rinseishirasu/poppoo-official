# COMMUNICATION UPDATE release runbook

Status: development only. No production deployment or database migration is authorized by this document.

## Preflight
- Confirm the actual deployed Worker revision, D1 database ID and migration history; do not assume the branch base is deployed.
- Export and independently verify a recoverable backup of the existing D1 database, and retain the deployed Worker version and configuration. Record a recovery bookmark if available.
- Rehearse on a separate D1 database with sanitized fixtures. Apply migrations 0015 through 0027 in order, only where not already applied. Verify foreign_key_check, account counts, existing event data and authentication.
- Use a separate staging Worker and mock Discord transport. Never use production member webhooks in rehearsal.
- Provision MEMBER_DISCORD_ENCRYPTION_KEY as a dedicated randomly generated 32-byte hex secret; never commit it, print it or reuse the password pepper. Preserve the key securely alongside the recovery plan.
- Obtain explicit production approval before any live change.

## Activation
1. Keep communication, survey, collab board, center, member Discord and shared Discord flags disabled; stop writes during the approved migration window.
2. Apply missing migrations in order to the verified target. Stop on any failure; never blindly reapply ALTER TABLE migrations.
3. Deploy reviewed Worker with existing settings preserved. Verify /health and legacy flows before enabling new flags.
4. Enable PORTAL_COMMUNICATION_ENABLED, then PORTAL_SURVEYS_ENABLED and PORTAL_COLLAB_BOARD_ENABLED, then PORTAL_COMMUNICATION_CENTER_ENABLED. Verify member/admin separation and notice visibility.
5. Enable PORTAL_MEMBER_DISCORD_ENABLED only after key configuration and private test verification. Enable PORTAL_COMMUNICATION_SHARED_DISCORD_ENABLED separately only after checking the common webhook and obtaining consent for potentially outstanding eligible announcements.
6. Verify cron configuration, delivery receipts, no duplicate messages, disabled/suspended users excluded. Do not send private bodies, survey answers or webhook secrets. Record acceptance evidence and end maintenance only when approved.

## Rollback
- Disable both Discord feature flags first and stop scheduled delivery; already in-flight HTTP requests may complete. Disable center, survey, board and communication flags as necessary.
- Prefer application rollback with additive schema retained after verifying legacy compatibility. Do not remove tables or triggers automatically.
- Enhanced notices deliberately use legacy published=0; reverting to the old Worker may hide them. Do not bulk publish them through legacy fields.
- If database recovery is required, preserve a fresh export of the current state and obtain approval for restoration; recovery to an earlier point can lose newer writes. Reconcile affected writes and delivery receipts before resuming.
- Never automatically replay uncertain or failed deliveries. Restore encryption key only through the secret-management process. If compromised, disable personal delivery and require webhook rotation/re-registration.
- Verify /health, login, profile, schedule, event and admin functions after rollback.

## Known gates
- CI is isolated SQLite and mocked network, not live D1 or Discord acceptance.
- Verify actual schema/backup/restore, migration compatibility, runtime limits, scheduler cadence, account lifecycle, and residual notification races before release.
- Existing direct schedule integration for collaboration board is not included.
- Release approval remains separate from development approval.

## RC1 candidate review (2026-12-03)
- CI run 47102007431, code/test commit 72613f1c8a7dc8409bb404011370dcefac8582d0: all ten test steps passed, including suspension and deletion checks.
- Migration 0027 disables opt-in on suspension/reset and removes stored webhook preferences when an account deletion is recorded.
- Delivery deduplication is best-effort at the external transport boundary. Already-started requests may complete after revocation. A failed/uncertain receipt is not automatically retried.
- Current delivery budgets are five personal and three shared sends per scheduler invocation. These bound outbound sends, not total database queries; measure D1 and Worker limits with representative data before activation. Notification queries expose only current eligible events, not a permanent event history.
- Do not classify this candidate as production-ready until live migration rehearsal, restore verification, operational limits and remaining access-control review are complete.
