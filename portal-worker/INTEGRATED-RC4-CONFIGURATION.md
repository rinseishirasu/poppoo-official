# RC4 Phase 6-B configuration inventory
Source: Worker index.js at RC4 branch 68356f60d3b566d9413cc27f617f5cc6e22b4dd9. No live values collected. Direct env references: 68; ENABLED suffix: 59. This corrects the previous conversational count of 58/67. Dynamic configuration references require separate review.

## Direct settings (names only)
- BOOTSTRAP_SECRET
- DB
- DISCORD_WEBHOOK_URL
- GITHUB_PUBLISH_TOKEN
- MEMBER_DISCORD_ENCRYPTION_KEY
- PASSWORD_KDF_ITERATIONS
- PASSWORD_PEPPER
- PORTAL_ACCOUNT_LINK_AUTH_ENABLED
- PORTAL_ACCOUNT_LINK_ENABLED
- PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED
- PORTAL_ACHIEVEMENT_BADGES_ENABLED
- PORTAL_ACTIVITY_ANALYTICS_ENABLED
- PORTAL_ACTIVITY_EXPORT_ENABLED
- PORTAL_BADGE_IMAGES_ENABLED
- PORTAL_BADGE_REMOVAL_ENABLED
- PORTAL_BADGE_REVOCATION_ENABLED
- PORTAL_BUSINESS_NAVIGATION_ENABLED
- PORTAL_CALENDAR_ENABLED
- PORTAL_CALENDAR_ICS_ENABLED
- PORTAL_CMS_EVENTS_ENABLED
- PORTAL_COLLAB_BOARD_ENABLED
- PORTAL_COMMUNICATION_CENTER_ENABLED
- PORTAL_COMMUNICATION_ENABLED
- PORTAL_COMMUNICATION_SHARED_DISCORD_ENABLED
- PORTAL_CONFIG_HISTORY_ENABLED
- PORTAL_CREATIVE_ASSETS_ENABLED
- PORTAL_DELEGATION_EXPIRY_ENABLED
- PORTAL_DELETION_CONFIRM_ENABLED
- PORTAL_DELETION_IMPACT_ENABLED
- PORTAL_DEPARTMENT_WORK_ENABLED
- PORTAL_DISCORD_ENABLED
- PORTAL_EXTENDED_EXPORT_ENABLED
- PORTAL_EXTENDED_REMINDERS_ENABLED
- PORTAL_HANDOVER_ENABLED
- PORTAL_INACTIVE_GOVERNANCE_ENABLED
- PORTAL_INCIDENT_CENTER_ENABLED
- PORTAL_KNOWLEDGE_CENTER_ENABLED
- PORTAL_LIFECYCLE_ENABLED
- PORTAL_MAINTENANCE
- PORTAL_MANAGEMENT_ENABLED
- PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED
- PORTAL_MANAGEMENT_MEETING_OUTCOMES_ENABLED
- PORTAL_MEMBER_CARDS_ENABLED
- PORTAL_MEMBER_DISCORD_ENABLED
- PORTAL_MEMBER_REFLECTIONS_ENABLED
- PORTAL_MEMBER_SUPPORT_ENABLED
- PORTAL_MEMBER_VOICE_ENABLED
- PORTAL_MONTHLY_PLAN_ENABLED
- PORTAL_OFFICIAL_PROJECTS_ENABLED
- PORTAL_ORGANIZATION_ADVANCE_ENABLED
- PORTAL_ORGANIZATION_ENABLED
- PORTAL_PARTNERSHIP_CENTER_ENABLED
- PORTAL_PRODUCTION_ENABLED
- PORTAL_PROJECT_OPERATIONS_ENABLED
- PORTAL_PUBLICATION_ENABLED
- PORTAL_RECOVERY_ENABLED
- PORTAL_RECURRING_OPERATIONS_ENABLED
- PORTAL_RETENTION_POLICY_ENABLED
- PORTAL_STAFF_ENABLED
- PORTAL_STAFF_MEETINGS_ENABLED
- PORTAL_STAFF_NOTICES_ENABLED
- PORTAL_STAFF_REQUESTS_ENABLED
- PORTAL_STAFF_RESOURCES_ENABLED
- PORTAL_SUPPORT_DELEGATION_ENABLED
- PORTAL_SUPPORT_DESK_ENABLED
- PORTAL_SURVEYS_ENABLED
- PORTAL_TEST_MODE
- PORTAL_UNIFIED_SEARCH_ENABLED

## Source-derived gate expressions
These are feature conditions, not complete authorization predicates. Route/session checks, SQL access views and schema readiness are additional mandatory conditions.

