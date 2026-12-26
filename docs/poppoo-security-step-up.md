# SECURITY UPDATE — A09 critical-operation reauthentication, first scope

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
The existing per-account MFA attempt budget (five in 15 minutes) is shared
by login and these confirmations. This is intentionally conservative for
the initial rollout; review a separate bounded step-up budget before broad
operational/bulk use.

There is no migration or new paid service. No production config changes, and
no onboarding-consent changes. This is not the full A09 inventory: other operational/organization/management privilege
changes (including bulk operations), integration mode changes, CMS binding,
and other sensitive provider/publication operations must be reviewed and
covered before enabling broadly. Administrator-wide MFA enforcement (A03)
and recovery/rotation workflows remain separate gated work.

Tests run on the actual Worker HTTP path and complete SQLite migration fixture,
using only fixture accounts and local MFA codes. Includes missing/replayed/
duplicate factor, wrong password, live session revocation, unenrolled member
compatibility, unenrolled administrator denial, OFF compatibility, authority
invitation, member issuance/invitation/reset/suspension and login-ID change/
deletion, and account-link approval/recovery.
