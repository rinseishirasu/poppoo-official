// Recovery of attempt #19 only. Deploy an already-created exact version;
 // never create versions, rerun migrations, change bindings or publish main.
import {pathToFileURL} from "node:url";
import {prepareExitReview,interrupted,inspectExitSnapshot} from "./liver-rank-exit-review.mjs";
import {readReleaseInventory,releaseInventoryRead} from "./db-release-adapter.mjs";
import {retainedControlSql,retainedFingerprint,retainedEightFingerprint} from "./db-release-control.mjs";
import {health} from "./release-renewal.mjs";
const demand=(ok,code)=>{if(!ok)throw Error(code)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const keys=["main_module","compatibility_date","compatibility_flags","limits","placement","usage_model","cache_options"];
const metadata=v=>{
 const allowed=new Set([...keys,"id","bindings","env","modules","annotations","author_email","author_id","created_on","number","source","startup_time_ms","urls"]);
 demand(v?.main_module==="index.js"&&/^\d{4}-\d{2}-\d{2}$/.test(v.compatibility_date||"")&&Array.isArray(v.compatibility_flags??[])&&Object.keys(v).every(k=>allowed.has(k)||v[k]==null||Array.isArray(v[k])&&v[k].length===0),"RANK_EXIT_METADATA");
 return canonical({...Object.fromEntries(keys.filter(k=>v[k]!=null).map(k=>[k,v[k]])),compatibility_flags:[...(v.compatibility_flags??[])].sort()});
};
export function assertDetachedExit({ids,active,detail,source}){
 demand(ids.length>=2&&ids[1]===active&&detail.id===ids[0]&&detail.id!==active&&source.id===active,"RANK_EXIT_DETACHED_ORDER");
 const time=Date.parse(detail.created_on);
 demand(Number.isFinite(time)&&time>=Date.parse("2026-12-15T13:46:17Z")&&time<=Date.parse("2026-12-15T13:50:22Z")&&time>Date.parse(source.created_on),"RANK_EXIT_DETACHED_TIME");
 demand(same(metadata(detail),metadata(source)),"RANK_EXIT_DETACHED_METADATA");
}
export function assertOpenReceipt(rows){
 demand(Array.isArray(rows)&&rows.length===1&&rows[0]?.success===true&&rows[0].meta?.served_by_primary===true&&rows[0].results?.length===1&&rows[0].results[0].owner===null&&rows[0].results[0].epoch===6,"RANK_EXIT_OPEN_RECEIPT");
}
async function run(){
 const e=process.env;
 demand(e.RANK_EXIT_CONFIRMATION==="RECOVER RANK EXIT 0113"&&e.RANK_EXIT_WRITERS_PAUSED==="true","RANK_EXIT_AUTHORIZATION");
 const ctx=await prepareExitReview({execute:true}),{connection,requestJson,record,modules,read,control,refs,gh,result}=ctx,p=interrupted;
 const cert=await gh("/actions/runs/49557197003");
 demand(cert.id===49557197003&&cert.run_number===2&&cert.head_sha==="6f6b03e1835368012061cb42deda534a4e6f158a"&&cert.head_branch==="main"&&cert.event==="workflow_dispatch"&&cert.run_attempt===1&&cert.status==="completed"&&cert.conclusion==="success"&&cert.path===".github/workflows/production-liver-rank-exit-review.yml","RANK_EXIT_REVIEW_CERT");
 demand(result.action==="worker-exit-and-barrier"&&result.storedControls==="normal"&&result.barrierEpoch===6&&result.activeWriters===0,"RANK_EXIT_EXPECTED_STATE");
 const root="/accounts/"+connection.account,wp="/workers/scripts/poppoo-member-portal",beta="/workers/workers/poppoo-member-portal";
 const get=path=>requestJson("https://api.cloudflare.com/client/v4",connection.workerToken,root+path,{method:"GET",label:"RANK_EXIT_WORKER_READ"});
 const inventory=async()=>{const deployments=await get(wp+"/deployments"),ids=await readReleaseInventory(path=>{demand(releaseInventoryRead(path),"RANK_EXIT_INVENTORY_SCOPE");return get(path)}),d=deployments?.deployments?.[0];demand(d?.versions?.length===1&&d.versions[0].percentage===100&&ids.includes(d.versions[0].version_id),"RANK_EXIT_DEPLOYMENT");return {id:d.id,active:d.versions[0].version_id,ids};};
 const stable=async()=>{const a=await inventory(),b=await inventory();demand(same(a,b),"RANK_EXIT_INVENTORY_DRIFT");return b;};
 const before=await stable();demand(before.active===ctx.version,"RANK_EXIT_ACTIVE_DRIFT");
 const id=before.ids[0],source=await read.workerSnapshot();
 demand(source.version===before.active,"RANK_EXIT_SOURCE_DRIFT");
 const detached=async()=>{const detail=await get(beta+"/versions/"+id+"?include=modules"),legacy=await get(wp+"/versions/"+id);demand(legacy.id===id,"RANK_EXIT_LEGACY_ID");assertDetachedExit({ids:before.ids,active:before.active,detail,source:source.detail});
  const barrier=await control.status();
  const fakeHealth={...await health(),dbReleaseGateActive:false,maintenanceEnabled:false,productionEnabled:true,publicationEnabled:true,discordEnabled:record.controls.PORTAL_DISCORD_ENABLED==="true"};
  // The target is detached, so its health cannot be observed yet. Verify its
  // code/bindings and control state; the real health is mandatory after deploy.
  const x=inspectExitSnapshot({record,snapshot:{...source,detail,legacy},modules,connection,barrier,h:fakeHealth});
  demand(x.activeControls==="normal"&&x.storedControls==="normal"&&x.barrierClosed&&x.barrierEpoch===6&&x.activeWriters===0,"RANK_EXIT_DETACHED_PROOF");
 };
 await detached();await refs();
 const current=await ctx.snapshot();demand(current.version===before.active,"RANK_EXIT_SNAPSHOT");
 demand(current.result.action==="worker-exit-and-barrier"&&current.result.storedControls==="normal"&&current.result.barrierEpoch===6&&current.result.activeWriters===0,"RANK_EXIT_PREDEPLOY_STATE");
 demand(same(await stable(),before),"RANK_EXIT_PREDEPLOY_DRIFT");await detached();await refs();
 console.log("RANK_EXIT_DEPLOY_START");
 const deployment=await requestJson("https://api.cloudflare.com/client/v4",connection.workerToken,root+wp+"/deployments",{method:"POST",body:{strategy:"percentage",versions:[{version_id:id,percentage:100}]},label:"RANK_EXIT_DEPLOY"});
 const after=await stable();demand(deployment?.id===after.id&&after.id!==before.id&&after.active===id&&same(after.ids,before.ids),"RANK_EXIT_DEPLOY_RECEIPT");
 let ready=false;
 for(let i=0;i<13;i++){const h=await health(),barrier=await control.status(),worker=await read.workerSnapshot();demand(worker.version===id&&barrier.owner===p.runId&&barrier.epoch===6&&barrier.active===0,"RANK_EXIT_POSTDEPLOY_DRIFT");const x=inspectExitSnapshot({record,snapshot:worker,modules,connection,barrier,h});demand(x.activeControls==="normal","RANK_EXIT_POSTDEPLOY_CONTROLS");if(x.action==="barrier-open-only"){ready=true;break;}if(i<12)await new Promise(r=>setTimeout(r,5000));}
 demand(ready,"RANK_EXIT_HEALTH_TIMEOUT");
 console.log("RANK_EXIT_NORMAL_CONFIRMED");
 await refs();const final=await ctx.snapshot();demand(final.version===id&&final.result.action==="barrier-open-only"&&final.result.barrierEpoch===6&&final.result.activeWriters===0,"RANK_EXIT_PREOPEN");
 const path="/d1/database/"+connection.controlDatabase+"/query";
 const rows=await read.control(path,{method:"POST",body:{sql:retainedControlSql.status},label:"RANK_EXIT_RETAINED_READ"});
 const r=rows?.[0]?.results?.[0];demand(rows?.length===1&&rows[0].success===true&&rows[0].meta?.served_by_primary===true&&rows[0].results.length===1&&r?.epoch===6&&r.owner===p.runId&&r.total===8&&r.retained===8&&retainedFingerprint(r.items)===retainedEightFingerprint,"RANK_EXIT_RETAINED_PROOF");
 console.log("RANK_EXIT_BARRIER_OPEN_START");
 const opened=await requestJson("https://api.cloudflare.com/client/v4",connection.controlToken,root+path,{method:"POST",body:{sql:retainedControlSql.open,params:["6",p.runId,r.items]},label:"RANK_EXIT_OPEN"});
 assertOpenReceipt(opened);
 const end=await ctx.snapshot();demand(end.version===id&&end.result.action==="already-open"&&end.result.barrierEpoch===6&&end.result.retained===8,"RANK_EXIT_FINAL");
 await refs();
 console.log("RANK_EXIT_RECOVERY_OK",JSON.stringify({schemaVersion:113,retained:8,barrierClosed:false,normalHealth:true,rankFlagsEnabled:false,workerDeployments:1,barrierOpens:1,migrationWrites:0}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("RANK_EXIT_RECOVERY_STOP",/^(RANK|DB|RECOVERY|LIVE|HEALTH)_[A-Z0-9_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;});
