# RC4 Phase 6-C-2 — DB migration runbook (revised)
Status: draft for final release approval; no execution. Candidate evidence: 02e65796a2161f0bfc6b351bed0d8340840c126d, CI #122 (47503472101) passed. Owner directive: no new backup acquisition and no acceptance testing (isolated or production). This supersedes those procedural requirements in earlier integrated plans, but does not claim skipped checks passed. Existing automated CI remains required. D1 runtime compatibility, production consumption, and actual recoverability remain unverified. No main merge, deployment, or DB write in this phase.

## 1. Read-only preflight
- Freeze the exact final passing candidate and compare latest main; do not overwrite unrelated/public content. Verify Worker poppoo-member-portal and existing D1 binding DB, actual database ID/account, deployed revision, current migration ledger and schema. Never use placeholder database ID or install-v1.sql on existing D1.
- Require confirmed baseline 0033 or a fully understood, explicitly recorded contiguous migration state. If ledger is absent or disagrees with schema, STOP; do not infer from filenames, guess or replay non-idempotent migrations. Record existing account counts and schema object names only; do not export personal data or secrets.
- Record existing Worker version, GitHub main SHA, feature configuration names/states and binding identity. This is operational metadata, not a database backup. Do not acquire a backup or create a restore point. Existing platform-managed recovery may or may not be available; do not assume it.
- Final explicit production approval remains required, including acknowledgment of skipped checks and possible permanent data loss.

## 2. Quiesce
- Use the current deployed version's supported controls to set maintenance true, publication false, test false, recovery false; preserve other existing settings. Confirm health and stop all writers, scheduled tasks and external sends; determine outcome of pending/in-flight GitHub jobs. If any writer remains or publication outcome is unknown, STOP. Do not retry unknown publication jobs.

## 3. Ordered migration manifest
All 37 files below are pinned to the source commit above; blob SHA identifies exact Git content, not SHA256. Recheck unchanged contents against final candidate. Apply only verified unapplied files, in ascending order, via the existing D1 migration mechanism; ensure target identity and migration ledger are correct before any write. Record each completion and stop at the first failure. Do not rerun blindly or execute down migrations. SQLite CI is not D1 acceptance.

