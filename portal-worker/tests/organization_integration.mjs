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

{
 const optional=Object.keys(env).filter(k=>k.startsWith("PORTAL_")&&!["PORTAL_PRODUCTION_ENABLED","PORTAL_PUBLICATION_ENABLED","PORTAL_DISCORD_ENABLED","PORTAL_RECOVERY_ENABLED","PORTAL_MAINTENANCE","PORTAL_TEST_MODE"].includes(k));
 const grouped={...env},flags={};for(const k of optional){flags[k]=grouped[k]==="true";delete grouped[k];}
 grouped.PORTAL_FEATURE_FLAGS=JSON.stringify({version:1,flags});
 const legacy=await (await req("/health")).json(),response=await req("/health",{},grouped),next=await response.json();
 ok("grouped health matches legacy effective features",response.status===200&&next.featureConfigurationMode==="grouped"&&Object.keys(legacy).filter(k=>k!=="featureConfigurationMode").every(k=>legacy[k]===next[k]));
 ok("grouped actual authorized organization route",(await view("/admin/organization",parent,grouped)).status===200);
 ok("grouped permissions remain isolated",(await view("/admin/organization",memberToken,grouped)).status===403);
 let off=await (await req("/health",{},{...grouped,PORTAL_ORGANIZATION_ENABLED:"false"})).json();ok("explicit individual OFF overrides grouped ON",off.organizationEnabled===false&&off.staffPortalEnabled===false);
 off=await (await req("/health",{},{...grouped,PORTAL_MAINTENANCE:"true"})).json();ok("grouping cannot override maintenance",off.productionEnabled===false&&off.memberModeEnabled===false);
 for(const raw of ["{",JSON.stringify({version:2,flags}),JSON.stringify({version:1,flags:{PORTAL_PRODUCTION_ENABLED:true}}),JSON.stringify({version:1,flags:{PASSWORD_PEPPER:true}}),JSON.stringify({version:1,flags:{PORTAL_ORGANIZATION_ENABLED:"true"}}),JSON.stringify({version:1,flags:{PORTAL_UNKNOWN_ENABLED:true}}),'{"version":1,"flags":{"__proto__":true}}']){
  const bad=await req("/health",{},{...env,PORTAL_FEATURE_FLAGS:raw});const body=await bad.json();ok("invalid grouped configuration blocked",bad.status===503&&body.featureConfigurationValid===false&&!JSON.stringify(body).includes(env.PASSWORD_PEPPER));
 }
 let pending=0;await worker.scheduled({}, {...env,PORTAL_FEATURE_FLAGS:"{"},{waitUntil(){pending++}});ok("invalid grouped configuration skips scheduled writes",pending===0);
}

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
let diagnostic=await view("/admin/diagnostics",parent),diagnosticHtml=await diagnostic.text();
ok("system diagnostics page",diagnostic.status===200&&diagnosticHtml.includes("SYSTEM DIAGNOSTICS")&&diagnosticHtml.includes("主担当マネージャー未割当"));
ok("diagnostics anonymous denied",(await req("/admin/diagnostics")).status===403);
ok("diagnostics member denied",(await view("/admin/diagnostics",memberToken)).status===403);
diagnostic=await view("/admin/diagnostics",parent,{...env,PORTAL_MANAGEMENT_ENABLED:"false",PORTAL_ORGANIZATION_ENABLED:"false"});
ok("disabled diagnostics explicitly shown",diagnostic.status===200&&(await diagnostic.text()).includes("対象機能無効"));
diagnostic=await view("/admin/diagnostics",parent,{...env,PORTAL_MAINTENANCE:"true"});
ok("diagnostics readable during maintenance",diagnostic.status===200);
r=await view(path+"?staff=pending",parent);
ok("staff pending filter",r.status===200&&(await r.text()).includes('value="pending" selected'));
r=await view(path+"?staff=unknown",parent);ok("invalid staff filter rejected",r.status===400);
r=await view(path+"?staff=all&staff=active",parent);ok("duplicate staff filter rejected",r.status===400);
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
for(const key of ["work","contact","people","more"]){
 const hub="/staff/hub/"+key,response=await workView(hub,memberB),html=await response.text();
 ok("OX staff hub "+key,response.status===200&&html.includes('data-ox-context="staff"')&&html.includes('href="'+hub+'"'));
 ok("OX staff hub "+key+" unappointed denied",(await workView(hub,parent)).status===403);
 ok("OX staff hub "+key+" disabled denied",(await view(hub,memberB,{...workEnv,PORTAL_STAFF_ENABLED:"false"})).status===403);
}
const ownWorkHub=await (await workView("/staff/hub/work",memberB)).text();
ok("OX assigned work shows both assigned items",ownWorkHub.includes('id="ox-staff-assigned"')&&ownWorkHub.includes(item.title)&&ownWorkHub.includes(task.title));
const disabledWorkHub=await (await view("/staff/hub/work",memberB,env)).text();
ok("OX assigned work disabled flag",!disabledWorkHub.includes(item.title)&&!disabledWorkHub.includes('href="/staff/work"'));
const staffHomeOx=await (await workView("/staff",memberB)).text();
ok("OX staff quick actions",staffHomeOx.includes('data-mx-quick-save')&&staffHomeOx.includes('data-mx-quick-key=')&&staffHomeOx.includes('href="/staff/hub/work#ox-staff-assigned"'));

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
ok("OX own work excludes completed cases",!(await (await workView("/staff/hub/work",memberB)).text()).includes(item.title));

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

