// Runs the actual Worker against isolated SQLite and in-memory Git. No network or real credentials.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^00[0-9]{2}_.*\.sql$/.test(n)&&Number(n.slice(0,4))<=96).sort())sql.exec(read("migrations/"+name));
class Statement{constructor(q,params=[]){this.q=q;this.params=params;}bind(...p){return new Statement(this.q,p);}async first(col){const r=sql.prepare(this.q).get(...this.params);return col?r?.[col]??null:r??null;}async all(){return {success:true,results:sql.prepare(this.q).all(...this.params)};}async run(){const x=sql.prepare(this.q).run(...this.params);return {success:true,meta:{changes:Number(x.changes)}};}}
const DB={prepare:q=>new Statement(q),async batch(xs){sql.exec("BEGIN");try{const out=[];for(const x of xs)out.push(/\bRETURNING\b/i.test(x.q)||/^\s*SELECT/i.test(x.q)?await x.all():await x.run());sql.exec("COMMIT");return out;}catch(e){sql.exec("ROLLBACK");throw e;}}};
if(!crypto.subtle.timingSafeEqual)Object.defineProperty(crypto.subtle,"timingSafeEqual",{value:(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b))});
const hash=t=>createHash("sha256").update(t).digest("hex"),sha=t=>createHash("sha1").update(t).digest("hex"),uid=n=>String(n).padStart(8,"0")+"-0000-4000-8000-000000000000";
const admin=uid(1),a=uid(2),b=uid(3),c=uid(4),parent="a".repeat(64),memberToken="b".repeat(64),csrf="c".repeat(64);
const accounts=[[admin,"admin",null],[a,"member","member-a"],[b,"member","member-b"],[c,"member","member-c"]];
for(const [id,role,m] of accounts)sql.prepare("INSERT INTO accounts(id,email,role,status,password_hash,member_id) VALUES(?,?,?,'active','fixture',?)").run(id,id+"@example.invalid",role,m);
const expiry=Math.floor(Date.now()/1000)+3600;
for(const [t,id] of [[parent,admin],[memberToken,a],["e".repeat(64),b]])sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(t),id,expiry);
const source=read("index.js"),worker=(await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"))).default;
const env={DB,PASSWORD_PEPPER:"d".repeat(64),PORTAL_PRODUCTION_ENABLED:"true",PORTAL_MEMBER_MODE_ENABLED:"true",PORTAL_OFFICIAL_PROJECTS_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"fixture"};
let outbound=0;globalThis.fetch=async()=>{outbound++;throw Error("unexpected outbound network");};
const base="https://portal.example.invalid",project=uid(50),path="/admin/projects",cookie=t=>"__Host-poppoo_session="+t+"; __Host-poppoo_csrf="+csrf;
const get=(url,t=parent,e=env)=>worker.fetch(new Request(base+url,{headers:{Cookie:cookie(t)}}),e);
const post=(data,t=parent,e=env)=>worker.fetch(new Request(base+path,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:cookie(t)},body:new URLSearchParams({...data,csrf})}),e);
sql.prepare("INSERT INTO official_projects(id,title,body,deadline,actor_id) VALUES(?,?,?,?,?)").run(project,"Fixture","PRIVATE_INTERNAL",Math.floor(Date.now()/1000)+86400,admin);
const due=new Date(Date.now()+32400000+3600000).toISOString().slice(0,16),fields={id:project,action:"public-reserve",revision:"1",publicationRevision:"0",publicTitle:"<approved>",publicSummary:"PRIVATE_RESERVATION",dueAt:due,confirm:"yes"};
const view=path+"?id="+project;
let r=await get(view);assert.equal(r.status,200);assert.match(await r.text(),/公開予約管理/);
assert.equal((await get(view,memberToken)).status,403);
assert.equal((await post(fields,memberToken)).status,403);
assert.equal((await post({...fields,confirm:""})).status,400);
assert.equal((await post({...fields,dueAt:"2026-02-30T10:00"})).status,400);
assert.equal((await post({...fields,revision:"2"})).status,409);
assert.equal((await post(fields,parent,{...env,PORTAL_PUBLICATION_ENABLED:"false"})).status,403);
assert.equal((await post(fields)).status,303);
assert.equal((await post(fields)).status,409);
const row=sql.prepare("SELECT * FROM scheduled_project_publications WHERE project_id=?").get(project);
assert.equal(row.title,"<approved>");assert.equal(row.summary,"PRIVATE_RESERVATION");assert.equal(row.due_at,Date.parse(due+":00+09:00")/1000);
r=await get(view);const html=await r.text();assert.equal(r.status,200);assert.match(html,/&lt;approved&gt;/);assert.match(html,/公開予約済み/);
r=await get("/projects?id="+project,memberToken);assert.equal((await r.text()).includes("PRIVATE_RESERVATION"),false);
const cancel={id:project,action:"public-reservation-cancel",reservationId:row.id,reservationRevision:"1",confirm:"yes"};
assert.equal((await post({...cancel,reservationRevision:"2"})).status,409);
assert.equal((await post(cancel,memberToken)).status,403);
assert.equal((await post(cancel,parent,{...env,PORTAL_PUBLICATION_ENABLED:"false"})).status,303);
assert.equal((await post(cancel)).status,409);
assert.equal(sql.prepare("SELECT state FROM scheduled_project_publications WHERE id=?").get(row.id).state,"cancelled");
assert.equal((await post(fields)).status,303);
assert.equal(outbound,0);assert.equal(sql.prepare("PRAGMA foreign_key_check").all().length,0);
console.log("PASS A11b private reservation routes, authority, JST validation, stale/duplicate, cancellation, no outbound Git");

