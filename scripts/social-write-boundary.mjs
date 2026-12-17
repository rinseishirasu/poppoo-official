// Isolated write boundary. No production transport or entrypoint.
import {createHash} from "node:crypto";
import {approvedBatches,assertExactBatch,assertBatchResults} from "./db-release-execute.mjs";
import {assertRecoveryRequest} from "./db-release-adapter.mjs";
import {socialPlanCertificate as c} from "./social-apply-admission.mjs";
const pins=Object.freeze({"0114_social_link_jobs.sql":"0edfd51a00d3a18434658c97bc1ec076d31281ce","0115_social_link_api_budget.sql":"002a1f67859b3f655dc4ef9d72364436ca1e0d1e","0116_social_link_templates.sql":"7cf296ffdc2ae413042ef5f3e0fe56a25a8785ed"});
const demand=(v,msg)=>{if(!v)throw Error(msg)};
const sha=/^[a-f0-9]{40}$/,uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const blob=s=>{const b=Buffer.from(s,"utf8");return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex")};
export function createSocialWriteBoundary({plan,migrations,ledger,database,runId,io,release=c}){
 demand(plan?.base===release.base&&plan.candidate===release.candidate&&plan.baselineVersion===113&&plan.targetVersion===116&&ledger==="absent"&&uuid.test(database||"")&&/^[1-9][0-9]{0,19}$/.test(runId||""),"SOCIAL_WRITE_CONTEXT");
 demand(Array.isArray(migrations)&&migrations.length===3&&migrations.every((m,i)=>m.name===Object.keys(pins)[i]&&typeof m.sql==="string"&&blob(m.sql)===pins[m.name]),"SOCIAL_WRITE_SQL_PIN");
 const batches=approvedBatches(plan,migrations,ledger);
 demand(batches.length===3&&["gh","d1","recovery","assertBoundary"].every(k=>typeof io?.[k]==="function"),"SOCIAL_WRITE_IO");
 const lockRef="refs/tags/poppoo-db-release-attempt/0116-social-r1",root="/repos/rinseishirasu/poppoo-release-recovery/contents/";
 const base=plan.base,candidate=plan.candidate;
 let stage="initial",next=0,busy=false,failed=false;
 const requireStage=s=>demand(!failed&&!busy&&stage===s,"SOCIAL_WRITE_STAGE");
 const once=async fn=>{demand(!failed&&!busy,"SOCIAL_WRITE_STOPPED");busy=true;try{return await fn()}catch(e){failed=true;throw e}finally{busy=false}};
 return Object.freeze({
  status:()=>({stage,next,failed,busy,productionAuthorized:false}),
  lock:()=>{requireStage("initial");return once(async()=>{
   await io.assertBoundary("normal",113);
   const r=await io.gh("/git/refs",{method:"POST",body:{ref:lockRef,sha:candidate},label:"SOCIAL_LOCK"});
   demand(r?.ref===lockRef&&r.object?.type==="commit"&&r.object.sha===candidate,"SOCIAL_LOCK_UNCONFIRMED");stage="locked";return r;
  })},
  recovery:(path,o={})=>{
   assertRecoveryRequest({path,method:o.method,body:o.body,candidate,runId});
   if((o.method||"GET")==="GET")return io.recovery(path,o);
   const settings=path===root+"settings/"+candidate+"/"+runId+".json";
   const approved=structuredClone(o);requireStage(settings?"locked":"maintenance-confirmed");
   return once(async()=>{await io.assertBoundary(settings?"normal":"drained",113);
    const r=await io.recovery(path,approved);demand(r?.content?.path===path.slice(root.length)&&sha.test(r.content.sha||"")&&sha.test(r.commit?.sha||""),"SOCIAL_RECOVERY_UNCONFIRMED");
    stage=settings?"settings-created":"checkpoint-created";return r;});
  },
  confirmMaintenance:()=>{requireStage("settings-created");return once(async()=>{await io.assertBoundary("settings-readback-and-drained",113);stage="maintenance-confirmed"})},
  confirmCheckpoint:()=>{requireStage("checkpoint-created");return once(async()=>{await io.assertBoundary("checkpoint-readback-and-drained",113);stage="migration"})},
  writeBatch:r=>{requireStage("migration");demand(next<batches.length,"SOCIAL_WRITE_BATCH_LIMIT");const batch=batches[next];
   demand(r&&Object.keys(r).length===3&&["path","method","body"].every(k=>Object.hasOwn(r,k)),"SOCIAL_WRITE_BATCH_SHAPE");
   assertExactBatch({database,path:r.path,method:r.method,body:r.body,approved:batch});
   return once(async()=>{await io.assertBoundary("migration-before",batch.version-1);next++;
    const result=await io.d1("/d1/database/"+database+"/query",{method:"POST",body:structuredClone(batch.body),label:"SOCIAL_APPROVED_MIGRATION"});
    assertBatchResults(result,batch);await io.assertBoundary("migration-after",batch.version);if(next===batches.length)stage="migrated";return result;});
  },
  publish:()=>{requireStage("migrated");return once(async()=>{await io.assertBoundary("candidate-maintenance",116);
   const r=await io.gh("/git/refs/heads/main",{method:"PATCH",body:{sha:candidate,force:false},label:"SOCIAL_MAIN_FAST_FORWARD"});
   demand(r?.object?.sha===candidate,"SOCIAL_PUBLISH_UNCONFIRMED");stage="published";return r;});
  }
 });
}
