import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {httpFixture,password,tokenFrom,optionsFrom,hash} from "./security_passkey_http_fixture.mjs";
import {passkeyFixture} from "./security_passkey_fixture.mjs";
import {totpCode} from "../security-mfa-crypto.mjs";
import {mfaReplacementSchemaReady,mfaSchemaState} from "../security-mfa-store.mjs";
import {beginAdminMfaReplacement,confirmAdminMfaReplacement} from "../security-mfa-replacement.mjs";
import {classifyReviewedMigration} from "../../scripts/db-release-plan.mjs";
const envFor=f=>({...f.env,PORTAL_TEST_MODE:"false",PORTAL_PRODUCTION_ENABLED:"true",POPPOO_SECURITY_ADMIN_MFA_ENROLLMENT_ENABLED:"true",POPPOO_SECURITY_ADMIN_MFA_REQUIRED:"true",PORTAL_ACCOUNT_LINK_ENABLED:"true",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"true"});
const email="system@example.invalid",clock=()=>Math.floor(Date.now()/1000);
const start=(f,env,token,mfa,current=password)=>f.post("/account/mfa",{action:"replace-begin",current,mfa},{env,token});
const finish=(f,env,token,enrollment,code)=>f.post("/account/mfa",{action:"replace-confirm",enrollment,code,acknowledge:"yes"},{env,token});
async function pending(r){
 assert.equal(r.status,200); const html=await r.text();
 const secret=html.match(/id="mfa-replacement-key">([A-Z2-7]{32})<\/code>/)?.[1],id=html.match(/name="enrollment" value="([a-f0-9]{64})"/)?.[1];assert.ok(secret&&id);return {secret,id};
}
const factor=f=>f.sql.prepare("SELECT factor_id FROM security_mfa_factors WHERE account_id='system'").get().factor_id;
test("reviewed additive migration: pinned exact SQL, full and partial extension detection",async t=>{
 const name="0123_security_mfa_replacement.sql",sql=readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"),sha=createHash("sha1").update("blob "+Buffer.byteLength(sql)+"\0").update(sql).digest("hex");
 assert.equal(classifyReviewedMigration({name,version:123,path:"portal-worker/migrations/"+name,sql,sha}).length,4);
 assert.throws(()=>classifyReviewedMigration({name,version:123,path:"portal-worker/migrations/"+name,sql:sql+"\n",sha}),/PIN_CHANGED/);
 const f=await httpFixture();t.after(f.close);assert.equal(await mfaSchemaState(f.db),"ready");assert.equal(await mfaReplacementSchemaReady(f.db),true);
 f.sql.exec("DROP TRIGGER security_mfa_replacement_authorization_immutable");assert.equal(await mfaSchemaState(f.db),"invalid");assert.equal(await mfaReplacementSchemaReady(f.db),false);
});
test("replacement requires password plus existing factor; wrong new code keeps old factor; commit revokes sessions and old codes",async t=>{
 const f=await httpFixture();t.after(f.close);const env=envFor(f),a=await f.enrollAdmin(),old=factor(f);
 assert.match(await (await f.get("/account/mfa",{env,token:a.token})).text(),/認証アプリの再登録/);
 let r=await start(f,env,a.token,a.recoveryCodes[1],"wrong");assert.equal(r.status,401);
 r=await start(f,env,a.token,a.recoveryCodes[0]);assert.equal(r.status,401);
 const p=await pending(await start(f,env,a.token,a.recoveryCodes[1]));assert.equal(factor(f),old);assert.ok(await f.readSession(a.token));
 const valid=await Promise.all([-30,0,30].map(x=>totpCode(p.secret,clock()+x))),bad=Array.from({length:10},(_,i)=>String(i).padStart(6,"0")).find(x=>!valid.includes(x));
 r=await finish(f,env,a.token,p.id,bad);assert.equal(r.status,401);assert.equal(factor(f),old);
 assert.equal(f.count("security_mfa_replacement_authorizations"),1);
 assert.ok(!JSON.stringify(f.sql.prepare("SELECT * FROM security_mfa_enrollments WHERE account_id='system'").all()).includes(p.secret));
 r=await finish(f,env,a.token,p.id,await totpCode(p.secret,clock()-30));assert.equal(r.status,200);assert.equal(r.headers.get("Referrer-Policy"),"no-referrer");
 const html=await r.text(),codes=[...html.matchAll(/<code>((?:[A-F0-9]{4}-){7}[A-F0-9]{4})<\/code>/g)].map(x=>x[1]);assert.equal(codes.length,8);assert.notEqual(factor(f),old);
 assert.equal(await f.readSession(a.token),null);assert.equal(f.count("security_mfa_replacement_authorizations"),0);assert.equal(f.count("security_mfa_recovery_codes","account_id='system' AND consumed_at IS NULL"),8);
 assert.equal((await f.post("/login",{email,password,mfa:a.recoveryCodes[2]},{env})).status,401);
 // A new TOTP and a new recovery code independently work.
 r=await f.post("/login",{email,password,mfa:await totpCode(p.secret,clock())},{env});assert.equal(r.status,303);assert.ok(tokenFrom(r));
 r=await f.post("/login",{email,password,mfa:codes[0]},{env});assert.equal(r.status,303);assert.ok(tokenFrom(r));
 assert.ok(await f.readSession(f.ordinaryToken));
});
test("pending replacement expires, denies another session, and original factor remains usable",async t=>{
 const f=await httpFixture();t.after(f.close); const env=envFor(f),a=await f.enrollAdmin(),old=factor(f);
 const p=await pending(await start(f,env,a.token,a.recoveryCodes[1]));
 const other=tokenFrom(await f.post("/login",{email,password,mfa:a.recoveryCodes[2]},{env}));assert.ok(other);
 assert.equal((await finish(f,env,other,p.id,await totpCode(p.secret,clock()))).status,401);
 f.sql.exec("UPDATE security_mfa_enrollments SET expires_at=unixepoch() WHERE account_id='system'");
 assert.equal((await finish(f,env,a.token,p.id,await totpCode(p.secret,clock()))).status,401);
 assert.equal(factor(f),old);assert.ok(await f.readSession(a.token));assert.ok(await f.readSession(other));
});
test("concurrent confirmation replaces exactly once, no unproved factor or leftover authorization",async t=>{
 const f=await httpFixture();t.after(f.close);const env=envFor(f),a=await f.enrollAdmin(),account=f.sql.prepare("SELECT id,role,email,password_hash FROM accounts WHERE id='system'").get(),session={id:"system",role:"admin",mailContextHash:hash(a.token)};
 const p=await beginAdminMfaReplacement(env,session,account,a.recoveryCodes[1]);assert.ok(p);
 const code=await totpCode(p.secret,clock());
 const result=await Promise.all([confirmAdminMfaReplacement(env,session,account,p.enrollmentId,code),confirmAdminMfaReplacement(env,session,account,p.enrollmentId,code)]);
 assert.equal(result.filter(x=>x?.recoveryCodes?.length===8).length,1);assert.equal(f.count("security_mfa_recovery_codes","account_id='system' AND consumed_at IS NULL"),8);assert.equal(f.count("security_mfa_replacement_authorizations"),0);assert.equal(await f.readSession(a.token),null);
});
test("factor replacement invalidates registered passkeys and linked member sessions, no orphan references",async t=>{
 const f=await httpFixture();t.after(f.close);const env=envFor(f);
 f.sql.prepare("INSERT INTO accounts(id,role,email,status,password_hash) VALUES('approver','admin','approver@example.invalid','active',?)").run(f.account.password_hash);
 f.sql.exec("INSERT INTO administrator_authority(account_id,level,display_name) VALUES('approver','system','Fixture approver')");
 f.sql.prepare("INSERT INTO account_link_requests(id,admin_id,member_id,approved_by,actor_id,expires_at) VALUES('link-replacement','system','ordinary','approver','approver',?)").run(clock()+600);
 f.sql.exec("INSERT INTO account_links(id,admin_id,member_id,request_revision) VALUES('link-replacement','system','ordinary',1)");
 const a=await f.enrollAdmin();
 // Registered admin passkey in the explicit synthetic test environment.
 const o=await passkeyFixture(),old=factor(f);
 let r=await f.post("/account/passkey",{action:"begin",current:password,mfa:a.recoveryCodes[1]},{token:a.token});assert.equal(r.status,200);
 const options=optionsFrom(await r.text());
 r=await f.post("/account/passkey",{action:"finish",challenge:options.challenge,credential:JSON.stringify(await o.registration(o.makeExpected(options.challenge,old)))},{token:a.token});assert.equal(r.status,200);assert.equal(f.count("security_passkey_credentials","account_id='system'"),1);
 const source=tokenFrom(await f.post("/login",{email,password,mfa:a.recoveryCodes[2]},{env}));assert.ok(source);
 r=await f.post("/account/switch",{target:"member",revision:"1"},{env,token:source});assert.equal(r.status,303);
 const linked=tokenFrom(r);assert.ok(linked&&await f.readSession(linked));
 const token=tokenFrom(await f.post("/login",{email,password,mfa:a.recoveryCodes[3]},{env}));assert.ok(token);
 const p=await pending(await start(f,env,token,a.recoveryCodes[4]));
 r=await finish(f,env,token,p.id,await totpCode(p.secret,clock()));assert.equal(r.status,200);
 assert.equal(f.count("security_passkey_credentials","account_id='system'"),0);assert.equal(f.count("security_passkey_challenges","account_id='system'"),0);
 assert.equal(await f.readSession(linked),null);assert.equal(await f.readSession(token),null);assert.equal(f.count("account_links_active","admin_id='system'"),1);
 assert.equal(f.sql.prepare("PRAGMA foreign_key_check").all().length,0);
});