const mod=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const on={...env,PORTAL_SCHEDULED_PUBLICATION_ENABLED:"true"};
// The SQLite clock advances only after the reservation exists, preserving the insert/immutability guards.
let clock=Math.floor(Date.now()/1000);
sql.function("unixepoch",()=>clock);
await mod.runScheduledProjectPublications(on);
assert.equal(outbound,0);
clock=Date.parse(due+":00+09:00")/1000+1;
await mod.runScheduledProjectPublications(env);
await mod.runScheduledProjectPublications({...on,PORTAL_MAINTENANCE:"true"});
assert.equal(outbound,0);
const initialHead="a".repeat(40),treeSha="b".repeat(40),blobSha="c".repeat(40),newTree="d".repeat(40),candidate="e".repeat(40);
let head=initialHead,patches=0,payload=null,failAfterPatch=false;
const j=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json"}});
globalThis.fetch=async (input,options={})=>{
 outbound++;const u=new URL(input),path=u.pathname.replace("/repos/rinseishirasu/poppoo-official",""),method=options.method||"GET",b=options.body?JSON.parse(options.body):null;
 assert.equal(u.origin,"https://api.github.com");
 if(path==="/git/ref/heads/main")return j({object:{sha:head}});
 if(path.startsWith("/git/commits/")&&method==="GET")return j({tree:{sha:treeSha}});
 if(path==="/contents/data/projects.json")return j({sha:blobSha,encoding:"base64",content:Buffer.from("[]").toString("base64")});
 if(path==="/git/blobs"){payload=JSON.parse(Buffer.from(b.content,"base64").toString());return j({sha:blobSha});}
 if(path==="/git/trees")return j({sha:newTree});
 if(path==="/git/commits"&&method==="POST")return j({sha:candidate});
 if(path==="/git/refs/heads/main"&&method==="PATCH"){assert.equal(b.force,false);patches++;head=candidate;if(failAfterPatch)throw Error("ambiguous response");return j({object:{sha:candidate}});}
 if(path==="/compare/"+candidate+"...main")return j({status:"identical",behind_by:0,merge_base_commit:{sha:candidate}});
 throw Error("unexpected path "+path);
};
await Promise.all([mod.runScheduledProjectPublications(on),mod.runScheduledProjectPublications(on)]);
assert.equal(patches,1);assert.equal(payload.length,1);assert.equal(payload[0].title,"<approved>");assert.equal(payload[0].summary,"PRIVATE_RESERVATION");assert.equal(JSON.stringify(payload).includes("PRIVATE_INTERNAL"),false);
assert.equal(sql.prepare("SELECT state FROM scheduled_project_publications WHERE project_id=? AND state='published'").get(project)?.state,"published");
assert.equal(sql.prepare("SELECT published,state FROM official_project_publications WHERE project_id=?").get(project).published,1);
await mod.runScheduledProjectPublications(on);assert.equal(patches,1);
// Stale reservation is stopped before any Git access.
const other=uid(51);clock=Math.floor(Date.now()/1000);
sql.prepare("INSERT INTO official_projects(id,title,body,deadline,actor_id) VALUES(?,?,?,?,?)").run(other,"Other","Internal",clock+86400,admin);
assert.equal((await post({...fields,id:other})).status,303);
sql.prepare("UPDATE official_projects SET state='closed',revision=2,actor_id=? WHERE id=?").run(admin,other);
clock=Date.parse(due+":00+09:00")/1000+1;
let before=outbound;await mod.runScheduledProjectPublications(on);assert.equal(outbound,before);
assert.equal(sql.prepare("SELECT reason FROM scheduled_project_publications WHERE project_id=?").get(other).reason,"stale");
// Ambiguous ref response leaves durable candidate/lock, never retries.
const third=uid(52);clock=Math.floor(Date.now()/1000);head=initialHead;failAfterPatch=true;
sql.prepare("INSERT INTO official_projects(id,title,body,deadline,actor_id) VALUES(?,?,?,?,?)").run(third,"Third","Internal",clock+86400,admin);
assert.equal((await post({...fields,id:third})).status,303);clock=Date.parse(due+":00+09:00")/1000+1;
await mod.runScheduledProjectPublications(on);assert.equal(patches,2);
let uncertain=sql.prepare("SELECT * FROM scheduled_project_publications WHERE project_id=?").get(third);
assert.equal(uncertain.state,"processing");assert.equal(uncertain.candidate_sha,candidate);
assert.equal(sql.prepare("SELECT state FROM official_project_publications WHERE project_id=?").get(third).state,"publishing");
await mod.runScheduledProjectPublications(on);assert.equal(patches,2);
clock=Math.floor(Date.now()/1000);
assert.equal((await post({id:third,action:"public-reconcile",revision:"1",publicationRevision:"1",confirm:"yes"})).status,303);
assert.equal(sql.prepare("SELECT state FROM scheduled_project_publications WHERE project_id=?").get(third).state,"published");
assert.equal(sql.prepare("PRAGMA foreign_key_check").all().length,0);
console.log("PASS A11c due boundary, opt-in, maintenance, concurrent claim, stale job, ambiguous ref and reconciliation");

