# RC1–RC4 integrated release inventory (Phase 6-A)
Baseline e5b586e1e41bcfedf607f6bf4492566fd641154e. Worker revision integrated-update-rc4. Source inventory, not production acceptance. CI #118 passed at dbe1f7f; subsequent closeout was documentation only.

| Scope | Implemented candidate increments | Boundaries / deferred scope |
|---|---|---|
| RC1 management and organization | assignments, contact, goal sharing, organization, explicit account linking/recovery, department work, calendars | No automatic account merge, appointment or cross-scope private access |
| RC2 staff and manager | meetings, requests, resources, outcomes, review cadence, cases, official projects, reflections, internal cards, scoped notices and reminders, monitor and recovery guidance | No automatic external identity verification, broad data transfer or automatic recovery; KDF upgrade remains separate |
| RC3 onboarding and lifecycle | lifecycle checklist/history, project operations, activity analytics, support routing and individual delegation, knowledge search, partner directory, asset metadata, proposals, badges, incidents, config history, ICS | No automated account suspension/deletion, external outreach, arbitrary asset uploads, public voting or auto awards; no REALITY platform metrics |
| RC4 workflow | action/approval centers, member-authored handover, recurring tasks, organization hierarchy, timed delegation, monthly plans, unified search | No inherited permissions, automatic recurring scheduler, bulk approvals or global private search |
| RC4 public and data governance | CMS review safeguards, public language fallback, badge revocation/removal/private images, member exports, retention policy, deletion impact/confirmation and inactive governance flags | No full portal translation, automatic public badge image publication, unrestricted export or automatic irreversible deletion; inspect exact gate dependencies in 6-B |
| RC4 performance | additive 0070 indexes, SQLite restore/repeat rehearsal, populated synthetic workload | No production D1 performance or cost guarantee |

Source evidence: INTEGRATED-UPDATE.md, INTEGRATED-RC2-PLAN.md, INTEGRATED-RC3-PLAN.md, INTEGRATED-RC4-PLAN.md; Worker index.js and migration filenames 0034–0070 (37 files); integrated CI #118. Flags below are literal identifiers found in Worker source, not proof of enabled state or complete feature acceptance. Non-matching naming conventions and legacy switches must be reviewed in Phase 6-B.

## Literal PORTAL_*_ENABLED inventory (59)
- `PORTAL_ACCOUNT_LINK_AUTH_ENABLED`
- `PORTAL_ACCOUNT_LINK_ENABLED`
- `PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED`
- `PORTAL_ACHIEVEMENT_BADGES_ENABLED`
- `PORTAL_ACTIVITY_ANALYTICS_ENABLED`
- `PORTAL_ACTIVITY_EXPORT_ENABLED`
- `PORTAL_BADGE_IMAGES_ENABLED`
- `PORTAL_BADGE_REMOVAL_ENABLED`
- `PORTAL_BADGE_REVOCATION_ENABLED`
- `PORTAL_BUSINESS_NAVIGATION_ENABLED`
- `PORTAL_CALENDAR_ENABLED`
- `PORTAL_CALENDAR_ICS_ENABLED`
- `PORTAL_CMS_EVENTS_ENABLED`
- `PORTAL_COLLAB_BOARD_ENABLED`
- `PORTAL_COMMUNICATION_CENTER_ENABLED`
- `PORTAL_COMMUNICATION_ENABLED`
- `PORTAL_COMMUNICATION_SHARED_DISCORD_ENABLED`
- `PORTAL_CONFIG_HISTORY_ENABLED`
- `PORTAL_CREATIVE_ASSETS_ENABLED`
- `PORTAL_DELEGATION_EXPIRY_ENABLED`
- `PORTAL_DELETION_CONFIRM_ENABLED`
- `PORTAL_DELETION_IMPACT_ENABLED`
- `PORTAL_DEPARTMENT_WORK_ENABLED`
- `PORTAL_DISCORD_ENABLED`
- `PORTAL_EXTENDED_EXPORT_ENABLED`
- `PORTAL_EXTENDED_REMINDERS_ENABLED`
- `PORTAL_HANDOVER_ENABLED`
- `PORTAL_INACTIVE_GOVERNANCE_ENABLED`
- `PORTAL_INCIDENT_CENTER_ENABLED`
- `PORTAL_KNOWLEDGE_CENTER_ENABLED`
- `PORTAL_LIFECYCLE_ENABLED`
- `PORTAL_MANAGEMENT_ENABLED`
- `PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED`
- `PORTAL_MANAGEMENT_MEETING_OUTCOMES_ENABLED`
- `PORTAL_MEMBER_CARDS_ENABLED`
- `PORTAL_MEMBER_DISCORD_ENABLED`
- `PORTAL_MEMBER_REFLECTIONS_ENABLED`
- `PORTAL_MEMBER_SUPPORT_ENABLED`
- `PORTAL_MEMBER_VOICE_ENABLED`
- `PORTAL_MONTHLY_PLAN_ENABLED`
- `PORTAL_OFFICIAL_PROJECTS_ENABLED`
- `PORTAL_ORGANIZATION_ADVANCE_ENABLED`
- `PORTAL_ORGANIZATION_ENABLED`
- `PORTAL_PARTNERSHIP_CENTER_ENABLED`
- `PORTAL_PRODUCTION_ENABLED`
- `PORTAL_PROJECT_OPERATIONS_ENABLED`
- `PORTAL_PUBLICATION_ENABLED`
- `PORTAL_RECOVERY_ENABLED`
- `PORTAL_RECURRING_OPERATIONS_ENABLED`
- `PORTAL_RETENTION_POLICY_ENABLED`
- `PORTAL_STAFF_ENABLED`
- `PORTAL_STAFF_MEETINGS_ENABLED`
- `PORTAL_STAFF_NOTICES_ENABLED`
- `PORTAL_STAFF_REQUESTS_ENABLED`
- `PORTAL_STAFF_RESOURCES_ENABLED`
- `PORTAL_SUPPORT_DELEGATION_ENABLED`
- `PORTAL_SUPPORT_DESK_ENABLED`
- `PORTAL_SURVEYS_ENABLED`
- `PORTAL_UNIFIED_SEARCH_ENABLED`

## Open release gates
- Verify exact flags, defaults, dependency checks, health readiness, roles and existing production settings; no automatic grants.
- Reconcile latest main against exact passing candidate, preserve intermediate PRs, apply 0034–0070 in order only after recovery evidence.
- Real isolated D1 compatibility and restore, actual resource consumption and browser acceptance remain unverified; SQLite CI does not replace them.
- Decide deferred scope explicitly; no independent penetration test or KDF production readiness assertion.
- Single combined release only; final explicit approval before production/main mutation.
