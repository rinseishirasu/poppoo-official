# POPPŌ MAIL GENERAL RELEASE

## GR01 — pilot closure, 2026-12-12 (JST)
- Production verification run 48944771473: success, PILOT_VERIFY_OK, HOTFIX21, schema 0103, dedicated target and general setup/login/activation disabled at verification.
- Operator reported all six portal activation and external receipt checks passed. This is operator acceptance evidence, not an independent provider audit.
- Temporary workflow removed in 0608d455537f3d29ef41d2a34e49169c32688196; Pages runs 48945598594 and 48945596710 succeeded.
- Lifecycle and pilot activation flags were manually enabled; do not repeat the configuration change. Preserve the existing active pilot route.

## Stages and exit gates
| Stage | Exit gate |
| --- | --- |
| GR02 inventory | Read-only counts of eligible active accounts, reserved addresses, missing/conflicting IDs, linked accounts, pending and active routes; reconcile with authoritative member registry and provider inventory, no private destinations in logs. |
| GR03 member setup | Review all HTTP gates, lifecycle and activation races; prove unverified users cannot activate, preserve existing pilot, keep login/migration/common/recovery disabled. Separate setup and activation approval gates. |
| GR04 guide | Explain existing login, proof, provider verification, forwarding activation, receipt test, troubleshooting and support; never request passwords or codes from members. |
| GR05 common addresses | Explicit recipient assignment, consent, withdrawal and suspension coordination, provider inventory and catch-all verification; no unapproved mailbox disclosure. |
| GR06 recovery | Verify current verified route, expiry, replay resistance, session revocation and live delivery; linked/admin recovery stays administrator-mediated. |
| GR07 login migration | Verify canonical login, ready route, support/recovery and collision checks before any migration writes. |
| GR08 legacy IDs | Preserve normal-member grace period and permanent reservation; verify fallback before migration. |
| GR09 linked accounts | Separate explicit migration, preserve admin primary credential and role isolation. |
| GR10 release | Integrated CI, production read-only preflight, scoped rollout, live acceptance and documented rollback. |

## Constraints
Existing MEMBER ID remains manually assigned; official address is derived from MEMBER ID, never activity name. No new paid service. No direct dashboard flag changes from development. Production gates remain unchanged until their relevant exit criteria pass. The historical domain-mail-cutover.md restrictions remain applicable where not explicitly superseded by verified pilot evidence. Disabling a feature flag does not undo a provider route or migrated login; preserve ledger and compatible login paths. Do not automatically retry uncertain external writes.

## Status
GR01 complete; GR02–GR10 pending. No production modifications in this branch.

## GR02 source audit
- mail-migration.mjs already provides read-only per-account migration classification: invalid-member-id, retired, conflict, linked-review, inactive-review, reservation-required, official-active, official-setup, legacy-review. It is not a verified production inventory.
- mail-registry.mjs normal setup requires account email equal to reserved official address; pilot permits exact configured legacy-ID member to establish first route. General rollout must not migrate login IDs merely to permit setup.
- GR03 design: authorize eligible legacy-ID members using authenticated account, authoritative registry, exact reservation, lifecycle status, proof, provider verification and atomic claims. Preserve existing pilot active route. Review linked account role isolation separately; never grant admin authority via member mail setup.
- GR02 live inventory remains pending. Collect aggregate counts only and reconcile public registry, D1 and provider inventory without destination addresses or credentials. No flags or production data changed.

## Confirmed login transition policy (2026-12-12)
- Normal member accounts: preserve old login during forwarding enrollment, migrate only after verified receipt and readiness checks, retain old login for 30 days from each account migration, then reject it permanently. Preserve account identity/password and reserve old identifiers against reuse.
- Personal email remains a forwarding destination, not a permanent login alias. New accounts use MEMBER ID based official addresses after issuance/login gates are approved.
- Linked accounts: preserve canonical operator credential; retire old secondary member login, with separate linked-role verification. No change to operator login policy implied.
- User confirmed this transition policy. Calendar rollout date remains unset; no migration or production flag change is authorized by this documentation commit alone.

