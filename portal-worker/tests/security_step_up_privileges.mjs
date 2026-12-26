import test from "node:test";
import assert from "node:assert/strict";
import {httpFixture,password,tokenFrom} from "./security_passkey_http_fixture.mjs";
const op="11111111-1111-4111-8111-111111111111",m1="22222222-2222-4222-8222-222222222222",m2="33333333-3333-4333-8333-333333333333",dep="44444444-4444-4444-8444-444444444444",parent="55555555-5555-4555-8555-555555555555",pos="66666666-6666-4666-8666-666666666666";
const envFor=f=>({...f.env,PORTAL_TEST_MODE:"false",PORTAL_PRODUCTION_ENABLED:"true",POPPOO_SECURITY_STEP_UP_ENABLED:"true",PORTAL_MANAGEMENT_ENABLED:"true",PORTAL_ORGANIZATION_ENABLED:"true",PORTAL_ORGANIZATION_ADVANCE_ENABLED:"true",PORTAL_STAFF_ENABLED:"true",PORTAL_STAFF_MEETINGS_ENABLED:"true",PORTAL_DEPARTMENT_WORK_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true"});
const batch=(base,values)=>{const f=new URLSearchParams(base);for(const value of values)f.append("selection",value);return f;};
const confirmed=(form,mfa)=>{const f=new URLSearchParams(form);f.set("mfa",mfa);return f;};
async function fixture(t){const f=await httpFixture();t.after(f.close);const a=await f.enrollAdmin(),env=envFor(f);return {...f,a,env,opts:{env,token:a.token}};}
test("management appointment and bulk assignment require current password and fresh factor, one per selected batch",async t=>{
 const f=await fixture(t),{env,opts,a}=f;
 f.sql.prepare("INSERT INTO accounts(id,role,email,status,password_hash) VALUES(?,'admin','operator@example.invalid','active',?)").run(op,f.account.password_hash);
 for(const [id,member] of [[m1,"test-m1"],[m2,"test-m2"]])f.sql.prepare("INSERT INTO accounts(id,role,email,status,password_hash,member_id) VALUES(?,'member',?,'active',?,?)").run(id,member+"@example.invalid",f.account.password_hash,member);
 f.sql.prepare("INSERT INTO administrator_authority(account_id,level,display_name) VALUES(?,'operations','Fixture operator')").run(op);
 const form={action:"staff",id:op,revision:"0",enabled:"1",current:password};
 let r=await f.get("/admin/management",opts);assert.equal(r.status,200);assert.match(await r.text(),/name="mfa"/);
 r=await f.post("/admin/management",form,opts);assert.equal(r.status,403);assert.equal(f.count("management_staff"),0);
 r=await f.post("/admin/management",{...form,mfa:a.recoveryCodes[1]},opts);assert.equal(r.status,303);assert.equal(f.count("management_active_staff","account_id='"+op+"'"),1);
 const fields=batch({action:"bulkAssign",manager:op,current:password,confirm:"yes"},[m1+"|primary|0",m2+"|primary|0"]);
 r=await f.post("/admin/management",fields,opts);assert.equal(r.status,403);assert.equal(f.count("management_assignments"),0);
 r=await f.post("/admin/management",confirmed(fields,a.recoveryCodes[1]),opts);assert.equal(r.status,403);assert.equal(f.count("management_assignments"),0);
 r=await f.post("/admin/management",confirmed(fields,a.recoveryCodes[2]),opts);assert.equal(r.status,200);assert.match(await r.text(),/変更済み/);
 assert.equal(f.count("management_assignments","manager_id='"+op+"'"),2);
 assert.equal(f.count("security_mfa_recovery_codes","account_id='system' AND consumed_at IS NOT NULL"),3);
 assert.equal(f.count("security_mfa_session_proofs","used=0"),0);
 // Flag OFF retains preexisting password-only management behavior.
 r=await f.post("/admin/management",{action:"assign",id:m1,slot:"primary",manager:"",revision:"1",current:password},{...opts,env:{...env,POPPOO_SECURITY_STEP_UP_ENABLED:"false"}});assert.equal(r.status,303);
});
test("organization catalog, bulk privilege grants and hierarchy cannot bypass fresh factor",async t=>{
 const f=await fixture(t),{env,opts,a}=f;
 f.sql.prepare("INSERT INTO organization_departments(id,name,actor_id) VALUES(?,'Fixture department','system'),(?,'Fixture parent','system')").run(dep,parent); f.sql.prepare("INSERT INTO organization_positions(id,department_id,title,actor_id) VALUES(?,?,'Fixture position','system')").run(pos,dep);
 const create={kind:"department",id:"",revision:"0",enabled:"1",name:"Fixture new department",sort:"0",current:password};
 let r=await f.get("/admin/organization",opts);assert.equal(r.status,200);assert.match(await r.text(),/name="mfa"/);
 r=await f.post("/admin/organization",create,opts);assert.equal(r.status,403);
 r=await f.post("/admin/organization",{...create,mfa:a.recoveryCodes[1]},opts);assert.equal(r.status,303);
 const fields=batch({kind:"bulkPermissions",id:pos,positionRevision:"1",current:password,confirm:"yes"},["workPermission|task|0|1","meetingPermission|meeting|0|1"]);
 r=await f.post("/admin/organization",fields,opts);assert.equal(r.status,403);
 r=await f.post("/admin/organization",confirmed(fields,a.recoveryCodes[2]),opts);assert.equal(r.status,200);
 assert.equal(f.count("department_work_permissions","position_id='"+pos+"' AND enabled=1"),1);assert.equal(f.count("staff_meeting_permissions","position_id='"+pos+"' AND enabled=1"),1);
 assert.equal(f.count("security_mfa_recovery_codes","account_id='system' AND consumed_at IS NOT NULL"),3);
 const hierarchy={id:dep,parent,revision:"0",current:password};
 r=await f.get("/admin/organization/hierarchy",opts);assert.equal(r.status,200);assert.match(await r.text(),/name="mfa"/);
 r=await f.post("/admin/organization/hierarchy",hierarchy,opts);assert.equal(r.status,403);
 r=await f.post("/admin/organization/hierarchy",{...hierarchy,mfa:a.recoveryCodes[2]},opts);assert.equal(r.status,403);
 r=await f.post("/admin/organization/hierarchy",{...hierarchy,mfa:a.recoveryCodes[3]},opts);assert.equal(r.status,303);
 assert.equal(f.count("organization_department_hierarchy","department_id='"+dep+"' AND parent_id='"+parent+"'"),1);
 r=await f.post("/admin/organization",{...create,name:"OFF compatibility"},{...opts,env:{...env,POPPOO_SECURITY_STEP_UP_ENABLED:"false"}});assert.equal(r.status,303);
});
test("CMS binding requires independent current password and fresh MFA, existing login budget is not depleted",async t=>{
 const f=await fixture(t),{env,opts,a}=f,challenge="d".repeat(64),connect={challenge,confirm:"yes"};
 let r=await f.get("/admin/events/connect?challenge="+challenge,opts);assert.equal(r.status,200);assert.match(await r.text(),/name="mfa"/);
 r=await f.post("/admin/events/connect",connect,opts);assert.equal(r.status,403);assert.equal(f.count("cms_event_sessions"),0);
 r=await f.post("/admin/events/connect",{...connect,current:"wrong",mfa:a.recoveryCodes[1]},opts);assert.equal(r.status,403);
 r=await f.post("/admin/events/connect",{...connect,current:password,mfa:a.recoveryCodes[1]},opts);assert.equal(r.status,200);assert.equal(f.count("cms_event_sessions"),1);
 const old=f.sql.prepare("SELECT token_hash FROM cms_event_sessions").get().token_hash;
 r=await f.post("/admin/events/connect",{...connect,current:password,mfa:a.recoveryCodes[1]},opts);assert.equal(r.status,403);
 assert.equal(f.sql.prepare("SELECT token_hash FROM cms_event_sessions").get().token_hash,old);
 for(let i=0;i<2;i++){r=await f.post("/admin/events/connect",{...connect,current:password,mfa:a.recoveryCodes[1]},opts);assert.equal(r.status,403);}
 // Separate bounded operation budget (after verified login) leaves ordinary
 // password+MFA authentication available.
 r=await f.post("/login",{email:"system@example.invalid",password,mfa:a.recoveryCodes[2]},{env});assert.equal(r.status,303);assert.ok(tokenFrom(r));
});