const fourth=uid(53);clock=Math.floor(Date.now()/1000);
sql.prepare("INSERT INTO official_projects(id,title,body,deadline,actor_id) VALUES(?,?,?,?,?)").run(fourth,"Fourth","Internal",clock+86400,admin);
assert.equal((await post({...fields,id:fourth})).status,303);
clock=Date.parse(due+":00+09:00")/1000+1;
sql.prepare("UPDATE scheduled_project_publications SET state='processing',revision=revision+1 WHERE project_id=?").run(fourth);
clock=Math.floor(Date.now()/1000);
assert.equal((await post({id:fourth,action:"public-recover",revision:"1",publicationRevision:"1",confirm:"yes"})).status,409);
r=await get(path+"?id="+fourth);assert.match(await r.text(),/保守・復旧モードでのみ可能/);
r=await get("/admin/projects/recovery");assert.equal(r.status,200);let recoveryHtml=await r.text();assert.match(recoveryHtml,/公開予約・要確認一覧/);assert.match(recoveryHtml,/元の企画または公開情報が変更されました/);assert.match(recoveryHtml,/既存公開ロックと一致/);assert.equal(recoveryHtml.includes("PRIVATE_RESERVATION"),false);
assert.equal((await get("/admin/projects/recovery",memberToken)).status,403);
const recEnv={...env,PORTAL_MAINTENANCE:"true",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_RECOVERY_ENABLED:"true"};
const recoveryPost=(data,t=parent,e=recEnv)=>worker.fetch(new Request(base+"/admin/projects/recovery",{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:cookie(t)},body:new URLSearchParams({...data,csrf})}),e);
const recover={id:fourth,revision:"1",confirm:"yes"};
assert.equal((await recoveryPost(recover,parent,env)).status,403);
assert.equal((await recoveryPost(recover)).status,409);
sql.prepare("UPDATE official_project_publications SET updated_at=datetime('now','-16 minutes') WHERE project_id=?").run(fourth);
assert.equal((await recoveryPost(recover,memberToken)).status,403);
assert.equal((await recoveryPost(recover)).status,303);
assert.equal(sql.prepare("SELECT reason FROM scheduled_project_publications WHERE project_id=?").get(fourth).reason,"prepare_failed");
assert.equal((await recoveryPost(recover)).status,409);
assert.equal(patches,2);
console.log("PASS A11d1 recovery summary, private reasons, processing lock, maintenance/stale guard and terminal state");

