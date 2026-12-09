# Renewal Phase 1-A — feature flag consolidation

`PORTAL_FEATURE_FLAGS` is an optional text JSON binding, or a JSON binding, with exactly `{"version":1,"flags":{"PORTAL_ORGANIZATION_ENABLED":true}}` as its shape. This is a format example, not production configuration. Omitted grouped keys retain the previous default (disabled unless the individual setting exists). Individual bindings override grouped values, including explicit false. Invalid configuration stops requests with 503 and skips scheduled jobs; no secret values are returned.

55 optional flags are allowlisted. Keep six controls independently set: PORTAL_PRODUCTION_ENABLED, PORTAL_PUBLICATION_ENABLED, PORTAL_DISCORD_ENABLED, PORTAL_RECOVERY_ENABLED, PORTAL_MAINTENANCE, PORTAL_TEST_MODE. Preserve DB binding and six secret/auth bindings. No DB migration. No current production settings modified.

## Release cutover (not executed)

Deploy compatible Worker first with the original variables, then compare effective values and inventory. At the final approved cutover, read only the current optional feature flag values (never collect secrets). Build a JSON mapping with actual true/false values and validate all 55 allowlisted keys. Remove individual variables only as part of the same Cloudflare configuration deployment that sets the consolidated binding; do not exceed the free plan binding limit by temporarily adding a 65th variable. Preserve independent controls, secrets and DB. Compare health and effective settings; stop if configuration invalid or any effective value changes unexpectedly. To roll back to an older Worker, restore individual variables first using a compatible Worker, then remove the grouped variable in the same config deployment. Do not overwrite unrelated variables. No backup of the production DB is planned; actual rollback remains dependent on available configuration and platform capabilities.

Estimated variable count if all 55 optional flags are replaced by one and all six controls/six auth-secret settings retained: 13 variables plus DB binding; actual count depends on other bindings. The historical 64-variable ceiling leaves no space for adding the grouped binding alone. Confirm actual inventory and deployment mechanism at release.

Allowlist:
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
- `PORTAL_PROJECT_OPERATIONS_ENABLED`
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
