# A03 administrator MFA mandatory-readiness inventory

This candidate introduces an authenticated system-monitor status, not mandatory
MFA enforcement. The read-only aggregate identifies active administrator
enrollment, whether each enrolled administrator has at least two unused
recovery codes, at least one recovery-ready system administrator, missing
authority records, and active administrator/linked-mode sessions lacking a
used proof for the canonical factor. The code also checks the MFA schema and
key configuration. Counts contain no account identifier or secret. The public
health route intentionally does not expose this security posture.

`enrollmentReady` means that the current DB snapshot meets these prerequisites;
it does not predict whether an actual device/recovery route works.
`enforcementReady` deliberately stays false. Do not require MFA for all
administrators until real enrollment, replacement/recovery, new-admin
bootstrap, linked mode, direct CMS authentication and session revocation
paths are integrated and tested, with an independently recoverable system
administrator. No production configuration is changed.

## A10 KDF decision checkpoint

The existing 100000-iteration SHA-256 PBKDF2 compatibility mode with a
separate password pepper remains unchanged. The dormant 600000 configuration
is still rejected by the runtime configuration validator: native workerd
PBKDF2 has had a 100000-iteration cap (cloudflare/workerd issue #1346).
OWASP's PBKDF2-HMAC-SHA256 recommendation is higher. Do not turn on the
existing 600000 constant just because Node WebCrypto accepts it; this can
prevent real Worker logins. Select a reviewed compatible KDF implementation,
pin and independently validate it against known vectors, measure it on a
nonproduction Worker runtime, verify legacy credentials and the release
adapter, and plan guarded migration/recovery before changing production.
No new subscription, production password update or production readiness
claim is made here.

Reference: https://github.com/cloudflare/workerd/issues/1346
Reference: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
