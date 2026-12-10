# POPPŌ RELEASE AUTOMATION — Phase 4 preparation
Bootstrap route: automation may be activated before HOTFIX 5, without publishing its Worker code. Original local release route remains available until bootstrap main deployment. No credentials or production writes are performed by this development branch.

## Supported scope
Worker code-only renewal hotfixes on development/renewal-hotfixN; the exact schema from trusted main (0096 or later) and renewal-update-rc1 only. The candidate must descend from the exact main SHA, advance the Worker revision, be the current candidate branch head and pass all four integrated CI jobs. The trusted main checkout runs the release controller; candidate files are read via git show, never executed on the credentialed runner. Candidate changes to workflows, scripts, website, migrations, settings, data or binary files are rejected. The existing PowerShell process remains unchanged.

## Before activation
1. Review the prototype and its tests, reconcile with the actual main, and separately approve deployment of the automation files. A workflow must be on the default branch for workflow_dispatch.
2. In GitHub Settings > Environments create **production-release-plan** and **production-release**. For BOTH choose Selected branches and tags, add branch main only (no tag rules, no wildcard). Review all repository workflows and protect main from untrusted changes before registering credentials. Configure a trusted reviewer for apply if desired/available; one-person operation is not independent review. Never use repository-wide release secrets or expose values in chat.
3. Configure environment-only credentials as follows (names must match exactly):

| Environment | Secret | Scope |
|---|---|---|
| production-release-plan | CLOUDFLARE_ACCOUNT_ID | Existing production account |
| production-release-plan | CLOUDFLARE_API_TOKEN | Workers Scripts Read; D1 Read; Workers KV Storage Read (or metadata-only if supported) |
| production-release | CLOUDFLARE_ACCOUNT_ID | Same production account |
| production-release | CLOUDFLARE_API_TOKEN | Workers Scripts Write (prefer individual Worker editor if supported and verified); D1 Read; Workers KV Storage Read (or metadata-only if supported) |
| production-release | RELEASE_GITHUB_TOKEN | Fine-grained PAT, only this repository, Actions Read and Contents Read/Write, short expiry |

Restrict Cloudflare tokens to the existing account. Do not grant D1 Write, KV Write, Secrets write, account-wide administration, or unrelated permissions. Plan uses the workflow's built-in read-only GITHUB_TOKEN; only apply uses the separate PAT because push events from GITHUB_TOKEN do not trigger Pages/SEO workflows. Verify actual permission coverage in plan; apply token write permission cannot be proven by read-only plan. The controller rejects every Cloudflare mutation except the exact Worker upload, and every GitHub write except the exact release-attempt tag and non-force main update. D1 POST queries are restricted to fixed read-only SQL. No credentials in source, arguments, logs or journal.
4. Set the environment variable POPPOO_RELEASE_ENABLED=false in production-release (not a repository-wide variable). After the automation is deployed to main, run verify mode with the candidate field empty; this confirms main/Worker revision agreement, read-only credential coverage, the exact latest schema and ledger, integrity, settings and Cron stability without requiring a new hotfix. Expect RELEASE_VERIFY_OK. Then run plan mode once a compatible green candidate exists; verify and plan use the separate read-only credentials and make no API data writes. Only after separate release authorization change the production-release variable to true; unset/false fails closed. Set back to false when pausing releases.
5. From iPhone Safari GitHub Actions > POPPOO production code release > Run workflow, use main, paste exact green SHA, choose apply and confirm other writers are paused. The workflow is restricted to repository owner rinseishirasu and first attempts; no push/schedule trigger.

## Failure and recovery
Concurrent hosted runs are serialized. Each apply attempts a persistent tag refs/tags/poppoo-release-attempt/renewal-hotfixN before touching the Worker. The tag is never removed automatically. A second attempt for the same revision fails; inspect prior workflow journal and live state before a separately approved recovery. Never rerun a failed apply or delete its tag blindly. The local PowerShell route does not share this lock; do not run both routes or allow other CMS/admin/GitHub writers simultaneously. The tag is not a backup. The public repository journal contains only steps, commit/revision and public deployment evidence, no secrets or binding values. GitHub-hosted workflow cancellation or infrastructure failure may interrupt artifact upload, so inspect the persistent tag and live state as well. The original code-only workflow successfully deployed HOTFIX 5. The dynamic-schema revision is not live-tested. This workflow remains code-only and never applies migrations; the separate v2 workflow handles DB changes.

## Official permission references
- https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments
- https://docs.github.com/en/actions/concepts/security/github_token
- https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/
- https://developers.cloudflare.com/api/resources/workers/subresources/scripts/methods/update/
- https://developers.cloudflare.com/api/resources/kv/subresources/namespaces/methods/get/

## Isolated transaction fault-injection
The production transaction sequence is shared with an in-memory fixture. Tests cover plan/no writes, exact successful write order, duplicate/unconfirmed lock, journal failure, concurrent main/candidate change, busy writers, upload failure, unchanged Worker version, changed settings/Cron, Worker health failure, main update failure, Pages failure, and final integrity/health failure. No live credentials or endpoints are used by these tests. A failed release after Worker upload is intentionally not rolled back or retried automatically; it may leave Worker and main temporarily inconsistent and requires operator inspection. The tag only coordinates this hosted workflow, not local PowerShell or external writers. The final main ref update is non-force and prechecked, not a cross-service atomic transaction.

## Activation checklist (operator)
- [ ] Confirm actual main and Worker revision. If automation is ready first, use the pinned HF5 candidate described below; otherwise use the original local route.
- [ ] Automation CI green and final diff against actual main limited to automation files; independently authorize main deployment.
- [ ] Both GitHub environments created and restricted to main only; apply variable false.
- [ ] Separate Cloudflare tokens and scoped GitHub apply PAT registered directly in environments, never in chat.
- [ ] Verify from main succeeds using read-only credentials; no live data mutations.
- [ ] First actual code-only candidate has four green CI jobs; plan succeeds.
- [ ] Authorize apply explicitly and pause writers, then enable and execute. Verify journal RELEASE_SUCCESS and actual production state.

Direct setup links: https://github.com/rinseishirasu/poppoo-official/settings/environments ; https://github.com/settings/personal-access-tokens ; https://dash.cloudflare.com/profile/api-tokens . If a permission is insufficient, review the failing endpoint; do not automatically broaden to account administration or storage write permissions. Verify does not prove apply token write access or a future candidate's compatibility.

## HOTFIX 5 first-release route
The bootstrap branch must differ from current main only in automation workflow, CI, controller, tests and documentation. It must not contain the HF5 Worker code. The separate development/renewal-hotfix5-automation candidate is descended from the bootstrap and preserves the original approved HF5 changes (pin 4f511f72da6e34e55b491addf341aed37ffcac86), with only the fallback runner's base and branch adjusted. The controller validates the exact eight-file scope and byte-for-byte pinned contents (with the documented fallback runner adjustment); all four candidate CI jobs must pass. No candidate workflow changes are accepted. Verify/plan first; only apply if explicitly enabled and writers paused. Do not use the original candidate after bootstrap is published: its old base is intentionally rejected. If the hosted route has attempted a write, inspect its persistent tag and live state before using any fallback. If the local route is used first, rebase automation separately onto the actual post-HF5 main.
