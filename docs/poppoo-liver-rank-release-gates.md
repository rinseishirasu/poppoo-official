# POPPŌ LIVER RANK UPDATE: LR10 release admission checklist

Status: development candidate only. No permission to deploy or run production SQL is implied by this document.

## Scope
- Baseline: production main with migrations through 0111; verify the actual live schema, ledger, bindings and current main before proceeding.
- Candidate migrations: 0112_liver_rank_history.sql, 0113_liver_rank_news_jobs.sql; append-only tables and indexes, no data backfill or change to existing migration bytes.
- Preserve all public data, existing avatar storage and mail settings, grouped flags, release-control DB and retained eight records. Main schedule update at 244a4440556902c0200b8b2132c4b72675b288d6 was merged into the development branch only (PR #28).
- Dedicated rank CI #82 passed before the baseline merge; re-run the dedicated and existing full integrated CI against the exact reconciled candidate. Any main/candidate drift requires another reconciliation and plan.
- No edits to Automation releaser, existing production workflows, migration classifier or existing release certificate in LR10-A. Existing LIVE-specific PLAN/APPLY is explicitly pinned to the previous 0104 -> 0111 release; do not reuse that certificate or invoke code-only release to skip the new D1 migrations.

## Rollout flags
All new feature flags default to absent/false. Existing flags are preserved; use existing version-1 grouped flag settings where suitable, with individual overrides taking precedence.
| Setting | Schema deployment | Stage 1 | Stage 2 | Stage 3 |
| --- | --- | --- | --- | --- |
| POPPOO_LIVER_RANK_ENABLED | false | true | true | true |
| POPPOO_LIVER_RANK_PUBLIC_ENABLED | false | false | true | true |
| POPPOO_LIVER_RANK_REMINDERS_ENABLED | false | true | true | true |
| POPPOO_LIVER_RANK_NEWS_ENABLED | false | false | false | true |
| POPPOO_LIVER_RANK_NEWS_SINCE | unset | unset | unset | explicit activation timestamp (13-digit epoch milliseconds) |

Stage 1: verify member, manager, admin rank routes, session and lifecycle isolation, and private reminder display. Stage 2: verify public projection and Pages UI, existing avatar and live watch links; no test content in live datasets. Stage 3: enable only after cron and publication safeguards are verified, after setting the exact activation boundary; NEWS opt-in is separately off by default for every member. No backfill. No additional cron trigger required. No X posting.

## Admission sequence
1. Exact candidate green dedicated and integrated CI; verify diff against current main (including data and all existing migration history).
2. Establish a newly reviewed, restricted 0111 -> 0113 production PLAN/APPLY scope, retaining existing safety barriers. Run trusted main read-only PLAN; verify D1 identity, live schema, ledger policy, control binding, retained records, current health and recovery readiness. No candidate code with production secrets.
3. Before separately authorized APPLY: pause external writers, confirm strict health-only maintenance gate and drain tracked HTTP/cron requests, validate private durable recovery point; keep the original settings and all unrelated bindings. No blind retries or forced refs.
4. Apply only exact two reviewed additive migrations, checkpoint and inspect each step, deploy exact compatible Worker with flags off, verify health and schema, publish the verified site commit preserving live data. Reopen only after verification; record release receipt.
5. Enable flags in stages. Verify actual public site and portal without fabricated production rank registrations or NEWS articles. Leave NEWS off if publication or recovery checks are incomplete.

Rollback: disable NEWS first, then public display/reminders and rank entry; keep all additive tables, history and consent records. No destructive down migration, automatic Time Travel restore, blind retry, or deletion of already published NEWS. Keep uncertain jobs locked for the system administrator recovery flow. Coordinate any real removal via existing CMS.

Open gate: existing production release profiles are pinned to earlier releases. A new reviewed PLAN/APPLY admission path and actual read-only production inspection are required before any production writes.
