-- RC4 Phase 5-D: additive indexes verified by SQLite query-plan rehearsal.
CREATE INDEX IF NOT EXISTS member_activity_owner_order ON member_activity(account_id,event_date DESC,id ASC);
CREATE INDEX IF NOT EXISTS data_retention_policy_history_order ON data_retention_policy_history(created_at DESC,category ASC,revision DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor_action_created ON audit_log(actor_id,action,created_at DESC);
