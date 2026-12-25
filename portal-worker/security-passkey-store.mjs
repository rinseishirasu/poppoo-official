// Dormant/test-only second factor. Account passwords are verified by the
// trusted upstream caller; enrollment additionally consumes a fresh existing
// TOTP/recovery factor. The browser binding must be a server-controlled digest.
// The test-only HTTP route is wired by security-passkey-ui.mjs/index.js.
// No production activation is wired here.
import {mfaSchemaState,claimMfaAdmission} from "./security-mfa-store.mjs";
import {mfaCryptoReady} from "./security-mfa-crypto.mjs";
import {passkeyBytes,passkeyHash,passkeyChallenge,passkeyUserHandle,passkeyRp,passkeyRegistrationOptions,passkeyAssertionOptions,verifyPasskeyRegistration,verifyPasskeyAssertion} from "./security-passkey-crypto.mjs";
const names=Object.freeze({
 security_passkey_challenges:"table",security_passkey_credentials:"table",security_passkey_challenges_expiry:"index",security_passkey_credential_delete_revoke:"trigger",
 security_passkey_challenge_insert_guard:"trigger",security_passkey_challenge_update_guard:"trigger",security_passkey_credential_insert_guard:"trigger",security_passkey_credential_update_guard:"trigger"
});
const clock=()=>Math.floor(Date.now()/1000);
const hex64=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const validTime=v=>Number.isSafeInteger(v)&&v>0;
const accountValid=a=>a&&typeof a.id==="string"&&a.id.length>0&&a.id.length<=128&&["member","admin"].includes(a.role)&&typeof a.email==="string"&&a.email.length>0&&a.email.length<=254&&typeof a.password_hash==="string"&&a.password_hash.length>0&&a.password_hash.length<=512&&a.password_hash!=="linked-secondary-disabled-v1";
const accountArgs=a=>[a.id,a.role,a.email,a.password_hash];
const accountGuard="EXISTS(SELECT 1 FROM accounts a WHERE a.id=? AND a.role=? AND a.email=? AND a.password_hash=? AND a.status='active')";
const liveGuard="EXISTS(SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.account_id JOIN security_mfa_session_proofs p ON p.token_hash=s.token_hash AND p.account_id=s.account_id WHERE s.token_hash=? AND a.id=? AND a.role=? AND a.status='active' AND s.expires_at>? AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')) AND p.used=1 AND p.factor_account_id=a.id)";
const liveArgs=(s,t)=>[s.mailContextHash,s.id,s.role,t];
const one=r=>r?.success===true&&r.results?.length===1&&r.results[0]?.affected===1;
const snapshot=a=>passkeyHash(JSON.stringify(["poppoo-passkey-v1",...accountArgs(a)]));
const stepHash=()=>passkeyHash(passkeyChallenge());
const isChallenge=v=>{try{return passkeyBytes(v,32).length===32;}catch{return false;}};
const sessionValid=(s,a)=>s&&s.id===a.id&&s.role===a.role&&hex64(s.mailContextHash);
export const passkeyTestEnabled=env=>env.PORTAL_TEST_MODE==="true"&&env.PORTAL_PRODUCTION_ENABLED!=="true"&&env.PORTAL_MAINTENANCE!=="true"&&env.PORTAL_RECOVERY_ENABLED!=="true"&&env.POPPOO_SECURITY_PASSKEY_TEST_ENABLED==="true";
export async function passkeySchemaState(db){
 const r=await db.prepare("SELECT name,type FROM sqlite_master WHERE name GLOB 'security_passkey_*'").all();
 if(r?.success!==true||!Array.isArray(r.results))return "invalid";
 if(!r.results.length)return "absent";
 return r.results.length===Object.keys(names).length&&r.results.every(x=>Object.hasOwn(names,x.name)&&names[x.name]===x.type)?"ready":"invalid";
}
async function ready(env){
 if(!passkeyTestEnabled(env)||!mfaCryptoReady(env))return null;
 const rp=passkeyRp(env.SECURITY_PASSKEY_ORIGIN,env.SECURITY_PASSKEY_RP_ID);
 return rp&&await mfaSchemaState(env.DB)==="ready"&&await passkeySchemaState(env.DB)==="ready"?rp:null;
}
async function spendAttempt(db,accountId,purpose,t){
 const bucket=await passkeyHash("poppoo-passkey:"+purpose+":"+accountId);
 const v=await db.prepare("INSERT INTO login_limits(bucket_hash,attempts,window_until) VALUES (?,1,?) ON CONFLICT(bucket_hash) DO UPDATE SET attempts=CASE WHEN window_until<=? THEN 1 ELSE MIN(attempts+1,1000000) END,window_until=CASE WHEN window_until<=? THEN excluded.window_until ELSE window_until END RETURNING attempts,window_until").bind(bucket,t+900,t,t).first();
 return v&&Number.isSafeInteger(v.attempts)&&v.attempts>=1&&v.attempts<=5&&Number.isSafeInteger(v.window_until)&&v.window_until>t&&v.window_until<=t+900;
}
async function accountFactor(db,account){
 return db.prepare("SELECT f.factor_id FROM security_mfa_factors f JOIN accounts a ON a.id=f.account_id WHERE a.id=? AND a.role=? AND a.email=? AND a.password_hash=? AND a.status='active'").bind(...accountArgs(account)).first();
}
async function listCredentials(db,account,factor,rp,all=false){
 const query=all?"SELECT credential_id FROM security_passkey_credentials WHERE account_id=? AND factor_id=? ORDER BY credential_id LIMIT 6":"SELECT credential_id FROM security_passkey_credentials WHERE account_id=? AND factor_id=? AND origin=? AND rp_id=? ORDER BY credential_id LIMIT 6";
 const r=await db.prepare(query).bind(account.id,factor,...(all?[]:[rp.origin,rp.rpId])).all();
 return r?.success===true&&Array.isArray(r.results)&&r.results.length<=5?r.results.map(v=>v.credential_id):null;
}
function expected(rp,challenge,factorId){return {...rp,challenge,userHandle:passkeyUserHandle(factorId)};}
function insertChallenge(db,account,factor,rp,challengeHash,binding,snap,purpose,step,t){
 return db.prepare("INSERT INTO security_passkey_challenges(challenge_hash,account_id,factor_id,purpose,binding_hash,snapshot_hash,stepup_hash,origin,rp_id,issued_at,expires_at) SELECT ?,f.account_id,f.factor_id,?,?,?,?,?,?,?,? FROM security_mfa_factors f WHERE f.account_id=? AND f.factor_id=? AND "+accountGuard+" RETURNING 1 AS affected").bind(challengeHash,purpose,binding,snap,step,rp.origin,rp.rpId,t,t+120,account.id,factor,...accountArgs(account));
}
export async function beginPasskeyRegistration(env,session,account,mfaCode,t=clock()){
 if(!accountValid(account)||!sessionValid(session,account)||!validTime(t))return null;
 const rp=await ready(env);if(!rp)return null;
 const db=env.DB,factor=await accountFactor(db,account);
 if(!factor||!await db.prepare("SELECT 1 AS ok WHERE "+liveGuard).bind(...liveArgs(session,t)).first())return null;
 const all=await listCredentials(db,account,factor.factor_id,rp,true),credentials=await listCredentials(db,account,factor.factor_id,rp);
 if(!all||all.length>=5||!credentials||!await spendAttempt(db,account.id,"register",t))return null;
 // This is a separate, fresh factor check, not just a recently stolen session.
 // The disposable grant hash is random and never exposed to the browser.
 const step=await stepHash(),proof=await claimMfaAdmission(env,account,step,mfaCode,t);
 if(proof.status!=="verified"||!["totp","recovery"].includes(proof.method))return null;
 const challenge=passkeyChallenge(),challengeHash=await passkeyHash(challenge),snap=await snapshot(account);
 const options=passkeyRegistrationOptions(expected(rp,challenge,factor.factor_id),account.email,credentials);
 const results=await db.batch([
  insertChallenge(db,account,factor.factor_id,rp,challengeHash,session.mailContextHash,snap,"register",step,t),
  db.prepare("DELETE FROM security_mfa_session_proofs WHERE token_hash=? AND account_id=? AND used=0 RETURNING 1 AS affected").bind(step,account.id)
 ]);
 return results.length===2&&results.every(one)?options:null;
}
export async function beginPasskeyAssertion(env,account,browserHash,t=clock()){
 if(!accountValid(account)||!hex64(browserHash)||!validTime(t))return null;
 const rp=await ready(env);if(!rp)return null;
 const db=env.DB,factor=await accountFactor(db,account);if(!factor)return null;
 const credentials=await listCredentials(db,account,factor.factor_id,rp);
 if(!credentials?.length||!await spendAttempt(db,account.id,"assert",t))return null;
 const challenge=passkeyChallenge(),challengeHash=await passkeyHash(challenge),snap=await snapshot(account);
 const options=passkeyAssertionOptions(expected(rp,challenge,factor.factor_id),credentials);
 const r=await insertChallenge(db,account,factor.factor_id,rp,challengeHash,browserHash,snap,"assert",null,t).all();
 return one(r)?options:null;
}
async function claimChallenge(db,account,rp,challenge,binding,purpose,t,session=null){
 if(!isChallenge(challenge)||!hex64(binding))return null;
 const h=await passkeyHash(challenge),snap=await snapshot(account),op=await stepHash();
 const base="UPDATE security_passkey_challenges SET consumed_at=?,consume_nonce=? WHERE challenge_hash=? AND account_id=? AND purpose=? AND binding_hash=? AND snapshot_hash=? AND origin=? AND rp_id=? AND expires_at>? AND consumed_at IS NULL AND "+accountGuard;
 const stmt=db.prepare(base+(session?" AND "+liveGuard:"")+" RETURNING factor_id").bind(t,op,h,account.id,purpose,binding,snap,rp.origin,rp.rpId,t,...accountArgs(account),...(session?liveArgs(session,t):[]));
 const result=await stmt.all();
 return result?.success===true&&result.results?.length===1?{hash:h,op,factorId:result.results[0].factor_id}:null;
}
export async function finishPasskeyRegistration(env,session,account,challenge,response,t=clock()){
 if(!accountValid(account)||!sessionValid(session,account)||!validTime(t))return false;
 const rp=await ready(env);if(!rp)return false;
 const db=env.DB,claim=await claimChallenge(db,account,rp,challenge,session.mailContextHash,"register",t,session);
 if(!claim)return false;
 const verified=await verifyPasskeyRegistration(response,expected(rp,challenge,claim.factorId));
 if(!verified)return false;
 const {credentialId,x,y,signCount,backupEligible,backedUp}=verified;
 const bind=[credentialId,x,y,signCount,Number(backupEligible),Number(backedUp),t,claim.hash,claim.op,account.id,claim.factorId,...accountArgs(account),...liveArgs(session,t)];
 const insert=db.prepare("INSERT INTO security_passkey_credentials(credential_id,account_id,factor_id,registration_challenge_hash,origin,rp_id,key_x,key_y,sign_count,backup_eligible,backed_up,created_at) SELECT ?,c.account_id,c.factor_id,c.challenge_hash,c.origin,c.rp_id,?,?,?,?,?,? FROM security_passkey_challenges c WHERE c.challenge_hash=? AND c.consume_nonce=? AND c.purpose='register' AND c.account_id=? AND c.factor_id=? AND "+accountGuard+" AND "+liveGuard+" RETURNING 1 AS affected").bind(...bind);
 // A newly registered credential is a material security change. All canonical
 // and active linked sessions are removed atomically with successful insertion.
 const revoke=db.prepare("DELETE FROM sessions WHERE (account_id=? OR account_id IN(SELECT member_id FROM account_links_active WHERE admin_id=?)) AND EXISTS(SELECT 1 FROM security_passkey_credentials k WHERE k.account_id=? AND k.factor_id=? AND k.credential_id=? AND k.registration_challenge_hash=?)").bind(account.id,account.id,account.id,claim.factorId,credentialId,claim.hash);
 const results=await db.batch([insert,revoke]);
 return results.length===2&&one(results[0])&&results[1]?.success===true;
}
export async function finishPasskeyAssertion(env,account,browserHash,challenge,response,tokenHash,t=clock()){
 if(!accountValid(account)||!hex64(browserHash)||!hex64(tokenHash)||!validTime(t))return {status:"denied"};
 const rp=await ready(env);if(!rp)return {status:"denied"};
 const db=env.DB,claim=await claimChallenge(db,account,rp,challenge,browserHash,"assert",t);
 if(!claim)return {status:"denied"};
 const rawId=response?.rawId;if(typeof rawId!=="string"||rawId.length>1364)return {status:"denied"};
 const row=await db.prepare("SELECT credential_id,key_x,key_y,sign_count,backup_eligible,revision FROM security_passkey_credentials WHERE credential_id=? AND account_id=? AND factor_id=? AND origin=? AND rp_id=?").bind(rawId,account.id,claim.factorId,rp.origin,rp.rpId).first();
 if(!row||!Number.isSafeInteger(row.revision)||row.revision<1||row.revision>=Number.MAX_SAFE_INTEGER||![0,1].includes(row.backup_eligible))return {status:"denied"};
 const verified=await verifyPasskeyAssertion(response,expected(rp,challenge,claim.factorId),{credentialId:row.credential_id,x:row.key_x,y:row.key_y,signCount:row.sign_count,backupEligible:row.backup_eligible===1});
 if(!verified)return {status:"denied"};
 const update=db.prepare("UPDATE security_passkey_credentials SET sign_count=?,backed_up=?,revision=revision+1,last_used_at=?,last_nonce=? WHERE credential_id=? AND account_id=? AND factor_id=? AND revision=? AND sign_count=? AND "+accountGuard+" RETURNING 1 AS affected").bind(verified.signCount,Number(verified.backedUp),t,claim.op,rawId,account.id,claim.factorId,row.revision,row.sign_count,...accountArgs(account));
 const grant=db.prepare("INSERT INTO security_mfa_session_proofs(token_hash,account_id,factor_account_id,factor_id,method,verified_at,issued_at,admit_until,used) SELECT ?,k.account_id,k.account_id,k.factor_id,'passkey',?,?,?,0 FROM security_passkey_credentials k JOIN security_passkey_challenges c ON c.consume_nonce=k.last_nonce AND c.account_id=k.account_id AND c.factor_id=k.factor_id WHERE k.credential_id=? AND k.account_id=? AND k.factor_id=? AND k.revision=? AND k.sign_count=? AND k.last_nonce=? AND c.challenge_hash=? AND c.purpose='assert' AND c.fulfilled_at=k.last_used_at AND c.expires_at>? AND "+accountGuard+" RETURNING 1 AS affected").bind(tokenHash,t,t,t+60,rawId,account.id,claim.factorId,row.revision+1,verified.signCount,claim.op,claim.hash,t,...accountArgs(account));
 const results=await db.batch([update,grant]);
 return results.length===2&&results.every(one)?{status:"verified",method:"passkey"}:{status:"denied"};
}
export async function clearExpiredPasskeyChallenges(db,t=clock()){
 if(!validTime(t))throw Error("Invalid passkey time");
 return db.prepare("DELETE FROM security_passkey_challenges WHERE expires_at<=?").bind(t).run();
}
