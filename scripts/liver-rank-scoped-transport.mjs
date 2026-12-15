// LR10-B3: scoped production transport factory; no CLI or credential loading.
import {rankPlanCertificate,validateRankBatches} from "./liver-rank-apply-preflight.mjs";
import {approvedBatches,assertExactBatch,assertBatchResults} from "./db-release-execute.mjs";
import {assertRecoveryRequest} from "./db-release-adapter.mjs";
import {retainedControlSql} from "./db-release-control.mjs";
import {request} from "./release-renewal.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const root="/repos/rinseishirasu/poppoo-official",lockRef="refs/tags/poppoo-db-release-attempt/0113-liver-rank";
export function createRankScopedTransport({connection,plan,migrations,inspection,runId,authorize,requestJson=request,certificate=rankPlanCertificate,attempt=1}){
 demand(attempt===1||attempt===2,"RANK_ATTEMPT_SCOPE");
 const attemptRef=attempt===2?lockRef+"-r2":lockRef;
 const {account,database,controlDatabase,workerToken,d1Token,controlToken,githubToken,recoveryToken}=connection;
 const credentials=[workerToken,d1Token,controlToken,githubToken,recoveryToken];
 demand(/^[a-f0-9]{32}$/.test(account||"")&&UUID.test(database||"")&&UUID.test(controlDatabase||"")&&database!==controlDatabase&&credentials.every(t=>typeof t==="string"&&t.length>0)&&new Set(credentials).size===5&&/^[1-9][0-9]{0,19}$/.test(runId||"")&&typeof authorize==="function","RANK_TRANSPORT_CONTEXT");
 const p=structuredClone(plan),m=structuredClone(migrations);
 validateRankBatches(p,m,inspection,structuredClone(certificate));
 const batches=approvedBatches(p,m,inspection.ledger),db="/d1/database/"+database+"/query",control="/d1/database/"+controlDatabase+"/query";
 const gh=(token,path,o)=>requestJson("https://api.github.com",token,path,o);
 const cf=(token,path,o)=>requestJson("https://api.cloudflare.com/client/v4",token,"/accounts/"+account+path,o);
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 let stage="initial",next=0,busy=false,stopped=false;
 const once=async (expected,action,fn)=>{
  demand(!busy&&!stopped&&expected.includes(stage),"RANK_TRANSPORT_STAGE");busy=true;
  try{demand(await authorize({action,stage,version:111+next,base:p.base,candidate:p.candidate})===true,"RANK_TRANSPORT_AUTH");return await fn();}
  catch(e){stopped=true;throw e;}finally{busy=false;}
 };
 return Object.freeze({
  status:()=>({stage,next,busy,stopped,productionAuthorized:false}),
  lock:()=>once(["initial"],"lock",async()=>{
   const r=await gh(githubToken,root+"/git/refs",{method:"POST",body:{ref:attemptRef,sha:p.candidate},label:"RANK_LOCK"});
   demand(r?.ref===attemptRef&&r.object?.type==="commit"&&r.object.sha===p.candidate,"RANK_LOCK_RECEIPT");stage="locked";return r;
  }),
  recovery:(path,o={})=>once(["locked","closed","migrating","migrated"],"recovery",async()=>{
   assertRecoveryRequest({path,method:o.method,body:o.body,candidate:p.candidate,runId});
   if(o.method==="PUT")demand(path.includes("/contents/settings/")?stage==="locked":stage==="closed","RANK_RECOVERY_ORDER");
   return gh(recoveryToken,path,o);
  }),
  close:(body)=>once(["locked"],"close",async()=>{
   const params=body?.params;
   demand(same(Object.keys(body||{}).sort(),["params","sql"])&&body.sql===retainedControlSql.close&&Array.isArray(params)&&params.length===3&&params[0]===runId&&/^\d+$/.test(params[1])&&typeof params[2]==="string","RANK_CLOSE_SCOPE");
   const r=await cf(controlToken,control,{method:"POST",body:structuredClone(body),label:"RANK_CONTROL_CLOSE"});
   demand(Array.isArray(r)&&r.length===1&&r[0]?.success===true&&r[0].meta?.served_by_primary===true&&r[0].results?.length===1&&r[0].results[0].owner===runId&&r[0].results[0].epoch===Number(params[1])+1,"RANK_CLOSE_RECEIPT");
   stage="closed";return r;
  }),
  writeBatch:r=>once(["closed","migrating"],"batch",async()=>{
   demand(next<batches.length,"RANK_BATCH_LIMIT");const batch=batches[next];
   assertExactBatch({database,...r,approved:batch});
   const result=await cf(d1Token,db,{method:"POST",body:structuredClone(batch.body),label:"RANK_APPROVED_MIGRATION"});
   assertBatchResults(result,batch);next++;stage=next===2?"migrated":"migrating";return result;
  }),
  publish:()=>once(["migrated"],"publish",async()=>{
   const r=await gh(githubToken,root+"/git/refs/heads/main",{method:"PATCH",body:{sha:p.candidate,force:false},label:"RANK_MAIN_PUBLISH"});
   demand(r?.object?.sha===p.candidate,"RANK_PUBLISH_RECEIPT");stage="published";return r;
  }),
  open:body=>once(["published"],"open",async()=>{
   const params=body?.params;
   demand(same(Object.keys(body||{}).sort(),["params","sql"])&&body.sql===retainedControlSql.open&&Array.isArray(params)&&params.length===3&&/^\d+$/.test(params[0])&&params[1]===runId&&typeof params[2]==="string","RANK_OPEN_SCOPE");
   const r=await cf(controlToken,control,{method:"POST",body:structuredClone(body),label:"RANK_CONTROL_OPEN"});
   demand(Array.isArray(r)&&r.length===1&&r[0]?.success===true&&r[0].meta?.served_by_primary===true&&r[0].results?.length===1&&r[0].results[0].owner===null&&r[0].results[0].epoch===Number(params[0]),"RANK_OPEN_RECEIPT");stage="complete";return r;
  })
 });
}
