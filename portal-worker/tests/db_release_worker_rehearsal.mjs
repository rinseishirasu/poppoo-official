import test from "node:test";
import assert from "node:assert/strict";
import {rehearseWorker} from "../../scripts/db-release-worker-rehearsal.mjs";
const database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",controlDatabase="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",rehearsalDatabase="cccccccc-cccc-cccc-cccc-cccccccccccc",base="a".repeat(40),wp="/workers/scripts/poppoo-release-rehearsal-worker";
function fixture(fault=""){
 let version=0,bindings=fault==="nonempty"?[{name:"existing",type:"plain_text",text:"x"}]:[],revision="",prodReads=0;
 const writes=[],id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const settings=()=>({bindings,compatibility_date:"2026-01-01",compatibility_flags:[]});
 const args={base,database,controlDatabase,rehearsalDatabase:fault==="same"?database:rehearsalDatabase,ghMain:async()=>base,
 readProduction:async s=>{if(s==="/settings")return {bindings:[{name:"DB",type:"d1",id:database},{name:"RELEASE_CONTROL_DB",type:"d1",id:controlDatabase},...(fault==="bound"?[{name:"OTHER",type:"d1",id:rehearsalDatabase}]:[])]};if(s==="/versions"){prodReads++;return {items:[{id:id(fault==="drift"&&prodReads>1?91:90)}]};}return {deployments:[{versions:[{version_id:id(fault==="drift"&&prodReads>1?91:90),percentage:100}]}]};},
 d1:async()=>({uuid:rehearsalDatabase,name:fault==="wrong-db"?"other":"poppoo-release-rehearsal",version:"production"}),
 worker:async(p,o={})=>{
  assert.ok(p===wp||p.startsWith(wp+"/"));
  if(!o.method){if(p.endsWith("/settings"))return settings();if(p.endsWith("/versions"))return {items:[{id:id(version)}]};if(p.endsWith("/deployments"))return {deployments:[{versions:[{version_id:id(version),percentage:100}]}]};if(p.endsWith("/schedules"))return {schedules:fault==="cron"?[{cron:"* * * * *"}]:[]};}
  writes.push(o.method);if(fault==="timeout")throw Error("timeout");
  const data=JSON.parse(await o.body.get(o.method==="PUT"?"metadata":"settings").text());
  bindings=data.bindings.map(b=>b.type==="inherit"?bindings.find(x=>x.name===b.name):b);
  if(fault==="inherit"&&writes.length===2)bindings=bindings.filter(b=>b.name!=="REHEARSAL_SECRET");
  if(o.method==="PUT"){const code=await o.body.get("index.js").text();revision=code.includes('"fixture-2"')?"fixture-2":"fixture-1";}
  if(fault!=="version")version++;
  return {};
 },
 readHealth:async()=>({fixture:"poppoo-release-rehearsal",revision,controls:Object.fromEntries(bindings.filter(b=>b.type==="plain_text").map(b=>[b.name,b.text])),secretPreserved:fault!=="secret",dbReady:true}),
 waitHealth:async check=>{if(!await check())throw Error("HEALTH");}};
 return {args,writes};
}
test("isolated upload, strict PATCH, inherited code update and restore",async()=>{const x=fixture();const r=await rehearseWorker(x.args);assert.deepEqual(x.writes,["PUT","PATCH","PUT","PATCH"]);assert.equal(r.versionChanges,4);assert.equal(r.settingsRestored,true);assert.equal(r.productionWrites,0);assert.equal(r.applyCertified,false);});
for(const fault of ["same","bound","wrong-db","cron","nonempty","drift"])test("refuses before any write: "+fault,async()=>{const x=fixture(fault);await assert.rejects(rehearseWorker(x.args));assert.deepEqual(x.writes,[]);});
for(const [fault,n] of [["timeout",1],["version",1],["secret",1],["inherit",2]])test("stops without retry or restore: "+fault,async()=>{const x=fixture(fault);await assert.rejects(rehearseWorker(x.args));assert.equal(x.writes.length,n);});