```js
const communicationCenterEnabled=env=>communicationEnabled(env)&&env.PORTAL_COMMUNICATION_CENTER_ENABLED==="true";
const extendedRemindersEnabled=env=>productionReady(env)&&communicationCenterEnabled(env)&&env.PORTAL_EXTENDED_REMINDERS_ENABLED==="true";
const sharedCommunicationEnabled=env=>communicationEnabled(env)&&env.PORTAL_COMMUNICATION_SHARED_DISCORD_ENABLED==="true"&&notificationEnabled(env);
const personalDiscordConfigured=env=>communicationEnabled(env)&&env.PORTAL_MEMBER_DISCORD_ENABLED==="true";
const notificationEnabled=env=>env.PORTAL_DISCORD_ENABLED==="true"&&discordWebhookValid(env.DISCORD_WEBHOOK_URL)&&productionReady(env);
const recurringOperationsEnabled=env=>productionReady(env)&&env.PORTAL_RECURRING_OPERATIONS_ENABLED==="true";
const lifecycleEnabled=env=>productionReady(env)&&env.PORTAL_LIFECYCLE_ENABLED==="true";
const businessNavigationEnabled=env=>productionReady(env)&&env.PORTAL_BUSINESS_NAVIGATION_ENABLED==="true";
const unifiedSearchEnabled=env=>productionReady(env)&&env.PORTAL_UNIFIED_SEARCH_ENABLED==="true";
const deletionImpactEnabled=env=>productionReady(env)&&env.PORTAL_DELETION_IMPACT_ENABLED==="true";
const retentionEnabled=env=>productionReady(env)&&env.PORTAL_RETENTION_POLICY_ENABLED==="true";
const inactiveGovernanceEnabled=env=>deletionImpactEnabled(env)&&retentionEnabled(env)&&env.PORTAL_INACTIVE_GOVERNANCE_ENABLED==="true";
const deletionConfirmEnabled=env=>deletionImpactEnabled(env)&&env.PORTAL_DELETION_CONFIRM_ENABLED==="true";
const productionReady=env=>env.PORTAL_PRODUCTION_ENABLED==="true"&&env.PORTAL_TEST_MODE!=="true"&&env.PORTAL_MAINTENANCE!=="true"&&env.PORTAL_RECOVERY_ENABLED!=="true"&&pepperReady(env)&&kdfConfigValid(env);
const memberModeEnabled=env=>productionReady(env)||(env.PORTAL_TEST_MODE==="true"&&env.PORTAL_PRODUCTION_ENABLED!=="true"&&env.PORTAL_MAINTENANCE!=="true"&&env.PORTAL_RECOVERY_ENABLED!=="true");
const publicationReady=env=>productionReady(env)&&env.PORTAL_PUBLICATION_ENABLED==="true"&&typeof env.GITHUB_PUBLISH_TOKEN==="string"&&env.GITHUB_PUBLISH_TOKEN.length>0;
const reflectionsEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_MEMBER_REFLECTIONS_ENABLED==="true";
const memberCardsEnabled=env=>productionReady(env)&&env.PORTAL_MEMBER_CARDS_ENABLED==="true";
const monthlyPlanEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_MONTHLY_PLAN_ENABLED==="true";
const activityAnalyticsEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_ACTIVITY_ANALYTICS_ENABLED==="true";
const activityExportEnabled=env=>productionReady(env)&&memberModeEnabled(env)&&env.PORTAL_ACTIVITY_EXPORT_ENABLED==="true";
const extendedExportEnabled=env=>activityExportEnabled(env)&&env.PORTAL_EXTENDED_EXPORT_ENABLED==="true";
const memberSupportEnabled=env=>env.PORTAL_MEMBER_SUPPORT_ENABLED==="true";
const supportDeskEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_SUPPORT_DESK_ENABLED==="true";
const supportDelegationEnabled=env=>supportDeskEnabled(env)&&staffPortalEnabled(env)&&env.PORTAL_SUPPORT_DELEGATION_ENABLED==="true";
const achievementBadgesEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_ACHIEVEMENT_BADGES_ENABLED==="true";
const badgeRemovalEnabled=env=>achievementBadgesEnabled(env)&&env.PORTAL_BADGE_REMOVAL_ENABLED==="true";
const badgeRevocationEnabled=env=>achievementBadgesEnabled(env)&&env.PORTAL_BADGE_REVOCATION_ENABLED==="true";
const badgeImagesEnabled=env=>achievementBadgesEnabled(env)&&env.PORTAL_BADGE_IMAGES_ENABLED==="true";
const memberVoiceEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_MEMBER_VOICE_ENABLED==="true";
const delegationExpiryEnabled=env=>supportDelegationEnabled(env)&&env.PORTAL_DELEGATION_EXPIRY_ENABLED==="true";
const knowledgeCenterEnabled=env=>productionReady(env)&&env.PORTAL_KNOWLEDGE_CENTER_ENABLED==="true";
const creativeAssetsEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_CREATIVE_ASSETS_ENABLED==="true";
const communicationEnabled=env=>env.PORTAL_COMMUNICATION_ENABLED==="true";
const surveyEnabled=env=>communicationEnabled(env)&&env.PORTAL_SURVEYS_ENABLED==="true";
const collabBoardEnabled=env=>communicationEnabled(env)&&env.PORTAL_COLLAB_BOARD_ENABLED==="true";
const officialProjectsEnabled=env=>productionReady(env)&&env.PORTAL_OFFICIAL_PROJECTS_ENABLED==="true";
const projectOperationsEnabled=env=>officialProjectsEnabled(env)&&env.PORTAL_PROJECT_OPERATIONS_ENABLED==="true";
const reconciliationReady=env=>env.PORTAL_MAINTENANCE==="true"&&env.PORTAL_RECOVERY_ENABLED==="true"&&env.PORTAL_PUBLICATION_ENABLED!=="true"&&typeof env.GITHUB_PUBLISH_TOKEN==="string"&&env.GITHUB_PUBLISH_TOKEN.length>0;
const incidentCenterEnabled=env=>env.PORTAL_INCIDENT_CENTER_ENABLED==="true"&&env.PORTAL_PRODUCTION_ENABLED==="true"&&env.PORTAL_TEST_MODE!=="true"&&pepperReady(env)&&kdfConfigValid(env);
const configHistoryEnabled=env=>incidentCenterEnabled(env)&&env.PORTAL_CONFIG_HISTORY_ENABLED==="true";
const cmsEventsEnabled=env=>productionReady(env)&&env.PORTAL_CMS_EVENTS_ENABLED==="true";
const managementEnabled=env=>env.PORTAL_MANAGEMENT_ENABLED==="true";
const handoverEnabled=env=>productionReady(env)&&managementEnabled(env)&&env.PORTAL_HANDOVER_ENABLED==="true";
const meetingOutcomesEnabled=env=>productionReady(env)&&managementEnabled(env)&&env.PORTAL_MANAGEMENT_MEETING_OUTCOMES_ENABLED==="true";
const followupsEnabled=env=>productionReady(env)&&managementEnabled(env)&&env.PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED==="true";
const calendarEnabled=env=>productionReady(env)&&env.PORTAL_CALENDAR_ENABLED==="true";
const calendarIcsEnabled=env=>calendarEnabled(env)&&env.PORTAL_CALENDAR_ICS_ENABLED==="true";
const organizationEnabled=env=>managementEnabled(env)&&env.PORTAL_ORGANIZATION_ENABLED==="true";
const staffPortalEnabled=env=>organizationEnabled(env)&&env.PORTAL_STAFF_ENABLED==="true";
const staffNoticesEnabled=env=>productionReady(env)&&staffPortalEnabled(env)&&env.PORTAL_STAFF_NOTICES_ENABLED==="true";
const workEnabled=env=>productionReady(env)&&staffPortalEnabled(env)&&env.PORTAL_DEPARTMENT_WORK_ENABLED==="true";
const meetingsEnabled=env=>productionReady(env)&&staffPortalEnabled(env)&&env.PORTAL_STAFF_MEETINGS_ENABLED==="true";
const requestsEnabled=env=>productionReady(env)&&staffPortalEnabled(env)&&env.PORTAL_STAFF_REQUESTS_ENABLED==="true";
const resourcesEnabled=env=>productionReady(env)&&staffPortalEnabled(env)&&env.PORTAL_STAFF_RESOURCES_ENABLED==="true";
const partnershipCenterEnabled=env=>workEnabled(env)&&env.PORTAL_PARTNERSHIP_CENTER_ENABLED==="true";
const organizationAdvanceEnabled=env=>productionReady(env)&&organizationEnabled(env)&&env.PORTAL_ORGANIZATION_ADVANCE_ENABLED==="true";
const accountLinkEnabled=env=>env.PORTAL_ACCOUNT_LINK_ENABLED==="true";
const accountRecoveryEnabled=env=>accountLinkAuthEnabled(env)&&env.PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED==="true";
const accountLinkAuthEnabled=env=>accountLinkEnabled(env)&&env.PORTAL_ACCOUNT_LINK_AUTH_ENABLED==="true";
```

## Operational policy
- Preserve current live values and binding identities before release; never store secret values here.
- Maintenance and recovery are independent controls; publication must be disabled during reconciliation. Do not enable test mode alongside production.
- New optional features remain off until required migrations and explicit role assignments have been verified. No automatic grants or account linking.
- Verify system administrator vs operations administrator, member own/other, staff current/revoked appointment, manager current/former assignment and linked account contexts. Verify direct endpoint access, not just hidden navigation.
- Existing CI evidence covers isolated integration only; actual Cloudflare runtime, live settings and browser tests remain outstanding.
