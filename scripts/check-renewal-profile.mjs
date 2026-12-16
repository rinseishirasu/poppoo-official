import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const site=read("assets/js/site.js"),worker=read("portal-worker/index.js"),admin=read("assets/js/admin.js");
const extract=s=>s.slice(s.indexOf("/* Phase 3-A: optional profile extension contract"),s.indexOf("/* End Phase 3-A profile extension contract."));
assert.ok(extract(site).length>100);
assert.equal(extract(site),extract(worker),"public and Worker profile contracts must match");
const api=new Function(extract(site)+";return {renewalProfileNameValid,renewalProfileHeaderValid,renewalProfileError,publicRenewalProfile,preserveRenewalProfileFields}")();
const member={id:"fixture",name:"Fixture",published:true,profileFormat:2};
const header="assets/images/talents/fixture-header-12345678-1234-1234-1234-123456789abc.png";
const full={...member,nameEn:"Rin Test",headerImage:header};
assert.equal(api.renewalProfileError(member),"");assert.equal(api.renewalProfileError(full),"");
assert.deepEqual(api.publicRenewalProfile(member),{nameEn:"",headerImage:""});
assert.deepEqual(api.publicRenewalProfile(full),{nameEn:"Rin Test",headerImage:header});
for(const v of ["日本語"," leading","trailing ","A\nB","<script>","A".repeat(121),null,{},123])assert.equal(api.renewalProfileNameValid(v),false);
for(const v of ["","Émilie","A. Test","Rin-2","O’Neil"])assert.equal(api.renewalProfileNameValid(v),true);
for(const v of ["https://example.com/a.png","//example.com/a.png","assets/images/talents/../a.png","assets/images/talents/other-header-12345678-1234-1234-1234-123456789abc.png",header.replace(".png",".svg"),header+"?q=1",null])assert.equal(api.renewalProfileHeaderValid(member.id,v),false);
for(const patch of [{published:false},{isRetired:true},{name:""},{id:"../fixture"}])assert.deepEqual(api.publicRenewalProfile({...full,...patch}),{nameEn:"",headerImage:""});
assert.deepEqual(api.publicRenewalProfile({...full,hiddenSections:["nameEn","header"]}),{nameEn:"",headerImage:""});
assert.deepEqual(api.publicRenewalProfile({...full,headerImage:"javascript:alert(1)"}),{nameEn:"Rin Test",headerImage:""});
const previous={...full,hiddenSections:["header","message"]};
const next={...member,bio:"New bio",hiddenSections:["bio"]};
const kept=api.preserveRenewalProfileFields(next,previous);
assert.equal(kept.headerImage,header);assert.equal(kept.nameEn,"Rin Test");assert.deepEqual(kept.hiddenSections,["bio","header"]);
assert.equal(api.preserveRenewalProfileFields({...next,nameEn:""},previous).nameEn,"");
assert.equal(next.headerImage,undefined);assert.deepEqual(previous.hiddenSections,["header","message"]);
// Phase 3-B2 allows English activity name, but not image paths or operator fields.
const fieldCode=worker.slice(worker.indexOf("const PROFILE_FIELDS="),worker.indexOf("function profileFieldEditor("));
const patchCode=worker.slice(worker.indexOf("function applyProfilePatch("),worker.indexOf("const profileStatus="));
const apply=new Function(extract(site)+fieldCode+patchCode+";return applyProfilePatch")();
assert.equal(apply(full,{bio:"Edited"}).headerImage,header);assert.equal(apply(full,{bio:"Edited"}).nameEn,"Rin Test");
for(const patch of [{headerImage:header},{nameEn:"日本語"},{isManagement:true},{published:false},{id:"another"}])assert.throws(()=>apply(full,patch));
assert.equal(apply(full,{nameEn:"New"}).nameEn,"New");
assert.equal(apply(full,{nameEn:""}).nameEn,"");
assert.equal(apply(full,{nameEn:"New"}).name,full.name);
assert.throws(()=>apply(full,{nameEn:"New"},true));
assert.ok(admin.includes('["nameEn","活動名の英字表記'));
assert.ok(admin.includes("obj=preserveRenewalProfileFields(obj,old)"));
assert.ok(admin.includes("renewalProfileError(item)"));
console.log("PASS Phase 3-A contract parity, legacy fallback, visibility, paths, preservation and protected operator fields and English name allowlist");

