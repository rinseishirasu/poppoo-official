import assert from "node:assert/strict";
import fs from "node:fs";
const read=path=>fs.readFileSync(new URL("../"+path,import.meta.url),"utf8");
const site=read("assets/js/site.js"), about=read("about.html"), management=read("assets/js/management.js"), calendar=read("assets/js/anniversary.js");
const start=site.indexOf("function isManagementMember("), end=site.indexOf("// Member palette:",start);
assert.ok(start>=0&&end>start);
const {managementMembers}=new Function(site.slice(start,end)+";return {managementMembers};")();
const member={id:"a",name:"Public staff",published:true,isManagement:true};
const rows=[{...member,id:"ordinary",isManagement:false,roles:["代表"]},{...member,id:"hidden",published:false},{...member,id:"retired",isRetired:true},{...member,id:"invalid/id"},{...member,id:"late",managementSortOrder:"10"},{...member,id:"early",managementSortOrder:"1"},member];
assert.deepEqual(managementMembers(rows).map(x=>x.id),["early","late","a"]);
assert.deepEqual(managementMembers(null),[]);
assert.match(about,/id="management-team-list"/);
assert.match(about,/href="talents\.html"/);
for(const file of ["talents.html","assets/js/pages.js","assets/js/search.js","assets/js/management.js"]){
 assert.doesNotMatch(read(file),/\bt\.roles\b|role-filter|role-pill|management-role|member-category-filter|home-mosaic-category/,file);
}
assert.match(about,/assets\/js\/management\.js/);
assert.match(management,/loadPublicData\("data\/talents\.json"\)/);
assert.match(management,/orderedMembers\(talents\.filter/);
assert.doesNotMatch(management,/isManagement|managementMembers|managementSortOrder/);
assert.doesNotMatch(about,/代表者|盛り上げ会長|運営メンバー兼所属ライバー/);
assert.doesNotMatch(read("assets/js/search.js"),/settings\.(representative|chair)|代表者|盛り上げ会長/);
assert.match(calendar,/overview\.open = true/);
assert.match(calendar,/anniversary-day-count", events\.length/);
assert.match(calendar,/count\.setAttribute\("aria-hidden", "true"\)/);
assert.match(calendar,/events\.map\(publicAnniversaryTitle\)/);
assert.match(read("assets/css/anniversary.css"),/\.anniversary-day-count/);
console.log("PASS RC2 public roster eligibility, order, linkage, calendar count and accessibility source checks");

const schedule=read("schedule.html"), participation=read("assets/js/participation-events.js");
assert.ok(schedule.indexOf('id="schedule-list"')<schedule.indexOf('id="participation-events"'));
assert.match(schedule,/id="participation-jump" hidden/);
assert.match(participation,/jump.hidden=false/);
assert.match(participation,/scheduleParticipants\(s,membersForSchedule\)/);
assert.match(participation,/related.slice\(0,5\)/);
assert.match(participation,/new URLSearchParams\(\{member:e.memberId,day:s.date\}\)/);
console.log("PASS event placement, link and public participant source checks");

const eventHelpers=participation.slice(participation.indexOf("function publicEventKey("),participation.indexOf("(async function(){"));
const {publicActiveEvents,publicEventKey,publicEventRemaining,publicEventImage}=new Function(eventHelpers+";return {publicActiveEvents,publicEventKey,publicEventRemaining,publicEventImage}")();
const now=Date.parse("2026-12-10T00:00:00Z"),entry={id:"entry-a",masterId:"master-a",memberId:"a",published:true,title:"Event",style:"normal",start:"2026-12-09T00:00:00Z",end:"2026-12-11T00:00:00Z"};
assert.deepEqual(publicActiveEvents([entry,{...entry,published:false},{...entry,cancelled:true},{...entry,end:"2026-12-10T00:00:00Z"},{...entry,memberId:"retired"},{...entry,memberId:"hidden"},{...entry,start:"2026-12-09T00:00:00"}],[member,{id:"retired",published:true,isRetired:true},{id:"hidden",published:false}],now),[entry]);
assert.equal(publicEventKey(entry),"master-master-a");assert.equal(publicEventKey({...entry,masterId:""}),"entry-entry-a");assert.equal(publicEventRemaining(entry.end,now),1440);assert.equal(publicEventRemaining(entry.end,Date.parse(entry.end)+1),0);assert.equal(publicEventRemaining(entry.end,Date.parse(entry.end)-1),1);
assert.match(read("events.html"),/data-scope="events"/);
console.log("PASS public events eligibility, master linkage and countdown boundaries");

assert.equal(publicEventImage({...entry,masterImage:"assets/images/event-masters/master-a.webp"}),"assets/images/event-masters/master-a.webp");
assert.equal(publicEventImage({...entry,masterImage:"https://example.org/image.png"}),"");
assert.equal(publicEventImage({...entry,image:"assets/images/events/entry-a.png",masterImage:"assets/images/event-masters/master-a.webp"}),"assets/images/events/entry-a.png");

const activitySource=site.slice(site.indexOf("function activityDateKey("),site.indexOf("// Only the explicit member-level"));
const activities=new Function(activitySource+";return publicActivityRecords")();
const resultEntry={...entry,end:"2026-12-09T23:59:59Z",result:"1st",resultActivityApproved:true};
assert.equal(activities([member],[resultEntry],now)[0].description,"1st");
assert.equal(activities([member],[{...resultEntry,resultActivityApproved:false}, {...resultEntry,end:"2026-12-11T00:00:00Z"}],now).length,0);
assert.equal(activities([{...member,hiddenSections:["achievements"]}],[resultEntry],now).length,0);

const projectsSource=site.slice(site.indexOf("function publicOfficialProjects("),site.indexOf("function publicProjectCard("));
const officialProjects=new Function(projectsSource+";return publicOfficialProjects")();
const proj={id:"project-a",title:"Approved",summary:"Public summary",date:"2026-12-09",published:true,body:"PRIVATE",entries:["private"]};
assert.deepEqual(officialProjects([proj,{...proj,id:"hidden",published:false},{...proj,id:"future",date:"2026-12-11"}],"2026-12-10"),[{id:"project-a",title:"Approved",summary:"Public summary",date:"2026-12-09"}]);
assert.equal(officialProjects([proj,proj],"2026-12-10").length,0);
assert.ok(JSON.parse(read("data/projects.json")).every(p=>Object.keys(p).sort().join(",")==="date,id,published,summary,title"&&p.published===true));

const monthHelper=calendar.slice(calendar.indexOf("function anniversaryMonthSelection("),calendar.indexOf("const requestedMonth="));
const monthSelection=new Function(monthHelper+";return anniversaryMonthSelection")();
assert.deepEqual(monthSelection("2028-02"),[2028,2]);assert.equal(monthSelection("1899-12"),null);assert.equal(monthSelection("2026-13"),null);assert.equal(monthSelection("2026-2"),null);
assert.match(read("anniversary.html"),/id="anniversary-month-picker"/);
assert.match(calendar,/overview.hidden=view==="list"/);
assert.match(calendar,/markSelectedDate\(\)/);
assert.deepEqual(officialProjects([null,null],"2026-12-10"),[]);
