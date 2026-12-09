// Runs the actual Worker against isolated SQLite and in-memory Git. No network or real credentials.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^(001[0-9]|002[0-9]|003[0-3])_.*\.sql$/.test(n)).sort())sql.exec(read("migrations/"+name));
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
 if(p.startsWith("/git/trees/")&&method==="GET"){const t=trees.get(p.split("/").pop());if(!t)return makeJson({},404);return makeJson({truncated:false,tree:[]});}
 if(p==="/git/trees"&&method==="POST"){const t=new Map(trees.get(body.base_tree));for(const x of body.tree){if(x.sha===null){if(!t.has(x.path))return makeJson({},422);t.delete(x.path);}else if(blobs.has(x.sha))t.set(x.path,x.sha);else throw Error("unknown blob");}const id=sha("tree"+ ++sequence);trees.set(id,t);return makeJson({sha:id});}
 if(p==="/git/commits"&&method==="POST"){const id=sha("commit"+ ++sequence);commits.set(id,{sha:id,tree:{sha:body.tree},parents:body.parents.map(sha=>({sha}))});return makeJson({sha:id});}
 if(p==="/git/refs/heads/main"&&method==="PATCH"){assert.equal(body.force,false);if(!ancestors(body.sha).includes(head))return makeJson({},422);if(failRefBefore){failRefBefore=false;throw Error("simulated timeout before update");}head=body.sha;if(ambiguous){ambiguous=false;throw Error("simulated timeout after update");}return makeJson({object:{sha:head}});}
 throw Error("Unexpected Git operation "+method+" "+p);
};
// Resolve local Worker dynamic modules in this isolated data-URL fixture.
const src=read("index.js").replace(/import\("\.\/([A-Za-z0-9_-]+\.mjs)"\)/g,(_match,name)=>"import("+JSON.stringify(new URL(name,root).href)+")"),worker=(await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"))).default;
const env={DB,PORTAL_COMMUNICATION_ENABLED:"true",PORTAL_SURVEYS_ENABLED:"true",PORTAL_COLLAB_BOARD_ENABLED:"true",PORTAL_COMMUNICATION_CENTER_ENABLED:"true",PORTAL_MEMBER_SUPPORT_ENABLED:"true",PORTAL_MEMBER_DISCORD_ENABLED:"true",MEMBER_DISCORD_ENCRYPTION_KEY:"a".repeat(64),PASSWORD_PEPPER:"d".repeat(64),PORTAL_PRODUCTION_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"test_fixture"};
const base="https://portal.example.invalid",site="https://rinseishirasu.github.io",headers=t=>({Origin:site,Authorization:"Bearer "+t});
const req=(path,options={},e=env)=>worker.fetch(new Request(base+path,options),e);
const normal=(path,form,t=parent,e=env)=>req(path,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+t+"; __Host-poppoo_csrf="+csrf},body:new URLSearchParams({...form,csrf})},e);
let count=0;const ok=(label,condition)=>{assert.ok(condition,label);console.log("PASS "+label);count++;};
const getRow=(table,id)=>sql.prepare("SELECT * FROM "+table+" WHERE id=?").get(id);
const publicData=k=>JSON.parse(Buffer.from(blobs.get(trees.get(commits.get(head).tree.sha).get("data/"+k+".json")),"base64").toString());

const memberB="e".repeat(64);
const view=(path,t,e=env)=>req(path,{headers:{Cookie:"__Host-poppoo_session="+t}},e);




let r=await req("/health");ok("MS1 health",r.status===200&&(await r.json()).memberSupportEnabled);
r=await view("/member-support",parent);ok("admin denied private dashboard",r.status===403);
r=await req("/member-support");ok("anonymous denied",r.status===403);
r=await normal("/activity/save",{kind:"activity",event_date:"2026-12-03",title:"MS1_PRIVATE_FIXTURE",description:"private body"},memberToken);ok("activity fixture created",r.status===303);
r=await view("/member-support",memberToken);ok("own dashboard",r.status===200&&(await r.text()).includes("MS1_PRIVATE_FIXTURE"));
r=await view("/member-support",memberB);ok("other member isolation",r.status===200&&!(await r.text()).includes("MS1_PRIVATE_FIXTURE"));
r=await view("/member-support",memberToken,{...env,PORTAL_MEMBER_SUPPORT_ENABLED:"false"});ok("feature disabled",r.status===403);
sql.prepare("UPDATE accounts SET status='suspended' WHERE id=?").run(a);
r=await view("/member-support",memberToken);ok("suspended member denied",r.status===403);
console.log("MEMBER SUPPORT MS1 PASS "+count);
{
const exportEnv={...env,PORTAL_ACTIVITY_EXPORT_ENABLED:"true"};
const exportPath="/activity/export";
ok("activity export disabled by default",(await view(exportPath,memberToken,env)).status===403);
ok("anonymous export denied",(await req(exportPath,{},exportEnv)).status===403);
ok("admin export denied",(await view(exportPath,parent,exportEnv)).status===403);
ok("suspended owner export denied",(await view(exportPath,memberToken,exportEnv)).status===403);
sql.prepare("UPDATE accounts SET status='active' WHERE id=?").run(a);
const formulaId=uid(981);
sql.prepare("INSERT INTO member_activity(id,account_id,kind,event_date,title,description) VALUES(?,?,'activity','2026-12-03',?,?)").run(formulaId,a,'  ＝SUM(1,2)','RC4_PRIVATE_EXPORT_NOTE');
r=await view(exportPath,memberToken,exportEnv);
const csv=await r.text();
ok("owner export downloaded",r.status===200&&r.headers.get("Content-Type").startsWith("text/csv")&&r.headers.get("Content-Disposition").includes("attachment"));
ok("private export not cached",r.headers.get("Cache-Control").includes("no-store"));
ok("activity export fields scoped",csv.includes("MS1_PRIVATE_FIXTURE")&&!csv.includes("private body")&&!csv.includes("RC4_PRIVATE_EXPORT_NOTE")&&!csv.includes(a));
ok("formula neutralized",csv.includes('"\'  ＝SUM(1,2)"'));
r=await view(exportPath+"?account_id="+a,memberB,exportEnv);ok("foreign records excluded",r.status===200&&!(await r.text()).includes("MS1_PRIVATE_FIXTURE"));
sql.prepare("DELETE FROM member_activity WHERE id=?").run(formulaId);
sql.prepare("UPDATE accounts SET status='suspended' WHERE id=?").run(a);
}


