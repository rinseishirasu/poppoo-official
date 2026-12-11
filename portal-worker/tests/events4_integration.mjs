// Runs the actual Worker against isolated SQLite and in-memory Git. No network or real credentials.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^(001[0-4])_.*\.sql$/.test(n)).sort())sql.exec(read("migrations/"+name));
class Statement{constructor(q,params=[]){this.q=q;this.params=params;}bind(...p){return new Statement(this.q,p);}async first(col){const r=sql.prepare(this.q).get(...this.params);return col?r?.[col]??null:r??null;}async all(){return {success:true,results:sql.prepare(this.q).all(...this.params)};}async run(){const changes=sql.prepare("SELECT total_changes() AS n");
 const before=changes.get().n;
 sql.prepare(this.q).run(...this.params);
 return {success:true,meta:{changes:changes.get().n-before}};}}
const DB={prepare:q=>new Statement(q),async batch(xs){sql.exec("BEGIN");try{const out=[];for(const x of xs)out.push(/\bRETURNING\b/i.test(x.q)||/^\s*SELECT/i.test(x.q)?await x.all():await x.run());sql.exec("COMMIT");return out;}catch(e){sql.exec("ROLLBACK");throw e;}}};
if(!crypto.subtle.timingSafeEqual)Object.defineProperty(crypto.subtle,"timingSafeEqual",{value:(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b))});
const hash=t=>createHash("sha256").update(t).digest("hex"),sha=t=>createHash("sha1").update(t).digest("hex"),uid=n=>String(n).padStart(8,"0")+"-0000-4000-8000-000000000000";
const admin=uid(1),a=uid(2),b=uid(3),c=uid(4),parent="a".repeat(64),memberToken="b".repeat(64),csrf="c".repeat(64);
const accounts=[[admin,"admin",null],[a,"member","member-a"],[b,"member","member-b"],[c,"member","member-c"]];
for(const [id,role,m] of accounts)sql.prepare("INSERT INTO accounts(id,email,role,status,password_hash,member_id) VALUES(?,?,?,'active','fixture',?)").run(id,id+"@example.invalid",role,m);
const expiry=Math.floor(Date.now()/1000)+3600;
for(const [t,id] of [[parent,admin],[memberToken,a]])sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(t),id,expiry);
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
const env={DB,PASSWORD_PEPPER:"d".repeat(64),PORTAL_PRODUCTION_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"test_fixture"};
const base="https://portal.example.invalid",site="https://rinseishirasu.github.io",headers=t=>({Origin:site,Authorization:"Bearer "+t});
const req=(path,options={},e=env)=>worker.fetch(new Request(base+path,options),e);
const normal=(path,form,t=parent,e=env)=>req(path,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+t+"; __Host-poppoo_csrf="+csrf},body:new URLSearchParams({...form,csrf})},e);
let count=0;const ok=(label,condition)=>{assert.ok(condition,label);console.log("PASS "+label);count++;};
const getRow=(table,id)=>sql.prepare("SELECT * FROM "+table+" WHERE id=?").get(id);
const publicData=k=>JSON.parse(Buffer.from(blobs.get(trees.get(commits.get(head).tree.sha).get("data/"+k+".json")),"base64").toString());
let r=await req("/health");ok("migration health",r.status===200&&(await r.json()).schemaReady);
r=await req("/cms/events",{headers:{Origin:"https://evil.example",Authorization:"Bearer "+parent}});ok("foreign origin rejected",r.status===403&&!r.headers.get("Access-Control-Allow-Origin"));
r=await req("/cms/events",{method:"OPTIONS",headers:{Origin:site}});ok("allowed preflight",r.status===204&&r.headers.get("Access-Control-Allow-Origin")===site&&!r.headers.get("Access-Control-Allow-Credentials"));
const customSite="https://poppoo.jp",customEnv={...env,PORTAL_CMS_PUBLIC_ORIGIN:customSite};
r=await req("/cms/events",{method:"OPTIONS",headers:{Origin:customSite}});ok("custom origin denied before cutover",r.status===403&&!r.headers.get("Access-Control-Allow-Origin"));
r=await req("/cms/events",{method:"OPTIONS",headers:{Origin:customSite}},customEnv);ok("custom domain preflight",r.status===204&&r.headers.get("Access-Control-Allow-Origin")===customSite&&!r.headers.get("Access-Control-Allow-Credentials"));
r=await req("/cms/events",{method:"OPTIONS",headers:{Origin:site}},customEnv);ok("legacy origin denied after cutover",r.status===403&&!r.headers.get("Access-Control-Allow-Origin"));
for(const value of ["*","https://poppoo.jp.evil.example","https://poppoo.jp/","https://admin.poppoo.jp"]){
 r=await req("/cms/events",{method:"OPTIONS",headers:{Origin:customSite}},{...env,PORTAL_CMS_PUBLIC_ORIGIN:value});ok("invalid origin setting fails closed: "+value,r.status===403&&!r.headers.get("Access-Control-Allow-Origin"));
}
r=await normal("/admin/events/connect",{challenge:"f".repeat(64),confirm:"yes"},parent,customEnv);const customHtml=await r.text();ok("custom domain scoped grant targets configured origin",r.status===200&&customHtml.includes(',"https://poppoo.jp");')&&!customHtml.includes(site));
const challenge="e".repeat(64);
r=await normal("/admin/events/connect",{challenge,confirm:"yes"},memberToken);ok("member cannot delegate",r.status===403);
r=await req("/admin/events/connect",{method:"POST",headers:{Origin:base,Cookie:"__Host-poppoo_session="+parent},body:new URLSearchParams({challenge,confirm:"yes"})});ok("delegation requires CSRF",r.status===403);
r=await normal("/admin/events/connect",{challenge,confirm:"yes"});let h=await r.text();const token=/"token":"([a-f0-9]{64})"/.exec(h)?.[1];ok("explicit scoped grant",r.status===200&&!!token&&token!==parent&&h.includes(site)&&h.includes(challenge));
const get=path=>req("/cms/events"+path,{headers:headers(token)});
const post=(op,fields)=>req("/cms/events/"+op,{method:"POST",headers:headers(token),body:fields instanceof FormData?fields:new URLSearchParams(fields)});
r=await get("");ok("scoped event read",r.status===200&&(await r.json()).members.length===3);
r=await post("account-delete",{id:a});ok("other operations unavailable",r.status===404);
r=await req("/admin/events",{headers:headers(token)});ok("scoped bearer cannot use portal session routes",r.status===403);
const event={title:"Fixture event",kind:"app",organizer:"",start:"2099-01-01T09:00",end:"2099-01-02T09:00",url:"",confirm:"yes"};
r=await post("master-create",event);ok("create master through CMS",r.status===200);
const master=sql.prepare("SELECT * FROM event_masters WHERE title=?").get(event.title);
r=await post("master-create",{...event,title:"Ｆｉｘｔｕｒｅ　ｅｖｅｎｔ"});ok("duplicate master blocked",r.status===409);
let f=new URLSearchParams({masterId:master.id,masterRevision:String(master.revision),style:"serious",visibility:"public",adminConfirm:"yes"});f.append("accountIds",a);f.append("accountIds",b);
r=await req("/cms/events/bulk-add",{method:"POST",headers:headers(token),body:f});ok("bulk participant creation",r.status===200&&sql.prepare("SELECT count(*) n FROM participation_events WHERE master_id=?").get(master.id).n===2);
r=await req("/cms/events/bulk-add",{method:"POST",headers:headers(token),body:f});ok("bulk duplicate stops entire request",r.status===409);
const pa=sql.prepare("SELECT * FROM participation_events WHERE account_id=?").get(a);
r=await post("edit",{id:pa.id,revision:String(pa.revision),accountId:a,masterId:master.id,masterRevision:"1",style:"serious",goal:"Goal A",message:"Message A",result:"",visibility:"public",adminConfirm:"yes"});ok("individual participant edit",r.status===200&&JSON.parse(getRow("participation_events",pa.id).payload).goal==="Goal A");
const pb=sql.prepare("SELECT * FROM participation_events WHERE account_id=?").get(b);
for(const id of [pa.id,pb.id]){const p=getRow("participation_events",id);r=await post("publish",{id,revision:String(p.revision),confirm:"yes",note:""});ok("approved participant publication "+id,r.status===200&&getRow("participation_events",id).state==="published");}
ok("Git datasets published",publicData("events").length===2&&publicData("news").length===2&&publicData("events").some(e=>e.goal==="Goal A"));
const newsBefore=publicData("news").map(n=>n.id).sort().join(",");
r=await post("master-edit",{...event,masterId:master.id,masterRevision:"1",title:"Corrected fixture",publicConfirm:"yes"});ok("published common correction",r.status===200&&getRow("event_masters",master.id).title==="Corrected fixture"&&publicData("events").every(e=>e.title==="Corrected fixture")&&publicData("news").map(n=>n.id).sort().join(",")===newsBefore);
const newsBody=JSON.stringify(publicData("news"));
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2u0AAAAASUVORK5CYII=","base64");
let upload=new FormData();for(const [k,v] of Object.entries({masterId:master.id,masterRevision:"2",imageRevision:"0",confirm:"yes"}))upload.append(k,v);upload.append("image",new Blob([png],{type:"image/png"}),"fixture.png");
r=await post("master-image-save",upload);ok("published shared image upload",r.status===200&&publicData("events").every(e=>e.masterImage?.endsWith(".png"))&&JSON.stringify(publicData("news"))===newsBody);
const imagePath=publicData("events")[0].masterImage;ok("shared image path exists",trees.get(commits.get(head).tree.sha).has(imagePath));
r=await post("master-image-save",{masterId:master.id,masterRevision:"2",imageRevision:"1",removeImage:"yes",confirm:"yes"});ok("published shared image removal",r.status===200&&publicData("events").every(e=>!e.masterImage)&&!trees.get(commits.get(head).tree.sha).has(imagePath)&&JSON.stringify(publicData("news"))===newsBody);
ambiguous=true;r=await post("master-edit",{...event,masterId:master.id,masterRevision:"2",title:"Ambiguous correction",publicConfirm:"yes"});ok("ambiguous Git result locks job",r.status===409&&getRow("event_masters",master.id).revision===2&&publicData("events").every(e=>e.title==="Ambiguous correction"));
let job=sql.prepare("SELECT * FROM event_master_jobs WHERE state='ready'").get();
const recovery={...env,PORTAL_MAINTENANCE:"true",PORTAL_RECOVERY_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"false"};
r=await normal("/admin/events/master-reconcile",{jobId:job.id},parent,recovery);ok("positive reconciliation in maintenance",r.status===303&&getRow("event_masters",master.id).title==="Ambiguous correction");
failRefBefore=true;r=await post("master-edit",{...event,masterId:master.id,masterRevision:"3",title:"Not applied",publicConfirm:"yes"});ok("unapplied commit leaves lock",r.status===409&&getRow("event_masters",master.id).revision===3);
job=sql.prepare("SELECT * FROM event_master_jobs WHERE state='ready'").get();
r=await normal("/admin/events/master-recover",{jobId:job.id,confirm:"yes"},parent,recovery);ok("fresh job cannot be cancelled",r.status===409&&getRow("event_master_jobs",job.id).state==="ready");
assert.throws(()=>sql.prepare("UPDATE event_master_jobs SET created_at=datetime('now','-20 minutes') WHERE id=?").run(job.id),/invalid master job transition/);
// Simulate elapsed time only in this fixture's read adapter, not the schema or production SQL.
const originalPrepare=DB.prepare;
DB.prepare=q=>originalPrepare(q.replace("created_at<=datetime('now','-15 minutes')","created_at<=datetime('now','+1 minute')"));
const treeBefore=commits.get(head).tree.sha;
r=await normal("/admin/events/master-recover",{jobId:job.id,confirm:"yes"},parent,recovery);ok("safe negative recovery fence",r.status===303&&getRow("event_master_jobs",job.id).state==="cancelled"&&commits.get(head).tree.sha===treeBefore&&getRow("event_masters",master.id).title==="Ambiguous correction");DB.prepare=originalPrepare;

