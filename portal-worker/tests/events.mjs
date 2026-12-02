// No production access. Test the actual source helpers.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const s=readFileSync(new URL("../index.js",import.meta.url),"utf8");
const api=new Function(s.replace(/export default /g,"const __worker = ").replace(/export (?=(async )?function )/g,"")+";return {eventPayload,eventLocal,eventForm,eventSummary,imageMime,notificationLink};")();
const data={title:"Test",goal:"Goal",message:"<script>alert(1)</script>",result:"",url:"https://example.invalid/event",start:"2099-12-03T18:00",end:"2099-12-08T23:59",style:"serious",kind:"app"};
const v=(p={})=>api.eventPayload(new URLSearchParams({...data,...p}));
const checks=[
 ["valid",()=>v()?.title==="Test"],["JST conversion",()=>v()?.start==="2099-12-03T09:00:00.000Z"],
 ["invalid calendar date",()=>v({start:"2099-02-30T18:00"})===null],["inverted time",()=>v({end:"2099-12-01T23:59"})===null],
 ["invalid URL",()=>v({url:"javascript:alert(1)"})===null],["credential URL",()=>v({url:"https://a:b@example.invalid"})===null],
 ["early result",()=>v({result:"1st"})===null],["invalid style",()=>v({style:"bad"})===null],
 ["invalid kind",()=>v({kind:"bad"})===null],["empty title",()=>v({title:" "})===null],
 ["oversized title",()=>v({title:"x".repeat(151)})===null],["invalid image",()=>api.imageMime(new Uint8Array(100))===""],
 ["event notification route",()=>api.notificationLink("event").endsWith("/admin/events")],
 ["multipart form",()=>api.eventForm(null).includes('enctype="multipart/form-data"')],
 ["escaped summary",()=>{const r={payload:JSON.stringify(v()),state:"pending",id:"01234567-1234-1234-1234-0123456789ab",revision:1};return api.eventSummary(r,true).includes("&lt;script&gt;")&&!api.eventSummary(r,true).includes("<script>");}]
];
for(const [name,fn] of checks){assert.ok(fn(),name);console.log("PASS "+name);}
console.log(checks.length+" helper checks passed; D1, GitHub publication and browser acceptance still required.");
