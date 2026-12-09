# MM-E8a Media release validation gate (development)
Status: NOT APPROVED / NOT MEASURED. Do not merge to main, deploy, change flags, create live bindings or activate 0091 from this document. The user has waived backup and acceptance testing; automated CI and the free-tier feasibility checks below remain required for the planned design. Use isolated synthetic data only for measurements; no real member image, token or secret in artifacts.

## Account-wide free-plan budget (official specifications checked 2026-12-09)
Sources: https://developers.cloudflare.com/kv/platform/pricing/ ; https://developers.cloudflare.com/d1/platform/pricing/ ; https://developers.cloudflare.com/workers/platform/pricing/ ; https://developers.cloudflare.com/workers/platform/limits/
- KV 1 GB total; 100,000 reads/day; 1,000 each writes/deletes/list/day. Operations on absent keys and CLI/dashboard operations count.
- D1 5 GB total; 5,000,000 rows read/day; 100,000 rows written/day. Index updates and scans count.
- Workers 100,000 requests/day; 10ms CPU/invocation on Free; 50 subrequests/request. Confirm active account plan and current limits before release.
- Existing reservation guard 750 MiB combined, 150 MiB private subset, is not the account's billable usage. 750 MiB = 786,432,000 bytes. Conservative planning against 1,000,000,000 bytes leaves 213,568,000 bytes before other namespaces/overhead. Do not add private allowance twice.
- Planning warning at 70%, release ceiling 80% of aggregate daily limits/storage; these are engineering policy, not Cloudflare quotas. Actual remaining capacity is unknown until measured. Daily limits reset 00:00 UTC (09:00 JST).
- No paid upgrade or new paid service authorized. Do not increase upload limits simply because capacity exists.

## Required measurements (record actual values and timestamp, not estimates)
1. Account Free status; total storage and preceding 7-day peak daily operations for KV, D1, Workers (include all existing workloads); projected incremental usage and headroom. Use measured D1 meta.rows_read/rows_written, Worker CPU and subrequests; use account analytics without exposing secrets.
2. Isolated Worker bundling/deployment capability, binding isolation, flags default OFF, 0091 default stopped=0. Measure valid PNG/JPEG/WebP at 128KiB, 512KiB, 2MiB, 5MiB, invalid/malformed images; exercise hash, preview, staging, Git encoding with mock sink. Record p50/p95/max CPU and subrequests, peak memory where available. CPU >10ms or subrequests >50 is a blocker; target max <=8ms and <=40 respectively for headroom. Node timing is not Worker CPU.
3. Exercise bounded 1-item recovery/maintenance, TTL, uncertain PUT and delayed KV visibility with separate requests; no automatic retries or capacity release for unknown permanent writes. Confirm permissions and no unintended public content.
4. Actual device compression/preview on smartphone and PC, including optional no-file deletion; no automatic upload. Static/browser fixture tests are not actual device validation.
5. Inspect legacy inventory by reason, pending jobs/reservations and existing references. Retained legacy reads/review remain supported; do not rewrite unresolved jobs, discard original bytes or force migration. Any unclassified data or unexpected missing reference blocks release.
6. Latest exact development commit green for both CI jobs, confirm all renewal-plan scope (not only media). Confirm account-wide quota projection. Capture evidence with sanitized values. If live measurements unavailable, release gate remains incomplete, even if CI passes.

## Ordered final release procedure (requires explicit final release authorization)
- Confirm exact approved commit, actual Worker configuration and compatibility. User-waived backup/acceptance tests remain recorded as waived, not passed.
- Additive schema migrations in numerical order through 0091 while write policy stopped=0. No destructive legacy schema drop. Verify schema and foreign keys. Never reuse production KV for isolated tests.
- Deploy Worker and configure MEDIA_KV, grouped intake/publication flags, existing auth/publication settings without changing paid plan. Check health and existing role/feature access. Confirm portal availability before exposing CMS cutover page.
- Publish the static site only after portal is available; its new image upload path has no legacy fallback. Keep old published images, old read/review and audio paths.
- Last irreversible step: activate media_legacy_write_policy stopped=1, activated_at=unixepoch() for singleton=1 only after explicit release approval and all applicable gates. Never turn off/reset by editing tables or deleting triggers. If KV unavailable after cutover, reject new image writes; preserve existing data and repair forward. Old Worker rollback is not a functional image-upload rollback.
- Record commit/CI/flags/bindings/schema version/cutover result, actual quota measurements and outstanding legacy exceptions. No automated production execution in CI.

## Result
NOT RUN: actual account metrics, Worker CPU/memory/subrequests, physical device tests, production schema/flags/bindings, final release authorization.

## 2026-12-10 user-approved measurement waiver (supersedes conflicting requirements above)
Live Cloudflare CPU, quota, storage, load and performance measurements are waived, not passed. Static budget and isolated CI remain required. Confirm binding/cron configuration and actual post-deploy Health/DB integrity; no paid upgrade. Do not activate the irreversible legacy write cutoff before explicit release authorization and applicable configuration/integrity checks. Physical-device validation remains unverified; do not claim it passed. A16 is out of scope; keep existing authentication. All 57 remaining requirements and exact final CI must be reviewed.