| File | Git blob SHA |
|---|---|
| `0034_management_core.sql` | `f301ac65366f44eeb217e0a29e143422c9eb35da` |
| `0035_management_contact.sql` | `dcdd6f09242f5a6f97fd65de83c1a0c653b9e778` |
| `0036_management_contact_reads.sql` | `65db7b873dd09eff6c48900b17ea0b1089d9e467` |
| `0037_management_goal_shares.sql` | `f4e4f9cdb9d15a1bde484f2d0ae0bc61eabe9b81` |
| `0038_organization_core.sql` | `3b49d91416aa34f68e31a47532445807bdd15e8c` |
| `0039_account_link_requests.sql` | `88c4dc2ce177c4a35a8a870c1fecf185877a0da5` |
| `0040_account_link_security.sql` | `178eb3e365291c0b123929d65013f2c497d37c61` |
| `0041_account_link_recovery.sql` | `0723d4d0c49bf2dcad98f0da96dcb252c872a7e8` |
| `0042_department_work.sql` | `5f43c2e55feec7aacd36256c540098e3c298b0db` |
| `0043_staff_meetings.sql` | `a90ebb049d37f4b5dce0b7d76110e73af88a5daa` |
| `0044_staff_requests.sql` | `578dd199dafd3d778545b3b5db75868a42baebc8` |
| `0045_staff_resources.sql` | `fa83ad653b5b7b4dce11545fbb88a7ba91b3b9d7` |
| `0046_management_meeting_outcomes.sql` | `6476048b1475c84394fc537835e2853db73a5b87` |
| `0047_management_followups.sql` | `bcf235640dfe43b617b448f1312b05bfc3d6e49e` |
| `0048_official_projects.sql` | `dc66f2b33e07a70c9fc3a871ab7f362729a99064` |
| `0049_member_reflections.sql` | `25528776c657495ebfa9b57f8c1095aae663903a` |
| `0050_staff_notices.sql` | `08f6f27fb6b8be15c5b3e31b177aeb2ac55919a7` |
| `0051_member_reminder_preferences.sql` | `546e346a1623b9cb8b96f4e4e48eed15f071efba` |
| `0052_member_lifecycle.sql` | `3ef835140180c1087bdc2ea05f11b8bd1eb78bcd` |
| `0053_official_project_items.sql` | `6c9166296daa8e3e11a247b7be272d49dfdc152d` |
| `0054_support_desk_routes.sql` | `599dc74404ec483c148d0ce9eeb6ea92010f630e` |
| `0055_support_desk_delegation.sql` | `3a730fc22c9ce289ca00a5bd4ef63c4add0cd30a` |
| `0056_partnership_directory.sql` | `255b5d5f5255ae62161ff7f48173c3fd7f97d2fe` |
| `0057_creative_asset_versions.sql` | `c368e02013b5bf716a3c9e2e21bb303f136072c2` |
| `0058_member_voice.sql` | `e22dbc7cfeb6b64e5ad581eb8dd855f9157a327b` |
| `0059_achievement_badges.sql` | `0222181f665ac0b50462641ac8b9c2bccd7447f8` |
| `0060_system_incidents.sql` | `04c90fd250ba67aeff6562d27ebb96e548567ca2` |
| `0061_config_history.sql` | `e4b3c957798956c6266220f47fc4917cd1de94bd` |
| `0062_management_handover.sql` | `75dde73d615a2c4585ebee31d9ac2a258504303c` |
| `0063_recurring_operations.sql` | `33842dd206593f3f845183a5fd0472fa5a6369e7` |
| `0064_organization_hierarchy.sql` | `342c07acfb3d15f1030809d7364f03b26c291f95` |
| `0065_delegation_expiry.sql` | `373244df80d0bcf6bda02c82497c5aad9adbb801` |
| `0066_monthly_plan.sql` | `53c1b620100d3f8900961ff3f72784d8ba5e132e` |
| `0067_achievement_revocations.sql` | `45776516d955e7e576148916d0a042c00beca57d` |
| `0068_achievement_badge_images.sql` | `71763499d7bbb217c7136ed340737f1f9b0d37d3` |
| `0069_data_retention_policies.sql` | `f6f6eef1dae6fafa546c5247140adf6bf955ad49` |
| `0070_query_performance_indexes.sql` | `f7e0b79a9aab3135eccdb12d8b7de3d513213ef5` |

## 4. Deploy and technical checks only
Deploy pinned Worker while maintenance remains on and publication off; preserve bindings, existing secrets, KDF parameters and prior settings. New flags initially off; verify schema object presence (tables/views/triggers/indexes), migration ledger, foreign-key checks where supported, and aggregate account counts against preflight. Health must report expected revision, schema readiness and valid authentication configuration; verify configured flags separately from computed readiness. These are operational checks, not user acceptance tests. Any mismatch stops release. No synthetic users, acceptance scenarios or public test writes in production.

## 5. Resume
Only after technical checks and explicit final release authorization, enable approved features in dependency order per configuration inventory, without automatic grants or account linking. Confirm expected health, disable maintenance and restore approved publication/notification settings deliberately. Check health again; stop on unexpected state. Integrate main only as part of the authorized coordinated release, never overwrite intervening public data.

## 6. Failure handling without backup
Keep maintenance on, publication off; halt migration and retain failure evidence. No destructive SQL, automatic restore, or blind rollback. Assess whether old Worker is compatible with actual partially migrated schema before any version rollback; code rollback alone cannot undo DB changes. Existing platform recovery, if independently available, requires a separate decision and assessment of lost writes and GitHub consistency. Without a usable recovery point, full recovery is not guaranteed; escalate for forward repair or a separately approved recovery plan. No claim of production readiness from skipped acceptance or backup.
