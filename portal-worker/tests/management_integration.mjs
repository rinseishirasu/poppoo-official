// Runs the actual Worker against isolated SQLite and in-memory Git. No network or real credentials.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^(001[0-9]|002[0-9]|003[0-7])_.*\.sql$/.test(n)).sort())sql.exec(read("migrations/"+name));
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
const src=read("index.js").replace(/import\("\.\/((?:member-home|streaming-[a-z-]+)\.mjs)"\)/g,(_,name)=>'import("'+new URL(name,root).href+'")'),worker=(await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"))).default;
const env={DB,PORTAL_MANAGEMENT_ENABLED:"true",PORTAL_COMMUNICATION_ENABLED:"true",PORTAL_SURVEYS_ENABLED:"true",PORTAL_COLLAB_BOARD_ENABLED:"true",PORTAL_COMMUNICATION_CENTER_ENABLED:"true",PORTAL_MEMBER_SUPPORT_ENABLED:"true",PORTAL_MEMBER_DISCORD_ENABLED:"true",MEMBER_DISCORD_ENCRYPTION_KEY:"a".repeat(64),PASSWORD_PEPPER:"d".repeat(64),PORTAL_PRODUCTION_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"test_fixture"};
const base="https://portal.example.invalid",site="https://rinseishirasu.github.io",headers=t=>({Origin:site,Authorization:"Bearer "+t});
const req=(path,options={},e=env)=>worker.fetch(new Request(base+path,options),e);
const normal=(path,form,t=parent,e=env)=>req(path,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+t+"; __Host-poppoo_csrf="+csrf},body:new URLSearchParams({...form,csrf})},e);
let count=0;const ok=(label,condition)=>{assert.ok(condition,label);console.log("PASS "+label);count++;};
const getRow=(table,id)=>sql.prepare("SELECT * FROM "+table+" WHERE id=?").get(id);
const publicData=k=>JSON.parse(Buffer.from(blobs.get(trees.get(commits.get(head).tree.sha).get("data/"+k+".json")),"base64").toString());

const memberB="e".repeat(64);
const view=(path,t,e=env)=>req(path,{headers:{Cookie:"__Host-poppoo_session="+t}},e);





