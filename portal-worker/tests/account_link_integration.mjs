// Runs the actual Worker against isolated SQLite and in-memory Git. No network or real credentials.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^(001[0-9]|002[0-9]|003[0-9]|0040)_.*\.sql$/.test(n)).sort())sql.exec(read("migrations/"+name));
class Statement{constructor(q,params=[]){this.q=q;this.params=params;}bind(...p){return new Statement(this.q,p);}async first(col){const r=sql.prepare(this.q).get(...this.params);return col?r?.[col]??null:r??null;}async all(){return {success:true,results:sql.prepare(this.q).all(...this.params)};}async run(){const x=sql.prepare(this.q).run(...this.params);return {success:true,meta:{changes:Number(x.changes)}};}}
const DB={prepare:q=>new Statement(q),async batch(xs){sql.exec("SAVEPOINT d1_batch");try{const out=[];for(const x of xs)out.push(/\bRETURNING\b/i.test(x.q)||/^\s*SELECT/i.test(x.q)?await x.all():await x.run());sql.exec("RELEASE d1_batch");return out;}catch(e){sql.exec("ROLLBACK TO d1_batch; RELEASE d1_batch");throw e;}}};
if(!crypto.subtle.timingSafeEqual)Object.defineProperty(crypto.subtle,"timingSafeEqual",{value:(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b))});
const hash=t=>createHash("sha256").update(t).digest("hex"),sha=t=>createHash("sha1").update(t).digest("hex"),uid=n=>String(n).padStart(8,"0")+"-0000-4000-8000-000000000000";
const admin=uid(1),a=uid(2),b=uid(3),c=uid(4),parent="a".repeat(64),memberToken="b".repeat(64),csrf="c".repeat(64);
const accounts=[[admin,"admin",null],[a,"member","member-a"],[b,"member","member-b"],[c,"member","member-c"]];
for(const [id,role,m] of accounts)sql.prepare("INSERT INTO accounts(id,email,role,status,password_hash,member_id) VALUES(?,?,?,'active','fixture',?)").run(id,id+"@example.invalid",role,m);
const expiry=Math.floor(Date.now()/1000)+3600;
for(const [t,id] of [[parent,admin],[memberToken,a],["e".repeat(64),b]])sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(t),id,expiry);
const trees=new Map(),commits=new Map(),blobs=new Map();let sequence=0;
const storeBlob=data=>{const id=sha(data);blobs.set(id,data);return id;};
const initial=new Map();
const talents=[{id:"member-a",name:"A",published:true},{id:"member-b",name:"B",published:true},{id:"member-c",name:"C",published:true}];
for(const [name,value] of Object.entries({talents,events:[],news:[],schedule:[]}))initial.set("data/"+name+".json",storeBlob(Buffer.from(JSON.stringify(value)).toString("base64")));
const initialTree=sha("initial-tree"),initialHead=sha("initial-head");trees.set(initialTree,initial);commits.set(initialHead,{sha:initialHead,tree:{sha:initialTree},parents:[]});let head=initialHead,ambiguous=false,failRefBefore=false;
const makeJson=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{"Content-Type":"application/json"}});
const ancestors=id=>{const r=[];while(id){r.push(id);id=commits.get(id)?.parents[0]?.sha;}return r;};
function compare(x,y){const xa=ancestors(x),ya=ancestors(y),common=xa.find(z=>ya.includes(z));if(!common)throw Error("unrelated");const behind=xa.indexOf(common),ahead=ya.indexOf(common);return {status:behind&&ahead?"diverged":behind?"behind":ahead?"ahead":"identical",behind_by:behind,ahead_by:ahead,merge_base_commit:{sha:common}};}
globalThis.fetch=async (input,options={})=>{
 const u=new URL(input),method=options.method||"GET",p=u.pathname.replace("/repos/rinseishirasu/poppoo-official","");
 if(u.origin==="https://rinseishirasu.github.io"){if(u.pathname.endsWith("/data/talents.json"))return makeJson(talents);if(u.pathname.endsWith("/data/schedule.json"))return makeJson([{memberId:"member-a",date:"2099-01-01",time:"12:00",title:"PUBLIC_SCHEDULE",published:true},{memberId:"member-a",date:"2099-01-01",title:"HIDDEN_SCHEDULE",published:false}]);if(u.pathname.endsWith("/data/events.json"))return makeJson([{memberId:"member-a",title:"PUBLIC_EVENT",published:true},{memberId:"member-a",title:"HIDDEN_EVENT",published:false}]);}
 if(u.origin!=="https://api.github.com"||!u.pathname.startsWith("/repos/rinseishirasu/poppoo-official/"))throw Error("Unexpected outbound network");
 const body=options.body?JSON.parse(options.body):null;
 if(p.startsWith("/contents/")&&method==="GET"){const ref=u.searchParams.get("ref"),tree=trees.get(commits.get(ref==="main"?head:ref)?.tree.sha),blob=tree?.get(p.slice(10));return blob?makeJson({sha:blob,encoding:"base64",content:blobs.get(blob)}):makeJson({},404);}
 if(p==="/git/ref/heads/main"&&method==="GET")return makeJson({object:{sha:head}});
 if(p.startsWith("/git/commits/")&&method==="GET"){const v=commits.get(p.split("/").pop());return v?makeJson(v):makeJson({},404);}
 if(p.startsWith("/compare/")&&method==="GET"){const [x,y]=p.slice(9).split("...");return makeJson(compare(x,y==="main"?head:y));}
 if(p==="/git/blobs"&&method==="POST")return makeJson({sha:storeBlob(body.content)});
 if(p==="/git/trees"&&method==="POST"){const t=new Map(trees.get(body.base_tree));for(const x of body.tree){if(x.sha===null){if(!t.has(x.path))return makeJson({},422);t.delete(x.path);}else if(blobs.has(x.sha))t.set(x.path,x.sha);else throw Error("unknown blob");}const id=sha("tree"+ ++sequence);trees.set(id,t);return makeJson({sha:id});}
 if(p==="/git/commits"&&method==="POST"){const id=sha("commit"+ ++sequence);commits.set(id,{sha:id,tree:{sha:body.tree},parents:body.parents.map(sha=>({sha}))});return makeJson({sha:id});}
 if(p==="/git/refs/heads/main"&&method==="PATCH"){assert.equal(body.force,false);if(!ancestors(body.sha).includes(head))return makeJson({},422);if(failRefBefore){failRefBefore=false;throw Error("simulated timeout before update");}head=body.sha;if(ambiguous){ambiguous=false;throw Error("simulated timeout after update");}return makeJson({object:{sha:head}});}
 throw Error("Unexpected Git operation "+method+" "+p);
};
const src=read("index.js"),worker=(await import(new URL("index.js",root))).default;
const env={DB,PORTAL_ACCOUNT_LINK_ENABLED:"true",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"true",PORTAL_STAFF_ENABLED:"true",PORTAL_ORGANIZATION_ENABLED:"true",PORTAL_MANAGEMENT_ENABLED:"true",PORTAL_COMMUNICATION_ENABLED:"true",PORTAL_SURVEYS_ENABLED:"true",PORTAL_COLLAB_BOARD_ENABLED:"true",PORTAL_COMMUNICATION_CENTER_ENABLED:"true",PORTAL_MEMBER_SUPPORT_ENABLED:"true",PORTAL_MEMBER_DISCORD_ENABLED:"true",MEMBER_DISCORD_ENCRYPTION_KEY:"a".repeat(64),PASSWORD_PEPPER:"d".repeat(64),PORTAL_PRODUCTION_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"test_fixture"};
const base="https://portal.example.invalid",site="https://rinseishirasu.github.io",headers=t=>({Origin:site,Authorization:"Bearer "+t});
const req=(path,options={},e=env)=>worker.fetch(new Request(base+path,options),e);
const normal=(path,form,t=parent,e=env)=>req(path,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+t+"; __Host-poppoo_csrf="+csrf},body:new URLSearchParams({...form,csrf})},e);
let count=0;const ok=(label,condition)=>{assert.ok(condition,label);console.log("PASS "+label);count++;};
const getRow=(table,id)=>sql.prepare("SELECT * FROM "+table+" WHERE id=?").get(id);
const publicData=k=>JSON.parse(Buffer.from(blobs.get(trees.get(commits.get(head).tree.sha).get("data/"+k+".json")),"base64").toString());