## Development checkpoints after CI 691
- Common forwarding acceptance and activation require a current route attestation, active unlinked unique member account and non-left lifecycle; withdrawal remains available for the existing consent. Backfill and reconcile attestations before enabling common routing/lifecycle in production.
- Legacy login and linked alias authentication also check current lifecycle and unique account identity; linked alias requires an explicit migration ledger entry. The canonical operator credential and role remain unchanged.
- Pilot remains on its original path unless general route-change capability is separately enabled and the member is eligible with a current attestation or stopped route.
- Login migration admin form and server endpoint require explicit confirmation of actual receipt and member agreement for every selected account. This is human confirmation, not automatic proof of delivery. No migration before support/recovery readiness and live verification.
- General enrollment and official login gates are mutually exclusive; finish enrollment before switching gates or validate the post-migration official setup path. Linked-member enrollment, role isolation, live inventory and all new CI results remain release blockers until verified.

- Migration now checks actual provider rule and verified destination read-back at the HTTP boundary, and both normal and linked migrations require a matching active local route attestation at the atomic migration statement. Linked migration stays unavailable until a verified linked-member enrollment route exists. Recovery similarly checks the provider before sending/redeeming codes and revokes obsolete activation tokens.

- Linked-member general enrollment now has its own default-off POPPOO_MAIL_LINKED_SETUP_ENABLED gate, additionally requiring the existing account-link authentication gates. A specific unexpired member-mode session grant and link revision are checked at every proof/route write; no administrator session or secondary password is created. Full-schema and live linked-role validation remain required before opening this gate.

- Linked account lifecycle: a blocked or unavailable canonical link triggers managed forward stopping (reservation retained; no silent reassignment), while ordinary activity breaks do not. Review this safety default before linked rollout. No provider change is made by this development commit.

- GR02 aggregate inventory now includes forwarding request states and optional registry/provider reconciliation counts, without private destinations or identifiers. Actual production counts still require a read-only production run. Linked route stopping also rechecks the canonical-link condition when claiming a stop, so an active linked account does not bypass the stop guard.

## Post-login continuity
- General enrollment remains default-off and conflicts with mandatory full setup. Explicit POPPOO_MAIL_GENERAL_POST_LOGIN_ENABLED allows the separately guarded general enrollment and route-change path to continue after official login is opened; leave full setup and full activation off in this mode. Existing migrated normal members may submit common consent under the general scope; the common consent SQL still requires a current official login and independent proof. Migration UI and HTTP writes additionally require account recovery readiness. Do not enable new flags or migrate accounts before GR10 acceptance. Full live verification, including linked roles and new issuance, remains required.

## GR10 candidate preparation (2026-12-12 JST)
- GR03–GR09 development baseline ede0ff58566d0e17785f0ebb98ec76e38397a0ea: integrated CI #702 passed; mobile-media and custom-domain skipped on the general development branch. Main at 80af2f8f53f5ee7c81880fc488d42be2f7418045 was fully incorporated. Registry-only inventory: 15 records, 14 published, 1 unpublished, 0 retired, 0 duplicate case-insensitive IDs, 0 invalid ID formats. D1/provider counts unverified.
- Prepare separate development/db-release-0104 candidate, Worker revision renewal-hotfix22, additive migration 0104. Require test, public-browser, cache-build, mobile-media and domain-mail-db-plan success for this candidate.
- Existing trusted main DB controller has a frozen 0096→0103 apply exception; generic apply is disabled. Do not reuse that exception, bypass file-scope validation, or deploy candidate with the 0103 workflow. A separately reviewed and pinned 0103→0104 controller certification, exact candidate diff validation and explicit production approval are required. No changes to trusted main controls in this preparation.
- Preflight: read-only live D1 baseline/schema and ledger, registry/provider aggregate inventory, catch-all disabled, pilot route read-back, existing binding and deployment-version snapshot, recovery access and idle barrier. Freeze exact base/head and stop on drift. Preserve existing mail flags, sender binding and pilot forwarding; new general, linked, common, recovery and migration flags stay off until their relevant verification. Do not blindly reset all mail flags to false.
- Apply only through a certified maintenance-held workflow: additive DDL, schema/ledger verification, Worker upload, health revision, main fast-forward and Pages verification, exit maintenance. Backfill matching preexisting route attestations under controlled operation and verify actual provider state before allowing route changes or account migration. Do not delete existing routes or restore an obsolete DB to roll back ordinary code changes. Stop for operator review on ambiguous writes.
- Rollout after deployment: validate existing pilot receipt; enable general setup then activation; verify normal and linked enrollment, route replacement and stop/recovery, test actual recovery delivery, then explicitly enable login continuity and migration only for confirmed recipients. Preserve legacy fallback for the 30-day individual window. Linked alias activation requires separate live verification. Common recipients must explicitly consent before forwarding. New flags not changed by this candidate preparation.
