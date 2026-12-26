# Admin MFA staged mandatory policy (A03)
Deployment and activation are separate. Both new flags default OFF. The
existing mandatory proof for an already enrolled account is not relaxed.
No changes to member admission/consent, the public API, or production settings.

## Order of rollout
1. Check complete MFA migration and secure SECURITY_MFA_MASTER_KEY backup /
   recovery from the existing secret-management process. Do not publish the key.
2. On a normal production-mode Worker, set
   POPPOO_SECURITY_ADMIN_MFA_ENROLLMENT_ENABLED=true (mandatory remains OFF).
   Each canonical administrator opens Account > MFA, re-enters their current
   password, enters a fresh authenticator code and privately stores the eight
   single-use recovery codes. Enrollment invalidates all their sessions, including
   linked mode. No member production enrollment is enabled by this flag.
3. Confirm all existing administrators have enrolled; organization authority,
   at least one system administrator, >=2 unused recovery codes per account
   and no unproved administrator/linked sessions. Independently test recovery
   and authenticators, review new-administrator bootstrap and recovery procedure,
   and confirm CMS/login/mode switching. Do not enable mandatory policy yet
   solely from the monitor's readiness output.
4. After approval, set POPPOO_SECURITY_ADMIN_MFA_REQUIRED=true. No password-only
   privileged session may enter any cookie route, even in maintenance mode.
   Valid existing MFA proof (canonical factor, used, age < 1 hour) is required
   for direct administrator and linked member-mode sessions. CMS bearer requests
   separately validate the parent proof. Unenrolled legacy administrators fail
   closed. Missing/invalid MFA key or schema fails closed for the admin scope.

## New administrator
Existing activation code flow remains intact. A recently used administrator
invitation (within 24 hours of activation) allows password-authenticated
**enrollment-only** access: GET/POST /account/mfa and reauthentication/logout.
All other cookie routes are restricted, including account password change,
mode switching and CMS issuance. Activating a new invitation is distinct
from membership consent. After successful enrollment all sessions are revoked
and a new password + factor login is required. If this 24-hour window is
missed, do not silently allow password-only access. Escalate to a verified
system administrator for a new controlled onboarding process.

## Recovery constraints
A valid recovery code permits password + one-time recovery login under the
existing replay guard. No password-only factor reset, automatic MFA removal,
or break-glass portal bypass exists. Rolling back the mandatory flag does not
disable MFA of already enrolled accounts. Recovery code replenishment is available on the staged administrator MFA page:
current password, fresh TOTP or unused recovery code, and live verified session
are required. Eight replacement codes are shown once; all old codes and all
canonical/linked sessions are revoked. Rotation has its own five-attempt per
15-minute factor limit, in addition to the existing login and mutation limits.
Authenticated TOTP replacement uses the administrator MFA page, requires the
current password plus an independently unused existing factor and a live
verified session, and confirms the new TOTP in a ten-minute session-bound
challenge (five attempts). The old factor remains active until the new factor
is committed. Atomic replacement revokes all old recovery codes, old passkeys,
linked and canonical sessions, and pending authentication proofs; eight fresh
recovery codes are displayed once. The migration adds only a table and three
triggers, preserving the prior guards. Loss of both
the authenticator and all recovery codes requires verified operational
recovery, not self-service. Keep the mandatory flag OFF in production until
these procedures, real D1/real authenticator tests and release safety review
are complete. The existing link-insertion/reactivation triggers still block
links involving a previously enrolled factor pending separate migration review.
The status monitor continues to report enforcementReady=false until final
recovery and activation review. Migration 0123 is pinned to exact reviewed
SQL and the offline 113-to-123 migration rehearsal passed. Keep the existing
production stage and enforcement flags off until final release review.

## Tests
Isolated SQLite with actual Worker HTTP routes: staging enrollment,
cross-scope isolation, one-time codes, prior unproved cookie and CMS bearer,
invitation activation + expiry, linked mode, valid MFA and bad key. Factor
replacement covers missing authorization, wrong and expired new code, separate
sessions, concurrent confirmation, linked session and passkey invalidation,
foreign keys, and injected transactional failure. Browser
hardware and actual Cloudflare production execution remain untested.
