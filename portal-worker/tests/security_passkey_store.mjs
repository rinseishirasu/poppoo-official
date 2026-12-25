// Full actual migration chain + isolated SQLite + genuine P-256 signing fixture.
// No network, production credentials or browser/device registration.
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {createHash,timingSafeEqual} from "node:crypto";
import {beginMfaEnrollment,confirmMfaEnrollment,claimMfaAdmission,mfaSchemaState,prepareMfaModeTransfer} from "../security-mfa-store.mjs";
import {totpCode} from "../security-mfa-crypto.mjs";
import {passkeySchemaState,beginPasskeyRegistration,finishPasskeyRegistration,beginPasskeyAssertion,finishPasskeyAssertion,clearExpiredPasskeyChallenges} from "../security-passkey-store.mjs";
import {passkeyHash,passkeyUserHandle} from "../security-passkey-crypto.mjs";
import {classifyReviewedMigration} from "../../scripts/db-release-plan.mjs";
import {passkeyFixture} from "./security_passkey_fixture.mjs";
if(!crypto.subtle.timingSafeEqual)crypto.subtle.timingSafeEqual=(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b));
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),names=readdirSync(new URL("migrations/",root)).filter(n=>/^\d{4}_.*\.sql$/.test(n)).sort();
const time=()=>Math.floor(Date.now()/1000),hash=v=>createHash("sha256").update(v).digest("hex");
const account={id:"primary",role:"admin",email:"primary@example.invalid",password_hash:"primary-fixture"};
const other={id:"other",role:"member",email:"other@example.invalid",password_hash:"other-fixture"};
const credentials={PASSWORD_PEPPER:"f1e2d3c4b5a69788".repeat(4),SECURITY_MFA_MASTER_KEY:"0123456789abcdef".repeat(4),SECURITY_PASSKEY_ORIGIN:"https://portal.example.invalid",SECURITY_PASSKEY_RP_ID:"portal.example.invalid",PORTAL_TEST_MODE:"true",POPPOO_SECURITY_PASSKEY_TEST_ENABLED:"true"};
async function fixture(ctx,version=122){
 const sql=new DatabaseSync(":memory:");ctx.after(()=>sql.close());
 sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
 for(const n of names.filter(n=>Number(n.slice(0,4))>=10&&Number(n.slice(0,4))<=version))sql.exec(read("migrations/"+n));
 const stmt=(query,params=[])=>({bind:(...p)=>stmt(query,p),all:async()=>({success:true,results:sql.prepare(query).all(...params)}),first:async()=>sql.prepare(query).get(...params)??null,run:async()=>({success:true,meta:{changes:Number(sql.prepare(query).run(...params).changes)}})});
 const db={prepare:q=>stmt(q),batch:async xs=>{sql.exec("BEGIN");try{const out=[];for(const x of xs)out.push(await x.all());sql.exec("COMMIT");return out;}catch(e){sql.exec("ROLLBACK");throw e;}}};
 const env={DB:db,...credentials};
 const addAccount=(a,member=null)=>sql.prepare("INSERT INTO accounts(id,role,email,password_hash,status,member_id) VALUES(?,?,?,?,'active',?)").run(a.id,a.role,a.email,a.password_hash,member);
 addAccount({id:"system",role:"admin",email:"system@example.invalid",password_hash:"system-fixture"});addAccount(account);addAccount({id:"secondary",role:"member",email:"secondary@example.invalid",password_hash:"secondary-fixture"},"linked-member");addAccount(other,"other-member");
 sql.exec("INSERT INTO administrator_authority(account_id,level,display_name) VALUES('primary','operations','Fixture primary')");
 sql.prepare("INSERT INTO account_link_requests(id,admin_id,member_id,approved_by,actor_id,expires_at) VALUES('fixture-link','primary','secondary','system','system',?)").run(time()+600);
 sql.exec("INSERT INTO account_links(id,admin_id,member_id,request_revision) VALUES('fixture-link','primary','secondary',1)");
 const add=(id,tokenHash,expires=time()+1800)=>sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(tokenHash,id,expires);
 const count=(table,where="1")=>sql.prepare("SELECT count(*) n FROM "+table+" WHERE "+where).get().n;
 const getFactor=a=>sql.prepare("SELECT * FROM security_mfa_factors WHERE account_id=?").get(a.id);
 const enroll=async a=>{
  const t=time(),initial=hash("enroll-"+a.id);add(a.id,initial);
  const principal={id:a.id,role:a.role,mailContextHash:initial};
  const e=await beginMfaEnrollment(env,principal,a.password_hash,t);assert.ok(e);
  const r=await confirmMfaEnrollment(env,principal,e.enrollmentId,await totpCode(e.secret,t-30),t);assert.ok(r);
  const h=hash("verified-"+a.id);
  assert.deepEqual(await claimMfaAdmission(env,a,h,r.recoveryCodes[0],t),{status:"verified",method:"recovery"});
  add(a.id,h);
  return {...e,...r,session:{id:a.id,role:a.role,mailContextHash:h},factor:getFactor(a)};
 };
 const prove=async(a,recovery,token)=>{const h=hash(token);assert.deepEqual(await claimMfaAdmission(env,a,h,recovery,time()),{status:"verified",method:"recovery"});add(a.id,h);return {id:a.id,role:a.role,mailContextHash:h};};
 const register=async(a,enrollment,o)=>{
  const {session,recoveryCodes,factor}=enrollment,options=await beginPasskeyRegistration(env,session,a,recoveryCodes[1]);assert.ok(options);assert.equal(options.user.id,passkeyUserHandle(factor.factor_id));
  const expected=o.makeExpected(options.challenge,factor.factor_id);
  assert.equal(await finishPasskeyRegistration(env,session,a,options.challenge,await o.registration(expected)),true);
  return {options,expected};
 };
 return {sql,db,env,add,count,enroll,getFactor,prove,register};
}
test("passkey migrations are pinned, additive; absent and partial schema detected, MFA unaffected",async ctx=>{
 const f=await fixture(ctx,120);
 assert.equal(await mfaSchemaState(f.db),"ready");assert.equal(await passkeySchemaState(f.db),"absent");
 for(const [i,name] of ["0121_security_passkey_state.sql","0122_security_passkey_integrity.sql"].entries()){
  const path="portal-worker/migrations/"+name,sql=read("migrations/"+name),m={name,path,version:Number(name.slice(0,4)),sql};
  assert.equal(classifyReviewedMigration(m).length,4);assert.throws(()=>classifyReviewedMigration({...m,sql:sql+"\n"}),/DB_LIVE_MIGRATION_PIN_CHANGED/);
  f.sql.exec(sql);assert.equal(await passkeySchemaState(f.db),i===0?"invalid":"ready");assert.equal(await mfaSchemaState(f.db),"ready");
 }
 assert.equal(f.sql.prepare("PRAGMA foreign_key_check").all().length,0);
});
test("registration requires fresh existing factor and live canonical session; production stays disabled",async ctx=>{
 const f=await fixture(ctx),a=await f.enroll(account),o=await passkeyFixture();
 assert.equal(await beginPasskeyRegistration({...f.env,PORTAL_PRODUCTION_ENABLED:"true"},a.session,account,a.recoveryCodes[1]),null);
 assert.equal(await beginPasskeyRegistration({...f.env,POPPOO_SECURITY_PASSKEY_TEST_ENABLED:"false"},a.session,account,a.recoveryCodes[1]),null);
 assert.equal(await beginPasskeyRegistration(f.env,{...a.session,mailContextHash:hash("wrong")},account,a.recoveryCodes[1]),null);
 assert.equal(await beginPasskeyRegistration(f.env,a.session,{...account,password_hash:"wrong"},a.recoveryCodes[1]),null);
 assert.equal(await beginPasskeyRegistration(f.env,a.session,account,a.recoveryCodes[0]),null);
 assert.equal(f.count("security_passkey_challenges"),0);
 const {options}=await f.register(account,a,o);
 assert.equal(f.count("security_passkey_credentials"),1);assert.equal(f.count("sessions","account_id='primary'"),0);
 assert.equal(f.count("security_mfa_session_proofs","account_id='primary'"),0);
 assert.equal(f.count("security_mfa_recovery_codes","account_id='primary' AND consumed_at IS NOT NULL"),2);
 assert.equal(await finishPasskeyRegistration(f.env,a.session,account,options.challenge,await o.registration(o.makeExpected(options.challenge,a.factor.factor_id))),false);
 assert.equal(f.count("security_passkey_credentials"),1);
});
test("assertion challenges are bound to credential snapshot, account, browser, RP and consumed once; proof admits only one session",async ctx=>{
 const f=await fixture(ctx),a=await f.enroll(account),o=await passkeyFixture();await f.register(account,a,o);
 const b=hash("browser"),token=hash("session"),opts=await beginPasskeyAssertion(f.env,account,b);
 assert.ok(opts);assert.deepEqual(opts.allowCredentials,[{type:"public-key",id:o.credential.credentialId}]);
 const e=o.makeExpected(opts.challenge,a.factor.factor_id),signed=await o.assertion(e);
 assert.deepEqual(await finishPasskeyAssertion(f.env,account,hash("other-browser"),opts.challenge,signed,token),{status:"denied"});
 assert.deepEqual(await finishPasskeyAssertion(f.env,{...account,password_hash:"wrong"},b,opts.challenge,signed,token),{status:"denied"});
 assert.deepEqual(await finishPasskeyAssertion(f.env,other,b,opts.challenge,signed,token),{status:"denied"});
 assert.throws(()=>f.add(account.id,token),/MFA session proof required/);
 assert.deepEqual(await finishPasskeyAssertion(f.env,account,b,opts.challenge,signed,token),{status:"verified",method:"passkey"});
 assert.throws(()=>f.add(other.id,token),/MFA session proof required/);
 f.add(account.id,token);
 const p=f.sql.prepare("SELECT method,used,verified_at FROM security_mfa_session_proofs WHERE token_hash=?").get(token);
 assert.equal(p.method,"passkey");assert.equal(p.used,1);
 assert.deepEqual(await finishPasskeyAssertion(f.env,account,b,opts.challenge,signed,hash("replay")),{status:"denied"});
 const row=f.sql.prepare("SELECT revision,sign_count FROM security_passkey_credentials").get();assert.equal(row.revision,2);assert.equal(row.sign_count,1);
 const second=await beginPasskeyAssertion(f.env,account,b);assert.ok(second);
 const e2=o.makeExpected(second.challenge,a.factor.factor_id);
 assert.deepEqual(await finishPasskeyAssertion(f.env,account,b,second.challenge,await o.assertion(e2,{count:1}),hash("counter-replay")),{status:"denied"});
 assert.deepEqual(await finishPasskeyAssertion(f.env,account,b,second.challenge,await o.assertion(e2,{count:2}),hash("same-challenge")),{status:"denied"});
 const oldChallenge=f.sql.prepare("SELECT consume_nonce,fulfilled_at FROM security_passkey_challenges WHERE challenge_hash=?").get(await passkeyHash(opts.challenge));
 assert.ok(oldChallenge.fulfilled_at!==null);
 const third=await beginPasskeyAssertion(f.env,account,b),e3=o.makeExpected(third.challenge,a.factor.factor_id);
 assert.deepEqual(await finishPasskeyAssertion(f.env,account,b,third.challenge,await o.assertion(e3,{count:2}),hash("new-proof")),{status:"verified",method:"passkey"});
 assert.throws(()=>f.sql.prepare("UPDATE security_passkey_credentials SET revision=revision+1,sign_count=sign_count+1,last_nonce=?,last_used_at=?").run(oldChallenge.consume_nonce,time()),/Passkey credential mutation/);
});
test("linked account mode transfer keeps passkey proof and fixed assurance expiry; deleting credential revokes sessions",async ctx=>{
 const f=await fixture(ctx),a=await f.enroll(account),o=await passkeyFixture();await f.register(account,a,o);
 const b=hash("browser"),opts=await beginPasskeyAssertion(f.env,account,b),token=hash("passkey-admin"),now=time(),expiry=now+1200;
 const signed=await o.assertion(o.makeExpected(opts.challenge,a.factor.factor_id));
 assert.deepEqual(await finishPasskeyAssertion(f.env,account,b,opts.challenge,signed,token,now),{status:"verified",method:"passkey"});f.add("primary",token,expiry);
 const linked=hash("linked-mode"),transfer=await prepareMfaModeTransfer(f.env,"primary",token,"secondary",linked,now,expiry);
 assert.equal(transfer.expiresAt,expiry);
 const db=f.db,grant=db.prepare("INSERT INTO account_link_session_grants(token_hash,link_id,link_revision,source_hash,expires_at) VALUES(?,'fixture-link',1,?,?)").bind(linked,token,expiry);
 await db.batch([...transfer.statements,grant,db.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,'secondary',?)").bind(linked,expiry)]);
 assert.equal(f.sql.prepare("SELECT method FROM security_mfa_session_proofs WHERE token_hash=?").get(linked).method,"passkey");
 f.sql.exec("DELETE FROM security_passkey_credentials");
 assert.equal(f.count("sessions","account_id IN('primary','secondary')"),0);assert.equal(f.count("security_mfa_factors","account_id='primary'"),1);
});
test("expired challenge fails, invalid credential mutations rejected and consumed challenge cannot be reopened",async ctx=>{
 const f=await fixture(ctx),a=await f.enroll(account),o=await passkeyFixture();await f.register(account,a,o);
 const b=hash("browser"),opt=await beginPasskeyAssertion(f.env,account,b),e=o.makeExpected(opt.challenge,a.factor.factor_id);
 assert.deepEqual(await finishPasskeyAssertion(f.env,account,b,opt.challenge,await o.assertion(e),hash("late"),time()+121),{status:"denied"});
 assert.throws(()=>f.sql.exec("UPDATE security_passkey_credentials SET key_x=key_y"),/Passkey credential mutation/);
 assert.throws(()=>f.sql.exec("UPDATE security_passkey_challenges SET expires_at=expires_at+120"),/Passkey challenge mutation/);
 const next=await beginPasskeyAssertion(f.env,account,b),h=hash("bad"),challengeHash=await passkeyHash(next.challenge);
 assert.deepEqual(await finishPasskeyAssertion(f.env,account,b,next.challenge,await o.assertion(o.makeExpected(next.challenge,a.factor.factor_id),{flags:9}),h),{status:"denied"});
 assert.equal(f.sql.prepare("SELECT consumed_at IS NOT NULL AS used FROM security_passkey_challenges WHERE challenge_hash=?").get(challengeHash).used,1);
 assert.throws(()=>f.sql.prepare("UPDATE security_passkey_challenges SET consumed_at=NULL,consume_nonce=NULL WHERE challenge_hash=?").run(challengeHash),/Passkey challenge mutation/);
 await clearExpiredPasskeyChallenges(f.db,time()+121);assert.equal(f.count("security_passkey_challenges"),0);assert.equal(f.count("security_passkey_credentials"),1);
});
test("passkey challenge attempt limit is canonical-account scoped; unused TOTP recovery remains available",async ctx=>{
 const f=await fixture(ctx),a=await f.enroll(account),o=await passkeyFixture();await f.register(account,a,o);
 for(let i=0;i<5;i++)assert.ok(await beginPasskeyAssertion(f.env,account,hash("browser-"+i)));
 assert.equal(await beginPasskeyAssertion(f.env,account,hash("sixth-browser")),null);
 assert.equal(await beginPasskeyAssertion(f.env,other,hash("other")),null);
 assert.deepEqual(await claimMfaAdmission(f.env,account,hash("recovery"),a.recoveryCodes[2]),{status:"verified",method:"recovery"});
});

test("duplicate session proof rolls back credential advancement; a claimed challenge cannot be retried",async ctx=>{
 const f=await fixture(ctx),a=await f.enroll(account),o=await passkeyFixture();await f.register(account,a,o);
 const b=hash("browser"),opts=await beginPasskeyAssertion(f.env,account,b),e=o.makeExpected(opts.challenge,a.factor.factor_id),token=hash("duplicate-proof");
 assert.deepEqual(await claimMfaAdmission(f.env,account,token,a.recoveryCodes[2]),{status:"verified",method:"recovery"});
 await assert.rejects(finishPasskeyAssertion(f.env,account,b,opts.challenge,await o.assertion(e),token),/UNIQUE/);
 const row=f.sql.prepare("SELECT revision,sign_count FROM security_passkey_credentials").get();
 assert.equal(row.revision,1);assert.equal(row.sign_count,0);
 const c=f.sql.prepare("SELECT consumed_at,fulfilled_at FROM security_passkey_challenges WHERE challenge_hash=?").get(await passkeyHash(opts.challenge));
 assert.ok(c.consumed_at!==null);assert.equal(c.fulfilled_at,null);
 assert.deepEqual(await finishPasskeyAssertion(f.env,account,b,opts.challenge,await o.assertion(e),hash("new-token")),{status:"denied"});
});
