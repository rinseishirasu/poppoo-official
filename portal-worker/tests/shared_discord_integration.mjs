// Runs the actual Worker against isolated SQLite and in-memory Git. No network or real credentials.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^(001[0-9]|002[0-7])_.*\.sql$/.test(n)).sort())sql.exec(read("migrations/"+name));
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
 if(u.origin==="https://rinseishirasu.github.io"&&u.pathname.endsWith("/data/talents.json"))return makeJson(talents);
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
const env={DB,PORTAL_COMMUNICATION_ENABLED:"true",PORTAL_SURVEYS_ENABLED:"true",PORTAL_COLLAB_BOARD_ENABLED:"true",PORTAL_COMMUNICATION_CENTER_ENABLED:"true",PORTAL_MEMBER_DISCORD_ENABLED:"true",MEMBER_DISCORD_ENCRYPTION_KEY:"a".repeat(64),PASSWORD_PEPPER:"d".repeat(64),PORTAL_PRODUCTION_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"test_fixture"};
const base="https://portal.example.invalid",site="https://rinseishirasu.github.io",headers=t=>({Origin:site,Authorization:"Bearer "+t});
const req=(path,options={},e=env)=>worker.fetch(new Request(base+path,options),e);
const normal=(path,form,t=parent,e=env)=>req(path,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+t+"; __Host-poppoo_csrf="+csrf},body:new URLSearchParams({...form,csrf})},e);
let count=0;const ok=(label,condition)=>{assert.ok(condition,label);console.log("PASS "+label);count++;};
const getRow=(table,id)=>sql.prepare("SELECT * FROM "+table+" WHERE id=?").get(id);
const publicData=k=>JSON.parse(Buffer.from(blobs.get(trees.get(commits.get(head).tree.sha).get("data/"+k+".json")),"base64").toString());

const memberB="e".repeat(64);
const view=(path,t,e=env)=>req(path,{headers:{Cookie:"__Host-poppoo_session="+t}},e);




const sent=[];
const webhook="https://discord.com/api/webhooks/123456789012345678/"+"y".repeat(40);
Object.assign(env,{PORTAL_DISCORD_ENABLED:"true",PORTAL_COMMUNICATION_SHARED_DISCORD_ENABLED:"true",DISCORD_WEBHOOK_URL:webhook});
const oldFetch=globalThis.fetch;
globalThis.fetch=async(input,options={})=>{
 if(String(input)===webhook+"?wait=true"){sent.push(JSON.parse(options.body));return new Response("{}",{status:200});}
 return oldFetch(input,options);
};
const tick=async(e=env)=>{const pending=[];await worker.scheduled({},e,{waitUntil:p=>pending.push(p)});await Promise.all(pending);};
let settingsResponse=await req("/admin/notifications",{headers:{Cookie:"__Host-poppoo_session="+parent}});let settingsHtml=await settingsResponse.text();ok("A13 admin notification channels",settingsResponse.status===200&&settingsHtml.includes("通知設定・配信経路")&&settingsHtml.includes("全体向けDiscord")&&!settingsHtml.includes(webhook));
settingsResponse=await req("/admin/notifications",{headers:{Cookie:"__Host-poppoo_session="+memberToken}});ok("A13 admin settings restricted",settingsResponse.status===403);
let r=await req("/health");ok("shared notification schema",r.status===200&&(await r.json()).communicationSharedDiscordEnabled);
r=await normal("/admin/notice-create",{title:"PUBLIC_FIXTURE",body:"Public body",priority:"normal",published:"1"});ok("global announcement",r.status===303);
r=await normal("/admin/notice-target-save",{title:"PRIVATE_FIXTURE",body:"Private body",priority:"urgent",published:"1",recipient:a});ok("individual announcement",r.status===303);
const survey={title:"Survey public",question:"Question",kind:"single",options:"A\nB"};
r=await normal("/admin/surveys/create",{...survey,recipient:""});ok("all member survey",r.status===303);
r=await normal("/admin/surveys/create",{...survey,title:"Survey private",recipient:a});ok("individual survey",r.status===303);
for(const s of sql.prepare("SELECT id FROM communication_surveys").all()){r=await normal("/admin/surveys/state",{id:s.id,state:"open"});ok("survey opens",r.status===303);}
r=await normal("/collab-board/create",{title:"Collab public",body:"Test board",capacity:"1",deadline:"2099-01-01T00:00"},memberToken);ok("recruitment created",r.status===303);
await tick({...env,PORTAL_COMMUNICATION_SHARED_DISCORD_ENABLED:"false"});ok("shared feature disabled",sent.length===0);
await tick();ok("three shared notifications",sent.length===3);
const keys=sql.prepare("SELECT event_key,state FROM communication_shared_deliveries ORDER BY event_key").all();
ok("shared receipts only eligible events",keys.length===3&&keys.every(k=>k.state==="sent")&&keys.map(k=>k.event_key.split(":")[0]).join(",")==="board,global,survey");
ok("shared payload excludes private and public bodies",sent.every(p=>p.allowed_mentions.parse.length===0&&!/FIXTURE|Private body|Public body|Question|Test board/.test(JSON.stringify(p))));
await tick();ok("shared deduplication",sent.length===3);
await tick({...env,PORTAL_MAINTENANCE:"true"});ok("maintenance suppresses delivery",sent.length===3);
assert.equal(sql.prepare("PRAGMA foreign_key_check").all().length,0);ok("full migration foreign keys",true);
console.log("COMMUNICATION SHARED PASS "+count);
