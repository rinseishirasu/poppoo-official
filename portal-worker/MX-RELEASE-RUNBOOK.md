# POPPŌ MEMBER EXPERIENCE UPDATE / release runbook
Candidate Health marker: mxRevision=member-experience-update-rc1. Preserve revision=renewal-update-rc1 and hotfixRevision=renewal-hotfix8. Scope is code-only; no D1 migrations, writes to member records, KV creation, feature-flag/settings patches or Cron changes. Base main d02e288063838fffb08707a7dae885bee3d3435b.

## Operator sequence
1. Require successful exact candidate push CI on member-experience-update including test, public-browser, cache-build and mobile-media; check the scope and main ancestry. No production approval is implied by this file.
2. Pause other CMS/admin/GitHub publication writers before execution. The local runner does not enforce a global write fence. If writers cannot be paused, stop.
3. From a local Windows PowerShell session with Git and Node 22, run scripts/Release-MX.ps1 -ApprovedCommit <exact-green-SHA> -Apply -WritersPaused after explicit release approval. Without -Apply the runner performs a read-only preflight. Missing credentials prompt locally; never enter tokens in chat or commit them.
4. Runner verifies current Health and active version, exact main, D1/KV identity, schema 0096, FK/cutoff, no busy jobs, current bindings and Cron. Uploads all Worker modules with inherited bindings and settings; checks Health before advancing main once with force=false, then verifies Pages deployment and final Health/integrity. Existing version/compatibility and sanitized before-state are journaled; no automatic retry or rollback.
5. Require MX_SUCCESS, mxRevision marker and normal health. If a write has been attempted and execution stops, preserve the OS temp journal poppoo-mx-<SHA>.jsonl and inspect actual Worker/main state before further action. Do not blindly retry or replay the main ref update. Live Cloudflare execution and real-device acceptance are not proven by isolated CI.

Browser-local quick actions are isolated by account and browser, not synchronized across devices. Existing feature flags and account switching verification remain authoritative. The mobile-media WebKit job tests media compression, not all portal screens. 
