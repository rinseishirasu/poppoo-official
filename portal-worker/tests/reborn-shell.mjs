// Offline fixtures use the production HTML renderer, with no database or remote services.
import test from "node:test";
import {DatabaseSync} from "node:sqlite";
import {timingSafeEqual} from "node:crypto";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {handleMediaIntake} from "../media-intake.mjs";
import {mediaCenterPage} from "../media-center.mjs";
import {streamingControlContent} from "../streaming-session-ui.mjs";
const source=readFileSync(new URL("../index.js",import.meta.url),"utf8");
const exportsForTests="\nexport {page,unifiedSearchLink,PORTAL_NAV,STAFF_NAV,MANAGER_NAV,handleRequest,mxPortalsPage,REBORN_SWITCH_SCRIPT,loginDestination,startForm,saveStart,BOOKMARKS,portalLogin,memberDashboard,memberSectionPage,mxRequestsPage,memberActivitySummary,streamingReturn,schedulePage,recurringSchedulePage,applySoloDuration,soloDuration,profilePage,profileRevisionV4,profileEditableFields,avatarPage,esc,json,activityPage,applicationsPage,eventsPage,saveEvent,eventMasterKey,COLLAB_PREFIX,noticesPage,messagesPage,communicationCenterPage,surveyPage,markCommunicationSeen,mutateMessages,accountPage,managerCenterPage,managementDetailPage,managementContactPage,managementFollowupsPage,handoverPage,monthlyPlanPage,staffPortalPage,departmentWorkPage,staffSupportDesk,staffMeetingsPage,oxStaffHub,adminOverview,businessNavigationPage,reviewPage,adminPage,memberDossier,activityReport,tasksPage,operationsPage,recurringOperationsPage,cmsMediaPortalGet,scheduledNewsPage,officialProjectsPage,projectRecoveryPage,administratorsPage,managementAdminPage,organizationAdminPage,adminSystemMonitor,adminRecoveryCenter,adminDiagnosticsPage,auditPage,configHistoryPage};";
const {page,unifiedSearchLink,PORTAL_NAV,STAFF_NAV,MANAGER_NAV,handleRequest,mxPortalsPage,REBORN_SWITCH_SCRIPT,loginDestination,startForm,saveStart,BOOKMARKS,portalLogin,memberDashboard,memberSectionPage,mxRequestsPage,memberActivitySummary,streamingReturn,schedulePage,recurringSchedulePage,applySoloDuration,soloDuration,profilePage,profileRevisionV4,profileEditableFields,avatarPage,esc,json,activityPage,applicationsPage,eventsPage,saveEvent,eventMasterKey,COLLAB_PREFIX,noticesPage,messagesPage,communicationCenterPage,surveyPage,markCommunicationSeen,mutateMessages,accountPage,managerCenterPage,managementDetailPage,managementContactPage,managementFollowupsPage,handoverPage,monthlyPlanPage,staffPortalPage,departmentWorkPage,staffSupportDesk,staffMeetingsPage,oxStaffHub,adminOverview,businessNavigationPage,reviewPage,adminPage,memberDossier,activityReport,tasksPage,operationsPage,recurringOperationsPage,cmsMediaPortalGet,scheduledNewsPage,officialProjectsPage,projectRecoveryPage,administratorsPage,managementAdminPage,organizationAdminPage,adminSystemMonitor,adminRecoveryCenter,adminDiagnosticsPage,auditPage,configHistoryPage}=await import(
 "data:text/javascript;base64,"+Buffer.from(source.replace(/import\("\.\/((?:member-home|streaming-[a-z-]+)\.mjs)"\)/g,(_,name)=>'import("'+new URL("../"+name,import.meta.url).href+'")')+exportsForTests).toString("base64")
);
const env={PORTAL_PRODUCTION_ENABLED:"true",PORTAL_UNIFIED_SEARCH_ENABLED:"true",PASSWORD_PEPPER:"0".repeat(64)};
const surfaces=[
 ["member","home","member","/","MEMBER PORTAL","/search",PORTAL_NAV.member],
 ["manager","managerCenter","member","/manager","MANAGER CENTER","/manager/search",MANAGER_NAV],
 ["staff","staffHome","member","/staff","STAFF PORTAL","/staff/search",STAFF_NAV],
 ["admin","admin","admin","/admin","ADMIN CENTER","/admin/search",PORTAL_NAV.admin]
];
const cards='<div class="portal-hero"><small>POPPŌ</small><h2>本日の予定</h2></div><div class="portal-grid"><article>予定</article><article>連絡</article></div>';
function fixture([key,mode,role],content=cards){
 return page(mode,"",200,content,role,"",unifiedSearchLink(env,key));
}
for(const surface of surfaces){
 const [key,mode,role,home,title,path,links]=surface;
 test(key+" header, navigation, scoped styles and form protections",async()=>{
  const response=fixture(surface),html=await response.text();
  const header=html.match(/<header[^>]*>.*?<\/header>/s)[0];
  assert.ok(html.includes('data-reborn="'+key+'"'));
  assert.ok(header.includes('class="portal-brand" href="'+home+'"'));
  assert.ok(header.includes(title)&&header.includes('href="/portals"'));
  assert.equal(html.split('href="'+path+'"').length,2);
  assert.ok(header.includes('href="'+path+'"'));
  assert.equal((html.match(/action="\/logout"/g)||[]).length,1);
  assert.match(header,/action="\/logout"><input type="hidden" name="csrf"/);
  assert.ok(response.headers.get("Content-Security-Policy").includes("style-src 'nonce-"+html.match(/<style nonce="([^"]+)"/)[1]+"'"));
  assert.equal(response.headers.get("cache-control"),"no-store");
  const retired=new Set(["/member/activity","/member/contact","/member/profile","/admin/hub/review","/admin/hub/people","/admin/hub/work","/staff/hub/people"]);
  for(const [,url] of links)assert.equal(html.includes('href="'+url+'"'),!retired.has(url),url);
  assert.equal((html.match(/<a data-(?:mx|ox)-tab="/g)||[]).length,5);
  assert.ok(!(await page(mode,"",200,"",role).text()).includes('href="'+path+'"'));
  assert.equal(unifiedSearchLink({...env,PORTAL_MAINTENANCE:"true"},key),"");
  assert.equal(unifiedSearchLink({...env,PORTAL_UNIFIED_SEARCH_ENABLED:"false"},key),"");
 });
}
test("login, setup, recovery, and activation do not expose authenticated controls",async()=>{
 for(const mode of ["login","setup","activate","mailRecovery","mailSetup"]){
  const html=await page(mode).text();
  assert.doesNotMatch(html,/data-reborn|href="\/portals"|action="\/logout"|data-ox-tab|data-mx-tab/);
 }
});
test("a shared calendar keeps the authenticated staff or manager context",async()=>{
 for(const key of ["staff","manager"])for(const role of ["admin","member"]){
  const html=await page("portalCalendar","",200,"",role,key).text();
  assert.ok(html.includes('data-reborn="'+key+'"'));
  assert.ok(html.includes('class="portal-brand" href="/'+key+'"'));
 }
});
test("member and admin detail screens retain role, headings and return links",async()=>{
 for(const [surface,modes] of [
  ["member",["schedule","events","activity","profile","avatars","messages","applications","mxRequests"]],
  ["admin",["reviews","adminAccounts","adminEvents","operations","adminMessages","tasks","audit","dossier"]]
 ]){
  for(const mode of modes){
   const html=await page(mode,"",200,"",surface).text();
   assert.ok(html.includes('data-reborn="'+surface+'"'),mode);
   assert.match(html,/<h1 id="portal-page-title">[^<]+<\/h1>/);
   assert.ok(html.includes('href="#portal-main"'));
   assert.ok(html.includes('id="portal-main" tabindex="-1"'));
   assert.equal((html.match(/<a class="mx-portal-link" href="\/portals"/g)||[]).length,1);
  }
 }
});
test("member and admin sessions do not turn a manager or staff page into their own dashboard",async()=>{
 for(const role of ["admin","member"]){
  for(const [mode,context] of [["managerCenter","manager"],["oxStaffWork","staff"],["staffOrganization","staff"]]){
   const html=await page(mode,"",200,"",role).text();
   assert.ok(html.includes('data-reborn="'+context+'"'));
   assert.ok(html.includes((role==="admin"?"ADMIN CENTER":"MEMBER PORTAL")+"へ戻る"));
  }
 }
});
// Exercise the full home renderer against fixed JST time and synthetic D1/GitHub responses.
const homeNow=Date.parse("2026-12-14T00:05:00+09:00");
const homeId="aaaa0000-aaaa-4000-8000-000000000001",ruleId="bbbb0000-aaaa-4000-8000-000000000002";
const slot={id:homeId,date:"2026-12-13",time:"23:55",endDate:"2026-12-14",endTime:"00:30",title:"夜の <test>",memberId:"member1",published:true,scheduleSource:"member"};
const regular={...slot,scheduleSource:"recurring",recurrenceKey:ruleId+":2026-12-13",recurrenceAuthorityEpoch:2};
async function homeFixture({screen="home",params=new URLSearchParams(),rows=[slot],active="",url="",history=[],epoch=2,flags={},denied=false,failed=false,exceptionFailure=false}={}){
 const savedFetch=globalThis.fetch,savedClock=Date.now,calls=[];
 const DB={prepare(sql){return {
  bind(...args){this.args=args;return this},
  async first(){
   if(sql.includes("FROM accounts a"))return denied?null:{id:"account1"};
   return {n:sql.includes("direct_messages")?2:0,total:0};
  },
  async all(){
   let results=[];
   if(sql.includes("SELECT r.* FROM streaming_recurring_rules"))results=[{rule_id:ruleId,member_id:"member1",revision:2,weekdays_mask:65,start_time:"23:50",duration_minutes:40,title:"定時 <test>",enabled:1,valid_from:"2026-12-01",valid_until:null}];
   if(exceptionFailure&&sql.includes("SELECT e.* FROM streaming_recurring_exceptions"))throw Error("exception fixture unavailable");
   if(sql.includes("SELECT e.* FROM streaming_recurring_exceptions"))results=[{rule_id:ruleId,occurrence_date:"2026-12-20",revision:1,skipped:1}];
   if(sql.includes("AS ruleId"))results=[{ruleId,memberId:"member1",epoch}];
   if(sql.startsWith("SELECT h.schedule_id")){
    if(failed)throw Error("offline");
    assert.equal(this.args[0],"member1");
    if(active)results=[{schedule_id:active,revision:2,state:"started",recorded_at:homeNow-100,expires_at:homeNow+60000}];
   }
   if(sql.startsWith("SELECT DISTINCT schedule_id")){
    assert.equal(this.args[0],"member1");
    results=history.map(schedule_id=>({schedule_id}));
   }
   if(sql.includes("JOIN streaming_session_urls")&&url)results=[{revision:1,url}];
   return {results};
  }
 }}};
 try{
  Date.now=()=>homeNow;
  globalThis.fetch=async url=>{
   const path=new URL(url).pathname;
   if(path.endsWith("/git/ref/heads/main"))return Response.json({object:{sha:"a".repeat(40)}});
   if(path.includes("/git/commits/"))return Response.json({tree:{sha:"b".repeat(40)}});
   const name=new URL(url).pathname.split("/").pop();
   calls.push(name);
   const values=name==="talents.json"?[{id:"member1",published:true,name:"テスト <A>"}]:rows;
   return Response.json({sha:"c".repeat(40),encoding:"base64",content:Buffer.from(JSON.stringify(values)).toString("base64")});
  };
  const gateway={...env,DB,PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"fixture",PORTAL_STREAMING_RECURRING_ENABLED:"true",POPPOO_STREAMING_SESSION_ENABLED:"true",...flags},account={id:"account1",member_id:"member1",role:"member"};
  if(screen==="schedule")return await (await schedulePage(gateway,account,false,params)).text();
  if(screen==="recurring")return await (await recurringSchedulePage(gateway,account)).text();
  const result=await memberDashboard(gateway,account);
  assert.deepEqual(calls,["talents.json","schedule.json"]);
  return await result.text();
 }finally{globalThis.fetch=savedFetch;Date.now=savedClock}
}
test("home shows JST overnight slot, direct controls, CSRF, unread messages and quick settings",async()=>{
 const html=await homeFixture();
 assert.match(html,/テスト &lt;A&gt;さん/);
 assert.match(html,/配信予定時間内/);
 assert.match(html,/夜の &lt;test&gt;/);
 assert.match(html,/未読の個別メッセージ<\/span><strong>2件/);
 assert.ok(html.includes('href="/messages?view=unread#mx-message-thread"'));
 assert.match(html,/action="\/schedule\/live\/start"><input type="hidden" name="csrf"/);
 for(const token of ['href="/schedule#mx-schedule-new"','href="/schedule/recurring"','name="returnTo" value="home"','data-mx-quick-id="messages"','data-mx-quick-settings'])assert.ok(html.includes(token),token);
 assert.doesNotMatch(html,/Now Streaming|REALITYで視聴する/);
});
test("home respects recurring authority, JST start boundary and completed occurrences",async()=>{
 assert.match(await homeFixture({rows:[regular]}),/action="\/schedule\/live\/start"/);
 for(const spec of [{rows:[regular],epoch:3},{history:[homeId]},{rows:[{...slot,cancelled:true}]},{rows:[{...regular,recurrenceCancelled:true}]},{rows:[{...slot,memberId:"other"}]},{rows:[{...slot,endTime:"00:05"}]}]){
  assert.doesNotMatch(await homeFixture(spec),/夜の|action="\/schedule\/live\/start"/);
 }
 const future={...slot,date:"2026-12-14",time:"01:05",endTime:"01:30"};
 assert.match(await homeFixture({rows:[future]}),/action="\/schedule\/live\/start"/);
 for(const rows of [[{...future,time:"01:06"}],[{...future,endTime:""}],[{...slot,memberId:"other",memberIds:["other","member1"]}],[slot,slot]]){
  const html=await homeFixture({rows});
  assert.match(html,/夜の/);
  assert.doesNotMatch(html,/action="\/schedule\/live\/start"/);
 }
});
test("only an active self report with a validated viewer URL gets a watch link",async()=>{
 for(const url of ["","   ","https://example.org/viewer/123","https://reality.app/viewer/123?ref=gone"]){
  const html=await homeFixture({active:homeId,url});
  assert.match(html,/Now Streaming/);
  assert.match(html,/name="confirm" value="yes" required/);
  for(const action of ["extend","end","url"])assert.ok(html.includes('action="/schedule/live/'+action+'"'));
  assert.doesNotMatch(html,/<form method="post" action="\/schedule\/live\/(start|adhoc)"|ref=gone/);
  if(url.includes("reality.app"))assert.match(html,/href="https:\/\/reality.app\/viewer\/123"/);
  else assert.doesNotMatch(html,/REALITYで視聴する/);
 }
 const adhoc=await homeFixture({rows:[],active:"adhoc-"+homeId});
 assert.match(adhoc,/ゲリラ配信<\/h3>/);
 assert.match(adhoc,/Now Streaming/);
});
test("home fails closed for stale sessions, missing authority and disabled features",async()=>{
 for(const spec of [{failed:true},{active:homeId,rows:[]},{denied:true},{flags:{POPPOO_STREAMING_SESSION_ENABLED:"false"}},{flags:{PORTAL_STREAMING_RECURRING_ENABLED:"false"}}]){
  const html=await homeFixture(spec);
  assert.doesNotMatch(html,/<form method="post" action="\/schedule\/live\/|Now Streaming/);
  if(spec.denied||spec.flags?.PORTAL_STREAMING_RECURRING_ENABLED)assert.doesNotMatch(html,/href="\/schedule\/recurring"/);
 }
});
test("live form return paths are limited to home and schedule",()=>{
 for(const value of ["home","schedule","https://example.org/",""]){
  const res=streamingReturn(new URLSearchParams({returnTo:value}));
  assert.equal(res.status,303);
  assert.equal(res.headers.get("Location"),value==="home"?"/#live-control":"/schedule#live-control");
 }
});
const nextRegular={...regular,date:"2026-12-14",time:"00:25",endDate:"2026-12-14",endTime:"01:30",title:"定時の次枠",recurrenceKey:ruleId+":2026-12-14"};
const nextSolo={...slot,id:"aaab0000-aaaa-4000-8000-000000000003",date:"2026-12-14",time:"16:00",endDate:"2026-12-14",endTime:"17:20",platform:"REALITY",title:"夕方の配信"};
test("single stream end is derived from the submitted JST date and duration only",()=>{
 const item={date:"2026-12-31",time:"23:50"};
 assert.ok(applySoloDuration(item,new URLSearchParams("duration=35&endTime=19:10")));
 assert.equal(item.endDate,"2027-01-01");assert.equal(item.endTime,"00:25");
 assert.equal(soloDuration(item),35);
 for(const d of ["0","-2","1441","1.5","1&duration=50"])assert.equal(applySoloDuration(item,new URLSearchParams("duration="+d)),false);
 assert.ok(applySoloDuration(item,new URLSearchParams("duration=")));assert.equal(item.endDate,undefined);
 assert.ok(applySoloDuration(item,new URLSearchParams()));assert.equal(item.endTime,undefined);
});
test("schedule combines recurring, manual and read-only events once, with guarded actions",async()=>{
 const collab={...nextSolo,id:"other",title:"共同枠",memberId:"other",memberIds:["other","member1"],time:"13:00"};
 const rows=[nextSolo,collab,nextRegular,{...slot,id:"cancelled",cancelled:true,title:"中止済み"}];
 const html=await homeFixture({screen:"schedule",rows});
 const list=html.split('id="mx-schedule-list"')[1].split('id="mx-schedule-new"')[0];
 assert.equal(list.split("<h3>定時の次枠</h3>").length,2);
 assert.ok(list.indexOf("定時の次枠")<list.indexOf("共同枠")&&list.indexOf("共同枠")<list.indexOf("夕方の配信"));
 assert.doesNotMatch(list,/中止済み/);
 assert.match(list,/コラボ<\/span> REALITY · 閲覧のみ/);
 assert.equal(list.split('action="/schedule/delete"').length,2);
 assert.match(list,/name="duration"[^>]+value="80"/);
 for(const path of ["live/start","recurring/occurrence","save","delete","collab"])assert.ok(html.includes('action="/schedule/'+path+'"><input type="hidden" name="csrf"'),path);
 assert.match(html,/href="\/schedule\/recurring"/);
 assert.match(html,/name="confirm" value="yes" required/);
 const copy=await homeFixture({screen:"schedule",rows,params:new URLSearchParams({template:nextSolo.id})});
 assert.match(copy,/name="templateConfirm" value="yes" required/);
});
test("schedule shares the same recurring eligibility and session history as member home",async()=>{
 for(const spec of [{history:[homeId]},{denied:true},{failed:true},{epoch:3}]){
  const html=await homeFixture({screen:"schedule",rows:[nextRegular],...spec});
  assert.doesNotMatch(html,/<form method="post" action="\/schedule\/live\/start"/);
  if(spec.denied)assert.doesNotMatch(html,/href="\/schedule\/recurring"|action="\/schedule\/recurring\/occurrence"/);
 }
 const running=await homeFixture({screen:"schedule",rows:[nextRegular],active:homeId,url:"https://reality.app/viewer/123"});
 assert.match(running,/href="https:\/\/reality.app\/viewer\/123"/);
 assert.doesNotMatch(running,/action="\/schedule\/recurring\/occurrence"/);
});
test("recurring rules distinguish publication mode, exceptions, overnight ranges and revisions",async()=>{
 const html=await homeFixture({screen:"recurring"});
 assert.match(html,/自動公開は停止中/);
 assert.match(html,/23:50 〜 翌日 00:30/);
 assert.match(html,/定時 &lt;test&gt;/);
 assert.match(html,/2026-12-20 \/ 除外中/);
 assert.match(html,/name="exception_action" value="restore"/);
 for(const action of ["save","exception"])assert.ok(html.includes('action="/schedule/recurring/'+action+'"><input type="hidden" name="csrf"'));
 const on=await homeFixture({screen:"recurring",flags:{POPPOO_STREAMING_AUTO_PUBLICATION_ENABLED:"true"}});
 assert.match(on,/自動公開は有効/);
});
const pfSession={id:"account1",member_id:"member1",role:"member"};
const pfMember={id:"member1",published:true,profileFormat:2,name:"配信者 <test>",iconImage:"assets/images/talents/icon.png",avatarImages:["assets/images/talents/dress.webp"],bio:"公開中の自己紹介",voiceIntro:"intro",links:[{label:"SNS",url:"https://example.org/"}]};
async function profileFixture({state="returned",retry="",stale=false,legacy=false,patch={bio:"修正版 <test>"},screen="profile",old=[],media=[],selected=""}={}){
 const row={id:homeId,status:state,base_revision:stale?"0".repeat(64):await profileRevisionV4(pfMember),patch_json:JSON.stringify(patch),review_note:"コメント <script>",updated_at:"2026-12-14 02:00:00"};
 const DB={prepare(sql){return {
  bind(...args){this.args=args;return this},
  async first(){
   if(sql.includes("FROM accounts"))return pfSession;
   assert.match(sql,/FROM profile_requests WHERE account_id=/);
   assert.deepEqual(this.args,["account1"]);
   return ["draft","pending"].includes(state)?row:null;
  },
  async all(){
   assert.equal(this.args[0],"account1");
   if(sql.includes("FROM avatar_requests"))return {results:old};
   if(sql.includes("FROM publication_jobs"))return {results:[]};
   if(sql.includes("FROM media_requests"))return {results:media};
   assert.match(sql,/FROM profile_requests WHERE account_id=/);
   return {results:state?[row]:[]};
  }
 }}};
 const gateway={...env,DB,PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"fixture",PORTAL_MEDIA_INTAKE_ENABLED:legacy?"false":"true",PORTAL_MEDIA_PUBLICATION_ENABLED:"true",MEDIA_KV:{put(){},get(){},delete(){}}};
 const helpers={page:memberSectionPage(gateway,screen==="ledger"?"history":"media"),json,esc,mediaGit:{},publishedMembers:async()=>[pfMember],readSession:async()=>pfSession};
 if(screen==="media"){
  const url=new URL("https://portal.invalid/media?slot="+encodeURIComponent(selected));
  return (await handleMediaIntake(new Request(url),gateway,url,pfSession,helpers)).text();
 }
 if(screen==="ledger")return (await mediaCenterPage(gateway,pfSession,new URL("https://portal.invalid/media-center"),helpers)).text();
 const savedFetch=globalThis.fetch;
 try{
  globalThis.fetch=async()=>Response.json({sha:"a".repeat(40),encoding:"base64",content:Buffer.from(JSON.stringify([pfMember])).toString("base64")});
  return (await (screen==="avatars"?avatarPage(gateway,pfSession):profilePage(gateway,pfSession,"",200,retry))).text();
 }finally{globalThis.fetch=savedFetch}
}
const pfUpload={id:homeId,slot:"icon",revision:3,state:"submitted",kind:"icon",size_bytes:2048,expires_at:2200000000,storage:"temporary",updated_at:1800000000,released_at:null};
test("editor groups retain every editable field, version, preview and review protections",async()=>{
 const html=await profileFixture({state:"draft"});
 for(const [key] of profileEditableFields(pfMember))assert.equal(html.split('name="'+key+'"').length,2,key);
 for(const key of ["csrf","revision","request_id","draft_version","lookbook_revision","work_revision","links_edit","reality_membership_url","lookbook_title_0"])assert.ok(html.includes('name="'+key+'"'),key);
 assert.match(html,/action="\/profile\/save" id="pf-form"><input type="hidden" name="csrf"/);
 assert.match(html,/修正版 &lt;test&gt;/);
 assert.match(html,/href="\/profile\/preview\?id=/);
 assert.match(html,/href="\/media"/);
 for(const spec of [{state:"pending"},{state:"draft",stale:true}]){
  const blocked=await profileFixture(spec);
  assert.doesNotMatch(blocked,/action="\/profile\/save"/);
  assert.match(blocked,/action="\/profile\/withdraw"/);
 }
});
test("returned edits require explicit owned, current and compatible content, and a fresh request",async()=>{
 const current=await profileFixture({retry:homeId});
 assert.match(current,/name="request_id" value=""/);
 assert.match(current,/name="bio"[^>]*>修正版 &lt;test&gt;<\/textarea>/);
 assert.match(current,/コメント &lt;script&gt;/);
 for(const spec of [{retry:""},{retry:ruleId},{stale:true},{patch:{bio:"修正版",lookbook:{base:"old"}}},{patch:{bio:"修正版",roles:["admin"]}}]){
  const html=await profileFixture({retry:homeId,...spec});
  assert.match(html,/name="bio"[^>]*>公開中の自己紹介<\/textarea>/);
 }
});
test("media preview, slot selection and submission use current eligibility and ownership",async()=>{
 const html=await profileFixture({screen:"media",media:[pfUpload],old:[{slot:"avatar1"}],selected:"header"});
 assert.match(html,/option value="header" selected/);
 assert.match(html,/option value="avatar2"/);
 assert.doesNotMatch(html,/option value="(icon|avatar1|avatar3)"/);
 assert.match(html,/data-media-intake="true"><input type="hidden" name="csrf"/);
 for(const item of ["data-compress","data-local-preview",'name="rights" value="yes" required','action="/media/withdraw"','name="revision" value="3"','/avatars?legacy=1#pf-legacy','/media/image?id='])assert.ok(html.includes(item),item);
 const closed=await profileFixture({screen:"media",media:[{...pfUpload,state:"rejected"}]});
 assert.doesNotMatch(closed,/src="\/media\/image\?id=/);
 assert.match(closed,/同じ枠で再申請/);
});
test("legacy withdrawal and fallback uploads are retained and member ledger has no admin links",async()=>{
 const old=await profileFixture({screen:"avatars",old:[{slot:"icon",id:homeId}]});
 assert.match(old,/action="\/avatars\/withdraw"/);
 assert.doesNotMatch(old,/action="\/avatars\/upload"/);
 assert.match(await profileFixture({screen:"avatars",legacy:true}),/action="\/avatars\/upload"/);
 const ledger=await profileFixture({screen:"ledger",media:[pfUpload]});
 assert.match(ledger,/状態履歴/);
 assert.doesNotMatch(ledger,/href="\/admin|<table/);
});
// Exercise member ownership, pagination and revision checks against SQLite, offline.
function taskFixture(){
 const sql=new DatabaseSync(":memory:");
 sql.exec(`
 CREATE TABLE accounts(id TEXT,role TEXT,status TEXT,member_id TEXT);
 INSERT INTO accounts VALUES('account1','member','active','member1');
 CREATE TABLE profile_requests(account_id TEXT,status TEXT);
 CREATE TABLE member_activity(id TEXT,account_id TEXT,kind TEXT,event_date TEXT,title TEXT,description TEXT);
 CREATE TABLE member_applications(id TEXT,account_id TEXT,kind TEXT,body TEXT,status TEXT,review_note TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE collab_publication_jobs(request_id TEXT,state TEXT);
 CREATE TABLE event_masters(id TEXT,event_key TEXT,title TEXT,kind TEXT,organizer TEXT,starts_at TEXT,ends_at TEXT,url TEXT,revision INTEGER,merged_into TEXT);
 CREATE TABLE participation_events(id TEXT,account_id TEXT,member_id TEXT,master_id TEXT,payload TEXT,state TEXT,note TEXT,revision INTEGER,was_public INTEGER,remove_requested INTEGER,commit_sha TEXT,actor_id TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE event_master_jobs(id TEXT,state TEXT,commit_sha TEXT,created_at TEXT);
 `);
 const db={prepare(query){
  const statement=sql.prepare(query);
  return {args:[],bind(...args){this.args=args;return this},async all(){return {success:true,results:statement.all(...this.args)}},async first(){return statement.get(...this.args)||null}};
 }};
 const gateway={...env,DB:db,PORTAL_MEMBER_SUPPORT_ENABLED:"true",PORTAL_ACTIVITY_EXPORT_ENABLED:"true",PORTAL_EXTENDED_EXPORT_ENABLED:"true"};
 const call=async(screen,query="",admin=false)=>{
  const saved=globalThis.fetch;
  globalThis.fetch=async()=>Response.json([{...pfMember,birthday:"1月1日"}]);
  const url=new URL("https://portal.invalid/"+screen+"?"+query);
  try{
   if(screen==="activity")return await activityPage(gateway,pfSession,url.searchParams);
   if(screen==="applications")return await applicationsPage(db,pfSession,url.searchParams);
   return await eventsPage(gateway,pfSession,admin,url);
  }finally{globalThis.fetch=saved}
 };
 const html=async(...args)=>(await call(...args)).text();
 const record=sql.prepare("INSERT INTO member_activity VALUES(?,?,?,?,?,?)");
 record.run(homeId,"account1","anniversary","2026-12-01","記念日 <test>","自分用のメモ");
 record.run(ruleId,"outside","activity","2026-12-13","別の所有者","");
 const request=sql.prepare("INSERT INTO member_applications(id,account_id,kind,body,status,review_note) VALUES(?,?,?,?,?,?)");
 request.run(homeId,"account1","pause","修正前 <test>","returned","期間を確認 <test>");
 request.run(ruleId,"outside","resume","別の所有者","returned","");
 const event=(id,title,start,end)=>({id,title,kind:"app",organizer:"REALITY",style:"normal",start,end,url:"",goal:"目標",message:"参加します",result:""});
 const ended=event(homeId,"終了した企画","2020-12-01T00:00:00.000Z","2020-12-07T00:00:00.000Z");
 const current=event(ruleId,"開催中 <test>","2020-12-01T00:00:00.000Z","2099-12-07T00:00:00.000Z");
 const next=event("ccc00000-0000-4000-8000-000000000003","次のイベント","2099-11-01T00:00:00.000Z","2099-12-07T00:00:00.000Z");
 for(const e of [ended,current,next])sql.prepare("INSERT INTO event_masters VALUES(?,?,?,?,?,?,?,?,1,NULL)").run(e.id,eventMasterKey(e),e.title,e.kind,e.organizer,e.start,e.end,e.url);
 const insert=sql.prepare("INSERT INTO participation_events(id,account_id,member_id,master_id,payload,state,note,revision,was_public,remove_requested) VALUES(?,?,?,?,?,?,?,2,0,0)");
 insert.run(homeId,"account1","member1",homeId,JSON.stringify(ended),"returned","結果を確認");
 insert.run(ruleId,"account1","member1",ruleId,JSON.stringify(current),"pending","");
 insert.run("outside","outside","outside",null,JSON.stringify({...current,title:"別の所有者"}),"returned","");
 return {sql,html,call,gateway,record,request,next};
}
test("event catalogue deduplicates registration, maintains master revisions and leaves admin actions separate",async()=>{
 const {sql,html,next}=taskFixture();
 try{
  const screen=await html("events","master="+ruleId);
  assert.match(screen,/参加登録済み/);
  assert.match(screen,/開催中 &lt;test&gt;/);
  assert.doesNotMatch(screen,/別の所有者|結果を確認|action="\/admin\/events|既存イベントへの参加登録/);
  const join=await html("events","master="+next.id);
  assert.match(join,/既存イベントへの参加登録/);
  assert.ok(join.includes('name="masterId" value="'+next.id+'"'));
  assert.match(join,/name="masterRevision" value="1"/);
  assert.match(join,/action="\/events\/save" enctype="multipart\/form-data"><input type="hidden" name="csrf"/);
  assert.doesNotMatch(await html("events","master="+homeId),/既存イベントへの参加登録/);
  const admin=await html("events","",true);
  assert.match(admin,/action="\/admin\/events\/publish"/);
  assert.doesNotMatch(admin,/action="\/events\/save"/);
 }finally{sql.close()}
});
test("ended results persist with a revision guard and return to the exact member card",async()=>{
 const {sql,html,gateway}=taskFixture();
 try{
  const returned=await html("events","status=returned");
  assert.match(returned,/差し戻しを修正/);
  assert.doesNotMatch(returned,/別の所有者|開催中 &lt;test&gt;/);
  const history=await html("events","history=1");
  assert.ok(history.indexOf('name="result"')>=0&&history.indexOf('name="result"')<history.indexOf('name="style"'));
  const form=new URLSearchParams({id:homeId,revision:"2",masterId:homeId,masterRevision:"1",style:"normal",visibility:"public",goal:"達成",message:"参加しました",result:"完走"});
  const save=()=>saveEvent(gateway,pfSession,form,"/events/save");
  const result=await save();
  assert.equal(result.status,303);
  assert.equal(result.headers.get("Location"),"/events?history=1#event-"+homeId);
  assert.match(await html("events","history=1"),/結果登録済み/);
  assert.equal((await save()).status,409);
  sql.exec("UPDATE participation_events SET state='publishing'");
  assert.doesNotMatch(await html("events","history=1"),/action="\/events\/(save|withdraw)"/);
 }finally{sql.close()}
});
test("activity publication stays explicit and private memos are excluded from anniversaries",async()=>{
 const {sql,html,record,call}=taskFixture();
 try{
  const screen=await html("activity","kind=anniversary");
  assert.match(screen,/詳細メモは非公開/);
  assert.match(screen,/name="version" value="[a-f0-9]{64}"/);
  assert.match(screen,/name="confirm" value="yes" required/);
  assert.doesNotMatch(screen,/別の所有者/);
  assert.equal((await call("activity","kind=other")).status,400);
  assert.equal((await call("activity","offset=50&offset=0")).status,400);
  for(let i=0;i<110;i++)record.run("record"+i,"account1","activity","2026-12-12","配信"+i,"");
  assert.match(await html("activity"),/次の25件/);
  assert.match(await html("activity","offset=100"),/記念日 &lt;test&gt;/);
  sql.exec("INSERT INTO profile_requests VALUES('account1','draft')");
  assert.doesNotMatch(await html("activity"),/action="\/activity\/publish"/);
  assert.match(await html("activity"),/action="\/activity\/save"/);
 }finally{sql.close()}
});
test("application retries are owner scoped, collab-aware and blocked at the pending cap",async()=>{
 const {sql,html,request,call}=taskFixture();
 try{
  const retry=await html("applications","retry="+homeId);
  assert.match(retry,/value="pause" selected/);
  assert.match(retry,/required>修正前 &lt;test&gt;<\/textarea>/);
  assert.doesNotMatch(await html("applications","retry="+ruleId),/別の所有者|value="resume" selected/);
  assert.equal((await call("applications","retry="+homeId+"&retry="+ruleId)).status,400);
  request.run(ruleId,"account1","other",COLLAB_PREFIX+"共同企画","returned","");
  assert.match(await html("applications","kind=collab"),/href="\/schedule#sc-collab"/);
  assert.doesNotMatch(await html("applications","retry="+ruleId),/required>\[POPP/);
  for(let i=0;i<10;i++)request.run("pending"+i,"account1","resume","復帰","pending","");
  sql.exec("INSERT INTO collab_publication_jobs VALUES('pending1','processing')");
  const full=await html("applications");
  assert.match(full,/上限の10件/);
  assert.doesNotMatch(full,/action="\/applications\/submit"/);
  assert.equal(full.split('action="/applications/withdraw"').length-1,9);
 }finally{sql.close()}
});
const live=streamingControlContent({active:{scheduleId:"demo",revision:3,expiresAt:1800000000000},requestId:()=>"fixture",revision:"demo",viewing:{url:"",revision:0}});
test("LIVE controls keep their independent protected actions",async()=>{
 const html=await page("schedule","",200,live).text();
 for(const action of ["extend","end","url"]){
  assert.ok(html.includes('action="/schedule/live/'+action+'"><input type="hidden" name="csrf"'));
 }
 assert.match(html,/name="confirm" value="yes" required/);
 assert.doesNotMatch(html,/href=""/);
});
const switchEnv={...env,PORTAL_MANAGEMENT_ENABLED:"true",PORTAL_ORGANIZATION_ENABLED:"true",PORTAL_STAFF_ENABLED:"true",PORTAL_ACCOUNT_LINK_ENABLED:"true",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"true"};
function dbFor(role,staff,manager,linked){
 return {prepare(sql){
  return {bind(...args){return {async first(){
   if(sql.includes("FROM sessions s"))return role?{id:"fixture",role,member_id:"private"}:null;
   assert.deepEqual(args,["fixture"]);
   if(sql.includes("organization_active_staff"))return staff?{name:"private"}:null;
   if(sql.includes("management_active_staff"))return manager?{account_id:"fixture"}:null;
   if(sql.includes("account_links_active"))return linked?{id:"private"}:null;
   if(sql.includes("FROM accounts WHERE id=? AND password_hash=")&&sql.includes("linked-secondary-disabled-v1"))return null;
   throw Error("Unexpected test query");
  }}}};
 }};
}
function menuRequest(DB,options={}){
 return handleRequest(new Request("https://portal.invalid/portals?view=switcher",{headers:{Cookie:"__Host-poppoo_session="+"a".repeat(64)}}),{...switchEnv,...options,DB});
}
test("chooser matches full portal list for all 16 role combinations, without account fields",async()=>{
 for(const role of ["member","admin"])for(let mask=0;mask<8;mask++){
  const DB=dbFor(role,mask&1,mask&2,mask&4);
  const response=await menuRequest(DB);
  assert.equal(response.status,200);
  assert.equal(response.headers.get("cache-control"),"no-store");
  const {items}=await response.json();
  const expected=[role==="member"?"/":"/admin"];
  if(mask&1)expected.push("/staff");
  if(mask&2)expected.push("/manager");
  if(mask&4)expected.push("/account/integration");
  assert.deepEqual(items.map(x=>x.href),expected);
  const compatibility=await (await mxPortalsPage({...switchEnv,DB},{role,id:"fixture"})).text();
  for(const {href,label} of items){
   assert.ok(compatibility.includes('href="'+href+'"><strong>'+label+'</strong>'));
  }
  assert.doesNotMatch(JSON.stringify(items),/fixture|private|\/account\/switch/);
 }
});
test("disabled features and expired sessions cannot obtain optional destinations",async()=>{
 const DB=dbFor("member",true,true,true);
 const response=await menuRequest(DB,{PORTAL_MANAGEMENT_ENABLED:"false",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"false"});
 assert.deepEqual((await response.json()).items.map(x=>x.href),["/"]);
 assert.equal((await menuRequest(dbFor(null))).status,303);
 assert.equal((await menuRequest(dbFor("other"))).status,403);
});
// Final release candidate: verify direct destinations while keeping legacy bookmarks compatible.
test("8-A direct navigation retains daily destinations and removes redundant sidebar hubs",async()=>{
 for(const [context,mode,id,url,legacy] of [
  ["member","schedule","activity","/schedule","/member/activity"],
  ["member","messages","contact","/messages","/member/contact"],
  ["member","profile","profile","/profile","/member/profile"],
  ["admin","reviews","review","/admin/reviews","/admin/hub/review"],
  ["admin","adminAccounts","people","/admin/accounts","/admin/hub/people"],
  ["admin","operations","work","/admin/operations","/admin/hub/work"],
  ["staff","staffOrganization","people","/staff/organization","/staff/hub/people"]
 ]){
  const html=await page(mode,"",200,"",context==="admin"?"admin":"member").text();
  const attr=context==="member"?"mx":"ox";
  assert.ok(html.includes('data-'+attr+'-tab="'+id+'" href="'+url+'" class="is-active" aria-current="page"'),mode);
  const sidebar=html.match(/<aside\b[^>]*class="[^"]*portal-sidebar[^"]*"[^>]*>[\s\S]*?<\/aside>/)?.[0];
  assert.ok(sidebar,mode+" sidebar");
  assert.ok(sidebar.includes('<a href="'+url+'"'),mode+" direct sidebar");
  assert.ok(!sidebar.includes('<a href="'+legacy+'"'),mode+" redundant sidebar");

  assert.ok(html.includes('class="mx-portal-link" href="/portals"'));
  assert.equal((html.match(/class="is-active" aria-current="page"/g)||[]).length,1);
 }
});
test("switch script is scoped to authenticated layouts and respects nonce policy",async()=>{
 for(const surface of surfaces){
  const response=fixture(surface),html=await response.text();
  const nonce=html.match(/<script nonce="([^"]+)">/)[1];
  assert.ok(response.headers.get("Content-Security-Policy").includes("script-src 'nonce-"+nonce+"'"));
  assert.ok(html.includes('nonce="'+nonce+'">'+REBORN_SWITCH_SCRIPT+'</script>'));
 }
 assert.ok(!(await page("login").text()).includes(REBORN_SWITCH_SCRIPT));
});
test("switcher only fetches on open, ignores stale replies and recovers from failure",async()=>{
 const handlers={},root={open:false,addEventListener:(type,fn)=>handlers[type]=fn,querySelector:s=>elements[s]};
 const elements={summary:{focus(){root.focused=true}},"[data-rb-links]":{replaceChildren(...links){this.links=links}},"[role=status]":{}};
 const doc={querySelector:s=>s===".portal-brand"?{getAttribute:()=>"/"}:root,createElement:()=>({}),addEventListener(){}};
 const win={addEventListener(){}};
 let calls=0,reply;
 const fetchMock=async url=>{assert.equal(url,"/portals?view=switcher");calls++;return reply};
 new Function("document","window","fetch",REBORN_SWITCH_SCRIPT)(doc,win,fetchMock);
 assert.equal(calls,0);
 root.open=true;
 let release;
 reply=new Promise(done=>release=done);
 const first=handlers.toggle();
 root.open=false;await handlers.toggle();
 root.open=true;
 reply=await menuRequest(dbFor("member",true,false,false));
 await handlers.toggle();
 release(await menuRequest(dbFor("admin",true,true,true)));
 await first;
 const list=elements["[data-rb-links]"];
 assert.deepEqual(list.links.map(x=>x.href),["/","/staff"]);
 handlers.keydown({key:"Escape",preventDefault(){}});
 assert.ok(root.focused&&!root.open);
 assert.equal(list.links.length,0);
 for(const failure of [new Response("",{status:503}),Response.json({items:[{label:"other",href:"https://example.invalid"}]})]){
  reply=failure;root.open=true;await handlers.toggle();
  assert.equal(list.links.length,0);
  assert.match(elements["[role=status]"].textContent,/ポータル一覧/);
 }
});
const components=cards+
 '<form method="post" action="/profile/save"><fieldset><legend>プロフィール</legend>'+
 '<label>活動名<input required name="name"></label><label><input type="checkbox">確認しました</label>'+
 '<button disabled>保存</button></fieldset></form>'+
 '<details data-rb-preview><summary>変更内容を見る</summary><p>自己紹介の変更</p></details>'+
 '<details><summary>編集</summary><textarea></textarea></details>'+
 '<table><thead><tr><th>月</th><th>活動記録</th><th>活動日数</th></tr></thead><tbody><tr><td>12月</td><td>15</td><td>8</td></tr></tbody></table>';
test("component styles are scoped, disclosures keep native content, alerts preserve escaping",async()=>{
 for(const [,mode,role] of surfaces){
  const response=page(mode,"名前を確認 <test>",400,components,role);
  const html=await response.text();
  assert.match(html,/role="alert">名前を確認 &lt;test&gt;/);
  assert.match(html,/aria-describedby="portal-feedback"/);
  assert.match(html,/data-rb-preview><summary>変更内容を見る<\/summary><p>自己紹介の変更/);
  assert.match(html,/panel\.showModal/);
  assert.match(html,/action="\/profile\/save"><input type="hidden" name="csrf"/);
  for(const [,nonce] of html.matchAll(/<script nonce="([^"]+)"/g))
   assert.ok(response.headers.get("Content-Security-Policy").includes("'nonce-"+nonce+"'"));
 }
 assert.doesNotMatch(await page("login").text(),/rb-dialog/);
 assert.doesNotMatch(await fixture(surfaces[1]).text(),/panel\.showModal/);
});
test("theme preference is applied before content and only inside signed-in portals",async()=>{
 for(const surface of surfaces){
  const html=await fixture(surface).text();
  assert.equal((html.match(/<select data-rb-choice>/g)||[]).length,2);
  assert.ok(html.split("</head>")[0].includes("poppoo.portal.theme.v1"));
 }
 assert.doesNotMatch(await page("login").text(),/data-rb-choice|poppoo.portal.theme/);
});
test("theme survives invalid preferences, OS changes, cross-tab updates and unavailable storage",async()=>{
 const html=await fixture(surfaces[0]).text();
 const js=html.match(/<script nonce="[^"]+">([\s\S]+?)<\/script>/)[1];
 const root={dataset:{}},events={},meta={content:"#075ed6"},selectors=[];
 let raw="invalid",blocked=false;
 const storage={getItem(){if(blocked)throw Error();return raw},setItem(k,v){if(blocked)throw Error();raw=v}};
 const media={matches:true,addEventListener(k,fn){events.os=fn}};
 const doc={documentElement:root,querySelector:()=>meta,querySelectorAll:()=>selectors,addEventListener(k,fn){events[k]=fn}};
 for(let i=0;i<2;i++)selectors.push({parentElement:{hidden:true},nextElementSibling:{},addEventListener(k,fn){this[k]=fn}});
 new Function("document","window","localStorage","matchMedia",js)(doc,{addEventListener(k,fn){events[k]=fn}},storage,()=>media);
 assert.equal(root.dataset.rbTheme,"dark");
 events.DOMContentLoaded();
 assert.equal(selectors[0].value,"system");
 selectors[0].value="light";selectors[0].change();
 assert.equal(raw,"light");assert.equal(selectors[1].value,"light");
 events.os();assert.equal(root.dataset.rbTheme,"light");
 raw="dark";events.storage({key:"poppoo.portal.theme.v1"});assert.equal(root.dataset.rbTheme,"dark");
 raw=null;events.storage({key:null});media.matches=false;events.os();
 assert.equal(root.dataset.rbTheme,"light");
 blocked=true;selectors[1].value="dark";selectors[1].change();
 assert.equal(root.dataset.rbTheme,"dark");assert.match(selectors[0].nextElementSibling.textContent,/保存できない/);
});
const loginModel={...switchEnv,DB:dbFor("admin",true,true,true),PORTAL_CMS_EVENTS_ENABLED:"true"};
const admin={id:"fixture",role:"admin"};
const loginRequest=cookie=>new Request("https://portal.invalid/login",{headers:{Cookie:cookie}});
test("login redesign isolates login, preserves recovery and password manager fields",async()=>{
 const html=await page("login","",200,'<a href="/account/recovery">再設定</a>').text();
 for(const s of ['class="rb-login"','action="/login"','name="csrf"','autocomplete="username"','autocomplete="current-password"','href="/account/recovery"'])assert.ok(html.includes(s),s);
 assert.doesNotMatch(await page("setup").text(),/rb-login/);
});
test("account preference persists only permitted destinations and retains CMS priority",async()=>{
 for(const [start,path] of Object.entries({staff:"/staff",manager:"/manager",integration:"/account/integration",home:"/admin"})){
  const res=await saveStart(loginModel,admin,new URLSearchParams({start}));
  assert.equal(res.status,303);
  const cookie=res.headers.get("set-cookie");
  assert.match(cookie,/Secure; HttpOnly; SameSite=Strict; Path=\//);
  if(start==="home")assert.match(cookie,/Max-Age=0/);
  const req=loginRequest(cookie.split(";")[0]);
  assert.equal(await loginDestination(loginModel,req,admin),path);
  assert.equal(await loginDestination(loginModel,req,{id:"other",role:"member"}),"/");
  assert.equal(await loginDestination({...loginModel,DB:dbFor("admin",false,false,false)},req,admin),"/admin");
  assert.equal(await loginDestination(loginModel,req,admin,"a".repeat(64)),"/admin/events/connect?challenge="+"a".repeat(64));
  if(start!=="home")assert.ok((await startForm(loginModel,admin,req,false)).includes('value="'+start+'" selected'));
 }
});
test("start setting rejects stale permissions, duplicate fields and arbitrary URLs",async()=>{
 for(const v of ["start=staff&start=manager","start=//example.invalid","start=constructor","start=/admin","start=__proto__"]){
  assert.equal((await saveStart(loginModel,admin,new URLSearchParams(v))).status,400);
 }
 const denied={...loginModel,DB:dbFor("admin",false,false,false)};
 assert.equal((await saveStart(denied,admin,new URLSearchParams("start=staff"))).status,403);
 assert.equal((await saveStart(denied,null,new URLSearchParams("start=home"))).status,403);
 assert.doesNotMatch(await startForm(loginModel,admin,loginRequest(""),true),/<form/);
});
test("initial portal POST uses the existing authenticated and CSRF protected route",async t=>{
 if(!crypto.subtle.timingSafeEqual){
  crypto.subtle.timingSafeEqual=timingSafeEqual;
  t.after(()=>{delete crypto.subtle.timingSafeEqual});
 }
 const DB={prepare(sql){
  if(sql.includes("login_limits"))return {bind:()=>({first:async()=>({attempts:1})})};
  return loginModel.DB.prepare(sql);
 }};
 const token="d".repeat(64),origin="https://portal.invalid";
 const request=csrf=>new Request(origin+"/account/start",{method:"POST",headers:{Origin:origin,Cookie:"__Host-poppoo_session="+token+"; __Host-poppoo_csrf="+token},body:new URLSearchParams({csrf,start:"manager"})});
 assert.equal((await handleRequest(request(""),{...loginModel,DB})).status,403);
 assert.equal((await handleRequest(request(token),{...loginModel,DB})).status,303);
});
test("browser bookmarks round-trip named screens without passing sensitive query values",async()=>{
 const enabledModel={...loginModel,POPPOO_LIVER_RANK_ENABLED:"true"};
 const visit=path=>handleRequest(new Request("https://portal.invalid"+path,{headers:{Accept:"text/html"}}),enabledModel);
 for(const [key,[path,role]] of Object.entries(BOOKMARKS)){
  const reply=await visit(path+"?secret=private&next=https://example.invalid");
  assert.equal(reply.status,303,path);
  const next=reply.headers.get("Location");
  assert.equal(next,"/?open="+key,path);
  const html=await (await visit(next)).text();
  assert.ok(html.includes('action="/login?open='+key+'"'),path);
  assert.ok(!html.includes("secret=private"));
  const req=new Request("https://portal.invalid/login?open="+key);
  const account={role:role==="member"?"member":"admin",id:"fixture"};
  const dest=await loginDestination(enabledModel,req,account,null);
  assert.equal(dest,key==="recurring"?"/schedule":path,key);
  const retry=await portalLogin(loginModel,new URL(req.url),"ログインを確認してください。",401).text();
  assert.ok(retry.includes('action="/login?open='+key+'"'));
 }
});
test("explicit bookmark beats saved preference but not CMS, role or entitlement checks",async()=>{
 const saved=await saveStart(loginModel,admin,new URLSearchParams("start=manager"));
 const request=query=>new Request("https://portal.invalid/login?"+query,{headers:{Cookie:saved.headers.get("Set-Cookie").split(";")[0]}});
 const dest=(query,model=loginModel)=>loginDestination(model,request(query),admin);
 assert.equal(await dest("open=reviews"),"/admin/reviews");
 assert.equal(await dest("open=profile"),"/admin");
 assert.equal(await dest("open=staffWork",{...loginModel,DB:dbFor("admin",false,true,true)}),"/admin");
 for(const q of ["open=//example.invalid","open=constructor","open=__proto__","open=staff&open=reviews","open=%2Faccount%2Fswitch"]){
  assert.equal(await dest(q),"/manager");
 }
 const cms="a".repeat(64);
 assert.equal(await loginDestination(loginModel,request("open=reviews"),admin,cms),"/admin/events/connect?challenge="+cms);
});
test("legacy chooser is only a compatibility link, not a catalogue or quick action",()=>{
 assert.equal(source.split('href="/portals"').length-1,1);
 assert.ok(!source.includes('"ポータル一覧","/portals"'));
 assert.ok(!source.includes('"/account/integration","/portals"'));
});
if(process.env.REBORN_BROWSER==="1"){
 test("responsive navigation works across both width boundaries",async()=>{
  const {chromium}=await import("playwright");
  const browser=await chromium.launch();
  try{
   // Navigate to a synthetic origin so CSP, same-origin fetch and the error
   // fallback are exercised exactly as delivered by the production renderer.
   const picker=await browser.newPage();
   let surface=surfaces[0],fail=false;
   await picker.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=="https://portal.invalid")return route.abort();
    if(url.pathname==="/portals"&&url.search==="?view=switcher"){
     if(fail)return route.fulfill({status:503,body:""});
     const menu=await menuRequest(dbFor(surface[2],true,true,true));
     return route.fulfill({contentType:"application/json",body:await menu.text()});
    }
    if(url.pathname!=="/screen")return route.abort();
    const html=fixture(surface);
    return route.fulfill({contentType:"text/html; charset=utf-8",headers:{"Content-Security-Policy":html.headers.get("content-security-policy")},body:await html.text()});
   });
   for(surface of surfaces){
    await picker.goto("https://portal.invalid/screen");
    for(const width of [320,1440]){
     await picker.setViewportSize({width,height:780});
     const summary=picker.locator(".rb-switch summary");
     await summary.click();
     const entry=picker.locator('.rb-switch a[href="/account/integration"]');
     await entry.waitFor({timeout:4000});
     assert.equal(await picker.locator('.rb-switch a[href="/portals"]').isVisible(),false);
     assert.equal(await picker.locator(".rb-switch [data-rb-links] a").count(),4);
     assert.ok(await picker.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     const rect=await entry.boundingBox();
     assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=width);
     await entry.focus();
     await picker.keyboard.press("Escape");
     assert.ok(await summary.evaluate(el=>document.activeElement===el&&!el.parentElement.open));
    }
   }
   await picker.emulateMedia({colorScheme:"light"});
   await picker.locator(".portal-desktop-menu select[data-rb-choice]").selectOption("dark");
   for(surface of surfaces){
    await picker.goto("https://portal.invalid/screen");
    assert.equal(await picker.locator("html").getAttribute("data-rb-theme"),"dark");
    assert.equal(await picker.locator("main").evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(25, 40, 59)");
    assert.equal(await picker.locator(".portal-desktop-menu select[data-rb-choice]").inputValue(),"dark");
   }
   await picker.setViewportSize({width:320,height:780});
   await picker.locator(".portal-menu-toggle summary").click();
   const theme=picker.locator(".portal-menu-toggle select[data-rb-choice]");
   await theme.selectOption("light");
   await picker.emulateMedia({colorScheme:"dark"});
   assert.equal(await picker.locator("html").getAttribute("data-rb-theme"),"light");
   await theme.selectOption("system");
   await picker.waitForSelector('html[data-rb-theme="dark"]',{timeout:3000});
   assert.ok(await picker.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await picker.emulateMedia({colorScheme:"light"});
   await picker.waitForSelector('html[data-rb-theme="light"]',{timeout:3000});
   await picker.locator(".portal-menu-toggle summary").click();
   fail=true;
   await picker.locator(".rb-switch summary").click();
   await picker.locator(".rb-switch [role=status]").filter({hasText:"取得できませんでした"}).waitFor({timeout:4000});
   assert.ok(await picker.locator('.rb-switch a[href="/portals"]').isVisible());
   assert.equal(await picker.locator(".rb-switch [data-rb-links] a").count(),0);
   await picker.close();
   const tab=await browser.newPage();
   await tab.route("**/*",r=>r.abort());
   for(const width of [320,390,720,721,1440]){
    await tab.setViewportSize({width,height:800});
    await tab.setContent(await page("login","メールアドレスまたはパスワードを確認してください。",401).text());
    assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.ok(await tab.locator('form[action="/login"] button').isVisible());
    assert.equal(await tab.locator("input[type=password]").count(),1);
   }
   for(const surface of surfaces){
    await tab.setContent(await fixture(surface).text());
    for(const width of [320,390,720,721,900,980,981,1440]){
     await tab.setViewportSize({width,height:800});
     const bottom=tab.locator(".mx-bottom-nav,.ox-bottom-nav");
     assert.equal(await bottom.isVisible(),width<=720,surface[0]+" bottom "+width);
     assert.equal(await tab.locator(".portal-desktop-menu").isVisible(),width>720);
     assert.equal(await tab.locator(".portal-menu-toggle").isVisible(),width<=720);
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),surface[0]+" "+width);
     const count=await tab.locator(".portal-grid").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
     assert.equal(count,width<=980?1:2);
     if(width<=720){
      await tab.locator(".portal-menu-toggle summary").click();
      assert.ok(await tab.locator(".portal-menu-toggle nav").isVisible());
      assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await tab.locator(".portal-menu-toggle summary").click();
     }
    }
   }
   for(const surface of surfaces){
    await tab.setContent(await fixture(surface,components).text());
    for(const width of [320,768,1440]){
     await tab.setViewportSize({width,height:720});
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     const trigger=tab.locator("[data-rb-preview] summary");
     await tab.locator('input[name="name"]').fill("編集途中");
     await trigger.focus();
     await tab.keyboard.press("Enter");
     await tab.locator("dialog[open] p").waitFor({timeout:3000});
     assert.equal(await tab.locator("dialog p").textContent(),"自己紹介の変更");
     if(width===320)await tab.keyboard.press("Escape");
     else await tab.locator("dialog button").click();
     await tab.locator("dialog").waitFor({state:"detached",timeout:3000});
     assert.ok(await trigger.evaluate(el=>document.activeElement===el));
     assert.equal(await tab.locator("[data-rb-preview] p").count(),1);
     assert.equal(await tab.locator('input[name="name"]').inputValue(),"編集途中");
     assert.ok(await tab.locator("fieldset button").isDisabled());
     assert.ok(await tab.locator("fieldset button").evaluate(el=>el.offsetHeight>=44));
    }
   }
   await tab.setViewportSize({width:320,height:640});
   const tasks=taskFixture();
   try{
    for(const [screen,query] of [["events","master="+tasks.next.id],["events","history=1"],["activity",""],["applications","retry="+homeId]]){
     await tab.setContent(await tasks.html(screen,query));
     for(const width of [320,390,720,980,981,1440]){
      await tab.setViewportSize({width,height:820});
      assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),screen+" overflow "+width);
      const panels=await tab.locator(".md-work .pf-columns>section").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
      if(query!=="history=1"){
       assert.equal(panels.length,2);
       assert.ok(width>=981?panels[1].x>=panels[0].right-1:panels[1].y>=panels[0].bottom-1,screen+" grid "+width);
      }
     }
     await tab.setViewportSize({width:320,height:780});
     if(screen==="events"){
      await tab.locator("#md-mine .md-card details summary").nth(1).click();
      if(query==="history=1"){
       await tab.locator('input[name="result"]').fill("完走");
       assert.equal(await tab.locator('input[name="result"]').inputValue(),"完走");
      }else assert.ok(await tab.locator("#md-join form").isVisible());
     }
     if(screen==="activity"){
      await tab.locator("#md-records summary").first().click();
      assert.ok(await tab.locator('#md-records input[name="title"]').isVisible());
     }
     if(screen==="applications")assert.equal(await tab.locator('[name="body"]').inputValue(),"修正前 <test>");
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),screen+" expanded overflow");
    }
   }finally{tasks.sql.close()}
   for(const screen of ["profile","media","ledger","avatars"]){
    const html=await profileFixture({screen,media:[pfUpload],legacy:screen==="avatars"});
    await tab.setContent(html);
    for(const width of [320,390,720,980,981,1440]){
     await tab.setViewportSize({width,height:820});
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),screen+" overflow "+width);
     if(["profile","media"].includes(screen)){
      const boxes=await tab.locator(".pf-columns>section").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
      assert.equal(boxes.length,2);
      assert.ok(width>=981?boxes[1].x>=boxes[0].right-1:boxes[1].y>=boxes[0].bottom-1,screen+" grid "+width);
     }
    }
    await tab.setViewportSize({width:320,height:780});
    if(screen==="profile"){
     await tab.locator('[name="bio"]').fill("保持テスト");
     for(const id of ["pf-activity","pf-links","pf-lookbook","pf-works"]){
      await tab.locator("#"+id+">summary").click();
      assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id+" overflow");
     }
     assert.equal(await tab.locator('[name="bio"]').inputValue(),"保持テスト");
     assert.ok(await tab.locator('[name="lookbook_title_0"]').isVisible());
     assert.equal(await tab.locator("#pf-form").evaluate(f=>new FormData(f).get("bio")),"保持テスト");
    }
    if(screen==="media"){
     await tab.locator('[name="rights"]').check();
     await tab.locator('a[data-pf-slot="header"]').click();
     assert.equal(await tab.locator('select[name="slot"]').inputValue(),"header");
     assert.equal(await tab.locator('[name="rights"]').isChecked(),false);
    }
   }
   for(const screen of ["schedule","recurring"]){
    await tab.setContent(await homeFixture({screen,rows:[nextRegular,nextSolo]}));
    for(const width of [320,390,720,980,981,1440]){
     await tab.setViewportSize({width,height:800});
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),screen+" overflow "+width);
     const panels=await tab.locator(".sc-grid>section").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
     assert.equal(panels.length,2);
     assert.ok(width>=981?panels[1].x>=panels[0].right-1:panels[1].y>=panels[0].bottom-1,screen+" grid "+width);
    }
    await tab.setViewportSize({width:320,height:720});
    const recurring=screen==="recurring",editor=tab.locator(recurring?"#sc-new":"#mx-schedule-new");
    if(recurring){
     assert.equal(await editor.locator('[name="weekday"]').first().evaluate(el=>el.validity.customError),true);
     await editor.locator('[name="weekday"][value="1"]').check();
     assert.equal(await editor.locator('[name="weekday"]').first().evaluate(el=>el.validity.customError),false);
    }
    await editor.locator('input[type="time"]').fill("23:50");
    await editor.locator('[name="duration"]').fill("40");
    assert.ok((await editor.locator(".sc-preview").innerText()).includes("翌日 00:30"));
    await tab.locator(".sc-card details summary").first().click();
    assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),screen+" editor overflow");
   }
   for(const spec of [{rows:[regular]},{active:homeId,url:"https://reality.app/viewer/123"}]){
    await tab.setContent(await homeFixture(spec));
    for(const width of [320,390,980,981,1440]){
     await tab.setViewportSize({width,height:800});
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"home overflow "+width);
     const stream=await tab.locator(".mh-stream").boundingBox(),side=await tab.locator(".mh-side").boundingBox();
     assert.ok(width>=981?side.x>=stream.x+stream.width-1:side.y>=stream.y+stream.height-1,"home grid "+width);
     assert.ok(await tab.locator('.mh-stream form button').first().isVisible());
    }
    await tab.locator("[data-mx-quick-settings] summary").click();
    await tab.locator('[data-mx-choice][value="account"]').check();
    await tab.locator("[data-mx-quick-save]").click();
    assert.ok(await tab.locator('[data-mx-quick-id="account"]').isVisible());
    await tab.locator("[data-mx-quick-reset]").click();
    assert.ok(await tab.locator('[data-mx-quick-id="account"]').isHidden());
   }
   await tab.setViewportSize({width:320,height:640});
   await tab.setContent(await page("schedule","",200,live).text());
   await tab.locator('form[action="/schedule/live/url"] button').evaluate(el=>el.scrollIntoView({block:"center"}));
   assert.ok(await tab.evaluate(()=>document.querySelector('form[action="/schedule/live/url"] button').getBoundingClientRect().bottom<=document.querySelector(".mx-bottom-nav").getBoundingClientRect().top));
  }finally{await browser.close()}
 });
}

