// Runs the actual Worker against isolated SQLite and in-memory Git. No network or real credentials.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^(001[0-9]|002[0-2])_.*\.sql$/.test(n)).sort())sql.exec(read("migrations/"+name));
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
for(const [name,value] of Object.entries({talents,events:[],news:[],schedule:[],projects:[]}))initial.set("data/"+name+".json",storeBlob(Buffer.from(JSON.stringify(value)).toString("base64")));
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
const env={DB,PORTAL_COMMUNICATION_ENABLED:"true",PORTAL_SURVEYS_ENABLED:"true",PORTAL_COLLAB_BOARD_ENABLED:"true",PASSWORD_PEPPER:"d".repeat(64),PORTAL_PRODUCTION_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"test_fixture"};
const base="https://portal.example.invalid",site="https://rinseishirasu.github.io",headers=t=>({Origin:site,Authorization:"Bearer "+t});
const req=(path,options={},e=env)=>worker.fetch(new Request(base+path,options),e);
const normal=(path,form,t=parent,e=env)=>req(path,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+t+"; __Host-poppoo_csrf="+csrf},body:new URLSearchParams({...form,csrf})},e);
let count=0;const ok=(label,condition)=>{assert.ok(condition,label);console.log("PASS "+label);count++;};
const getRow=(table,id)=>sql.prepare("SELECT * FROM "+table+" WHERE id=?").get(id);
const publicData=k=>JSON.parse(Buffer.from(blobs.get(trees.get(commits.get(head).tree.sha).get("data/"+k+".json")),"base64").toString());

const memberB="e".repeat(64);
const view=(path,t,e=env)=>req(path,{headers:{Cookie:"__Host-poppoo_session="+t}},e);


