# POPPŌ SYSTEM RC1–RC4 coordinated release procedure (Phase 6-D)
Status: draft, not deployment authorization. Owner instructions: omit new backup acquisition and acceptance tests in isolated and production environments. Keep CI and technical health/schema checks. Earlier plans are superseded only on these specific waived steps. Real D1 compatibility, resource consumption and recoverability remain unverified. No main/production mutation at this stage.

## Candidate evidence
- Development source 83ed93240bba3bee15985ad2abd2596ec1ba7306; CI #123 run 47503676445 success.
- main observed b603d879498a37e844fbf4492926e2fb416bfd72; comparison ahead 153, behind 0, 73 changed files, no data/ paths in returned comparison. Recheck against final exact passing candidate and current main before release; do not treat this comparison as permanent.
- Migration manifest: INTEGRATED-RC4-MIGRATION-RUNBOOK.md, 0034–0070, 37 files. Configuration: INTEGRATED-RC4-CONFIGURATION.md. Scope: INTEGRATED-RC4-RELEASE-INVENTORY.md.
- Preserve intermediate branches/PRs. One coordinated release, no separate intermediate merges.

## Release checklist (not executed)
1. Obtain explicit final release approval with waiver risks; freeze exact candidate and passing CI, confirm current main and reconcile any intervening updates on development branch before rerunning CI.
2. Read-only verify Worker and D1 binding identity, existing deployed version, migration ledger and schema, existing settings and aggregate counts. Stop on mismatch; do not expose secrets.
3. Quiesce current writers, scheduled jobs and outbound notifications; maintenance on, publication off, test off, recovery off. Confirm in-flight publication outcomes before proceeding.
4. Apply only confirmed missing migrations in ascending order using the pinned manifest and actual migration ledger. Stop at first error. No new backup or restore point; no automatic down migration.
5. Deploy pinned Worker in maintenance with existing binding, credentials and KDF unchanged; keep optional new features off pending technical readiness. Verify health, schema objects including 0070 indexes, migration ledger, aggregate account counts and integrity where supported. No acceptance scenarios or synthetic production records.
6. Coordinate main integration only after compatibility checks; recheck main head and compare, preserve all intervening public data. Do not force push. Verify Pages deployment and public static health; if merge/deploy fails, keep maintenance and publication off.
7. Enable only approved optional flags in dependency order and verify configured versus effective health. No automatic role grants, account linking or external sends. Restore approved existing notification/publication settings deliberately, then reopen normal operation after technical gates pass.
8. Record final exact Git commit, Worker deployment identity, migration ledger, health status and unresolved limitations. Do not label skipped tests passed.

## Stop rules
Any target mismatch, unknown migration state, unresolved in-flight publication, SQL error, missing schema, unexpected health/flag status or incompatible main change blocks subsequent operations. Keep maintenance enabled and publication disabled. Code rollback does not reverse database migrations. Without a usable existing recovery point full recovery is not guaranteed. Do not blindly replay SQL or restore; separately assess actual state and possible data loss. No new backup acquisition under current instruction.

## Phase 6-E decision
CI evidence is isolated only. Release approval must explicitly accept skipped backup and acceptance tests, remaining D1 runtime/consumption uncertainty, deferred scope and possible irreversible data loss. Actual technical preflight is pending; neither production readiness nor deployment completion is established by this document.
