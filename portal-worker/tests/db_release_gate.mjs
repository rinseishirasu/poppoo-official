import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as barrierModule from "../db-release-barrier.mjs";
import {securePortalResponse} from "../index.js";
const source=fs.readFileSync(new URL("../index.js",import.meta.url),"utf8");
const entry=source.slice(source.indexOf("const dbReleaseGateActive=")).replace("export default {","const worker={").replace('import("./db-release-barrier.mjs")','Promise.resolve(barrierModule)');
const build=()=>{const calls=[];const track=(name,value)=>{calls.push(name);return value;};
 // Inject spies into actual entrypoint source; no database/network connections.
 const pre='const resolveFeatureEnvironment=e=>track("resolve",e.invalid?null:e);const json=(v,status)=>new Response(JSON.stringify(v),{status});const PORTAL_REVISION="fixture";const portalHealth=async e=>{if(e.badHealth)throw Error("fixture");return track("health",{schemaReady:!e.schemaBad,dbReleaseGateVersion:1,dbReleaseGateActive:dbReleaseGateActive(e)});};const handleRequest=async(r,e)=>track("route",new Response("normal",{status:e.notify?303:200}));const preserveCsrf=(r,s)=>track("csrf",s);const notificationEnabled=e=>!!e.notify;const deliverNotifications=async e=>{track("notification");if(e.pending)await e.pending;};const deliverMemberCommunication=async()=>track("communication");const deliverSharedCommunication=async()=>track("shared");const runScheduledProjectPublications=async()=>track("projects");const runScheduledNewsPublications=async()=>track("news");const mediaIntakeEnabled=()=>false;const syncRegisteredMemberMail=async()=>track("mail-reservation");';
 const actual=new Function("track","barrierModule","securePortalResponse",pre+entry+";return {worker,dbReleaseGateActive,dbReleaseHealthRequest,dbReleaseTrackingStatus};")(track,barrierModule,securePortalResponse);return {...actual,calls};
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
 const x=build();for(const env of [strict,{...strict,invalid:true},{...strict,PORTAL_DISCORD_ENABLED:"true"},{...strict,POPPOO_MAIL_RESERVATION_ENABLED:"true"}])await x.worker.scheduled({},env,{waitUntil:()=>assert.fail("scheduled work")});assert.deepEqual(x.calls,[]);
});
test("normal and ordinary maintenance paths retain existing routing",async()=>{
 const x=build();
 for(const env of [{...strict,PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true"},{...strict,PORTAL_PRODUCTION_ENABLED:"true"},{PORTAL_MAINTENANCE:"true"}]){
  assert.equal(x.dbReleaseGateActive(env),false);const response=await x.worker.fetch(request("/admin"),env);assert.equal(response.status,200);assert.equal(response.headers.get("X-Content-Type-Options"),"nosniff");
 }
 assert.deepEqual(x.calls,["resolve","route","csrf","resolve","route","csrf","resolve","route","csrf"]);
 const y=build(),pending=[];await y.worker.scheduled({}, {}, {waitUntil:p=>pending.push(p)});await Promise.all(pending);assert.equal(pending.length,1);assert.ok(y.calls.includes("news"));assert.ok(!y.calls.includes("mail-reservation"));
 const z=build(),jobs=[];await z.worker.scheduled({}, {POPPOO_MAIL_RESERVATION_ENABLED:"true"}, {waitUntil:p=>jobs.push(p)});await Promise.all(jobs);assert.ok(z.calls.includes("mail-reservation"));
});
test("health marker and gate precede all ordinary request routing",()=>{
 assert.match(source,/dbReleaseGateVersion:1,dbReleaseGateActive:dbReleaseGateActive\(env\)/);
 assert.ok(source.indexOf("if(dbGate&&!dbReleaseHealthRequest(request))")<source.lastIndexOf("await handleRequest(request,env)"));
});

function controlFixture(){
 let owner=null,epoch=0;const active=new Map(),calls=[];
 const binding={withSession(mode){assert.equal(mode,"first-primary");return {prepare(sql){return {bind(...params){return {all:async()=>{
  calls.push(sql);let results=[];
  if(sql===barrierModule.barrierSql.admit&&owner===null){const [id]=params;active.set(id,epoch);results=[{id,epoch}];}
  if(sql===barrierModule.barrierSql.finish&&active.get(params[0])===params[1]){active.delete(params[0]);results=[{id:params[0]}];}
  if(sql===barrierModule.barrierSql.status)results=[{owner,epoch,active:active.size}];
  return {success:true,results};
 }};}};}};}};
 return {binding,calls,active,close(){owner="123";epoch++;}};
}
test("configured HTTP and Cron use shared barrier, closed gate blocks ordinary work",async()=>{
 const x=build(),b=controlFixture(),env={RELEASE_CONTROL_DB:b.binding};
 assert.deepEqual(await x.dbReleaseTrackingStatus(env),{ready:true,closed:false});
 assert.equal((await x.worker.fetch(request("/admin"),env,{})).status,200);assert.equal(b.active.size,0);
 await x.worker.scheduled({},env,{});assert.equal(b.active.size,0);
 assert.equal(b.calls.filter(s=>s===barrierModule.barrierSql.admit).length,2);
 assert.equal(b.calls.filter(s=>s===barrierModule.barrierSql.finish).length,2);
 b.close();assert.deepEqual(await x.dbReleaseTrackingStatus(env),{ready:true,closed:true});
 x.calls.length=0;assert.equal((await x.worker.fetch(request("/admin"),env,{})).status,503);await x.worker.scheduled({},env,{});
 assert.ok(!x.calls.includes("route")&&!x.calls.includes("news"));assert.equal(b.active.size,0);
});
test("HTTP notification remains tracked until settled",async()=>{
 const x=build(),b=controlFixture();let release;const pending=new Promise(r=>release=r);
 const work=x.worker.fetch(request("/profile/save","POST"),{RELEASE_CONTROL_DB:b.binding,notify:true,pending},{});
 for(let i=0;i<20&&!x.calls.includes("notification");i++)await Promise.resolve();
 assert.ok(x.calls.includes("notification"));assert.equal(b.active.size,1);b.close();release();
 assert.equal((await work).status,303);assert.equal(b.active.size,0);
});
test("configured but broken binding fails closed; unconfigured mode remains compatible",async()=>{
 const x=build();assert.deepEqual(await x.dbReleaseTrackingStatus({}),{ready:false,closed:null});
 assert.deepEqual(await x.dbReleaseTrackingStatus({RELEASE_CONTROL_DB:null}),{ready:false,closed:null});
 assert.equal((await x.worker.fetch(request("/admin"),{RELEASE_CONTROL_DB:null},{})).status,503);
 await x.worker.scheduled({}, {RELEASE_CONTROL_DB:null}, {});assert.ok(!x.calls.includes("route")&&!x.calls.includes("news"));
});

test("HTTP lifetime registered before admission covers background work and cleanup",async()=>{
 const x=build(),b=controlFixture(),tasks=[];
 let release,done=false;
 const pending=new Promise(r=>{release=r;});
 const ctx={waitUntil(task){assert.equal(b.calls.length,0);tasks.push(task.then(()=>{done=true;}));}};
 const response=x.worker.fetch(request("/profile/save","POST"),{RELEASE_CONTROL_DB:b.binding,notify:true,pending},ctx);
 assert.equal(tasks.length,1);
 await new Promise(r=>setImmediate(r));
 assert.equal(b.active.size,1);assert.equal(done,false);
 b.close();release();
 await Promise.all(tasks);
 assert.equal(b.active.size,0);assert.equal((await response).status,303);
 assert.equal(x.calls.filter(c=>c==="route").length,1);
});
test("failed lifetime registration cannot start an orphaned handler",async()=>{
 const x=build(),b=controlFixture();
 const r=await x.worker.fetch(request("/"),{RELEASE_CONTROL_DB:b.binding},{waitUntil(){throw Error("closed context");}});
 assert.equal(r.status,503);assert.deepEqual(b.calls,[]);assert.ok(!x.calls.includes("route"));
});
