-- A14: allowlisted state diffs only; no arbitrary snapshots, credentials or free text.
ALTER TABLE audit_log ADD COLUMN change_field TEXT;
ALTER TABLE audit_log ADD COLUMN before_state TEXT;
ALTER TABLE audit_log ADD COLUMN after_state TEXT;
CREATE TRIGGER audit_diff_account_status AFTER UPDATE OF status ON accounts WHEN OLD.status IS NOT NEW.status
 BEGIN INSERT INTO audit_log(id,actor_id,action,target_id,change_field,before_state,after_state)
 VALUES(lower(hex(randomblob(16))),NULL,'diff.account.status',NEW.id,'account.status',CAST(OLD.status AS TEXT),CAST(NEW.status AS TEXT)); END;
CREATE TRIGGER audit_diff_admin_level AFTER UPDATE OF level ON administrator_authority WHEN OLD.level IS NOT NEW.level
 BEGIN INSERT INTO audit_log(id,actor_id,action,target_id,change_field,before_state,after_state)
 VALUES(lower(hex(randomblob(16))),NULL,'diff.administrator.level',NEW.account_id,'administrator.level',CAST(OLD.level AS TEXT),CAST(NEW.level AS TEXT)); END;
CREATE TRIGGER audit_diff_profile_state AFTER UPDATE OF status ON profile_requests WHEN OLD.status IS NOT NEW.status
 BEGIN INSERT INTO audit_log(id,actor_id,action,target_id,change_field,before_state,after_state)
 VALUES(lower(hex(randomblob(16))),NULL,'diff.profile.state',NEW.id,'profile.state',CAST(OLD.status AS TEXT),CAST(NEW.status AS TEXT)); END;
CREATE TRIGGER audit_diff_application_state AFTER UPDATE OF status ON member_applications WHEN OLD.status IS NOT NEW.status
 BEGIN INSERT INTO audit_log(id,actor_id,action,target_id,change_field,before_state,after_state)
 VALUES(lower(hex(randomblob(16))),NULL,'diff.application.state',NEW.id,'application.state',CAST(OLD.status AS TEXT),CAST(NEW.status AS TEXT)); END;
CREATE TRIGGER audit_diff_project_state AFTER UPDATE OF state ON official_projects WHEN OLD.state IS NOT NEW.state
 BEGIN INSERT INTO audit_log(id,actor_id,action,target_id,change_field,before_state,after_state)
 VALUES(lower(hex(randomblob(16))),NEW.actor_id,'diff.project.state',NEW.id,'project.state',CAST(OLD.state AS TEXT),CAST(NEW.state AS TEXT)); END;
CREATE TRIGGER audit_diff_project_visibility AFTER UPDATE OF published ON official_project_publications WHEN OLD.published IS NOT NEW.published
 BEGIN INSERT INTO audit_log(id,actor_id,action,target_id,change_field,before_state,after_state)
 VALUES(lower(hex(randomblob(16))),NULL,'diff.project.visibility',NEW.project_id,'project.visibility',CAST(OLD.published AS TEXT),CAST(NEW.published AS TEXT)); END;
CREATE TRIGGER audit_diff_project_reservation AFTER UPDATE OF state ON scheduled_project_publications WHEN OLD.state IS NOT NEW.state
 BEGIN INSERT INTO audit_log(id,actor_id,action,target_id,change_field,before_state,after_state)
 VALUES(lower(hex(randomblob(16))),NULL,'diff.project.reservation.state',NEW.id,'project.reservation.state',CAST(OLD.state AS TEXT),CAST(NEW.state AS TEXT)); END;
CREATE TRIGGER audit_diff_news_reservation AFTER UPDATE OF state ON scheduled_news_publications WHEN OLD.state IS NOT NEW.state
 BEGIN INSERT INTO audit_log(id,actor_id,action,target_id,change_field,before_state,after_state)
 VALUES(lower(hex(randomblob(16))),NULL,'diff.news.reservation.state',NEW.id,'news.reservation.state',CAST(OLD.state AS TEXT),CAST(NEW.state AS TEXT)); END;
CREATE TRIGGER audit_diff_personal_notifications AFTER UPDATE OF enabled ON member_discord_preferences WHEN OLD.enabled IS NOT NEW.enabled
 BEGIN INSERT INTO audit_log(id,actor_id,action,target_id,change_field,before_state,after_state)
 VALUES(lower(hex(randomblob(16))),NULL,'diff.notification.enabled',NEW.account_id,'notification.enabled',CAST(OLD.enabled AS TEXT),CAST(NEW.enabled AS TEXT)); END;
