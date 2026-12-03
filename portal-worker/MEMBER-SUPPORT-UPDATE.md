# MEMBER SUPPORT UPDATE

Development baseline: integration/all-updates-rc1.
Production deployment is prohibited until all five updates are integrated, verified and explicitly approved.

## Scope
- MS1: private member activity dashboard, aggregating existing activity, event and support records; no new public publication.
- MS2: member-owned activity goals, progress, deadlines and completion/archive controls.
- MS3: link goals to existing participation events without duplicating event publication or storing supporter payment data.
- MS4: private support requests to authorized operators, with status and conversation; use existing direct messages where appropriate, no automatic public disclosure.
- MS5: staff-curated resources and links, member-only visibility, validated HTTPS URLs; attachment hosting deferred pending storage design.
- MS6: operator support dashboard, member dossier linkage, minimal access to private information and audit of staff actions.
- MS7: opt-in member Discord generic notifications only, respecting account lifecycle and deduplication. No request text, goals or personal metrics sent to Discord.
- MS8: isolated integration tests, cross-update regressions, migration/rollback rehearsal and release evidence.

## Defaults
Feature flag PORTAL_MEMBER_SUPPORT_ENABLED; disabled by default. Member ownership and active status checked server-side on every operation. Private records never written to public GitHub data. Existing publication, account and event flows remain authoritative. No monetary rewards or collection of payment data. Goal types and request categories remain provisional until their implementation review.

## Release gate
MEMBER, SCHEDULE, ADMIN, COMMUNICATION and MEMBER SUPPORT must pass combined isolated CI. Existing public data must remain intact. Actual staging D1 migration/restore and CMS-to-portal connectivity, security and runtime quotas must be verified before production approval.
Baseline combined CI: 47103178472 (13 test steps passed).