const memberB="e".repeat(64);
const view=(path,t,e=env)=>req(path,{headers:{Cookie:"__Host-poppoo_session="+t}},e);







const mod=await import(new URL("index.js",root));
const pwd="Fixture-primary-password-2026",memberPwd="Fixture-secondary-password-2026",adminHash=await mod.hashPassword(pwd,env),memberHash=await mod.hashPassword(memberPwd,env);
sql.prepare("UPDATE accounts SET password_hash=? WHERE id=?").run(adminHash,admin);
sql.prepare("UPDATE accounts SET password_hash=? WHERE id=?").run(memberHash,a);
const ops=uid(9),opsToken="9".repeat(64);
sql.prepare("INSERT INTO accounts(id,email,role,status,password_hash) VALUES(?,?,'admin','active',?)").run(ops,"ops@example.invalid",adminHash);
sql.prepare("INSERT INTO administrator_authority(account_id,level,display_name) VALUES(?,'operations','Fixture operator')").run(ops);
sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(opsToken),ops,expiry);
const approval={action:"approve",admin:ops,member:a,current:pwd,confirm:"yes"};
let r=await req("/health");ok("auth schema",r.status===200&&(await r.json()).accountLinkAuthEnabled);
r=await normal("/admin/account-links",approval,memberToken);ok("member approval denied",r.status===403);
r=await normal("/admin/account-links",{...approval,admin},parent);ok("self approval denied",r.status===400);
r=await normal("/admin/account-links",approval,parent);ok("independent approval",r.status===303);
// Repeated cancellation/reapproval is normal administration, not a failed
// password attempt. More than five verified operations must remain possible.
for(let i=0;i<3;i++){
 const pending=sql.prepare("SELECT id,revision FROM account_link_pending WHERE admin_id=?").get(ops);
 ok("cancel approved request "+i,(await normal("/admin/account-links",{action:"cancel",id:pending.id,revision:String(pending.revision),current:pwd,confirm:"yes"},parent)).status===303);
 ok("reissue approved request "+i,(await normal("/admin/account-links",approval,parent)).status===303);
}
const q=sql.prepare("SELECT r.* FROM account_link_requests r JOIN account_link_pending p ON p.id=r.id WHERE r.admin_id=?").get(ops);
r=await view("/account/integration",opsToken);ok("owner proof page",r.status===200&&(await r.text()).includes("本人確認して統合"));
const proof={id:q.id,revision:"1",admin_password:pwd,member_password:memberPwd,confirm:"yes"};
sql.prepare("INSERT INTO management_staff(account_id,enabled,actor_id) VALUES(?,1,?)").run(ops,admin);
sql.prepare("INSERT INTO management_staff(account_id,enabled,actor_id) VALUES(?,1,?)").run(a,admin);
r=await normal("/account/link",proof,opsToken);ok("dual manager qualification requires reconciliation",r.status===409);
sql.prepare("UPDATE management_staff SET enabled=0,revision=2,actor_id=? WHERE account_id=?").run(admin,a);
sql.prepare("INSERT INTO organization_staff(account_id,manager_revision,actor_id) VALUES(?,1,?)").run(ops,admin);

