# LIVE UPDATE: release gates and feature flags

This document defines the rollout proposal; it does not change production settings.

| Setting | Before release | Stage 1 | Stage 2 | Stage 3 |
| --- | --- | --- | --- | --- |
| PORTAL_STREAMING_RECURRING_ENABLED | absent/false | true | true | true |
| POPPOO_STREAMING_SESSION_ENABLED | absent/false | true | true | true |
| POPPOO_STREAMING_PUBLIC_ENABLED | absent/false | false | true | true |
| POPPOO_STREAMING_WATCH_ENABLED | absent/false | false | true | true |
| POPPOO_STREAMING_AUTO_PUBLICATION_ENABLED | absent/false | false | false | true |

Stage 1 requires confirmed D1 schema 0111, Worker compatibility, a successful Pages build and owner-scoped portal tests. Stage 2 requires API/portal/browser smoke checks; watch links are self-reported and format-validated, not independently confirmed by REALITY. Stage 3 requires cron writer/barrier verification and confirmation that recurring cleanup and publication are safe. No extra scheduled trigger should be added until existing cron inventory is checked. Existing mail, authentication, release-control, storage bindings and cron settings must be preserved. The recurring flag may be in PORTAL_FEATURE_FLAGS version 1; individual overrides take precedence. The four POPPOO_STREAMING_* flags are standalone variables in the current code.

Rollback: disable auto publication, watch, public, session and recurring flags; preserve all history and do not reverse SQL automatically. Existing published schedules remain in Git; verify and reconcile cancellations separately.

The reviewed migration classifier admits only the exact seven Git blob pins for 0105–0111. Generic SQL restrictions remain intact. This is NOT authorization to deploy: production runner is still frozen/uncertified for this scope, must be separately certified on trusted main, and actual Cloudflare batch/trigger handling and release-control behavior must be confirmed. Candidate branch and baseline must be reconciled without overwriting live public data. The current health revision must be updated for the final candidate.

## Reviewed baseline reconciliation

Baseline 9ce7400aa75d9699ffc99f90288f806e4dc248b7 includes the public event and schedule changes made after LIVE development began. Both data blobs are preserved in the merge. The candidate health revision is renewal-hotfix23. The CI offline plan explicitly checks migration history, current baseline ancestry, data preservation, reviewed SQL pins and 104 -> 111 version transition; no Cloudflare credentials are supplied. A new production baseline must be reconciled and retested if main advances before release.
