# DOMAIN & MAIL UPDATE — DM05 / DM06–10 cutover notes

## Verified baseline
- GitHub Pages Actions build; source and generated SEO currently use the legacy project URL.
- Existing portal worker serves member, admin, staff and manager routes in one application.
- Session and CSRF cookies are __Host- cookies; Secure, HttpOnly, SameSite=Strict.
- Normal mutations require an exact same-origin request and valid CSRF token.
- HP Admin GitHub OAuth worker uses FRONTEND_ORIGIN; CMS event API separately checks its public origin.

## Implementation staged
- Pages artifact switch is explicitly gated by repository variable POPPOO_PUBLIC_DOMAIN=poppoo.jp.
- PORTAL_CMS_PUBLIC_ORIGIN is a single exact origin: unset/empty defaults to the legacy origin, https://poppoo.jp selects the new origin, any other value rejects CMS event access.
- CORS and popup postMessage target the same configured origin. No wildcard or broad subdomain allowance.
- Do not configure either switch on production until integrated release is approved.

## Proposed host design (not yet activated)
- poppoo.jp: GitHub Pages public site including existing /admin.html (HP CMS).
- www.poppoo.jp: redirect to canonical public host.
- portal.poppoo.jp: existing portal worker, preserving /, /admin, /staff and /manager routes and role checks.
- admin.poppoo.jp and manager.poppoo.jp: optional HTTPS entry aliases redirecting to /admin and /manager on portal.poppoo.jp; no cross-host cookie sharing.
- api.poppoo.jp: scope and exact service mapping to be determined; do not collapse distinct OAuth and portal endpoints by assumption.
- Keep current workers.dev URLs operational during migration. Sessions are host-bound; new host requires reauthentication. Do not redirect credential POSTs across hosts.

## Release blockers / verification
1. Verify custom-domain ownership and DNS in GitHub Pages and Cloudflare; check Pages HTTPS as well as Cloudflare edge certificate.
2. Inventory legacy site and worker URLs in runtime HTML/JS, worker fetches and Discord links; update through explicit configuration or coordinated cutover.
3. Verify OAuth FRONTEND_ORIGIN and callback settings; retain old callback host until a separately verified migration.
4. Verify ordinary form same-origin and CSRF checks on new portal host, role switching, scoped CMS popup authorization, old-host behavior, media and API links.
5. Align public-site switch and CMS origin switch; avoid a period where production CMS links target an untrusted origin. Maintain rollback instructions.
6. Do not enable paid zone add-ons, publish private forwarding addresses or apply live DNS/Worker changes from development.

## Mail constraints
- Existing MEMBER ID is manually assigned in HP Admin, not a fixed-format serial.
- Existing account issuance and password procedures must be retained.
- Reserve memberID@poppoo.jp (lowercase) at registration; validate local-part, collisions and reserved addresses; do not derive from activity name.
- First login: member enters and verifies forwarding destination before activation. No dependency on reception at unconfigured alias for initial access.
- No additional subscription; monitor existing Workers usage. Cloudflare API secrets belong only in Worker secret storage.

## Staged mail setup (DM15/DM22)
- Apply additive migrations 0097 and 0098 using the reviewed DB-release plan, not the old fixed-96 migration runner.
- Onboard Email Service sending for poppoo.jp and create a send_email binding named POPPOO_MAIL_SENDER, restricted to noreply@poppoo.jp. Confirm the existing Workers plan and account-level included quota. Keep POPPOO_MAIL_SEND_ENABLED unset until approved.
- Routing uses a scoped secret POPPOO_MAIL_CF_TOKEN and the configured account/zone IDs. Keep POPPOO_MAIL_ROUTING_ENABLED unset until the domain's routing/DNS and provider permissions are checked. No secrets in Git.
- The portal charges its own attempt budget before sending: 300 attempts across 31 rolling days, five per member per day, one per member per minute. Other Cloudflare workloads are outside this cap.
- The member must confirm a single-use POPPŌ proof before registering/checking a Cloudflare destination. Existing verified provider addresses do not bypass member proof.
- Neither proof nor destination verification alone activates a forwarding rule. A separate activation action is gated by POPPOO_MAIL_ACTIVATION_ENABLED. It claims a request revision, rechecks both verifications and exact rule ownership, creates or replaces the rule, reads it back and commits the state. Uncertain external writes are locked for review; no automatic repeat write.
- Operator reconciliation for interrupted/ambiguous writes, coordinated suspend/retire handling (including in-flight activation), catch-all and zone inventory verification, live provider validation and linked-account migration remain release blockers. Do not enable POPPOO_MAIL_SETUP_ENABLED, POPPOO_MAIL_LOGIN_ENABLED or POPPOO_MAIL_ACTIVATION_ENABLED in production yet.