function contactFixture(){
 const sql=new DatabaseSync(":memory:");
 sql.exec(`
 CREATE TABLE accounts(id TEXT,role TEXT,status TEXT,member_id TEXT);
 INSERT INTO accounts VALUES('account1','member','active','member1'),('outside','member','active','outside');
 CREATE TABLE portal_notices(id TEXT,title TEXT,body TEXT,created_at TEXT,published INTEGER);
 CREATE TABLE notice_metadata(notice_id TEXT,priority TEXT,pinned INTEGER,window_published INTEGER,starts_at INTEGER,ends_at INTEGER,revision INTEGER);
 CREATE TABLE notice_reads(notice_id TEXT,account_id TEXT,read_at TEXT);
 CREATE TABLE targeted_notices(id TEXT,title TEXT,body TEXT,created_at TEXT,published INTEGER,priority TEXT,pinned INTEGER,recipient_id TEXT,starts_at INTEGER,ends_at INTEGER,revision INTEGER);
 CREATE TABLE targeted_notice_reads(notice_id TEXT,read_at TEXT);
 CREATE TABLE direct_messages(seq INTEGER,id TEXT,member_account_id TEXT,sender_role TEXT,body TEXT,created_at TEXT,read_at TEXT);
 CREATE TABLE member_communication_seen(account_id TEXT,event_key TEXT,UNIQUE(account_id,event_key));
 INSERT INTO portal_notices VALUES
 ('normal','通常未読','通常本文','2026-12-01',1),('read','既読全体','既読本文','2026-12-01',1),('10000000-0000-4000-8000-000000000001','緊急 <test>','重要本文','2026-12-01',1),('hidden','非掲載全体','非掲載本文','2026-12-01',0);
 INSERT INTO notice_metadata VALUES ('10000000-0000-4000-8000-000000000001','urgent',1,1,NULL,NULL,1),('read','urgent',0,1,NULL,NULL,1);
 INSERT INTO notice_reads VALUES ('read','account1','2026-12-02');
 INSERT INTO targeted_notices VALUES
 ('20000000-0000-4000-8000-000000000001','本人個別','本人用本文','2026-12-01',1,'important',0,'account1',NULL,NULL,1),
 ('20000000-0000-4000-8000-000000000002','他人個別','他人用本文','2026-12-01',1,'urgent',0,'outside',NULL,NULL,1),
 ('20000000-0000-4000-8000-000000000003','掲載終了個別','終了本文','2026-12-01',1,'urgent',0,'account1',NULL,1,1);
 INSERT INTO direct_messages VALUES
 (1,'msg1','account1','admin','未読 <test>','2026-12-01',NULL),
 (2,'msg2','account1','admin','既読受信','2026-12-01','2026-12-02'),
 (3,'msg3','account1','member','本人送信','2026-12-01',NULL),
 (4,'msg4','outside','admin','他人メッセージ','2026-12-01',NULL);
 `);
 const db={prepare(query){const statement=sql.prepare(query);return {args:[],bind(...args){this.args=args;return this},async all(){return {success:true,results:statement.all(...this.args)}},async first(){return statement.get(...this.args)||null},async run(){return statement.run(...this.args)}}}};
 const session={id:"account1",role:"member",member_id:"member1"},gateway={...env,DB:db};
 const notices=(query="",enabled=true)=>noticesPage(db,session,enabled,new URLSearchParams(query));
 const messages=async(query="")=>{const saved=globalThis.fetch;globalThis.fetch=async()=>Response.json([{id:"member1",name:"Member One",published:true}]);try{return await messagesPage(gateway,session,new URL("https://portal.invalid/messages?"+query))}finally{globalThis.fetch=saved}};
 return {sql,session,gateway,notices,messages};
}
test("notice filters select owned visible unread or important notices before the limit and keep explicit read",async()=>{
 const {sql,notices}=contactFixture();
 try{
  const unread=await (await notices("view=unread")).text();
  assert.match(unread,/通常未読/);assert.match(unread,/緊急 &lt;test&gt;/);assert.match(unread,/本人個別/);
  assert.doesNotMatch(unread,/既読全体|他人個別|掲載終了個別|非掲載全体/);
  const priority=await (await notices("view=priority")).text();
  assert.match(priority,/重要本文/);assert.match(priority,/本人用本文/);assert.doesNotMatch(priority,/通常本文|既読本文|他人用本文/);
  assert.match(priority,/action="\/notices\/read"><input type="hidden" name="csrf"/);
  assert.match(priority,/action="\/notices\/target-read"><input type="hidden" name="csrf"/);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM notice_reads").get().n,1);
  assert.equal((await notices("focus=20000000-0000-4000-8000-000000000002&kind=target")).status,404);
  assert.equal((await notices("focus=10000000-0000-4000-8000-000000000001&kind=global&view=unread")).status,400);
  assert.equal((await notices("view=unread&view=all")).status,400);
  assert.equal((await notices("view=priority",false)).status,400);
  const legacy=await (await notices("view=unread",false)).text();
  assert.match(legacy,/通常未読/);assert.doesNotMatch(legacy,/本人個別|既読全体/);
 }finally{sql.close()}
});
test("unread messages show only incoming unread for the current account and preserve reply and CSRF",async()=>{
 const {sql,messages}=contactFixture();
 try{
  const html=await (await messages("view=unread")).text();
  assert.match(html,/未読 &lt;test&gt;/);assert.doesNotMatch(html,/既読受信|本人送信|他人メッセージ/);
  assert.match(html,/id="mx-message-thread"/);assert.match(html,/id="mx-message-compose"/);
  assert.match(html,/action="\/messages\/read"><input type="hidden" name="csrf"/);
  assert.match(html,/action="\/messages\/send"><input type="hidden" name="csrf"/);
  assert.doesNotMatch(html,/action="\/messages\/read-all"/);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM direct_messages WHERE read_at IS NOT NULL").get().n,1);
  assert.equal((await messages("view=unread&view=all")).status,400);
  const all=await (await messages()).text();
  assert.match(all,/既読受信/);assert.match(all,/本人送信/);assert.doesNotMatch(all,/他人メッセージ/);
 }finally{sql.close()}
});
test("notification acknowledgement does not mark a notice body read",async()=>{
 const {sql,gateway,session,notices}=contactFixture();
 try{
  const result=await communicationCenterPage(gateway,session,new URLSearchParams("view=unread"));
  assert.equal(result.status,200);
  const html=await result.text();
  assert.match(html,/notices\?focus=10000000-0000-4000-8000-000000000001&amp;kind=global#mx-notice-global-10000000-0000-4000-8000-000000000001/);
  assert.match(html,/action="\/communication-center\/read"><input type="hidden" name="csrf"/);
  assert.equal((await markCommunicationSeen(gateway,session,new URLSearchParams({key:"global:10000000-0000-4000-8000-000000000001:1"}))).status,303);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM notice_reads").get().n,1);
  assert.match(await (await notices("view=priority")).text(),/重要本文/);
 }finally{sql.close()}
});

test("admin inbox filters unread member conversations and preserves shared-read scope",async()=>{
 const {sql,gateway}=contactFixture();
 const saved=globalThis.fetch;
 try{
  const id="30000000-0000-4000-8000-000000000001";
  sql.prepare("UPDATE accounts SET id=? WHERE id='account1'").run(id);
  sql.prepare("UPDATE direct_messages SET member_account_id=? WHERE member_account_id='account1'").run(id);
  globalThis.fetch=async()=>Response.json([{id:"member1",name:"Member One",published:true}]);
  const admin={id:"admin",role:"admin"},open=q=>messagesPage(gateway,admin,new URL("https://portal.invalid/admin/messages?"+q));
  const inbox=await (await open("inbox=unread")).text();
  assert.match(inbox,/Member One/);assert.doesNotMatch(inbox,/outside/);
  const thread=await (await open("member="+id+"&view=unread&inbox=unread")).text();
  assert.match(thread,/本人送信/);assert.doesNotMatch(thread,/既読受信|他人メッセージ/);
  assert.match(thread,/action="\/admin\/messages\/read"/);
  assert.match(thread,/id="mx-message-inbox"/);
 }finally{globalThis.fetch=saved;sql.close()}
});
test("known failed message insert keeps escaped draft and the original idempotency key",async()=>{
 const {sql,gateway,session}=contactFixture();
 const saved=globalThis.fetch;
 try{
  const id="40000000-0000-4000-8000-000000000001",owner="30000000-0000-4000-8000-000000000001";
  const db={prepare(q){if(q.startsWith("INSERT INTO direct_messages"))return {bind(){return this},async all(){return {success:true,results:[]}}};return gateway.DB.prepare(q)}};
  sql.prepare("UPDATE accounts SET id=? WHERE id='account1'").run(owner);
  globalThis.fetch=async()=>Response.json([]);
  const form=new URLSearchParams({member:owner,id,body:"未送信 <test>",keepDraft:"yes"});
  const result=await mutateMessages({...gateway,DB:db},{...session,id:owner},form,"/messages/send");
  assert.equal(result.status,409);
  const html=await result.text();
  assert.match(html,/未送信 &lt;test&gt;/);
  assert.ok(html.includes('name="id" value="'+id+'"'));
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM direct_messages").get().n,4);
 }finally{globalThis.fetch=saved;sql.close()}
});

if(process.env.REBORN_BROWSER==="1"){
 test("contact screens fit all widths, and a lost response leaves the draft and idempotency key intact",async()=>{
  const {chromium}=await import("playwright"),browser=await chromium.launch();
  const fixture=contactFixture(),saved=globalThis.fetch;
  try{
   const id="30000000-0000-4000-8000-000000000001";
   fixture.sql.prepare("UPDATE accounts SET id=? WHERE id='account1'").run(id);
   fixture.sql.prepare("UPDATE direct_messages SET member_account_id=? WHERE member_account_id='account1'").run(id);
   const member={...fixture.session,id},admin={id:"admin",role:"admin"};
   globalThis.fetch=async()=>Response.json([{id:"member1",name:"Member One",published:true}]);
   const make=async(path)=>{
    const u=new URL("https://portal.invalid"+path);
    if(u.pathname==="/notices")return noticesPage(fixture.gateway.DB,member,true,u.searchParams,true);
    if(u.pathname==="/communication-center")return communicationCenterPage(fixture.gateway,member,u.searchParams);
    return messagesPage(fixture.gateway,u.pathname.startsWith("/admin/")?admin:member,u);
   };
   const tab=await browser.newPage();
   let posts=0,posted=[];
   await tab.route("https://portal.invalid/**",async route=>{
    const req=route.request(),u=new URL(req.url());
    if(req.method()==="POST"){
     posts++;posted.push(new URLSearchParams(req.postData()).get("id"));
     return route.abort("failed");
    }
    if(u.pathname.endsWith("/updates"))return route.fulfill({json:{version:"changed"}});
    const r=await make(u.pathname+u.search);
    return route.fulfill({status:r.status,contentType:"text/html; charset=utf-8",headers:{"Content-Security-Policy":r.headers.get("Content-Security-Policy")},body:await r.text()});
   });
   for(const path of ["/notices?view=priority","/communication-center?view=unread","/messages?view=unread","/admin/messages?member="+id]){
    await tab.goto("https://portal.invalid"+path);
    for(const width of [320,390,720,980,981,1440]){
     await tab.setViewportSize({width,height:800});
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+" overflow "+width);
     if(path.startsWith("/admin/messages")){
      const panels=await tab.locator(".rb-contact-layout>aside,.rb-contact-layout>div").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
      assert.equal(panels.length,2);
      assert.ok(width>=981?panels[1].x>=panels[0].right-1:panels[1].y>=panels[0].bottom-1,"inbox layout "+width);
     }
    }
   }
   await tab.goto("https://portal.invalid/messages");
   await tab.setViewportSize({width:320,height:780});
   const form=tab.locator("form[data-chat-compose]"),input=form.locator("textarea");
   const key=await form.locator('[name="id"]').inputValue();
   await input.fill("通信切断でも保持する");
   await form.locator("button").click();
   await form.locator("[data-chat-status]").filter({hasText:"通信に失敗しました"}).waitFor();
   assert.equal(await input.inputValue(),"通信切断でも保持する");
   assert.equal(await form.locator('[name="id"]').inputValue(),key);
   assert.ok(await form.locator("button").isEnabled());
   await form.locator("button").click();
   await form.locator("[data-chat-status]").filter({hasText:"通信に失敗しました"}).waitFor();
   assert.equal(posts,2);assert.deepEqual(posted,[key,key]);
   await input.fill("");
  }finally{globalThis.fetch=saved;fixture.sql.close();await browser.close()}
 });
}