clock=Math.floor(Date.now()/1000);
const np="/admin/news-reservations",nf={action:"reserve",title:"<News fixture>",summary:"NEWS_PRIVATE_SUMMARY",body:"NEWS_PRIVATE_BODY",dueAt:due,confirm:"yes"};
const newsPost=(data,t=parent,e=env)=>worker.fetch(new Request(base+np,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:cookie(t)},body:new URLSearchParams({...data,csrf})}),e);
before=outbound;assert.equal((await get(np,memberToken)).status,403);
assert.equal((await newsPost(nf,memberToken)).status,403);
assert.equal((await newsPost({...nf,confirm:""})).status,400);
assert.equal((await newsPost(nf)).status,303);
assert.equal(outbound,before);
let nr=sql.prepare("SELECT * FROM scheduled_news_publications").get();
r=await get(np);assert.match(await r.text(),/&lt;News fixture&gt;/);
await mod.runScheduledNewsPublications(on);assert.equal(outbound,before);
clock=Date.parse(due+":00+09:00")/1000+1;
await mod.runScheduledNewsPublications(env);assert.equal(outbound,before);
head=initialHead;let contents=[],entries=[];
globalThis.fetch=async (input,options={})=>{
 outbound++;const u=new URL(input),path=u.pathname.replace("/repos/rinseishirasu/poppoo-official",""),method=options.method||"GET",b=options.body?JSON.parse(options.body):null;
 assert.equal(u.origin,"https://api.github.com");
 if(path==="/git/ref/heads/main")return j({object:{sha:head}});
 if(path.startsWith("/git/commits/")&&method==="GET")return j({tree:{sha:treeSha}});
 if(path==="/contents/data/news.json"||path==="/contents/data/talents.json")return j({sha:blobSha,encoding:"base64",content:Buffer.from("[]").toString("base64")});
 if(path==="/git/blobs"){contents.push(Buffer.from(b.content,"base64").toString());return j({sha:blobSha});}
 if(path==="/git/trees"){entries=b.tree;return j({sha:newTree});}
 if(path==="/git/commits"&&method==="POST")return j({sha:candidate});
 if(path==="/git/refs/heads/main"&&method==="PATCH"){assert.equal(b.force,false);patches++;head=candidate;return j({object:{sha:candidate}});}
 throw Error("unexpected path "+path);
};
await Promise.all([mod.runScheduledNewsPublications(on),mod.runScheduledNewsPublications(on)]);
assert.equal(patches,3);assert.equal(entries.length,3);assert.deepEqual(entries.map(e=>e.path),["data/news.json","share-news-"+nr.id+".html","sitemap.xml"]);
assert.equal(JSON.parse(contents[0])[0].body,nf.body);assert.match(contents[1],/&lt;News fixture&gt;/);assert.ok(contents[2].includes(nr.id));
assert.equal(sql.prepare("SELECT state FROM scheduled_news_publications WHERE id=?").get(nr.id).state,"published");
assert.equal(sql.prepare("PRAGMA foreign_key_check").all().length,0);
console.log("PASS A11d2 private NEWS reservation, due boundary, opt-in, concurrent claim, atomic three-file publication");

clock=Math.floor(Date.now()/1000);
assert.equal((await newsPost(nf)).status,303);
const queuedNews=sql.prepare("SELECT * FROM scheduled_news_publications WHERE state='queued'").get();
assert.equal((await newsPost({action:"cancel",id:queuedNews.id,revision:"1",confirm:"yes"})).status,303);
assert.equal(sql.prepare("SELECT state FROM scheduled_news_publications WHERE id=?").get(queuedNews.id).state,"cancelled");
assert.equal((await newsPost({action:"cancel",id:queuedNews.id,revision:"1",confirm:"yes"})).status,409);
let diffRows=sql.prepare("SELECT change_field,before_state,after_state FROM audit_log WHERE target_id=? AND action='diff.news.reservation.state'").all(queuedNews.id);
assert.deepEqual(diffRows.map(x=>[x.change_field,x.before_state,x.after_state]),[["news.reservation.state","queued","cancelled"]]);
r=await get("/admin/audit?view=changes&target="+queuedNews.id);
assert.equal(r.status,200);let diffHtml=await r.text();assert.match(diffHtml,/公開予約済み → 予約取消済み/);assert.equal(diffHtml.includes("NEWS_PRIVATE_BODY"),false);
assert.equal((await get("/admin/audit?view=changes",memberToken)).status,403);
const ops=uid(54),opsToken="f".repeat(64);
sql.prepare("INSERT INTO accounts(id,email,role,status,password_hash) VALUES(?,?,'admin','active','PRIVATE_HASH')").run(ops,"private-ops@example.invalid");
sql.prepare("INSERT OR IGNORE INTO administrator_authority(account_id,level,display_name) VALUES(?,'operations','Fixture')").run(ops);
sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(opsToken),ops,expiry);
r=await get("/admin/audit?target="+queuedNews.id,opsToken);assert.equal(r.status,200);assert.equal((await r.text()).includes("diff.news.reservation.state"),false);
assert.equal((await get("/admin/audit?view=changes",opsToken)).status,400);
sql.prepare("UPDATE accounts SET status='suspended' WHERE id=?").run(ops);
r=await get("/admin/audit?view=changes&target="+ops);diffHtml=await r.text();assert.match(diffHtml,/有効 → 利用停止/);assert.equal(diffHtml.includes("PRIVATE_HASH"),false);assert.equal(diffHtml.includes("private-ops@example.invalid"),false);
assert.equal(sql.prepare("PRAGMA foreign_key_check").all().length,0);
console.log("PASS A14 allowlisted state diffs, system-only view, secrets excluded, NEWS cancellation UUID fix");

 // A11 final gate: interrupted NEWS jobs must not republish; maintenance recovery confirms ancestry.
