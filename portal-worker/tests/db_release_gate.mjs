import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../index.js",import.meta.url),"utf8");
const entry=source.slice(source.indexOf("const dbReleaseGateActive=")).replace("export default {","const worker={");
const build=()=>{const calls=[];const track=(name,value)=>{calls.push(name);return value;};const f=new Function("track",entry+
 ";return {worker,dbReleaseGateActive,dbReleaseHealthRequest};");
 // Inject spies into actual entrypoint source; no database/network connections.
 const pre='const resolveFeatureEnvironment=e=>track("resolve",e.invalid?null:e);const json=(v,status)=>new Response(JSON.stringify(v),{status});const PORTAL_REVISION="fixture";const portalHealth=async e=>{if(e.badHealth)throw Error("fixture");return track("health",{schemaReady:!e.schemaBad,dbReleaseGateVersion:1,dbReleaseGateActive:dbReleaseGateActive(e)});};const handleRequest=async()=>track("route",new Response("normal",{status:200}));const preserveCsrf=(r,s)=>track("csrf",s);const notificationEnabled=()=>false;const deliverNotifications=async()=>track("notification");const deliverMemberCommunication=async()=>track("communication");const deliverSharedCommunication=async()=>track("shared");const runScheduledProjectPublications=async()=>track("projects");const runScheduledNewsPublications=async()=>track("news");const mediaIntakeEnabled=()=>false;';
 const actual=new Function("track",pre+entry+";return {worker,dbReleaseGateActive,dbReleaseHealthRequest};")(track);return {...actual,calls};
};
const strict={PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};
const request=(path,method="GET")=>new Request("https://fixture.example"+path,{method});
test("strict gate denies all non-health entrypoints before feature resolution",async()=>{
 const x=build();
 for(const [path,method] of [["/","GET"],["/cms/events","GET"],["/cms/events/x","POST"],["/login","POST"],["/logout","POST"],["/admin/incidents","POST"],["/admin/events/master-recover","POST"],["/admin/news-reservations","POST"],["/media/upload","POST"],["/admin","GET"],["/health","POST"],["/health","HEAD"],["/health/","GET"]]){
  const r=await x.worker.fetch(request(path,method),strict,{});assert.equal(r.status,503);assert.equal((await r.json()).dbReleaseGateActive,true);
 }
 assert.deepEqual(x.calls,[]);
});
test("strict health bypasses router, CSRF and background jobs",async()=>{
 const x=build(),r=await x.worker.fetch(request("/health"),strict,{waitUntil:()=>assert.fail("job")});assert.equal(r.status,200);assert.equal((await r.json()).dbReleaseGateVersion,1);assert.deepEqual(x.calls,["resolve","health"]);
 for(const env of [{...strict,invalid:true},{...strict,badHealth:true},{...strict,schemaBad:true}])assert.equal((await x.worker.fetch(request("/health"),env)).status,503);
 assert.ok(!x.calls.includes("route")&&!x.calls.includes("csrf"));
});
test("strict scheduled gate blocks all jobs even with invalid grouped flags",async()=>{
 const x=build();for(const env of [strict,{...strict,invalid:true},{...strict,PORTAL_DISCORD_ENABLED:"true"}])await x.worker.scheduled({},env,{waitUntil:()=>assert.fail("scheduled work")});assert.deepEqual(x.calls,[]);
});
test("normal and ordinary maintenance paths retain existing routing",async()=>{
 const x=build();
 for(const env of [{...strict,PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true"},{...strict,PORTAL_PRODUCTION_ENABLED:"true"},{PORTAL_MAINTENANCE:"true"}]){
  assert.equal(x.dbReleaseGateActive(env),false);assert.equal((await x.worker.fetch(request("/admin"),env)).status,200);
 }
 assert.deepEqual(x.calls,["resolve","route","csrf","resolve","route","csrf","resolve","route","csrf"]);
 const y=build(),pending=[];await y.worker.scheduled({}, {}, {waitUntil:p=>pending.push(p)});await Promise.all(pending);assert.equal(pending.length,1);assert.ok(y.calls.includes("news"));
});
test("health marker and gate precede all ordinary request routing",()=>{
 assert.match(source,/dbReleaseGateVersion:1,dbReleaseGateActive:dbReleaseGateActive\(env\)/);
 assert.ok(source.indexOf("if(dbGate&&!dbReleaseHealthRequest(request))")<source.lastIndexOf("await handleRequest(request,env)"));
});