function accountFixture({role="member",secondary=false,enabled=true,active=true,pepper=true}={}){
 const email="fixture@poppoo.jp",hash=secondary?"linked-secondary-disabled-v1":"pbkdf2-sha256$private-test-hash";
 const DB={prepare(query){return {bind(...args){assert.deepEqual(args,["fixture"]);return {async first(){
  if(query.includes("SELECT email,password_hash FROM accounts"))return active?{email,password_hash:hash}:null;
  if(query.includes("account_links_active"))return {id:"linked"};
  throw Error("Unexpected account query");
 }}}}}};
 const flags=enabled?{PORTAL_ACCOUNT_LINK_ENABLED:"true",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"true",POPPOO_MAIL_LOGIN_ENABLED:"true",POPPOO_MAIL_SETUP_ENABLED:"true",PORTAL_COMMUNICATION_ENABLED:"true",PORTAL_MEMBER_DISCORD_ENABLED:"true"}:{};
 const gateway={...env,...flags,DB,...(!pepper?{PASSWORD_PEPPER:""}:{})};
 return accountPage(gateway,{id:"fixture",role,member_id:"member1"},"",200,new Request("https://portal.invalid/account"));
}
test("account settings keep role-specific mail and password permissions and never render password hashes",async()=>{
 const member=await (await accountFixture()).text();
 assert.match(member,/現在のモード：メンバー/);
 assert.match(member,/href="\/account\/mail"/);
 assert.match(member,/href="\/account\/integration"/);
 assert.match(member,/href="\/account\/discord"/);
 assert.match(member,/action="\/account\/password"><input type="hidden" name="csrf"/);
 assert.doesNotMatch(member,/private-test-hash/);
 const admin=await (await accountFixture({role:"admin"})).text();
 assert.match(admin,/現在のモード：管理者/);
 assert.doesNotMatch(admin,/href="\/account\/discord"|href="\/account\/mail"|private-test-hash/);
 const secondary=await (await accountFixture({secondary:true})).text();
 assert.match(secondary,/統合ログインのパスワード変更は管理者モード/);
 assert.doesNotMatch(secondary,/action="\/account\/password"|action="\/account\/start"|linked-secondary-disabled-v1/);
 const disabled=await (await accountFixture({enabled:false})).text();
 assert.doesNotMatch(disabled,/href="\/account\/(?:mail|discord|integration)"/);
 assert.match(disabled,/現在利用できる連携設定はありません/);
 const unavailable=await (await accountFixture({pepper:false})).text();
 assert.doesNotMatch(unavailable,/action="\/account\/password"/);
 assert.equal((await accountFixture({active:false})).status,303);
});
if(process.env.REBORN_BROWSER==="1"){
 test("account settings panels and password fields stay accessible in all role widths",async()=>{
  const {chromium}=await import("playwright"),browser=await chromium.launch();
  try{
   const tab=await browser.newPage();
   for(const role of ["member","admin"]){
    const response=await accountFixture({role});
    await tab.setContent(await response.text());
    for(const width of [320,390,720,980,981,1440]){
     await tab.setViewportSize({width,height:800});
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"account overflow "+role+" "+width);
     const panels=await tab.locator(".rb-account-grid>div,.rb-account-grid>section").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
     assert.equal(panels.length,2);
     assert.ok(width>=981?panels[1].x>=panels[0].right-1:panels[1].y>=panels[0].bottom-1,"account layout "+role+" "+width);
    }
    await tab.setViewportSize({width:320,height:700});
    await tab.locator('a[href="#rb-account-security"]').click();
    const form=tab.locator('form[action="/account/password"]');
    assert.ok(await form.locator('[name="current"]').isVisible());
    assert.equal(await form.locator('[name="password"]').getAttribute("minlength"),"20");
    assert.ok(await form.locator('button').isVisible());
   }
  }finally{await browser.close()}
 });
}