r=await normal("/account/link",proof,parent);ok("other admin cannot activate",r.status===409);
r=await normal("/account/link",{...proof,member_password:"incorrect"},opsToken);ok("both passwords required",r.status===403);
r=await normal("/account/link",proof,opsToken);ok("owner proof activates",r.status===303);
ok("old sessions revoked",sql.prepare("SELECT count(*) AS n FROM sessions WHERE account_id IN (?,?)").get(a,ops).n===0);
ok("secondary credential disabled",sql.prepare("SELECT password_hash FROM accounts WHERE id=?").get(a).password_hash==="linked-secondary-disabled-v1");
r=await normal("/login",{email:a+"@example.invalid",password:memberPwd},"");ok("secondary login blocked",r.status===401);
r=await normal("/login",{email:"ops@example.invalid",password:pwd},"");ok("canonical login",r.status===303);
const takeToken=res=>res.headers.get("Set-Cookie")?.match(/__Host-poppoo_session=([a-f0-9]{64})/)?.[1];
let t=takeToken(r);ok("canonical session issued",!!t);
r=await view("/account/integration",t);let nav=await r.text();ok("operational portals available in designated admin context",r.status===200&&nav.includes('href="/staff"')&&nav.includes('href="/manager"'));
for (const path of ["/staff", "/manager"]) {
  const response = await view(path, t);
  ok("appointed operator opens " + path, response.status === 200);
}
r=await view("/admin/account-links",parent);ok("completed link displayed",r.status===200&&(await r.text()).includes("統合済"));
r=await normal("/account/switch",{target:"member",revision:"1"},t);ok("switch to member",r.status===303);
let m=takeToken(r);ok("rotated member session",!!m&&m!==t);
r=await view("/admin",m);ok("member context cannot use admin",r.status===403);
 // LIVE P3h: use real switched sessions and isolated D1/Git fixtures.
 // Apply remaining migrations inside a rollback-only fixture so legacy
 // account-link recovery migration tests keep their original schema.
 sql.exec("SAVEPOINT streaming_fixture");
 for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^\d{4}_.*\.sql$/.test(n)&&Number(n.slice(0,4))>=41&&Number(n.slice(0,4))<=108).sort())sql.exec(read("migrations/"+name));
 const liveEnv={...env,PORTAL_STREAMING_RECURRING_ENABLED:"true",POPPOO_STREAMING_SESSION_ENABLED:"true"};
 const livePost=(action,fields,token,e=liveEnv)=>normal("/schedule/live/"+action,fields,token,e);
 const startFields={requestId:"linked-live-start"};
 ok("LIVE rejects revoked admin context",(await livePost("adhoc",startFields,t)).status===403);
 ok("LIVE rejects active admin context",(await livePost("adhoc",startFields,parent)).status===403);
 ok("LIVE feature disabled",(await livePost("adhoc",startFields,m,{...liveEnv,POPPOO_STREAMING_SESSION_ENABLED:"false"})).status===404);
 const badCsrf=await req("/schedule/live/adhoc",{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+m+"; __Host-poppoo_csrf="+csrf},body:new URLSearchParams({...startFields,csrf:"f".repeat(64)})},liveEnv);
 ok("LIVE CSRF mismatch rejected",badCsrf.status===403);
 ok("LIVE linked member starts",(await livePost("adhoc",startFields,m)).status===303);
 const activeLive=sql.prepare("SELECT * FROM streaming_session_history WHERE member_id=?").get("member-a");
 ok("LIVE original member owns session",activeLive.account_id===a&&activeLive.schedule_id.startsWith("adhoc-"));
 const urlFields={id:activeLive.schedule_id,requestId:"linked-url",sessionRevision:"1",urlRevision:"0",url:"https://reality.app/viewer/123"};
 ok("LIVE URL rejects other member",(await livePost("url",urlFields,memberB)).status===409);
 ok("LIVE URL rejects invalid link",(await livePost("url",{...urlFields,url:"https://evil.invalid"},m)).status===400);
 ok("LIVE URL linked member saves",(await livePost("url",urlFields,m)).status===303);
 ok("LIVE URL stale update rejected",(await livePost("url",{...urlFields,requestId:"stale-url"},m)).status===409);
 ok("LIVE URL removal",(await livePost("url",{...urlFields,requestId:"clear-url",urlRevision:"1",url:""},m)).status===303);
 ok("LIVE duplicate rejected",(await livePost("adhoc",{requestId:"duplicate-live"},m)).status===409);
 const liveFields={id:activeLive.schedule_id,revision:"fixture",expectedRevision:"1",requestId:"linked-live-end"};
 ok("LIVE other member cannot end",(await livePost("end",{...liveFields,confirm:"yes"},memberB)).status===409);
 ok("LIVE confirmation required",(await livePost("end",liveFields,m)).status===400);
 ok("LIVE linked member ends",(await livePost("end",{...liveFields,confirm:"yes"},m)).status===303);
 ok("LIVE ended session not revived",(await livePost("extend",{...liveFields,requestId:"late-extend",expectedRevision:"2",minutes:"30"},m)).status===409);
 ok("LIVE ordinary member starts",(await livePost("adhoc",{requestId:"ordinary-start"},memberB)).status===303);
 sql.exec("ROLLBACK TO streaming_fixture; RELEASE streaming_fixture");

