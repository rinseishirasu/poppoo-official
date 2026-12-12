import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {barrierSchema,barrierSql} from "../db-release-barrier.mjs";
import {schemaSql,signature} from "../../scripts/release-renewal.mjs";
import {makeReadinessTransport,verifyReadiness} from "../../scripts/db-release-readiness.mjs";
const base="a".repeat(40),database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",controlDatabase="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",version="cccccccc-cccc-cccc-cccc-cccccccccccc",wp="/workers/scripts/poppoo-member-portal",dp="/d1/database/"+database,cp="/d1/database/"+controlDatabase;
const bookmark="00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683";
test("control-only install SQL matches trusted module exactly",()=>{
 const a=new DatabaseSync(":memory:"),b=new DatabaseSync(":memory:");
 try{a.exec(readFileSync(new URL("../release-control/install.sql",import.meta.url),"utf8"));for(const s of barrierSchema)b.exec(s);assert.equal(signature(a.prepare(schemaSql).all()),signature(b.prepare(schemaSql).all()));assert.deepEqual(a.prepare(barrierSql.status).all(),b.prepare(barrierSql.status).all());}finally{a.close();b.close();}
});
test("readiness transport denies writes and unknown reads before network",()=>{
 const cf=makeReadinessTransport({account:"a".repeat(32),token:"fixture",database,controlDatabase});
 for(const [p,o] of [[wp+"/settings",{method:"PATCH",body:{}}],[cp+"/query",{method:"POST",body:{sql:barrierSql.close}}],[dp+"/query",{method:"POST",body:{sql:"SELECT * FROM accounts"}}],[dp+"/query",{method:"POST",body:{sql:"DROP TABLE accounts"}}],[cp+"/time_travel/restore",{method:"POST",body:{bookmark}}],[cp+"/query",{method:"POST",body:{sql:"SELECT * FROM release_invocations"}}]])assert.throws(()=>cf(p,o));
});
function fixture(fault=""){
 const control=new DatabaseSync(":memory:");for(const s of barrierSchema)control.exec(s);
 const db=new DatabaseSync(":memory:");db.exec("CREATE TABLE media_legacy_write_policy(singleton INTEGER PRIMARY KEY,stopped INTEGER); INSERT INTO media_legacy_write_policy VALUES(1,1);");
 const busy=["publication_jobs","collab_publication_jobs","event_master_jobs","participation_events","review_notifications","message_notifications","member_communication_deliveries","communication_shared_deliveries"];
 for(const t of busy)db.exec("CREATE TABLE "+t+"(state TEXT)");
 if(fault==="busy")db.exec("INSERT INTO publication_jobs VALUES('processing')");
 if(fault==="outstanding")control.prepare(barrierSql.admit).all("old","http");
 if(fault==="closed")control.prepare(barrierSql.close).all("456");
 const normal={PORTAL_MAINTENANCE:"false",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false",PORTAL_PRODUCTION_ENABLED:"true"};
 const bindings=[...Object.entries(normal).map(([name,text])=>({name,type:"plain_text",text})),{name:"DB",type:"d1",id:database},{name:"RELEASE_CONTROL_DB",type:"d1",id:fault==="binding"?database:controlDatabase}];
 const calls=[];let reads=0;
 const cf=async(p,o={})=>{
  calls.push({p,o});
  if(p===wp+"/settings")return {bindings};
  if(p===wp+"/versions"){reads++;return {items:[{id:fault==="drift"&&reads>1?database:version}]};}
  if(p===wp+"/deployments")return {deployments:[{versions:[{version_id:fault==="drift"&&reads>1?database:version,percentage:100}]}]};
  if(p===dp||p===cp)return {uuid:p===dp?database:controlDatabase,name:p===dp?"poppoo-member-portal":"poppoo-release-control",version:"production"};
  if(p===dp+"/time_travel/bookmark")return {bookmark};
  assert.ok([cp+"/query",dp+"/query"].includes(p));assert.ok(/^(SELECT |PRAGMA )/.test(o.body.sql));
  return [{success:true,results:(p===cp+"/query"?control:db).prepare(o.body.sql).all(),meta:{served_by_primary:fault!=="replica"}}];
 };
 const readHealth=async()=>({ok:true,revision:"renewal-update-rc1",hotfixRevision:"renewal-hotfix7",schemaReady:true,featureConfigurationValid:true,productionEnabled:true,publicationEnabled:true,maintenanceEnabled:false,scheduledPublicationEnabled:true,auditDiffSchemaReady:true,passwordKdfConfigValid:true,discordEnabled:true,dbReleaseGateVersion:1,dbReleaseGateActive:false,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:fault!=="tracking",dbReleaseTrackingClosed:false});
 const baseline={version:96,migrations:[],schema:signature(db.prepare(schemaSql).all())};
 return {args:{base,baseline,expectedRevision:"renewal-hotfix7",database,controlDatabase,cf,ghMain:async()=>fault==="main"?version:base,readHealth,runId:"123"},calls,close:()=>{db.close();control.close();}};
}
test("ready result is public-safe and does not require candidate",async()=>{const x=fixture();try{const r=await verifyReadiness(x.args);assert.equal(r.trackingReady,true);assert.equal(r.liveWrites,0);assert.equal(r.applyCertified,false);assert.ok(!JSON.stringify(r).includes(bookmark)&&!JSON.stringify(r).includes(database));}finally{x.close();}});
for(const fault of ["busy","outstanding","closed","binding","drift","tracking","main","replica"])test("readiness rejects "+fault,async()=>{const x=fixture(fault);try{await assert.rejects(verifyReadiness(x.args));}finally{x.close();}});