test("DB prevents unapproved replacement and rolls back the entire factor and session change if new recovery storage fails",async t=>{
 const f=await httpFixture();t.after(f.close);const env=envFor(f),a=await f.enrollAdmin(),old=factor(f);
 const p=await pending(await start(f,env,a.token,a.recoveryCodes[1]));
 // No approval marker means the original enrollment guard alone must not
 // authorize replacement, even when pending state and attempt look valid.
 const marker=f.sql.prepare("SELECT * FROM security_mfa_replacement_authorizations WHERE account_id='system'").get();
 f.sql.exec("DELETE FROM security_mfa_replacement_authorizations WHERE account_id='system'");
 f.sql.exec("UPDATE security_mfa_enrollments SET attempts=1 WHERE account_id='system'");
 assert.throws(()=>f.sql.prepare("INSERT OR REPLACE INTO security_mfa_factors(account_id,factor_id,enrollment_id,sealed_secret,last_step,consume_nonce,created_at) SELECT account_id,?,enrollment_id,sealed_secret,unixepoch()/30,NULL,unixepoch() FROM security_mfa_enrollments WHERE account_id='system'").run("e".repeat(64)),/replacement unavailable/);
 // The already consumed proof cannot mint an authorization again.
 assert.throws(()=>f.sql.prepare("INSERT INTO security_mfa_replacement_authorizations VALUES(?,?,?,?)").run(marker.account_id,marker.enrollment_id,marker.old_factor_id,marker.stepup_hash),/authorization unavailable/);
 assert.equal(factor(f),old);assert.ok(await f.readSession(a.token));
 const fresh=await pending(await start(f,env,a.token,a.recoveryCodes[2]));assert.notEqual(p.id,fresh.id);
 f.sql.exec("CREATE TRIGGER test_recovery_fail BEFORE INSERT ON security_mfa_recovery_codes WHEN NEW.account_id='system' BEGIN SELECT RAISE(ABORT,'test rollback'); END;");
 const r=await finish(f,env,a.token,fresh.id,await totpCode(fresh.secret,clock()));assert.equal(r.status,503);
 assert.equal(factor(f),old);assert.ok(await f.readSession(a.token));assert.equal(f.count("security_mfa_recovery_codes","account_id='system'"),8);
 assert.equal(f.sql.prepare("PRAGMA foreign_key_check").all().length,0);
});
