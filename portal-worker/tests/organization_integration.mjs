// Runs the actual Worker against isolated SQLite and in-memory Git. No network or real credentials.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^(001[0-9]|002[0-9]|003[0-8])_.*\.sql$/.test(n)).sort())sql.exec(read("migrations/"+name));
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
const env={DB,PORTAL_STAFF_ENABLED:"true",PORTAL_ORGANIZATION_ENABLED:"true",PORTAL_MANAGEMENT_ENABLED:"true",PORTAL_COMMUNICATION_ENABLED:"true",PORTAL_SURVEYS_ENABLED:"true",PORTAL_COLLAB_BOARD_ENABLED:"true",PORTAL_COMMUNICATION_CENTER_ENABLED:"true",PORTAL_MEMBER_SUPPORT_ENABLED:"true",PORTAL_MEMBER_DISCORD_ENABLED:"true",MEMBER_DISCORD_ENCRYPTION_KEY:"a".repeat(64),PASSWORD_PEPPER:"d".repeat(64),PORTAL_PRODUCTION_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"test_fixture"};
const base="https://portal.example.invalid",site="https://rinseishirasu.github.io",headers=t=>({Origin:site,Authorization:"Bearer "+t});
const req=(path,options={},e=env)=>worker.fetch(new Request(base+path,options),e);
const normal=(path,form,t=parent,e=env)=>req(path,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+t+"; __Host-poppoo_csrf="+csrf},body:new URLSearchParams({...form,csrf})},e);
let count=0;const ok=(label,condition)=>{assert.ok(condition,label);console.log("PASS "+label);count++;};
const getRow=(table,id)=>sql.prepare("SELECT * FROM "+table+" WHERE id=?").get(id);
const publicData=k=>JSON.parse(Buffer.from(blobs.get(trees.get(commits.get(head).tree.sha).get("data/"+k+".json")),"base64").toString());

const memberB="e".repeat(64);
const view=(path,t,e=env)=>req(path,{headers:{Cookie:"__Host-poppoo_session="+t}},e);






const mod=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64")),pwd="Fixture-organization-password-2026";
sql.prepare("UPDATE accounts SET password_hash=? WHERE id=?").run(await mod.hashPassword(pwd,env),admin);
sql.prepare("INSERT INTO management_staff(account_id,enabled,actor_id) VALUES(?,1,?)").run(b,admin);
const path="/admin/organization",post=(x,t=parent,e=env)=>normal(path,{...x,current:pwd},t,e);
let r=await req("/health");ok("organization health",r.status===200&&(await r.json()).organizationEnabled);
r=await view(path,memberToken);ok("member denied",r.status===403);
r=await view(path,parent,{...env,PORTAL_ORGANIZATION_ENABLED:"false"});ok("flag disabled",r.status===403);
r=await view(path,parent);ok("organization dashboard",r.status===200&&(await r.text()).includes("ORGANIZATION CENTER"));
const dep={kind:"department",id:"",revision:"0",enabled:"1",sort:"1",name:"広報"};
r=await post(dep,memberB);ok("manager cannot create department",r.status===403);
r=await normal(path,{...dep,current:"wrong"});ok("password reauthentication",r.status===403);
r=await post(dep);ok("department created",r.status===303);
const d=sql.prepare("SELECT * FROM organization_departments").get();
r=await post({...dep,name:" 広報 "});ok("duplicate department blocked",r.status===409);
const pos={kind:"position",id:"",revision:"0",enabled:"1",sort:"1",department:d.id,name:"広報担当"};
r=await post(pos);ok("position created",r.status===303);
const p=sql.prepare("SELECT * FROM organization_positions").get();
r=await post({kind:"staff",id:a,revision:"0",enabled:"1",manager_revision:"1"});ok("nonmanager cannot become staff",r.status===409);
r=await post({kind:"staff",id:b,revision:"0",enabled:"1",manager_revision:"1"});ok("staff appointment",r.status===303);
r=await post({kind:"appointment",id:b,revision:"0",enabled:"1",position:p.id,staff_revision:"1"});ok("role appointment",r.status===303);
r=await post({...pos,id:p.id,revision:"1",enabled:"0"});ok("assigned role cannot be disabled",r.status===409);
r=await post({kind:"appointment",id:b,revision:"1",enabled:"0",position:p.id,staff_revision:"1"});ok("role revoked",r.status===303);
r=await post({...pos,id:p.id,revision:"1",enabled:"0"});ok("unused role disabled",r.status===303);
r=await view(path,parent);ok("audit and organization rendered",r.status===200&&(await r.text()).includes("変更履歴"));
ok("no public writes",head===initialHead);
ok("foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log("ORGANIZATION INTEGRATION PASS "+count);

r=await req("/health");ok("staff flag health",r.status===200&&(await r.json()).staffPortalEnabled);
r=await view("/staff",memberToken);ok("ordinary member staff denied",r.status===403);
r=await view("/staff",parent);ok("admin without staff designation denied",r.status===403);
r=await view("/staff",memberB);ok("appointed member staff portal",r.status===200&&(await r.text()).includes("STAFF PORTAL"));
r=await view("/staff/organization",memberB);ok("staff organization chart",r.status===200&&(await r.text()).includes("広報"));
r=await view("/staff/organization",memberToken);ok("direct chart access denied",r.status===403);
r=await view("/staff",memberB,{...env,PORTAL_STAFF_ENABLED:"false"});ok("staff flag disabled",r.status===403);
sql.prepare("UPDATE management_staff SET enabled=0,revision=2,actor_id=? WHERE account_id=?").run(admin,b);
r=await view("/staff",memberB);ok("manager revocation removes staff portal",r.status===403);
r=await view("/staff/organization",memberB);ok("manager revocation removes organization chart",r.status===403);
sql.prepare("UPDATE management_staff SET enabled=1,revision=3,actor_id=? WHERE account_id=?").run(admin,b);
r=await view("/staff",memberB);ok("manager reappointment does not silently restore staff",r.status===403);
sql.prepare("UPDATE organization_staff SET manager_revision=3,revision=2,actor_id=? WHERE account_id=?").run(admin,b);
r=await view("/staff",memberB);ok("explicit staff renewal restores access",r.status===200);
console.log("ORGANIZATION AND STAFF INTEGRATION PASS "+count);
