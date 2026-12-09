# Renewal release1 / one-pass deployment contract
Status: CI #327 passed on prior head d205ea544a5eb63081790b8fca4644f58470129d. Operator reported VARIABLE_COUNT_LIMIT. The maintenance preflight now counts existing, maintenance and final bindings separately and, only on the exact RC4 hotfix1 base, can compact a bounded allowlist of production-gated optional switches into a preserved grouped snapshot atomically with maintenance controls. Authentication, recovery and other critical controls remain separate. No paid upgrade. Prior release journals must be absent; any uncertainty stops before writes. Read-only production diagnostic found 540 objects, no release journal, no migration ledger, and only six formatting differences versus 0070. Schema comparison now normalizes whitespace and comma spacing outside quotes/comments; all object identities and SQL content otherwise remain checked. New CI must confirm the exact candidate. New exact candidate CI and explicit final production approval required. No production action in this commit.
57 requirements, A16 excluded, Cloudflare live measurements/new backups/acceptance tests waived. Existing authentication unchanged. No paid services. Prefer one invocation from the operator's authenticated Windows PC, no repeated SQL copy/paste. Do not claim skipped checks passed.

## Single invocation design
1. Read-only preflight: verify current exact CI, main ancestry, existing Worker identity, DB binding, actual schema/migration history, KV binding or authorized free namespace, existing Cron, existing flag states and secrets presence (never print values). Resolve all inputs at the beginning; if unknown, stop before writes. Do not infer manual migration history from the latest number.
2. Quiesce writers: maintenance ON, publication OFF, notification OFF, test/recovery OFF; suspend scheduled execution and direct CMS writers; confirm no unresolved publication jobs. Recheck main. If concurrent writers cannot be fenced, stop.
3. Apply only confirmed unapplied migrations in numerical order, one file per transactional request; verify result before advancing. Preserve the existing D1 database. No install-v1.sql replay, no automatic backup command (Wrangler migrations apply automatically captures backup). Stop on uncertain response, never blindly replay. Retain sanitized progress journal.
4. Upload all Worker modules, not index.js alone; preserve DB, credentials, current compatibility settings and other bindings. Add MEDIA_KV if authorized. Preserve existing optional flag states using version 1 grouped PORTAL_FEATURE_FLAGS (58 allowed keys; individual overrides win), never set all flags true. Critical controls remain independent. Validate total configured variables within plan limits. Keep maintenance ON, publication OFF.
5. Verify deployed Health and DB schema/foreign keys/account counts; verify new migration ledger and 0091 stopped=0. Recheck GitHub main; publish via non-force fast-forward only, wait for Pages deployment success. If main diverges, stop before overwrite.
6. With maintenance still ON, verify new routes, binding, Cron and main, confirm no in-flight jobs or pending legacy copies/reservations, then activate irreversible 0091 legacy-write cutoff only after explicit release scope covers it. Retained legacy reads remain. Do not remove existing image data or reverse cutoff with SQL. Restore prior authorized settings and verify normal Health. Preserve existing Cron; if absent, proposed */5 * * * * (one bounded project and NEWS per tick), do not claim exact time.
7. Record final commit/deployment/aggregate schema results, no credentials. On any failure after stop, retain maintenance and publication disabled where possible; report completed steps, do not auto-rollback D1. A repeat run must inspect actual state, not blindly replay.

## Fixed migration manifest (26 additions; actual applied baseline must be checked)
| File | Git blob SHA |
|---|---|
| 0071_media_requests.sql | edb1e9ef3d34d8c45edff0d69611f15ef6dc6c65 |
| 0072_media_publication.sql | abb21010c1c724fa80e984c7171455c650eea0ec |
| 0073_profile_media_slots.sql | 20d01f0ad32981dc5faf5cb47b69c01d63189ef2 |
| 0074_private_media.sql | dfde82bdaf3d3b0e9cfbb1880f0e75e26106ad26 |
| 0075_event_image_bindings.sql | fa75ab3014deafeb7e9599d9a5684c6682cf2488 |
| 0076_event_image_publications.sql | eef28e6ba819f4d5154d7f83415ab7191fee459b |
| 0077_master_media_refs.sql | 2f8532424074c025eaf14619c9dec4e977d72a4b |
| 0078_event_media_cleanup.sql | 46a653e27b8d6f94fbb60f6df2a7d3b6da948876 |
| 0079_event_temporary_cleanup.sql | 6457b422cd7fce73345820cc08b2a3ca93c9d7ba |
| 0080_badge_media_refs.sql | abedaa5c825a5fb1bcd507d9c622f0890ee49aa9 |
| 0081_resource_media.sql | 7f94f6b2a0cd1dff039a874a24d2a603ba6faee0 |
| 0082_cms_media.sql | 010e4c155cff0ba9a8f8720ad60b19e36aab2c36 |
| 0083_domain_media_cleanup.sql | 74f5a3f6df6e03e9a21fc8581158e97e55cdc950 |
| 0084_media_review_notifications.sql | bf0b397bdfe1bfa90af32b9443ad7e2a852a8892 |
| 0085_profile_media_proxy.sql | 8edd8db000c0e59917b3c845c82f0f00a7031380 |
| 0086_legacy_badge_migration.sql | 1e6275034fcead5ea2beeab7146e55680f033716 |
| 0087_legacy_event_migration.sql | e5c47d8693170260cb77d589e1a926df321d2c0c |
| 0088_legacy_profile_migration.sql | fdcc44c6426b7d681ff9c70b6df8f47fb16cd71d |
| 0089_legacy_migration_recovery.sql | 655616b7ff97c66c0ccd8b0df7088a7f7845f23f |
| 0090_legacy_migration_handoff.sql | d24fa8065fa2b69d039fd3ff7f9fd85d138944c9 |
| 0091_legacy_media_cutover.sql | 8cca2e9d8ebbf42c9a3595b5a6b830083ed93636 |
| 0092_official_project_publication.sql | ecae204e3453b83f9538cd4ca22fc97fb2899626 |
| 0093_scheduled_project_publications.sql | 964cc028df7fcba9aa91a9cb0dc8fa67eab89c3a |
| 0094_scheduled_project_execution.sql | d8fa7f53a34465e1ae4e17356c59f21f389ab397 |
| 0095_scheduled_news_publications.sql | e5e4cc1e72d515c47e2b91d1eebdfc17a5e973be |
| 0096_audit_state_diffs.sql | 5cb5527e52563a62ad0b8a93b9632683ddebd631 |

