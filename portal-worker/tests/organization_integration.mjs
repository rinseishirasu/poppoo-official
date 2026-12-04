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
sql.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(?,?,?,?)").run(uid(900),admin,"fixture-audit-unique",a);
sql.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(?,?,?,?)").run(uid(901),admin,"fixture-audit-other",b);
let auditResponse=await view("/admin/audit?action=fixture-audit-unique&actor="+admin,parent);
let auditHtml=await auditResponse.text();
ok("audit exact filters",auditResponse.status===200&&auditHtml.includes("fixture-audit-unique")&&!auditHtml.includes("fixture-audit-other"));
auditResponse=await view("/admin/audit?target="+b,parent);auditHtml=await auditResponse.text();
ok("audit target filter",auditResponse.status===200&&auditHtml.includes("fixture-audit-other")&&!auditHtml.includes("fixture-audit-unique"));
ok("audit member denied",(await view("/admin/audit?action=fixture-audit-unique",memberToken)).status===403);
ok("audit repeated filter rejected",(await view("/admin/audit?action=a&action=b",parent)).status===400);
auditResponse=await view("/admin/audit?action="+encodeURIComponent("<script>alert(1)</script>"),parent);auditHtml=await auditResponse.text();
ok("audit filter escaped",auditResponse.status===200&&!auditHtml.includes("<script>alert(1)</script>")&&auditHtml.includes("&lt;script&gt;"));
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