{
 const past={...event,title:"Expired event fixture",start:"2000-01-01T09:00",end:"2000-01-02T09:00"};
 r=await post("master-create",past);ok("expiry historical master created by operator",r.status===200);
 const expired=sql.prepare("SELECT * FROM event_masters WHERE title=?").get(past.title);
 const body=new URLSearchParams({masterId:expired.id,masterRevision:String(expired.revision),style:"normal",visibility:"private",adminConfirm:"yes"});body.append("accountIds",a);
 r=await req("/cms/events/bulk-add",{method:"POST",headers:headers(token),body});ok("expiry historical participation retained",r.status===200);
 const view=(path,t)=>req(path,{headers:{Cookie:"__Host-poppoo_session="+t}});
 r=await view("/events",memberToken);let html=await r.text();ok("expiry member list excludes past and retains future",r.status===200&&!html.includes(past.title)&&html.includes("Ambiguous correction"));
 r=await view("/events?master="+expired.id,memberToken);html=await r.text();ok("expiry direct selection cannot display historical master",r.status===200&&!html.includes(past.title));
 r=await view("/events?q="+encodeURIComponent(past.title),memberToken);html=await r.text();ok("expiry catalog search excludes past",r.status===200&&!html.includes("<h3>"+past.title+"</h3>")&&!html.includes("/events?master="+expired.id)&&html.includes("該当するイベントはありません。"));
 r=await view("/admin/events?master="+expired.id,parent);html=await r.text();ok("expiry admin history remains accessible",r.status===200&&html.includes(past.title));
 ok("expiry read filters do not delete data",sql.prepare("SELECT count(*) n FROM participation_events WHERE master_id=?").get(expired.id).n===1);
}
sql.prepare("DELETE FROM sessions WHERE token_hash=?").run(hash(parent));r=await get("");ok("parent logout revokes CMS grant",r.status===401);
ok("no foreign key violations",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log(count+" isolated Worker/SQLite/Git simulation checks passed.");