clock=Math.floor(Date.now()/1000);
assert.equal((await newsPost(nf)).status,303);
let pendingNews=sql.prepare("SELECT * FROM scheduled_news_publications WHERE state='queued'").get();
clock=Date.parse(due+":00+09:00")/1000+1;
head=initialHead;
const previousFetch=globalThis.fetch;
let loseReply=true,commitMap=new Map([[initialHead,{sha:initialHead,tree:{sha:treeSha},parents:[]}]]);
const fenceSha="f".repeat(40);
globalThis.fetch=async(input,options={})=>{
 const url=new URL(input),path=url.pathname.replace("/repos/rinseishirasu/poppoo-official",""),method=options.method||"GET",body=options.body?JSON.parse(options.body):null;
 if(path.startsWith("/git/commits/")&&method==="GET"&&commitMap.has(path.split("/").pop()))return j(commitMap.get(path.split("/").pop()));
 if(path==="/git/commits"&&method==="POST"){
  const sha=body.message.startsWith("Fence interrupted")?fenceSha:candidate;
  commitMap.set(sha,{sha,tree:{sha:body.tree},parents:body.parents.map(sha=>({sha}))});return j({sha});
 }
 if(path==="/git/refs/heads/main"&&method==="PATCH"){
  assert.equal(body.force,false);patches++;
  if(loseReply){loseReply=false;throw Error("timeout before ref update");}
  head=body.sha;return j({object:{sha:head}});
 }
 if(path==="/compare/"+candidate+"..."+initialHead)return j({status:"behind",behind_by:1,ahead_by:0,merge_base_commit:{sha:initialHead}});
 if(path==="/compare/"+candidate+"..."+fenceSha)return j({status:"diverged",behind_by:1,ahead_by:1,merge_base_commit:{sha:initialHead}});
 if(path==="/compare/"+initialHead+"..."+fenceSha)return j({status:"ahead",behind_by:0,ahead_by:1,merge_base_commit:{sha:initialHead}});
 return previousFetch(input,options);
};
let patchBefore=patches;
await mod.runScheduledNewsPublications(on);
let interrupted=sql.prepare("SELECT * FROM scheduled_news_publications WHERE id=?").get(pendingNews.id);
assert.equal(interrupted.state,"processing");assert.equal(interrupted.candidate_sha,candidate);assert.equal(head,initialHead);
await mod.runScheduledNewsPublications(on);assert.equal(patches,patchBefore+1);
const newsRecover={action:"recover",id:interrupted.id,revision:String(interrupted.revision),confirm:"yes"};
assert.equal((await newsPost(newsRecover,parent,recEnv)).status,409);
clock+=901;
// The virtual clock exceeds the original fixture session expiry. Preserve the production guard.
assert.equal((await newsPost(newsRecover,parent,recEnv)).status,403);
sql.prepare("UPDATE sessions SET expires_at=? WHERE token_hash=?").run(clock+1800,hash(parent));
assert.equal((await newsPost(newsRecover,memberToken,recEnv)).status,403);
assert.equal((await newsPost(newsRecover,parent,recEnv)).status,303);
assert.equal(head,fenceSha);assert.equal(patches,patchBefore+2);
assert.equal(sql.prepare("SELECT reason FROM scheduled_news_publications WHERE id=?").get(interrupted.id).reason,"verified_not_published");
assert.equal((await newsPost(newsRecover,parent,recEnv)).status,409);
assert.equal(sql.prepare("PRAGMA foreign_key_check").all().length,0);
console.log("PASS Phase5 NEWS recovery fence prevents interrupted candidate replay");