## Technical Health
revision renewal-update-rc1, schemaReady=true, featureConfigurationValid=true, scheduledProjectSchemaReady=true, scheduledNewsSchemaReady=true, auditDiffSchemaReady=true. In maintenance productionEnabled/publicationEnabled=false; after normal operation restore authorized prior values. passwordKdfProductionReady=false remains existing behavior. Read-only foreign_key_check and aggregate accounts, no personal rows. Existing main 5000a282fef63d590ec0a9392d6e3e6ce00e9f5f has been reconciled; recheck again at release.

## Automation boundary
GitHub connector has no Cloudflare deployment credentials or remote DB access in this chat. A one-pass runner must use local credentials and verified target settings. Do not place secrets in Git or chat. Actual schema/ledger/permissions must be checked before any production writes. This document is not an executable runner and is not final release authorization.

## Runner implementation (development)
`scripts/Release-Renewal.ps1` invokes `scripts/release-renewal.mjs` against the exact approved commit. Default is read-only preflight; `-Apply -WritersPaused` is only after final release authorization and operator freezes other CMS/admin/GitHub writers; omission of the explicit confirmation stops before credentials or writes. Migration size and projected variable limits are validated before maintenance. The cutoff runs before normal operation resumes. Git and Node 22 are required, GitHub CLI optional; local prompts for missing credentials, no credentials in Git. GitHub token needs repository Contents write, Actions read, Pages read; Cloudflare token must be limited to target account with Worker/D1/KV permissions. REST D1 query batches avoid Wrangler's migration backup. Exact 0070 schema is required; already-partial or unmatched production states stop for explicit reconciliation. Existing ledger if present must agree. Current active Worker must be latest single version; Pages must be main branch legacy build. Unrecognized configurations stop. All external mutations are untested against live services; CI checks local schema fingerprints and grouped settings, not a production deployment. No automatic retry after write attempts; sanitized journal in OS temp. No paid upgrade. Before using -Apply, verify exact CI green, actual target and permissions, and stop other writers. The wrapper does not magically fence other GitHub clients; non-force ref update protects concurrent main changes. Full runner is not yet production-exercised.

## HOTFIX 1: Pages workflow and post-publication resume
The release runner now verifies the exact candidate's successful main-branch Pages workflow (426837622), including the Deploy step, rather than relying on legacy `/pages/builds/latest`. A single direct bot child with message `Refresh SEO metadata`, only the six known generated language HTML paths, and successful SEO workflow (430399236) for the release SHA is allowed; unrelated drift stops. This is a bounded provenance check, not an independent verification of every generated HTML byte. The runner journals a checkpoint immediately before the main ref update. Only a confirmed maintenance stop after that checkpoint and before any legacy cutoff attempt may use `-Resume -WritersPaused` with the original approved commit. Resume revalidates exact CI, journal sequence, Worker version, binding digest (no secret values), DB/KV identity, 0096 schema, FK and aggregate account counts, Cron, pending jobs and Pages evidence; it never replays migrations, uploads Worker code, or changes main. Unknown stages, prior attempts, post-cutoff failures or incomplete journals require manual review. Existing completed releases do not need this runner. Future full runner/CF operations require explicit release authorization and are not live-tested in HOTFIX 1.

## HOTFIX 1 code-only rollout
Use `scripts/Release-Hotfix1.ps1 -ApprovedCommit <exact green SHA> -Apply -WritersPaused` only after release approval. It accepts only the known released base 908a318bfe0a383275cf5ffcae65bdd13fa254b8 and the explicit HOTFIX file scope. All Worker modules are uploaded with inherited bindings; no DB writes, migrations, KV creation, settings patches or Cron changes. Check schema 0096, FK, cutoff, current normal Health, CI, binding integrity and Cron before and after; the new Health field identifies the HOTFIX. Non-force main advance and actual Pages workflow proof follow Worker Health. Writers must be paused by the operator, not automatically enforced; the script never enables maintenance. A failed attempt after upload can leave a partially updated release: do not rerun, retain the journal and review actual deployed state. No automatic rollback. Production API and Windows execution remain untested until authorized execution.
