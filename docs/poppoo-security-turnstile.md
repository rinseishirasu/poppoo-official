# B01 — Turnstile login protection

Explicit gated integration for password-entry POST /login, including legacy/
linked login and official HP Admin/CMS login. The password-plus-passkey route
validates during its initial password submission; the existing short-lived,
one-use password-bound passkey challenge handles the completion request.
No separate Turnstile is required for that completion.

Activation requires `POPPOO_SECURITY_TURNSTILE_ENABLED=true`, a real public
`SECURITY_TURNSTILE_SITE_KEY`, separately stored
`SECURITY_TURNSTILE_SECRET_KEY` and a precisely configured
`SECURITY_TURNSTILE_HOSTNAME`. HTTPS with the configured hostname is mandatory.
Production denies official dummy key patterns. Never expose the secret in
source, HTML or logs. Leave disabled until real widget/hostname and controlled
nonproduction tests and release review complete. No new subscription requested.

The login form loads only the vendor's Turnstile script/iframe origin, with
the existing per-response CSP nonce. The Worker checks same-origin CSRF and
IP limits before Siteverify; it checks a single bounded token, provider
success, exact hostname and action, and challenge freshness. Remote IP is
not sent as a server-side parameter. The vendor's widget naturally processes
its own browser connection data. A separate, expiring digest-based replay
entry in the existing rate-limit table prevents a second accepted provider
response from admitting a concurrent login. Cleanup is restricted to the
Turnstile namespace; no ordinary login limit is cleared. No new migration.

If enabled and the config or provider is unavailable, password login fails
closed. Do not enable before validating actual service connectivity and
ensuring an approved break-glass configuration rollback path; this change
does not silently bypass Turnstile in maintenance. Other public endpoints
(bootstrap, invite activation and account recovery) retain their existing
origin/CSRF/rate/token controls; review separate Turnstile coverage for those
before broad B-series signoff.

Tests use actual Worker HTTP routes, full SQLite schema and synthetic
Siteverify responses. They include invalid config, CSP and secret exposure,
normal/CMS entry forms, missing/duplicate/expired/wrong-host/wrong-action
tokens, provider outage, concurrent replay, isolated expiry cleanup, and
password+passkey login. Real Cloudflare widget/network, Safari/mobile,
WAF/edge routing and production settings are not tested or changed.

Reference: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
Reference: https://developers.cloudflare.com/turnstile/reference/content-security-policy/