const memberC="f".repeat(64);
sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(memberC),c,expiry);
const fields={title:"Collab fixture",body:"Join our test",capacity:"1",deadline:"2099-01-01T00:00"};
let r=await req("/health");ok("C4 schema ready",r.status===200&&(await r.json()).collabBoardEnabled);
r=await normal("/collab-board/create",fields,parent);ok("admin cannot create as member",r.status===403);
r=await normal("/collab-board/create",{...fields,capacity:"31"},memberToken);ok("invalid capacity",r.status===400);
r=await normal("/collab-board/create",fields,memberToken);ok("member creates recruitment",r.status===303);
const p=sql.prepare("SELECT * FROM communication_collab_posts WHERE title=?").get(fields.title);
r=await view("/collab-board",memberB);ok("member sees recruitment",r.status===200&&(await r.text()).includes(fields.title));
r=await normal("/collab-board/edit",{...fields,id:p.id,revision:"1",title:"Edited fixture"},memberB);ok("nonowner edit blocked",r.status===409);
r=await normal("/collab-board/edit",{...fields,id:p.id,revision:"1",title:"Edited fixture"},memberToken);ok("owner edit",r.status===303);
r=await normal("/collab-board/edit",{...fields,id:p.id,revision:"1"},memberToken);ok("stale edit blocked",r.status===409);
r=await normal("/collab-board/join",{id:p.id},memberToken);ok("self application blocked",r.status===409);
r=await normal("/collab-board/join",{id:p.id},memberB);ok("application",r.status===303);
r=await normal("/collab-board/join",{id:p.id},memberB);ok("duplicate blocked",r.status===409);
r=await normal("/collab-board/edit",{...fields,id:p.id,revision:"2"},memberToken);ok("edit after application blocked",r.status===409);
r=await normal("/collab-board/join",{id:p.id},memberC);ok("second pending applicant",r.status===303);
r=await normal("/collab-board/review",{id:p.id,account:b,decision:"accepted"},memberC);ok("nonowner review blocked",r.status===409);
r=await normal("/collab-board/review",{id:p.id,account:b,decision:"accepted"},memberToken);ok("owner approval",r.status===303);
r=await normal("/collab-board/review",{id:p.id,account:c,decision:"accepted"},memberToken);ok("capacity enforced",r.status===409);
r=await normal("/collab-board/withdraw",{id:p.id},memberB);ok("participant withdraws",r.status===303);
r=await normal("/collab-board/review",{id:p.id,account:c,decision:"accepted"},memberToken);ok("freed capacity usable",r.status===303);
r=await normal("/admin/collab-board/state",{id:p.id,state:"cancelled"},memberB);ok("member cannot moderate",r.status===403);
r=await normal("/admin/collab-board/state",{id:p.id,state:"cancelled"},parent);ok("admin moderates",r.status===303);
r=await normal("/collab-board/join",{id:p.id},memberB);ok("cancelled recruitment blocked",r.status===409);
r=await view("/collab-board",memberToken,{...env,PORTAL_COLLAB_BOARD_ENABLED:"false"});ok("feature switch",r.status===403);
r=await view("/collab-board?view=mine",memberToken);ok("owner filter includes own ended recruitment",r.status===200&&(await r.text()).includes("Edited fixture"));
r=await view("/collab-board?view=mine",memberB);ok("owner filter excludes others",r.status===200&&!(await r.text()).includes("Edited fixture"));
r=await view("/collab-board?view=joined",memberB);ok("joined filter keeps own application history",r.status===200&&(await r.text()).includes("Edited fixture"));
r=await view("/collab-board?view=open",memberToken);ok("open filter excludes cancelled recruitment",r.status===200&&!(await r.text()).includes("Edited fixture"));
ok("invalid board filter denied",(await view("/collab-board?view=unknown",memberB)).status===400);
ok("duplicate board filter denied",(await view("/collab-board?view=mine&view=open",memberB)).status===400);
r=await normal("/applications/submit",{kind:"pause",body:"APPLICATION_PAUSE_FIXTURE"},memberToken);ok("member applies for pause",r.status===303);
r=await normal("/applications/submit",{kind:"other",body:"APPLICATION_OTHER_FIXTURE"},memberToken);ok("member submits other application",r.status===303);
r=await view("/applications?kind=pause&status=pending",memberToken);let appHtml=await r.text();ok("application filters combine kind and status",r.status===200&&appHtml.includes("APPLICATION_PAUSE_FIXTURE")&&!appHtml.includes("APPLICATION_OTHER_FIXTURE"));
r=await view("/applications?kind=other",memberToken);ok("other filter excludes pause",r.status===200&&!(await r.text()).includes("APPLICATION_PAUSE_FIXTURE"));
r=await view("/applications?status=returned",memberToken);ok("returned filter excludes pending applications",r.status===200&&!(await r.text()).includes("APPLICATION_PAUSE_FIXTURE"));
r=await view("/applications?kind=pause",memberB);ok("application filter does not reveal other member records",r.status===200&&!(await r.text()).includes("APPLICATION_PAUSE_FIXTURE"));
ok("application status invalid",(await view("/applications?status=unknown",memberToken)).status===400);
ok("application duplicated kind denied",(await view("/applications?kind=other&kind=pause",memberToken)).status===400);
console.log("COMMUNICATION C4 PASS "+count);