## DM14 / DM27 lifecycle and administration
- POPPOO_MAIL_MANAGEMENT_ENABLED exposes read-only /admin/mail to system administrators; provider and GitHub inventory are compared only when configured. Private destinations, proof codes and provider credentials are not shown.
- POPPOO_MAIL_LIFECYCLE_ENABLED (also requires reservation and routing gates) stages periodic suspension of known, exact owned rules. An explicit drop action avoids forwarding suspended mail via a catch-all. Activity breaks without account suspension are not stopped.
- A confirmed stopped route may be marked retired based on explicit authoritative isRetired=true; the address stays reserved permanently. Missing registry records and duplicate/untracked rules require review.
- Interrupted activation or stop writes remain locked. Recovery, immediate suspension coordination, safe reactivation, retirement before initial activation, catch-all verification and linked account migration are still release blockers. Do not enable lifecycle, activation or forced onboarding in production.

## DM14 / DM27 recovery and resumption
- POPPOO_MAIL_RECOVERY_ENABLED gates read-back-only recovery of activation_review (member's own authenticated setup) and stop_review (system administrator in /admin/mail).
- Recovery adopts only exact, unique, already-confirmed provider rules and matching DB revisions; it does not replay a provider write. In-flight states activating/stopping, absent rules, duplicate rules and mismatched destinations remain locked for operator investigation.
- A confirmed stop invalidates earlier proof in the same D1 batch as the stopped-state update. For an active account with a reserved address, fresh proof and verified provider destination permit replacing the owned drop rule. Activation and activation recovery also recheck the authoritative member registry at the HTTP entrypoint.
- Still required before release: coordinate immediate account suspension with external routing (including in-flight requests), handle retirement without a route, audit/recovery for interrupted operations, validate catch-all policy and actual Cloudflare responses, complete migration and common mailbox management. Do not enable any production mail gates yet.

## DM12 / DM14 common addresses and pre-activation retirement
- Common mail catalog reserves 29 aliases, including 12 initial setup candidates. The system-admin mail screen inventories matching routing rules without exposing personal destinations or provider IDs. A forwarding rule is not evidence of verified end-to-end delivery.
- No common address is created or changed yet; explicit role-to-destination assignments and recipient verification are required before activation. Keep sender-only noreply and notification outside the receiving catalog.
- For an already reserved, explicitly retired member without an activated route, require a successful inventory, no matching external rule, catch-all explicitly disabled, and no activation lock before atomically retiring the reservation and removing the pending request. Never reuse retired aliases. No external write is required.
- Retired records never reserved in the system, unknown provider rules, immediate suspension coordination and recovery of interrupted writes remain separate review items. Catch-all must stay disabled after release. Actual DNS/routing validation and integrated release gates remain pending.

## DM12 / DM24 staged assignment and migration inventory
- Apply additive 0099 only through the reviewed release plan. POPPOO_MAIL_COMMON_ENABLED adds system-admin-only, audited, revision-checked recipient assignment drafts. Eligible recipients are active member accounts whose official address is reserved and matches the login ID. Existing legacy-ID accounts are not yet candidates. Assignment is not consent or activation; a shared mailbox may contain confidential material. No rule or personal address is changed by a draft.
- POPPOO_MAIL_MIGRATION_ENABLED adds read-only member-account inventory. It returns official address candidates and readiness states, never the legacy address or password hash. Linked secondary credentials are flagged separately; do not create a new password, break the link or elevate member access to admin.
- The existing admin-mediated 24-hour reset-code flow is still available. Do not switch login identifiers or add email recovery until verified recipient ownership, reset security, session handling and linked-account primary identity are resolved. Legacy logins remain unchanged.
- Common recipient consent, provider rule activation, migration execution, temporary old-ID compatibility and account recovery delivery remain release blockers.

## Integrated release candidate — current implementation and activation gates
This section supersedes earlier implementation-status statements, not the safety restrictions above.
- Additive migrations 0097–0103: verify the actual production baseline and candidate SHA with the reviewed offline DB planner. Do not edit previously applied migrations or bypass the release barrier.
- First deploy with new write/activation flags unset. Verify health, authentication and existing site/portal routes. Database migration and enabling mail features are distinct steps.
- Common mailbox: POPPOO_MAIL_COMMON_ENABLED, POPPOO_MAIL_COMMON_CONSENT_ENABLED, POPPOO_MAIL_COMMON_ROUTING_ENABLED. Consent is tied to assignment, recipient account and verified personal route revision. Recheck consent atomically at activation commit; a confirmed review-state forward can be explicitly stopped. Renewed consent is blocked until previous routing is confirmed stopped. Unknown rule identity and in-flight states still require investigation. **Keep common routing disabled** until withdrawal/activation race compensation and personal route change/suspension/retirement coordination are verified, and the actual provider inventory is checked.
- Recovery: POPPOO_MAIL_ACCOUNT_RECOVERY_ENABLED plus POPPOO_MAIL_SEND_ENABLED and POPPOO_MAIL_SENDER. Normal active member accounts only; single-use hashed 256-bit token, 15 minutes, current verified route and credential checks; revoke sessions upon redemption. Keep disabled until HTTP integration, sender binding and end-to-end delivery are verified. Linked/administrative credentials remain under existing administrator-mediated recovery, not email-only reset.
- Migration: POPPOO_MAIL_MIGRATION_ENABLED (diagnostics), POPPOO_MAIL_MIGRATION_WRITE_ENABLED (explicit administrator mutation), POPPOO_MAIL_LOGIN_ENABLED and POPPOO_MAIL_LEGACY_LOGIN_ENABLED. Use authoritative member registry and reserved address; preserve account ID/password, revoke sessions, reserve previous ID permanently, 30-day normal-member grace period. Individual or selected batch of up to 20. Linked accounts require separate explicit operation and POPPOO_MAIL_LINKED_LOGIN_ENABLED; old secondary login is never reactivated, canonical admin credentials remain unchanged. Do not enable migration writes before login fallback, recovery/support route and release tests are confirmed. Do not disable fallback during a live grace period without a documented contingency.
- Migration ledger reservations are enforced by application SQL, not a database trigger. Direct database writes must honor the ledger. Verify all account creation/update paths, race-safe session claims, and linked recovery behavior using the full migrated schema.
- Rollback: disable new activation and migration writes first; disabling a flag does not remove already-created provider forwarding rules or undo migrated login IDs. Preserve ledger and compatible login paths. Stop/reconcile confirmed provider rules explicitly; never replay ambiguous provider writes. Avoid destructive schema rollback.
- Before enabling any feature: verify latest integrated CI, offline schema rehearsal, production flags/bindings and live host/provider settings. Record evidence without private addresses or credentials. Existing user approval to continue development does not substitute for these technical release gates.

## Release candidate automation boundary
- Candidate branch: development/db-release-0103; expected worker revision renewal-hotfix12; target schema 0103. The release branch's offline CI checks ancestry, SQL rehearsal, domain build, browser tests and the narrow candidate file scope. This is development evidence only, not authorization for writes.
- The trusted main DB controller currently rejects workflow, public domain script and general documentation changes; it also requires its own exact candidate branch and successful mobile job. Its APPLY_CERTIFIED constant remains false. Do not modify the candidate to bypass these checks or promote the candidate to main to make the controller accept it.
- Before an integrated apply, independently review and certify trusted release automation on a separate automation-only change, keeping apply disabled during that review. The trusted controller must verify exact reviewed workflow/public-domain changes or use a worker-only candidate with public cutover performed separately. Pin the candidate SHA and rerun CI after any branch change. Verify production credentials and recovery path under existing trusted controls. The current offline check must not be treated as trusted production preflight.
- Keep all mail write, migration and routing gates disabled until the outstanding consent/route lifecycle, recovery, and live-provider verification gates are resolved. A successful source deployment does not itself activate mail or change DNS.
