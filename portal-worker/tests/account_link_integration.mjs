// Runs the actual Worker against isolated SQLite and in-memory Git. No network or real credentials.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^(001[0-9]|002[0-9]|003[0-9]|0040)_.*\.sql$/.test(n)).sort())sql.exec(read("migrations/"+name));
class Statement{constructor(q,params=[]){this.q=q;this.params=params;}bind(...p){return new Statement(this.q,p);}async first(col){const r=sql.prepare(this.q).get(...this.params);return col?r?.[col]??null:r??null;}async all(){return {success:true,results:sql.prepare(this.q).all(...this.params)};}async run(){const x=sql.prepare(this.q).run(...this.params);return {success:true,meta:{changes:Number(x.changes)}};}}
const DB={prepare:q=>new Statement(q),async batch(xs){sql.exec("BEGIN");try{const out=[];for(const x of xs)out.push(/\bRETURNING\b/i.test(x.q)||/^\s*SELECT/i.test(x.q)?await x.all():await x.run());sql.exec("COMMIT");return out;}catch(e){sql.exec("ROLLBACK");throw e;}}};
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
const src=read("index.js"),worker=(await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"))).default;
const env={DB,PORTAL_ACCOUNT_LINK_ENABLED:"true",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"true",PORTAL_STAFF_ENABLED:"true",PORTAL_ORGANIZATION_ENABLED:"true",PORTAL_MANAGEMENT_ENABLED:"true",PORTAL_COMMUNICATION_ENABLED:"true",PORTAL_SURVEYS_ENABLED:"true",PORTAL_COLLAB_BOARD_ENABLED:"true",PORTAL_COMMUNICATION_CENTER_ENABLED:"true",PORTAL_MEMBER_SUPPORT_ENABLED:"true",PORTAL_MEMBER_DISCORD_ENABLED:"true",MEMBER_DISCORD_ENCRYPTION_KEY:"a".repeat(64),PASSWORD_PEPPER:"d".repeat(64),PORTAL_PRODUCTION_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"test_fixture"};
const base="https://portal.example.invalid",site="https://rinseishirasu.github.io",headers=t=>({Origin:site,Authorization:"Bearer "+t});
const req=(path,options={},e=env)=>worker.fetch(new Request(base+path,options),e);
const normal=(path,form,t=parent,e=env)=>req(path,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+t+"; __Host-poppoo_csrf="+csrf},body:new URLSearchParams({...form,csrf})},e);
let count=0;const ok=(label,condition)=>{assert.ok(condition,label);console.log("PASS "+label);count++;};
const getRow=(table,id)=>sql.prepare("SELECT * FROM "+table+" WHERE id=?").get(id);
const publicData=k=>JSON.parse(Buffer.from(blobs.get(trees.get(commits.get(head).tree.sha).get("data/"+k+".json")),"base64").toString());

const memberB="e".repeat(64);
const view=(path,t,e=env)=>req(path,{headers:{Cookie:"__Host-poppoo_session="+t}},e);







const mod=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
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
const q=sql.prepare("SELECT * FROM account_link_requests").get();
r=await view("/account/integration",opsToken);ok("owner proof page",r.status===200&&(await r.text()).includes("本人確認して統合"));
const proof={id:q.id,revision:"1",admin_password:pwd,member_password:memberPwd,confirm:"yes"};
sql.prepare("INSERT INTO management_staff(account_id,enabled,actor_id) VALUES(?,1,?)").run(ops,admin);
sql.prepare("INSERT INTO management_staff(account_id,enabled,actor_id) VALUES(?,1,?)").run(a,admin);
r=await normal("/account/link",proof,opsToken);ok("dual manager qualification requires reconciliation",r.status===409);
sql.prepare("UPDATE management_staff SET enabled=0,revision=2,actor_id=? WHERE account_id=?").run(a,admin);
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
r=await view("/admin/account-links",parent);ok("completed link displayed",r.status===200&&(await r.text()).includes("統合済"));
r=await normal("/account/switch",{target:"member",revision:"1"},t);ok("switch to member",r.status===303);
let m=takeToken(r);ok("rotated member session",!!m&&m!==t);
r=await view("/admin",m);ok("member context cannot use admin",r.status===403);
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
r=await normal("/account/switch",{target:"member",revision:"1"},t2);ok("second member switch",r.status===303);
m=takeToken(r);
sql.prepare("UPDATE accounts SET password_hash=? WHERE id=?").run(await mod.hashPassword("New-primary-password-2026",env),ops);
r=await view("/account/integration",m);ok("credential change revokes linked context",r.status===403);
ok("original member identity preserved",sql.prepare("SELECT member_id FROM accounts WHERE id=?").get(a).member_id==="member-a");
ok("no public writes",head===initialHead);
ok("foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log("ACCOUNT LINK AUTH INTEGRATION PASS "+count);
