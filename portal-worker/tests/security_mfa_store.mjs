import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {timingSafeEqual,createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {mfaSchemaState,beginMfaEnrollment,confirmMfaEnrollment,claimMfaAdmission,transferMfaProofStatement,clearExpiredMfaState} from "../security-mfa-store.mjs";
import {totpCode} from "../security-mfa-crypto.mjs";
import {classifyReviewedMigration} from "../../scripts/db-release-plan.mjs";
if(!crypto.subtle.timingSafeEqual)crypto.subtle.timingSafeEqual=(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b));
const credentials={SECURITY_MFA_MASTER_KEY:"0123456789abcdef".repeat(4),PASSWORD_PEPPER:"f1e2d3c4b5a69788".repeat(4)};
const names=["0117_security_mfa_state.sql","0118_security_mfa_admission.sql","0119_security_mfa_revocation.sql","0120_security_mfa_integrity.sql"];
const migrations=names.map(name=>({name,sql:readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8")}));
const token=s=>createHash("sha256").update(s).digest("hex");
const account={id:"a",role:"admin",email:"a@example.invalid",password_hash:"a-fixture"};
const member={id:"m",role:"member",email:"m@example.invalid",password_hash:"m-fixture"};
const admin={id:"a",role:"admin",mailContextHash:token("a")};
const principal={id:"m",role:"member",mailContextHash:token("m")};
const linked={id:"l",role:"member",mailContextHash:token("l")};
function fixture(ctx,{migrate=true}={}){
 const sql=new DatabaseSync(":memory:");ctx.after(()=>sql.close());
 sql.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE accounts(id TEXT PRIMARY KEY,role TEXT NOT NULL,email TEXT NOT NULL,password_hash TEXT NOT NULL,status TEXT NOT NULL);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE account_links(admin_id TEXT NOT NULL,member_id TEXT NOT NULL,state TEXT NOT NULL,PRIMARY KEY(admin_id,member_id));
 CREATE VIEW account_links_active AS SELECT l.admin_id,l.member_id FROM account_links l JOIN accounts a ON a.id=l.admin_id JOIN accounts m ON m.id=l.member_id WHERE l.state='active' AND a.role='admin' AND a.status='active' AND m.role='member' AND m.status='active' AND m.password_hash='linked-secondary-disabled-v1';
 CREATE TABLE login_limits(bucket_hash TEXT PRIMARY KEY,attempts INTEGER,window_until INTEGER);
 INSERT INTO accounts VALUES('a','admin','a@example.invalid','a-fixture','active'),('l','member','l@example.invalid','linked-secondary-disabled-v1','active'),('m','member','m@example.invalid','m-fixture','active'),('u','admin','u@example.invalid','u-fixture','active');
 INSERT INTO account_links VALUES('a','l','active');`);
 const t=Math.floor(Date.now()/1000);
 const add=(id,hash,expires=t+600)=>sql.prepare("INSERT INTO sessions VALUES(?,?,?,datetime('now'))").run(hash,id,expires);
 for(const [id,key] of [["a","a"],["a","a-other"],["l","l"],["m","m"],["u","u"]])add(id,token(key));
 const statement=(query,params=[])=>({bind:(...p)=>statement(query,p),all:async()=>({success:true,results:sql.prepare(query).all(...params)}),first:async()=>sql.prepare(query).get(...params)});
 const db={prepare:q=>statement(q),batch:async statements=>{
  sql.exec("BEGIN");try{const r=[];for(const s of statements)r.push(await s.all());sql.exec("COMMIT");return r;}catch(e){sql.exec("ROLLBACK");throw e;}
 }};
 if(migrate)for(const m of migrations)sql.exec(m.sql);
 const count=(table,where="1")=>sql.prepare("SELECT count(*) n FROM "+table+" WHERE "+where).get().n;
 const env={DB:db,...credentials};
 return {sql,db,t,env,add,count};
}
async function activate(f,s=admin,a=account){
 const p=await beginMfaEnrollment(f.env,s,a.password_hash,f.t);assert.ok(p);
 const done=await confirmMfaEnrollment(f.env,s,p.enrollmentId,await totpCode(p.secret,f.t-30),f.t);assert.ok(done);
 return {...p,...done};
}
test("reviewed schema is absent or complete; each partial stage detected and dormant existing sessions preserved",async ctx=>{
 const f=fixture(ctx,{migrate:false});assert.equal(await mfaSchemaState(f.db),"absent");
 for(const [i,m] of migrations.entries()){
  const sha=createHash("sha1").update("blob "+Buffer.byteLength(m.sql)+"\0").update(m.sql).digest("hex");
  const entry={name:m.name,version:Number(m.name.slice(0,4)),path:"portal-worker/migrations/"+m.name,content:m.sql,sql:m.sql,sha};
  assert.equal(classifyReviewedMigration(entry).length,4);
  assert.throws(()=>classifyReviewedMigration({...entry,sql:m.sql+"\n"}),/DB_LIVE_MIGRATION_PIN_CHANGED/);
  f.sql.exec(m.sql);assert.equal(await mfaSchemaState(f.db),i===3?"ready":"invalid");
 }
 assert.equal(f.count("sessions"),5);f.add("m",token("m-new"));assert.equal(f.count("sessions"),6);
});
test("enrollment bound to primary live session and password hash, expires, max five attempts",async ctx=>{
 const f=fixture(ctx);
 assert.equal(await beginMfaEnrollment(f.env,admin,"wrong",f.t),null);
 assert.equal(await beginMfaEnrollment(f.env,linked,"linked-secondary-disabled-v1",f.t),null);
 assert.equal(await beginMfaEnrollment(f.env,{...admin,mailContextHash:token("m")},account.password_hash,f.t),null);
 const p=await beginMfaEnrollment(f.env,admin,account.password_hash,f.t);
 assert.equal(await confirmMfaEnrollment(f.env,principal,p.enrollmentId,"000000",f.t),null);
 const code=await totpCode(p.secret,f.t);
 const valid=await Promise.all([-30,0,30].map(d=>totpCode(p.secret,f.t+d)));
 const wrong=Array.from({length:10},(_,i)=>String(i).padStart(6,"0")).find(c=>!valid.includes(c));
 for(let i=0;i<5;i++)assert.equal(await confirmMfaEnrollment(f.env,admin,p.enrollmentId,wrong,f.t),null);
 assert.equal(await confirmMfaEnrollment(f.env,admin,p.enrollmentId,code,f.t),null);
 assert.equal(f.count("security_mfa_factors"),0);
 const fresh=await beginMfaEnrollment(f.env,admin,account.password_hash,f.t);
 assert.notEqual(fresh.enrollmentId,p.enrollmentId);
 assert.equal(await confirmMfaEnrollment(f.env,admin,fresh.enrollmentId,await totpCode(fresh.secret,f.t+600),f.t+600),null);
 await clearExpiredMfaState(f.db,f.t+600);
 assert.equal(f.count("security_mfa_enrollments"),0);
});
test("activation stores no plaintext and revokes only canonical and linked old sessions",async ctx=>{
 const f=fixture(ctx),p=await activate(f);
 assert.equal(f.count("sessions","account_id IN ('a','l')"),0);
 assert.equal(f.count("sessions"),2);
 assert.equal(f.count("security_mfa_enrollments"),0);
 assert.equal(p.recoveryCodes.length,8);assert.equal(new Set(p.recoveryCodes).size,8);
 const rows=f.sql.prepare("SELECT * FROM security_mfa_factors").all();
 assert.equal(rows.length,1);assert.ok(!JSON.stringify(rows).includes(p.secret));
 const digests=f.sql.prepare("SELECT * FROM security_mfa_recovery_codes").all();
 assert.equal(digests.length,8);for(const c of p.recoveryCodes)assert.ok(!JSON.stringify(digests).includes(c));
 for(const id of ["a","l"])assert.throws(()=>f.add(id,token("bypass-"+id)),/MFA session proof required/);
 assert.deepEqual(await claimMfaAdmission(f.env,member,token("ordinary"),"",f.t),{status:"not-required"});
});
test("one-time TOTP and recovery admission, proof scope, transfer and deletion",async ctx=>{
 const f=fixture(ctx),p=await activate(f),h=token("verified"),r=token("recovery"),mode=token("mode");
 const code=await totpCode(p.secret,f.t);
 assert.deepEqual(await claimMfaAdmission(f.env,account,h,code,f.t),{status:"verified",method:"totp"});
 assert.deepEqual(await claimMfaAdmission(f.env,account,token("replay"),code,f.t),{status:"denied"});
 assert.throws(()=>f.add("l",h),/MFA session proof required/);
 assert.throws(()=>f.add("m",h),/MFA session proof required/);
 f.add("a",h);
 assert.equal(f.sql.prepare("SELECT used FROM security_mfa_session_proofs WHERE token_hash=?").get(h).used,1);
 assert.throws(()=>f.sql.prepare("UPDATE sessions SET expires_at=expires_at+1 WHERE token_hash=?").run(h),/MFA sessions must rotate/);
 const transfer=await transferMfaProofStatement(f.db,"a",h,"l",mode,f.t).all();assert.equal(transfer.results.length,1);
 f.add("l",mode);assert.equal(f.sql.prepare("SELECT verified_at FROM security_mfa_session_proofs WHERE token_hash=?").get(mode).verified_at,f.t);
 assert.deepEqual(await claimMfaAdmission(f.env,account,r,p.recoveryCodes[0],f.t),{status:"verified",method:"recovery"});
 assert.deepEqual(await claimMfaAdmission(f.env,account,token("recovery-replay"),p.recoveryCodes[0],f.t),{status:"denied"});
 f.add("a",r);
 f.sql.prepare("DELETE FROM sessions WHERE token_hash=?").run(h);
 assert.equal(f.count("security_mfa_session_proofs","token_hash='"+h+"'"),0);
 assert.throws(()=>f.add("a",h),/MFA session proof required/);
 assert.equal(f.count("security_mfa_recovery_codes","consumed_at IS NOT NULL"),1);
 assert.throws(()=>f.sql.exec("UPDATE security_mfa_recovery_codes SET consumed_at=NULL,consume_nonce=NULL WHERE consumed_at IS NOT NULL"),/MFA recovery mutation/);
 assert.throws(()=>f.sql.exec("UPDATE security_mfa_factors SET last_step=last_step-1"),/MFA factor mutation/);
 assert.throws(()=>f.sql.exec("UPDATE security_mfa_session_proofs SET used=0 WHERE used=1"),/MFA proof mutation/);
 f.sql.exec("DELETE FROM security_mfa_factors WHERE account_id='a'");
 assert.equal(f.count("sessions","account_id IN ('a','l')"),0);assert.equal(f.count("security_mfa_session_proofs"),0);
});
test("MFA login attempts capped, wrong credential snapshots are refused, proof expires",async ctx=>{
 const f=fixture(ctx),p=await activate(f);
 assert.deepEqual(await claimMfaAdmission(f.env,{...account,password_hash:"wrong"},token("bad-snapshot"),p.recoveryCodes[0],f.t),{status:"denied"});
 const code=await totpCode(p.secret,f.t);
 const wrong=Array.from({length:10},(_,i)=>String(i).padStart(6,"0")).find(c=>c!==code);
 for(let i=0;i<5;i++)assert.deepEqual(await claimMfaAdmission(f.env,account,token("try"+i),"not-valid-code",f.t),{status:"denied"});
 assert.deepEqual(await claimMfaAdmission(f.env,account,token("too-many"),wrong,f.t),{status:"denied"});
 assert.deepEqual(await claimMfaAdmission(f.env,account,token("too-many-valid"),p.recoveryCodes[0],f.t),{status:"denied"});
 const h=token("expired-proof");assert.deepEqual(await claimMfaAdmission(f.env,account,h,p.recoveryCodes[0],f.t+901),{status:"verified",method:"recovery"});
 // A grant issued in the future is not valid against the database clock.
 assert.throws(()=>f.add("a",h),/MFA session proof required/);
 await clearExpiredMfaState(f.db,f.t+961);assert.equal(f.count("security_mfa_session_proofs"),0);
});
test("duplicate grant rolls back consumption; linking an enrolled account fails closed",async ctx=>{
 const f=fixture(ctx),p=await activate(f),h=token("existing-grant");
 assert.deepEqual(await claimMfaAdmission(f.env,account,h,p.recoveryCodes[0],f.t),{status:"verified",method:"recovery"});
 await assert.rejects(claimMfaAdmission(f.env,account,h,p.recoveryCodes[1],f.t),/UNIQUE/);
 assert.equal(f.count("security_mfa_recovery_codes","consumed_at IS NOT NULL"),1);
 assert.deepEqual(await claimMfaAdmission(f.env,account,token("new-grant"),p.recoveryCodes[1],f.t),{status:"verified",method:"recovery"});
 assert.throws(()=>f.sql.exec("INSERT INTO account_links VALUES('a','m','active')"),/MFA link enrollment review required/);
 f.sql.exec("UPDATE account_links SET state='blocked' WHERE admin_id='a'");
 assert.throws(()=>f.sql.exec("UPDATE account_links SET state='active' WHERE admin_id='a'"),/MFA link enrollment review required/);
});