const projectEnv={...env,PORTAL_OFFICIAL_PROJECTS_ENABLED:"true"},projectAdmin="/admin/projects",projectMember="/projects";
r=await req("/health",{},projectEnv);ok("missing project schema",r.status===503&&!(await r.json()).officialProjectSchemaReady);
sql.exec(read("migrations/0048_official_projects.sql"));
r=await req("/health",{},projectEnv);ok("project schema ready",r.status===200&&(await r.json()).officialProjectsEnabled);
const project={action:"create",id:uid(950),title:"OFFICIAL_PROJECT_FIXTURE",body:"企画 <任意参加>",deadline:"2099-01-01T12:00"};
ok("member cannot create official project",(await normal(projectAdmin,project,memberToken,projectEnv)).status===403);
ok("system creates project",(await normal(projectAdmin,project,parent,projectEnv)).status===303);
ok("duplicate project denied",(await normal(projectAdmin,project,parent,projectEnv)).status===409);
r=await view(projectMember,memberToken,projectEnv);ok("member sees project escaped",r.status===200&&(await r.text()).includes("企画 &lt;任意参加&gt;"));
ok("member applies",(await normal(projectMember,{action:"join",id:project.id},memberToken,projectEnv)).status===303);
ok("duplicate entry denied",(await normal(projectMember,{action:"join",id:project.id},memberToken,projectEnv)).status===409);
ok("other member does not see applicant",(await (await view(projectMember,memberB,projectEnv)).text()).includes("参加を申請")&&!(await (await view(projectMember,memberB,projectEnv)).text()).includes("あなたの申請：審査待ち"));
ok("admin closes intake",(await normal(projectAdmin,{action:"close",id:project.id,revision:"1"},parent,projectEnv)).status===303);
ok("closed project blocks new entry",(await normal(projectMember,{action:"join",id:project.id},memberB,projectEnv)).status===409);
ok("closed project hidden from nonparticipant",(await view(projectMember+"?id="+project.id,memberB,projectEnv)).status===404);
ok("admin can review after deadline close",(await normal(projectAdmin,{action:"accept",id:project.id,account:a,revision:"1"},parent,projectEnv)).status===303);
ok("member sees own approval",(await (await view(projectMember,memberToken,projectEnv)).text()).includes("あなたの申請：参加承認"));
ok("member withdraws approved entry",(await normal(projectMember,{action:"withdraw",id:project.id,revision:"2"},memberToken,projectEnv)).status===303);
ok("stale approval rejected",(await normal(projectAdmin,{action:"accept",id:project.id,account:a,revision:"1"},parent,projectEnv)).status===409);
ok("project flag disabled",(await view(projectMember,memberToken,env)).status===403);
ok("project foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);

const opsEnv={...projectEnv,PORTAL_PROJECT_OPERATIONS_ENABLED:"true"};
r=await req("/health",{},opsEnv);
ok("project operations require migration",r.status===503&&!(await r.json()).projectOperationsEnabled);
sql.exec(read("migrations/0053_official_project_items.sql"));
r=await req("/health",{},opsEnv);ok("project operations ready",r.status===200&&(await r.json()).projectOperationsEnabled);
const eventId=uid(960),adminDetail=projectAdmin+"?id="+eventId,memberDetail=projectMember+"?id="+eventId;
const opsPost=(form,token=parent,e=opsEnv,path=projectAdmin)=>normal(path,{id:eventId,...form},token,e);
const html=async(path,token=parent,e=opsEnv)=>{const response=await view(path,token,e);assert.equal(response.status,200);return response.text();};
ok("operations use existing project creation",(await opsPost({...project,id:eventId})).status===303);
const prep={action:"save-item",item:uid(961),kind:"preparation",title:"PRIVATE_PREPARATION",body:"check sound",done:"0",revision:"0"};
const slot={action:"save-item",item:uid(962),kind:"timetable",title:"Stage <Opening>",body:"CHECK_IN",starts_at:"2099-02-02T23:50",ends_at:"2099-02-03T00:20",revision:"0"};
const review={action:"save-item",item:uid(963),kind:"review",title:"PRIVATE_REVIEW",body:"FOLLOW_UP",revision:"0"};
ok("flag off blocks new writes",(await opsPost(prep,parent,projectEnv)).status===403);
ok("member cannot write using admin or member route",(await opsPost(slot,memberB)).status===403&&(await opsPost(slot,memberB,opsEnv,projectMember)).status===403);
ok("preparation milestone added",(await opsPost(prep)).status===303);
ok("repeated milestone creation conflicts",(await opsPost(prep)).status===409);
ok("invalid date and reversed interval rejected",(await opsPost({...slot,starts_at:"2099-02-30T20:00"})).status===400&&(await opsPost({...slot,ends_at:slot.starts_at})).status===400);
ok("timetable interval crosses midnight",(await opsPost(slot)).status===303);
ok("second earlier slot added",(await opsPost({...slot,item:uid(964),title:"Earlier slot",body:"Doors open",starts_at:"2099-02-02T18:00",ends_at:"2099-02-02T18:45"})).status===303);
ok("retrospective added",(await opsPost(review)).status===303);
ok("updates bound to original project and kind",(await opsPost({...prep,id:project.id,revision:"1",done:"1"})).status===409&&(await opsPost({...prep,kind:"review",revision:"1"})).status===409);
ok("mark preparation complete",(await opsPost({...prep,revision:"1",done:"1"})).status===303);
ok("old edit cannot undo completion",(await opsPost({...prep,revision:"1"})).status===409);
let detail=await html(adminDetail);
ok("administrator sees checklist progress",detail.includes("PRIVATE_PREPARATION")&&detail.includes("<p>完了</p>"));
ok("administrator sees review", (await html(adminDetail+"&section=review")).includes("FOLLOW_UP"));
ok("nonparticipant cannot read timetable",!(await html(memberDetail,memberB)).includes("CHECK_IN"));
ok("private sections cannot be opened via member URL",(await view(memberDetail+"&section=review",memberB,opsEnv)).status===400);
ok("member applies for operations project",(await opsPost({action:"join"},memberB,opsEnv,projectMember)).status===303);
ok("pending participant cannot read timetable",!(await html(memberDetail,memberB)).includes("CHECK_IN"));
ok("member approved",(await opsPost({action:"accept",account:b,revision:"1"})).status===303);
ok("timetable reachable from project list",(await html(projectMember,memberB)).includes('href="'+memberDetail+'"'));
detail=await html(memberDetail,memberB);
ok("accepted sees only ordered timetable with escaped text and JST",detail.includes("CHECK_IN")&&detail.includes("2099-02-03 00:20 JST")&&detail.indexOf("Earlier slot")<detail.indexOf("Stage &lt;Opening&gt;")&&!detail.includes("PRIVATE_PREPARATION")&&!detail.includes("PRIVATE_REVIEW"));
ok("existing project detail works with operations disabled",!(await html(memberDetail,memberB,projectEnv)).includes("CHECK_IN"));
ok("timetable edit",(await opsPost({...slot,title:"Rescheduled slot",revision:"1"})).status===303);
const remove={action:"remove-item",kind:"timetable",item:slot.item,revision:"1"};
ok("old removal rejected",(await opsPost(remove)).status===409);
ok("remove slot",(await opsPost({...remove,revision:"2"})).status===303);
ok("removed slot hidden",!(await html(memberDetail,memberB)).includes("CHECK_IN"));
ok("retry cannot recreate removed item",(await opsPost(slot)).status===409);
ok("withdraw revokes timetable",(await opsPost({action:"withdraw",revision:"2"},memberB,opsEnv,projectMember)).status===303&&!(await html(memberDetail,memberB)).includes("Earlier slot"));
ok("accept another participant",(await opsPost({action:"join"},memberC,opsEnv,projectMember)).status===303&&(await opsPost({action:"accept",account:c,revision:"1"})).status===303);
ok("cancel project",(await opsPost({action:"cancel",revision:"1"})).status===303);
ok("cancel hides timetable from accepted member",!(await html(memberDetail,memberC)).includes("Earlier slot"));
ok("cancel makes schedule read-only and retains review",(await opsPost({...slot,item:uid(966)})).status===409&&(await opsPost({...review,revision:"1",body:"中止理由を振り返る"})).status===303);
ok("project item audit records successful removal exactly once",sql.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE target_id=? AND action='project.item.remove.timetable'").get(slot.item).n===1);
ok("project operation data stays out of public events",publicData("events").length===0);

sql.exec(read("migrations/0092_official_project_publication.sql"));
const publicProject={...project,id:uid(970),title:"PRIVATE_PROJECT_TITLE",body:"PRIVATE_BODY_NEVER_PUBLIC"};
ok("public project source created",(await normal(projectAdmin,publicProject,parent,opsEnv)).status===303);
const projectForm={action:"public-publish",id:publicProject.id,revision:"1",publicationRevision:"0",publicTitle:"PUBLIC_TITLE",publicSummary:"PUBLIC_SUMMARY",confirm:"yes"};
ok("member cannot publish project",(await normal(projectAdmin,projectForm,memberToken,opsEnv)).status===403);
ok("explicit publication confirmation required",(await normal(projectAdmin,{...projectForm,confirm:""},parent,opsEnv)).status===400);
ok("public projection committed",(await normal(projectAdmin,projectForm,parent,opsEnv)).status===303);
const published=publicData("projects");
ok("private project data excluded",published.length===1&&published[0].title==="PUBLIC_TITLE"&&published[0].summary==="PUBLIC_SUMMARY"&&Object.keys(published[0]).sort().join(",")==="date,id,published,summary,title"&&!JSON.stringify(published).includes("PRIVATE_"));
ok("stale project publication rejected",(await normal(projectAdmin,projectForm,parent,opsEnv)).status===409);
ok("public project cannot cancel before withdrawal",(await normal(projectAdmin,{action:"cancel",id:publicProject.id,revision:"1"},parent,opsEnv)).status===409);
let pubRow=sql.prepare("SELECT * FROM official_project_publications WHERE project_id=?").get(publicProject.id);
ambiguous=true;
ok("uncertain public withdrawal remains locked",(await normal(projectAdmin,{action:"public-unpublish",id:publicProject.id,revision:"1",publicationRevision:String(pubRow.revision),confirm:"yes"},parent,opsEnv)).status===409);
pubRow=sql.prepare("SELECT * FROM official_project_publications WHERE project_id=?").get(publicProject.id);
ok("uncertain job blocks project changes",pubRow.state==="publishing"&&publicData("projects").length===0&&(await normal(projectAdmin,{action:"close",id:publicProject.id,revision:"1"},parent,opsEnv)).status===409);
ok("confirmed withdrawal reconciles",(await normal(projectAdmin,{action:"public-reconcile",id:publicProject.id,revision:"1",publicationRevision:String(pubRow.revision),confirm:"yes"},parent,opsEnv)).status===303);
ok("withdrawn project can cancel",(await normal(projectAdmin,{action:"cancel",id:publicProject.id,revision:"1"},parent,opsEnv)).status===303);
ok("cancelled project cannot publish",(await normal(projectAdmin,{...projectForm,revision:"2",publicationRevision:String(sql.prepare("SELECT revision FROM official_project_publications WHERE project_id=?").get(publicProject.id).revision)},parent,opsEnv)).status===409);
ok("public project audit and foreign key integrity",sql.prepare("SELECT COUNT(*) n FROM audit_log WHERE target_id=? AND action IN ('official.project.public.publish','official.project.public.withdraw')").get(publicProject.id).n===2&&sql.prepare("PRAGMA foreign_key_check").all().length===0);

const interruptedProject={...project,id:uid(971),title:"Recovery fixture"};
ok("interrupted project created",(await normal(projectAdmin,interruptedProject,parent,opsEnv)).status===303);
failRefBefore=true;
ok("unconfirmed project candidate retained",(await normal(projectAdmin,{...projectForm,id:interruptedProject.id},parent,opsEnv)).status===409);
const interrupted=sql.prepare("SELECT * FROM official_project_publications WHERE project_id=?").get(interruptedProject.id);
ok("candidate held without public change",interrupted.state==="publishing"&&!!interrupted.commit_sha&&publicData("projects").length===0);
const recoveryEnv={...opsEnv,PORTAL_MAINTENANCE:"true",PORTAL_RECOVERY_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"false"};
const recoveryPath="/admin/projects/recovery",recoverForm={id:interruptedProject.id,revision:String(interrupted.revision),confirm:"yes"};
ok("project recovery blocked without mode",(await normal(recoveryPath,recoverForm,parent,opsEnv)).status===403);
ok("project recovery blocks fresh jobs",(await normal(recoveryPath,recoverForm,parent,recoveryEnv)).status===409);
sql.prepare("UPDATE official_project_publications SET updated_at=datetime('now','-16 minutes') WHERE project_id=?").run(interruptedProject.id);
ok("project recovery rejects member",(await normal(recoveryPath,recoverForm,memberToken,recoveryEnv)).status===403);
ok("project recovery fences unconfirmed candidate",(await normal(recoveryPath,recoverForm,parent,recoveryEnv)).status===303);
ok("recovery does not publish candidate",publicData("projects").length===0&&sql.prepare("SELECT state FROM official_project_publications WHERE project_id=?").get(interruptedProject.id).state==="idle");
ok("recovered project can cancel",(await normal(projectAdmin,{action:"cancel",id:interruptedProject.id,revision:"1"},parent,opsEnv)).status===303);

// Preview access checks use real SQLite and the same Worker router.
const previewMember=talents.find(x=>x.id==="member-a");
const profileApi=new Function(src.replace(/export default /g,"const __worker = ").replace(/export (?=(async )?function )/g,"")+";return {profileRevisionV4};")();
const previewId=uid(990),previewBase=await profileApi.profileRevisionV4(previewMember);
sql.prepare("INSERT INTO profile_requests(id,account_id,base_revision,patch_json,status) VALUES(?,?,?,?,?)").run(previewId,a,previewBase,JSON.stringify({catchphrase:"PRIVATE_PREVIEW <script>"}),"draft");
let preview=await view("/profile/preview?id="+previewId,memberToken,opsEnv);
ok("owner preview is private escaped and no-store",preview.status===200&&preview.headers.get("Cache-Control")==="no-store"&&(await preview.text()).includes("PRIVATE_PREVIEW &lt;script&gt;"));
ok("other member cannot preview",(await view("/profile/preview?id="+previewId,memberB,opsEnv)).status===404);
ok("admin cannot read unsubmitted draft",(await view("/admin/review-preview?id="+previewId,parent,opsEnv)).status===404);
ok("anonymous preview denied",(await req("/profile/preview?id="+previewId,{},opsEnv)).status===403);
sql.prepare("UPDATE profile_requests SET status='pending' WHERE id=?").run(previewId);
preview=await view("/admin/review-preview?id="+previewId,parent,opsEnv);
ok("administrator preview only pending",preview.status===200&&(await preview.text()).includes("PRIVATE_PREVIEW &lt;script&gt;"));
sql.prepare("UPDATE profile_requests SET base_revision='stale' WHERE id=?").run(previewId);
ok("stale preview rejected",(await view("/profile/preview?id="+previewId,memberToken,opsEnv)).status===409);
ok("preview never writes public data",!JSON.stringify(publicData("talents")).includes("PRIVATE_PREVIEW"));

const bulkId=uid(991),bulkPatch=JSON.stringify({catchphrase:"Batch fixture"}),bulkBase=await profileApi.profileRevisionV4(talents[1]);
sql.prepare("INSERT INTO profile_requests(id,account_id,base_revision,patch_json,status) VALUES(?,?,?,?,?)").run(bulkId,b,bulkBase,bulkPatch,"pending");
const batchKey=bulkId+"|"+hash(JSON.stringify([bulkId,b,bulkBase,bulkPatch])),batchPath="/admin/review-bulk";
const batchForm={selection:batchKey,decision:"return",note:"Please revise",confirm:"yes",revision:""};
ok("batch member denied",(await normal(batchPath,batchForm,memberToken,opsEnv)).status===403);
ok("batch confirmation required",(await normal(batchPath,{...batchForm,confirm:""},parent,opsEnv)).status===400);
ok("batch stale selection rejected",(await normal(batchPath,{...batchForm,selection:bulkId+"|"+"0".repeat(64)},parent,opsEnv)).status===409);
const beforeBulkHead=head;
const batchResult=await normal(batchPath,batchForm,parent,opsEnv);
ok("batch return uses existing review job",batchResult.status===200&&(await batchResult.text()).includes("差し戻し済み")&&sql.prepare("SELECT status FROM profile_requests WHERE id=?").get(bulkId).status==="returned"&&head===beforeBulkHead);
ok("batch repeat rejected",(await normal(batchPath,batchForm,parent,opsEnv)).status===409);

const bulkApprovalRows=[{id:uid(992),account:b,member:talents[1],text:"Batch approved B"},{id:uid(993),account:c,member:talents[2],text:"Batch approved C"}];
const bulkKeys=[];
for(const row of bulkApprovalRows){
 const base=await profileApi.profileRevisionV4(row.member),patch=JSON.stringify({catchphrase:row.text});
 sql.prepare("INSERT INTO profile_requests(id,account_id,base_revision,patch_json,status) VALUES(?,?,?,?,?)").run(row.id,row.account,base,patch,"pending");
 bulkKeys.push(row.id+"|"+hash(JSON.stringify([row.id,row.account,base,patch])));
}
const bulkApprove=async(keys,revision,extra={})=>{
 const f=new URLSearchParams({csrf,decision:"approve",note:"",confirm:"yes",revision,...extra});keys.forEach(k=>f.append("selection",k));
 return req(batchPath,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+parent+"; __Host-poppoo_csrf="+csrf},body:f},opsEnv);
};
const batchRevision=trees.get(commits.get(head).tree.sha).get("data/talents.json");
ok("batch stale public registry rejected",(await bulkApprove(bulkKeys,"0".repeat(40))).status===409);
const approvedBatch=await bulkApprove(bulkKeys,batchRevision);
ok("two distinct member approvals succeed",approvedBatch.status===200&&bulkApprovalRows.every(row=>sql.prepare("SELECT status FROM profile_requests WHERE id=?").get(row.id).status==="approved"&&publicData("talents").find(x=>x.id===row.member.id).catchphrase===row.text));