async function managerFixture({changed=false,revoked=false,denied=false,empty=false,features=true,registryFailure=false,role="member",query=""}={}){
 const id="manager1",rows=empty?[]:[{public_id:"member1",member_id:"account1",manager_id:id,slot:"primary",revision:2,unread:2},{public_id:"member2",member_id:"account2",manager_id:id,slot:"secondary",revision:3,unread:0}];
 let staffChecks=0;
 const DB={prepare(query){return {bind(...args){assert.ok(args.includes(id));return {async first(){assert.match(query,/management_active_staff/);return denied||(++staffChecks>1&&revoked)?null:{account_id:id}},async all(){
  if(query.includes("AS unread"))return {results:rows};
  if(query.includes("AS upcoming"))return {results:empty?[]:[{member_id:"account1",slot:"primary",upcoming:1,overdue:1,next_at:"2099-01-02T18:00",last_held:null},{member_id:"account2",slot:"secondary",upcoming:1,overdue:0,next_at:"2099-01-01T18:00",last_held:null}]};
  if(query.includes("management_cases"))return {results:empty?[]:[{member_id:"account1",slot:"primary",n:3,target:"2099-01-03"}]};
  if(query.includes("SELECT member_id,slot,revision"))return {results:changed?rows.slice(1):rows};
  throw Error("Unexpected manager query");
 }}}}}};
 const saved=globalThis.fetch;
 try{
  globalThis.fetch=async()=>{if(registryFailure)throw Error("offline");return Response.json([{id:"member1",name:"担当 <A>",published:true},{id:"member2",name:"担当B",published:true},{id:"other",name:"担当外",published:true}])};
  return await managerCenterPage({...env,DB,PORTAL_MANAGEMENT_ENABLED:"true",...(features?{PORTAL_MANAGEMENT_MEETING_OUTCOMES_ENABLED:"true",PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED:"true",PORTAL_MEMBER_SUPPORT_ENABLED:"true",PORTAL_HANDOVER_ENABLED:"true"}:{})},{id,role},new URL("https://portal.invalid/manager?"+query));
 }finally{globalThis.fetch=saved}
}
test("manager dashboard shows ordered owner-scoped priorities, earliest meeting and existing anchors",async()=>{
 const r=await managerFixture();assert.equal(r.status,200);
 const html=await r.text(),priority=html.match(/<section id="rb-manager-priority".*?<\/section>/s)[0];
 assert.ok(priority.indexOf("面談結果の登録")<priority.indexOf("未読の個別連絡"));
 assert.ok(priority.indexOf("未読の個別連絡")<priority.indexOf("未完了の相談案件"));
 assert.match(priority,/担当 &lt;A&gt;/);assert.match(priority,/member=account1&amp;manager=manager1&amp;slot=primary/);
 assert.match(html,/<h2>次回の面談<\/h2><h3>担当B<\/h3>/);
 assert.doesNotMatch(html,/担当外/);
 for(const id of ["manager-contacts","ox-manager-inbox","ox-manager-meetings","ox-manager-cases","ox-manager-goals","ox-manager-handover","ox-manager-more"])assert.ok(html.includes('id="'+id+'"'),id);
 assert.equal((await managerFixture({changed:true})).status,409);
 assert.equal((await managerFixture({revoked:true})).status,403);
 assert.equal((await managerFixture({denied:true})).status,403);
 const disabled=await (await managerFixture({features:false})).text();
 assert.doesNotMatch(disabled,/id="ox-manager-(?:cases|goals|handover)"|<h2>次回の面談/);
 assert.match(await (await managerFixture({empty:true})).text(),/現在、確認が必要な項目はありません/);
 assert.match(await (await managerFixture({registryFailure:true})).text(),/member1/);
});
if(process.env.REBORN_BROWSER==="1"){
 test("manager home priority panels fit across desktop and mobile widths",async()=>{
  const {chromium}=await import("playwright"),browser=await chromium.launch();
  try{const tab=await browser.newPage();
   for(const role of ["member","admin"]){
    await tab.setContent(await (await managerFixture({role})).text());
    for(const width of [320,390,720,980,981,1440]){
     await tab.setViewportSize({width,height:800});
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"manager overflow "+role+" "+width);
     const panels=await tab.locator(".rb-manager-grid>section,.rb-manager-grid>div").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
     assert.equal(panels.length,2);
     assert.ok(width>=981?panels[1].x>=panels[0].right-1:panels[1].y>=panels[0].bottom-1,"manager layout "+role+" "+width);
    }
   }
  }finally{await browser.close()}
 });
}