const managerToken=memberB, outsiderToken="f".repeat(64);
sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(outsiderToken),c,expiry);
const staff=(id)=>sql.prepare("INSERT INTO management_staff(account_id,enabled,actor_id) VALUES(?,1,?)").run(id,admin);
staff(b);
sql.prepare("INSERT INTO management_assignments(member_id,slot,manager_id,actor_id) VALUES(?,'primary',?,?)").run(a,b,admin);
const contact="/management/contact", query="?member="+a+"&manager="+b+"&slot=primary", scope={member:a,manager:b,slot:"primary",revision:"1"};
const detail="/manager/detail?member="+a+"&slot=primary", share="/management/goals", shareQuery="?manager="+b+"&slot=primary";
let r=await req("/health");ok("management health",r.status===200&&(await r.json()).managementEnabled===true);
r=await view("/manager",managerToken);ok("manager roster",r.status===200&&(await r.text()).includes("member-a"));
r=await view("/manager",outsiderToken);ok("unappointed manager denied",r.status===403);
r=await view("/admin/management",managerToken);ok("manager cannot administer",r.status===403);
r=await view("/admin/management",parent);ok("system admin roster",r.status===200);
r=await normal(contact,{...scope,kind:"message",body:"PRIVATE_CONTACT"},memberToken);ok("member message",r.status===303);
r=await view(contact+query,managerToken);ok("manager sees contact",r.status===200&&(await r.text()).includes("PRIVATE_CONTACT"));
r=await view(contact+query,parent);ok("admin excluded",r.status===404);
r=await view(contact+query,outsiderToken);ok("unrelated member excluded",r.status===404);
r=await normal(contact,{...scope,kind:"meeting_record",body:"INVALID"},memberToken);ok("member cannot create manager record",r.status===400);
r=await normal(contact,{...scope,kind:"meeting",body:"MEETING",meeting_at:"2099-01-01T12:00"},managerToken);ok("meeting registered",r.status===303);
const outcomeEnv={...env,PORTAL_MANAGEMENT_MEETING_OUTCOMES_ENABLED:"true"};
r=await req("/health",{},outcomeEnv);ok("missing outcome schema",r.status===503&&!(await r.json()).meetingOutcomeSchemaReady);
sql.exec(read("migrations/0046_management_meeting_outcomes.sql"));
r=await req("/health",{},outcomeEnv);ok("meeting outcome health",r.status===200&&(await r.json()).managementMeetingOutcomesEnabled);
const meetingId=sql.prepare("SELECT id FROM management_contact_records WHERE kind='meeting'").get().id;
const outcome={...scope,record:meetingId,state:"cancelled",note:"日程再調整 <共有>"};
const outcomePath="/management/meeting-outcome";
ok("member cannot close meeting",(await normal(outcomePath,outcome,memberToken,outcomeEnv)).status===404);
ok("future meeting cannot be marked held",(await normal(outcomePath,{...outcome,state:"held"},managerToken,outcomeEnv)).status===409);
ok("future meeting in manager summary",(await (await view("/manager",managerToken,outcomeEnv)).text()).includes("2099-01-01 12:00 JST"));
ok("manager cancels meeting",(await normal(outcomePath,outcome,managerToken,outcomeEnv)).status===303);
ok("outcome duplicate rejected",(await normal(outcomePath,outcome,managerToken,outcomeEnv)).status===409);
r=await view(contact+query,memberToken,outcomeEnv);ok("member sees escaped cancellation",r.status===200&&(await r.text()).includes("日程再調整 &lt;共有&gt;"));
ok("outsider cannot see outcome",(await view(contact+query,outsiderToken,outcomeEnv)).status===404);
ok("cancelled excluded from upcoming summary",!(await (await view("/manager",managerToken,outcomeEnv)).text()).includes("2099-01-01 12:00 JST"));
const followEnv={...outcomeEnv,PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED:"true"},followPath="/management/followups";
r=await req("/health",{},followEnv);ok("missing followup schema",r.status===503&&!(await r.json()).followupSchemaReady);
sql.exec(read("migrations/0047_management_followups.sql"));
r=await req("/health",{},followEnv);ok("followup health",r.status===200&&(await r.json()).managementFollowupsEnabled);
const followScope={member:a,manager:b,slot:"primary",assignment_revision:"1"};
const cycle={...followScope,action:"cycle",revision:"0",interval:"30",anchor:"2028-02-01"};
const fpost=(fields,t=managerToken)=>normal(followPath,fields,t,followEnv);
ok("member cannot set cycle",(await fpost(cycle,memberToken)).status===403);
ok("manager sets cycle",(await fpost(cycle)).status===303);
ok("stale cycle denied",(await fpost(cycle)).status===409);
r=await view(followPath+query,memberToken,followEnv);ok("member sees review target",r.status===200&&(await r.text()).includes("2028-03-02"));
const caseForm={...followScope,action:"create",id:uid(701),title:"CASE_PRIVATE",body:"相談 <共有>"};
ok("member creates case",(await fpost(caseForm,memberToken)).status===303);
ok("duplicate case denied",(await fpost(caseForm,memberToken)).status===409);
r=await view(followPath+query,managerToken,followEnv);ok("manager sees escaped case",r.status===200&&(await r.text()).includes("相談 &lt;共有&gt;"));
ok("outsider cannot see cases",(await view(followPath+query,outsiderToken,followEnv)).status===404);
const caseState={...followScope,action:"state",id:caseForm.id,revision:"1",state:"doing",note:"対応中"};
ok("member cannot change state",(await fpost(caseState,memberToken)).status===403);
ok("manager starts case",(await fpost(caseState)).status===303);
ok("stale case denied",(await fpost(caseState)).status===409);
ok("manager closes case",(await fpost({...caseState,revision:"2",state:"closed",note:"解決"})).status===303);
ok("closed case cannot reopen",(await fpost({...caseState,revision:"3"})).status===409);
ok("manager sees scoped review target",(await (await view("/manager",managerToken,followEnv)).text()).includes("2028-03-02"));
const managerDashboard=await (await view("/manager",managerToken)).text();
ok("manager summary links to current private contacts",managerDashboard.includes('<a class="portal-metric" href="/manager#manager-contacts"><small>主担当（担当枠）</small><strong>1件</strong>')&&managerDashboard.includes('<a class="portal-metric" href="/manager#ox-manager-inbox"><small>未読連絡</small><strong>1件</strong>')&&managerDashboard.includes('id="manager-contacts"'));
for(const anchor of ["manager-contacts","ox-manager-inbox","ox-manager-meetings"])ok("Reborn manager reachable section "+anchor,managerDashboard.includes('id="'+anchor+'"')&&managerDashboard.includes('href="/manager#'+anchor+'"'));
ok("Reborn manager settings link remains reachable",managerDashboard.includes('id="ox-manager-more"')&&managerDashboard.includes('href="/account"'));
ok("OX manager quick preference",managerDashboard.includes('data-mx-quick-key=')&&managerDashboard.includes('data-mx-quick-save'));
ok("OX manager scoped feature sections",(await (await view("/manager",managerToken,followEnv)).text()).includes('id="ox-manager-cases"'));
const memberHome=await (await view("/",memberToken)).text();
ok("member dashboard shows own primary contact and unread count",memberHome.includes("主担当：member-b")&&memberHome.includes("連絡を開く（未読 1件）"));
const outsiderHome=await (await view("/",outsiderToken)).text();
ok("unassigned member dashboard excludes other managers",outsiderHome.includes("担当者の設定をお待ちください")&&!outsiderHome.includes("主担当：member-b"));
const adminHome=await (await view("/admin",parent)).text();
ok("administrator sees uncovered members",adminHome.includes("主担当マネージャー未割当</small><strong>2名"));
const msg=sql.prepare("SELECT id FROM management_contact_records WHERE body='PRIVATE_CONTACT'").get().id;
r=await normal(contact,{...scope,kind:"read",record:msg},managerToken);ok("read receipt",r.status===303&&sql.prepare("SELECT reader_id FROM management_contact_reads WHERE record_id=?").get(msg)?.reader_id===b);
r=await normal(contact,{...scope,kind:"read",record:msg},managerToken);ok("read receipt idempotent",r.status===303);
const goalId=uid(81),otherGoal=uid(82);
for(const [id,owner,title] of [[goalId,a,"PRIVATE_GOAL"],[otherGoal,c,"OTHER_GOAL"]])sql.prepare("INSERT INTO member_support_goals(id,account_id,title,description,category,unit,target_value) VALUES(?,?,?,'HIDDEN_DESCRIPTION','stream','回',10)").run(id,owner,title);
r=await view(detail,managerToken);let html=await r.text();ok("public only and goal private by default",r.status===200&&html.includes("PUBLIC_SCHEDULE")&&html.includes("PUBLIC_EVENT")&&!html.includes("HIDDEN_SCHEDULE")&&!html.includes("HIDDEN_EVENT")&&!html.includes("PRIVATE_GOAL"));
r=await view(share+shareQuery,memberToken);ok("own share settings",r.status===200&&(await r.text()).includes("PRIVATE_GOAL"));
const analyticsEnv={...env,PORTAL_ACTIVITY_ANALYTICS_ENABLED:"true"};
const sharedMetrics=async()=>await (await view(detail,managerToken,analyticsEnv)).text();
ok("analytics starts with no shared metrics",(await sharedMetrics()).includes("共有中の目標 0件"));
const shareForm={goal:goalId,manager:b,slot:"primary",assignment_revision:"1",revision:"0",enabled:"1"};
r=await normal(share,{...shareForm,goal:otherGoal},memberToken);ok("foreign goal rejected",r.status===409);
r=await normal(share,shareForm,memberToken);ok("explicit share",r.status===303);
r=await view(detail,managerToken);html=await r.text();ok("shared title only",r.status===200&&html.includes("PRIVATE_GOAL")&&!html.includes("HIDDEN_DESCRIPTION")&&!html.includes("OTHER_GOAL"));
const sharedHtml=await sharedMetrics();
ok("analytics counts opted-in goals only",sharedHtml.includes("共有中の目標 1件（進行中 1件・達成済み 0件）")&&!sharedHtml.includes("HIDDEN_DESCRIPTION")&&!sharedHtml.includes("ライバー活動分析</h2>"));
sql.prepare("UPDATE member_support_goals SET state='completed',current_value=target_value,revision=revision+1 WHERE id=?").run(goalId);
ok("manager sees current status of shared goal",(await sharedMetrics()).includes("共有中の目標 1件（進行中 0件・達成済み 1件）"));
r=await normal(share,{...shareForm,revision:"1",enabled:"0"},memberToken);ok("share revoked",r.status===303);
ok("revoked goal excluded from counts",(await sharedMetrics()).includes("共有中の目標 0件"));
r=await view(detail,managerToken);ok("revoked goal hidden",r.status===200&&!(await r.text()).includes("PRIVATE_GOAL"));
r=await normal(share,{...shareForm,revision:"2"},memberToken);ok("share reenabled",r.status===303);
sql.prepare("UPDATE management_assignments SET manager_id=NULL,actor_id=?,revision=2 WHERE member_id=? AND slot='primary'").run(admin,a);
r=await view(contact+query,managerToken);ok("old manager contact revoked",r.status===404);
r=await view(detail,managerToken);ok("old manager detail revoked",r.status===404);
ok("old manager loses analytics",(await view(detail,managerToken,analyticsEnv)).status===404);
r=await view("/management/archive",memberToken);ok("member archive retained",r.status===200&&(await r.text()).includes("PRIVATE_CONTACT"));
r=await view("/management/archive",memberToken,followEnv);ok("member archive includes cancelled meeting outcome",r.status===200&&(await r.text()).includes("日程再調整 &lt;共有&gt;"));
r=await view("/management/archive?tab=cases",memberToken,followEnv);ok("member retains closed case after unassignment",r.status===200&&(await r.text()).includes("CASE_PRIVATE"));
r=await view("/management/archive?tab=cases",outsiderToken,followEnv);ok("unrelated member cannot see case archive",r.status===200&&!(await r.text()).includes("CASE_PRIVATE"));
r=await view("/management/archive?tab=cases",parent,followEnv);ok("administrator cannot read member case archive",r.status===403);
r=await view("/management/archive?tab=cases",memberToken,env);ok("disabled case archive denied",r.status===403);
sql.prepare("UPDATE management_assignments SET manager_id=?,actor_id=?,revision=3 WHERE member_id=? AND slot='primary'").run(b,admin,a);
r=await view(contact+query,managerToken);ok("new revision no prior contact",r.status===200&&!(await r.text()).includes("PRIVATE_CONTACT"));
r=await view(detail,managerToken);ok("new revision no prior goal",r.status===200&&!(await r.text()).includes("PRIVATE_GOAL"));
ok("reassignment does not inherit shared counts",(await sharedMetrics()).includes("共有中の目標 0件"));
r=await view(followPath+query,managerToken,followEnv);ok("new revision no old case or cycle",r.status===200&&!(await r.text()).includes("CASE_PRIVATE"));
ok("old followup form denied",(await fpost({...caseForm,id:uid(702)},memberToken)).status===409);
r=await view("/management/archive?tab=cases",memberToken,followEnv);ok("archive offers current handover destination",r.status===200&&(await r.text()).includes("#member-handover"));
r=await view("/my-managers",memberToken,followEnv);ok("member portal links to followups",r.status===200&&(await r.text()).includes("定期面談・相談案件"));
const loadCase={...caseForm,id:uid(703),assignment_revision:"3",title:"WORKLOAD_PRIVATE"};
ok("current case created for workload test",(await fpost(loadCase,memberToken)).status===303);
r=await view("/admin/management",parent,followEnv);let loadHtml=await r.text();ok("administrator sees counts but no content",r.status===200&&loadHtml.includes("未完了相談 1件")&&!loadHtml.includes("WORKLOAD_PRIVATE")&&!loadHtml.includes("CASE_PRIVATE"));
r=await normal(contact,{...scope,kind:"message",body:"STALE"},memberToken);ok("stale contact form rejected",r.status===409);
r=await normal(share,shareForm,memberToken);ok("stale sharing form rejected",r.status===409);
r=await view("/manager",managerToken,{...env,PORTAL_MANAGEMENT_ENABLED:"false"});ok("feature disabled",r.status===403);
ok("no public changes",head===initialHead);
ok("foreign key check",sql.prepare("PRAGMA foreign_key_check").all().length===0);
console.log("MANAGEMENT INTEGRATION PASS "+count);

