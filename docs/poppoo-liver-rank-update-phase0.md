# POPPŌ LIVER RANK UPDATE — Phase 0
Status: approved direction / implementation pending. 2026-12-15 JST.

## Scope
REALITY self-reported rank management across MEMBER, MANAGER, ADMIN and public HP. Existing profile and image approval, streaming, lifecycle, authentication and release controls remain independent.
Official reference: https://help.reality.app/hc/ja/articles/21092293428633
Allowed ranks in ascending order: E, D1, D2, D3, C1, C2, C3, B, A. Unknown/unregistered and inactive participation are distinct from visibility. No inferred or externally verified rank claims.

## Update cycles
- No global Monday assumption and no default weekday for existing members.
- Mode: weekly (member-selected weekday, optional local time), explicit next date/time (one-off override), or irregular/unset.
- JST for all display and calculations. Date-only is supported; do not falsely imply a precise external update time.
- Explicit next date/time takes priority over weekly recurrence, may be edited or cleared; early rank changes and postponements are supported. Never silently infer a new REALITY cycle from an early change. Prompt member to confirm or replace the next expected date. A one-off date without a recurring rule returns to an unscheduled state after confirmation.
- Track last confirmed timestamp separately from last rank change timestamp and schedule edits. Same-rank confirmation records a confirmation without fabricating a rank change. Future expected dates never change the stored actual rank.
- Notify only when due and active, using one hour after exact scheduled time as tentative default; for date-only, use a clearly identified local reminder time (proposed 18:00 JST, editable). Irregular/unset fallback: seven days from last confirmed timestamp (unregistered accounts use enrollment/activation time where available). Repeat after 24 hours at most once per cycle; cancel stale jobs on schedule edit, confirmation, opt-out or lifecycle change; deduplicate by member/cycle/reminder type.
- Notifications are internal and opt-out; no external email or Discord by default. Existing notification center and scheduled job mechanisms should be reused. No penalty or public overdue flag.

## Data and permissions
- Store state, schedule, visibility and immutable confirmation/change audit history in private D1. No internal schedule, history, account identifiers, notification state or hidden rank in public GitHub files or endpoints.
- MEMBER updates only their own rank/settings; MANAGER reads and corrects assigned members only; ADMIN all authorized members. Verify current server-side role, member ownership, lifecycle, CSRF and optimistic revision at mutation; integrated accounts must not accidentally bypass scoped roles. Record actor and reason for proxy corrections. Only member consent enables public display; operators may suppress, not override a member opt-out.
- Existing users: unregistered, no weekday, no public rank; no invented historical values or retroactive notifications. Keep existing member identifiers and published ordering.
- On pause, stop reminders; on withdrawal, stop reminders and exclude from public rank projection. Nonpublic members and inactive rank participation excluded. Public visibility changes must not depend on a new Pages deployment; reuse the existing public Worker projection pattern with minimal allowlisted fields, eligibility checks and bounded cache/fail-closed rendering. Public rank means last self-reported confirmed rank, not verified current rank. No ranking/sorting of members by rank by default.
- Do not alter existing approval queues, publication status or image paths. Avoid overwriting unrelated profile fields. Public TOP, talents list/detail and Now Streaming cards; no LOOKBOOK/event-page badge by default.

## Implementation and acceptance gates
LR01 private schema, rank validation, cycle calculations, audit model, migration/release plan.
LR02 member dashboard/activity UI, date override, unchanged confirmation, opt-in visibility, mobile layout.
LR03 manager assigned-member view, scoped proxy correction.
LR04 admin view, distribution and overdue management.
LR05 public projection + CMS/public UI, source labeling, cache/eligibility/opt-out tests.
LR06 rank-change timeline and confirmation history, distinct dates.
LR07 notification center, idempotent reminders, lifecycle suppression.
LR08 authorization and integrated account, CSRF, stale revisions, no leakage, rollback.
LR09 responsive, keyboard/accessibility, dark mode, existing avatar/streaming regressions.
LR10 full CI, staging/production read-only PLAN, approved migration and release using established release controls. Never modify production from this branch without release gates. Do not change Automation releaser or bypass prior safety fixes without specific review.

Minimum tests: all nine ranks, invalid values; no weekday default; Sunday/Monday and month/year boundaries; exact/date-only/irregular schedule; early promotion/postponement, unchanged confirmation, duplicate request, concurrent revision; privacy defaults and revocation, inactive/withdrawn/unpublished eligibility; manager cross-member denial; notification dedup and opt-out; public API failure must hide rank without breaking profile images or streaming. Dates in samples are synthetic.

No implementation or production migration is implied by this document.
