// Actual Worker routes, complete local migrations, no live account or service.
import test from "node:test";
import assert from "node:assert/strict";
import {httpFixture,email,password,tokenFrom} from "./security_passkey_http_fixture.mjs";
import {verifyPassword} from "../index.js";
const newPassword="Fixture-new-password-only-for-step-up";
async function fixture(t){
 const f=await httpFixture();t.after(f.close);
 return {...f,on:{...f.env,POPPOO_SECURITY_STEP_UP_ENABLED:"true"}};
}
const change={current:password,password:newPassword,confirm:newPassword};
const all={action:"all",current:password,confirm:"yes"};
test("an enrolled member must use a fresh factor to change a password; no hidden session admission",async t=>{
 const f=await fixture(t);
 const opts={env:f.on,token:f.token};
 let r=await f.get("/account",opts);assert.equal(r.status,200);assert.match(await r.text(),/name="mfa"/);
 r=await f.post("/account/password",change,opts);assert.equal(r.status,403);
 r=await f.post("/account/password",{...change,mfa:f.recoveryCodes[0]},opts);assert.equal(r.status,403);
 const duplicate=new URLSearchParams({...change,mfa:f.recoveryCodes[1]});duplicate.append("mfa",f.recoveryCodes[2]);
 r=await f.post("/account/password",duplicate,opts);assert.equal(r.status,403);
 r=await f.post("/account/password",{...change,current:"wrong",mfa:f.recoveryCodes[1]},opts);assert.equal(r.status,401);
 assert.equal(f.count("security_mfa_recovery_codes","consumed_at IS NOT NULL"),1);assert.ok(await f.readSession(f.token));
 r=await f.post("/account/password",{...change,mfa:f.recoveryCodes[1]},opts);assert.equal(r.status,303);
 assert.equal(await f.readSession(f.token),null);
 assert.equal(f.count("security_mfa_session_proofs","used=0"),0);
 const row=f.sql.prepare("SELECT password_hash FROM accounts WHERE id='member'").get();
 assert.ok(await verifyPassword(newPassword,row.password_hash,f.env));
 r=await f.post("/login",{email,password:newPassword,mfa:f.recoveryCodes[2]},{env:f.on});assert.equal(r.status,303);assert.equal(f.proof(tokenFrom(r)).method,"recovery");
});
test("all-session revocation confirms a new factor, ordinary unenrolled members retain password confirmation",async t=>{
 const f=await fixture(t);
 let r=await f.post("/account/sessions",all,{env:f.on,token:f.token});assert.equal(r.status,403);
 assert.ok(await f.readSession(f.token));
 r=await f.post("/account/sessions",{...all,mfa:f.recoveryCodes[1]},{env:f.on,token:f.token});assert.equal(r.status,303);assert.equal(await f.readSession(f.token),null);
 assert.equal(f.count("security_mfa_session_proofs","used=0"),0);
 r=await f.post("/account/password",change,{env:f.on,token:f.ordinaryToken});assert.equal(r.status,303);
});
test("admin management requires factor when enabled; correct fresh proof issues invite, replay cannot",async t=>{
 const f=await fixture(t),admin=await f.enrollAdmin();
 const env={...f.on,PORTAL_TEST_MODE:"false",PORTAL_PRODUCTION_ENABLED:"true"},opts={env,token:admin.token};
 const fields={action:"issue",display_name:"Fixture new admin",email:"new-administrator@example.invalid",level:"operations",current:password,confirm:"yes"};
 let r=await f.get("/admin/administrators",opts);assert.equal(r.status,200);assert.match(await r.text(),/name="mfa"/);
 r=await f.post("/admin/administrators",fields,opts);assert.equal(r.status,403);
 assert.equal(f.count("accounts","email='new-administrator@example.invalid'"),0);
 r=await f.post("/admin/administrators",{...fields,mfa:admin.recoveryCodes[1]},opts);assert.equal(r.status,200);
 assert.equal(f.count("accounts","email='new-administrator@example.invalid' AND status='invited'"),1);
 r=await f.post("/admin/administrators",{...fields,email:"second-administrator@example.invalid",mfa:admin.recoveryCodes[1]},opts);assert.equal(r.status,403);
 assert.equal(f.count("accounts","email='second-administrator@example.invalid'"),0);
 assert.equal(f.count("security_mfa_session_proofs","used=0"),0);
});
test("unenrolled administrator cannot use a password-only critical operation when enabled, OFF preserves compatibility",async t=>{
 const f=await fixture(t);
 // Set up unprotected system administrator test session via actual login.
 let r=await f.post("/login",{email:"system@example.invalid",password},{env:f.env});assert.equal(r.status,303);
 const admin=tokenFrom(r),fields={action:"issue",display_name:"Fixture admin",email:"new-administrator@example.invalid",level:"operations",current:password,confirm:"yes"};
 const env={...f.on,PORTAL_TEST_MODE:"false",PORTAL_PRODUCTION_ENABLED:"true"};
 r=await f.post("/admin/administrators",fields,{env,token:admin});assert.equal(r.status,403);
 r=await f.post("/admin/administrators",fields,{env:{...env,POPPOO_SECURITY_STEP_UP_ENABLED:"false"},token:admin});assert.equal(r.status,200);
 assert.equal(f.count("accounts","email='new-administrator@example.invalid'"),1);
});
test("member login-ID change and deletion use separately consumed MFA proofs and live session guards",async t=>{
 const f=await fixture(t),admin=await f.enrollAdmin(),env={...f.on,PORTAL_TEST_MODE:"false",PORTAL_PRODUCTION_ENABLED:"true"},opts={env,token:admin.token};
 t.mock.method(globalThis,"fetch",async input=>{assert.ok(String(input).endsWith("/data/talents.json"));return Response.json([]);});
 const targetId="11111111-1111-4111-8111-111111111111";
 f.sql.prepare("INSERT INTO accounts(id,role,email,status,password_hash,member_id) VALUES(?,'member','target@example.invalid','active',?,'target-member')").run(targetId,f.account.password_hash);
 const old=tokenFrom(await f.post("/login",{email:"target@example.invalid",password},{env:f.on}));assert.ok(old);
 const fields={id:targetId,expected_email:"target@example.invalid",new_email:"target-new@example.invalid",confirm_email:"target-new@example.invalid",current:password,confirm:"yes"};
 let r=await f.post("/admin/member-email",fields,opts);assert.equal(r.status,403);
 r=await f.post("/admin/member-email",{...fields,mfa:admin.recoveryCodes[1]},opts);assert.equal(r.status,200);
 assert.equal(f.sql.prepare("SELECT email FROM accounts WHERE id=?").get(targetId).email,"target-new@example.invalid");assert.equal(await f.readSession(old),null);
 f.sql.prepare("UPDATE accounts SET status='suspended' WHERE id=?").run(targetId);
 const target=f.sql.prepare("SELECT id,email,role,mode FROM account_deletion_candidates WHERE id=?").get(targetId);assert.ok(target);
 const del={id:target.id,expected_email:target.email,expected_role:target.role,expected_mode:target.mode,current:password,confirm:"yes"};
 r=await f.post("/admin/account-delete",{...del,mfa:admin.recoveryCodes[1]},opts);assert.equal(r.status,403);
 r=await f.post("/admin/account-delete",{...del,mfa:admin.recoveryCodes[2]},opts);assert.equal(r.status,303);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM account_deletions WHERE account_id=?").get(targetId).n,1);
 assert.equal(f.count("security_mfa_session_proofs","used=0"),0);
});
test("account integration approvals and recovery issuance require distinct fresh proof",async t=>{
 const f=await fixture(t),admin=await f.enrollAdmin(),env={...f.on,PORTAL_TEST_MODE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_ACCOUNT_LINK_ENABLED:"true",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"true",PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED:"true"},opts={env,token:admin.token};
 const accountHash=f.account.password_hash,operator="22222222-2222-4222-8222-222222222222",target="33333333-3333-4333-8333-333333333333";
 f.sql.prepare("INSERT INTO accounts(id,role,email,status,password_hash) VALUES(?,'admin','operator@example.invalid','active',?)").run(operator,accountHash);
 f.sql.prepare("INSERT INTO administrator_authority(account_id,level,display_name) VALUES(?,'operations','Fixture operator')").run(operator);
 f.sql.prepare("INSERT INTO accounts(id,role,email,status,password_hash,member_id) VALUES(?,'member','target@example.invalid','active',?,'target-member')").run(target,accountHash);
 let r=await f.post("/admin/account-links",{action:"approve",admin:operator,member:target,current:password,confirm:"yes"},opts);assert.equal(r.status,403);
 r=await f.post("/admin/account-links",{action:"approve",admin:operator,member:target,current:password,confirm:"yes",mfa:admin.recoveryCodes[1]},opts);assert.equal(r.status,303);
 const link=f.sql.prepare("SELECT id,revision FROM account_link_requests WHERE admin_id=? AND member_id=?").get(operator,target);assert.ok(link);
 f.sql.prepare("INSERT INTO account_links(id,admin_id,member_id,request_revision) VALUES(?,?,?,?)").run(link.id,operator,target,link.revision);
 const row=f.sql.prepare("SELECT revision FROM account_links WHERE id=?").get(link.id);
 const recovery={id:link.id,revision:String(row.revision),last_issue:"",current:password,confirm:"yes"};
 r=await f.post("/admin/account-links/recovery",{...recovery,mfa:admin.recoveryCodes[1]},opts);assert.equal(r.status,403);
 r=await f.post("/admin/account-links/recovery",{...recovery,mfa:admin.recoveryCodes[2]},opts);assert.equal(r.status,200);
 assert.equal(f.count("account_link_recovery_issues"),1);
 assert.equal(f.count("security_mfa_session_proofs","used=0"),0);
});
test("member account issuance, invitation, reset and suspension independently require password and fresh admin MFA",async t=>{
 const f=await fixture(t),admin=await f.enrollAdmin(),env=f.on,opts={env,token:admin.token};
 t.mock.method(globalThis,"fetch",async input=>{assert.ok(String(input).endsWith("/data/talents.json"));return Response.json([{id:"fixture-new-member",name:"Fixture new member",published:true}]);});
 let r=await f.get("/admin/accounts",opts);assert.equal(r.status,200);const html=await r.text();assert.match(html,/name="current"/);assert.match(html,/name="mfa"/);
 const fields={member_id:"fixture-new-member",email:"new-member@example.invalid"};
 r=await f.post("/admin/accounts",fields,opts);assert.equal(r.status,403);
 r=await f.post("/admin/accounts",{...fields,current:password,mfa:admin.recoveryCodes[1]},opts);assert.equal(r.status,303);
 const row=f.sql.prepare("SELECT id,status FROM accounts WHERE email=?").get(fields.email);assert.equal(row.status,"invited");
 const invite={id:row.id,current:password,mfa:admin.recoveryCodes[2]};
 r=await f.post("/admin/invite",invite,opts);assert.equal(r.status,200);assert.equal(f.sql.prepare("SELECT count(*) n FROM activation_tokens WHERE account_id=?").get(row.id).n,1);
 f.sql.prepare("UPDATE accounts SET status='active',password_hash=? WHERE id=?").run(f.account.password_hash,row.id);
 r=await f.post("/admin/reset-account",{id:row.id,confirm:"yes",current:password,mfa:admin.recoveryCodes[2]},opts);assert.equal(r.status,403);assert.equal(f.sql.prepare("SELECT status FROM accounts WHERE id=?").get(row.id).status,"active");
 r=await f.post("/admin/reset-account",{id:row.id,confirm:"yes",current:password,mfa:admin.recoveryCodes[3]},opts);assert.equal(r.status,200);assert.equal(f.sql.prepare("SELECT status FROM accounts WHERE id=?").get(row.id).status,"invited");
 // Enrollment proof, two prior operations and a replay have already
 // spent the MFA bucket. A real user waits for its 15-minute expiry.
 r=await f.post("/admin/suspend",{id:row.id,current:password,mfa:admin.recoveryCodes[4]},opts);assert.equal(r.status,403);
 assert.equal(f.sql.prepare("SELECT status FROM accounts WHERE id=?").get(row.id).status,"invited");
 f.sql.exec("UPDATE login_limits SET window_until=unixepoch()-1");
 r=await f.post("/admin/suspend",{id:row.id,current:password,mfa:admin.recoveryCodes[4]},opts);assert.equal(r.status,303);
 assert.equal(f.sql.prepare("SELECT status FROM accounts WHERE id=?").get(row.id).status,"suspended");
 assert.equal(f.sql.prepare("SELECT count(*) n FROM activation_tokens WHERE account_id=?").get(row.id).n,0);
 assert.equal(f.count("security_mfa_session_proofs","used=0"),0);
});
