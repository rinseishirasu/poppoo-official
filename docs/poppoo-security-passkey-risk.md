# POPPŌ SECURITY UPDATE — passkey foundation and login-risk controls

## Status and scope

Development-only candidate. Do not configure a production passkey enrollment
flag or modify production D1/Cloudflare bindings on the basis of these tests.

* Migration 0121–0122 adds isolated passkey credential and challenge state,
  constraints, one-time fulfillment and revocation guards. Existing TOTP
  factors, recovery codes, linked accounts and session admission remain intact.
* Passkeys in this candidate are an **additional second-factor option** for
  users with an existing MFA enrollment, not a passwordless replacement.
  Registration requires a current password verified by the upstream caller,
  a live canonical MFA-proved session, and a new TOTP or recovery-code proof.
* Only ES256 (P-256) / attestation none / required user verification / exact
  HTTPS origin and RP ID are supported initially. Device/browser ceremony
  compatibility is not yet certified. Test-only HTTP/browser routes are
  connected: /account/passkey, /auth/passkey/complete and /security/passkey.js.
  The standard login form accepts an explicit passkey-start submit action.
* Test bindings: PORTAL_TEST_MODE=true, production explicitly not enabled,
  POPPOO_SECURITY_PASSKEY_TEST_ENABLED=true, a separately configured valid
  SECURITY_MFA_MASTER_KEY, and SECURITY_PASSKEY_ORIGIN / SECURITY_PASSKEY_RP_ID
  matching the actual test origin and host. No secret values in code or logs.
* The test-only HTTP flow verifies the password before assertion initiation;
  the challenge is bound to the account/password snapshot, browser CSRF cookie,
  login identifier and destination. Both requests use the existing origin/CSRF
  and IP checks; completion issues a session only after verified passkey proof.
  The registration flow requires fresh existing MFA and revokes all sessions
  on completion. No password or MFA code is carried into the ceremony page.
  Browser script is same-origin, no-store, and CSP nonce protected.
  Same-origin Referrer-Policy preserves the exact Origin on browser form POSTs;
  null or cross-origin Origin remains rejected.
* CI runs a real Chromium virtual CTAP2 authenticator against isolated Worker
  HTTP routes backed by migrated in-memory SQLite (no provider calls). It
  verifies registration, session revocation, login, and passkey session proof.
  For a successful login the harness checks the real 303 response/location
  and delivers its session cookies to the browser at an isolated landing,
  without following the fixture domain redirect or loading the live dashboard.
  Physical authenticator/Safari/mobile and production D1 tests, safe factor
  replacement/recovery and release review remain required before production.

## Login risk detection

* Existing IP and email limits remain. A stable canonical account bucket
  additionally limits known account attempts to five per 15 minutes, including
  linked-account aliases and account email changes.
* Three recorded login failures within 15 minutes create an audit warning
  at most once per account per 15 minutes. The threshold is a conservative
  heuristic, not evidence that an account is compromised; no automatic account
  suspension. Unknown accounts have no identifiable target.
* The live canonical account can see up to five recent security warnings
  (last seven days); system administrators can see the last 24-hour count and
  the existing filtered audit list. No raw IP, submitted email, password,
  MFA value, or session token is included in alert records.
* External Discord/email alert delivery, incident escalation/retention and
  automatic temporary blocking are not activated by this change. Review
  notification delivery and deduplication separately; use a dedicated security
  destination, never the general announcement webhook.

## Verified offline scope

Real ES256 signing fixtures; actual SQLite migration history; strict malformed
message, origin/RP/user-verification, credential/account/browser-binding,
challenge replay/counter/duplicate-grant tests; linked context session proof
transfer; credential revocation; known-account alert threshold/deduplication;
canonical account throttling after email change and linked official alias.
These do not substitute for real Worker/D1, physical authenticator, or
production acceptance and release authorization.

Membership consent development remains excluded. Pending migration count
from production baseline 113 is now nine (0114–0122); no previously applied
migration is modified. Previous production PLAN/APPLY target 116 is not valid
for the expanded consolidated candidate. Re-certify the final target.
