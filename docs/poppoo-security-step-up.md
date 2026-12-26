# SECURITY UPDATE — A09 critical-operation reauthentication, expanded scope

A new explicit rollout flag, `POPPOO_SECURITY_STEP_UP_ENABLED=true`, gates the
additional factor check. Do not enable it in production until the enrollment,
administrator recovery, full critical-operation inventory and release review
are complete. OFF (including unset) preserves existing behavior.

Covered routes:
- Own password change, all-device session revocation.
- Administrator invitation/reissue, suspension and authority changes.
- Member account provisioning, invitation/reissue, reset, suspension, login ID
  change and irreversible account deletion.
- Administrator approval/cancellation of account linking and account-link
  recovery code issuance.
- Management staff/supervisor appointment, individual and bounded bulk manager
  assignment; organization catalog, staff and role appointments, department
  permissions (individual and bounded bulk), department hierarchy.
- CMS event connection issuance (fresh proof before the short-lived bearer grant).

All covered routes verify the current password when enabled (retaining existing
checks and adding them to member provisioning/invitation/reset/suspension). Enrolled
users must additionally supply a **fresh** TOTP or unused recovery code. An
unenrolled ordinary member may continue using the current password; an
unenrolled administrator cannot execute covered operations. Linked-secondary
accounts cannot bypass canonical credentials. Authentication is tied to the
live canonical browser session and current credential snapshot. Existing
one-time MFA CAS is reused; its temporary internal proof is deleted before
the action, never supplied to the browser or admitted as a session. Mutation
guards retain the live session check. Codes may be consumed even if a later
business operation fails (e.g. a target changed); retry with a new code.
The critical-operation factor budget is now separated from login (five per
account per 15 minutes), reachable only after current-password and live-session
verification. Existing route/IP and mutation limits still apply; recovery
rotation and factor replacement retain separate bounded budgets. A validated
bulk request consumes one fresh factor for its exact bounded selection and
retains per-row live authority, password-snapshot and session guards; the
existing stop-on-failure/partial-result semantics remain.

There is no migration or new paid service. No production config changes, and
no onboarding-consent changes. This is not the full A09 inventory: other sensitive provider/publication operations and
additional bulk operations must be reviewed and covered before enabling
broadly. Administrator-wide MFA enforcement (A03) and recovery/rotation
workflows are separately gated and are not enabled in production.

Tests run on the actual Worker HTTP path and complete SQLite migration fixture,
using only fixture accounts and local MFA codes. Includes missing/replayed/
duplicate factor, wrong password, live session revocation, unenrolled member
compatibility, unenrolled administrator denial, OFF compatibility, authority
invitation, member issuance/invitation/reset/suspension and login-ID change/
deletion, account-link approval/recovery, organizational privileges, manager
assignments including bounded bulk, hierarchy, and CMS bearer issuance.

## Linked account switches and public reads

With step-up ON, either direction requires the canonical administrator password
and a fresh MFA code tied to the current factor and live linked source. Five
password submissions per administrator per 15 minutes, including successes.
Switches retain the original session deadline and verification time. Keep OFF
until administrator enrollment, linked sessions and recovery are verified.

Separately, POPPOO_SECURITY_PUBLIC_LIMIT_ENABLED defaults OFF. Before setting
it to true, verify release tooling preserves a POPPOO_PUBLIC_API_LIMITER rate
limit binding, a 60-second period and a traffic-tested threshold on staging.
Both public read routes share a hashed client key. Missing client header or
unavailable binding returns 503, budget exhaustion returns 429. No D1 counter
writes. Verify allowed origins, alternate Worker host routes, WAF and bot
rules in staging before rollout. Revert the flag first if traffic is blocked.
No binding or edge configuration was deployed. KDF stays at 100000 until
actual Workers runtime compatibility and resource use are measured.

### Release checks for the optional limiter

The shared release planner only inherits the existing switch and limiter.
Configure neither through the release job. The supported shape is one
`ratelimit` named `POPPOO_PUBLIC_API_LIMITER` with a positive decimal string
`namespace_id`, positive integer `simple.limit`, `simple.period` of 60 and no
extended mitigation timeout. A missing switch means OFF. An explicit switch
must be plain text `true` or `false`. ON without the binding blocks planning.

Code-only settings comparison and the standard DB adapter now include the
namespace and budget in their checks. Legacy incident-specific replay paths
remain restricted. Historical checkpoint formats without this binding stay
unchanged. Rehearse readback and inheritance on staging with the actual
Cloudflare settings response before activation. If a field is unavailable,
stop and review the response shape without logging raw settings. Keep
deployment approval and scope checks separate from these offline tests.
