// Actual Worker routes with real, complete migration history, isolated SQLite
// and fixture-only credentials. No Cloudflare or provider network calls.
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {createHash,timingSafeEqual} from "node:crypto";
import worker,{hashPassword,readSession} from "../index.js";
import {beginMfaEnrollment,confirmMfaEnrollment} from "../security-mfa-store.mjs";
import {totpCode} from "../security-mfa-crypto.mjs";
if(!crypto.subtle.timingSafeEqual)crypto.subtle.timingSafeEqual=(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b));
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8");
const names=readdirSync(new URL("migrations/",root)).filter(n=>/^\d{4}_.*\.sql$/.test(n)).sort();
const hash=v=>createHash("sha256").update(v).digest("hex");
const password="Fixture-password-for-MFA-route-tests",otherPassword="Fixture-new-password-for-MFA-route-tests";
const origin="https://portal.example.invalid",csrf="c".repeat(64),challenge="d".repeat(64),clock=()=>Math.floor(Date.now()/1000);
const credentials={PASSWORD_PEPPER:"f1e2d3c4b5a69788".repeat(4),SECURITY_MFA_MASTER_KEY:"0123456789abcdef".repeat(4)};
function getToken(response){return response.headers.get("Set-Cookie")?.match(/__Host-poppoo_session=([a-f0-9]{64})/)?.[1]||"";}
async function fixture(ctx,version=120){
 const sql=new DatabaseSync(":memory:");ctx.after(()=>sql.close());
 sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
 for(const name of names.filter(n=>Number(n.slice(0,4))>=10&&Number(n.slice(0,4))<=version))sql.exec(read("migrations/"+name));
 const statement=(query,params=[])=>({bind:(...p)=>statement(query,p),all:async()=>({success:true,results:sql.prepare(query).all(...params)}),first:async(col)=>{const v=sql.prepare(query).get(...params);return col?v?.[col]??null:v??null;},run:async()=>({success:true,meta:{changes:Number(sql.prepare(query).run(...params).changes)}})});
 const db={prepare:q=>statement(q),batch:async statements=>{
  sql.exec("BEGIN");try{const r=[];for(const s of statements)r.push(await s.all());sql.exec("COMMIT");return r;}catch(e){sql.exec("ROLLBACK");throw e;}
 }};
 const env={DB:db,...credentials,PORTAL_PRODUCTION_ENABLED:"true",PORTAL_ACCOUNT_LINK_ENABLED:"true",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true",POPPOO_MAIL_LOGIN_ENABLED:"true",POPPOO_MAIL_LEGACY_LOGIN_ENABLED:"true",POPPOO_MAIL_LINKED_LOGIN_ENABLED:"true"};
 const passwordHash=await hashPassword(password,env),t=clock();
 const accounts=[["system","admin","system@example.invalid",null],["operator","admin","operator@example.invalid",null],["linked","member","linked@poppoo.jp","linked-member"],["member","member","member@poppoo.jp","member-id"],["ordinary","member","ordinary@example.invalid","ordinary-id"]];
 for(const [id,role,email,member] of accounts)sql.prepare("INSERT INTO accounts(id,role,email,status,password_hash,member_id) VALUES(?,?,?,'active',?,?)").run(id,role,email,passwordHash,member);
 sql.prepare("INSERT INTO administrator_authority(account_id,level,display_name) VALUES('operator','operations','Fixture operator')").run();
 sql.prepare("INSERT INTO account_link_requests(id,admin_id,member_id,approved_by,actor_id,expires_at) VALUES('link-fixture','operator','linked','system','system',?)").run(t+600);
 sql.exec("INSERT INTO account_links(id,admin_id,member_id,request_revision) VALUES('link-fixture','operator','linked',1)");
 for(const [id,member,official,legacy,last] of [["linked","linked-member","linked@poppoo.jp","old-linked@example.invalid",t],["member","member-id","member@poppoo.jp","old-member@example.invalid",t+86400]]){
  sql.prepare("INSERT INTO mail_member_addresses(address,member_id,state,created_at) VALUES(?,?,'reserved',?)").run(official,member,t);
  sql.prepare("INSERT INTO mail_login_migrations(account_id,member_id,legacy_email,official_email,operation_id,migrated_at,legacy_expires_at,actor_id) VALUES(?,?,?,?,?,?,?,'system')").run(id,member,legacy,official,"migration-"+id,t,last);
 }
 const ordinaryToken=hash("ordinary-session"),systemToken=hash("system-session"),operatorToken=hash("operator-session"),memberToken=hash("member-session");
 for(const [id,token] of [["ordinary",ordinaryToken],["system",systemToken],["operator",operatorToken],["member",memberToken]])sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(token),id,t+1800);
 const open=async(id,role,token)=>{
  const current=clock(),session={id,role,mailContextHash:hash(token)};
  const pending=await beginMfaEnrollment(env,session,passwordHash,current);assert.ok(pending);
  const result=await confirmMfaEnrollment(env,session,pending.enrollmentId,await totpCode(pending.secret,current-30),current);
  assert.ok(result);return {...pending,...result};
 };
 const post=(path,form,token="",e=env,from=origin)=>{
  const body=form instanceof URLSearchParams?new URLSearchParams(form):new URLSearchParams(form);
  body.set("csrf",csrf);
  return worker.fetch(new Request(origin+path,{method:"POST",headers:{Origin:from,"Sec-Fetch-Site":from===origin?"same-origin":"cross-site","CF-Connecting-IP":"192.0.2.1",Cookie:(token?"__Host-poppoo_session="+token+"; ":"")+"__Host-poppoo_csrf="+csrf},body}),e);
 };
 const login=(email,mfa,token="",e=env,path="/login",p=password)=>post(path,{email,password:p,...(mfa===undefined?{}:{mfa})},token,e);
 const get=(path,token="",e=env)=>worker.fetch(new Request(origin+path,{headers:token?{Cookie:"__Host-poppoo_session="+token}:{}}),e);
 const count=(table,where="1")=>sql.prepare("SELECT count(*) n FROM "+table+" WHERE "+where).get().n;
 const proof=token=>sql.prepare("SELECT * FROM security_mfa_session_proofs WHERE token_hash=?").get(hash(token));
 return {sql,db,env,login,post,get,count,proof,open,ordinaryToken,systemToken,operatorToken,memberToken};
}
test("pre-migration unconfigured login is compatible; configured missing or partial schema fails closed",async ctx=>{
 const f=await fixture(ctx,116),env={...f.env};delete env.SECURITY_MFA_MASTER_KEY;
 let r=await f.get("/","",env);assert.equal(r.status,200);assert.ok(!(await r.text()).includes('name="mfa"'));
 r=await f.login("ordinary@example.invalid",undefined,"",env);assert.equal(r.status,303);assert.ok(getToken(r));
 r=await f.login("ordinary@example.invalid",undefined);assert.equal(r.status,503);assert.equal(getToken(r),"");
 f.sql.exec(read("migrations/0117_security_mfa_state.sql"));
 r=await f.login("ordinary@example.invalid",undefined,"",env);assert.equal(r.status,503);assert.equal(getToken(r),"");
});
test("normal login: unenrolled compatible, enrolled needs password and one-time MFA; rejected attempt preserves prior session",async ctx=>{
 const f=await fixture(ctx),m=await f.open("member","member",f.memberToken);
 let r=await f.get("/");assert.equal(r.status,200);assert.match(await r.text(),/name="mfa"/);
 r=await f.login("ordinary@example.invalid",undefined);assert.equal(r.status,303);
 assert.equal(f.proof(getToken(r)),undefined);
 r=await f.login("member@poppoo.jp",undefined,f.ordinaryToken);assert.equal(r.status,401);assert.equal(getToken(r),"");
 assert.ok(await readSession(f.db,f.ordinaryToken));assert.equal(f.count("sessions","account_id='member'"),0);
 r=await f.login("member@poppoo.jp",m.recoveryCodes[0],"",f.env,"/login","wrong-password");assert.equal(r.status,401);
 assert.equal(f.count("security_mfa_recovery_codes","consumed_at IS NOT NULL"),0);
 r=await f.login("member@poppoo.jp",m.recoveryCodes[0]);assert.equal(r.status,303);
 const token=getToken(r);assert.equal(f.proof(token).method,"recovery");assert.equal(f.proof(token).used,1);
 r=await f.login("member@poppoo.jp",m.recoveryCodes[0]);assert.equal(r.status,401);assert.equal(getToken(r),"");
 r=await f.login("member@poppoo.jp",await totpCode(m.secret,clock()));assert.equal(r.status,303);assert.equal(f.proof(getToken(r)).method,"totp");
 assert.equal(f.count("security_mfa_recovery_codes","consumed_at IS NOT NULL"),1);
});
test("legacy login ID cannot bypass primary member MFA, and both IDs share replay state",async ctx=>{
 const f=await fixture(ctx),m=await f.open("member","member",f.memberToken);
 let r=await f.login("old-member@example.invalid",undefined);assert.equal(r.status,401);assert.equal(f.count("sessions","account_id='member'"),0);
 r=await f.login("old-member@example.invalid",m.recoveryCodes[0]);assert.equal(r.status,303);
 assert.equal(f.proof(getToken(r)).factor_account_id,"member");
 r=await f.login("member@poppoo.jp",m.recoveryCodes[0]);assert.equal(r.status,401);assert.equal(getToken(r),"");
 r=await f.login("member@poppoo.jp",await totpCode(m.secret,clock()));assert.equal(r.status,303);assert.equal(f.proof(getToken(r)).method,"totp");
});
test("linked official ID, CMS login and both mode directions require the canonical proof",async ctx=>{
 const f=await fixture(ctx),a=await f.open("operator","admin",f.operatorToken);
 let r=await f.get("/admin/events/connect?challenge="+challenge);
 assert.equal(r.status,200);let html=await r.text();assert.ok(html.includes('action="/login?cms='+challenge+'"')&&html.includes('name="mfa"'));
 r=await f.login("linked@poppoo.jp",undefined,"",f.env,"/login?cms="+challenge);assert.equal(r.status,401);
 html=await r.text();assert.ok(html.includes('action="/login?cms='+challenge+'"')&&html.includes('name="mfa"'));
 r=await f.login("linked@poppoo.jp",a.recoveryCodes[0],"",f.env,"/login?cms="+challenge);assert.equal(r.status,303);
 assert.equal(r.headers.get("Location"),"/admin/events/connect?challenge="+challenge);
 const admin=getToken(r),original=f.proof(admin);assert.equal(original.factor_account_id,"operator");assert.equal(original.account_id,"operator");
 r=await f.post("/admin/events/connect",{challenge,confirm:"yes"},admin);assert.equal(r.status,200);
 assert.equal(f.count("cms_event_sessions"),1);
 const originalExpiry=f.sql.prepare("SELECT expires_at FROM sessions WHERE token_hash=?").get(hash(admin)).expires_at;
 r=await f.post("/account/switch",{target:"member",revision:"1"},admin);assert.equal(r.status,303);
 const linked=getToken(r),p=f.proof(linked);assert.equal(p.account_id,"linked");assert.equal(p.verified_at,original.verified_at);assert.equal(p.factor_account_id,"operator");
 assert.equal(f.proof(admin),undefined);assert.equal(f.count("cms_event_sessions"),0);assert.equal((await readSession(f.db,linked)).role,"member");
 r=await f.post("/account/switch",{target:"admin",revision:"1",current:"wrong"},linked);assert.equal(r.status,403);assert.ok(await readSession(f.db,linked));
 r=await f.post("/account/switch",{target:"admin",revision:"1",current:password},linked);assert.equal(r.status,303);
 const back=getToken(r),q=f.proof(back);assert.equal(q.factor_account_id,"operator");assert.equal(q.verified_at,original.verified_at);assert.equal(f.proof(linked),undefined);
 assert.ok(f.sql.prepare("SELECT expires_at FROM sessions WHERE token_hash=?").get(hash(back)).expires_at<=originalExpiry);
 r=await f.login("operator@example.invalid",a.recoveryCodes[0]);assert.equal(r.status,401);assert.equal(getToken(r),"");
 assert.equal(f.count("sessions","account_id='operator'"),1);
});
test("invalid/absent key, duplicate MFA inputs and cross-origin attempt cannot issue protected session",async ctx=>{
 const f=await fixture(ctx),m=await f.open("member","member",f.memberToken),missing={...f.env};delete missing.SECURITY_MFA_MASTER_KEY;
 let r=await f.login("member@poppoo.jp",m.recoveryCodes[0],"",missing);assert.equal(r.status,401);
 r=await f.post("/login",new URLSearchParams([["email","member@poppoo.jp"],["password",password],["mfa",m.recoveryCodes[0]],["mfa",m.recoveryCodes[1]]]));assert.equal(r.status,401);
 r=await f.post("/login",{email:"member@poppoo.jp",password,mfa:m.recoveryCodes[0]},"",f.env,"https://other.example.invalid");assert.equal(r.status,403);
 assert.equal(f.count("sessions","account_id='member'"),0);assert.equal(f.count("security_mfa_recovery_codes","consumed_at IS NOT NULL"),0);
});
test("credential change revokes session but keeps enrolled factor and recovery codes",async ctx=>{
 const f=await fixture(ctx),m=await f.open("member","member",f.memberToken);
 let r=await f.login("member@poppoo.jp",m.recoveryCodes[0]);assert.equal(r.status,303);
 const token=getToken(r);
 r=await f.post("/account/password",{current:password,password:otherPassword,confirm:otherPassword},token);assert.equal(r.status,303);
 assert.equal(await readSession(f.db,token),null);assert.equal(f.count("security_mfa_factors","account_id='member'"),1);
 r=await f.login("member@poppoo.jp",undefined,"",f.env,"/login",otherPassword);assert.equal(r.status,401);
 r=await f.login("member@poppoo.jp",m.recoveryCodes[1],"",f.env,"/login",otherPassword);assert.equal(r.status,303);assert.equal(f.proof(getToken(r)).used,1);
});
test("test-only enrollment UI: password and TOTP confirmation, no production opening, recovery codes displayed once",async ctx=>{
 const f=await fixture(ctx),testing={...f.env,PORTAL_TEST_MODE:"true",PORTAL_PRODUCTION_ENABLED:"false",POPPOO_SECURITY_MFA_TEST_ENROLLMENT_ENABLED:"true"};
 let r=await f.get("/account/mfa",f.memberToken,{...f.env,POPPOO_SECURITY_MFA_TEST_ENROLLMENT_ENABLED:"true"});assert.equal(r.status,404);
 r=await f.get("/account/mfa",f.memberToken,{...testing,POPPOO_SECURITY_MFA_TEST_ENROLLMENT_ENABLED:"false"});assert.equal(r.status,404);
 r=await f.get("/account/mfa",f.memberToken,testing);assert.equal(r.status,200);assert.ok((await r.text()).includes("設定を開始"));
 r=await f.post("/account/mfa",{action:"begin",current:password},f.memberToken,testing,"https://other.example.invalid");assert.equal(r.status,403);
 r=await f.post("/account/mfa",{action:"begin",current:"wrong"},f.memberToken,testing);assert.equal(r.status,401);assert.equal(f.count("security_mfa_enrollments"),0);
 r=await f.post("/account/mfa",{action:"begin",current:password},f.memberToken,testing);assert.equal(r.status,200);
 assert.equal(r.headers.get("Cache-Control"),"no-store");assert.equal(r.headers.get("Referrer-Policy"),"no-referrer");
 const html=await r.text(),secret=html.match(/id="mfa-setup-key">([A-Z2-7]{32})<\/code>/)?.[1],enrollment=html.match(/name="enrollment" value="([a-f0-9]{64})"/)?.[1];
 assert.ok(secret&&enrollment);assert.ok(!JSON.stringify(f.sql.prepare("SELECT * FROM security_mfa_enrollments").all()).includes(secret));
 const t=clock(),valid=await Promise.all([-30,0,30].map(d=>totpCode(secret,t+d))),wrong=Array.from({length:10},(_,i)=>String(i).padStart(6,"0")).find(c=>!valid.includes(c));
 r=await f.post("/account/mfa",{action:"confirm",enrollment,code:wrong,acknowledge:"yes"},f.memberToken,testing);assert.equal(r.status,401);assert.ok(!(await r.text()).includes(secret));
 r=await f.post("/account/mfa",{action:"confirm",enrollment,code:await totpCode(secret,clock()),acknowledge:"yes"},f.memberToken,testing);assert.equal(r.status,200);
 const result=await r.text(),codes=[...result.matchAll(/<code>((?:[A-F0-9]{4}-){7}[A-F0-9]{4})<\/code>/g)].map(x=>x[1]);
 assert.equal(codes.length,8);assert.ok(!result.includes(secret));assert.ok(r.headers.getSetCookie().some(s=>s.startsWith("__Host-poppoo_session=;")&&s.includes("Max-Age=0")));
 assert.equal(await readSession(f.db,f.memberToken),null);
 assert.equal(f.count("security_mfa_factors","account_id='member'"),1);
 r=await f.get("/account/mfa",f.memberToken,testing);assert.equal(r.status,403);
 r=await f.login("member@poppoo.jp",codes[0],"",testing);assert.equal(r.status,303);
 r=await f.get("/account/mfa",getToken(r),testing);assert.equal(r.status,200);const screen=await r.text();assert.ok(screen.includes("登録済み"));for(const c of codes)assert.ok(!screen.includes(c));
});
test("email password recovery retains MFA factor and cannot issue a session on its own",async ctx=>{
 const f=await fixture(ctx),m=await f.open("member","member",f.memberToken),t=clock(),rid="a".repeat(32),did="b".repeat(32),destination="recovery@example.invalid",recovery=hash("fixture-mail-recovery");
 const r=await f.login("member@poppoo.jp",m.recoveryCodes[0]);assert.equal(r.status,303);const token=getToken(r);
 f.sql.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES('member-id',?,?,?,'active',1,?)").run(destination,did,t,t);
 f.sql.prepare("INSERT INTO mail_member_routes(member_id,provider_rule_id,destination,revision,state,updated_at) VALUES('member-id',?,?,1,'active',?)").run(rid,destination,t);
 f.sql.prepare("INSERT INTO mail_route_attestations(member_id,provider_rule_id,route_revision,provider_destination_id,proof_verified_at,recorded_at) VALUES('member-id',?,1,?,?,?)").run(rid,did,t,t);
 f.sql.prepare("INSERT INTO mail_account_recovery(token_hash,account_id,route_revision,destination,credential_hash,expires_at,created_at) SELECT ?,'member',1,?,password_hash,?,? FROM accounts WHERE id='member'").run(hash(recovery),destination,t+600,t);
 const rule={id:rid,enabled:true,name:"POPPŌ member member@poppoo.jp",matchers:[{type:"literal",field:"to",value:"member@poppoo.jp"}],actions:[{type:"forward",value:[destination]}]};
 const provider={getCatchAll:async()=>({enabled:false}),listRules:async()=>[rule],getRule:async()=>rule,getDestination:async()=>({id:did,email:destination,verified:new Date().toISOString()})};
 const {redeemMailAccountRecovery}=await import("../mail-account-recovery.mjs");
 const env={...f.env,POPPOO_MAIL_ACCOUNT_RECOVERY_ENABLED:"true"};
 assert.equal(await redeemMailAccountRecovery(env,recovery,otherPassword,hashPassword,t,provider),true);
 assert.equal(await readSession(f.db,token),null);assert.equal(f.count("sessions","account_id='member'"),0);
 assert.equal(f.count("security_mfa_factors","account_id='member'"),1);
 let after=await f.login("member@poppoo.jp",undefined,"",env,"/login",otherPassword);assert.equal(after.status,401);assert.equal(getToken(after),"");
 after=await f.login("member@poppoo.jp",m.recoveryCodes[1],"",env,"/login",otherPassword);assert.equal(after.status,303);assert.equal(f.proof(getToken(after)).used,1);
});
test("HTTP login cannot reuse an already accepted time-based code",async ctx=>{
 const f=await fixture(ctx),a=await f.open("operator","admin",f.operatorToken),code=await totpCode(a.secret,clock());
 let r=await f.login("operator@example.invalid",code);assert.equal(r.status,303);
 const token=getToken(r);assert.equal(f.proof(token).used,1);
 r=await f.login("linked@poppoo.jp",code);assert.equal(r.status,401);assert.equal(getToken(r),"");
 assert.equal(f.count("sessions","account_id='operator'"),1);
});