// Phase 3-B1: published profile view uses the validated common contract.
const pages=read("assets/js/pages.js"),css=read("assets/css/renewal.css");
assert.ok(pages.includes("const approvedProfile=publicRenewalProfile(t)"));
assert.ok(pages.includes("image.src=approvedProfile.headerImage"));
assert.ok(pages.includes("name.textContent=approvedProfile.nameEn"));
assert.ok(pages.includes('image.remove();cover.classList.remove("has-image")'));
assert.ok(pages.includes('profile.querySelector(".profile-top").before(cover)'));
assert.ok(css.includes(".profile-renewal-cover.has-image"));
assert.ok(css.includes(".profile-name-en"));
console.log("PASS Phase 3-B1 public display wiring and fallback contract");

// Phase 3-C1a: optional metadata follows the listed image, never invents missing data.
const lookbookContract=site.slice(site.indexOf("// Phase 3-C1: optional LOOKBOOK metadata"),site.indexOf("// Static search metadata."));
const metadata=new Function(lookbookContract+";return {memberLookbook,lookbookMetadataError,lookbookPublishedDateValid}")();
const look={src:"first.png",title:"First",description:"Caption",category:"季節衣装",publishedDate:"2024-02-29"};
assert.deepEqual(metadata.memberLookbook({avatarImages:["first.png","second.png"],lookbook:[look,{src:"orphan.png",category:"Other"}]}),[look,{src:"second.png",title:"",description:""}]);
assert.deepEqual(metadata.memberLookbook({avatarImages:["first.png"],lookbook:[{...look,category:"A".repeat(41),publishedDate:"2026-02-29"}]}),[{src:"first.png",title:"First",description:"Caption"}]);
assert.ok(metadata.lookbookMetadataError([{...look,category:"A".repeat(41)}]));
assert.ok(metadata.lookbookMetadataError([{...look,publishedDate:"2026-02-29"}]));
assert.equal(metadata.lookbookMetadataError([look]),"");
assert.equal(metadata.lookbookPublishedDateValid(""),true);
assert.equal(metadata.lookbookPublishedDateValid("0000-01-01"),false);
console.log("PASS Phase 3-C1a optional LOOKBOOK metadata and legacy fallback");

 // M08/M09: deterministic JST boundaries using the existing schedule and annual-date contracts.
 const scheduleContract=site.slice(site.indexOf("function scheduleParticipantIds("),site.indexOf("function scheduleParticipantError("));
 const upcomingContract=site.slice(site.indexOf("// M08/M09: JST calendar arithmetic"),site.indexOf("// Shared public activity records:"));
 const calendarDate=site.split("\n").find(line=>line.startsWith("function scheduleCalendarDate("));
 const upcoming=new Function("const originalPublicRecord=x=>x;"+scheduleContract+calendarDate+upcomingContract+";return {nextPublicMemberSchedule,anniversaryDaysRemaining}")();
 const liveMember={id:"fixture",name:"Fixture",published:true};
 const slot=(date,time,title,extra={})=>({date,time,title,memberId:liveMember.id,published:true,...extra});
 const now=Date.parse("2026-12-09T15:30:00Z");
 const rows=[slot("2026-12-09","23:59","Yesterday"),slot("2026-12-10","00:29","Past"),slot("2026-12-10","","Unknown today"),slot("2026-12-10","00:31","Private",{published:false}),slot("2026-12-10","00:45","Next"),slot("2026-12-10","24:00","Invalid"),slot("2026-12-11","","Unknown tomorrow")];
 assert.equal(upcoming.nextPublicMemberSchedule(liveMember,rows,[liveMember],now).title,"Next");
 assert.equal(upcoming.nextPublicMemberSchedule(liveMember,[rows[6]],[liveMember],now).title,"Unknown tomorrow");
 assert.equal(upcoming.nextPublicMemberSchedule({...liveMember,hiddenSections:["schedule"]},rows,[liveMember],now),null);
 assert.equal(upcoming.nextPublicMemberSchedule({...liveMember,isRetired:true},rows,[liveMember],now),null);
 assert.equal(upcoming.nextPublicMemberSchedule(liveMember,[slot("2026-12-10","00:40","Collab",{memberId:"",memberIds:["other","fixture"]})],[liveMember],now).title,"Collab");
 assert.equal(upcoming.anniversaryDaysRemaining("2027-01-01","2026-12-31"),1);
 assert.equal(upcoming.anniversaryDaysRemaining("2027-03-01","2027-02-28"),1);
 assert.equal(upcoming.anniversaryDaysRemaining("2028-02-29","2028-02-29"),0);
 assert.equal(upcoming.anniversaryDaysRemaining("2027-02-29","2027-02-28"),null);
 assert.equal(upcoming.anniversaryDaysRemaining("2026-12-09","2026-12-10"),null);
 console.log("PASS M08/M09 JST time boundaries, public eligibility, collaboration and anniversary countdown");

 // M11: approval is explicit, never inferred from a past schedule.
 const collabContract=site.slice(site.indexOf("// M11 contract:"),site.indexOf("// M08/M09: JST calendar arithmetic"));
 const collabHistory=new Function("const originalPublicRecord=x=>x;"+scheduleContract+calendarDate+collabContract+";return publicMemberCollaborationHistory")();
 const participantErrorContract=site.slice(site.indexOf("function scheduleParticipantError("),site.indexOf("// Read old profiles without rewriting"));
 const approvalApi=new Function("const originalPublicRecord=x=>x;"+scheduleContract+participantErrorContract+calendarDate+collabContract+";return {collabHistoryApprovalError,collabHistoryApprovalForSave}")();
 const partner={id:"partner",name:"Partner",published:true};
 const oldCollab={published:true,format:"collab",memberIds:["fixture","partner"],date:"2026-12-08",title:"Approved collab",guests:[{name:"Guest",url:"https://example.invalid"}]};
 const historyRows=[oldCollab,{...oldCollab,collabHistoryApproved:true},{...oldCollab,date:"2026-12-10",collabHistoryApproved:true},{...oldCollab,published:false,collabHistoryApproved:true}];
 const history=collabHistory(liveMember,historyRows,[liveMember,partner],"2026-12-10");
 assert.equal(history.length,1);assert.equal(history[0].title,"Approved collab");assert.equal(history[0].participants.length,3);
 assert.equal(collabHistory({...liveMember,hiddenSections:["collab"]},historyRows,[liveMember,partner],"2026-12-10").length,0);
 assert.equal(collabHistory(liveMember,historyRows,[liveMember,{...partner,published:false}],"2026-12-10")[0].participants.some(p=>p.id==="partner"),false);
 console.log("PASS M11 explicit collaboration approval and public participation selection");

 const approvalCandidate={...oldCollab,memberId:"fixture",time:"10:00",scheduleSource:"admin",collabHistoryApproved:true};
 const approvalToday="2026-12-10";
 assert.equal(approvalApi.collabHistoryApprovalError(approvalCandidate,approvalToday),"");
 assert.equal(approvalApi.collabHistoryApprovalForSave(null,approvalCandidate,"approve",approvalToday),true);
 assert.equal(approvalApi.collabHistoryApprovalForSave(approvalCandidate,{...approvalCandidate},"keep",approvalToday),true);
 for(const change of [{title:"Changed"},{time:"11:00"},{endDate:"2026-12-08",endTime:"11:00"},{date:"2026-12-07"},{platform:"New"},{url:"https://example.invalid/changed"},{guests:[{name:"Other",url:""}]},{memberIds:["fixture","other"]},{translations:{en:{title:"Changed"}}}])assert.equal(approvalApi.collabHistoryApprovalForSave(approvalCandidate,{...approvalCandidate,...change},"keep",approvalToday),false);
 assert.equal(approvalApi.collabHistoryApprovalForSave(approvalCandidate,approvalCandidate,"revoke",approvalToday),false);
 for(const change of [{published:false},{scheduleSource:"member"},{format:"solo"},{date:approvalToday},{date:"2026-02-30"}])assert.ok(approvalApi.collabHistoryApprovalError({...approvalCandidate,...change},approvalToday));
 console.log("PASS M11b approval eligibility, explicit confirmation and invalidation");

 // M12 terminology changes only labels, not saved data keys.
 assert.ok(site.includes('["oshiMark","ファンマーク"]'));
 assert.ok(admin.includes('["oshiMark","ファンマーク","text"]'));
 assert.ok(worker.includes('["oshiMark","ファンマーク",60,"text"]'));
 for(const text of [site,admin,worker])assert.equal(text.includes("推し"+"マーク"),false);
 // M13/P03 shared metadata and public projection.
 const workContract=s=>s.slice(s.indexOf("/* M13/P03 shared work metadata contract v1."),s.indexOf("/* End M13/P03 shared work metadata contract."));
 assert.ok(workContract(site).length>100);
 assert.equal(workContract(site),workContract(worker));
 const publicWorkStart=site.indexOf("function publicMemberWorks(");
 const publicWorkEnd=site.indexOf("\n}",publicWorkStart)+2;
 const workApi=new Function(workContract(site)+calendarDate+site.slice(publicWorkStart,publicWorkEnd)+";return {memberWorkError,memberWorksError,publicMemberWorks}")();
 const work={id:"00000000-0000-4000-8000-000000000001",category:"video",title:"Fixture video",description:"Sample",date:"2026-12-09",url:"https://example.invalid/video",published:true};
 assert.equal(workApi.memberWorkError(work),"");
 for(const patch of [{id:"invalid"},{category:"unknown"},{date:"2026-02-29"},{url:"javascript:alert(1)"},{url:"https://user:pass@example.invalid/"},{url:"http://example.invalid/"},{title:" "},{title:"x".repeat(121)},{privateNote:"not public"}])assert.ok(workApi.memberWorkError({...work,...patch}));
 assert.ok(workApi.memberWorksError([work,work]));
 assert.equal(workApi.memberWorksError(undefined),"");
 assert.equal(workApi.publicMemberWorks([{...member,works:[work]}],"2026-12-10").length,1);
 for(const patch of [{published:false},{isRetired:true},{hiddenSections:["works"]},{works:[{...work,published:false}]},{works:[{...work,date:"2026-12-11"}]}])assert.equal(workApi.publicMemberWorks([{...member,works:[work],...patch}],"2026-12-10").length,0);
 console.log("PASS fan mark terminology and M13/P03 shared public work metadata contract");

 // M13 F3: thumbnail metadata is optional and restricted to immutable CMS common paths.
 const workThumbnail="assets/images/common/00000000-0000-4000-8000-000000000002.png";
 assert.equal(workApi.memberWorkError({...work,thumbnailImage:workThumbnail}),"");
 for(const value of ["","https://example.invalid/image.png","assets/images/common/../x.png","assets/images/common/00000000-0000-4000-8000-000000000002.svg",workThumbnail+"?a=1","assets/images/talents/00000000-0000-4000-8000-000000000002.png"])assert.ok(workApi.memberWorkError({...work,thumbnailImage:value}));
 assert.equal(workApi.publicMemberWorks([{...member,works:[{...work,thumbnailImage:workThumbnail}]}],"2026-12-10")[0].thumbnailImage,workThumbnail);
 assert.equal(Object.hasOwn(workApi.publicMemberWorks([{...member,works:[work]}],"2026-12-10")[0],"thumbnailImage"),false);
 assert.ok(admin.includes('imageTree.truncated')&&admin.includes('addedPaths.some(path=>!images.has(path))'));
 assert.ok(admin.includes('w?.thumbnailImage===path'));
 console.log("PASS M13 F3 CMS common thumbnail path, public projection and CMS reference checks");