sql.prepare("UPDATE accounts SET status='active' WHERE id=?").run(a);
const goal={title:"MS2_PRIVATE_GOAL",description:"private goal",category:"stream",unit:"回",target_value:"10",current_value:"0",deadline:"2099-12-31"};
const save="/member-support/goals/save",state="/member-support/goals/state";
r=await normal(save,goal,parent);ok("admin cannot create personal goal",r.status===403);
r=await normal(save,{...goal,target_value:"0"},memberToken);ok("zero target rejected",r.status===400);
r=await normal(save,{...goal,current_value:"1.5"},memberToken);ok("fraction rejected",r.status===400);
r=await normal(save,goal,memberToken);ok("goal created",r.status===303);
const g=sql.prepare("SELECT * FROM member_support_goals WHERE account_id=?").get(a);
r=await view("/member-support/goals",memberToken);ok("own goal visible",r.status===200&&(await r.text()).includes(goal.title));
r=await view("/member-support/goals",memberB);ok("other goal hidden",r.status===200&&!(await r.text()).includes(goal.title));
r=await normal(save,{...goal,id:g.id,revision:"1",current_value:"10"},memberB);ok("other member edit denied",r.status===409);
r=await normal(state,{id:g.id,revision:"1",state:"completed"},memberToken);ok("premature completion denied",r.status===409);
r=await normal(save,{...goal,id:g.id,revision:"1",current_value:"10"},memberToken);ok("progress updated",r.status===303);
r=await normal(save,{...goal,id:g.id,revision:"1"},memberToken);ok("stale revision denied",r.status===409);
r=await normal(state,{id:g.id,revision:"2",state:"completed"},memberToken);ok("goal completed",r.status===303);
r=await normal(state,{id:g.id,revision:"3",state:"archived"},memberToken);ok("goal archived",r.status===303);
r=await normal(state,{id:g.id,revision:"4",state:"active"},memberToken);ok("goal resumed",r.status===303);
r=await normal(save,goal,memberToken,{...env,PORTAL_MEMBER_SUPPORT_ENABLED:"false"});ok("disabled goal writes denied",r.status===403);
ok("no public changes",head===initialHead);
console.log("MEMBER SUPPORT MS2 PASS "+count);

const eventA=uid(51),eventB=uid(52),eventC=uid(53);
for(const [id,owner,member,title,status] of [[eventA,a,"member-a","MY_PRIVATE_EVENT","private"],[eventB,b,"member-b","OTHER_PRIVATE_EVENT","private"],[eventC,a,"member-a","CANCELLED_EVENT","cancelled"]])sql.prepare("INSERT INTO participation_events(id,account_id,member_id,payload,state,actor_id) VALUES(?,?,?,?,?,?)").run(id,owner,member,JSON.stringify({title}),status,owner);
r=await normal(save,{...goal,title:"Event goal",category:"event"},memberToken);ok("event goal created",r.status===303);
const eg=sql.prepare("SELECT * FROM member_support_goals WHERE account_id=? AND category='event'").get(a),link="/member-support/goals/event";
r=await normal(link,{id:eg.id,revision:"1",event_id:eventB},memberToken);ok("foreign event denied",r.status===409);
r=await normal(link,{id:eg.id,revision:"1",event_id:eventC},memberToken);ok("cancelled event denied",r.status===409);
r=await normal(link,{id:eg.id,revision:"1",event_id:eventA},memberB);ok("foreign goal denied",r.status===409);
r=await normal(link,{id:eg.id,revision:"1",event_id:eventA},memberToken);ok("own event linked",r.status===303);
ok("link persisted",sql.prepare("SELECT event_id FROM member_support_event_links WHERE goal_id=?").get(eg.id)?.event_id===eventA);
r=await normal(link,{id:eg.id,revision:"1",event_id:""},memberToken);ok("stale unlink denied",r.status===409);
r=await view("/member-support/goals",memberToken);const html=await r.text();ok("own event only",r.status===200&&html.includes("MY_PRIVATE_EVENT")&&!html.includes("OTHER_PRIVATE_EVENT"));
let rev=sql.prepare("SELECT revision FROM member_support_goals WHERE id=?").get(eg.id).revision;
r=await normal(link,{id:eg.id,revision:String(rev),event_id:""},memberToken);ok("unlink allowed",r.status===303&&!sql.prepare("SELECT * FROM member_support_event_links WHERE goal_id=?").get(eg.id));
ok("event state unchanged",getRow("participation_events",eventA).state==="private");
ok("no public event changes",head===initialHead);
{
 const e={...env,PORTAL_ACTIVITY_EXPORT_ENABLED:"true",PORTAL_EXTENDED_EXPORT_ENABLED:"true"};
 for(const path of ["/member-support/goals/export","/events/export"]){
  ok("extended export disabled "+path,(await view(path,memberToken,{...e,PORTAL_EXTENDED_EXPORT_ENABLED:"false"})).status===403);
  ok("extended export parent gate "+path,(await view(path,memberToken,{...e,PORTAL_ACTIVITY_EXPORT_ENABLED:"false"})).status===403);
  ok("anonymous extended export denied "+path,(await req(path,{},e)).status===403);
  ok("admin extended export denied "+path,(await view(path,parent,e)).status===403);
 }
 r=await view("/member-support/goals/export",memberToken,e);const csv=await r.text();
 ok("goal CSV scoped fields",r.status===200&&csv.includes(goal.title)&&csv.includes("目標値")&&!csv.includes("private goal")&&!csv.includes(a)&&!csv.includes(g.id));
 r=await view("/member-support/goals/export?account_id="+a,memberB,e);ok("foreign goal CSV denied by scope",r.status===200&&!(await r.text()).includes(goal.title));
 ok("goal source feature gate",(await view("/member-support/goals/export",memberToken,{...e,PORTAL_MEMBER_SUPPORT_ENABLED:"false"})).status===403);
 r=await view("/events/export",memberToken,e);const eventsCsv=await r.text();
 ok("event CSV own records only",r.status===200&&eventsCsv.includes("MY_PRIVATE_EVENT")&&eventsCsv.includes("CANCELLED_EVENT")&&!eventsCsv.includes("OTHER_PRIVATE_EVENT")&&!eventsCsv.includes(eventA));
 ok("event export no-store",r.headers.get("Cache-Control").includes("no-store"));
 r=await view("/events/export?account_id="+a,memberB,e);const otherCsv=await r.text();
 ok("foreign event scope cannot be overridden",r.status===200&&otherCsv.includes("OTHER_PRIVATE_EVENT")&&!otherCsv.includes("MY_PRIVATE_EVENT"));
 ok("plan source feature gate",(await view("/member-support/plan/export",memberToken,e)).status===403);
}