test("manager roster filters assigned slots only, retains links and rejects invalid queries",async()=>{
 const roster=async query=>{
  const r=await managerFixture({query});assert.equal(r.status,200);
  const html=await r.text(),section=html.match(/<section class="rb-manager-roster" id="manager-contacts".*?<\/section>/s);
  assert.ok(section);return section[0];
 };
 const all=await roster("");
 assert.match(all,/2 \/ 2 担当枠/);assert.match(all,/担当 &lt;A&gt;/);assert.match(all,/担当B/);
 const primary=await roster("roster=primary");assert.match(primary,/1 \/ 2 担当枠/);assert.doesNotMatch(primary,/担当B/);
 const secondary=await roster("roster=secondary");assert.match(secondary,/担当B/);assert.doesNotMatch(secondary,/担当 &lt;A&gt;/);
 const unread=await roster("roster=unread");assert.match(unread,/担当 &lt;A&gt;/);assert.doesNotMatch(unread,/担当B/);
 const search=await roster("q="+encodeURIComponent("ＭＥＭＢＥＲ２"));assert.match(search,/担当B/);assert.doesNotMatch(search,/担当 &lt;A&gt;/);
 const outside=await roster("q=other");assert.match(outside,/条件に一致する担当メンバーはいません/);assert.doesNotMatch(outside,/担当外|member=account/);
 for(const query of ["roster=all&roster=primary","roster=other","q=x&q=y","q="+"x".repeat(101)])assert.equal((await managerFixture({query})).status,400);
 assert.equal((await managerFixture({query:"q=member2",changed:true})).status,409);
});

async function managerDetailFixture({missing=false,changed=false,features=true,query=null,role="member",offline=false}={}){
 const manager="10000000-0000-4000-8000-000000000001",member="10000000-0000-4000-8000-000000000002";
 const scope={member_id:member,manager_id:manager,slot:"primary",revision:5};
 const DB={prepare(sql){return {bind(...args){return {async first(){
  if(sql.startsWith("SELECT member_id,manager_id,slot,revision")){assert.deepEqual(args,[member,manager,"primary"]);return missing?null:scope;}
  assert.deepEqual(args,[member,manager,"primary",5]);
  if(sql.includes("AS public_id"))return {public_id:"member1"};
  if(sql.startsWith("SELECT 1 FROM management_active_assignments"))return changed?null:{ok:1};
  throw Error("Unexpected detail query");
 },async all(){
  assert.match(sql,/management_shared_goals/);assert.deepEqual(args,[member,manager,"primary",5]);
  return {results:[{title:"共有目標 <test>",unit:"回",current_value:3,target_value:5,deadline:"2099-01-03",state:"active"}]};
 }}}}}};
 const saved=globalThis.fetch;
 try{
  globalThis.fetch=async url=>{if(offline)throw Error("offline");
   if(String(url).endsWith("/talents.json"))return Response.json([{id:"member1",name:"担当 <A>",published:true},{id:"other",name:"担当外",published:true}]);
   if(String(url).endsWith("/schedule.json"))return Response.json([]);
   if(String(url).endsWith("/events.json"))return Response.json([{memberId:"member1",title:"公開イベント",published:true},{memberId:"other",title:"担当外イベント",published:true},{memberId:"member1",title:"非公開イベント",published:false}]);
   throw Error("Unexpected dataset");
  };
  return await managementDetailPage({...env,DB,PORTAL_MANAGEMENT_ENABLED:"true",...(features?{PORTAL_MEMBER_SUPPORT_ENABLED:"true",PORTAL_MONTHLY_PLAN_ENABLED:"true",PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED:"true",PORTAL_HANDOVER_ENABLED:"true"}:{})},{id:manager,role},new URL("https://portal.invalid/manager/detail?"+(query??"member="+member+"&slot=primary")));
 }finally{globalThis.fetch=saved}
}
test("manager detail keeps manager shell and shows only assignment-scoped shared or published data",async()=>{
 const response=await managerDetailFixture();assert.equal(response.status,200);
 const html=await response.text();
 assert.match(html,/data-reborn="manager"/);assert.match(html,/担当 &lt;A&gt;/);
 assert.match(html,/共有目標 &lt;test&gt;/);assert.match(html,/公開イベント/);
 assert.doesNotMatch(html,/担当外イベント|非公開イベント/);
 assert.match(html,/href="\/manager#manager-contacts"/);
 assert.match(html,/href="\/management\/contact\?member=/);
 assert.match(html,/href="\/management\/followups\?member=/);
 assert.match(html,/href="\/management\/handover\?member=/);
 assert.match(html,/href="\/manager\/plan\?member=/);
 const disabled=await (await managerDetailFixture({features:false})).text();
 assert.doesNotMatch(disabled,/id="rb-md-goals"|href="\/management\/(?:followups|handover)\?|href="\/manager\/plan\?/);
 assert.equal((await managerDetailFixture({missing:true})).status,404);
 assert.equal((await managerDetailFixture({changed:true})).status,404);
 assert.equal((await managerDetailFixture({query:"member=x&member=y&slot=primary"})).status,400);
 assert.match(await (await managerDetailFixture({offline:true})).text(),/公開予定を取得できません/);
});
if(process.env.REBORN_BROWSER==="1"){
 test("manager detail workspace keeps the correct portal context at mobile and desktop widths",async()=>{
  const {chromium}=await import("playwright"),browser=await chromium.launch();
  try{const tab=await browser.newPage();
   for(const role of ["member","admin"]){
    await tab.setContent(await (await managerDetailFixture({role})).text());
    assert.equal(await tab.locator("body").getAttribute("data-reborn"),"manager");
    for(const width of [320,390,720,980,981,1440]){
     await tab.setViewportSize({width,height:800});
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"detail overflow "+role+" "+width);
     const panels=await tab.locator(".rb-manager-detail-grid>div,.rb-manager-detail-grid>section").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
     assert.equal(panels.length,2);
     assert.ok(width>=981?panels[1].x>=panels[0].right-1:panels[1].y>=panels[0].bottom-1,"detail layout "+role+" "+width);
    }
   }
  }finally{await browser.close()}
 });
}

async function managerContactFixture({view="all",actor="manager",changed=false,missing=false,features=true,extra=""}={}){
 const manager="10000000-0000-4000-8000-000000000001",member="10000000-0000-4000-8000-000000000002",id=actor==="manager"?manager:member;
 const scope={member_id:member,manager_id:manager,slot:"primary",revision:5};
 const db=new DatabaseSync(":memory:");
 db.exec(`
 CREATE TABLE management_active_assignments(member_id TEXT,manager_id TEXT,slot TEXT,revision INTEGER);
 CREATE TABLE management_contact_records(id TEXT,sender_id TEXT,kind TEXT,body TEXT,meeting_at TEXT,created_at TEXT,member_id TEXT,manager_id TEXT,slot TEXT,assignment_revision INTEGER);
 CREATE TABLE management_contact_reads(record_id TEXT);
 CREATE TABLE management_meeting_outcomes(record_id TEXT,state TEXT,note TEXT);
 `);
 try{
 if(!missing)db.prepare("INSERT INTO management_active_assignments VALUES(?,?,?,?)").run(member,manager,"primary",5);
 const insert=db.prepare("INSERT INTO management_contact_records VALUES(?,?,?,?,?,?,?,?,?,?)");
 for(const r of [
 ["r1",member,"message","本人からの未読 <test>",null,5],["r2",manager,"message","担当からの連絡",null,5],
 ["r3",manager,"meeting","面談予定","2099-01-01T10:00",5],["r4",member,"message","過去担当の記録",null,4],
 ["r5",member,"meeting_record","共有面談記録",null,5],["r6",member,"message","確認済みの連絡",null,5]
 ])insert.run(...r.slice(0,5),"2026-12-01 00:00:00",member,manager,"primary",r[5]);
 db.exec("INSERT INTO management_contact_reads VALUES('r6')");
 const DB={prepare(q){const stmt=db.prepare(q);return {bind(...args){return {async first(){if(changed&&q.startsWith("SELECT 1 FROM management_active_assignments"))return null;return stmt.get(...args)||null},async all(){return {results:stmt.all(...args)}}}}}}};
 return await managementContactPage({...env,DB,PORTAL_MANAGEMENT_ENABLED:"true",...(features?{PORTAL_MANAGEMENT_MEETING_OUTCOMES_ENABLED:"true",PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED:"true"}:{})},{id,role:"member"},new URL("https://portal.invalid/management/contact?member="+member+"&manager="+manager+"&slot=primary&view="+view+extra));
 }finally{db.close()}
}
test("management contact filters within current assignment and keeps manager-only meeting operations",async()=>{
 const unread=await (await managerContactFixture({view:"unread"})).text();
 assert.match(unread,/本人からの未読 &lt;test&gt;/);
 assert.doesNotMatch(unread,/担当からの連絡|確認済みの連絡|過去担当の記録/);
 assert.match(unread,/id="rb-mc-meeting"/);assert.match(unread,/name="revision" value="5"/);
 const meetings=await (await managerContactFixture({view:"meetings"})).text();
 assert.match(meetings,/面談予定/);assert.match(meetings,/共有面談記録/);assert.doesNotMatch(meetings,/本人からの未読/);
 assert.match(meetings,/action="\/management\/meeting-outcome"/);
 const member=await (await managerContactFixture({actor:"member",view:"unread"})).text();
 assert.match(member,/担当からの連絡/);assert.doesNotMatch(member,/本人からの未読|id="rb-mc-meeting"|action="\/management\/meeting-outcome"/);
 assert.match(member,/id="member-handover"/);
 assert.equal((await managerContactFixture({changed:true})).status,404);
 assert.equal((await managerContactFixture({missing:true})).status,404);
 assert.equal((await managerContactFixture({extra:"&view=all"})).status,400);
 assert.equal((await managerContactFixture({extra:"&offset=1e2"})).status,400);
});
if(process.env.REBORN_BROWSER==="1"){
 test("shared management contact and meeting forms fit manager and member screens",async()=>{
  const {chromium}=await import("playwright"),browser=await chromium.launch();
  try{const tab=await browser.newPage();
   for(const actor of ["manager","member"]){
    await tab.setContent(await (await managerContactFixture({actor})).text());
    for(const width of [320,390,720,980,981,1440]){
     await tab.setViewportSize({width,height:800});
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"contact overflow "+actor+" "+width);
     const panels=await tab.locator(".rb-mc-grid>section,.rb-mc-grid>div").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
     assert.equal(panels.length,2);
     assert.ok(width>=981?panels[1].x>=panels[0].right-1:panels[1].y>=panels[0].bottom-1,"contact grid "+actor+" "+width);
    }
   }
  }finally{await browser.close()}
 });
}

async function supportWorkFixture({kind="cases",actor="manager",view="all",changed=false,missing=false,features=true,extra="",many=false}={}){
 const manager="10000000-0000-4000-8000-000000000001",member="10000000-0000-4000-8000-000000000002",other="10000000-0000-4000-8000-000000000003";
 const id=actor==="manager"?manager:actor==="member"?member:other;
 const db=new DatabaseSync(":memory:");
 db.exec(`
 CREATE TABLE management_active_assignments(member_id TEXT,manager_id TEXT,slot TEXT,revision INTEGER);
 CREATE TABLE management_review_cycles(member_id TEXT,manager_id TEXT,slot TEXT,assignment_revision INTEGER,interval_days INTEGER,anchor_date TEXT,revision INTEGER);
 CREATE TABLE management_cases(id TEXT,title TEXT,body TEXT,state TEXT,note TEXT,revision INTEGER,updated_at TEXT,member_id TEXT,manager_id TEXT,slot TEXT,assignment_revision INTEGER);
 CREATE TABLE management_handover_items(id TEXT,title TEXT,body TEXT,state TEXT,revision INTEGER,updated_at TEXT,created_at TEXT,member_id TEXT,manager_id TEXT,slot TEXT,assignment_revision INTEGER);
 CREATE TABLE member_plan_current_shares(account_id TEXT,month TEXT,manager_id TEXT,slot TEXT,assignment_revision INTEGER,body TEXT,target_days INTEGER,plan_revision INTEGER);
 `);
 try{
 if(!missing)db.prepare("INSERT INTO management_active_assignments VALUES(?,?,?,?)").run(member,manager,"primary",5);
 db.prepare("INSERT INTO management_review_cycles VALUES(?,?,?,?,?,?,?)").run(member,manager,"primary",5,14,"2026-12-01",1);
 const ci=db.prepare("INSERT INTO management_cases VALUES(?,?,?,?,?,?,?,?,?,?,?)"),hi=db.prepare("INSERT INTO management_handover_items VALUES(?,?,?,?,?,?,?,?,?,?,?)");
 for(const [i,title,state,rev,slot] of [["1","受付案件 <test>","open",5,"primary"],["2","対応中案件","doing",5,"primary"],["3","完了案件","closed",5,"primary"],["4","旧相談秘密","open",4,"primary"],["5","別枠相談秘密","open",5,"deputy"]])ci.run(i,title,"長文"+"X".repeat(250),state,"",1,"2026-12-01",member,manager,slot,rev);
 for(const [i,title,state,rev,slot] of [["1","確認待ち <test>","pending",5,"primary"],["2","対応中引継ぎ","acknowledged",5,"primary"],["3","完了引継ぎ","completed",5,"primary"],["4","取下げ秘密","withdrawn",5,"primary"],["5","旧引継ぎ秘密","pending",4,"primary"],["6","別枠引継ぎ秘密","pending",5,"deputy"]])hi.run(i,title,"長文"+"X".repeat(250),state,1,"2026-12-01","2026-12-01",member,manager,slot,rev);
 if(many)for(let i=0;i<55;i++){ci.run("c"+i,"追加相談"+i,"body","open","",1,"2026-12-01",member,manager,"primary",5);hi.run("h"+i,"追加引継ぎ"+i,"body","pending",1,"2026-12-01","2026-12-01",member,manager,"primary",5);}
 db.prepare("INSERT INTO member_plan_current_shares VALUES(?,?,?,?,?,?,?,?)").run(member,"2026-12",manager,"primary",5,"共有計画 <test> "+"X".repeat(250),12,1);
 const DB={prepare(q){const stmt=db.prepare(q);return {bind(...args){return {async first(){if(changed&&q.startsWith("SELECT 1 FROM management_active_assignments"))return null;if(changed&&kind!=="cases"&&q.startsWith("SELECT member_id,manager_id,slot,revision")&&++scopeReads>1)return null;return stmt.get(...args)||null},async all(){return {results:stmt.all(...args)}}}}}}};
 let scopeReads=0;
 const e={...env,DB,PORTAL_MANAGEMENT_ENABLED:"true",...(features?{PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED:"true",PORTAL_HANDOVER_ENABLED:"true",PORTAL_MEMBER_SUPPORT_ENABLED:"true",PORTAL_MONTHLY_PLAN_ENABLED:"true"}:{})};
 const query="member="+member+"&manager="+manager+"&slot=primary&view="+view+extra;
 if(kind==="plan")return await monthlyPlanPage(e,{id,role:"member"},new URL("https://portal.invalid/manager/plan?member="+member+"&slot=primary&month=2026-12"+extra),true);
 return await (kind==="cases"?managementFollowupsPage:handoverPage)(e,{id,role:"member"},new URL("https://portal.invalid/management/"+(kind==="cases"?"followups":"handover")+"?"+query));
 }finally{db.close()}
}
test("5-E consultation state filters count only current assignment, retain pagination and reject malformed requests",async()=>{
 const r=await supportWorkFixture({view:"open",many:true});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/受付案件 &lt;test&gt;|追加相談/);assert.match(html,/受付 56件/);assert.match(html,/view=open&amp;offset=50/);
 assert.doesNotMatch(html,/旧相談秘密|別枠相談秘密|対応中案件|完了案件/);
 assert.match(html,/href="\/manager\/detail\?member=/);assert.match(html,/name="action" value="cycle"/);
 const member=await (await supportWorkFixture({actor:"member"})).text();assert.doesNotMatch(member,/name="action" value="cycle"|name="action" value="state"|href="\/manager\/detail\?member=/);
 for(const opts of [{actor:"other"},{missing:true},{changed:true}])assert.equal((await supportWorkFixture(opts)).status,404);
 for(const opts of [{view:"bad"},{extra:"&view=all"},{extra:"&offset=1e2"}])assert.equal((await supportWorkFixture(opts)).status,400);
 assert.equal((await supportWorkFixture({features:false})).status,403);
});
test("5-E handover never reveals withdrawn or past items to manager and preserves member history",async()=>{
 const r=await supportWorkFixture({kind:"handover",view:"pending",many:true});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/確認待ち 56件/);assert.match(html,/view=pending&amp;offset=50/);assert.doesNotMatch(html,/取下げ秘密|旧引継ぎ秘密|別枠引継ぎ秘密|完了引継ぎ|対応中引継ぎ/);
 assert.match(html,/href="\/manager\/detail\?member=/);
 const owner=await (await supportWorkFixture({kind:"handover",actor:"member",view:"withdrawn"})).text();assert.match(owner,/取下げ秘密/);
 assert.equal((await supportWorkFixture({kind:"handover",view:"withdrawn"})).status,400);
 for(const opts of [{actor:"other"},{missing:true},{changed:true}])assert.equal((await supportWorkFixture({kind:"handover",...opts})).status,404);
 assert.equal((await supportWorkFixture({kind:"handover",extra:"&view=all"})).status,400);
 assert.equal((await supportWorkFixture({kind:"handover",features:false})).status,403);
});
test("5-E shared monthly plan uses current assignment and rechecks scope",async()=>{
 const r=await supportWorkFixture({kind:"plan"});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/共有計画 &lt;test&gt;/);assert.match(html,/12日/);assert.match(html,/href="\/manager\/detail\?member=/);
 for(const opts of [{actor:"other"},{missing:true},{changed:true}])assert.equal((await supportWorkFixture({kind:"plan",...opts})).status,404);
});
if(process.env.REBORN_BROWSER==="1"){
 test("5-E support workspaces fit mobile and desktop with long text",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{const tab=await browser.newPage();
 for(const kind of ["cases","handover","plan"]){
 const r=await supportWorkFixture({kind});assert.equal(r.status,200);await tab.setContent(await r.text());
 for(const width of [320,390,600,720,981,1440]){
 await tab.setViewportSize({width,height:800});
 assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"support overflow "+kind+" "+width);
 }
 }
 }finally{await browser.close()}
 });
}

async function staffRebornFixture({kind="home",features=true,manager=false,revoked=false,changed=false,noWork=false,unknown=false,query=""}={}){
 const id="10000000-0000-4000-8000-000000000001",other="10000000-0000-4000-8000-000000000002",dep="20000000-0000-4000-8000-000000000001",secret="20000000-0000-4000-8000-000000000002",today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 const db=new DatabaseSync(":memory:");
 db.exec(`
 CREATE TABLE department_work_access(account_id TEXT,department_id TEXT,kind TEXT);
 CREATE TABLE organization_departments(id TEXT,name TEXT,sort_order INTEGER);
 CREATE TABLE department_work_items(id TEXT,department_id TEXT,kind TEXT,title TEXT,partner TEXT,next_action TEXT,state TEXT,due_date TEXT,assignee_id TEXT,revision INTEGER,updated_at TEXT);
 CREATE TABLE accounts(id TEXT,member_id TEXT);
 CREATE TABLE administrator_authority(account_id TEXT,display_name TEXT);
 CREATE TABLE staff_notice_current_access(account_id TEXT,acknowledged_at TEXT);
 CREATE TABLE management_active_staff(account_id TEXT);
 CREATE TABLE management_active_assignments(member_id TEXT,manager_id TEXT,slot TEXT,revision INTEGER);
 CREATE TABLE management_contact_records(id TEXT,member_id TEXT,manager_id TEXT,slot TEXT,assignment_revision INTEGER,sender_id TEXT);
 CREATE TABLE management_contact_reads(record_id TEXT);
 `);
 try{
 db.prepare("INSERT INTO organization_departments VALUES(?,?,?)").run(dep,"広報 <test>",1);
 db.prepare("INSERT INTO organization_departments VALUES(?,?,?)").run(secret,"別部署秘密",2);
 db.prepare("INSERT INTO accounts VALUES(?,?)").run(id,"staff1");db.prepare("INSERT INTO accounts VALUES(?,?)").run(other,"staff2");
 if(!noWork)db.prepare("INSERT INTO department_work_access VALUES(?,?,?)").run(id,dep,"task");
 db.prepare("INSERT INTO department_work_access VALUES(?,?,?)").run(other,secret,"task");
 const ins=db.prepare("INSERT INTO department_work_items VALUES(?,?,?,?,?,?,?,?,?,?,?)");
 for(const [n,d,title,state,date,assignee] of [["1",dep,"自分の期限超過","open","2000-01-01",id],["2",dep,"自分の期限間近","doing",today,id],["3",dep,"未割当案件","open","",null],["4",dep,"完了済案件","done","2000-01-01",id],["5",secret,"別部署案件秘密","open","2000-01-01",id]])ins.run(n,d,"task",title,"","次の対応",state,date,assignee,1,today);
 db.prepare("INSERT INTO staff_notice_current_access VALUES(?,NULL)").run(id);
 if(manager){db.prepare("INSERT INTO management_active_staff VALUES(?)").run(id);db.prepare("INSERT INTO management_active_assignments VALUES(?,?,?,?)").run(other,id,"primary",1);}
 let identityReads=0;
 const DB={prepare(q){return {bind(...args){return {async first(){
 if(q.includes("FROM organization_active_staff s JOIN accounts")){identityReads++;return revoked||changed&&identityReads>1?null:{account_id:id,revision:1,name:"運営 <test>",role:"member"};}
 if(unknown&&q.includes("FROM staff_notice_current_access"))throw Error("offline");
 return db.prepare(q).get(...args)||null;
 },async all(){if(q.includes("FROM organization_active_appointments"))return {results:[{department_id:dep,department_name:"広報 <test>",title:"担当"}]};return {results:db.prepare(q).all(...args)}}}}}},async batch(statements){return Promise.all(statements.map(x=>x.all()))}};
 const e={...env,DB,PORTAL_MANAGEMENT_ENABLED:"true",PORTAL_ORGANIZATION_ENABLED:"true",PORTAL_STAFF_ENABLED:"true",...(features?{PORTAL_DEPARTMENT_WORK_ENABLED:"true",PORTAL_STAFF_NOTICES_ENABLED:"true"}:{})};
 return await (kind==="home"?staffPortalPage(e,{id,role:"member"}):departmentWorkPage(e,{id,role:"member"},new URL("https://portal.invalid/staff/work?department="+dep+"&kind=task"+query)));
 }finally{db.close()}
}
test("6-A staff home orders priorities, scopes work and omits unavailable manager access",async()=>{
 const r=await staffRebornFixture();assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/運営 &lt;test&gt;/);
 const priority=html.match(/<section class="rb-staff-panel" id="rb-staff-priority">.*?<\/section>/s)[0];
 assert.ok(priority.indexOf("期限超過の担当業務")<priority.indexOf("期限間近の担当業務"));
 assert.match(priority,/未確認の運営連絡/);assert.doesNotMatch(html,/別部署案件秘密|id="rb-staff-manager"/);
 assert.match(await (await staffRebornFixture({manager:true})).text(),/id="rb-staff-manager"/);
 assert.match(await (await staffRebornFixture({unknown:true})).text(),/取得不可/);
 assert.doesNotMatch(await (await staffRebornFixture({noWork:true})).text(),/期限超過の担当業務/);
 assert.doesNotMatch(await (await staffRebornFixture({features:false})).text(),/未確認の運営連絡|期限超過の担当業務/);
 for(const opts of [{revoked:true},{changed:true}])assert.equal((await staffRebornFixture(opts)).status,403);
});
test("6-B department work filters by owner and deadline without exposing other departments",async()=>{
 const r=await staffRebornFixture({kind:"work",query:"&owner=mine&due=overdue"});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/自分の期限超過/);assert.match(html,/該当 1件/);
 assert.doesNotMatch(html,/自分の期限間近|未割当案件|完了済案件|別部署案件秘密/);
 const unassigned=await (await staffRebornFixture({kind:"work",query:"&owner=unassigned&due=none"})).text();assert.match(unassigned,/未割当案件/);assert.doesNotMatch(unassigned,/自分の期限超過/);
 const closed=await (await staffRebornFixture({kind:"work",query:"&closed=1"})).text();assert.match(closed,/完了済案件/);
 for(const query of ["&owner=bad","&due=bad","&owner=mine&owner=all"])assert.equal((await staffRebornFixture({kind:"work",query})).status,400);
 assert.equal((await staffRebornFixture({kind:"work",noWork:true})).status,403);
});
if(process.env.REBORN_BROWSER==="1"){
 test("6-A/B staff home and work filters fit mobile and desktop",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{const tab=await browser.newPage();
 for(const kind of ["home","work"]){
 const r=await staffRebornFixture({kind});assert.equal(r.status,200);await tab.setContent(await r.text());
 for(const width of [320,390,600,720,980,981,1440]){
 await tab.setViewportSize({width,height:800});
 assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"staff overflow "+kind+" "+width);
 }
 }
 }finally{await browser.close()}
 });
}