const ops=uid(9),opsToken="9".repeat(64),pwd="Fixture-management-password-2026";
const mod=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
const passwordHash=await mod.hashPassword(pwd,env);
sql.prepare("UPDATE accounts SET password_hash=? WHERE id=?").run(passwordHash,admin);
sql.prepare("INSERT INTO accounts(id,email,role,status,password_hash) VALUES(?,?,'admin','active',?)").run(ops,"ops@example.invalid",passwordHash);
sql.prepare("INSERT INTO administrator_authority(account_id,level,display_name) VALUES(?,'operations','Fixture supervisor')").run(ops);
sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(opsToken),ops,expiry);
const manage="/admin/management";
r=await view(manage,opsToken);ok("unappointed ops denied",r.status===403);
r=await normal(manage,{action:"supervisor",id:ops,revision:"0",enabled:"1",current:pwd},parent);ok("system delegates supervisor",r.status===303);
r=await view(manage,opsToken);html=await r.text();ok("supervisor assignment UI no appointment forms",r.status===200&&html.includes("統括責任者：担当割当のみ操作可能")&&!html.includes("統括責任者に任命"));
r=await view(manage,opsToken,followEnv);html=await r.text();ok("supervisor workload is aggregate only",r.status===200&&html.includes("未完了相談 1件")&&!html.includes("WORKLOAD_PRIVATE"));
r=await normal(manage,{action:"staff",id:c,revision:"0",enabled:"1",current:pwd},opsToken);ok("supervisor cannot appoint staff",r.status===403);
r=await normal(manage,{action:"assign",id:a,slot:"primary",manager:"",revision:"3",current:pwd},opsToken);ok("supervisor can unassign",r.status===303);
r=await normal(manage,{action:"assign",id:a,slot:"primary",manager:b,revision:"3",current:pwd},opsToken);ok("stale admin assignment rejected",r.status===409);
r=await normal(manage,{action:"assign",id:a,slot:"primary",manager:b,revision:"4",current:pwd},opsToken);ok("supervisor can reassign",r.status===303);
r=await normal(manage,{action:"supervisor",id:ops,revision:"1",enabled:"0",current:pwd},parent);ok("system revokes supervisor",r.status===303);
r=await view(manage,opsToken);ok("supervisor access revoked",r.status===403);
r=await normal(share,{...shareForm,assignment_revision:"5"},memberToken);ok("new scope explicit sharing",r.status===303);
sql.prepare("UPDATE member_support_goals SET state='archived',revision=revision+1 WHERE id=?").run(goalId);
sql.prepare("UPDATE member_support_goals SET state='active',revision=revision+1 WHERE id=?").run(goalId);
r=await view(detail,managerToken);ok("archived and reopened goal requires fresh consent",r.status===200&&!(await r.text()).includes("PRIVATE_GOAL"));
// 101 records force pagination; old unread records remain reachable.
const insertRecord=sql.prepare("INSERT INTO management_contact_records(id,member_id,manager_id,slot,assignment_revision,sender_id,kind,body,created_at) VALUES(?,?,?,'primary',5,?,'message',?,?)");
for(let i=0;i<101;i++)insertRecord.run(uid(1000+i),a,b,a,"PAGE_RECORD_"+i,new Date(Date.UTC(2026,0,1,0,i)).toISOString().replace("T"," ").slice(0,19));
r=await view(contact+query,managerToken);html=await r.text();ok("contact has older page",r.status===200&&html.includes("古い記録へ")&&!html.includes("PAGE_RECORD_0<"));
r=await view(contact+query+"&offset=100",managerToken);html=await r.text();ok("older contact reachable",r.status===200&&html.includes("PAGE_RECORD_0")&&html.includes("新しい記録へ"));
r=await view(contact+query+"&offset=100",outsiderToken);ok("pagination cannot bypass scope",r.status===404);
const readIds=Array.from({length:100},(_,i)=>uid(1001+i));const readBody=new URLSearchParams({...scope,revision:"5",kind:"read",csrf});for(const id of readIds)readBody.append("record",id);
r=await req(contact,{method:"POST",headers:{Origin:base,"Sec-Fetch-Site":"same-origin",Cookie:"__Host-poppoo_session="+managerToken+"; __Host-poppoo_csrf="+csrf},body:readBody});ok("100 receipts in bounded batches",r.status===303&&sql.prepare("SELECT count(*) AS n FROM management_contact_reads WHERE reader_id=?").get(b).n===101);
console.log("MANAGEMENT AND SUPERVISOR INTEGRATION PASS "+count);