const workEnv={...env,PORTAL_DEPARTMENT_WORK_ENABLED:"true"};
const workUrl="/staff/work",workView=(url,t)=>view(url,t,workEnv);
const save=(fields,t=memberB)=>normal(workUrl,fields,t,workEnv);
ok("missing work migration reported",(await req("/health",{},workEnv)).status===503);
const maintenanceWorkEnv={...workEnv,PORTAL_MAINTENANCE:"true"};
let maintenanceWorkHealth=await (await req("/health",{},maintenanceWorkEnv)).json();
ok("maintenance exposes missing work schema",maintenanceWorkHealth.workSchemaReady===false&&maintenanceWorkHealth.departmentWorkEnabled===false);
sql.exec(read("migrations/0042_department_work.sql"));
ok("work health ready",(await (await req("/health",{},workEnv)).json()).departmentWorkEnabled);
maintenanceWorkHealth=await (await req("/health",{},maintenanceWorkEnv)).json();
ok("maintenance exposes migrated work schema",maintenanceWorkHealth.workSchemaReady===true&&maintenanceWorkHealth.departmentWorkEnabled===false);
const sales=uid(71),salesPos=uid(72),desk=uid(73);
const addDept=sql.prepare("INSERT INTO organization_departments(id,name,actor_id) VALUES(?,?,?)");
const addPos=sql.prepare("INSERT INTO organization_positions(id,department_id,title,actor_id) VALUES(?,?,?,?)");
const appoint=sql.prepare("INSERT INTO organization_appointments(account_id,position_id,staff_revision,actor_id) VALUES(?,?,?,?)");
addDept.run(sales,"営業部",admin);
addPos.run(salesPos,sales,"営業担当",admin);
addPos.run(desk,d.id,"運営担当",admin);
appoint.run(b,salesPos,2,admin);
appoint.run(b,desk,2,admin);
ok("titles alone grant no work access",(await workView(workUrl,memberB)).status===403);
const grant=(role,kind,revision="0",enabled="1")=>({kind:"workPermission",id:role,work_kind:kind,revision,enabled});
const grantSales=grant(salesPos,"partnership"),grantTask=grant(desk,"task");
ok("staff cannot grant permissions",(await post(grantSales,memberB,workEnv)).status===403);
ok("grant requires administrator password",(await normal(path,{...grantSales,current:"incorrect"},parent,workEnv)).status===403);
ok("grant unavailable with feature off",(await post(grantSales)).status===403);
ok("system grants partnership permission",(await post(grantSales,parent,workEnv)).status===303);
ok("system grants department task permission",(await post(grantTask,parent,workEnv)).status===303);
ok("system administrator settings show both revocation actions",(await (await workView(path,parent)).text()).includes("営業案件の権限を解除"));
ok("staff home links to accessible work",(await (await workView("/staff",memberB)).text()).includes('href="/staff/work"'));
const salesUrl=workUrl+"?department="+sales+"&kind=partnership",taskUrl=workUrl+"?department="+d.id+"&kind=task";
const item={department:sales,kind:"partnership",id:uid(80),revision:"0",title:"外部コラボ調整",partner:"相手先 <A>",state:"inquiry",assignee:b,next_action:"日程候補を確認",due_date:"2028-02-29"};
const task={...item,department:d.id,kind:"task",id:uid(81),title:"告知準備",state:"open"};
ok("unauthorized reader denied",(await workView(salesUrl,memberToken)).status===403);
ok("administrator has no implicit case access",(await workView(salesUrl,parent)).status===403);
ok("wrong scope on direct save denied",(await save({...item,department:d.id})).status===403);
ok("invalid date rejected",(await save({...item,due_date:"2027-02-29"})).status===400);
ok("ineligible assignee rejected",(await save({...item,assignee:a})).status===409);
ok("partnership created",(await save(item)).status===303);
ok("retry cannot duplicate item",(await save(item)).status===409);
ok("department task created",(await save(task)).status===303);
let casePage=await (await workView(salesUrl,memberB)).text();
ok("sales page escapes partner and isolates tasks",casePage.includes("相手先 &lt;A&gt;")&&!casePage.includes(task.title));
ok("member cannot access ungranted kind",(await workView(workUrl+"?department="+d.id+"&kind=partnership",memberB)).status===404);
ok("wrong kind state rejected",(await save({...task,state:"inquiry",revision:"1"})).status===400);
ok("stale scope cannot move item",(await save({...task,id:item.id,revision:"1"})).status===409);
ok("partnership progress saved",(await save({...item,revision:"1",state:"negotiating"})).status===303);
ok("stale edit rejected",(await save({...item,revision:"1",state:"closed"})).status===409);
r=await save({...item,revision:"2",state:"closed"});
ok("closed cases have a reachable archive",r.status===303&&r.headers.get("Location")===salesUrl+"&closed=1"&&(await (await workView(salesUrl+"&closed=1",memberB)).text()).includes(item.title));
ok("active list excludes completed case",!(await (await workView(salesUrl,memberB)).text()).includes(item.title));
ok("department flag off blocks writes",(await normal(workUrl,{...task,revision:"1"},memberB,env)).status===403);
const caseNotes=salesUrl+"&item="+item.id;
const note={...item,revision:"3",note_id:uid(91),body:"次の窓口に共有 <担当交代>"};
const sendNote=(v,t=memberB)=>normal(workUrl+"/note",v,t,workEnv);
ok("case note appended",(await sendNote(note)).status===303);
ok("retry cannot duplicate handover",(await sendNote(note)).status===409);
ok("old case version rejects new handover",(await sendNote({...note,revision:"1",note_id:uid(92)})).status===409);
ok("handover rendered to its department",(await (await workView(caseNotes,memberB)).text()).includes("次の窓口に共有 &lt;担当交代&gt;"));
sql.prepare("INSERT INTO management_staff(account_id,enabled,actor_id) VALUES(?,1,?)").run(a,admin);
sql.prepare("INSERT INTO organization_staff(account_id,manager_revision,actor_id) VALUES(?,1,?)").run(a,admin);
appoint.run(a,desk,1,admin);
ok("other department staff cannot see the sales case",(await workView(taskUrl,memberToken)).status===200&&(await workView(caseNotes,memberToken)).status===404);
ok("cross-department notes excluded from feed",!(await (await workView("/staff/updates",memberToken)).text()).includes("次の窓口に共有"));
appoint.run(a,salesPos,1,admin);
ok("authorized feed shows incoming note",(await (await workView("/staff/updates",memberToken)).text()).includes("次の窓口に共有"));
ok("feed excludes own notes",!(await (await workView("/staff/updates",memberB)).text()).includes("次の窓口に共有"));
ok("authorized successor can read past handover notes",(await (await workView(caseNotes,memberToken)).text()).includes("次の窓口に共有"));
const handover=await save({...item,revision:"3",state:"agreed",assignee:a},memberToken);
ok("authorized successor takes ownership",handover.status===303&&getRow("department_work_items",item.id).assignee_id===a);
const addNote=sql.prepare("INSERT INTO department_work_notes(id,item_id,item_revision,actor_id,body) VALUES(?,?,4,?,?)");
for(let n=0;n<25;n++)addNote.run(uid(200+n),item.id,a,"NOTE_"+n);
const recent=await (await workView(caseNotes,memberToken)).text();
const cursor=recent.match(/&amp;before=(\d+)"/)?.[1];
ok("older notes remain reachable",!!cursor&&!recent.includes("次の窓口に共有")&&(await (await workView(caseNotes+"&before="+cursor,memberToken)).text()).includes("次の窓口に共有"));
ok("unrelated department cannot read notes",(await workView(taskUrl+"&item="+item.id,memberB)).status===404);
ok("unrelated department cannot attach notes",(await sendNote({...note,department:d.id,kind:"task",note_id:uid(92)})).status===409);
ok("system revokes sales permission",(await post(grant(salesPos,"partnership","1","0"),parent,workEnv)).status===303);
ok("revocation removes note access",(await workView(caseNotes,memberB)).status===404&&(await sendNote({...note,note_id:uid(92)})).status===403);
ok("sales revocation hides archived cases",(await workView(salesUrl+"&closed=1",memberB)).status===404);
ok("sales revocation blocks stale case form",(await save({...item,revision:"3"})).status===403);
ok("independent task permission retained",(await workView(taskUrl,memberB)).status===200);
sql.prepare("UPDATE organization_appointments SET revision=2,enabled=0,actor_id=? WHERE account_id=? AND position_id=?").run(admin,b,desk);
ok("role removal revokes task mutation",(await save({...task,revision:"1",state:"done"})).status===403);
ok("department activity audit recorded",sql.prepare("SELECT count(*) n FROM audit_log WHERE action LIKE 'department.%'").get().n===8);
ok("work records do not publish",head===initialHead);
ok("work migration foreign keys valid",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log("ORGANIZATION, STAFF AND DEPARTMENT WORK INTEGRATION PASS "+count);

const todayJst=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
const entry=sql.prepare("INSERT INTO member_activity(id,account_id,kind,event_date,title) VALUES(?,?,?,?,?)");
for(const [key,owner,kind,day] of [[301,a,"activity",todayJst],[302,a,"activity",todayJst],[303,b,"activity",todayJst],[304,a,"anniversary",todayJst],[305,a,"activity","2099-12-31"]])entry.run(uid(key),owner,kind,day,"fixture");
const summary=await workView("/activity/summary",memberToken);
ok("six monthly rows count only own elapsed activity dates",summary.status===200&&(await summary.text()).includes(todayJst.slice(0,7)+'</th><td>2件</td><td>1日</td>'));
ok("administrator cannot view personal activity summary",(await workView("/activity/summary",parent)).status===403);
ok("removed work role cannot open updates",(await workView("/staff/updates",memberB)).status===403);