async function staffDeskFixture({query="",revoked=false,changed=false,disabled=false,many=false}={}){
 const account="10000000-0000-4000-8000-000000000001",other="10000000-0000-4000-8000-000000000002",member="10000000-0000-4000-8000-000000000003";
 const ticket=n=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const db=new DatabaseSync(":memory:");
 db.exec(`
 CREATE TABLE member_support_requests(id TEXT,account_id TEXT,title TEXT,state TEXT,revision INTEGER,updated_at TEXT);
 CREATE TABLE support_desk_delegate_access(request_id TEXT,account_id TEXT,mode TEXT,revision INTEGER,department_name TEXT);
 CREATE TABLE member_support_request_messages(id TEXT,request_id TEXT,sender_id TEXT,body TEXT,created_at TEXT);
 `);
 try{
 const r=db.prepare("INSERT INTO member_support_requests VALUES(?,?,?,?,?,?)"),g=db.prepare("INSERT INTO support_desk_delegate_access VALUES(?,?,?,?,?)");
 for(const [n,title,state,mode,who] of [[1,"返信可能 <test>","open","reply",account],[2,"閲覧限定案件","in_progress","read",account],[3,"終了済案件","closed","reply",account],[4,"担当外秘密","open","reply",other]]){
 r.run(ticket(n),member,title,state,2,"2026-12-01");g.run(ticket(n),who,mode,3,"運営部署");
 db.prepare("INSERT INTO member_support_request_messages VALUES(?,?,?,?,?)").run("m"+n,ticket(n),member,title+" 本文 "+"X".repeat(300),"2026-12-01");
 }
 if(many)for(let i=10;i<65;i++){r.run(ticket(i),member,"追加案件"+i,"open",2,"2026-12-01");g.run(ticket(i),account,"reply",3,"運営部署");}
 let reads=0;
 const DB={prepare(q){return {bind(...args){return {async first(){
 if(q.includes("FROM organization_active_staff s JOIN accounts"))return revoked||changed&&++reads>1?null:{account_id:account,revision:1};
 if(q.startsWith("SELECT 1 FROM support_desk_delegate_access")&&changed)return null;
 return db.prepare(q).get(...args)||null;
 },async all(){return {results:db.prepare(q).all(...args)}}}}}}};
 const e={...env,DB,PORTAL_MANAGEMENT_ENABLED:"true",PORTAL_ORGANIZATION_ENABLED:"true",PORTAL_STAFF_ENABLED:"true",PORTAL_MEMBER_SUPPORT_ENABLED:"true",PORTAL_SUPPORT_DESK_ENABLED:"true",PORTAL_SUPPORT_DELEGATION_ENABLED:disabled?"false":"true"};
 return await staffSupportDesk(e,{id:account,role:"member"},new URL("https://portal.invalid/staff/support-desk?"+query.replace(/TICKET([0-9]+)/g,(_,n)=>ticket(n))));
 }finally{db.close()}
}
test("6-C support desk filters current delegations, prioritizes replies and preserves pagination",async()=>{
 const r=await staffDeskFixture();assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/未終了 2件/);assert.match(html,/返信可能 &lt;test&gt;/);assert.match(html,/閲覧限定案件/);assert.doesNotMatch(html,/終了済案件|担当外秘密/);
 const read=await (await staffDeskFixture({query:"mode=read"})).text();assert.match(read,/閲覧限定案件/);assert.doesNotMatch(read,/返信可能 &lt;test&gt;/);
 const closed=await (await staffDeskFixture({query:"view=closed"})).text();assert.match(closed,/終了済案件/);
 const many=await (await staffDeskFixture({query:"view=open&mode=reply",many:true})).text();assert.match(many,/受付中 56件/);assert.match(many,/view=open&amp;mode=reply&amp;offset=50/);
 for(const query of ["view=bad","mode=bad","mode=all&mode=read","offset=1e2"])assert.equal((await staffDeskFixture({query})).status,400);
 assert.equal((await staffDeskFixture({revoked:true})).status,403);assert.equal((await staffDeskFixture({disabled:true})).status,403);
});
test("6-C ticket details separate read and reply permissions and reject revoked access",async()=>{
 const reply=await (await staffDeskFixture({query:"id=TICKET1"})).text();assert.match(reply,/name="grant_revision" value="3"/);assert.match(reply,/返信する/);
 const read=await (await staffDeskFixture({query:"id=TICKET2"})).text();assert.match(read,/閲覧のみ/);assert.doesNotMatch(read,/action="\/staff\/support-desk"/);
 assert.equal((await staffDeskFixture({query:"id=TICKET4"})).status,404);
 assert.equal((await staffDeskFixture({query:"id=TICKET1",changed:true})).status,404);
 assert.equal((await staffDeskFixture({changed:true})).status,403);
});
if(process.env.REBORN_BROWSER==="1"){
 test("6-C support list and detail fit mobile and desktop",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{const tab=await browser.newPage();
 for(const query of ["","id=TICKET1","id=TICKET2"]){
 const r=await staffDeskFixture({query});assert.equal(r.status,200);await tab.setContent(await r.text());
 for(const width of [320,390,600,720,981,1440]){
 await tab.setViewportSize({width,height:800});assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"desk overflow "+query+" "+width);
 }
 }
 }finally{await browser.close()}
 });
}

async function staffCollaborationFixture({kind="org",query="",revoked=false,changed=false,noAccess=false}={}){
 const id="10000000-0000-4000-8000-000000000001",dep="20000000-0000-4000-8000-000000000001",other="20000000-0000-4000-8000-000000000002";
 const db=new DatabaseSync(":memory:");
 db.exec(`
 CREATE TABLE organization_departments(id TEXT,name TEXT,sort_order INTEGER);
 CREATE TABLE staff_meeting_access(account_id TEXT,department_id TEXT);
 CREATE TABLE management_active_staff(account_id TEXT);
 CREATE TABLE staff_meeting_records(id TEXT,department_id TEXT,kind TEXT,meeting_date TEXT,title TEXT,body TEXT,created_at TEXT);
 `);
 try{
 db.prepare("INSERT INTO organization_departments VALUES(?,?,?)").run(dep,"広報部",1);
 db.prepare("INSERT INTO organization_departments VALUES(?,?,?)").run(other,"運営部",2);
 if(!noAccess)db.prepare("INSERT INTO staff_meeting_access VALUES(?,?)").run(id,dep);
 const ins=db.prepare("INSERT INTO staff_meeting_records VALUES(?,?,?,?,?,?,?)");
 for(const [n,d,k,date,t] of [["1",dep,"agenda","2099-01-03","後の会議"],["2",dep,"agenda","2099-01-02","先の会議"],["3",dep,"agenda","2000-01-01","過去の議題"],["4",dep,"minutes","2000-01-01","議事録 <test>"],["5",other,"agenda","2099-01-01","別部署会議秘密"]])ins.run(n,d,k,date,t,"長文"+"X".repeat(300),"2026-12-01");
 let reads=0;
 const DB={prepare(q){return {async all(){if(q.includes("SELECT d.id AS department_id,d.name AS department_name"))return {results:[{department_id:dep,department_name:"広報部",position_id:"p1",title:"広報担当",account_id:id,label:"Alice <test>"},{department_id:other,department_name:"運営部",position_id:"p2",title:"代表",account_id:"other",label:"Bob"}]};return {results:db.prepare(q).all()};},bind(...args){return {async first(){
 if(q.includes("FROM organization_active_staff s JOIN accounts")){reads++;return revoked||changed&&reads>1?null:{account_id:id,revision:1,name:"運営担当"};}
 if(changed&&q.startsWith("SELECT 1 FROM staff_meeting_access WHERE department_id="))return null;
 return db.prepare(q).get(...args)||null;
 },async all(){
 if(q.includes("SELECT d.id AS department_id,d.name AS department_name"))return {results:[{department_id:dep,department_name:"広報部",position_id:"p1",title:"広報担当",account_id:id,label:"Alice <test>"},{department_id:other,department_name:"運営部",position_id:"p2",title:"代表",account_id:"other",label:"Bob"}]};
 if(q.includes("FROM organization_active_appointments"))return {results:[{department_id:dep,department_name:"広報部",title:"広報担当"}]};
 return {results:db.prepare(q).all(...args)};
 }}}}}};
 const e={...env,DB,PORTAL_MANAGEMENT_ENABLED:"true",PORTAL_ORGANIZATION_ENABLED:"true",PORTAL_STAFF_ENABLED:"true",PORTAL_STAFF_MEETINGS_ENABLED:"true"};
 if(kind==="org")return await staffPortalPage(e,{id,role:"member"},true,new URL("https://portal.invalid/staff/organization?"+query));
 if(kind.startsWith("hub:"))return await oxStaffHub(e,{id,role:"member"},kind.slice(4));
 return await staffMeetingsPage(e,{id,role:"member"},new URL("https://portal.invalid/staff/meetings?"+query.replaceAll("OTHER",other)));
 }finally{db.close()}
}
test("6-D organization search normalizes names and returns only matching departments",async()=>{
 const r=await staffCollaborationFixture({query:"q="+encodeURIComponent("ＡＬＩＣＥ")});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/表示 1 \/ 2部署/);assert.match(html,/Alice &lt;test&gt;/);assert.doesNotMatch(html,/Bob/);
 assert.match(await (await staffCollaborationFixture({query:"q=nomatch"})).text(),/該当する部署はありません/);
 for(const query of ["q=a&q=b","q="+"x".repeat(101)])assert.equal((await staffCollaborationFixture({query})).status,400);
 for(const opts of [{revoked:true},{changed:true}])assert.equal((await staffCollaborationFixture(opts)).status,403);
});
test("6-D meeting filters order upcoming agendas and reject out-of-scope records",async()=>{
 const r=await staffCollaborationFixture({kind:"meeting",query:"view=upcoming"});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/<h3>先の会議<\/h3>/);assert.match(html,/<h3>後の会議<\/h3>/);assert.ok(html.indexOf("<h3>先の会議</h3>")<html.indexOf("<h3>後の会議</h3>"));assert.doesNotMatch(html,/過去の議題|議事録 &lt;test&gt;|別部署会議秘密/);
 const minutes=await (await staffCollaborationFixture({kind:"meeting",query:"view=minutes"})).text();assert.match(minutes,/議事録 &lt;test&gt;/);assert.doesNotMatch(minutes,/先の会議|別部署会議秘密/);
 for(const query of ["view=bad","view=all&view=minutes","offset=1e2"])assert.equal((await staffCollaborationFixture({kind:"meeting",query})).status,400);
 assert.equal((await staffCollaborationFixture({kind:"meeting",query:"department=OTHER"})).status,404);
 for(const opts of [{noAccess:true},{changed:true}])assert.equal((await staffCollaborationFixture({kind:"meeting",...opts})).status,403);
});
test("6-E staff hub preserves role context, shared navigation and feature access",async()=>{
 for(const key of ["work","contact","people","more"]){
 const r=await staffCollaborationFixture({kind:"hub:"+key});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/data-reborn="staff"/);
 assert.match(html,new RegExp('href="/staff/hub/'+key+'" aria-current="page"'));
 assert.match(html,/href="\/staff"/);assert.match(html,/href="\/staff\/search"/);
 if(key==="contact")assert.match(html,/href="\/staff\/meetings"/);
 if(key==="work")assert.doesNotMatch(html,/href="\/staff\/work"/);
 }
 assert.equal((await staffCollaborationFixture({kind:"hub:contact",changed:true})).status,403);
 assert.equal((await staffCollaborationFixture({kind:"hub:invalid"})).status,404);
});
if(process.env.REBORN_BROWSER==="1"){
 test("6-D/E organization, meeting and staff hubs fit mobile and desktop",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{const tab=await browser.newPage();
 for(const kind of ["org","meeting","hub:contact","hub:people"]){
 const r=await staffCollaborationFixture({kind});assert.equal(r.status,200);await tab.setContent(await r.text());
 for(const width of [320,390,600,720,981,1440]){
 await tab.setViewportSize({width,height:800});
 assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"collaboration overflow "+kind+" "+width);
 }
 }
 }finally{await browser.close()}
 });
}

async function adminRebornFixture({kind="home",system=false,unknown=false,zero=false,revoked=false,role="admin",query="",maintenance=false}={}){
 const id="10000000-0000-4000-8000-000000000001",session={id,role};
 const DB={prepare(sql){
 const first=async()=>{
 if(sql.includes("FROM sessions s"))return revoked?null:session;
 if(sql.includes("SELECT 1 AS allowed WHERE"))return system?{allowed:1}:null;
 if(sql.includes("sqlite_master"))return {n:system?3:0};
 if(sql.includes("AS open_count"))return {open_count:zero?0:5,overdue:zero?0:2,due_today:zero?0:1,assigned:zero?0:3};
 if(sql.includes("AS pending")&&sql.includes("AS collab"))return {pending:zero?0:3,collab:zero?0:1};
 if(sql.includes("AS active")&&sql.includes("AS invited"))return {active:12,invited:2,suspended:1};
 if(unknown&&sql.includes("avatar_requests"))throw Error("offline");
 if(sql.includes("COUNT("))return {n:zero?0:1};
 throw Error("Unexpected admin query: "+sql);
 };
 const all=async()=>({results:[]});
 return {first,all,bind(){return {first,all}}};
 }};
 const e={...env,DB,PORTAL_BUSINESS_NAVIGATION_ENABLED:"true",...(maintenance?{PORTAL_MAINTENANCE:"true"}:{})};
 if(kind==="home")return await adminOverview(e,session);
 if(kind==="review"){
 const saved=globalThis.fetch;try{globalThis.fetch=async()=>Response.json([]);return await reviewPage(e);}finally{globalThis.fetch=saved}
 }
 const url=new URL("https://portal.invalid/admin/approval-center?"+query),request=new Request(url,{headers:{Cookie:"__Host-poppoo_session="+"a".repeat(64)}});
 return await businessNavigationPage(e,request,session,url,"admin",true);
}
test("7-A admin home prioritizes work, preserves unknown counts and system-only links",async()=>{
 const r=await adminRebornFixture();assert.equal(r.status,200);const html=await r.text();
 const panel=html.match(/<section class="rb-staff-panel" id="rb-admin-priority">.*?<\/section>/s)[0];
 assert.ok(panel.indexOf("期限超過の運営タスク")<panel.indexOf("未審査・未処理の主要申請"));
 assert.match(panel,/Discord通知の要確認/);assert.doesNotMatch(html,/href="\/admin\/system-monitor"/);
 assert.match(await (await adminRebornFixture({system:true})).text(),/href="\/admin\/system-monitor"/);
 assert.match(await (await adminRebornFixture({unknown:true})).text(),/取得不可/);
 assert.match(await (await adminRebornFixture({zero:true})).text(),/現在、優先対応として表示する項目はありません/);
 assert.equal((await adminRebornFixture({role:"member"})).status,403);
});
test("7-B approval filters keep recovery separate, distinguish unknown and check live access",async()=>{
 const r=await adminRebornFixture({kind:"approval",query:"category=approval"});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/id="rb-approval-approval"/);assert.doesNotMatch(html,/id="rb-approval-recovery"/);
 assert.match(html,/href="\/admin\/reviews#rb-review-profile"/);assert.match(html,/href="\/admin\/reviews#rb-review-images"/);
 const recovery=await (await adminRebornFixture({kind:"approval",query:"category=recovery"})).text();
 assert.match(recovery,/id="rb-approval-recovery"/);assert.doesNotMatch(recovery,/id="rb-approval-approval"|href="\/admin\/news-reservations"/);
 assert.match(recovery,/href="\/admin\/reviews#ox-review-history"/);
 assert.match(await (await adminRebornFixture({kind:"approval",system:true})).text(),/href="\/admin\/news-reservations"/);
 assert.match(await (await adminRebornFixture({kind:"approval",unknown:true})).text(),/取得不可/);
 for(const query of ["category=bad","category=all&category=approval","view=bad"])assert.equal((await adminRebornFixture({kind:"approval",query})).status,400);
 for(const opts of [{revoked:true},{role:"member"},{maintenance:true}])assert.equal((await adminRebornFixture({kind:"approval",...opts})).status,403);
 const review=await (await adminRebornFixture({kind:"review"})).text();
 for(const id of ["rb-review-profile","rb-review-images","ox-review-history"])assert.ok(review.includes('id="'+id+'"'));
});
if(process.env.REBORN_BROWSER==="1"){
 test("7-A/B admin home and approval workspaces fit mobile and desktop",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{const tab=await browser.newPage();
 for(const kind of ["home","approval","review"]){
 const r=await adminRebornFixture({kind});assert.equal(r.status,200);await tab.setContent(await r.text());
 for(const width of [320,390,600,720,981,1440]){
 await tab.setViewportSize({width,height:800});
 assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"admin overflow "+kind+" "+width);
 }
 }
 }finally{await browser.close()}
 });
}

