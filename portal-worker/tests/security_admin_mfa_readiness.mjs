import test from "node:test";
import assert from "node:assert/strict";
import {httpFixture,password,tokenFrom} from "./security_passkey_http_fixture.mjs";
import {adminMfaReadiness} from "../security-admin-mfa-readiness.mjs";
test("readiness identifies unprotected administrators without leaking identifiers; enrollment is not enforcement approval",async t=>{
 const f=await httpFixture();t.after(f.close);
 const token=tokenFrom(await f.post("/login",{email:"system@example.invalid",password}));assert.ok(token);
 let state=await adminMfaReadiness(f.env);
 assert.equal(state.total,1);assert.equal(state.enrolled,0);assert.equal(state.unproved,1);assert.equal(state.enrollmentReady,false);
 assert.ok(!JSON.stringify(state).includes("system@example.invalid")&&!JSON.stringify(state).includes(token));
 await f.enrollAdmin();
 state=await adminMfaReadiness(f.env);
 assert.equal(state.total,1);assert.equal(state.enrolled,1);assert.equal(state.recoveryReady,1);assert.equal(state.systemReady,1);assert.equal(state.unproved,0);assert.equal(state.enrollmentReady,true);assert.equal(state.enforcementReady,false);
 const noKey={...f.env,SECURITY_MFA_MASTER_KEY:""};
 assert.equal((await adminMfaReadiness(noKey)).enrollmentReady,false);
 f.sql.prepare("INSERT INTO accounts(id,role,email,status,password_hash) VALUES('new-operator','admin','new-operator@example.invalid','active',?)").run(f.account.password_hash);
 f.sql.exec("INSERT INTO administrator_authority(account_id,level,display_name) VALUES('new-operator','operations','Fixture new operator')");
 state=await adminMfaReadiness(f.env);assert.equal(state.total,2);assert.equal(state.enrollmentReady,false);
 // This isolated legacy link has no canonical factor, so its member-mode
 // session must be counted as unproved even though the role is member.
 f.sql.prepare("INSERT INTO account_link_requests(id,admin_id,member_id,approved_by,actor_id,expires_at) VALUES('readiness-link','new-operator','ordinary','system','system',?)").run(Math.floor(Date.now()/1000)+600);
 f.sql.exec("INSERT INTO account_links(id,admin_id,member_id,request_revision) VALUES('readiness-link','new-operator','ordinary',1)");
 const linkedEnv={...f.env,PORTAL_TEST_MODE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_ACCOUNT_LINK_ENABLED:"true",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"true"};
 const op=tokenFrom(await f.post("/login",{email:"new-operator@example.invalid",password},{env:linkedEnv}));assert.ok(op);
 const switched=await f.post("/account/switch",{target:"member",revision:"1"},{env:linkedEnv,token:op});assert.equal(switched.status,303);assert.ok(tokenFrom(switched));
 state=await adminMfaReadiness(f.env);assert.equal(state.unproved,1);assert.equal(state.enrollmentReady,false);
});
test("system monitor exposes only aggregate status and rejects ordinary users and anonymous access",async t=>{
 const f=await httpFixture();t.after(f.close);
 const admin=await f.enrollAdmin(),env={...f.env,PORTAL_TEST_MODE:"false",PORTAL_PRODUCTION_ENABLED:"true"};
 let r=await f.get("/admin/system-monitor",{token:admin.token,env});
 assert.equal(r.status,200);const html=await r.text();assert.match(html,/管理者MFA登録/);assert.match(html,/1\/1名/);assert.match(html,/必須化を許可する判定ではありません/);
 r=await f.get("/admin/system-monitor",{token:f.ordinaryToken,env});assert.equal(r.status,403);
 r=await f.get("/admin/system-monitor",{env});assert.notEqual(r.status,200);
 r=await f.get("/health",{env});const health=await r.text();assert.ok(!health.includes("recoveryReady")&&!health.includes("unproved"));
});