r=await view("/staff",m);ok("member context does not inherit staff access",r.status===403);
r=await view("/manager",m);ok("member context does not inherit manager access",r.status===403);
r=await view("/account/integration",m);ok("guidance to operational context",r.status===200&&(await r.text()).includes("上のモード切替後に利用できます"));
r=await view("/account/integration",m);ok("member sees canonical login",r.status===200&&(await r.text()).includes("ops@example.invalid"));
r=await view("/account/integration",t);ok("old admin token revoked",r.status===403);
r=await normal("/account/password",{current:memberPwd,password:"New-fixture-password-2026",confirm:"New-fixture-password-2026"},m);ok("secondary password change blocked",r.status===403);
r=await normal("/account/switch",{target:"admin",revision:"1",current:"incorrect"},m);ok("admin reauth required",r.status===403);
r=await normal("/account/switch",{target:"admin",revision:"1",current:pwd},m);ok("admin context restored with proof",r.status===303);
let t2=takeToken(r);ok("admin token rotated",!!t2&&t2!==m);
r=await view("/account/integration",m);ok("old member token revoked",r.status===403);
// Move the operational appointment to the other principal while the link is active.
const setManager = sql.prepare("UPDATE management_staff SET enabled=?, revision=revision+1, actor_id=? WHERE account_id=?");
setManager.run(0, admin, ops);
setManager.run(1, admin, a);
sql.prepare("INSERT INTO organization_staff(account_id,manager_revision,actor_id) VALUES(?,3,?)").run(a, admin);
const adminNavigation = await (await view("/account/integration", t2)).text();
ok("admin directed to appointed member mode", adminNavigation.includes("（所属ライバーモード）") && !adminNavigation.includes('href="/staff"') && !adminNavigation.includes('href="/manager"'));
for (const path of ["/staff", "/manager"]) {
  ok("former appointment loses " + path, (await view(path, t2)).status === 403);
}
r=await normal("/account/switch",{target:"member",revision:"1"},t2);ok("second member switch",r.status===303);
m=takeToken(r);
const memberNavigation = await (await view("/account/integration", m)).text();
for (const path of ["/staff", "/manager"]) {
  ok("appointed member can navigate to " + path, memberNavigation.includes('href="' + path + '"') && (await view(path, m)).status === 200);
}
ok("operational appointment preserves member role", (await view("/admin", m)).status === 403);
sql.prepare("UPDATE accounts SET password_hash=? WHERE id=?").run(await mod.hashPassword("New-primary-password-2026",env),ops);
r=await view("/account/integration",m);ok("credential change revokes linked context",r.status===403);
ok("original member identity preserved",sql.prepare("SELECT member_id FROM accounts WHERE id=?").get(a).member_id==="member-a");
// Apply the migration to a database with real link history, as in an upgrade.
const historyBefore=sql.prepare("SELECT * FROM account_link_lifecycle ORDER BY id").all();
env.PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED="true";
ok("missing recovery migration gates health",(await req("/health")).status===503);
ok("missing recovery schema explicitly reported",(await (await req("/health")).json()).recoverySchemaReady===false);
sql.exec(read("migrations/0041_account_link_recovery.sql"));
assert.deepEqual(sql.prepare("SELECT * FROM account_link_lifecycle ORDER BY id").all(),historyBefore);
ok("recovery schema ready",(await (await req("/health")).json()).accountRecoveryEnabled);
ok("recovery schema visible with flag disabled",(await (await req("/health",{}, {...env,PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED:"false"})).json()).recoverySchemaReady===true);
const path="/admin/account-links/recovery",password="New-independent-member-password-2026";
const issue=(revision,last_issue="",t=parent,overrides={})=>normal(path,{id:q.id,revision,last_issue,current:pwd,confirm:"yes",...overrides},t);
const redeem=token=>normal("/activate",{token,password,confirm:password},"");
const readCode=async response=>{
  assert.equal(response.status,200);
  assert.match(response.headers.get("Cache-Control"),/no-store/);
  return (await response.text()).match(/<code>([a-f0-9]{64})<\/code>/)[1];
};
for(const suspended of [false,true]){
  sql.exec("SAVEPOINT recovery_case");
  if(suspended)sql.prepare("UPDATE accounts SET status='suspended' WHERE id=?").run(a);
  const revision=suspended?"2":"1";
  ok("ordinary member cannot issue recovery",(await issue(revision,"",memberB)).status===403);
  ok("wrong administrator password rejected",(await issue(revision,"",parent,{current:"incorrect"})).status===403);
  const beforeRecovery=await normal("/login",{email:"ops@example.invalid",password:"New-primary-password-2026"},"");
  const primaryToken=takeToken(beforeRecovery);
  assert.ok(primaryToken);
  ok("feature off rejects issuance",(await normal(path,{id:q.id,revision,last_issue:"",current:pwd,confirm:"yes"},parent,{...env,PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED:"false"})).status===403);
  const code1=await readCode(await issue(revision));
  ok("issuing code revokes existing admin session",(await view("/account/integration",primaryToken)).status===403);
  ok("recovery disabled rejects redemption",(await normal("/activate",{token:code1,password,confirm:password},"",{...env,PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED:"false"})).status===400);
  ok("stale recovery form rejected",(await issue(revision)).status===409);
  const first=sql.prepare("SELECT id,token_hash FROM account_link_recovery_issues WHERE link_id=?").get(q.id);
  assert.equal(first.token_hash,hash(code1));
  const code2=await readCode(await issue("2",first.id));
  ok("replaced code rejected",(await redeem(code1)).status===400);
  // Time-dependent view also rejects a cryptographically valid but expired code.
  sql.function("unixepoch",()=>expiry+7200);
  ok("expired code rejected",(await redeem(code2)).status===400);
  sql.function("unixepoch",()=>Math.floor(Date.now()/1000));
  sql.exec("SAVEPOINT subsequent_change");
  sql.prepare("UPDATE accounts SET email=? WHERE id=?").run("changed@example.invalid",a);
  ok("post-issue account change invalidates code",(await redeem(code2)).status===400);
  sql.exec("ROLLBACK TO subsequent_change; RELEASE subsequent_change");
  sql.exec("SAVEPOINT failed_update");
  sql.exec("CREATE TRIGGER fixture_fail_recovery BEFORE UPDATE OF password_hash ON accounts BEGIN SELECT RAISE(ABORT,'fixture failure'); END");
  assert.equal((await redeem(code2)).status,503);
  ok("failed credential write rolls back unlink",!!getRow("account_links",q.id)&&!sql.prepare("SELECT 1 FROM account_link_releases").get());
  sql.exec("ROLLBACK TO failed_update; RELEASE failed_update");
  const before=sql.prepare("SELECT enabled FROM management_staff WHERE account_id=?").get(a).enabled;
  ok("member redeems fresh code",(await redeem(code2)).status===303);
  ok("second redemption denied",(await redeem(code2)).status===400);
  assert.equal(getRow("accounts",a).status,"active");
  assert.equal(getRow("accounts",a).member_id,"member-a");
  assert.equal(sql.prepare("SELECT enabled FROM management_staff WHERE account_id=?").get(a).enabled,before);
  assert.equal(sql.prepare("SELECT new_state FROM account_link_lifecycle WHERE link_id=? ORDER BY id DESC LIMIT 1").get(q.id).new_state,"released");
  const ledger=await (await view("/admin/account-links",parent)).text();
  ok("admin ledger records completed unlink",ledger.includes("統合解除済"));
  ok("old member password stays invalid",(await normal("/login",{email:a+"@example.invalid",password:memberPwd},"")).status===401);
  const login=await normal("/login",{email:a+"@example.invalid",password},"");
  ok("independent member login succeeds",login.status===303&&!!takeToken(login));
  ok("recovered member cannot enter ADMIN CENTER",(await view("/admin",takeToken(login))).status===403);
  ok("new link requires fresh approval",(await normal("/admin/account-links",approval,parent)).status===303);
  ok("new approval does not restore old link",!getRow("account_links",q.id));
  assert.equal(sql.prepare("PRAGMA foreign_key_check").all().length,0);
  sql.exec("ROLLBACK TO recovery_case; RELEASE recovery_case");
}
// Five failed password attempts are still enforced across both operations.
const passwordBucket=hash("account-link-admin:"+admin),opsBucket=hash("account-link-admin-operations:"+admin);
const failed={...approval,current:"incorrect"};
const before=sql.prepare("SELECT COUNT(*) AS n FROM account_link_requests").get().n;
for(let i=0;i<5;i++)ok("failed preapproval password "+i,(await normal("/admin/account-links",failed,parent)).status===403);
r=await normal("/admin/account-links",{action:"cancel",id:q.id,revision:"1",current:pwd,confirm:"yes"},parent);
ok("shared password limit across cancellation and approval",r.status===429&&Number(r.headers.get("Retry-After"))>0&&(await r.text()).includes("操作回数の上限"));
ok("throttled requests do not mutate approvals",sql.prepare("SELECT COUNT(*) AS n FROM account_link_requests").get().n===before);
sql.prepare("UPDATE login_limits SET window_until=? WHERE bucket_hash=?").run(Math.floor(Date.now()/1000)-1,passwordBucket);
sql.prepare("UPDATE login_limits SET attempts=30 WHERE bucket_hash=?").run(opsBucket);
r=await normal("/admin/account-links",approval,parent);
ok("total operation cap retained",r.status===429&&Number(r.headers.get("Retry-After"))>0&&(await r.text()).includes("管理画面へ戻る"));
ok("operation cap checked before password reservation",sql.prepare("SELECT window_until FROM login_limits WHERE bucket_hash=?").get(passwordBucket).window_until<Math.floor(Date.now()/1000));
ok("no public writes",head===initialHead);
ok("foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log("ACCOUNT LINK AUTH INTEGRATION PASS "+count);
