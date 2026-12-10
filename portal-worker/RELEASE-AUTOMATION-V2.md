# POPPŌ RELEASE AUTOMATION 2.0 — D1 migration support
Development only; current production code release 1.0 remains unchanged. No production D1 writes in Phase 1.

## Scope and phases
- Phase 1: offline append-only migration planner, exact SHA ancestry, immutable historical migrations, sequential filenames, SHA-256 per migration/schema, isolated SQLite rehearsal. Initial grammar accepts simple CREATE TABLE and CREATE [UNIQUE] INDEX only. It deliberately rejects general SQL, ALTER, data backfill, deletion, triggers, quoted identifiers, comments in new migrations, and destructive changes. Expand only with reviewed tests.
- Phase 2: D1-specific credential/environment, read-only baseline/ledger verification, validated Time Travel bookmark or recovery point, explicit maintenance gate, in-flight writer checks, scoped account/database targeting. Verify Cloudflare API semantics before implementation.
- Phase 3: trusted main controller executes approved SQL only, one migration/checkpoint at a time; post-migration schema and integrity checks; preserve maintenance on ambiguous failure, no blind retry/automatic restore. Shared concurrency with code-only releases; review fallback coordination.
- Phase 4: Worker/Pages orchestration, post-release verification, isolated fault injection and actual read-only connection test; separate authorization before any production database migration.
- Phase 5: broader migration classes after explicit compatibility and recovery testing.

The offline planner takes exact base and candidate SHAs, checks all previous migration bytes and install SQL unchanged, validates candidate syntax, replays trusted baseline on in-memory SQLite, then rehearses new migrations. It does not prove D1 runtime compatibility, real data constraints (including unique index violations), quotas, backup coverage, or production schema state. It never contacts Cloudflare or GitHub API and has no apply mode. Do not run the planner against arbitrary unreviewed base commits on a credentialed host. No production migration is added by this branch.

Run on a trusted clean Git checkout with Node 22: node --experimental-sqlite scripts/db-release-plan.mjs BASE_SHA CANDIDATE_SHA

## Release controls
Keep current production-release credentials unchanged. Future migration-specific write permissions must be isolated in a new Environment restricted to main, off by default, with separate authorization. No SQL from user inputs, no repository-wide secrets, no automatic DB rollback (would discard post-bookmark writes), no silent skipping of recovery verification. A successful offline plan is not release approval.
