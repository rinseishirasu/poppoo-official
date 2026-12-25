CREATE TRIGGER security_mfa_factor_update_guard BEFORE UPDATE ON security_mfa_factors BEGIN
 SELECT CASE WHEN NEW.account_id IS NOT OLD.account_id OR NEW.factor_id IS NOT OLD.factor_id OR NEW.enrollment_id IS NOT OLD.enrollment_id
 OR NEW.sealed_secret IS NOT OLD.sealed_secret OR NEW.created_at IS NOT OLD.created_at
 OR NEW.last_step<=OLD.last_step OR NEW.consume_nonce IS NULL OR NEW.consume_nonce IS OLD.consume_nonce
 THEN RAISE(ABORT,'MFA factor mutation unavailable') END;
END;
CREATE TRIGGER security_mfa_recovery_update_guard BEFORE UPDATE ON security_mfa_recovery_codes BEGIN
 SELECT CASE WHEN NEW.account_id IS NOT OLD.account_id OR NEW.factor_id IS NOT OLD.factor_id OR NEW.code_digest IS NOT OLD.code_digest
 OR NEW.created_at IS NOT OLD.created_at OR OLD.consumed_at IS NOT NULL OR NEW.consumed_at IS NULL
 OR NEW.consume_nonce IS NULL THEN RAISE(ABORT,'MFA recovery mutation unavailable') END;
END;
CREATE TRIGGER security_mfa_proof_update_guard BEFORE UPDATE ON security_mfa_session_proofs BEGIN
 SELECT CASE WHEN NEW.token_hash IS NOT OLD.token_hash OR NEW.account_id IS NOT OLD.account_id OR NEW.factor_account_id IS NOT OLD.factor_account_id
 OR NEW.factor_id IS NOT OLD.factor_id OR NEW.method IS NOT OLD.method OR NEW.verified_at IS NOT OLD.verified_at
 OR NEW.issued_at IS NOT OLD.issued_at OR NEW.admit_until IS NOT OLD.admit_until OR OLD.used<>0 OR NEW.used<>1
 THEN RAISE(ABORT,'MFA proof mutation unavailable') END;
END;
CREATE TRIGGER security_mfa_session_update_guard BEFORE UPDATE ON sessions
 WHEN EXISTS(SELECT 1 FROM security_mfa_factors f WHERE f.account_id IN(OLD.account_id,NEW.account_id) OR f.account_id IN(SELECT admin_id FROM account_links_active WHERE member_id IN(OLD.account_id,NEW.account_id)))
 BEGIN
 SELECT RAISE(ABORT,'MFA sessions must rotate');
END;