async function adminPeopleFixture({kind="accounts",query="",system=false,many=false,offline=false}={}){
 const uid=n=>"10000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const rows=[
 {id:uid(1),member_id:"alice",email:"alice@example.invalid",role:"member",status:"active",archived:0},
 {id:uid(2),member_id:"bob",email:"bob@example.invalid",role:"member",status:"invited",archived:0},
 {id:uid(3),member_id:"charlie",email:"charlie@example.invalid",role:"member",status:"suspended",archived:0},
 {id:uid(4),member_id:"archive",email:"archive@example.invalid",role:"member",status:"suspended",archived:1},
 {id:uid(5),member_id:null,email:"staff@example.invalid",role:"admin",status:"active",archived:0}
 ];
 if(many)for(let i=10;i<65;i++)rows.push({id:uid(i),member_id:"extra"+i,email:"extra"+i+"@example.invalid",role:"member",status:"active",archived:0});
 const members=[{id:"alice",name:"Alice <test>",published:true},{id:"bob",name:"Bob",published:true},{id:"charlie",name:"Charlie",published:true},{id:"new",name:"未発行メンバー",published:true}];
 const DB={prepare(sql){
 const all=async()=>{
 if(sql.includes("LEFT JOIN account_deletions"))return {results:rows};
 if(sql.startsWith("SELECT id,member_id,status FROM accounts"))return {results:rows.filter(r=>r.role==="member")};
 if(sql.startsWith("SELECT a.member_id,a.status,"))return {results:rows.filter(r=>r.role==="member").map(r=>({...r,activities:0,profile_pending:0,image_pending:0,app_pending:0}))};
 return {results:[]};
 };
 const first=async(...args)=>sql.startsWith("SELECT id,member_id,status,created_at FROM accounts")?rows.find(r=>r.id===args[0]&&r.role==="member")??null:{last_login:null};
 return {all,first,bind(...args){return {all,first:()=>first(...args)}}};
 }};
 const saved=globalThis.fetch;
 try{
 globalThis.fetch=async input=>{if(offline)throw Error("offline");return Response.json(String(input).includes("schedule.json")?[]:members)};
 const url=new URL("https://portal.invalid/admin/"+kind+"?"+query.replaceAll("ALICE_ID",uid(1)));
 if(kind==="accounts")return await adminPage(DB,"",200,true,"",system,false,url);
 if(kind==="activity-report")return await activityReport({...env,DB},url);
 return await memberDossier({...env,DB},url);
 }finally{globalThis.fetch=saved}
}
test("7-C accounts filter names and status, retain paging, and restrict archived controls",async()=>{
 const r=await adminPeopleFixture({query:"q="+encodeURIComponent("ＡＬＩＣＥ")+"&state=active"});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/Alice &lt;test&gt;/);assert.match(html,/該当 1件/);assert.doesNotMatch(html,/bob@example\.invalid|archive@example\.invalid|削除済み（履歴保持）/);
 assert.match(html,/href="\/admin\/dossier\?member=/);
 const stopped=await (await adminPeopleFixture({query:"state=suspended",system:true})).text();assert.match(stopped,/charlie@example\.invalid/);assert.match(stopped,/削除済み（履歴保持）/);assert.match(stopped,/href="\/admin\/account-delete\?id=/);
 const page=await (await adminPeopleFixture({query:"role=member&state=active",many:true})).text();assert.match(page,/該当 56件/);assert.match(page,/state=active&amp;role=member&amp;offset=50/);
 const second=await (await adminPeopleFixture({query:"role=member&state=active&offset=50",many:true})).text();assert.match(second,/前の50件/);assert.doesNotMatch(second,/alice@example\.invalid/);
 for(const query of ["role=bad","state=bad","q=a&q=b","offset=1e2"])assert.equal((await adminPeopleFixture({query})).status,400);
 assert.match(await (await adminPeopleFixture({query:"q=alice",offline:true})).text(),/公開メンバー情報を取得できません/);
});
test("7-C dossier and activity report link account workspaces without changing private history rules",async()=>{
 const r=await adminPeopleFixture({kind:"dossier",query:"q=alice"});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/Alice &lt;test&gt;/);assert.doesNotMatch(html,/>Bob<|未発行メンバー/);assert.match(html,/該当 1件/);
 const unregistered=await (await adminPeopleFixture({kind:"dossier",query:"q=new"})).text();assert.match(unregistered,/未発行メンバー/);
 const detail=await (await adminPeopleFixture({kind:"dossier",query:"member=ALICE_ID"})).text();assert.match(detail,/href="\/admin\/accounts\?q=/);assert.match(detail,/非公開の活動メモ本文はカルテに表示しません/);
 const report=await (await adminPeopleFixture({kind:"activity-report",query:"month=2026-12"})).text();assert.match(report,/href="\/admin\/dossier\?q=alice"/);
 assert.equal((await adminPeopleFixture({kind:"dossier",query:"member=ALICE_ID&member=ALICE_ID"})).status,400);
 assert.equal((await adminPeopleFixture({kind:"activity-report",query:"month=2026-12&month=2026-11"})).status,400);
});
if(process.env.REBORN_BROWSER==="1"){
 test("7-C account, dossier and activity workspaces fit mobile and desktop",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{const tab=await browser.newPage();
 for(const [kind,query] of [["accounts",""],["dossier",""],["dossier","member=ALICE_ID"],["activity-report","month=2026-12"]]){
 const r=await adminPeopleFixture({kind,query});assert.equal(r.status,200);await tab.setContent(await r.text());
 for(const width of [320,390,600,720,981,1440]){
 await tab.setViewportSize({width,height:800});
 assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"people overflow "+kind+" "+width);
 }
 }
 }finally{await browser.close()}
 });
}

async function adminTasksFixture({kind="tasks",query="",system=false,role="admin",many=false}={}){
 const uid=n=>"10000000-0000-4000-8000-"+String(n).padStart(12,"0"),id=uid(1),other=uid(2),member=uid(3),today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 const db=new DatabaseSync(":memory:");
 db.exec(`
 CREATE TABLE accounts(id TEXT,email TEXT,member_id TEXT,role TEXT,status TEXT);
 CREATE TABLE operations_tasks(id TEXT,title TEXT,body TEXT,priority TEXT,status TEXT,due_date TEXT,assignee_id TEXT,member_account_id TEXT,version INTEGER,updated_at TEXT);
 CREATE TABLE operations_recurring_templates(id TEXT,title TEXT,body TEXT,priority TEXT,cadence TEXT,anchor_date TEXT,assignee_id TEXT,enabled INTEGER,revision INTEGER,created_at TEXT);
 CREATE TABLE operations_recurring_occurrences(template_id TEXT,task_id TEXT,occurrence_date TEXT,created_at TEXT);
 CREATE TABLE portal_notices(id TEXT,title TEXT,body TEXT,published INTEGER,created_at TEXT);
 CREATE TABLE member_applications(id TEXT,kind TEXT,body TEXT,status TEXT,review_note TEXT,created_at TEXT,account_id TEXT);
 CREATE TABLE collab_publication_jobs(request_id TEXT,state TEXT,commit_sha TEXT);
 `);
 try{
 const accounts=db.prepare("INSERT INTO accounts VALUES(?,?,?,?,?)");accounts.run(id,"admin@example.invalid",null,"admin","active");accounts.run(other,"other@example.invalid",null,"admin","active");accounts.run(member,"member@example.invalid","MEMBER-A","member","active");
 const ins=db.prepare("INSERT INTO operations_tasks VALUES(?,?,?,?,?,?,?,?,?,?)");
 for(const [n,title,priority,status,due,owner] of [[10,"自分の期限超過 <test>","high","open","2000-01-01",id],[11,"自分の本日期限","normal","doing",today,id],[12,"他の担当案件","high","open","2000-01-01",other],[13,"未割当案件","low","open","",null],[14,"完了済案件","high","done","2000-01-01",id]])ins.run(uid(n),title,"長文"+"X".repeat(300),priority,status,due,owner,member,1,today);
 if(many)for(let i=100;i<155;i++)ins.run(uid(i),"追加タスク"+i,"body","high","open","2000-01-01",id,member,1,today);
 const DB={prepare(sql){
 const first=(...args)=>sql.includes("SELECT 1 AS allowed WHERE")?(system?{allowed:1}:null):db.prepare(sql).get(...args)||null;
 const all=(...args)=>({results:db.prepare(sql).all(...args)});
 return {async first(){return first()},async all(){return all()},bind(...args){return {async first(){return first(...args)},async all(){return all(...args)}}}};
 }};
 const e={...env,DB,PORTAL_RECURRING_OPERATIONS_ENABLED:"true"},session={id,role};
 if(kind==="recurring")return await recurringOperationsPage(e,session);
 if(kind==="operations")return await operationsPage(e,session);
 return await tasksPage(e,new URL("https://portal.invalid/admin/tasks?"+query.replaceAll("MEMBER_ID",member)),session);
 }finally{db.close()}
}
test("7-D task filters combine assignee priority deadline and member, with stable pagination",async()=>{
 const r=await adminTasksFixture({query:"owner=mine&priority=high&due=overdue&member=MEMBER_ID"});assert.equal(r.status,200);const html=await r.text();
 assert.match(html,/自分の期限超過 &lt;test&gt;/);assert.match(html,/該当 1件/);assert.doesNotMatch(html,/他の担当案件|自分の本日期限|未割当案件|完了済案件/);
 const today=await (await adminTasksFixture({query:"due=today"})).text();assert.match(today,/自分の本日期限/);assert.doesNotMatch(today,/自分の期限超過 &lt;test&gt;/);
 const unassigned=await (await adminTasksFixture({query:"owner=unassigned&due=none"})).text();assert.match(unassigned,/未割当案件/);
 const page=await (await adminTasksFixture({query:"owner=mine&priority=high&due=overdue",many:true})).text();assert.match(page,/該当 56件/);assert.match(page,/owner=mine&amp;priority=high&amp;due=overdue&amp;offset=50/);
 for(const query of ["owner=bad","due=bad","priority=bad","owner=mine&owner=all","offset=1e2"])assert.equal((await adminTasksFixture({query})).status,400);
 assert.equal((await adminTasksFixture({role:"member"})).status,403);
});
test("7-D operations and recurring workspaces preserve system-only access and section anchors",async()=>{
 const tasks=await (await adminTasksFixture({system:true})).text();assert.match(tasks,/href="\/admin\/recurring"/);
 assert.doesNotMatch(await (await adminTasksFixture()).text(),/href="\/admin\/recurring"/);
 assert.equal((await adminTasksFixture({kind:"recurring"})).status,403);
 const recurring=await adminTasksFixture({kind:"recurring",system:true});assert.equal(recurring.status,200);assert.match(await recurring.text(),/id="rb-recurring-history"/);
 const operations=await adminTasksFixture({kind:"operations"});assert.equal(operations.status,200);const html=await operations.text();
 for(const anchor of ["ox-notice-new","rb-admin-notices","ox-applications"])assert.ok(html.includes('id="'+anchor+'"'));
 assert.equal((await adminTasksFixture({kind:"operations",role:"member"})).status,403);
});
if(process.env.REBORN_BROWSER==="1"){
 test("7-D task, operations and recurring workspaces fit mobile and desktop",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{const tab=await browser.newPage();for(const kind of ["tasks","operations","recurring"]){
 const r=await adminTasksFixture({kind,system:true});assert.equal(r.status,200);await tab.setContent(await r.text());
 for(const width of [320,390,600,720,981,1440]){await tab.setViewportSize({width,height:800});assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"operations overflow "+kind+" "+width);}
 }}finally{await browser.close()}
 });
}

async function cmsRebornFixture(kind,{role="admin",system=true,enabled=true}={}){
 const DB={prepare(sql){const first=async()=>sql.includes("SELECT 1 AS allowed WHERE")?(system?{allowed:1}:null):sql.includes("sqlite_master")?{n:3,ready:1}:null;
 const all=async()=>({results:[]});return {first,all,bind(){return {first,all}}};}};
 const e={...env,DB,PORTAL_OFFICIAL_PROJECTS_ENABLED:"true",PORTAL_MEDIA_INTAKE_ENABLED:enabled?"true":"false",PORTAL_MEDIA_PUBLICATION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"fixture-only",MEDIA_KV:{get(){},put(){},delete(){}}};
 const session={id:"10000000-0000-4000-8000-000000000001",role};
 if(kind==="media")return cmsMediaPortalGet(e,session,new URL("https://portal.invalid/admin/cms-media"));
 if(kind==="news")return scheduledNewsPage(e,session);
 if(kind==="recovery")return projectRecoveryPage(e,session);
 return officialProjectsPage(e,session,new URL("https://portal.invalid/admin/projects"),true);
}
test("7-E CMS sections and role restrictions",async()=>{
 for(const [kind,anchors] of [["media",["rb-cms-upload","rb-cms-images","rb-cms-jobs","rb-cms-cleanup"]],["news",["rb-news-status","rb-news-create","rb-news-list"]],["projects",["rb-project-create","rb-project-list"]],["recovery",["rb-project-reservations","rb-project-recovery"]]]){
 const r=await cmsRebornFixture(kind);assert.equal(r.status,200,kind);const html=await r.text();
 for(const id of anchors)assert.ok(html.includes('id="'+id+'"'),id);
 assert.equal((await cmsRebornFixture(kind,{role:"member"})).status,403);
 if(kind!=="media")assert.equal((await cmsRebornFixture(kind,{system:false})).status,403);
 }
 assert.equal((await cmsRebornFixture("media",{enabled:false})).status,403);
});
if(process.env.REBORN_BROWSER==="1"){
 test("7-E CMS portal workspaces fit mobile and desktop",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{const tab=await browser.newPage();for(const kind of ["media","news","projects","recovery"]){
 const r=await cmsRebornFixture(kind);assert.equal(r.status,200);await tab.setContent(await r.text());
 for(const width of [320,390,720,981,1440]){await tab.setViewportSize({width,height:800});assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),kind+" "+width);}
 }}finally{await browser.close()}
 });
}

async function systemRebornFixture(kind,{role="admin",system=true,assigner=system,enabled=true,unknown=false}={}){
 const DB={prepare(sql){const first=async()=>{
 if(sql.includes("SELECT 1 AS allowed WHERE"))return system?{allowed:1}:null;
 if(sql.includes("FROM management_assignment_actors"))return assigner?{allowed:1}:null;
 if(sql.includes("AS total")&&sql.includes("AS candidates"))return {total:1,candidates:0,missing:1};
 if(sql.includes("COUNT(")){if(unknown&&sql.includes("FROM publication_jobs"))throw Error("fixture unavailable");return {n:sql.includes("FROM publication_jobs")?2:0};}
 return null;
 };const all=async()=>({results:[]});return {first,all,bind(){return {first,all}}};}};
 const e={...env,DB,PORTAL_MANAGEMENT_ENABLED:enabled?"true":"false",PORTAL_ORGANIZATION_ENABLED:enabled?"true":"false",PORTAL_INCIDENT_CENTER_ENABLED:enabled?"true":"false",PORTAL_CONFIG_HISTORY_ENABLED:enabled?"true":"false"},session={id:"10000000-0000-4000-8000-000000000001",role};
 if(kind==="administrators")return administratorsPage(e,session);
 if(kind==="management")return managementAdminPage(e,session);
 if(kind==="organization")return organizationAdminPage(e,session);
 if(kind==="monitor")return adminSystemMonitor(e,session);
 if(kind==="recovery")return adminRecoveryCenter(e,session);
 if(kind==="diagnostics")return adminDiagnosticsPage(e,session);
 if(kind==="config")return configHistoryPage(e,session);
 return auditPage(DB,new URLSearchParams(),session);
}
const systemRebornAnchors={administrators:["rb-admin-invite","rb-admin-authority-list"],management:["rb-manager-roster","rb-manager-workload","assignments"],organization:["rb-org-chart","rb-org-departments","rb-org-staff","rb-org-history"],monitor:["rb-system-status","rb-system-features","rb-system-recovery"],recovery:["rb-recovery-mode","rb-recovery-jobs","rb-recovery-account","rb-recovery-procedure"],diagnostics:["rb-diagnostics-attention","rb-diagnostics-unknown","rb-diagnostics-clear","rb-diagnostics-disabled"],config:["rb-config-current","rb-config-record","rb-config-history"],audit:["rb-audit-filter","rb-audit-results"]};
test("7-F system workspaces preserve section links and system authority",async()=>{
 for(const [kind,anchors] of Object.entries(systemRebornAnchors)){
 const r=await systemRebornFixture(kind);assert.equal(r.status,200,kind);const html=await r.text();
 for(const id of anchors)assert.ok(html.includes('id="'+id+'"'),id);
 if(kind!=="audit"){assert.equal((await systemRebornFixture(kind,{role:"member"})).status,403,kind);assert.equal((await systemRebornFixture(kind,{system:false})).status,403,kind);}
 }
 for(const kind of ["management","organization","config"])assert.equal((await systemRebornFixture(kind,{enabled:false})).status,403,kind);
 const delegated=await systemRebornFixture("management",{system:false,assigner:true});assert.equal(delegated.status,200);assert.match(await delegated.text(),/統括責任者：担当割当のみ操作可能/);
});
test("7-F diagnostics distinguish positive, unavailable, zero and disabled results",async()=>{
 const html=await (await systemRebornFixture("diagnostics",{unknown:true,enabled:false})).text();
 const section=id=>html.match(new RegExp('id="rb-diagnostics-'+id+'">[\\s\\S]*?</section>'))?.[0]||"";
 assert.match(section("unknown"),/プロフィール・画像の処理中ジョブ/);
 assert.match(section("unknown"),/取得不可/);
 assert.match(section("clear"),/0 件/);
 assert.match(section("disabled"),/主担当マネージャー未割当/);
 const positive=await (await systemRebornFixture("diagnostics")).text();
 assert.match(positive,/2 件（要確認）/);
});
if(process.env.REBORN_BROWSER==="1"){
 test("7-F system workspaces fit mobile and desktop",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{const tab=await browser.newPage();for(const kind of Object.keys(systemRebornAnchors)){
 const r=await systemRebornFixture(kind);assert.equal(r.status,200);await tab.setContent(await r.text());
 for(const width of [320,390,720,981,1440]){await tab.setViewportSize({width,height:800});assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),kind+" "+width);}
 }}finally{await browser.close()}
 });
}

test("7-G admin menu contains unique direct shortcuts and restricts system-only destinations",async()=>{
 for(const system of [false,true]){
 const response=await adminRebornFixture({system});assert.equal(response.status,200);
 const html=await response.text(),menu=html.split('id="admin-menu"')[1];assert.ok(menu);
 const paths=[...menu.matchAll(/<a class="portal-tile overview-shortcut" href="([^"]+)"/g)].map(m=>m[1]);
 assert.ok(paths.length>10);
 assert.equal(paths.length,new Set(paths).size,"duplicate admin menu destinations");
 for(const path of ["/admin/accounts","/admin/reviews","/admin/tasks","/admin/messages","/admin/dossier","/admin/audit","/admin/operations#ox-notice-new"])assert.ok(paths.includes(path),path);
 for(const path of ["/admin/administrators","/admin/system-monitor","/admin/diagnostics","/admin/recovery-center","/admin/news-reservations"])assert.equal(paths.includes(path),system,path);
 }
});
test("7-G admin and CMS workspaces preserve unique section anchors and internal jump targets",async()=>{
 const pages=[
 ["home",()=>adminRebornFixture({system:true})],
 ["approval",()=>adminRebornFixture({kind:"approval",system:true})],
 ["reviews",()=>adminRebornFixture({kind:"review"})],
 ...["accounts","activity-report"].map(kind=>[kind,()=>adminPeopleFixture({kind,system:true})]),
 ...["tasks","operations","recurring"].map(kind=>[kind,()=>adminTasksFixture({kind,system:true})]),
 ...["media","news","projects","recovery"].map(kind=>["cms:"+kind,()=>cmsRebornFixture(kind)]),
 ...Object.keys(systemRebornAnchors).map(kind=>["system:"+kind,()=>systemRebornFixture(kind)])
 ];
 for(const [name,render] of pages){
 const response=await render();assert.equal(response.status,200,name);
 const html=await response.text();
 const ids=[...html.matchAll(/<[^>]+\sid="((?:rb-|ox-|admin-)[^"]+|assignments)"/g)].map(m=>m[1]);
 const jumps=[...html.matchAll(/<a\b[^>]*\shref="#((?:rb-|ox-|admin-)[^"]+|assignments)"/g)].map(m=>m[1]);
 for(const id of jumps)assert.equal(ids.filter(x=>x===id).length,1,name+" #"+id);
 }
});

