# A05 security-only Discord notification delivery

The existing suspicious-login audit event is the source of truth. The existing
Worker scheduled invocation can send a generic alert through a dedicated
Discord webhook, at most three new events per invocation. This adds no new DB
migration or subscription. No login request depends on Discord delivery.

Activation requires all of the following in an approved production release:
- Existing production/runtime and DB-release gates open.
- `POPPOO_SECURITY_DISCORD_ENABLED=true`.
- A dedicated `SECURITY_DISCORD_WEBHOOK_URL` secret with an exact HTTPS Discord
  webhook URL, distinct from the ordinary operations webhook ID. Configure an
  actually restricted security channel; the URL alone does not prove channel
  separation. Do not paste the URL into source code, logs, or chat.
- `SECURITY_DISCORD_ENABLED_FROM` in exact UTC seconds (YYYY-MM-DDTHH:mm:ssZ), at
  the intended cutover. Only alerts at/after this timestamp, within 24 hours,
  are eligible. No historical bulk send. Test, recovery and maintenance never
  deliver. Keep off until release/notification-destination review.

The payload deliberately excludes account identifiers, email, raw IPs,
passwords, MFA values, session identifiers and timestamps. Mentions are
disabled. Provider redirects are not followed. A bounded timeout is enforced.

The append-only audit ledger records a claim keyed by the original audit
event's UUID before a request. Concurrent invocations cannot both claim the
same event. Confirmed HTTP 200 with a valid Discord message ID records sent.
A rejection or uncertain outcome is recorded for manual review, and a crash
before outcome recording leaves an unresolved claim. No automatic retry is
attempted, to avoid duplicate alerts when remote acceptance is ambiguous.
This is at-most-once attempt semantics, not guaranteed delivery. Unclaimed
events older than 24 hours are not sent; the original security audit remains
available and the system monitor reports pending/review counts.

The system monitor displays only aggregate status to system administrators.
No webhook secret is placed in public health, the UI or error logs. Actual
delivery tests use an isolated fake fetcher and full migrated SQLite; no
external provider calls or production data changes were made.

Provider reference: https://docs.discord.com/developers/resources/webhook
