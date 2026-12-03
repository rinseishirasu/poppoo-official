// No production access. Test the actual source helpers.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const s=readFileSync(new URL("../index.js",import.meta.url),"utf8");
const api=new Function(s.replace(/export default /g,"const __worker = ").replace(/export (?=(async )?function )/g,"")+";return {eventPayload,eventLocal,eventForm,eventSummary,imageMime,notificationLink,eventExternalReady,eventOrganizerText,eventExternalNotice,eventNormalize,eventMasterKey,masterFromForm,masterFields,masterForm,bulkIds,bulkEventForm,eventSimilarity,similarEventRows};")();
const data={title:"Test",goal:"Goal",message:"<script>alert(1)</script>",result:"",url:"https://example.invalid/event",start:"2099-12-03T18:00",end:"2099-12-08T23:59",style:"serious",kind:"app"};
const v=(p={})=>api.eventPayload(new URLSearchParams({...data,...p}));
const checks=[
 ["similar exact normalization",()=>api.eventSimilarity("ＡＢＣ","abc")===1],
 ["similar substring",()=>api.eventSimilarity("Test event","Test event A")>=.6],
 ["unrelated titles",()=>api.eventSimilarity("Alpha","Zebra")===0],
 ["similar candidates same organizer and overlap",()=>{const e=v();return api.similarEventRows([{id:"a",title:"Test A",kind:"app",organizer:"REALITY",starts_at:e.start,ends_at:e.end},{id:"b",title:"Test A",kind:"app",organizer:"Different",starts_at:e.start,ends_at:e.end},{id:"c",title:"Test",kind:"app",organizer:"",starts_at:"2098-01-01T00:00:00.000Z",ends_at:"2098-01-02T00:00:00.000Z"}],e).map(x=>x.id).join()==="a";}],

 ["bulk duplicate IDs rejected",()=>api.bulkIds({getAll:()=>["01234567-1234-1234-1234-0123456789ab","01234567-1234-1234-1234-0123456789ab"]})===null],
 ["bulk invalid ID rejected",()=>api.bulkIds({getAll:()=>["bad"]})===null],
 ["bulk 31 rejected",()=>api.bulkIds({getAll:()=>Array(31).fill("01234567-1234-1234-1234-0123456789ab")})===null],
 ["bulk single accepted",()=>api.bulkIds({getAll:()=>["01234567-1234-1234-1234-0123456789ab"]})?.length===1],

 ["normalized full width and whitespace",()=>api.eventNormalize(" ＡＢＣ　テスト ")==="abcテスト"],["same event key",()=>api.eventMasterKey({...v(),title:"Ｔｅｓｔ"})===api.eventMasterKey(v())],["different organizer",()=>api.eventMasterKey({...v(),organizer:"Other"})!==api.eventMasterKey(v())],["different dates",()=>api.eventMasterKey({...v(),end:"2099-12-09T00:00:00.000Z"})!==api.eventMasterKey(v())],["app default organizer",()=>api.eventMasterKey(v())===api.eventMasterKey({...v(),organizer:"REALITY"})],["master form parsing",()=>api.masterFromForm(new URLSearchParams(data))?.title==="Test"],["master common fields only",()=>!Object.hasOwn(api.masterFromForm(new URLSearchParams(data)),"goal")],["master member form",()=>api.eventForm(null,"",{id:"01234567-1234-1234-1234-0123456789ab",title:"Test",kind:"app",organizer:"",starts_at:"2099-12-03T09:00:00.000Z",ends_at:"2099-12-08T14:59:00.000Z",url:""}).includes('name="masterId"')],
 ["valid",()=>v()?.title==="Test"],["JST conversion",()=>v()?.start==="2099-12-03T09:00:00.000Z"],
 ["invalid calendar date",()=>v({start:"2099-02-30T18:00"})===null],["inverted time",()=>v({end:"2099-12-01T23:59"})===null],
 ["invalid URL",()=>v({url:"javascript:alert(1)"})===null],["credential URL",()=>v({url:"https://a:b@example.invalid"})===null],
 ["early result",()=>v({result:"1st"})===null],["invalid style",()=>v({style:"bad"})===null],
 ["agency missing organizer",()=>v({kind:"agency"})===null],["agency organizer accepted",()=>v({kind:"agency",organizer:"Example Agency"})?.organizer==="Example Agency"],["agency permission required",()=>!api.eventExternalReady(v({kind:"agency",organizer:"Example Agency"}))],["agency permission accepted",()=>api.eventExternalReady(v({kind:"agency",organizer:"Example Agency",externalPermission:"yes"}))],["organizer controls rejected",()=>v({kind:"agency",organizer:"a\nb"})===null],["organizer length rejected",()=>v({kind:"agency",organizer:"x".repeat(151)})===null],["legacy app allowed",()=>api.eventExternalReady({kind:"app"})],["legacy agency blocked",()=>!api.eventExternalReady({kind:"agency"})],["external attribution",()=>api.eventOrganizerText({kind:"agency",organizer:"Example Agency"}).includes("外部事務所主催")&&api.eventExternalNotice({kind:"agency"}).includes("外部事務所の主催")],
 ["invalid kind",()=>v({kind:"bad"})===null],["empty title",()=>v({title:" "})===null],
 ["oversized title",()=>v({title:"x".repeat(151)})===null],["invalid image",()=>api.imageMime(new Uint8Array(100))===""],
 ["event notification route",()=>api.notificationLink("event").endsWith("/admin/events")],
 ["multipart form",()=>api.eventForm(null).includes('enctype="multipart/form-data"')],
 ["escaped summary",()=>{const r={payload:JSON.stringify(v()),state:"pending",id:"01234567-1234-1234-1234-0123456789ab",revision:1};return api.eventSummary(r,true).includes("&lt;script&gt;")&&!api.eventSummary(r,true).includes("<script>");}]
];
for(const [name,fn] of checks){assert.ok(fn(),name);console.log("PASS "+name);}
console.log(checks.length+" helper checks passed; D1, GitHub publication and browser acceptance still required.");
