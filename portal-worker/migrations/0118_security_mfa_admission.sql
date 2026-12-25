CREATE TRIGGER security_mfa_factor_enrollment_guard BEFORE INSERT ON security_mfa_factors BEGIN
 SELECT CASE WHEN NEW.consume_nonce IS NOT NULL OR NOT EXISTS(
  SELECT 1 FROM security_mfa_enrollments e JOIN accounts a ON a.id=e.account_id
  JOIN sessions s ON s.token_hash=e.session_hash AND s.account_id=a.id
  WHERE e.account_id=NEW.account_id AND e.enrollment_id=NEW.enrollment_id AND e.sealed_secret=NEW.sealed_secret
  AND e.expires_at>unixepoch() AND e.attempts BETWEEN 1 AND 5
  AND a.status='active' AND a.role IN('admin','member') AND a.password_hash<>'linked-secondary-disabled-v1'
  AND s.expires_at>unixepoch() AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour'))
  AND NEW.last_step BETWEEN unixepoch()/30-1 AND unixepoch()/30+1
 ) THEN RAISE(ABORT,'MFA enrollment unavailable') END;
END;
CREATE TRIGGER security_mfa_factor_insert_revoke AFTER INSERT ON security_mfa_factors BEGIN
 DELETE FROM sessions WHERE account_id=NEW.account_id OR account_id IN(SELECT member_id FROM account_links_active WHERE admin_id=NEW.account_id);
END;
CREATE TRIGGER security_mfa_session_admission BEFORE INSERT ON sessions
 WHEN EXISTS(SELECT 1 FROM security_mfa_factors f WHERE f.account_id=NEW.account_id OR f.account_id IN(SELECT admin_id FROM account_links_active WHERE member_id=NEW.account_id))
 OR EXISTS(SELECT 1 FROM security_mfa_session_proofs WHERE token_hash=NEW.token_hash)
 BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM security_mfa_session_proofs p JOIN security_mfa_factors f ON f.account_id=p.factor_account_id AND f.factor_id=p.factor_id
  WHERE p.token_hash=NEW.token_hash AND p.account_id=NEW.account_id AND p.used=0
  AND p.issued_at<=unixepoch() AND p.admit_until>unixepoch()
  AND (f.account_id=NEW.account_id OR f.account_id IN(SELECT admin_id FROM account_links_active WHERE member_id=NEW.account_id))
 ) THEN RAISE(ABORT,'MFA session proof required') END;
END;
CREATE TRIGGER security_mfa_session_mark AFTER INSERT ON sessions BEGIN
 UPDATE security_mfa_session_proofs SET used=1 WHERE token_hash=NEW.token_hash AND account_id=NEW.account_id AND used=0;
END;