ok("MS3 foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log("MEMBER SUPPORT MS3 PASS "+count);

const requestBase="/member-support/requests",adminBase="/admin/member-support/requests";
const requestData={title:"MS4_PRIVATE_REQUEST",category:"event",body:"MS4_CONFIDENTIAL_BODY"};
r=await normal(requestBase+"/create",requestData,memberToken);ok("support case created",r.status===303);
const sr=sql.prepare("SELECT * FROM member_support_requests WHERE account_id=?").get(a);
ok("initial message stored",sql.prepare("SELECT body FROM member_support_request_messages WHERE request_id=?").get(sr.id)?.body===requestData.body);
r=await view(requestBase+"?id="+sr.id,memberToken);ok("owner sees private case",r.status===200&&(await r.text()).includes(requestData.body));
r=await view(requestBase+"?id="+sr.id,memberB);ok("other member cannot see case",r.status===404);
r=await view(requestBase,memberB);ok("other member list excludes case",r.status===200&&!(await r.text()).includes(requestData.title));
r=await view(adminBase+"?id="+sr.id,memberToken);ok("member cannot access admin desk",r.status===403);
r=await view(adminBase+"?id="+sr.id,parent);ok("admin sees case",r.status===200&&(await r.text()).includes(requestData.body));
r=await normal(requestBase+"/reply",{id:sr.id,revision:"1",body:"unauthorized"},memberB);ok("other member reply denied",r.status===409);
r=await normal(adminBase+"/reply",{id:sr.id,revision:"1",body:"MS4_ADMIN_REPLY"},parent);ok("admin reply stored",r.status===303);
const caseRow=()=>sql.prepare("SELECT * FROM member_support_requests WHERE id=?").get(sr.id);
ok("reply starts handling",caseRow().state==="in_progress");
r=await normal(adminBase+"/state",{id:sr.id,revision:"1",state:"resolved"},parent);ok("stale transition denied",r.status===409);
r=await normal(adminBase+"/state",{id:sr.id,revision:String(caseRow().revision),state:"waiting_member"},parent);ok("waiting for member",r.status===303);
r=await normal(requestBase+"/reply",{id:sr.id,revision:String(caseRow().revision),body:"Member reply"},memberToken);ok("member reply resumes handling",r.status===303&&caseRow().state==="in_progress");
r=await normal(adminBase+"/state",{id:sr.id,revision:String(caseRow().revision),state:"resolved"},parent);ok("admin resolves",r.status===303);
r=await normal(requestBase+"/reply",{id:sr.id,revision:String(caseRow().revision),body:"late reply"},memberToken);ok("resolved reply denied",r.status===409);
r=await normal(requestBase+"/state",{id:sr.id,revision:String(caseRow().revision),state:"open"},memberToken);ok("member reopens resolved case",r.status===303);
r=await normal(requestBase+"/state",{id:sr.id,revision:String(caseRow().revision),state:"closed"},memberToken);ok("member closes case",r.status===303);
r=await normal(adminBase+"/reply",{id:sr.id,revision:String(caseRow().revision),body:"closed reply"},parent);ok("closed reply denied",r.status===409);
ok("no support publication",head===initialHead);
ok("MS4 foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log("MEMBER SUPPORT MS4 PASS "+count);

const resources="/member-support/resources",resourceAdmin="/admin/member-support/resources",resource={title:"MS5_PRIVATE_GUIDE",description:"Member only guide",category:"guide",url:"https://example.org/guide"};
r=await normal(resourceAdmin+"/save",resource,memberToken);ok("member cannot register resource",r.status===403);
for(const url of ["http://example.org","javascript:alert(1)","https://user:pass@example.org/","https://127.0.0.1/","https://host.local/","https://[::1]/","https://example.org:444/"]) {r=await normal(resourceAdmin+"/save",{...resource,url},parent);ok("unsafe URL rejected "+url,r.status===400);}
r=await normal(resourceAdmin+"/save",resource,parent);ok("admin creates resource draft",r.status===303);
const rr=sql.prepare("SELECT * FROM member_support_resources WHERE title=?").get(resource.title),resourceRow=()=>getRow("member_support_resources",rr.id);
r=await view(resources,memberToken);ok("draft hidden",r.status===200&&!(await r.text()).includes(resource.title));
r=await view(resourceAdmin,parent);ok("admin sees draft",r.status===200&&(await r.text()).includes(resource.title));
r=await normal(resourceAdmin+"/state",{id:rr.id,revision:"1",state:"published"},parent);ok("resource published",r.status===303);
r=await view(resources,memberToken);ok("published resource visible",r.status===200&&(await r.text()).includes(resource.title));
const knowledgeEnv={...env,PORTAL_KNOWLEDGE_CENTER_ENABLED:"true"};
r=await view(resources+"?q=only%20guide",memberToken,knowledgeEnv);ok("knowledge search description",r.status===200&&(await r.text()).includes(resource.title));
r=await view(resources+"?q=absent",memberToken,knowledgeEnv);ok("knowledge nonmatch",r.status===200&&!(await r.text()).includes(resource.title));
r=await view(resources+"?q=%25",memberToken,knowledgeEnv);ok("knowledge literal wildcard",r.status===200&&!(await r.text()).includes(resource.title));
r=await view(resources+"?q=x&q=y",memberToken,knowledgeEnv);ok("knowledge duplicate filter",r.status===400);
r=await view(resources+"?category=asset",memberToken);ok("category filter",r.status===200&&!(await r.text()).includes(resource.title));
r=await req(resources);ok("anonymous denied resource",r.status===403);
r=await normal(resourceAdmin+"/save",{...resource,id:rr.id,revision:"1"},parent);ok("stale resource edit denied",r.status===409);
r=await normal(resourceAdmin+"/save",{...resource,id:rr.id,revision:"2",description:"Updated guide"},parent);ok("editing returns to draft",r.status===303&&resourceRow().state==="draft");
r=await normal(resourceAdmin+"/state",{id:rr.id,revision:"3",state:"published"},parent);ok("resource republished",r.status===303);
r=await normal(resourceAdmin+"/state",{id:rr.id,revision:"4",state:"archived"},parent);ok("resource archived",r.status===303);
r=await view(resources,memberToken);ok("archived resource hidden",r.status===200&&!(await r.text()).includes(resource.title));
ok("resource audit",sql.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE target_id=? AND action LIKE 'support.resource.%'").get(rr.id).n===5);
ok("no resource publication to public site",head===initialHead);
ok("MS5 foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log("MEMBER SUPPORT MS5 PASS "+count);

r=await normal(requestBase+"/create",{...requestData,title:"MS6_ASSIGNMENT_CASE"},memberToken);ok("MS6 case created",r.status===303);
const acase=sql.prepare("SELECT * FROM member_support_requests WHERE title='MS6_ASSIGNMENT_CASE'").get(),assign="/admin/member-support/assign";
const assignment={id:acase.id,revision:"0",request_revision:String(acase.revision),assignee_id:admin,priority:"high"};
r=await normal(assign,assignment,memberToken);ok("member assignment denied",r.status===403);
r=await normal(assign,{...assignment,assignee_id:b},parent);ok("member assignee denied",r.status===409);
r=await normal(assign,assignment,parent);ok("admin assignment created",r.status===303);
const ar=()=>sql.prepare("SELECT * FROM member_support_assignments WHERE request_id=?").get(acase.id);
ok("assignment stored",ar().assignee_id===admin&&ar().priority==="high");
r=await normal(assign,assignment,parent);ok("stale assignment denied",r.status===409);
r=await view(adminBase+"?assignee=mine",parent);ok("mine filter",r.status===200&&(await r.text()).includes("MS6_ASSIGNMENT_CASE"));
r=await view(adminBase+"?assignee=unassigned",parent);ok("unassigned filter excludes assigned",r.status===200&&!(await r.text()).includes("MS6_ASSIGNMENT_CASE"));
r=await view(adminBase+"?member="+a+"&state=all",parent);ok("member history",r.status===200&&(await r.text()).includes("MS6_ASSIGNMENT_CASE"));
r=await view(adminBase+"?member="+b+"&state=all",parent);ok("other member filter",r.status===200&&!(await r.text()).includes("MS6_ASSIGNMENT_CASE"));
r=await normal(assign,{...assignment,revision:"1",assignee_id:"",priority:"low"},parent);ok("unassign and lower priority",r.status===303&&ar().assignee_id===null&&ar().priority==="low");
r=await normal(adminBase+"/state",{id:acase.id,revision:String(acase.revision),state:"resolved"},parent);ok("resolve assigned case",r.status===303);
r=await normal(assign,{...assignment,revision:"2",request_revision:String(acase.revision+1)},parent);ok("resolved assignment denied",r.status===409);
ok("assignment audit",sql.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE target_id=? AND action LIKE 'support.assignment.%'").get(acase.id).n===2);
ok("MS6 no publication",head===initialHead);
ok("MS6 foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log("MEMBER SUPPORT MS6 PASS "+count);

const sent=[],oldFetch=globalThis.fetch,webhook="https://discord.com/api/webhooks/123456789012345678/"+"x".repeat(40);
globalThis.fetch=async(input,options={})=>{if(String(input)===webhook+"?wait=true"){sent.push(JSON.parse(options.body));return new Response("{}",{status:200});}return oldFetch(input,options);};
const settings={revision:"0",webhook,confirm:"1",enabled:"1"};
r=await normal("/account/discord/save",settings,memberToken);ok("MS7 register settings",r.status===303);
const pref=()=>sql.prepare("SELECT * FROM member_discord_preferences WHERE account_id=?").get(a);
ok("MS7 defaults off",["support_reply","support_state","support_deadline","support_resource"].every(k=>pref()[k]===0));
r=await view("/communication-center",memberToken);let notificationHtml=await r.text();ok("own support reply and state visible",r.status===200&&notificationHtml.includes("MS4_PRIVATE_REQUEST")&&notificationHtml.includes("MS6_ASSIGNMENT_CASE"));
r=await view("/communication-center",memberB);notificationHtml=await r.text();ok("foreign support cases hidden",r.status===200&&!notificationHtml.includes("MS4_PRIVATE_REQUEST")&&!notificationHtml.includes("MS6_ASSIGNMENT_CASE"));
const tick=async(e=env)=>{const pending=[];await worker.scheduled({},e,{waitUntil:p=>pending.push(p)});await Promise.all(pending);};
await tick();ok("MS7 opt out no send",sent.length===0);
r=await normal("/account/discord/save",{...settings,revision:"1",webhook:"",support_reply:"1"},memberToken);ok("MS7 opt in",r.status===303&&pref().support_reply===1&&pref().support_state===0);
await tick();ok("MS7 generic reply notification",sent.length===1&&sent[0].content.includes("運営からの相談返信")&&!JSON.stringify(sent).includes("MS4_PRIVATE_REQUEST")&&!JSON.stringify(sent).includes("MS4_ADMIN_REPLY"));
await tick();ok("MS7 duplicate prevented",sent.length===1);
r=await normal("/account/discord/save",{...settings,revision:"2",webhook:"",support_state:"1",support_deadline:"1",support_resource:"1"},memberToken);ok("MS7 other categories enabled",r.status===303&&pref().support_reply===0&&pref().support_state===1);
const deadline=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
r=await normal(save,{...goal,title:"MS7_SECRET_GOAL",deadline},memberToken);ok("deadline goal created",r.status===303);
r=await normal(resourceAdmin+"/state",{id:rr.id,revision:"5",state:"published"},parent);ok("MS7 resource republished",r.status===303);
for(let i=0;i<5;i++)await tick();
ok("MS7 state deadline resource delivered",["相談案件の状態変更","活動目標の期限接近","活動支援資料の公開"].every(label=>sent.some(m=>m.content.includes(label))));
ok("MS7 generic data only",!JSON.stringify(sent).includes("MS7_SECRET_GOAL")&&!JSON.stringify(sent).includes(resource.title)&&!JSON.stringify(sent).includes("MS6_ASSIGNMENT_CASE"));
r=await view("/communication-center",memberB);ok("deadline private resource shared",r.status===200&&!(notificationHtml=await r.text()).includes("MS7_SECRET_GOAL")&&notificationHtml.includes(resource.title));
const before=sent.length;await tick({...env,PORTAL_MEMBER_SUPPORT_ENABLED:"false"});ok("MS7 disabled no send",sent.length===before);
ok("MS7 no public changes",head===initialHead);
ok("MS7 foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log("MEMBER SUPPORT MS7 PASS "+count);

const reviewEnv={...env,PORTAL_MEMBER_REFLECTIONS_ENABLED:"true",PORTAL_MEMBER_CARDS_ENABLED:"true"},reviewPath="/member-support/reflections",reviewMonth="2026-01";
r=await req("/health",{},reviewEnv);ok("missing reflection schema",r.status===503&&!(await r.json()).reflectionSchemaReady);
sql.exec(read("migrations/0049_member_reflections.sql"));
r=await req("/health",{},reviewEnv);ok("reflection schema ready",r.status===200&&(await r.json()).memberReflectionsEnabled);
const reflection={month:reviewMonth,revision:"0",achievements:"PRIVATE_REVIEW <本文>",improvements:"改善",next_steps:"次回"};
ok("admin cannot read private review",(await view(reviewPath,parent,reviewEnv)).status===403);
ok("member writes reflection",(await normal(reviewPath,reflection,memberToken,reviewEnv)).status===303);
ok("duplicate reflection denied",(await normal(reviewPath,reflection,memberToken,reviewEnv)).status===409);
r=await view(reviewPath+"?month="+reviewMonth,memberToken,reviewEnv);ok("own reflection escaped",r.status===200&&(await r.text()).includes("PRIVATE_REVIEW &lt;本文&gt;"));
r=await view(reviewPath+"?month="+reviewMonth,memberB,reviewEnv);ok("other reflection private",r.status===200&&!(await r.text()).includes("PRIVATE_REVIEW"));
ok("future reflection rejected",(await normal(reviewPath,{...reflection,month:"2099-12"},memberToken,reviewEnv)).status===400);
ok("member clears review",(await normal(reviewPath,{...reflection,revision:"1",achievements:"",improvements:"",next_steps:""},memberToken,reviewEnv)).status===303);
ok("reflection clear persisted",sql.prepare("SELECT achievements FROM member_monthly_reflections WHERE account_id=? AND month=?").get(a,reviewMonth).achievements==="");
r=await view("/account/card",memberToken,reviewEnv);ok("member card displays own ID",r.status===200&&(await r.text()).includes("member-a"));
ok("admin alone has no staff qualification",(await view("/account/card",parent,reviewEnv)).status===403);
ok("card flag off",(await view("/account/card",memberToken,env)).status===403);
ok("reflection flag off",(await view(reviewPath,memberToken,env)).status===403);

r=await normal("/admin/notice-target-save",{title:"RC2_URGENT_FIXTURE",body:"重要連絡本文",recipient:a,priority:"urgent",published:"1"},parent);ok("RC2 urgent notice created",r.status===303);
const urgent=sql.prepare("SELECT id,revision FROM targeted_notices WHERE title='RC2_URGENT_FIXTURE'").get();
r=await view("/communication-center?view=unread&kind=target",memberToken,reviewEnv);let filteredHtml=await r.text();ok("RC2 filtered target notification",r.status===200&&filteredHtml.includes("RC2_URGENT_FIXTURE")&&!filteredHtml.includes("MS7_SECRET_GOAL"));
r=await view("/communication-center?view=unread&kind=target",memberB,reviewEnv);ok("RC2 target filter protects recipient",r.status===200&&!(await r.text()).includes("RC2_URGENT_FIXTURE"));
r=await normal("/communication-center/read",{key:"target:"+urgent.id+":"+urgent.revision},memberToken,reviewEnv);ok("RC2 mark notification seen",r.status===303);
r=await view("/communication-center?view=seen&kind=target",memberToken,reviewEnv);ok("RC2 seen filter",r.status===200&&(await r.text()).includes("RC2_URGENT_FIXTURE"));
ok("RC2 notification confirmation is not notice read",!sql.prepare("SELECT 1 FROM targeted_notice_reads WHERE notice_id=?").get(urgent.id));
r=await view("/",memberToken,reviewEnv);ok("RC2 dashboard priority and service groups",r.status===200&&(await r.text()).includes("確認が必要な項目"));
ok("RC2 invalid filter",(await view("/communication-center?view=unknown",memberToken,reviewEnv)).status===400);
ok("RC2 duplicate filter",(await view("/communication-center?view=all&view=seen",memberToken,reviewEnv)).status===400);
r=await normal("/notices/target-read",{id:urgent.id},memberToken,reviewEnv);ok("RC2 notice body read separately",r.status===303&&!!sql.prepare("SELECT 1 FROM targeted_notice_reads WHERE notice_id=?").get(urgent.id));

const analyticsEnv={...reviewEnv,PORTAL_ACTIVITY_ANALYTICS_ENABLED:"true"};
const summaryPath="/activity/summary",historical=summaryPath+"?month=2024-03";
const logEntry=sql.prepare("INSERT INTO member_activity(id,account_id,kind,event_date,title) VALUES(?,?,?,?,'PRIVATE_ANALYTICS_LOG')");
for(const [n,owner,kind,date] of [[1101,a,"activity","2024-02-29"],[1102,a,"activity","2024-02-29"],[1103,a,"activity","2023-10-01"],[1104,a,"activity","2023-09-30"],[1105,b,"activity","2024-02-28"],[1106,a,"anniversary","2024-02-28"],[1107,a,"activity","2024-04-01"]])logEntry.run(uid(n),owner,kind,date);
const createGoal=sql.prepare("INSERT INTO member_support_goals(id,account_id,title,category,unit,target_value,state,created_at) VALUES(?,?,'PRIVATE_ANALYTICS_GOAL','event','回',1,?,?)");
for(const [n,owner,state,date] of [[1110,a,"archived","2024-02-29 15:00:00"],[1111,a,"active","2024-02-29 14:59:59"],[1112,b,"active","2024-02-28 09:00:00"]])createGoal.run(uid(n),owner,state,date);
const eventRow=sql.prepare("INSERT INTO participation_events(id,account_id,member_id,payload,state,actor_id) VALUES(?,?,?,?,?,?)");
for(const [n,owner,start,state] of [[1120,a,"2024-02-29T15:00:00Z","private"],[1121,a,"2024-02-29","private"],[1122,a,"2024-02-29T23:59:00+09:00","returned"],[1123,a,"2024-03-02","cancelled"],[1124,b,"2024-02-29","private"],[1125,a,"invalid","private"],[1126,a,"2024-04-01","private"]]){
 eventRow.run(uid(n),owner,owner===a?"member-a":"member-b",JSON.stringify({start,title:"PRIVATE_ANALYTICS_EVENT"}),state,owner);
}
r=await view(historical,memberToken,analyticsEnv);const trendHtml=await r.text();
const monthCells=(month,entries,days,goals,events)=>'<th scope="row">'+month+'</th><td>'+entries+'件</td><td>'+days+'日</td><td>'+goals+'件</td><td>'+events+'件</td>';
ok("six-month period and zero months",r.status===200&&trendHtml.includes("2023-10 ～ 2024-03（2024-03-31まで）")&&trendHtml.includes(monthCells("2024-01",0,0,0,0)));
ok("leap day, unique dates, eligible events and JST goal cutoff",trendHtml.includes(monthCells("2024-02",2,1,1,2))&&trendHtml.includes(monthCells("2024-03",0,0,1,1)));
ok("window totals exclude other owners, future months and anniversaries",trendHtml.includes(monthCells("合計",3,2,2,3)));
ok("analytics exposes counts only",!trendHtml.includes("PRIVATE_ANALYTICS")&&trendHtml.includes('href="/member-support/reflections?month=2024-03"'));
r=await view(historical+"&member="+a,memberB,analyticsEnv);ok("member URL cannot select another account",(await r.text()).includes(monthCells("合計",1,1,1,1)));
for(const query of ["month=2024-13","month=2024-1","month=2024-01&month=2024-02","month=2999-01"])ok("invalid analytics month "+query,(await view(summaryPath+"?"+query,memberToken,analyticsEnv)).status===400);
ok("personal analytics denied to administrator and anonymous",(await view(historical,parent,analyticsEnv)).status===403&&(await req(historical,{},analyticsEnv)).status===403);
r=await view(historical,memberToken,env);ok("flag off retains original overview",r.status===200&&(await r.text()).includes("<h2>月別の活動集計</h2>"));
r=await view("/",memberToken,analyticsEnv);ok("analytics reachable from member home",(await r.text()).includes('href="/activity/summary">ライバー活動分析'));
r=await req("/health",{},analyticsEnv);ok("analytics readiness uses existing schema",r.status===200&&(await r.json()).activityAnalyticsEnabled===true);

const deskEnv={...env,PORTAL_SUPPORT_DESK_ENABLED:"true"};
r=await req("/health",{},deskEnv);ok("desk missing migration",r.status===503);
sql.exec(read("migrations/0054_support_desk_routes.sql"));
r=await req("/health",{},deskEnv);ok("desk health",r.status===200&&(await r.json()).supportDeskEnabled);
const tech={title:"RC3_TECH_TICKET",body:"private technical issue",category:"other",route:"technical"};
r=await normal(requestBase+"/create",{...tech,route:"invalid"},memberToken,deskEnv);ok("invalid desk route denied",r.status===400);
r=await normal(requestBase+"/create",tech,memberToken,deskEnv);ok("technical inquiry created",r.status===303);
const techId=sql.prepare("SELECT id FROM member_support_requests WHERE title=?").get(tech.title).id;
const deskRoute=()=>sql.prepare("SELECT * FROM support_desk_routes WHERE request_id=?").get(techId);
ok("technical route persisted",deskRoute().route==="technical");
r=await view(requestBase+"?id="+techId,memberToken,deskEnv);ok("owner sees full ticket ID",r.status===200&&(await r.text()).includes("POP-TKT-"+techId));
r=await view(requestBase+"?id="+techId,memberB,deskEnv);ok("other member desk denied",r.status===404);
r=await view(adminBase+"?route=technical",parent,deskEnv);ok("technical queue filter",r.status===200&&(await r.text()).includes(tech.title));
r=await view(adminBase+"?route=operations",parent,deskEnv);ok("other queue excludes tech",r.status===200&&!(await r.text()).includes(tech.title));
const routeForm={id:techId,revision:"1",route_revision:"1",route:"operations"};
r=await normal(requestBase+"/route",routeForm,memberToken,deskEnv);ok("member cannot reroute",r.status===404);
r=await normal(adminBase+"/route",routeForm,parent,deskEnv);ok("admin reroutes",r.status===303&&deskRoute().route==="operations");
r=await normal(adminBase+"/route",{...routeForm,route:"activity"},parent,deskEnv);ok("stale route rejected",r.status===409);
r=await normal(adminBase+"/route",{...routeForm,route_revision:"2",route:"activity"},parent,env);ok("disabled route rejected",r.status===403);
ok("route audit retained",sql.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE target_id=? AND action LIKE 'support.route.%'").get(techId).n===2);
ok("desk no public writes",head===initialHead);
ok("desk foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);

{
const assetEnv={...env,PORTAL_CREATIVE_ASSETS_ENABLED:"true"};
r=await req("/health",{},assetEnv);ok("asset missing schema",r.status===503);
sql.exec(read("migrations/0057_creative_asset_versions.sql"));
r=await req("/health",{},assetEnv);ok("asset schema ready",r.status===200&&(await r.json()).creativeAssetsEnabled);
const asset={title:"RC3_OFFICIAL_ASSET",description:"Fixture usage terms",category:"asset",url:"https://example.org/assets/logo.png"};
r=await normal(resourceAdmin+"/save",{...asset,url:asset.url+"?token=fixture"},parent,assetEnv);ok("query-bearing asset URL rejected",r.status===400);
r=await normal(resourceAdmin+"/save",{...asset,url:asset.url+"#secret"},parent,assetEnv);ok("fragment asset URL rejected",r.status===400);
r=await normal(resourceAdmin+"/save",asset,parent,assetEnv);ok("asset draft created",r.status===303);
const assetId=sql.prepare("SELECT id FROM member_support_resources WHERE title=?").get(asset.title).id;
const historyUrl=resourceAdmin+"?history="+assetId;
r=await view(resources+"?category=asset",memberToken,assetEnv);ok("draft asset hidden",r.status===200&&!(await r.text()).includes(asset.title));
r=await normal(resourceAdmin+"/state",{id:assetId,revision:"1",state:"published"},parent,assetEnv);ok("asset published",r.status===303);
r=await view(resources+"?category=asset",memberToken,assetEnv);ok("published asset current revision",r.status===200&&(await r.text()).includes("Rev 2"));
r=await view(historyUrl,parent,assetEnv);ok("admin sees approved version metadata",r.status===200&&(await r.text()).includes("Rev 2"));
ok("member denied asset history",(await view(resources+"?history="+assetId,memberToken,assetEnv)).status===403);
r=await normal(resourceAdmin+"/save",{...asset,id:assetId,revision:"2",title:"RC3_OFFICIAL_ASSET_V2"},parent,assetEnv);ok("asset edit returns to draft",r.status===303);
r=await normal(resourceAdmin+"/state",{id:assetId,revision:"3",state:"published"},parent,assetEnv);ok("new asset revision published",r.status===303);
ok("approved revision history preserved",sql.prepare("SELECT revision FROM creative_asset_versions WHERE resource_id=? ORDER BY revision").all(assetId).map(x=>x.revision).join(",")==="2,4");
r=await normal(resourceAdmin+"/state",{id:assetId,revision:"4",state:"archived"},parent,assetEnv);ok("asset archived",r.status===303);
r=await view(resources+"?category=asset",memberToken,assetEnv);ok("archived asset hidden",r.status===200&&!(await r.text()).includes("RC3_OFFICIAL_ASSET"));
ok("asset no public changes",head===initialHead);
ok("asset foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
}

{
const voiceEnv={...env,PORTAL_MEMBER_VOICE_ENABLED:"true"};
r=await req("/health",{},voiceEnv);ok("voice missing schema",r.status===503);
sql.exec(read("migrations/0058_member_voice.sql"));
r=await req("/health",{},voiceEnv);ok("voice schema ready",r.status===200&&(await r.json()).memberVoiceEnabled);
const proposalTitle="RC3_PRIVATE_PROPOSAL";
r=await normal(requestBase+"/create",{title:proposalTitle,category:"feedback",body:"fixture proposal"},memberToken,voiceEnv);ok("feedback ticket created",r.status===303);
const id=sql.prepare("SELECT id FROM member_support_requests WHERE title=?").get(proposalTitle).id;
const submit={id,revision:"0",state:"submitted",confirm:"yes"};
ok("no automatic proposal",!sql.prepare("SELECT 1 FROM member_voice_proposals WHERE request_id=?").get(id));
ok("foreign proposal denied",(await normal("/member-voice",submit,memberB,voiceEnv)).status===409);
ok("confirmation required",(await normal("/member-voice",{...submit,confirm:""},memberToken,voiceEnv)).status===400);
ok("member submits",(await normal("/member-voice",submit,memberToken,voiceEnv)).status===303);
ok("duplicate submission denied",(await normal("/member-voice",submit,memberToken,voiceEnv)).status===409);
r=await view("/member-voice",memberB,voiceEnv);ok("foreign proposal hidden",r.status===200&&!(await r.text()).includes(proposalTitle));
const decision=(revision,state,note="fixture decision")=>normal("/admin/member-voice",{id,revision,state,note},parent,voiceEnv);
ok("cannot skip review",(await decision("1","accepted")).status===409);
ok("review",(await decision("1","reviewing")).status===303);
ok("stale decision",(await decision("1","declined")).status===409);
ok("accept",(await decision("2","accepted")).status===303);
ok("member cannot self approve",(await normal("/member-voice",{id,revision:"3",state:"completed"},memberToken,voiceEnv)).status===409);
ok("implement",(await decision("3","implementing")).status===303);
ok("complete",(await decision("4","completed","RC3 completed note")).status===303);
r=await view(requestBase+"?id="+id,memberToken,voiceEnv);ok("member sees decision history",r.status===200&&(await r.text()).includes("RC3 completed note"));
ok("voice history retained",sql.prepare("SELECT COUNT(*) AS n FROM member_voice_history WHERE request_id=?").get(id).n===5);
ok("voice no public writes",head===initialHead);
ok("voice foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
}

{
const badgeEnv={...env,PORTAL_ACHIEVEMENT_BADGES_ENABLED:"true"};
r=await req("/health",{},badgeEnv);ok("badge missing schema",r.status===503);
sql.exec(read("migrations/0059_achievement_badges.sql"));
r=await req("/health",{},badgeEnv);ok("badge schema ready",r.status===200&&(await r.json()).achievementBadgesEnabled);
const adminPath="/admin/achievements",memberPath="/achievements",master={action:"master-create",title:"RC3_BADGE",criteria:"Activity evidence",kind:"activity"};
ok("member cannot create master",(await normal(adminPath,master,memberToken,badgeEnv)).status===403);
ok("master created",(await normal(adminPath,master,parent,badgeEnv)).status===303);
ok("duplicate master denied",(await normal(adminPath,master,parent,badgeEnv)).status===409);
const masterId=sql.prepare("SELECT id FROM achievement_badge_master WHERE title=?").get(master.title).id,source=uid(980);
sql.prepare("INSERT INTO member_activity(id,account_id,kind,event_date,title,description) VALUES(?,?,'activity','2026-01-01','RC3_SHARED_EVIDENCE','RC3_SECRET_DETAIL')").run(source,a);
const claim={action:"claim",master:masterId,source,confirm:"yes"};
ok("foreign evidence rejected",(await normal(memberPath,claim,memberB,badgeEnv)).status===409);
ok("explicit evidence consent required",(await normal(memberPath,{...claim,confirm:""},memberToken,badgeEnv)).status===400);
ok("member claims",(await normal(memberPath,claim,memberToken,badgeEnv)).status===303);
ok("duplicate claim rejected",(await normal(memberPath,claim,memberToken,badgeEnv)).status===409);
const id=sql.prepare("SELECT id FROM achievement_badge_claims WHERE master_id=? AND account_id=?").get(masterId,a).id;
r=await view(adminPath,parent,badgeEnv);const html=await r.text();ok("admin sees consented title only",r.status===200&&html.includes("RC3_SHARED_EVIDENCE")&&!html.includes("RC3_SECRET_DETAIL"));
r=await view(memberPath,memberB,badgeEnv);ok("foreign claim hidden",r.status===200&&!(await r.text()).includes("RC3_SHARED_EVIDENCE"));
const publish={action:"publish",id,revision:"2",confirm:"yes"};
ok("pending award cannot publish",(await normal(memberPath,{...publish,revision:"1"},memberToken,badgeEnv)).status===409);
ok("admin awards",(await normal(adminPath,{action:"decide",id,revision:"1",state:"awarded",decision:"Confirmed fixture"},parent,badgeEnv)).status===303);
ok("foreign award cannot publish",(await normal(memberPath,publish,memberB,badgeEnv)).status===409);
ok("no automatic profile request",!sql.prepare("SELECT 1 FROM profile_requests WHERE account_id=?").get(a));
ok("member explicit publication consent",(await normal(memberPath,{...publish,confirm:""},memberToken,badgeEnv)).status===400);
ok("member submits badge publication",(await normal(memberPath,publish,memberToken,badgeEnv)).status===303);
const patch=JSON.parse(sql.prepare("SELECT patch_json FROM profile_requests WHERE account_id=? AND status='pending'").get(a).patch_json);
ok("public payload contains only badge name and date",patch.recordPublication.title==="【記念バッジ】RC3_BADGE"&&patch.recordPublication.description===""&&!JSON.stringify(patch).includes("RC3_SHARED_EVIDENCE"));
ok("duplicate pending publication denied",(await normal(memberPath,publish,memberToken,badgeEnv)).status===409);
ok("badge no public writes",head===initialHead);
ok("badge foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
const rc4={...badgeEnv,PORTAL_BADGE_REVOCATION_ENABLED:"true",PORTAL_BADGE_REMOVAL_ENABLED:"true",PORTAL_BADGE_IMAGES_ENABLED:"true"};
ok("RC4 badge schema absent",(await req("/health",{},rc4)).status===503);
sql.exec(read("migrations/0067_achievement_revocations.sql"));
sql.exec(read("migrations/0068_achievement_badge_images.sql"));
ok("RC4 badge schema ready",(await req("/health",{},rc4)).status===200);
const revoke={action:"revoke",id,revision:"2",reason:"RC4 fixture correction",confirm:"yes"};
ok("member cannot revoke",(await normal(adminPath,revoke,memberToken,rc4)).status===403);
ok("revoke requires consent",(await normal(adminPath,{...revoke,confirm:""},parent,rc4)).status===400);
ok("pending publication blocks revocation",(await normal(adminPath,revoke,parent,rc4)).status===409);
const pending=sql.prepare("SELECT id FROM profile_requests WHERE account_id=? AND status='pending'").get(a);
ok("withdraw pending publication",(await normal("/profile/withdraw",{id:pending.id},memberToken,rc4)).status===303);
ok("stale revocation rejected",(await normal(adminPath,{...revoke,revision:"1"},parent,rc4)).status===409);
ok("admin revokes",(await normal(adminPath,revoke,parent,rc4)).status===303);
ok("duplicate revocation rejected",(await normal(adminPath,revoke,parent,rc4)).status===409);
ok("original award preserved",sql.prepare("SELECT state FROM achievement_badge_claims WHERE id=?").get(id).state==="awarded");
ok("effective revocation",sql.prepare("SELECT effective_state FROM achievement_badge_effective WHERE id=?").get(id).effective_state==="revoked");
ok("revoked publication denied",(await normal(memberPath,publish,memberToken,rc4)).status===409);
ok("revocation remains effective with flag off",(await normal(memberPath,publish,memberToken,badgeEnv)).status===409);
r=await view(memberPath,memberToken,rc4);ok("owner sees revocation",r.status===200&&(await r.text()).includes(revoke.reason));
r=await view(memberPath,memberB,rc4);ok("other member cannot see revocation",r.status===200&&!(await r.text()).includes(revoke.reason));
const removal={...publish,action:"remove-publication"};
ok("foreign removal denied",(await normal(memberPath,removal,memberB,rc4)).status===409);
ok("unpublished removal denied",(await normal(memberPath,removal,memberToken,rc4)).status===409);
const award=sql.prepare("SELECT awarded_date FROM achievement_badge_claims WHERE id=?").get(id);
talents[0].achievements=[{date:award.awarded_date,title:"【記念バッジ】RC3_BADGE",description:""}];
// Publication-enabled Worker reads the Git dataset, not the Pages mirror.
const fixtureTree=new Map(trees.get(commits.get(head).tree.sha));
fixtureTree.set("data/talents.json",storeBlob(Buffer.from(JSON.stringify(talents)).toString("base64")));
const fixtureTreeSha=sha("badge-fixture-tree");trees.set(fixtureTreeSha,fixtureTree);
const fixtureHead=sha("badge-fixture-head");commits.set(fixtureHead,{sha:fixtureHead,tree:{sha:fixtureTreeSha},parents:[{sha:head}]});head=fixtureHead;
ok("revoked badge removal request allowed",(await normal(memberPath,removal,memberToken,rc4)).status===303);
const removalPatch=JSON.parse(sql.prepare("SELECT patch_json FROM profile_requests WHERE account_id=? AND status='pending'").get(a).patch_json);
ok("removal scoped to claim",removalPatch.recordPublication.operation==="remove-badge"&&removalPatch.recordPublication.claimId===id);
ok("duplicate removal denied",(await normal(memberPath,removal,memberToken,rc4)).status===409);
const jpeg=Uint8Array.from([255,216,255,192,0,11,8,0,1,0,1,1,1,17,0,255,218,0,8,1,1,0,0,63,0,12,255,0,255,217]);
const upload=(revision,t=parent,extra={})=>{const f=new FormData();for(const [k,v] of Object.entries({id:masterId,revision,confirm:"yes",csrf,...extra}))f.set(k,v);if(extra.remove!=="yes")f.set("image",new Blob([jpeg],{type:"image/jpeg"}),"badge.jpg");return req("/admin/achievements/image-save",{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+t+"; __Host-poppoo_csrf="+csrf},body:f},rc4);};
ok("member image upload denied",(await upload("0",memberToken)).status===403);
ok("admin image upload",(await upload("0")).status===303);
ok("stale image upload denied",(await upload("0")).status===409);
const imagePath="/achievements/image?id="+masterId;
ok("anonymous image denied",(await req(imagePath,{},rc4)).status===403);
r=await view(imagePath,memberToken,rc4);ok("member image read",r.status===200&&r.headers.get("Content-Type")==="image/jpeg");
ok("admin image removal",(await upload("1",parent,{remove:"yes"})).status===303);
ok("removed image unavailable",(await view(imagePath,memberToken,rc4)).status===404);
ok("RC4 no public writes before approval",head===fixtureHead);
const removalId=sql.prepare("SELECT id FROM profile_requests WHERE account_id=? AND status='pending'").get(a).id;
const revision=fixtureTree.get("data/talents.json");
r=await view("/admin/reviews",parent,rc4);ok("removal review visible",r.status===200&&(await r.text()).includes("記念バッジの掲載削除"));
r=await normal("/admin/review",{id:removalId,kind:"profile",decision:"approve",note:"",revision,confirm:"yes"},parent,rc4);
ok("approved removal reflected",r.status===303&&head!==fixtureHead&&publicData("talents").find(t=>t.id==="member-a").achievements.length===0);
ok("removal retains revoked award",sql.prepare("SELECT effective_state FROM achievement_badge_effective WHERE id=?").get(id).effective_state==="revoked");
ok("RC4 foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
// MM-E4d2: actual Worker routes, isolated D1 and mock KV/Git, never live services.
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^00(7[1-9]|8[0-3])_.*\.sql$/.test(n)).sort())sql.exec(read("migrations/"+name));
const kvStore=new Map(),MEDIA_KV={async put(key,bytes){kvStore.set(key,new Uint8Array(bytes).slice().buffer)},async get(key){return kvStore.get(key)||null},async delete(key){kvStore.delete(key)}};
const mediaEnv={...rc4,PORTAL_CREATIVE_ASSETS_ENABLED:"true",PORTAL_MEDIA_INTAKE_ENABLED:"true",PORTAL_MEDIA_PUBLICATION_ENABLED:"true",MEDIA_KV};
function mediaPost(path,fields,token=parent,file=false,origin=base){
 const body=file?new FormData():new URLSearchParams();
 for(const [k,v] of Object.entries({csrf,confirm:"yes",...fields}))body.set(k,v);
 if(file)body.set("image",new Blob([jpeg],{type:"image/jpeg"}),"fixture.jpg");
 return req(path,{method:"POST",headers:{Origin:origin,"Sec-Fetch-Site":"same-origin","CF-Connecting-IP":"192.0.2.44",Cookie:"__Host-poppoo_session="+token+"; __Host-poppoo_csrf="+csrf},body},mediaEnv);
}
const mediaHead=head;
ok("KV badge replacement", (await mediaPost("/admin/achievements/image-save",{id:masterId,revision:"2"},parent,true)).status===303);
const badgeStored=sql.prepare("SELECT image_data FROM achievement_badge_images WHERE master_id=?").get(masterId).image_data;
ok("badge D1 stores reference marker only",new TextDecoder().decode(badgeStored).startsWith("kv:")&&badgeStored.length===39);
r=await view(imagePath,memberToken,mediaEnv);ok("KV badge authorized preview",r.status===200&&Buffer.from(await r.arrayBuffer()).equals(Buffer.from(jpeg)));
const assetPath="/admin/member-support/resources/image-save",assetFields={title:"MM_E4_KV_ASSET",description:"fixture rights"};
ok("member cannot upload asset",(await mediaPost(assetPath,assetFields,memberToken,true)).status===403);
ok("cross origin asset upload denied",(await mediaPost(assetPath,assetFields,parent,true,"https://other.invalid")).status===403);
ok("admin asset upload",(await mediaPost(assetPath,assetFields,parent,true)).status===303);
const asset=sql.prepare("SELECT * FROM member_support_resources WHERE title='MM_E4_KV_ASSET'").get();
ok("asset draft has private reference",asset.state==="draft"&&!!asset.image_ref);
const assetImage="/member-support/resources/image?id="+asset.id+"&v="+asset.revision;
ok("draft asset inaccessible to member",(await view(assetImage,memberToken,mediaEnv)).status===404);
r=await view("/admin"+assetImage,parent,mediaEnv);ok("admin draft asset preview",r.status===200&&Buffer.from(await r.arrayBuffer()).equals(Buffer.from(jpeg)));
ok("asset publish approval",(await mediaPost("/admin/member-support/resources/state",{id:asset.id,revision:String(asset.revision),state:"published"})).status===303);
r=await view("/member-support/resources/image?id="+asset.id+"&v="+(asset.revision+1),memberToken,mediaEnv);ok("published asset member preview",r.status===200&&Buffer.from(await r.arrayBuffer()).equals(Buffer.from(jpeg)));
ok("private asset and badge never write public Git",head===mediaHead);
ok("member cannot access CMS image management",(await view("/admin/cms-media",memberToken,mediaEnv)).status===403);
ok("admin CMS image staging",(await mediaPost("/admin/cms-media/upload",{folder:"news"},parent,true)).status===303);
const cms=sql.prepare("SELECT r.id,r.revision,b.path FROM media_requests r JOIN cms_media_bindings b ON b.request_id=r.id").get();
ok("CMS staging did not publish",head===mediaHead&&!!cms.path);
r=await view("/admin/cms-media/image?id="+cms.id,parent,mediaEnv);ok("CMS private preview",r.status===200&&Buffer.from(await r.arrayBuffer()).equals(Buffer.from(jpeg)));
ok("CMS publish requires explicit confirmation",(await mediaPost("/admin/cms-media/publish",{id:cms.id,revision:String(cms.revision),confirm:"no"})).status===403);
ok("CMS approved public image",(await mediaPost("/admin/cms-media/publish",{id:cms.id,revision:String(cms.revision)})).status===303);
ok("CMS publishes fixed path only",head!==mediaHead&&trees.get(commits.get(head).tree.sha).has(cms.path));
ok("CMS job finished",sql.prepare("SELECT state FROM cms_media_jobs WHERE request_id=?").get(cms.id).state==="published");
ok("MM-E4 combined foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
}
