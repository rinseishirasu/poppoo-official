import test from "node:test";
import assert from "node:assert/strict";
import worker from "../index.js";
import {httpFixture,password,tokenFrom,hash,origin} from "./security_passkey_http_fixture.mjs";
import {publicApiLimit} from "../security-public-limit.mjs";
test("both linked directions require fresh canonical authentication and preserve original assurance",async t=>{
 const f=await httpFixture();t.after(f.close);
 const env={...f.env,PORTAL_TEST_MODE:"false",PORTAL_PRODUCTION_ENABLED:"true",POPPOO_SECURITY_ADMIN_MFA_ENROLLMENT_ENABLED:"true",POPPOO_SECURITY_ADMIN_MFA_REQUIRED:"true",PORTAL_ACCOUNT_LINK_ENABLED:"true",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"true",POPPOO_SECURITY_STEP_UP_ENABLED:"true"};
 const clock=()=>Math.floor(Date.now()/1000);
 f.sql.prepare("INSERT INTO accounts(id,role,email,status,password_hash) VALUES('approver','admin','approver@example.invalid','active',?)").run(f.account.password_hash);
 f.sql.exec("INSERT INTO administrator_authority(account_id,level,display_name) VALUES('approver','system','Fixture approver')");
 f.sql.prepare("INSERT INTO account_link_requests(id,admin_id,member_id,approved_by,actor_id,expires_at) VALUES('link-replacement','system','ordinary','approver','approver',?)").run(clock()+600);
 f.sql.exec("INSERT INTO account_links(id,admin_id,member_id,request_revision) VALUES('link-replacement','system','ordinary',1)");
 const a=await f.enrollAdmin();
 const proof=token=>f.sql.prepare("SELECT s.expires_at,p.verified_at FROM sessions s JOIN security_mfa_session_proofs p USING(token_hash) WHERE s.token_hash=?").get(hash(token));
 const before=proof(a.token);
 assert.ok(before);
 const send=(token,target,mfa,current=password)=>f.post("/account/switch",{revision:"1",target,current,mfa},{env,token});
 const page=await f.get("/account/integration",{env,token:a.token});
 assert.equal(page.status,200);
 const html=await page.text();assert.match(html,/name="current"/);assert.match(html,/name="mfa"/);
 assert.equal((await send(a.token,"member","")).status,403);
 assert.equal((await send(a.token,"member",a.recoveryCodes[1],"invalid")).status,403);
 const member=await send(a.token,"member",a.recoveryCodes[1]);
 assert.equal(member.status,303);const token=tokenFrom(member);
 assert.equal(proof(a.token),undefined);assert.deepEqual(proof(token),before);
 assert.equal((await send(token,"admin",a.recoveryCodes[1])).status,403);
 const admin=await send(token,"admin",a.recoveryCodes[2]);
 assert.equal(admin.status,303);assert.equal(proof(token),undefined);assert.deepEqual(proof(tokenFrom(admin)),before);
 assert.equal((await send(tokenFrom(admin),"member",a.recoveryCodes[3])).status,429);
});
test("public routes share a hashed budget, preserve origin and method restrictions and fail closed on unavailable limiter",async t=>{
 const f=await httpFixture();t.after(f.close);
 const keys=[],env={...f.env,POPPOO_SECURITY_PUBLIC_LIMIT_ENABLED:"true",POPPOO_PUBLIC_API_LIMITER:{limit:async({key})=>{keys.push(key);return {success:false}}}};
 const req=(path="streaming",method="GET")=>new Request(origin+"/public/"+path,{method,headers:{"CF-Connecting-IP":"192.0.2.1"}});
 for(const path of ["streaming","liver-ranks"]){
  const r=await worker.fetch(req(path),env);assert.equal(r.status,429);assert.equal(r.headers.get("Retry-After"),"60");assert.equal(r.headers.get("Cache-Control"),"no-store");
 }
 assert.deepEqual(keys,[hash("public:192.0.2.1"),hash("public:192.0.2.1")]);
 assert.equal((await worker.fetch(req("streaming","OPTIONS"),env)).status,405);
 const denied=await worker.fetch(new Request(req(),{headers:{Origin:"https://other.invalid"}}),env);
 assert.equal(denied.status,403);assert.equal(denied.headers.has("Access-Control-Allow-Origin"),false);
 const allowed=await worker.fetch(new Request(req(),{headers:{Origin:"https://poppoo.jp","CF-Connecting-IP":"192.0.2.1"}}),env);
 assert.equal(allowed.headers.get("Access-Control-Allow-Origin"),"https://poppoo.jp");
 assert.equal((await worker.fetch(req("streaming","POST"),env)).status,405);
 assert.equal((await worker.fetch(new Request(origin+"/public/streaming"),env)).status,503);
 for(const limit of [undefined,async()=>{throw Error()},async()=>({success:"true"})])assert.equal((await worker.fetch(req(),{...env,POPPOO_PUBLIC_API_LIMITER:{limit}})).status,503);
 assert.equal(await publicApiLimit(req(),{POPPOO_PUBLIC_API_LIMITER:{limit:async()=>({success:true})}}),null);
});
