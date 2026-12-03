# ALL UPDATES — release gate

Target branch: integration/all-updates-rc1.
No production deployment, main merge, live D1 migration, secret changes or Discord delivery without explicit production authorization.

## Scope
1. MEMBER UPDATE
2. SCHEDULE UPDATE
3. ADMIN UPDATE
4. COMMUNICATION UPDATE (0015–0027)
5. MEMBER SUPPORT UPDATE (0028–0033)

## Isolated validation
- All CMS suites and Worker syntax, communication, survey, collaboration, Discord, event and regression suites must pass on the exact candidate commit.
- Member support suite must apply 0028–0033 in order and exercise private goals, owned event links, confidential requests, resources, assignment and opt-in notifications.
- Validate public data and existing asset preservation against current main; reconcile any changes before release.
- Check CMS-to-Worker endpoint compatibility, feature flags and migration/health checks.
- Review authorization, CSRF, stale forms, account lifecycle, secret handling, audit retention and bounded scheduler query counts.
- Mock network tests do not constitute actual Cloudflare acceptance or Discord delivery confirmation.

## Staging and approval
- Inventory actual production revision, deployment configuration, D1 migration history and backups without writing production.
- Rehearse on an isolated database and verify restoration and migration compatibility. Preserve existing published content.
- Verify real staging CMS and portal connectivity, representative workload, quotas and disabled-feature behavior.
- Use a separate approval gate before any production action.
- Apply missing migrations in numerical order only, not a blind replay. Deploy with new flags disabled and enable only after checks.
- Keep rollback plan and receipts; do not automatically resend ambiguous notifications.
- Support resources are HTTPS links; hosting-side permissions are separate. No attachment upload or external REALITY metrics ingestion.
- Personal goals are private. Case assignment is workload routing, not exclusive case access. Support notifications are opt-in and contain generic labels only.

## Evidence
Baseline integrated four-update CI: 47103178472.
MS7 implementation CI: 47109060426.
MS7 dedicated tests added in 039235e398d0e75008dc2593c59c381477860711; result must be checked.
Status: development candidate, NOT production approved.
