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