// The portal calendar reads only the three public datasets.
sql.exec(read("migrations/0038_organization_core.sql"));
sql.prepare("INSERT INTO organization_staff(account_id,manager_revision,actor_id) VALUES(?,1,?)").run(b,admin);
const calendarEnv={...env,PORTAL_CALENDAR_ENABLED:"true",PORTAL_STAFF_ENABLED:"true",PORTAL_ORGANIZATION_ENABLED:"true"};
const plans=[
 {memberIds:["member-a","member-c"],published:true,date:"2027-01-07",time:"18:00",endDate:"2027-01-08",endTime:"00:30",title:"JOINT_SHOW"},
 {memberId:"member-c",published:true,date:"2027-01-03",time:"10:00",title:"C_ONLY"},
 {talent:"A",published:true,date:"2027-01-05",title:"LEGACY_SHOW"},
 {memberId:"member-a",published:false,date:"2027-01-06",title:"DRAFT_SHOW"}
];
const event={masterId:"winter",published:true,title:"WINTER_EVENT",start:"2026-12-31T12:00:00Z",end:"2026-12-31T15:00:00Z"};
const calendarEvents=[{...event,memberId:"member-a"},{...event,memberId:"member-c"},{...event,published:false,memberId:"member-a",title:"HIDDEN_EVENT"}];
let sourceDown=false,unassignDuringRead=false;
const originalFetch=globalThis.fetch;
globalThis.fetch=async url=>{
 const data=new URL(url);
 assert.equal(data.origin,"https://rinseishirasu.github.io");
 if(unassignDuringRead){
  unassignDuringRead=false;
  sql.prepare("UPDATE management_assignments SET manager_id=NULL,actor_id=?,revision=revision+1 WHERE manager_id=? AND member_id=?").run(admin,b,a);
 }
 if(data.pathname.endsWith("/talents.json"))return makeJson(talents);
 if(data.pathname.endsWith("/schedule.json"))return makeJson(plans);
 assert.ok(data.pathname.endsWith("/events.json"));
 return sourceDown?makeJson({},503):makeJson(calendarEvents);
};
// RC4 shared layout regression: use authorized fixtures before assignment revocation.
{
 const uiCases=[
 ["/",memberToken,"MEMBER PORTAL","よく使う機能","/schedule"],
 ["/admin",parent,"ADMIN CENTER","審査内訳","/admin/reviews"],
 ["/staff",managerToken,"STAFF PORTAL","所属部署・役職","/staff/organization"],
 ["/manager",managerToken,"MANAGER CENTER","担当別の連絡","/manager"]
 ];
 for(const [path,token,name,section,link] of uiCases){
  const response=await view(path,token,calendarEnv),html=await response.text();
  ok(name+" UI response",response.status===200);
  ok(name+" UI branding",html.includes(" | POPPŌ "+name+"</title>")&&html.includes("<small>"+name+"</small>"));
  ok(name+" UI navigation",html.includes('class="portal-menu-toggle"')&&html.includes('class="portal-desktop-menu"')&&html.includes('href="'+link+'"'));
  ok(name+" UI landmarks",html.includes('id="portal-page-title"')&&html.includes('aria-labelledby="portal-page-title"')&&html.includes('href="#portal-main"')&&html.includes('role="group" aria-label='));
  ok(name+" UI section",html.includes(section));
  const memberLayout=name==="MEMBER PORTAL";
  ok(name+" MX navigation scope",html.includes('class="mx-bottom-nav"')===memberLayout);
  ok(name+" OX navigation scope",html.includes('class="ox-bottom-nav"')===!memberLayout);
  if(!memberLayout){
   const context=name==="ADMIN CENTER"?"admin":name==="STAFF PORTAL"?"staff":"manager";
   ok(name+" OX shell context",html.includes('data-ox-context="'+context+'"')&&html.includes("viewport-fit=cover"));
   ok(name+" OX five tab navigation",(html.match(/data-ox-tab="/g)||[]).length===5);
   for(const id of context==="admin"?["admin-menu"]:context==="staff"?["ox-staff-work","ox-staff-contact","ox-staff-more"]:["manager-contacts","ox-manager-meetings","ox-manager-more"])ok(name+" OX reachable anchor "+id,html.includes('id="'+id+'"'));
  }
  if(memberLayout){
   for(const [tab,href] of [["home","/"],["activity","/schedule"],["contact","/messages"],["profile","/profile"],["other","/member/more"]]){
    ok("MX member tab "+tab,html.includes('data-mx-tab="'+tab+'" href="'+href+'"'));
    if(tab!=="home")ok("MX member hub "+tab,html.includes('id="mx-'+tab+'"'));
   }
   ok("MX member mobile safe area",html.includes('env(safe-area-inset-bottom,0px)')&&html.includes('body.mx-member'));
   ok("MX home upcoming schedule",html.includes('id="live-control"')&&html.includes("配信スケジュール")&&html.includes('href="/schedule"'));
   ok("MX home action ordering",html.indexOf('id="mx-priority"')<html.indexOf('id="member-quick-title"')&&html.indexOf('id="member-quick-title"')<html.indexOf('id="mx-profile"'));
   ok("MX home direct application",html.includes('href="/applications#mx-application-new"'));
   ok("MX home quick grid",html.includes('class="mx-quick-grid"')&&html.includes("画像を提出"));
   ok("MX home collapsed metrics",html.includes('class="mx-overview"'));
   const {mxNextSchedule}=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
   const owner={id:"member-a",name:"Same Name"},at=Date.parse("2027-01-01T12:00:00+09:00");
   const record=(date,time,title,extra={})=>({date,time,title,memberId:owner.id,published:true,...extra});
   const plans=[
    record("2027-01-01","11:59","past"),
    record("2027-01-01","12:01","other",{memberId:"member-b"}),
    record("2027-01-01","12:02","private",{published:false}),
    record("2027-01-01","12:03","legacy",{memberId:undefined,talent:owner.name}),
    record("2027-01-01","12:04","collab",{memberId:"member-b",memberIds:["member-b",owner.id]}),
    record("2027-01-01","12:05","later"),
    record("2027-02-30","00:00","invalid"),
    record("2027-01-01","未定","unknown")
   ];
   ok("MX next excludes private other past and ambiguous legacy",mxNextSchedule(plans,owner,false,at)?.title==="collab");
   ok("MX next accepts unique legacy association",mxNextSchedule(plans,owner,true,at)?.title==="legacy");
   ok("MX next excludes invalid or unspecified times",mxNextSchedule(plans.slice(-2),owner,true,at)===null);
   ok("MX next JST midnight boundary",mxNextSchedule([record("2027-01-01","23:59","previous"),record("2027-01-02","00:00","midnight")],owner,false,Date.parse("2027-01-01T15:00:00Z"))?.title==="midnight");
  
   for(const href of ["/schedule","/events","/activity","/notices","/messages","/profile","/avatars","/applications","/account"])ok("MX preserves "+href,html.includes('href="'+href+'"'));
  }
  ok(name+" UI security headers",response.headers.get("Cache-Control")==="no-store"&&response.headers.get("Content-Security-Policy").includes("frame-ancestors 'none'"));
  ok(name+" UI responsive CSS",html.includes("@media(max-width:360px)")&&html.includes("@media(forced-colors:active)")&&html.includes("@media(prefers-reduced-motion:reduce)"));
 }
 const hubCases=[
  ["activity","activity","配信活動","/schedule","/member/calendar"],
  ["contact","contact","連絡","/messages","/my-managers"],
  ["profile","profile","マイページ","/profile","/avatars"],
  ["more","other","その他の機能","/applications","/account"]
 ];
 for(const [slug,tab,title,href,extra] of hubCases){
  const path="/member/"+slug,response=await view(path,memberToken,calendarEnv),html=await response.text();
  ok("MX independent "+slug+" status",response.status===200);
  ok("MX independent "+slug+" title",html.includes('<h1 id="portal-page-title">'+title+'</h1>'));
  const tabPath=slug==="more"?path:href;
  ok("MX independent "+slug+" current tab",html.includes('data-mx-tab="'+tab+'" href="'+tabPath+'" class="is-active" aria-current="'+(slug==="more"?"page":"true")+'"'));
  ok("MX independent "+slug+" existing routes",html.includes('href="'+href+'"')&&html.includes('href="'+extra+'"'));
  ok("MX independent "+slug+" admin denied",(await view(path,parent,calendarEnv)).status===403);
  ok("MX independent "+slug+" unauthenticated redirect",(await view(path,"invalid",calendarEnv)).status===303);
  ok("MX independent "+slug+" member disabled",(await view(path,memberToken,{...calendarEnv,PORTAL_PRODUCTION_ENABLED:"false",PORTAL_TEST_MODE:"false"})).status===403);
 }
 const requestCenter=await view("/member/requests",memberToken,calendarEnv),requestHtml=await requestCenter.text();
 ok("MX request center status and groups",requestCenter.status===200&&["プロフィール変更","各種申請・コラボ配信","参加イベント","旧画像申請"].every(v=>requestHtml.includes(v)));
 ok("MX request center history links",requestHtml.includes('href="/profile#mx-profile-history"')&&requestHtml.includes('href="/applications?status=returned#application-history"'));
 ok("MX request center member scope",(await view("/member/requests",parent,calendarEnv)).status===403&&(await view("/member/requests","invalid",calendarEnv)).status===303);
 ok("MX breadcrumbs",requestHtml.includes('aria-label="パンくずリスト"')&&requestHtml.includes('href="/member/more"'));
 const {mxNotificationDestination}=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
 const nid=uid(9876);
 ok("MX notice destination",mxNotificationDestination({kind:"global",key:"global:"+nid+":1",path:"/notices"})==="/notices?focus="+nid+"&kind=global#mx-notice-global-"+nid);
 ok("MX support reply direct destination",mxNotificationDestination({kind:"support_reply",key:"support_reply:"+uid(9877),requestId:nid,path:"/member-support/requests"})==="/member-support/requests?id="+nid);
 ok("MX notice malformed fallback",mxNotificationDestination({kind:"global",key:"global:bad",path:"/notices"})==="/notices");
 ok("MX notice invalid focus denied",(await view("/notices?focus=bad&kind=global",memberToken,calendarEnv)).status===400);
 ok("MX missing global notice not found",(await view("/notices?focus="+nid+"&kind=global",memberToken,calendarEnv)).status===404);
 ok("MX missing targeted notice not found",(await view("/notices?focus="+nid+"&kind=target",memberToken,calendarEnv)).status===404);
 const ordinaryPortals=await view("/portals",memberToken,calendarEnv),ordinaryPortalsHtml=await ordinaryPortals.text();
 ok("MX portal chooser member role",ordinaryPortals.status===200&&ordinaryPortalsHtml.includes("現在のアカウントモード：MEMBER PORTAL"));
 ok("MX portal chooser no unauthorized destinations",!ordinaryPortalsHtml.includes('href="/staff"')&&!ordinaryPortalsHtml.includes('href="/manager"')&&!ordinaryPortalsHtml.includes('href="/account/integration"'));
 const managerPortals=await (await view("/portals",managerToken,calendarEnv)).text();
 ok("MX portal chooser authorized manager",managerPortals.includes('href="/manager"'));
 const adminPortals=await view("/portals",parent,calendarEnv),adminPortalsHtml=await adminPortals.text();
 ok("MX portal chooser admin role",adminPortals.status===200&&adminPortalsHtml.includes("現在のアカウントモード：ADMIN CENTER"));
 // Shared portal chooser layout must not depend on MEMBER-only styles.
 for(const [role,html] of [["member",ordinaryPortalsHtml],["manager",managerPortals],["admin",adminPortalsHtml]]){
  const style=html.match(/<style nonce="[^"]+">([\s\S]*?)<\/style>/)?.[1]||"";
  const main=html.match(/<main\b[\s\S]*?<\/main>/)?.[0]||"";
  ok("HOTFIX11 "+role+" shared chooser grid",main.includes('class="mx-quick-grid portal-hub-grid portal-chooser-grid"')&&style.includes(".mx-quick-grid.portal-chooser-grid{grid-template-columns:repeat(2,minmax(0,1fr))}"));
  ok("HOTFIX11 "+role+" block card layout",style.includes(".portal-hub-grid>a.portal-tile{display:flex;flex-direction:column")&&style.includes("min-height:88px")&&style.includes(".portal-hub-grid>a.portal-tile p{margin:0"));
  ok("HOTFIX11 "+role+" mobile one column",style.includes(".mx-quick-grid.portal-chooser-grid{grid-template-columns:minmax(0,1fr)}"));
  ok("HOTFIX11 "+role+" complete card links",/<a class="portal-tile overview-shortcut" href="[^"]+"><strong>[^<]+<\/strong><p>[^<]+<\/p><\/a>/.test(main));
 }
 ok("MX portal chooser anonymous redirect",(await view("/portals","invalid",calendarEnv)).status===303);
 const memberHomeResponse=await view("/",memberToken,calendarEnv),memberHomeHtml=await memberHomeResponse.text();
 const managerHomeHtml=await (await view("/",managerToken,calendarEnv)).text();
 const prefKey=html=>html.match(/data-mx-quick-key="([a-f0-9]{64})"/)?.[1];
 ok("MX preference key per account",!!prefKey(memberHomeHtml)&&!!prefKey(managerHomeHtml)&&prefKey(memberHomeHtml)!==prefKey(managerHomeHtml));
 ok("MX preferences retain Reborn defaults",memberHomeHtml.includes('data-mx-quick-id="schedule" class="portal-tile overview-shortcut" href="/schedule#mx-schedule-new" hidden')&&memberHomeHtml.includes('data-mx-quick-id="messages" class="portal-tile overview-shortcut" href="/messages"><strong>')&&memberHomeHtml.includes('data-mx-quick-id="notices" class="portal-tile overview-shortcut" href="/notices" hidden')&&memberHomeHtml.includes('data-mx-default="0" value="schedule"')&&memberHomeHtml.includes('data-mx-default="1" value="messages" checked')&&memberHomeHtml.includes('id="live-control"'));
 ok("MX preferences nonce and no server write",memberHomeHtml.includes('data-mx-quick-save')&&memberHomeHtml.includes('data-mx-quick-reset')&&memberHomeHtml.includes('localStorage.setItem')&&memberHomeResponse.headers.get("Content-Security-Policy").includes("script-src 'nonce-"));
 ok("MX header portal chooser",memberHomeHtml.includes('class="mx-portal-link" href="/portals"'));
 const contactHtml=await (await view("/member/contact",memberToken,calendarEnv)).text();
 ok("MX contact unread state",contactHtml.includes("未読：")&&contactHtml.includes("未確認："));
 for(const [route,kind,prefix] of [["/surveys","survey","mx-survey-"],["/member-support/goals","support_deadline","mx-goal-"],["/member-support/resources","support_resource","mx-resource-"],["/collab-board","join","mx-collab-"]]){
  const query=route==="/collab-board"?"?view=mine&focus=":"?focus=";
  ok("MX focused destination "+kind,mxNotificationDestination({kind,key:kind+":"+nid,path:route})===route+query+nid+"#"+prefix+nid);
  ok("MX invalid focus "+kind,(await view(route+query+"bad",memberToken,calendarEnv)).status===400);
  ok("MX missing focus "+kind,(await view(route+query+nid,memberToken,calendarEnv)).status===404);
 }
 ok("MX focused own goal", (await view("/member-support/goals?focus="+goalId,memberToken,calendarEnv)).status===200);
 ok("MX focused other member goal denied",(await view("/member-support/goals?focus="+otherGoal,memberToken,calendarEnv)).status===404);
 ok("MX mobile viewport and input size",memberHomeHtml.includes("viewport-fit=cover")&&memberHomeHtml.includes("font-size:16px")&&memberHomeHtml.includes("safe-area-inset-left"));
 const disabledActivity=await (await view("/member/activity",memberToken,{...calendarEnv,PORTAL_CALENDAR_ENABLED:"false"})).text();
 ok("MX calendar flag respected",!disabledActivity.includes('href="/member/calendar"'));
 const ordinaryMore=await (await view("/member/more",memberToken,calendarEnv)).text();
 ok("MX more no staff or manager privilege escalation",!ordinaryMore.includes('href="/staff"')&&!ordinaryMore.includes('href="/manager"'));
 ok("UI staff qualification required",(await view("/staff",memberToken,calendarEnv)).status===403);
 ok("UI manager qualification required",(await view("/manager",outsiderToken,calendarEnv)).status===403);
 ok("UI staff feature disabled",(await view("/staff",managerToken,{...calendarEnv,PORTAL_STAFF_ENABLED:"false"})).status===403);
 ok("UI manager feature disabled",(await view("/manager",managerToken,{...calendarEnv,PORTAL_MANAGEMENT_ENABLED:"false"})).status===403);
 const adminHtml=await (await view("/admin",parent,calendarEnv)).text();
 ok("UI retention link disabled",!adminHtml.includes('href="/admin/retention"'));
 const opsHtml=await (await view("/admin",opsToken,calendarEnv)).text();
 ok("UI operations administrator cannot see system governance links",!opsHtml.includes('href="/admin/retention"')&&!opsHtml.includes('href="/admin/administrators"')&&!opsHtml.includes('href="/admin/system-monitor"'));
 for(const [key,href] of [["review","/admin/reviews"],["people","/admin/accounts"],["work","/admin/tasks"],["more","/admin/audit"]]){
  const path="/admin/hub/"+key,res=await view(path,parent,calendarEnv),html=await res.text();
  ok("OX admin hub "+key,res.status===200&&html.includes('href="'+href+'"')&&html.includes('data-ox-context="admin"')&&html.includes('data-ox-tab="'+key+'" href="'+({review:"/admin/reviews",people:"/admin/accounts",work:"/admin/operations",more:path}[key])+'"'));
  ok("OX admin hub "+key+" member denied",(await view(path,memberToken,calendarEnv)).status===403);
  ok("OX admin hub "+key+" anonymous denied",(await view(path,"invalid",calendarEnv)).status===303);
 }
 const opsMore=await (await view("/admin/hub/more",opsToken,calendarEnv)).text();
 ok("OX operations hub no system-only links",!opsMore.includes('href="/admin/administrators"')&&!opsMore.includes('href="/admin/system-monitor"')&&!opsMore.includes('href="/admin/retention"'));
 const opsReview=await (await view("/admin/hub/review",opsToken,calendarEnv)).text();
 ok("OX admin hub optional feature hidden",!opsReview.includes('href="/admin/approval-center"'));
 const adminPrefKey=html=>html.match(/data-mx-quick-key="([a-f0-9]{64})"/)?.[1];
 ok("OX admin quick preferences isolated",!!adminPrefKey(adminHtml)&&!!adminPrefKey(opsHtml)&&adminPrefKey(adminHtml)!==adminPrefKey(opsHtml)&&adminHtml.includes('data-mx-quick-save')&&adminHtml.includes('data-mx-quick-reset'));
 ok("OX admin notice direct anchor",adminHtml.includes('href="/admin/operations#ox-notice-new"')&&(await (await view("/admin/operations",parent,calendarEnv)).text()).includes('id="ox-notice-new"'));
 const memberHtml=await (await view("/",memberToken,calendarEnv)).text();
 ok("UI ordinary member cannot see staff or manager dashboard links",!memberHtml.includes('href="/staff"')&&!memberHtml.includes('href="/manager"'));
 // OX Phase 6: verify local fragment destinations, scoped feature visibility and mobile layout contract.
 for(const [path,token,expected] of [["/",memberToken,"mx-bottom-nav"],["/admin",parent,"ox-bottom-nav"],["/staff",managerToken,"ox-bottom-nav"],["/manager",managerToken,"ox-bottom-nav"]]){
  const response=await view(path,token,calendarEnv),html=await response.text();
  ok("OX integration "+path+" private cache",response.headers.get("Cache-Control")==="no-store");
  ok("OX integration "+path+" exclusive navigation",html.includes('class="'+expected+'"')&&!html.includes('class="'+(expected==="mx-bottom-nav"?"ox-bottom-nav":"mx-bottom-nav")+'"'));
  const main=html.match(/<main\b[\s\S]*?<\/main>/)?.[0]||"";
  // Check local explicit fragment targets for each dashboard.
  for(const link of main.matchAll(/href="([^"]+)"/g)){
   const href=link[1];if(!href.includes("#"))continue;
   const [target,fragment]=href.split("#");if(target!==""&&target!==path)continue;
   ok("OX integration "+path+" fragment "+fragment,html.includes('id="'+fragment+'"'));
  }
 }
 const allManagerEnv={...calendarEnv,PORTAL_MANAGEMENT_MEETING_OUTCOMES_ENABLED:"true",PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED:"true",PORTAL_HANDOVER_ENABLED:"true",PORTAL_MONTHLY_PLAN_ENABLED:"true"};
 const managerAllResponse=await view("/manager",managerToken,allManagerEnv),managerAll=await managerAllResponse.text();
 for(const anchor of ["manager-contacts","ox-manager-inbox","ox-manager-meetings","ox-manager-cases","ox-manager-goals","ox-manager-handover"]){
  ok("OX manager feature target "+anchor,managerAll.includes('id="'+anchor+'"')&&managerAll.includes('href="/manager#'+anchor+'"'));
 }
 const disabledManager=await (await view("/manager",managerToken,{...allManagerEnv,PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED:"false",PORTAL_HANDOVER_ENABLED:"false",PORTAL_MEMBER_SUPPORT_ENABLED:"false",PORTAL_MONTHLY_PLAN_ENABLED:"false"})).text();
 for(const anchor of ["ox-manager-cases","ox-manager-goals","ox-manager-handover"])ok("OX manager disabled feature "+anchor,!disabledManager.includes('id="'+anchor+'"')&&!disabledManager.includes('href="/manager#'+anchor+'"'));
 ok("OX manager navigation does not expose other roster",!managerAll.includes("member-c"));
 ok("OX manager preference account isolation",managerAll.includes('data-mx-quick-key="'+hash("ox-manager-quick:"+b)+'"')&&!managerAll.includes('data-mx-quick-key="'+hash("ox-admin-quick:"+b)+'"'));
 ok("OX manager contact route assigned",(await view(contact+query,managerToken,allManagerEnv)).status===200);
 ok("OX manager contact route outsider",(await view(contact+query,outsiderToken,allManagerEnv)).status===404);
 console.log("RC4 UI REGRESSION PASS "+count);
}
const calendar=(mode,token,month="2027-01",settings=calendarEnv)=>view("/"+mode+"/calendar?month="+month,token,settings);
const calendarHtml=async(mode,token)=>{const result=await calendar(mode,token);assert.equal(result.status,200);return result.text();};
for(const [mode,token] of [["admin",parent],["staff",managerToken]]){
 const body=await calendarHtml(mode,token);
 ok(mode+" calendar shows all public plans once per collaboration",body.includes("C_ONLY")&&body.split("JOINT_SHOW").length===2&&!body.includes("DRAFT_SHOW"));
 ok(mode+" calendar shows overnight end time",body.includes("18:00 ～ 2027-01-08 00:30"));
 ok(mode+" calendar groups events and includes JST month overlap",body.split("WINTER_EVENT").length===2&&body.includes("2026-12-31 ～ 2027-01-01")&&!body.includes("HIDDEN_EVENT"));
}
const assignedCalendar=await calendarHtml("manager",managerToken);
ok("OX manager calendar retains operational shell",assignedCalendar.includes('data-ox-context="manager"')&&assignedCalendar.includes('class="ox-bottom-nav"')&&!assignedCalendar.includes('class="mx-bottom-nav"'));
const managerContactOx=await (await view(contact+query,managerToken,calendarEnv)).text(),memberContactOx=await (await view(contact+query,memberToken,calendarEnv)).text();
ok("OX contact context follows authorized participant",managerContactOx.includes('data-ox-context="manager"')&&managerContactOx.includes('class="ox-bottom-nav"')&&memberContactOx.includes('class="mx-bottom-nav"')&&!memberContactOx.includes('class="ox-bottom-nav"'));
ok("manager calendar restricted to assigned public IDs",assignedCalendar.includes("JOINT_SHOW")&&!assignedCalendar.includes("C_ONLY")&&!assignedCalendar.includes("LEGACY_SHOW"));
const myCalendar=await calendarHtml("member",memberToken);
ok("LF08 scoped calendars show overnight end time",assignedCalendar.includes("18:00 ～ 2027-01-08 00:30")&&myCalendar.includes("18:00 ～ 2027-01-08 00:30"));
ok("member calendar includes unambiguous legacy plans and JST month navigation",myCalendar.includes("LEGACY_SHOW")&&!myCalendar.includes("C_ONLY")&&myCalendar.includes("?month=2026-12")&&myCalendar.includes("?month=2027-02"));
ok("staff qualification required",(await calendar("staff",memberToken)).status===403);
ok("manager mode requires appointment",(await calendar("manager",outsiderToken)).status===403);
ok("admin calendar denies member mode",(await calendar("admin",memberToken)).status===403);
ok("calendar rejects invalid month",(await calendar("member",memberToken,"2027-13")).status===400);
ok("calendar off by default",(await calendar("member",memberToken,"2027-01",env)).status===403);
{
const icsEnv={...calendarEnv,PORTAL_CALENDAR_ICS_ENABLED:"true"};
const exportMonth=(mode,token,e=icsEnv)=>view("/"+mode+"/calendar?month=2027-01&format=ics",token,e);
plans.push({memberId:"member-a",published:true,date:"2027-01-08",time:"08:00",title:"ICS_ESCAPE,;\\\nBEGIN:VEVENT\n"+("日本語".repeat(35))});
let result=await exportMonth("member",memberToken);const body=await result.text();
ok("ICS download headers",result.status===200&&result.headers.get("Content-Type").startsWith("text/calendar")&&result.headers.get("Cache-Control")==="no-store");
ok("ICS scope",body.includes("JOINT_SHOW")&&!body.includes("C_ONLY")&&!body.includes("DRAFT_SHOW")&&!body.includes("HIDDEN_EVENT"));
ok("ICS JST conversion",body.includes("DTSTART:20270107T090000Z"));
ok("LF08 ICS timed end converted to UTC",body.includes("DTEND:20270107T153000Z"));
ok("LF08 ICS legacy records do not acquire invented timed end",body.split("\r\n").filter(l=>l.startsWith("DTEND:")).length===1);
ok("ICS multi-day dates",body.includes("DTSTART;VALUE=DATE:20261231")&&body.includes("DTEND;VALUE=DATE:20270102"));
ok("ICS line escape and fold",body.includes("ICS_ESCAPE\\,\\;")&&body.split("\r\nBEGIN:VEVENT\r\n").length===5&&body.split("\r\n").every(line=>Buffer.byteLength(line)<=75));
ok("ICS disabled",(await exportMonth("member",memberToken,calendarEnv)).status===403);
ok("ICS unauthorized",(await exportMonth("admin",memberToken)).status===403);
result=await exportMonth("manager",managerToken);const managerIcs=await result.text();
ok("ICS manager scope",result.status===200&&managerIcs.includes("JOINT_SHOW")&&!managerIcs.includes("C_ONLY")&&!managerIcs.includes("LEGACY_SHOW"));
ok("ICS duplicate format rejected",(await view("/member/calendar?format=ics&format=html",memberToken,icsEnv)).status===400);
plans.pop();
plans.push({memberId:"member-a",published:true,recurrenceCancelled:true,date:"2027-01-09",time:"08:00",title:"CANCELLED_LF08"});
ok("LF08 cancellation excluded from scoped calendar",!(await calendarHtml("member",memberToken)).includes("CANCELLED_LF08"));
plans.pop();
}
sourceDown=true;
ok("unavailable source distinct from empty schedule",(await calendar("member",memberToken)).status===503);
sourceDown=false;
{
const hEnv={...calendarEnv,PORTAL_HANDOVER_ENABLED:"true"};
r=await req("/health",{},hEnv);ok("handover missing schema",r.status===503);
sql.exec(read("migrations/0062_management_handover.sql"));
const hPath="/management/handover",hScope={member:a,manager:b,slot:"primary"},hQuery="?"+new URLSearchParams(hScope),assignment=sql.prepare("SELECT revision FROM management_active_assignments WHERE member_id=? AND manager_id=? AND slot='primary'").get(a,b);
const create={...hScope,action:"create",assignment_revision:String(assignment.revision),title:"RC4 HANDOVER FIXTURE",body:"<selected> content",confirm:"yes"};
ok("handover flag disabled",(await view(hPath+hQuery,memberToken,calendarEnv)).status===403);
ok("handover unrelated denied",(await view(hPath+hQuery,outsiderToken,hEnv)).status===404);
ok("handover admin cannot inspect",(await view(hPath+hQuery,parent,hEnv)).status===404);
ok("handover explicit consent",(await normal(hPath,{...create,confirm:""},memberToken,hEnv)).status===403);
ok("handover stale assignment",(await normal(hPath,{...create,assignment_revision:"1"},memberToken,hEnv)).status===409);
ok("handover created",(await normal(hPath,create,memberToken,hEnv)).status===303);
const h=sql.prepare("SELECT id FROM management_handover_items WHERE member_id=?").get(a);
r=await view(hPath+hQuery,managerToken,hEnv);ok("handover manager sees selected escaped content",r.status===200&&(await r.text()).includes("&lt;selected&gt; content"));
const change=(action,revision,token)=>normal(hPath,{...hScope,action,revision,id:h.id},token,hEnv);
ok("handover cannot skip acknowledgement",(await change("complete","1",managerToken)).status===409);
ok("handover acknowledge",(await change("acknowledge","1",managerToken)).status===303);
ok("handover stale acknowledgement",(await change("acknowledge","1",managerToken)).status===409);
ok("handover complete",(await change("complete","2",managerToken)).status===303);
ok("handover consent withdrawal",(await change("withdraw","3",memberToken)).status===303);
r=await view(hPath+hQuery,managerToken,hEnv);ok("withdrawn handover hidden",r.status===200&&!(await r.text()).includes("RC4 HANDOVER FIXTURE"));
ok("new handover created",(await normal(hPath,{...create,title:"RC4 REVOCATION FIXTURE"},memberToken,hEnv)).status===303);
}
{
 const e={...calendarEnv,PORTAL_MONTHLY_PLAN_ENABLED:"true"},month="2026-12",path="/member-support/plan",url=path+"?month="+month,managerUrl="/manager/plan?month="+month+"&member="+a+"&slot=primary";
 r=await req("/health",{},e);ok("monthly plan migration required",r.status===503);
 sql.exec(read("migrations/0066_monthly_plan.sql"));
 r=await req("/health",{},e);ok("monthly plan schema ready",r.status===200&&(await r.json()).monthlyPlanEnabled);
 const f={action:"save",month,revision:"0",body:"RC4 PLAN PRIVATE <body>",target_days:"12"};
 ok("monthly plan flag off",(await view(url,memberToken,calendarEnv)).status===403);
 ok("monthly plan invalid target",(await normal(path,{...f,month:"2027-02",target_days:"29"},memberToken,e)).status===400);
 ok("monthly plan created",(await normal(path,f,memberToken,e)).status===303);
 r=await view(url,memberToken,e);ok("monthly plan own content",r.status===200&&(await r.text()).includes("RC4 PLAN PRIVATE &lt;body&gt;"));
 r=await view(managerUrl,managerToken,e);ok("monthly plan private by default",r.status===200&&!(await r.text()).includes("RC4 PLAN PRIVATE"));
 ok("monthly plan unrelated manager denied",(await view(managerUrl,outsiderToken,e)).status===404);
 const ar=sql.prepare("SELECT revision FROM management_active_assignments WHERE member_id=? AND manager_id=? AND slot='primary'").get(a,b).revision;
 const share={action:"share",month,revision:"1",manager:b,slot:"primary",assignment_revision:String(ar),share_revision:"0",enabled:"1",confirm:"yes"};
 ok("monthly plan consent required",(await normal(path,{...share,confirm:""},memberToken,e)).status===400);
 ok("monthly plan explicitly shared",(await normal(path,share,memberToken,e)).status===303);
 r=await view(managerUrl,managerToken,e);ok("monthly plan visible after consent",r.status===200&&(await r.text()).includes("RC4 PLAN PRIVATE &lt;body&gt;"));
 ok("monthly plan edited",(await normal(path,{...f,revision:"1",body:"RC4 PLAN REVISED"},memberToken,e)).status===303);
 r=await view(managerUrl,managerToken,e);ok("monthly plan edit revokes share",r.status===200&&!(await r.text()).includes("RC4 PLAN REVISED"));
 ok("monthly plan stale consent rejected",(await normal(path,{...share,share_revision:"1"},memberToken,e)).status===409);
 ok("monthly plan fresh consent",(await normal(path,{...share,revision:"2",share_revision:"1"},memberToken,e)).status===303);
 const exportEnv={...e,PORTAL_ACTIVITY_EXPORT_ENABLED:"true",PORTAL_EXTENDED_EXPORT_ENABLED:"true"};
 const exportPath="/member-support/plan/export";
 r=await view(exportPath,memberToken,exportEnv);const csv=await r.text();
 ok("monthly plan export limited to month and target",r.status===200&&csv.includes(month)&&csv.includes('"12"')&&!csv.includes("RC4 PLAN REVISED")&&!csv.includes(a));
 r=await view(exportPath+"?account_id="+a,managerToken,exportEnv);
 const managerCsv=await r.text();
 ok("manager cannot export assigned member plan",r.status===200&&!managerCsv.includes('"12"')&&!managerCsv.includes(month)&&!managerCsv.includes("RC4 PLAN REVISED"));
 ok("admin cannot export member plan",(await view(exportPath,parent,exportEnv)).status===403);
 r=await view(exportPath,memberToken,exportEnv);
 ok("monthly plan export disabled without source flag",(await view(exportPath,memberToken,{...exportEnv,PORTAL_MONTHLY_PLAN_ENABLED:"false"})).status===403);
 ok("monthly plan export no-store",r.headers.get("Cache-Control").includes("no-store"));
 ok("monthly plan no publication",head===initialHead);
}
unassignDuringRead=true;
ok("revocation during public fetch removes calendar entries",!(await calendarHtml("manager",managerToken)).includes("JOINT_SHOW"));
globalThis.fetch=originalFetch;
console.log("MANAGEMENT AND CALENDAR INTEGRATION PASS "+count);

{
const hEnv={...calendarEnv,PORTAL_HANDOVER_ENABLED:"true"},q="?"+new URLSearchParams({member:a,manager:b,slot:"primary"});
ok("former manager denied handover",(await view("/management/handover"+q,managerToken,hEnv)).status===404);
r=await view("/management/handover"+q,memberToken,hEnv);ok("member retains own handover history",r.status===200&&(await r.text()).includes("RC4 REVOCATION FIXTURE"));
}

{
 const e={...calendarEnv,PORTAL_MONTHLY_PLAN_ENABLED:"true"};ok("monthly plan revoked assignment denied",(await view("/manager/plan?month=2026-12&member="+a+"&slot=primary",managerToken,e)).status===404);
}

{
const e={...calendarEnv,PORTAL_UNIFIED_SEARCH_ENABLED:"true"};
const r=await view("/manager/search?q=PRIVATE_GOAL",managerToken,e),h=await r.text();
ok("unified manager search only current shares",r.status===200&&!h.includes('href="/manager/detail?member='));
}

{
 const e={...env,PORTAL_RETENTION_POLICY_ENABLED:"true",PORTAL_DELETION_IMPACT_ENABLED:"true",PORTAL_DELETION_CONFIRM_ENABLED:"true",PORTAL_INACTIVE_GOVERNANCE_ENABLED:"true"};
 const path="/admin/retention";
 ok("retention schema required",(await req("/health",{},e)).status===503);
 sql.exec(read("migrations/0069_data_retention_policies.sql"));
 ok("retention schema ready",(await req("/health",{},e)).status===200);
 ok("retention flag off",(await view(path,parent,env)).status===403);
 ok("retention member denied",(await view(path,memberToken,e)).status===403);
 ok("retention operations admin denied",(await view(path,opsToken,e)).status===403);
 const f={category:"activity",policy:"review_after_days",days:"365",revision:"0",reason:"Fixture review <policy>",confirm:"yes"};
 ok("retention explicit confirmation",(await normal(path,{...f,confirm:""},parent,e)).status===400);
 ok("retention invalid days",(await normal(path,{...f,days:"3651"},parent,e)).status===400);
 ok("retention member mutation denied",(await normal(path,f,memberToken,e)).status===403);
 ok("retention create",(await normal(path,f,parent,e)).status===303);
 ok("retention duplicate rejected",(await normal(path,f,parent,e)).status===409);
 ok("retention update",(await normal(path,{...f,revision:"1",policy:"retain_until_review"},parent,e)).status===303);
 ok("retention history preserved",sql.prepare("SELECT COUNT(*) AS n FROM data_retention_policy_history WHERE category='activity'").get().n===2);
 ok("retention audit recorded",sql.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE target_id='activity' AND action LIKE 'retention.policy.%'").get().n===2);
 r=await view(path,parent,e);ok("retention escaped display",r.status===200&&(await r.text()).includes("Fixture review &lt;policy&gt;"));
 const target=uid(99991),mail="governance-fixture@example.invalid";
 sql.prepare("INSERT INTO accounts(id,email,role,status,password_hash,member_id) VALUES(?,?,'member','suspended','fixture','governance-fixture')").run(target,mail);
 const list="/admin/inactive-governance",del="/admin/account-delete";
 r=await view(list+"?state=suspended",parent,e);ok("suspended member listed",r.status===200&&(await r.text()).includes("governance-fixture"));
 r=await view(list+"?state=archived",parent,e);ok("unarchived member excluded",r.status===200&&!(await r.text()).includes("governance-fixture"));
 ok("inactive governance member denied",(await view(list,memberToken,e)).status===403);
 ok("inactive governance invalid filter",(await view(list+"?state=invalid",parent,e)).status===400);
 r=await view(del+"?id="+target,parent,e);const html=await r.text();
 ok("deletion impact displayed",r.status===200&&html.includes("削除前の関連データ確認")&&html.includes("impact_proof"));
 const field=name=>html.match(new RegExp('name="'+name+'" value="([^"]*)"'))?.[1];
 const deletion={id:target,expected_email:mail,expected_role:"member",expected_mode:field("expected_mode"),current:pwd,confirm:"yes",impact_email:mail,impact_expiry:field("impact_expiry"),impact_proof:field("impact_proof")};
 ok("deletion missing proof rejected",(await normal(del,{...deletion,impact_proof:""},parent,e)).status===409);
 ok("deletion typed email mismatch rejected",(await normal(del,{...deletion,impact_email:"wrong@example.invalid"},parent,e)).status===409);
 ok("deletion expired proof rejected",(await normal(del,{...deletion,impact_expiry:"1000000000"},parent,e)).status===409);
 ok("deletion altered proof rejected",(await normal(del,{...deletion,impact_proof:"0".repeat(64)},parent,e)).status===409);
 ok("rejected deletion leaves account intact",!!sql.prepare("SELECT id FROM accounts WHERE id=?").get(target));
 const fixtureSession="7".repeat(64);
 sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(fixtureSession),target,expiry);
 ok("changed deletion impact rejected",(await normal(del,deletion,parent,e)).status===409);
 sql.prepare("DELETE FROM sessions WHERE token_hash=?").run(hash(fixtureSession));
 r=await view(del+"?id="+target,parent,e);const freshHtml=await r.text();
 const fresh=name=>freshHtml.match(new RegExp('name="'+name+'" value="([^"]*)"'))?.[1];
 const confirmed={...deletion,expected_mode:fresh("expected_mode"),impact_expiry:fresh("impact_expiry"),impact_proof:fresh("impact_proof")};
 ok("wrong deletion password rejected",(await normal(del,{...confirmed,current:"wrong-password"},parent,e)).status===403);
 r=await normal(del,confirmed,parent,e);
 ok("confirmed deletion completed "+r.status,r.status===303);
 ok("deleted account no longer eligible",!sql.prepare("SELECT id FROM account_deletion_candidates WHERE id=?").get(target));
 ok("deletion replay denied",(await normal(del,confirmed,parent,e)).status===409);

 ok("governance no public writes",head===initialHead);
 ok("governance foreign keys",sql.prepare("PRAGMA foreign_key_check").all().length===0);
}