const meetingEnv={...workEnv,PORTAL_STAFF_MEETINGS_ENABLED:"true"};
const meetingUrl="/staff/meetings",meetingScope=meetingUrl+"?department="+sales;
r=await req("/health",{},meetingEnv);ok("missing meetings schema not ready",r.status===503&&!(await r.json()).meetingSchemaReady);
sql.exec(read("migrations/0043_staff_meetings.sql"));
r=await req("/health",{},meetingEnv);ok("meeting health",r.status===200&&(await r.json()).staffMeetingsEnabled);
ok("meeting ungranted denied",(await view(meetingScope,memberToken,meetingEnv)).status===403);
sql.prepare("INSERT INTO staff_meeting_permissions(position_id,enabled,revision,actor_id) VALUES(?,1,1,?)").run(salesPos,admin);
ok("meeting admin not automatically granted access",(await view(meetingScope,parent,meetingEnv)).status===403);
const record={department:sales,id:uid(400),kind:"minutes",meeting_date:"2026-12-05",title:"Fixture minutes",body:"決定事項 <内部記録>"};
ok("meeting create",(await normal(meetingUrl,record,memberToken,meetingEnv)).status===303);
ok("meeting duplicate rejected",(await normal(meetingUrl,record,memberToken,meetingEnv)).status===409);
r=await view(meetingScope,memberB,meetingEnv);ok("department colleague sees escaped minutes",r.status===200&&(await r.text()).includes("決定事項 &lt;内部記録&gt;"));
ok("other scope denied",(await view(meetingUrl+"?department="+d.id,memberToken,meetingEnv)).status===404);
ok("disabled meeting flag denied",(await view(meetingScope,memberToken,workEnv)).status===403);
ok("meeting invalid date rejected",(await normal(meetingUrl,{...record,id:uid(401),meeting_date:"2026-02-30"},memberToken,meetingEnv)).status===400);
assert.throws(()=>sql.prepare("UPDATE staff_meeting_records SET body='edited' WHERE id=?").run(record.id));
assert.throws(()=>sql.prepare("DELETE FROM staff_meeting_records WHERE id=?").run(record.id));
sql.prepare("UPDATE staff_meeting_permissions SET enabled=0,revision=2,actor_id=? WHERE position_id=?").run(admin,salesPos);
ok("meeting revoked read and write",(await view(meetingScope,memberToken,meetingEnv)).status===403&&(await normal(meetingUrl,{...record,id:uid(402)},memberToken,meetingEnv)).status===403);
ok("meeting audit no content",sql.prepare("SELECT count(*) n FROM audit_log WHERE action='staff.meeting.minutes' AND target_id=?").get(record.id).n===1);
ok("meeting foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);

const requestEnv={...meetingEnv,PORTAL_STAFF_REQUESTS_ENABLED:"true"};
const requestUrl="/staff/requests";
r=await req("/health",{},requestEnv);ok("missing request schema",r.status===503&&!(await r.json()).requestSchemaReady);
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^(0039|0040|0041)_/.test(n)).sort())sql.exec(read("migrations/"+name));
sql.exec(read("migrations/0044_staff_requests.sql"));
r=await req("/health",{},requestEnv);ok("request health",r.status===200&&(await r.json()).staffRequestsEnabled);
const reqGrant=sql.prepare("INSERT INTO staff_request_permissions(position_id,kind,enabled,revision,actor_id) VALUES(?,?,1,1,?)");
reqGrant.run(desk,"submit",admin);reqGrant.run(salesPos,"decide",admin);
const application={action:"submit",id:uid(500),source:d.id,target:sales,title:"Fixture request",body:"依頼 <内部>",due_date:"2026-12-31"};
const requestPost=(fields,t=memberToken,e=requestEnv)=>normal(requestUrl,fields,t,e);
ok("request requires source permission",(await requestPost(application,memberB)).status===403);
ok("request admin not automatically granted",(await view(requestUrl,parent,requestEnv)).status===403);
ok("request create",(await requestPost(application)).status===303);
ok("request duplicate rejected",(await requestPost(application)).status===409);
r=await view(requestUrl,memberB,requestEnv);ok("request destination sees escaped content",r.status===200&&(await r.text()).includes("依頼 &lt;内部&gt;"));
const decision={action:"approved",id:application.id,revision:"1",note:"確認済み"};
ok("request self approval forbidden",(await requestPost(decision)).status===403);
ok("request approved by destination",(await requestPost(decision,memberB)).status===303);
ok("request stale decision rejected",(await requestPost({...decision,action:"rejected"},memberB)).status===409);
ok("request history visible",(await (await view(requestUrl+"?state=approved",memberToken,requestEnv)).text()).includes("Fixture request"));
const cancelReq={...application,id:uid(501)};
ok("request second submitted",(await requestPost(cancelReq)).status===303);
ok("request owner cancels",(await requestPost({action:"cancelled",id:cancelReq.id,revision:"1",note:"不要になった"})).status===303);
assert.throws(()=>sql.prepare("DELETE FROM staff_department_requests WHERE id=?").run(application.id));
sql.prepare("UPDATE staff_request_permissions SET enabled=0,revision=2,actor_id=? WHERE position_id=? AND kind='decide'").run(admin,salesPos);
ok("request decision revocation removes access",(await view(requestUrl,memberB,requestEnv)).status===403);
ok("request no approver rejected",(await requestPost({...application,id:uid(502)})).status===409);
ok("request flag off",(await view(requestUrl,memberToken,meetingEnv)).status===403);
ok("request foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);

const resourceEnv={...requestEnv,PORTAL_STAFF_RESOURCES_ENABLED:"true"},resourceUrl="/staff/resources";
r=await req("/health",{},resourceEnv);ok("missing resources schema",r.status===503&&!(await r.json()).staffResourceSchemaReady);
sql.exec(read("migrations/0045_staff_resources.sql"));
r=await req("/health",{},resourceEnv);ok("resource health",r.status===200&&(await r.json()).staffResourcesEnabled);
const readPos=uid(601);addPos.run(readPos,d.id,"資料閲覧担当",admin);appoint.run(b,readPos,2,admin);
const resourceGrant=sql.prepare("INSERT INTO staff_resource_permissions(position_id,kind,enabled,revision,actor_id) VALUES(?,?,1,1,?)");
resourceGrant.run(desk,"manage",admin);resourceGrant.run(readPos,"read",admin);
const resource={department:d.id,id:uid(600),revision:"0",category:"manual",title:"Fixture handbook",body:"手順 <内部資料>",enabled:"1"};
const resourcePost=(fields,t=memberToken,e=resourceEnv)=>normal(resourceUrl,fields,t,e);
ok("read-only role cannot create",(await resourcePost(resource,memberB)).status===403);
ok("resource admin not automatically granted",(await view(resourceUrl,parent,resourceEnv)).status===403);
ok("resource created",(await resourcePost(resource)).status===303);
ok("resource duplicate denied",(await resourcePost(resource)).status===409);
r=await view(resourceUrl,memberB,resourceEnv);let resourceHtml=await r.text();ok("read-only role sees escaped text",r.status===200&&resourceHtml.includes("手順 &lt;内部資料&gt;")&&!resourceHtml.includes("資料を編集"));
const knowledgeEnv={...resourceEnv,PORTAL_KNOWLEDGE_CENTER_ENABLED:"true"};
r=await view(resourceUrl+"?q="+encodeURIComponent("内部資料"),memberB,knowledgeEnv);ok("staff knowledge body search",r.status===200&&(await r.text()).includes("Fixture handbook"));
r=await view(resourceUrl+"?q=absent",memberB,knowledgeEnv);ok("staff knowledge nonmatch",r.status===200&&!(await r.text()).includes("Fixture handbook"));
r=await view(resourceUrl+"?category=procedure",memberB,knowledgeEnv);ok("staff knowledge category",r.status===200&&!(await r.text()).includes("Fixture handbook"));
ok("staff knowledge ungranted scope",(await view(resourceUrl+"?department="+sales+"&q=Fixture",memberB,knowledgeEnv)).status===404);
ok("staff knowledge archive denied",(await view(resourceUrl+"?archived=1&q=Fixture",memberB,knowledgeEnv)).status===403);
ok("ungranted resource department hidden",(await view(resourceUrl+"?department="+sales,memberB,resourceEnv)).status===404);
ok("resource read-only archive denied",(await view(resourceUrl+"?archived=1",memberB,resourceEnv)).status===403);
ok("resource edited",(await resourcePost({...resource,revision:"1",body:"改訂版"})).status===303);
ok("stale resource revision denied",(await resourcePost({...resource,revision:"1"})).status===409);
r=await view("/staff",memberB,resourceEnv);ok("authorized dashboard displays resources",r.status===200&&(await r.text()).includes("閲覧可能な運営資料"));
ok("resource archived",(await resourcePost({...resource,revision:"2",body:"改訂版",enabled:"0"})).status===303);
ok("archive hidden from read-only role",!(await (await view(resourceUrl,memberB,resourceEnv)).text()).includes("Fixture handbook"));
ok("manager can see archive",(await (await view(resourceUrl+"?archived=1",memberToken,resourceEnv)).text()).includes("Fixture handbook"));
assert.throws(()=>sql.prepare("DELETE FROM staff_resources WHERE id=?").run(resource.id));
sql.prepare("UPDATE staff_resource_permissions SET enabled=0,revision=2,actor_id=? WHERE position_id=? AND kind='read'").run(admin,readPos);
ok("resource revocation denies access",(await view(resourceUrl,memberB,resourceEnv)).status===403);
ok("disabled resource flag denied",(await view(resourceUrl,memberToken,requestEnv)).status===403);
ok("resource foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);

const cardEnv={...resourceEnv,PORTAL_MEMBER_CARDS_ENABLED:"true"};
r=await view("/account/card",memberB,cardEnv);ok("qualified member dual card",r.status===200&&(await r.text()).includes("運営メンバー兼所属ライバー"));
r=await view("/account/card",memberToken,cardEnv);ok("own current card",r.status===200&&(await r.text()).includes("member-a"));

r=await view("/staff",memberToken,resourceEnv);const deadlineHome=await r.text();ok("Reborn authorized staff sees deadline summary",r.status===200&&deadlineHome.includes('<a class="portal-metric" href="/staff/hub/work#ox-staff-assigned"><small>期限間近</small><strong>')&&deadlineHome.includes('<a class="portal-metric" href="/staff/hub/work#ox-staff-assigned"><small>期限超過</small><strong>')&&deadlineHome.includes('<a class="portal-metric" href="/staff/hub/work#ox-staff-assigned"><small>自分の未完了業務</small><strong>'));

const noticeEnv={...resourceEnv,PORTAL_STAFF_NOTICES_ENABLED:"true"},noticeAdmin="/admin/staff-notices",noticeStaff="/staff/notices";
r=await req("/health",{},noticeEnv);ok("missing staff notice schema",r.status===503&&!(await r.json()).staffNoticeSchemaReady);
sql.exec(read("migrations/0050_staff_notices.sql"));
r=await req("/health",{},noticeEnv);ok("staff notice schema ready",r.status===200&&(await r.json()).staffNoticesEnabled);
const noticeFixture={action:"publish",id:uid(850),scope:"position:"+readPos,title:"ROLE_NOTICE_FIXTURE",body:"役職限定 <本文>",priority:"urgent"};
ok("staff cannot publish",(await normal(noticeAdmin,noticeFixture,memberB,noticeEnv)).status===403);
ok("admin publishes role notice",(await normal(noticeAdmin,noticeFixture,parent,noticeEnv)).status===303);
ok("role notice snapshot exact",sql.prepare("SELECT COUNT(*) AS n FROM staff_notice_recipients WHERE notice_id=?").get(noticeFixture.id).n===1);
r=await view(noticeStaff,memberB,noticeEnv);ok("recipient sees escaped role notice",r.status===200&&(await r.text()).includes("役職限定 &lt;本文&gt;"));
r=await view(noticeStaff,memberToken,noticeEnv);ok("other role cannot see notice",r.status===200&&!(await r.text()).includes("ROLE_NOTICE_FIXTURE"));
ok("other role cannot acknowledge",(await normal(noticeStaff,{action:"ack",id:noticeFixture.id},memberToken,noticeEnv)).status===409);
ok("recipient acknowledges",(await normal(noticeStaff,{action:"ack",id:noticeFixture.id},memberB,noticeEnv)).status===303);
ok("duplicate ack blocked",(await normal(noticeStaff,{action:"ack",id:noticeFixture.id},memberB,noticeEnv)).status===409);
r=await view(noticeAdmin+"?id="+noticeFixture.id,parent,noticeEnv);ok("admin sees acknowledgement",r.status===200&&(await r.text()).includes("確認済み 1名"));
const departmentNotice={...noticeFixture,id:uid(851),scope:"department:"+d.id,title:"DEPT_NOTICE_FIXTURE"};
ok("admin publishes department",(await normal(noticeAdmin,departmentNotice,parent,noticeEnv)).status===303);
ok("department deduped snapshot",sql.prepare("SELECT COUNT(*) AS n FROM staff_notice_recipients WHERE notice_id=?").get(departmentNotice.id).n===2);
sql.prepare("UPDATE organization_appointments SET revision=2,enabled=0,actor_id=? WHERE account_id=? AND position_id=?").run(admin,b,readPos);
r=await view(noticeStaff,memberB,noticeEnv);ok("revoked appointment loses notice access",r.status===200&&!(await r.text()).includes("ROLE_NOTICE_FIXTURE"));
ok("admin withdraws notice",(await normal(noticeAdmin,{action:"withdraw",id:departmentNotice.id,revision:"1"},parent,noticeEnv)).status===303);
r=await view(noticeStaff,memberToken,noticeEnv);ok("withdrawn notice hidden",r.status===200&&!(await r.text()).includes("DEPT_NOTICE_FIXTURE"));
ok("staff notice flag off",(await view(noticeStaff,memberToken,resourceEnv)).status===403);
ok("staff notices foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);

const reminderEnv={...noticeEnv,PORTAL_EXTENDED_REMINDERS_ENABLED:"true"};
r=await req("/health",{},reminderEnv);ok("missing extended reminder columns",r.status===503&&!(await r.json()).extendedReminderSchemaReady);
sql.exec(read("migrations/0051_member_reminder_preferences.sql"));
r=await req("/health",{},reminderEnv);ok("extended reminder schema ready",r.status===200&&(await r.json()).extendedRemindersEnabled);
const currentNotice={...noticeFixture,id:uid(852),scope:"position:"+desk,title:"RC2_STAFF_NOTICE_PRIVATE"};
ok("create current staff notice",(await normal(noticeAdmin,currentNotice,parent,reminderEnv)).status===303);
r=await view("/communication-center?kind=staff_notice",memberToken,reminderEnv);ok("scoped staff notice in communication center",r.status===200&&(await r.text()).includes(currentNotice.title));
r=await view("/communication-center?kind=staff_notice",memberB,reminderEnv);ok("revoked role excluded from notification center",r.status===200&&!(await r.text()).includes(currentNotice.title));
const testHook="https://discord.com/api/webhooks/123456789012345678/"+"x".repeat(40),discordSettings={revision:"0",webhook:testHook,confirm:"1",enabled:"1"};
ok("extended preferences opt in",(await normal("/account/discord/save",{...discordSettings,staff_notice:"1"},memberToken,reminderEnv)).status===303);
ok("extended preferences persist",sql.prepare("SELECT staff_notice,manager_meeting,staff_deadline FROM member_discord_preferences WHERE account_id=?").get(a).staff_notice===1);
const rc2sent=[],rc2fetch=globalThis.fetch;globalThis.fetch=async (input,options={})=>{if(String(input).startsWith(testHook)){rc2sent.push(JSON.parse(options.body));return makeJson({id:"fixture"});}return rc2fetch(input,options);};
const rc2tick=async()=>{const pending=[];await worker.scheduled({},reminderEnv,{waitUntil:p=>pending.push(p)});await Promise.all(pending);};
await rc2tick();ok("generic staff notice delivered",rc2sent.length===1&&rc2sent[0].content.includes("運営連絡")&&!JSON.stringify(rc2sent).includes(currentNotice.title));
await rc2tick();ok("staff notice duplicate prevented",rc2sent.length===1);
globalThis.fetch=rc2fetch;

const monitor="/admin/system-monitor";
r=await view(monitor,parent,reminderEnv);let monitorHtml=await r.text();ok("system monitor available",r.status===200&&monitorHtml.includes("SYSTEM MONITOR")&&monitorHtml.includes("Revision: "+(await (await req("/health",{},reminderEnv)).json()).revision));
ok("monitor shows configuration names and no webhook or key values",monitorHtml.includes("PORTAL_EXTENDED_REMINDERS_ENABLED")&&!monitorHtml.includes(reminderEnv.MEMBER_DISCORD_ENCRYPTION_KEY)&&!monitorHtml.includes(testHook));
ok("monitor member denied",(await view(monitor,memberToken,reminderEnv)).status===403);
ok("monitor anonymous denied",(await req(monitor,{},reminderEnv)).status===403);
r=await view(monitor,parent,{...reminderEnv,PORTAL_MAINTENANCE:"true"});ok("monitor available in maintenance",r.status===200&&(await r.text()).includes("実施中"));
ok("monitor mutation not available",(await normal(monitor,{action:"enable"},parent,reminderEnv)).status===404);

const recoveryCenter="/admin/recovery-center";
r=await view(recoveryCenter,parent,reminderEnv);let recoveryHtml=await r.text();ok("recovery center available",r.status===200&&recoveryHtml.includes("RECOVERY CENTER")&&recoveryHtml.includes("照合起動条件：未充足")&&recoveryHtml.includes("未完了：0件"));
ok("recovery center member denied",(await view(recoveryCenter,memberToken,reminderEnv)).status===403);
ok("recovery center anonymous denied",(await req(recoveryCenter,{},reminderEnv)).status===403);
r=await view(recoveryCenter,parent,{...reminderEnv,PORTAL_MAINTENANCE:"true",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_RECOVERY_ENABLED:"true"});ok("recovery conditions in maintenance",r.status===200&&(await r.text()).includes("照合起動条件：充足"));
ok("recovery center cannot mutate",(await normal(recoveryCenter,{action:"recover"},parent,reminderEnv)).status===404);
r=await view("/admin/diagnostics",parent,reminderEnv);let expandedDiagnostic=await r.text();ok("expanded diagnostics present",r.status===200&&expandedDiagnostic.includes("有効な管理者の権限情報未登録")&&expandedDiagnostic.includes("未確定の個人Discord送信"));
r=await view(monitor,parent,reminderEnv);monitorHtml=await r.text();ok("account recovery status mapped",r.status===200&&monitorHtml.includes("PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED</td><td>OFF</td><td>停止・未準備"));

r=await view("/communication-center",memberToken,reminderEnv);let csrfHtml=await r.text();
ok("GET filter forms exclude CSRF token",r.status===200&&[...csrfHtml.matchAll(/<form\b[^>]*method="get"[^>]*>([\s\S]*?)<\/form>/g)].length>0&&[...csrfHtml.matchAll(/<form\b[^>]*method="get"[^>]*>([\s\S]*?)<\/form>/g)].every(m=>!m[1].includes('name="csrf"')));
ok("POST forms retain CSRF token",[...csrfHtml.matchAll(/<form\b[^>]*method="post"[^>]*>([\s\S]*?)<\/form>/g)].every(m=>m[1].includes('name="csrf"')));
r=await view("/account/card",memberToken,cardEnv);ok("snapshot card retains own active qualification",r.status===200&&(await r.text()).includes("運営メンバー兼所属ライバー"));

const lifecycleEnv={...env,PORTAL_LIFECYCLE_ENABLED:"true"};
r=await view("/admin/lifecycle",parent,lifecycleEnv);let lifecycleHtml=await r.text();ok("RC3 lifecycle admin roster",r.status===200&&lifecycleHtml.includes("member-a")&&lifecycleHtml.includes("member-b")&&lifecycleHtml.includes("規約確認・初期案内"));
r=await view("/lifecycle",memberToken,lifecycleEnv);lifecycleHtml=await r.text();ok("RC3 own lifecycle only",r.status===200&&lifecycleHtml.includes("member-a")&&!lifecycleHtml.includes("member-b"));
ok("RC3 member cannot access admin lifecycle",(await view("/admin/lifecycle",memberToken,lifecycleEnv)).status===403);
ok("RC3 anonymous denied",(await req("/lifecycle",{},lifecycleEnv)).status===403);
ok("RC3 flag off",(await view("/lifecycle",memberToken,env)).status===403);
ok("RC3 invalid filter",(await view("/admin/lifecycle?status=unknown",parent,lifecycleEnv)).status===400);
ok("RC3 no lifecycle mutation",(await normal("/admin/lifecycle",{action:"leave"},parent,lifecycleEnv)).status===404);
r=await view("/admin/lifecycle?status=invited",parent,lifecycleEnv);ok("RC3 roster filters by account state",r.status===200&&!(await r.text()).includes("member-a"));

r=await req("/health",{},lifecycleEnv);
ok("lifecycle health detects missing migration",!(await r.json()).lifecycleEnabled);
sql.exec(read("migrations/0052_member_lifecycle.sql"));
r=await req("/health",{},lifecycleEnv);
ok("lifecycle health ready after migration",(await r.json()).lifecycleEnabled);
const adminDetail="/admin/lifecycle/detail",ownDetail="/lifecycle/detail";
const lifecycleSave=(form,token=parent,target=adminDetail)=>normal(target,{member:a,...form},token,lifecycleEnv);
const lifecycleView=()=>view(ownDetail,memberToken,lifecycleEnv);
sql.exec("DELETE FROM login_limits"); // Separate this scenario's per-IP mutation budget.
r=await lifecycleView();let detailHtml=await r.text();
ok("existing members start unconfirmed",r.status===200&&detailHtml.includes("活動状態：未確認")&&detailHtml.includes("未配付"));
ok("member cannot select another member's detail",(await view(ownDetail+"?member="+b,memberToken,lifecycleEnv)).status===400);
ok("member cannot reach admin forms",(await view(adminDetail+"?member="+a,memberToken,lifecycleEnv)).status===403);
const rulesV1={action:"assign",kind:"rules",version:"0",body:"規約のテスト <v1>"};
ok("assign rules for one member",(await lifecycleSave(rulesV1)).status===303);
ok("stale assignment guarded",(await lifecycleSave(rulesV1)).status===409);
r=await lifecycleView();detailHtml=await r.text();
ok("assigned text is escaped and pending",detailHtml.includes("規約のテスト &lt;v1&gt;")&&detailHtml.includes("本人の確認待ち"));
r=await view(ownDetail,memberB,lifecycleEnv);ok("assignment private to recipient",r.status===200&&!(await r.text()).includes("規約のテスト"));
const acknowledge={action:"ack",kind:"rules",version:"1"};
ok("another member cannot acknowledge",(await lifecycleSave(acknowledge,memberB,ownDetail)).status===403);
ok("admin cannot acknowledge for member",(await lifecycleSave(acknowledge)).status===400);
ok("member acknowledges own rules",(await lifecycleSave(acknowledge,memberToken,ownDetail)).status===303);
ok("duplicate acknowledgment does not audit twice",(await lifecycleSave(acknowledge,memberToken,ownDetail)).status===409&&sql.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='onboarding.ack.rules' AND target_id=?").get(a).n===1);
ok("new edition assigned",(await lifecycleSave({...rulesV1,body:"規約の新版",version:"1"})).status===303);
ok("old acknowledgment cannot confirm new edition",(await lifecycleSave(acknowledge,memberToken,ownDetail)).status===409);
r=await lifecycleView();detailHtml=await r.text();ok("new edition awaits fresh acknowledgment",detailHtml.includes("規約の新版")&&detailHtml.includes("本人の確認待ち")&&!detailHtml.includes("規約のテスト"));
ok("guidance assigned independently",(await lifecycleSave({...rulesV1,kind:"guidance",body:"最初の案内"})).status===303);
const baseline={action:"baseline",state:"active",revision:"0"};
ok("flag off rejects writes",(await normal(adminDetail,{...baseline,member:a},parent,env)).status===403);
ok("admin records verified baseline",(await lifecycleSave(baseline)).status===303);
ok("stale baseline rejected",(await lifecycleSave(baseline)).status===409);
const insertApp=sql.prepare("INSERT INTO member_applications(id,account_id,kind,body,status) VALUES(?,?,?,'PRIVATE_LIFECYCLE_FIXTURE',?)");
for(const [number,owner,kind,status] of [[910,a,"leave","accepted"],[911,b,"pause","accepted"],[912,a,"pause","pending"],[913,a,"pause","accepted"],[914,a,"resume","accepted"],[915,a,"leave","accepted"]])insertApp.run(uid(number),owner,kind,status);
const transition=(revision,num)=>lifecycleSave({action:"transition",application:uid(num),revision});
r=await view(adminDetail+"?member="+a,parent,lifecycleEnv);detailHtml=await r.text();
ok("review only presents applicable accepted requests",r.status===200&&detailHtml.includes(uid(913))&&!detailHtml.includes(uid(911))&&!detailHtml.includes(uid(912))&&!detailHtml.includes(uid(914))&&!detailHtml.includes("PRIVATE_LIFECYCLE_FIXTURE")&&detailHtml.includes("活動状態：活動中"));
ok("pending application rejected",(await transition("1",912)).status===409);
ok("foreign application rejected",(await transition("1",911)).status===409);
ok("invalid state transition rejected",(await transition("1",914)).status===409);
const offboard={action:"offboard",kind:"handover"};
ok("handover only after leave",(await lifecycleSave(offboard)).status===409);
ok("explicit pause",(await transition("1",913)).status===303);
ok("older accepted request cannot revert newer decision",(await transition("2",910)).status===409);
ok("stale transition cannot overwrite",(await transition("1",915)).status===409);
ok("explicit resume",(await transition("2",914)).status===303);
ok("explicit leave",(await transition("3",915)).status===303);
ok("offboarding completion",(await lifecycleSave(offboard)).status===303&&(await lifecycleSave({...offboard,kind:"public_review"})).status===303);
ok("offboarding repeat rejected",(await lifecycleSave(offboard)).status===409);
r=await lifecycleView();detailHtml=await r.text();ok("own timeline and offboarding visible",r.status===200&&detailHtml.includes("活動状態：退所")&&detailHtml.includes("引継ぎ：完了")&&detailHtml.includes("活動中")&&detailHtml.includes("休止中")&&!detailHtml.includes("PRIVATE_LIFECYCLE_FIXTURE"));
ok("leave preserves active login and publication",getRow("accounts",a).status==="active"&&publicData("talents").find(x=>x.id==="member-a").published===true);

{
sql.exec(read("migrations/0054_support_desk_routes.sql"));
const delegateEnv={...env,PORTAL_SUPPORT_DESK_ENABLED:"true",PORTAL_SUPPORT_DELEGATION_ENABLED:"true"};
r=await req("/health",{},delegateEnv);ok("delegation missing migration",r.status===503);
sql.exec(read("migrations/0055_support_desk_delegation.sql"));
r=await req("/health",{},delegateEnv);ok("delegation health",r.status===200&&(await r.json()).supportDelegationEnabled);
const ticket={title:"RC3_DELEGATION_FIXTURE",body:"RC3 confidential ticket",category:"other",route:"technical"};
r=await normal("/member-support/requests/create",ticket,memberToken,delegateEnv);ok("delegated ticket created",r.status===303);
const ticketId=sql.prepare("SELECT id FROM member_support_requests WHERE title=?").get(ticket.title).id;
const staffDesk="/staff/support-desk",grantPath="/admin/member-support/delegate",ticketUrl=staffDesk+"?id="+ticketId;
const ticketRev=()=>String(getRow("member_support_requests",ticketId).revision);
const grant=(revision,mode,target=b+"|"+salesPos+"|1|1")=>({id:ticketId,revision,request_revision:ticketRev(),mode,target});
ok("unassigned staff cannot read",(await view(ticketUrl,memberB,delegateEnv)).status===404);
ok("member cannot grant",(await normal(grantPath,grant("0","read"),memberB,delegateEnv)).status===403);
ok("system grants individual read",(await normal(grantPath,grant("0","read"),parent,delegateEnv)).status===303);
r=await view(ticketUrl,memberB,delegateEnv);ok("delegate sees only assigned ticket",r.status===200&&(await r.text()).includes(ticket.body));
const reply=()=>({id:ticketId,revision:ticketRev(),grant_revision:String(sql.prepare("SELECT revision FROM support_desk_delegations WHERE request_id=?").get(ticketId).revision),body:"RC3 delegate reply"});
ok("read-only cannot reply",(await normal(staffDesk,reply(),memberB,delegateEnv)).status===403);
ok("grant reply access",(await normal(grantPath,grant("1","reply"),parent,delegateEnv)).status===303);
ok("staff reply persisted",(await normal(staffDesk,reply(),memberB,delegateEnv)).status===303);
r=await view("/member-support/requests?id="+ticketId,memberToken,delegateEnv);ok("owner sees staff reply",r.status===200&&(await r.text()).includes("RC3 delegate reply"));
ok("revoke access",(await normal(grantPath,grant("2","off"),parent,delegateEnv)).status===303);
ok("revoked staff cannot view",(await view(ticketUrl,memberB,delegateEnv)).status===404);
ok("revoked staff cannot reply",(await normal(staffDesk,reply(),memberB,delegateEnv)).status===403);
r=await view("/member-support/requests?id="+ticketId,memberToken,delegateEnv);ok("revocation preserves reply",r.status===200&&(await r.text()).includes("RC3 delegate reply"));
ok("grant audit",sql.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE target_id=? AND action LIKE 'support.delegate.%'").get(ticketId).n===4);
ok("delegation no publication",head===initialHead);
ok("delegation foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);

}

{
const partnerEnv={...workEnv,PORTAL_PARTNERSHIP_CENTER_ENABLED:"true"};
r=await req("/health",{},partnerEnv);ok("partner missing schema",r.status===503);
sql.exec(read("migrations/0056_partnership_directory.sql"));
r=await req("/health",{},partnerEnv);ok("partner schema ready",r.status===200&&(await r.json()).partnershipCenterEnabled);
sql.prepare("UPDATE department_work_permissions SET enabled=1,revision=revision+1,actor_id=? WHERE position_id=? AND kind='partnership'").run(admin,salesPos);
const partnerPath="/staff/partners",partnerId=uid(956),record={action:"save",department:sales,id:partnerId,revision:"0",name:"RC3 partner fixture",kind:"agency",contact:"RC3 private business contact",state:"active"};
ok("partner create",(await normal(partnerPath,record,memberB,partnerEnv)).status===303);
ok("partner duplicate",(await normal(partnerPath,{...record,id:uid(957)},memberB,partnerEnv)).status===409);
r=await view(partnerPath+"?department="+sales,memberB,partnerEnv);ok("partner contact scoped",r.status===200&&(await r.text()).includes(record.contact));
ok("partner admin has no implicit permission",(await view(partnerPath,parent,partnerEnv)).status===403);
ok("partner other department denied",(await view(partnerPath+"?department="+d.id,memberB,partnerEnv)).status===404);
const link={action:"link",department:sales,id:item.id,revision:"0",case_revision:String(getRow("department_work_items",item.id).revision),partner:partnerId};
ok("link existing case",(await normal(partnerPath,link,memberB,partnerEnv)).status===303);
ok("link stale denied",(await normal(partnerPath,link,memberB,partnerEnv)).status===409);
ok("archive partner",(await normal(partnerPath,{...record,revision:"1",state:"archived"},memberB,partnerEnv)).status===303);
ok("archived partner remains linked",sql.prepare("SELECT partner_id FROM partnership_case_links WHERE item_id=?").get(item.id).partner_id===partnerId);
ok("unlink archived partner",(await normal(partnerPath,{...link,revision:"1",partner:""},memberB,partnerEnv)).status===303);
ok("partner disabled endpoint",(await view(partnerPath,memberB,workEnv)).status===403);
ok("partner no public changes",head===initialHead);
ok("partner foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
}

{
const incEnv={...env,PORTAL_INCIDENT_CENTER_ENABLED:"true"};
r=await req("/health",{},incEnv);ok("incident missing schema",r.status===503);
sql.exec(read("migrations/0060_system_incidents.sql"));
r=await req("/health",{},incEnv);ok("incident schema ready",r.status===200&&(await r.json()).incidentCenterEnabled);
const path="/admin/incidents",form={revision:"0",title:"RC3 INCIDENT FIXTURE",service:"portal",severity:"major",note:"Fixture impact"};
ok("incident member denied",(await view(path,memberToken,incEnv)).status===403);
ok("incident disabled denied",(await view(path,parent,env)).status===403);
ok("incident member create denied",(await normal(path,form,memberToken,incEnv)).status===403);
r=await normal(path,form,parent,incEnv);ok("incident created",r.status===303);
const id=sql.prepare("SELECT id FROM system_incidents WHERE title=?").get(form.title).id;
const update=(revision,state,followup="",e=incEnv)=>normal(path,{id,revision,state,severity:"major",note:"Fixture update "+state,followup},parent,e);
ok("incident cannot skip investigation",(await update("1","closed","fixture")).status===409);
ok("incident investigating",(await update("1","investigating")).status===303);
ok("incident stale rejected",(await update("1","investigating")).status===409);
const maintenance={...incEnv,PORTAL_MAINTENANCE:"true"};
ok("incident readable in maintenance",(await view(path+"?id="+id,parent,maintenance)).status===200);
ok("incident mitigation recorded in maintenance",(await update("2","mitigated","",maintenance)).status===303);
ok("incident resolved",(await update("3","resolved")).status===303);
ok("incident close requires followup",(await update("4","closed")).status===400);
ok("incident closed",(await update("4","closed","Fixture recurrence prevention")).status===303);
ok("closed immutable",(await update("5","investigating")).status===409);
r=await view(path+"?id="+id,parent,incEnv);const html=await r.text();ok("incident history visible",r.status===200&&html.includes("Fixture impact")&&html.includes("Fixture recurrence prevention"));
ok("incident timeline retained",sql.prepare("SELECT COUNT(*) AS n FROM system_incident_history WHERE incident_id=?").get(id).n===5);
ok("incident no public changes",head===initialHead);
ok("incident foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
}

{
const cfg={...env,PORTAL_INCIDENT_CENTER_ENABLED:"true",PORTAL_CONFIG_HISTORY_ENABLED:"true",PASSWORD_PEPPER:"d".repeat(64),GITHUB_PUBLISH_TOKEN:"SECRET_FIXTURE"};
r=await req("/health",{},cfg);ok("config missing schema",r.status===503);
sql.exec(read("migrations/0061_config_history.sql"));
r=await req("/health",{},cfg);ok("config schema ready",r.status===200&&(await r.json()).configHistoryEnabled);
const path="/admin/config-history";
ok("config history member denied",(await view(path,memberToken,cfg)).status===403);
ok("config history disabled",(await view(path,parent,env)).status===403);
ok("config snapshot recorded",(await normal(path,{note:"Initial fixture"},parent,cfg)).status===303);
const cfg2={...cfg,PORTAL_MAINTENANCE:"true"};
ok("config maintenance snapshot",(await normal(path,{note:"Maintenance fixture"},parent,cfg2)).status===303);
const snapshots=sql.prepare("SELECT flags_json FROM system_config_snapshots ORDER BY rowid").all();
ok("snapshot flags only",snapshots.length===2&&!JSON.stringify(snapshots).includes("SECRET_FIXTURE")&&!JSON.stringify(snapshots).includes("PASSWORD_PEPPER")&&JSON.parse(snapshots[1].flags_json).PORTAL_MAINTENANCE===true);
r=await view(path,parent,cfg2);ok("snapshot difference displayed",r.status===200&&(await r.text()).includes("PORTAL_MAINTENANCE ON"));
ok("snapshot note required",(await normal(path,{note:""},parent,cfg)).status===400);
r=await view(noticeStaff+"?priority=urgent",memberToken,noticeEnv);ok("notice priority filter accessible",r.status===200&&(await r.text()).includes('value="urgent" selected'));
ok("notice invalid priority rejected",(await view(noticeStaff+"?priority=invalid",memberToken,noticeEnv)).status===400);
ok("notice duplicate priority rejected",(await view(noticeStaff+"?priority=urgent&priority=normal",memberToken,noticeEnv)).status===400);
ok("config no public changes",head===initialHead);
}

{
const navEnv={...noticeEnv,PORTAL_BUSINESS_NAVIGATION_ENABLED:"true"};
const snapshot=sql.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n;
r=await req("/health",{},navEnv);ok("RC4 navigation flag enabled",r.status===200&&(await r.json()).businessNavigationEnabled);
ok("RC4 navigation disabled by default",(await view("/action-center",memberToken,env)).status===403);
ok("RC4 anonymous denied",(await req("/action-center",{},navEnv)).status===403);
ok("RC4 member cannot open admin approvals",(await view("/admin/approval-center",memberToken,navEnv)).status===403);
r=await view("/admin/approval-center?view=all",parent,navEnv);let html=await r.text();ok("RC4 admin review categories",r.status===200&&html.includes("プロフィール・活動実績の審査")&&html.includes("参加イベントの審査")&&!html.includes("運営共通の未読メッセージ"));
r=await view("/action-center?view=all",memberToken,navEnv);html=await r.text();ok("RC4 personal categories",r.status===200&&html.includes("差し戻されたプロフィール申請")&&!html.includes("プロフィール・活動実績の審査")&&!html.includes("運営共通の未読メッセージ"));
r=await view("/staff/action-center?view=all",memberToken,navEnv);html=await r.text();ok("RC4 scoped staff dashboard",r.status===200&&html.includes("未確認の運営連絡")&&!html.includes("運営共通の未読メッセージ"));
ok("RC4 invalid filter",(await view("/action-center?view=all&view=attention",memberToken,navEnv)).status===400);
ok("RC4 no write endpoint",(await normal("/admin/approval-center",{action:"approve"},parent,navEnv)).status===404);
const approvalAll=await (await view("/admin/approval-center?view=all",parent,navEnv)).text();
ok("Reborn approval separates review and recovery",approvalAll.includes('id="rb-approval-approval"')&&approvalAll.includes('id="rb-approval-recovery"')&&approvalAll.includes("通常承認とは別の処理です"));
const approvalOnly=await (await view("/admin/approval-center?view=all&category=approval",parent,navEnv)).text();
const recoveryOnly=await (await view("/admin/approval-center?view=all&category=recovery",parent,navEnv)).text();
ok("Reborn approval filter isolates review",approvalOnly.includes('id="rb-approval-approval"')&&!approvalOnly.includes('id="rb-approval-recovery"'));
ok("Reborn approval filter isolates recovery",recoveryOnly.includes('id="rb-approval-recovery"')&&!recoveryOnly.includes('id="rb-approval-approval"'));
const staffMenuHtml=await (await view("/staff",memberToken,navEnv)).text();ok("Reborn staff scoped menu",staffMenuHtml.includes('data-ox-context="staff"')&&staffMenuHtml.includes('id="ox-staff-work"')&&staffMenuHtml.includes('id="ox-staff-contact"')&&staffMenuHtml.includes('id="ox-staff-more"')&&staffMenuHtml.includes('<a href="/">元のポータルへ戻る</a>')&&!staffMenuHtml.includes('id="admin-menu"'));
ok("RC4 read only audit and public data",sql.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n===snapshot&&head===initialHead);
}

{
const renv={...env,PORTAL_RECURRING_OPERATIONS_ENABLED:"true"};
r=await req("/health",{},renv);ok("recurring schema missing",r.status===503);
sql.exec(read("migrations/0063_recurring_operations.sql"));
r=await req("/health",{},renv);ok("recurring schema ready",r.status===200&&(await r.json()).recurringOperationsEnabled);
const path="/admin/recurring",today=new Date(Date.now()+9*3600000).toISOString().slice(0,10),create={action:"create",title:"RC4 RECURRING FIXTURE",body:"fixture",priority:"normal",cadence:"daily",anchor_date:today,assignee:admin};
ok("recurring member denied",(await view(path,memberToken,renv)).status===403);
ok("recurring flag disabled",(await view(path,parent,env)).status===403);
ok("recurring create",(await normal(path,create,parent,renv)).status===303);
const id=sql.prepare("SELECT id FROM operations_recurring_templates WHERE title=?").get(create.title).id;
const gen={action:"generate",id,revision:"1",day:today};
ok("recurring generate task",(await normal(path,gen,parent,renv)).status===303);
ok("recurring duplicate rejected",(await normal(path,gen,parent,renv)).status===409);
const record=sql.prepare("SELECT o.task_id,k.status,k.due_date,k.assignee_id FROM operations_recurring_occurrences o JOIN operations_tasks k ON k.id=o.task_id WHERE o.template_id=?").get(id);
ok("recurring uses existing task",record.status==="open"&&record.due_date===today&&record.assignee_id===admin);
ok("recurring outside window rejected",(await normal(path,{...gen,day:"2099-01-01"},parent,renv)).status===409);
ok("recurring toggle",(await normal(path,{action:"toggle",id,revision:"1",enabled:"0"},parent,renv)).status===303);
ok("recurring disabled cannot generate",(await normal(path,{...gen,revision:"2"},parent,renv)).status===409);
r=await view(path,parent,renv);ok("recurring history shown",r.status===200&&(await r.text()).includes(create.title));
ok("recurring no public writes",head===initialHead);
ok("recurring foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
}

{
const hEnv={...workEnv,PORTAL_ORGANIZATION_ADVANCE_ENABLED:"true"},path="/admin/organization/hierarchy";
r=await req("/health",{},hEnv);ok("hierarchy schema missing",r.status===503);
sql.exec(read("migrations/0064_organization_hierarchy.sql"));
r=await req("/health",{},hEnv);ok("hierarchy schema ready",r.status===200&&(await r.json()).organizationAdvanceEnabled);
const fields={id:sales,parent:d.id,revision:"0",current:pwd};
ok("hierarchy member denied",(await normal(path,fields,memberB,hEnv)).status===403);
ok("hierarchy password required",(await normal(path,{...fields,current:"wrong"},parent,hEnv)).status===403);
ok("hierarchy create",(await normal(path,fields,parent,hEnv)).status===303);
ok("hierarchy cycle rejected",(await normal(path,{...fields,id:d.id,parent:sales},parent,hEnv)).status===409);
ok("hierarchy stale rejected",(await normal(path,fields,parent,hEnv)).status===409);
r=await view("/staff/organization/hierarchy",memberB,hEnv);ok("hierarchy nested display",r.status===200&&(await r.text()).includes("<ul><li>広報<ul><li>営業部"));
ok("hierarchy no new department permissions",sql.prepare("SELECT COUNT(*) AS n FROM department_work_access WHERE account_id=? AND department_id=?").get(memberB===parent?admin:b,d.id).n===0);
ok("hierarchy detach",(await normal(path,{...fields,parent:"",revision:"1"},parent,hEnv)).status===303);
ok("hierarchy history",sql.prepare("SELECT COUNT(*) AS n FROM organization_hierarchy_history WHERE department_id=?").get(sales).n===2);
}

{
const e={...env,PORTAL_SUPPORT_DESK_ENABLED:"true",PORTAL_SUPPORT_DELEGATION_ENABLED:"true",PORTAL_DELEGATION_EXPIRY_ENABLED:"true"};
r=await req("/health",{},e);ok("timed delegation schema missing",r.status===503);
sql.exec(read("migrations/0065_delegation_expiry.sql"));
r=await req("/health",{},e);ok("timed delegation schema ready",r.status===200&&(await r.json()).delegationExpiryEnabled);
const ticket=sql.prepare("SELECT id,revision FROM member_support_requests WHERE title='RC3_DELEGATION_FIXTURE'").get(),old=sql.prepare("SELECT revision FROM support_desk_delegations WHERE request_id=?").get(ticket.id);
const eligible=sql.prepare("SELECT * FROM support_desk_eligible WHERE request_id=? AND account_id=? AND position_id=?").get(ticket.id,b,salesPos);
const path="/admin/member-support/delegate",target=b+"|"+salesPos+"|"+eligible.appointment_revision+"|"+eligible.route_revision;
const fields={id:ticket.id,revision:String(old.revision),request_revision:String(ticket.revision),mode:"reply",target,duration:"7"};
ok("timed delegation invalid duration",(await normal(path,{...fields,duration:"31"},parent,e)).status===400);
ok("timed delegation grant",(await normal(path,fields,parent,e)).status===303);
const access="/staff/support-desk?id="+ticket.id;
ok("timed delegation active",(await view(access,memberB,e)).status===200);
const grant=sql.prepare("SELECT * FROM support_desk_delegations WHERE request_id=?").get(ticket.id);
ok("timed delegation expiry recorded",grant.expires_at>Math.floor(Date.now()/1000)+6*86400);
ok("timed delegation history recorded",sql.prepare("SELECT expires_at FROM support_desk_delegation_history WHERE request_id=? AND revision=?").get(ticket.id,grant.revision).expires_at===grant.expires_at);
// Evaluate an expired fixture through the same SQL access view; override guard only in isolated fixture.
sql.exec("DROP TRIGGER support_desk_expiry_update");
sql.prepare("UPDATE support_desk_delegations SET expires_at=unixepoch()-1,revision=revision+1,actor_id=? WHERE request_id=?").run(admin,ticket.id);
ok("expired delegation denies read",(await view(access,memberB,e)).status===404);
ok("expired delegation denies reply",(await normal("/staff/support-desk",{id:ticket.id,revision:String(ticket.revision),grant_revision:String(grant.revision+1),body:"must not send"},memberB,e)).status===403);
ok("expired delegation remains denied when feature flag off",(await view(access,memberB,{...e,PORTAL_DELEGATION_EXPIRY_ENABLED:"false"})).status===404);
ok("timed delegation no publication",head===initialHead);
}

{
const e={...env,PORTAL_UNIFIED_SEARCH_ENABLED:"true",PORTAL_DEPARTMENT_WORK_ENABLED:"true",PORTAL_STAFF_RESOURCES_ENABLED:"true",PORTAL_SUPPORT_DESK_ENABLED:"true",PORTAL_SUPPORT_DELEGATION_ENABLED:"true"};
const query=(path,q)=>path+"?q="+encodeURIComponent(q);
ok("unified search disabled",(await view(query("/search","RC3"),memberToken,env)).status===403);
ok("unified search anonymous denied",(await req(query("/search","RC3"),{},e)).status===403);
ok("unified search admin denied member",(await view(query("/admin/search","RC3"),memberToken,e)).status===403);
r=await view(query("/search","RC3_DELEGATION_FIXTURE"),memberToken,e);let h=await r.text();ok("unified search own ticket",r.status===200&&h.includes("RC3_DELEGATION_FIXTURE")&&!h.includes("RC3 confidential ticket"));
r=await view(query("/search","RC3_DELEGATION_FIXTURE"),memberB,e);h=await r.text();ok("unified search other ticket hidden",r.status===200&&!h.includes('href="/member-support/requests?id='));
r=await view(query("/staff/search","RC3_DELEGATION_FIXTURE"),memberB,e);h=await r.text();ok("unified search expired delegate hidden",r.status===200&&!h.includes('href="/staff/support-desk?id='));
r=await view(query("/admin/search","RC3_DELEGATION_FIXTURE"),parent,e);h=await r.text();ok("unified admin authorized ticket",r.status===200&&h.includes('href="/admin/member-support/requests?id=')&&!h.includes("RC3 confidential ticket"));
r=await view(query("/staff/search","Fixture handbook"),memberB,e);h=await r.text();ok("unified archived resource hidden",r.status===200&&!h.includes('href="/staff/resources?department='));
ok("unified search duplicate filter",(await view("/search?q=a&q=b",memberToken,e)).status===400);
ok("unified search bounded query",(await view(query("/search","x".repeat(81)),memberToken,e)).status===400);
r=await view(query("/search","<script>"),memberToken,e);h=await r.text();ok("unified search query escaped",r.status===200&&h.includes("&lt;script&gt;")&&!h.includes("<script>"));
ok("unified search read only",(await normal("/search",{q:"test"},memberToken,e)).status===404&&head===initialHead);
}

{
 // RC4 release gate: legacy operations administrator is not a system administrator.
 sql.exec(read("migrations/0069_data_retention_policies.sql"));
 const operator=uid(9901),token="f".repeat(64);
 sql.prepare("INSERT INTO accounts(id,email,role,status,password_hash) VALUES(?,?,'admin','active','fixture')").run(operator,"operations-fixture@example.invalid");
 sql.prepare("INSERT INTO administrator_authority(account_id,level,display_name) VALUES(?,'operations','Fixture operations')").run(operator);
 sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(token),operator,expiry);
 const e={...env,PORTAL_RETENTION_POLICY_ENABLED:"true",PORTAL_RECURRING_OPERATIONS_ENABLED:"true",PORTAL_INCIDENT_CENTER_ENABLED:"true",PORTAL_CONFIG_HISTORY_ENABLED:"true"};
 const auditBefore=sql.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n;
 for(const route of ["/admin/organization","/admin/recurring","/admin/retention","/admin/incidents","/admin/config-history","/admin/system-monitor","/admin/recovery-center"]){
   ok("release system access "+route,(await view(route,parent,e)).status===200);
   ok("release operations denied "+route,(await view(route,token,e)).status===403);
   ok("release member denied "+route,(await view(route,memberToken,e)).status===403);
   ok("release anonymous denied "+route,(await req(route,{},e)).status===403);
 }
 for(const route of ["/admin/recurring","/admin/retention","/admin/incidents","/admin/config-history"]){
   ok("release operations POST denied "+route,(await normal(route,{},token,e)).status===403);
 }
 ok("release parent flag off denies config history",(await view("/admin/config-history",parent,{...e,PORTAL_INCIDENT_CENTER_ENABLED:"false"})).status===403);
 ok("release parent flag off denies organization",(await view("/admin/organization",parent,{...e,PORTAL_MANAGEMENT_ENABLED:"false"})).status===403);
 ok("release maintenance denies retention",(await view("/admin/retention",parent,{...e,PORTAL_MAINTENANCE:"true"})).status===503);
 ok("release maintenance permits monitor",(await view("/admin/system-monitor",parent,{...e,PORTAL_MAINTENANCE:"true"})).status===200);
 ok("release denied operations no audit mutations",sql.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n===auditBefore);
 ok("release no public changes",head===initialHead);
 console.log("PASS RC4 release role isolation matrix");
}

{
 // Hotfix 1: exercise exact operational boundaries without repeated expensive password hashing.
 const key=hash("organization-admin:"+admin),t=Math.floor(Date.now()/1000);
 const seed=n=>sql.prepare("INSERT INTO login_limits(bucket_hash,attempts,window_until) VALUES(?,?,?) ON CONFLICT(bucket_hash) DO UPDATE SET attempts=excluded.attempts,window_until=excluded.window_until").run(key,n,t+600);
 const valid={kind:"department",id:"",revision:"0",enabled:"1",sort:"1",name:"Hotfix limit fixture",current:"wrong"};
 seed(149);let response=await normal("/admin/organization",valid);ok("hotfix organization attempt 150 still requires password",response.status===403);
 response=await normal("/admin/organization",valid);const retry=Number(response.headers.get("Retry-After"));ok("hotfix organization attempt 151 blocked",response.status===429&&retry>0&&retry<=600&&(await response.text()).includes("操作回数の上限"));
 ok("hotfix no unauthorized department",!sql.prepare("SELECT 1 FROM organization_departments WHERE name=?").get(valid.name));
 sql.prepare("UPDATE login_limits SET window_until=? WHERE bucket_hash=?").run(t-1,key);
 response=await normal("/admin/organization",valid);ok("hotfix expired window resets without bypassing password",response.status===403&&sql.prepare("SELECT attempts FROM login_limits WHERE bucket_hash=?").get(key).attempts===1);
}

{
 const bulkPos=uid(9960);addPos.run(bulkPos,d.id,"一括権限検証",admin);
 const multi=(path,fields,keys,token=parent,e=workEnv)=>{
  const body=new URLSearchParams({...fields,csrf});keys.forEach(k=>body.append("selection",k));
  return req(path,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+token+"; __Host-poppoo_csrf="+csrf},body},e);
 };
 const fields={kind:"bulkPermissions",id:bulkPos,positionRevision:"1",current:pwd,confirm:"yes"},keys=["workPermission|task|0|1","workPermission|partnership|0|1"];
 ok("bulk permissions member denied",(await multi("/admin/organization",fields,keys,memberB)).status===403);
 ok("bulk permissions confirmation required",(await multi("/admin/organization",{...fields,confirm:""},keys)).status===400);
 ok("bulk permissions wrong password denied",(await multi("/admin/organization",{...fields,current:"wrong"},keys)).status===403);
 ok("bulk permission invalid kind denied",(await multi("/admin/organization",fields,[keys[0],"system|admin|0|1"])).status===400);
 const result=await multi("/admin/organization",fields,keys);
 ok("two role permissions changed",result.status===200&&sql.prepare("SELECT COUNT(*) n FROM department_work_permissions WHERE position_id=? AND enabled=1").get(bulkPos).n===2);
 ok("stale permission batch denied",(await multi("/admin/organization",fields,keys)).status===409);
 const targets=[uid(9961),uid(9962)];
 for(const id of targets)sql.prepare("INSERT INTO accounts(id,email,role,status,password_hash,member_id) VALUES(?,?,'member','active','fixture',?)").run(id,id+"@example.invalid","bulk-"+id);
 const assign={action:"bulkAssign",manager:b,current:pwd,confirm:"yes"},slots=targets.map(id=>id+"|primary|0");
 ok("bulk assignments member denied",(await multi("/admin/management",assign,slots,memberToken)).status===403);
 ok("bulk assignments wrong password denied",(await multi("/admin/management",{...assign,current:"wrong"},slots)).status===403);
 const assigned=await multi("/admin/management",assign,slots);
 ok("two primary managers assigned",assigned.status===200&&targets.every(id=>sql.prepare("SELECT manager_id FROM management_assignments WHERE member_id=? AND slot='primary'").get(id)?.manager_id===b));
 ok("stale assignment batch denied",(await multi("/admin/management",assign,slots)).status===409);
 ok("batch administration no Git publication",head===initialHead&&sql.prepare("PRAGMA foreign_key_check").all().length===0);
}

{
 const p=uid(9960),own=sql.prepare("SELECT revision FROM organization_active_staff WHERE account_id=?").get(b);
 ok("permission diagnosis fixture active staff",!!own);
 appoint.run(b,p,own.revision,admin);
 const e=workEnv,before=sql.prepare("SELECT COUNT(*) n FROM audit_log").get().n;
 ok("anonymous cannot diagnose permissions",(await req("/staff/permissions",{},e)).status===403);
 ok("staff cannot inspect another account",(await view("/staff/permissions?account="+a,memberB,e)).status===400);
 ok("member cannot open admin permission diagnosis",(await view("/admin/permissions?account="+b,memberB,e)).status===403);
 const ownPage=await view("/staff/permissions",memberB,e),ownHtml=await ownPage.text();
 ok("own effective permission includes role source",ownPage.status===200&&ownHtml.includes("一括権限検証")&&ownHtml.includes("付与元役職")&&ownHtml.includes("営業案件"));
 const adminPage=await view("/admin/permissions?account="+b,parent,e);
 ok("system administrator can diagnose target",adminPage.status===200&&(await adminPage.text()).includes("一括権限検証"));
 const off=await view("/staff/permissions",memberB,{...e,PORTAL_DEPARTMENT_WORK_ENABLED:"false"});
 ok("disabled work permissions do not appear effective",off.status===200&&(await off.text()).includes("対象機能停止中"));
 ok("permission diagnosis read only",head===initialHead&&sql.prepare("SELECT COUNT(*) n FROM audit_log").get().n===before);
}