if(process.env.REBORN_BROWSER==="1"){
 test("8-B semantic surfaces use readable theme colors in all four portals",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{
 const tab=await browser.newPage({viewport:{width:1440,height:900}});
 const content='<section class="rb-staff-panel"><h2>配色検証</h2><article>カード</article><div class="portal-metric"><strong>12</strong></div><div class="portal-metric overview-attention"><strong>要確認</strong></div><p class="portal-status is-error">エラー</p><div class="chat-incoming chat-bubble"><pre>受信</pre></div><div class="chat-own chat-bubble"><pre>送信</pre></div><nav class="rb-manager-detail-actions"><a href="#sample">移動</a></nav><label>入力<input aria-invalid="true"></label></section>';
 for(const surface of surfaces){
 const response=fixture(surface,content);
 await tab.setContent(await response.text());
 for(const theme of ["light","dark"]){
 await tab.evaluate(theme=>document.documentElement.dataset.rbTheme=theme,theme);
 const result=await tab.evaluate(()=>{
 const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number);
 const luminance=value=>rgb(value).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const ratio=(fg,bg)=>{const a=luminance(fg),b=luminance(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
 const checks=[".rb-staff-panel",".rb-staff-panel article",".portal-metric strong",".overview-attention strong",".portal-status.is-error",".chat-incoming pre",".chat-own pre",".rb-manager-detail-actions a"];
 return checks.map(selector=>{
 const el=document.querySelector(selector),style=getComputedStyle(el);
 let ancestor=el,bg=getComputedStyle(ancestor).backgroundColor;
 while((bg==="rgba(0, 0, 0, 0)"||bg==="transparent")&&ancestor.parentElement){ancestor=ancestor.parentElement;bg=getComputedStyle(ancestor).backgroundColor}
 return {selector,ratio:ratio(style.color,bg)};
 });
 });
 for(const {selector,ratio} of result)assert.ok(ratio>=4.5,surface[0]+" "+theme+" "+selector+" contrast "+ratio);
 }
 }
 }finally{await browser.close()}
 });
}

if(process.env.REBORN_BROWSER==="1"){
 test("8-C long content, local table scrolling and touch navigation survive breakpoint boundaries",async()=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch();
 try{
 const tab=await browser.newPage({hasTouch:true});
 const long="長い管理項目"+"X".repeat(180);
 const content='<nav class="rb-manager-detail-actions"><a href="#rb-layout-target">'+long+'</a><a href="#rb-layout-target">詳細を確認</a></nav><section class="rb-staff-panel" id="rb-layout-target"><h2>表示確認</h2><pre>'+long+'</pre><div class="rb-system-table-scroll" tabindex="0" role="region" aria-label="設定一覧"><table><thead><tr><th>機能</th><th>環境変数</th><th>状態</th></tr></thead><tbody><tr><td>設定</td><td>'+long+'</td><td>有効</td></tr></tbody></table></div><label>確認<input type="text" value="'+long+'"></label><button type="button">確認</button></section>';
 for(const surface of surfaces){
 await tab.setContent(await fixture(surface,content).text());
 for(const width of [320,390,540,541,720,721,980,981,1440]){
 await tab.setViewportSize({width,height:800});
 const result=await tab.evaluate(()=>{
 const wrapper=document.querySelector(".rb-system-table-scroll"),table=wrapper.querySelector("table"),link=document.querySelector(".rb-manager-detail-actions a"),input=document.querySelector("#rb-layout-target input"),r=link.getBoundingClientRect();
 return {width:innerWidth,document:document.documentElement.scrollWidth,wrapper:wrapper.clientWidth,scroll:wrapper.scrollWidth,tableDisplay:getComputedStyle(table).display,linkWidth:r.width,linkHeight:r.height,font:getComputedStyle(input).fontSize,anchor:getComputedStyle(document.querySelector("#rb-layout-target")).scrollMarginBlockStart};
 });
 assert.ok(result.document<=width,surface[0]+" overflow "+width);
 assert.equal(result.tableDisplay,"table");
 assert.ok(result.linkWidth<=width&&result.linkHeight>=44,surface[0]+" touch target "+width);
 assert.equal(result.anchor,"16px");
 if(width<=720){assert.equal(result.font,"16px");}
 if(width===320){assert.ok(result.scroll>result.wrapper,surface[0]+" local scroll");await tab.locator(".rb-system-table-scroll").evaluate(el=>{el.scrollLeft=100});assert.ok(await tab.locator(".rb-system-table-scroll").evaluate(el=>el.scrollLeft>0));}
 }
 }
 }finally{await browser.close()}
 });
}


test("8-D entitlement changes across requests invalidate chooser and saved destination",async()=>{
 for(const role of ["member","admin"]){
  const home=role==="admin"?"/admin":"/";
  const account={id:"fixture",role};
  const allowed={...switchEnv,DB:dbFor(role,true,true,true)};
  for(const [start,path] of [["staff","/staff"],["manager","/manager"],["integration","/account/integration"]]){
   const saved=await saveStart(allowed,account,new URLSearchParams({start}));
   assert.equal(saved.status,303);
   const req=loginRequest(saved.headers.get("set-cookie").split(";")[0]);
   assert.equal(await loginDestination(allowed,req,account),path);
   const revoked=dbFor(role,false,false,false);
   const denied={...switchEnv,DB:revoked};
   const menu=await menuRequest(revoked);
   assert.equal(menu.status,200);
   assert.deepEqual((await menu.json()).items.map(x=>x.href),[home]);
   assert.equal(await loginDestination(denied,req,account),home);
   assert.equal((await saveStart(denied,account,new URLSearchParams({start}))).status,403);
   assert.equal((await menuRequest(dbFor(null))).status,303);
  }
 }
});
test("8-D chooser fails closed on registry errors without exposing account data",async()=>{
 for(const role of ["member","admin"]){
  const DB=dbFor(role,true,true,true);
  const broken={prepare(sql){if(sql.includes("FROM sessions s"))return DB.prepare(sql);return {bind(){return {async first(){throw Error("private-registry-error")}}}}}};
  const response=await menuRequest(broken);
  const body=await response.text();
  assert.doesNotMatch(body,/private-registry-error|fixture|\/account\/switch/);
  if(response.status===200){
   assert.deepEqual(JSON.parse(body).items.map(x=>x.href),[role==="admin"?"/admin":"/"]);
  }else assert.ok(response.status>=400&&response.status<600);
 }
});


if(process.env.REBORN_BROWSER==="1"){
 test("8-E cross-portal real workspace navigation and accessibility smoke matrix",async()=>{
  const {chromium}=await import("playwright"),browser=await chromium.launch();
  try{
   const tab=await browser.newPage();
   const workspaces=[
    ["member",async()=>await homeFixture()],
    ["member",async()=>await homeFixture({screen:"schedule"})],
    ["member",async()=>await profileFixture({state:"draft"})],
    ["manager",async()=>await managerFixture()],
    ["staff",async()=>await staffRebornFixture()],
    ["admin",async()=>await adminRebornFixture({system:true})],
    ["admin",async()=>await adminTasksFixture({system:true})],
    ["admin",async()=>await cmsRebornFixture("media")]
   ];
   for(const [context,render] of workspaces){
    const result=await render();
    if(result instanceof Response)assert.equal(result.status,200,context);
    const html=result instanceof Response?await result.text():result;
    assert.equal(typeof html,"string",context);
    await tab.setContent(html);
    for(const width of [390,1440]){
     await tab.setViewportSize({width,height:900});
     for(const theme of ["light","dark"]){
      await tab.evaluate(theme=>document.documentElement.dataset.rbTheme=theme,theme);
      const state=await tab.evaluate(()=>({
       context:document.querySelector("[data-reborn]")?.getAttribute("data-reborn")||document.documentElement.dataset.reborn,
       main:document.querySelectorAll("#portal-main").length,
       title:document.querySelectorAll("#portal-page-title").length,
       skip:!!document.querySelector('a[href="#portal-main"]'),
       overflow:document.documentElement.scrollWidth>innerWidth,
       unsafe:[...document.querySelectorAll('form[method="post"]')].filter(f=>!f.querySelector('input[name="csrf"]')).map(f=>f.getAttribute("action"))
      }));
      assert.equal(state.context,context);
      assert.equal(state.main,1);assert.equal(state.title,1);assert.ok(state.skip);
      assert.equal(state.overflow,false,context+" "+width+" "+theme);
      assert.deepEqual(state.unsafe,[],context);
     }
    }
   }
  }finally{await browser.close()}
 });
}

test("rank bookmark is unavailable while feature disabled and login returns home",async()=>{
 const disabled={...loginModel,POPPOO_LIVER_RANK_ENABLED:"false"};
 const response=await handleRequest(new Request("https://portal.invalid/member/rank",{headers:{Accept:"text/html"}}),disabled);
 assert.equal(response.status,404);
 assert.equal(await loginDestination(disabled,new Request("https://portal.invalid/login?open=liverRank"),{role:"member",id:"fixture"},null),"/");
});

test("member directory preserves fragment destinations without requiring script execution",async()=>{
 const html=await homeFixture();
 const links=html.match(/<nav class="rb-sections" aria-label="機能一覧">(.*?)<\/nav>/s)[1];
 const ids=Array.from(links.matchAll(/href="#([^"]+)"/g),m=>m[1]);
 assert.deepEqual(ids,["mx-activity","mx-contact","mx-profile","mx-other"]);
 for(const id of ids){
  assert.equal(html.split('id="'+id+'"').length,2);
  assert.ok(html.includes('<section class="portal-section mx-hub" id="'+id+'"'));
 }
 assert.doesNotMatch(await page("login").text(),/rb-menu-body|rb-directory|rb-filter/);
});
test("communication pages share member navigation and respect independent optional features",async()=>{
 const {sql,gateway,session,messages}=contactFixture();
 const tabs=html=>html.match(/<nav class="rb-sections" aria-label="連絡の切り替え">(.*?)<\/nav>/s)[1];
 try{
  sql.exec("CREATE TABLE communication_surveys(id TEXT,recipient_id TEXT,state TEXT,created_at TEXT,title TEXT,deadline INTEGER); CREATE TABLE communication_survey_answers(survey_id TEXT,account_id TEXT,answer_json TEXT,updated_at TEXT)");
  gateway.PORTAL_COMMUNICATION_ENABLED="true";
  for(const center of [false,true])for(const surveys of [false,true]){
   gateway.PORTAL_COMMUNICATION_CENTER_ENABLED=String(center);
   gateway.PORTAL_SURVEYS_ENABLED=String(surveys);
   const expected=["/notices","/messages",...(center?["/communication-center?view=unread"]:[]),...(surveys?["/surveys"]:[])];
   const responses=[await noticesPage(gateway.DB,session,true,new URLSearchParams(),center,surveys),await messages()];
   if(center)responses.push(await communicationCenterPage(gateway,session));
   if(surveys)responses.push(await surveyPage(gateway,session,false));
   for(const [i,response] of responses.entries()){
    assert.equal(response.status,200);
    const html=await response.text(),nav=tabs(html);
    assert.deepEqual(Array.from(nav.matchAll(/href="([^"]+)"/g),m=>m[1]),expected);
    assert.equal(nav.split('aria-current="page"').length,2);
    assert.ok(nav.includes('href="'+expected[i]+'" aria-current="page"'));
    assert.match(html,/data-mx-tab="contact" href="\/messages" class="is-active"/);
    if(i>1)assert.ok(html.includes('<h1 id="portal-page-title">'+(expected[i]==="/surveys"?"アンケート":"通知センター")+'</h1>'));
   }
  }
 }finally{sql.close()}
});
if(process.env.REBORN_BROWSER==="1"){
 test("role menu filtering, member directory history and manager section selection",async()=>{
  const {chromium}=await import("playwright"),browser=await chromium.launch();
  try{
   const tab=await browser.newPage();
   const home=await homeFixture(),manager=await (await managerFixture()).text();
   await tab.route("**/*",r=>r.fulfill({contentType:"text/html",body:new URL(r.request().url()).pathname==="/manager"?manager:home}));
   for(const width of [320,390,720,721,1440]){
    await tab.setViewportSize({width,height:840});
    for(const surface of surfaces){
     await tab.setContent(await fixture(surface).text());
     const menu=tab.locator(width<=720?".portal-menu-toggle":".portal-desktop-menu");
     if(width<=720)await menu.locator("summary").click();
     const field=menu.locator('input[type="search"]');
     await field.fill("ｱｶｳﾝﾄ設定");
     assert.equal(await menu.locator(".portal-nav a:visible").count(),1);
     assert.equal(await menu.locator(".portal-nav a:visible").getAttribute("href"),"/account");
     await field.fill("該当なし");
     assert.equal(await menu.locator(".portal-nav-group:visible").count(),0);
     assert.match(await menu.locator(".rb-filter-status").innerText(),/該当する機能がありません/);
     await field.press("Escape");
     assert.ok(await menu.locator(".portal-nav a:visible").count()>1);
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
   }
   await tab.setViewportSize({width:390,height:844});
   await tab.goto("https://portal.invalid/#mx-contact");
   assert.equal(await tab.locator(".mx-hub:visible").getAttribute("id"),"mx-contact");
   await tab.locator('.rb-directory a[href="#mx-profile"]').click();
   await tab.locator("#mx-profile").waitFor({state:"visible"});
   assert.equal(await tab.locator(".mx-hub:visible").count(),1);
   await tab.goBack();
   await tab.locator("#mx-contact").waitFor({state:"visible"});
   await tab.goto("https://portal.invalid/manager#ox-manager-inbox");
   assert.equal(await tab.locator(".ox-bottom-nav [aria-current]").getAttribute("data-ox-tab"),"contact");
   await tab.locator('[data-ox-tab="meeting"]').click();
   await tab.locator('[data-ox-tab="meeting"][aria-current="location"]').waitFor();
   assert.equal(await tab.locator(".ox-bottom-nav [aria-current]").count(),1);
  }finally{await browser.close()}
 });
}

test("schedule combines live actions and rule changes without granting recurring access",async()=>{
 const html=await homeFixture({screen:"schedule",rows:[nextRegular,nextSolo]});
 for(const id of ["live-control","mx-schedule-list","mx-schedule-new","sc-rules","sc-new","sc-collab"]){
  assert.equal(html.split('id="'+id+'"').length,2,id);
  assert.ok(html.includes('href="#'+id+'"'),id);
 }
 const forms=Array.from(html.matchAll(/<form method="post" action="\/schedule\/recurring\/(save|exception)">(.*?)<\/form>/gs));
 assert.ok(forms.length>=4);
 for(const [,action,body] of forms){
  assert.match(body,/name="csrf"/);
  assert.match(body,/name="returnTo" value="schedule"/);
  assert.match(body,action==="save"?/name="revision"/:/name="exception_revision"/);
 }
 assert.match(html,/href="\/applications\?kind=collab#application-history"/);
 assert.match(await homeFixture({screen:"schedule",params:new URLSearchParams("rulesSaved=1")}),/class="rb-recurring" open/);
 const standalone=await homeFixture({screen:"recurring"});
 assert.doesNotMatch(standalone,/name="returnTo"/);
 for(const options of [{denied:true},{flags:{PORTAL_STREAMING_RECURRING_ENABLED:"false"}}]){
  const blocked=await homeFixture({screen:"schedule",...options});
  assert.doesNotMatch(blocked.split("<body")[1].split("<script")[0],/action="\/schedule\/recurring|href="#sc-rules"|action="\/schedule\/live/);
 }
 const degraded=await homeFixture({screen:"schedule",exceptionFailure:true});
 assert.match(degraded,/定時設定を取得できません/);
 assert.match(degraded,/href="\/schedule\/recurring"/);
 assert.match(degraded,/action="\/schedule\/save"/);
 assert.doesNotMatch(degraded,/action="\/schedule\/recurring\/save"/);
});
test("profile, media submissions and history share navigation with legacy fallback",async()=>{
 for(const [screen,path] of [["profile","/profile"],["media","/media"],["ledger","/media-center"]]){
  const html=await profileFixture({screen});
  const nav=html.match(/aria-label="プロフィールと申請">(.*?)<\/nav>/s)[1];
  assert.ok(nav.includes('href="'+path+'" aria-current="page"'));
  assert.match(nav,/href="\/member\/requests"/);
 }
 const old=await profileFixture({screen:"avatars",legacy:true});
 const nav=old.match(/aria-label="プロフィールと申請">(.*?)<\/nav>/s)[1];
 assert.match(nav,/href="\/avatars" aria-current="page"/);
 assert.doesNotMatch(nav,/href="\/media/);
 const admin=await memberSectionPage(env,"media")("reviews","",200,"admin").text();
 assert.doesNotMatch(admin,/プロフィールと申請/);
});
test("member activity links follow rank and support flags and do not mix account data",async()=>{
 const f=taskFixture();
 try{
  const records=await f.html("activity");
  assert.match(records,/href="\/activity\/summary"/);
  assert.doesNotMatch(records,/href="\/member\/rank"/);
  f.gateway.POPPOO_LIVER_RANK_ENABLED="true";
  const url=new URL("https://portal.invalid/activity/summary");
  const result=await memberActivitySummary(f.gateway,pfSession,url);
  const html=await result.text();
  assert.match(html,/href="\/activity\/summary" aria-current="page"/);
  assert.match(html,/href="\/member\/rank"/);
  assert.doesNotMatch(html,/別の所有者/);
  const rank=await memberSectionPage(f.gateway,"rank")("liverRank","",200,"rank").text();
  assert.match(rank,/href="\/member\/rank" aria-current="page"/);
  assert.match(rank,/href="\/activity\/summary"/);
  f.gateway.PORTAL_MEMBER_SUPPORT_ENABLED="false";
  assert.doesNotMatch(await f.html("activity"),/href="\/activity\/summary"/);
  assert.equal((await memberActivitySummary(f.gateway,pfSession,url)).status,403);
  const requests=await (await mxRequestsPage(f.gateway,pfSession)).text();
  assert.match(requests,/href="\/member\/requests" aria-current="page"/);
  assert.match(requests,/href="\/profile#mx-profile-history"/);
 }finally{f.sql.close()}
});
test("operations directories retain four unique targets, direct fragments and scoped priorities",async()=>{
 for(const [render,id] of [[managerFixture,"rb-manager-priority"],[staffRebornFixture,"rb-staff-priority"],[adminRebornFixture,"rb-admin-priority"]]){
  const html=await (await render()).text();
  const directory=html.split('<div class="rb-directory">')[1];
  const anchors=Array.from(directory.split("</nav>")[0].matchAll(/href="#([^"]+)"/g),m=>m[1]);
  assert.equal(anchors.length,4);
  assert.equal(new Set(anchors).size,4);
  for(const anchor of anchors)assert.equal(directory.split('id="'+anchor+'"').length,2,anchor);
  assert.ok(html.indexOf('id="'+id+'"')<html.indexOf('<div class="rb-directory">'));
  assert.doesNotMatch(directory,/href="\/admin\/system-monitor"/);
 }
});
if(process.env.REBORN_BROWSER==="1"){
 test("responsive operations shortcuts, history, authorized admin filtering and inline schedule editing",async()=>{
  const {chromium}=await import("playwright"),browser=await chromium.launch();
  try{
   const tab=await browser.newPage();
   tab.setDefaultTimeout(5000);
   const pages=new Map([
    ["/manager",await (await managerFixture()).text()],["/staff",await (await staffRebornFixture()).text()],
    ["/admin",await (await adminRebornFixture()).text()],["/schedule",await homeFixture({screen:"schedule"})]
   ]);
   await tab.route("**/*",r=>r.fulfill({contentType:"text/html",body:pages.get(new URL(r.request().url()).pathname)||""}));
   for(const width of [320,390,720,721,1440]){
    await tab.setViewportSize({width,height:820});
    for(const [route,priority] of [["/manager","rb-manager-priority"],["/staff","rb-staff-priority"],["/admin","rb-admin-priority"]]){
     await tab.goto("https://portal.invalid"+route);
     const links=tab.locator(".rb-directory > .rb-sections a");
     for(let i=0;i<4;i++){
      const link=links.nth(i),dest=await link.getAttribute("href");
      await link.click();
      await tab.locator(dest).waitFor({state:"visible"});
      assert.ok(await tab.locator("#"+priority).isVisible());
      assert.equal(await tab.locator(".rb-directory > :not(nav):visible").count(),1);
      assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+" "+width+" "+dest);
     }
    }
    const filter=tab.locator("#admin-menu input[type=search]");
    await filter.fill("メンバーカルテ");
    assert.ok(await tab.locator('#admin-menu a[href="/admin/dossier"]').isVisible());
    await filter.fill("存在しない機能");
    assert.equal(await tab.locator("#admin-menu a:visible").count(),0);
    await filter.press("Escape");
    assert.ok(await tab.locator("#admin-menu a:visible").count()>10);
    await tab.goto("https://portal.invalid/manager#ox-manager-handover");
    assert.ok(await tab.locator("#ox-manager-handover").isVisible());
    assert.equal(await tab.locator(".rb-directory > nav [aria-current]").getAttribute("href"),"#ox-manager-more");
    await tab.goto("https://portal.invalid/schedule");
    await tab.locator('#mx-schedule-new input[name="title"]').fill("編集中の単発配信");
    await tab.locator('.rb-sections a[href="#sc-rules"]').click();
    await tab.locator("#sc-new").waitFor({state:"visible"});
    await tab.locator('#sc-new input[name="start_time"]').fill("23:50");
    await tab.locator('#sc-new input[name="duration"]').fill("40");
    assert.match(await tab.locator("#sc-new .sc-preview").innerText(),/翌日 00:30/);
    assert.equal(await tab.locator('#mx-schedule-new input[name="title"]').inputValue(),"編集中の単発配信");
    assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"recurring "+width);
   }
  }finally{await browser.close()}
 });
}
