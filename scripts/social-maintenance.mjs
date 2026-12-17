// Isolated maintenance coordinator. No live HTTP or production entrypoint.
import {createRetainedEightControl,retainedControlSql,waitForDrain} from "./db-release-control.mjs";
import {assertControlRead} from "./social-production-plan.mjs";
const demand=(x,c)=>{if(!x)throw Error(c)};
const receipt=r=>r?.durable===true&&r.verified===true&&/^[a-f0-9]{64}$/.test(r.digest||"");
export function createSocialControlTransport({control,runId,send}){
 demand(typeof send==="function"&&/^[1-9][0-9]{0,19}$/.test(runId||"")&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(control||""),"SOCIAL_CONTROL_CONTEXT");
 const path="/d1/database/"+control+"/query";
 return (p,o={})=>{
  if(p===path&&o.method==="POST"&&[retainedControlSql.close,retainedControlSql.open].includes(o.body?.sql)){
   const a=o.body.params,close=o.body.sql===retainedControlSql.close;
   demand(Object.keys(o.body).sort().join(",")==="params,sql"&&Array.isArray(a)&&a.length===3&&(close?a[0]===runId:a[1]===runId)&&/^[1-9][0-9]*$/.test(close?a[1]:a[0])&&typeof a[2]==="string","SOCIAL_CONTROL_WRITE_SCOPE");
  }else assertControlRead(p,o,control);
  return send(p,structuredClone(o));
 };
}
export function createSocialMaintenance({control,database,runId,send,checks,drainOptions={}}){
 const barrier=createRetainedEightControl({control,database,runId,mode:"apply",cf:createSocialControlTransport({control,runId,send})});
 return createSocialMaintenanceState({barrier,runId,checks,drainOptions});
}
// Injectable barrier for credential-free tests. Production adapter must use the pinned constructor above.
export function createSocialMaintenanceState({barrier,runId,checks,drainOptions={}}){
 demand(/^[1-9][0-9]{0,19}$/.test(runId||"")&&["status","close","verify","open"].every(k=>typeof barrier?.[k]==="function")&&["assertNormal","assertMaintenance","assertIdle","assertIntegrity","assertFinalNormal"].every(k=>typeof checks?.[k]==="function"),"SOCIAL_MAINTENANCE_CONTEXT");
 let stage="initial",failed=false,busy=false,epoch,proof;
 const once=async(expected,fn)=>{demand(!failed&&!busy&&stage===expected,"SOCIAL_MAINTENANCE_STAGE");busy=true;try{return await fn()}catch(e){failed=true;throw e}finally{busy=false}};
 const drained=async()=>{const s=await barrier.verify(proof);demand(s?.closed===true&&s.owner===runId&&s.epoch===proof.epoch&&s.active===0&&s.retained===8,"SOCIAL_CONTROL_DRAIN");return s};
 return Object.freeze({
  status:()=>({stage,failed,busy,productionAuthorized:false}),
  prepare:()=>once("initial",async()=>{await checks.assertNormal(113);const s=await barrier.status();demand(s.owner===null&&s.retained===8&&Number.isSafeInteger(s.epoch)&&s.epoch>=2,"SOCIAL_CONTROL_INITIAL");epoch=s.epoch;stage="prepared"}),
  closeAndDrain:settings=>once("prepared",async()=>{demand(receipt(settings),"SOCIAL_SETTINGS_RECEIPT");await checks.assertMaintenance(113);proof=await barrier.close(runId);demand(proof?.owner===runId&&proof.epoch===epoch+1,"SOCIAL_CONTROL_EPOCH");await waitForDrain({barrier,proof,...drainOptions});await drained();await checks.assertIdle();await checks.assertIntegrity();stage="drained"}),
  verifyDrained:async version=>{demand(!failed&&!busy&&stage==="drained"&&[113,114,115,116].includes(version),"SOCIAL_CONTROL_STAGE");try{await drained();await checks.assertMaintenance(version);await checks.assertIdle();await checks.assertIntegrity()}catch(e){failed=true;throw e}},
  reopen:pages=>once("drained",async()=>{demand(pages?.verified===true&&Number.isSafeInteger(pages.runId)&&pages.runId>0,"SOCIAL_PAGES_RECEIPT");await drained();await checks.assertFinalNormal(116,pages);await checks.assertIntegrity();await barrier.open(proof);const s=await barrier.status();demand(s.owner===null&&s.epoch===proof.epoch&&s.retained===8,"SOCIAL_CONTROL_REOPEN");stage="reopened"})
 });
}
