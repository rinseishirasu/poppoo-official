CREATE TRIGGER security_mfa_session_remove AFTER DELETE ON sessions BEGIN
 DELETE FROM security_mfa_session_proofs WHERE token_hash=OLD.token_hash;
END;
CREATE TRIGGER security_mfa_factor_remove_revoke AFTER DELETE ON security_mfa_factors BEGIN
 DELETE FROM sessions WHERE account_id=OLD.account_id OR account_id IN(SELECT member_id FROM account_links_active WHERE admin_id=OLD.account_id);
END;
CREATE TRIGGER security_mfa_link_insert_guard BEFORE INSERT ON account_links
 WHEN EXISTS(SELECT 1 FROM security_mfa_factors WHERE account_id IN(NEW.admin_id,NEW.member_id))
 BEGIN
 SELECT RAISE(ABORT,'MFA link enrollment review required');
END;
CREATE TRIGGER security_mfa_link_reactivate_guard BEFORE UPDATE ON account_links
 WHEN NEW.state='active' AND OLD.state<>'active' AND EXISTS(SELECT 1 FROM security_mfa_factors WHERE account_id IN(NEW.admin_id,NEW.member_id))
 BEGIN
 SELECT RAISE(ABORT,'MFA link enrollment review required');
END;
