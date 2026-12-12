// One approved retry of the additive 0097..0103 release only. No tracking row mutations.
import {createHash} from 'node:crypto';
import {git} from './release-renewal.mjs';
import {createControlClient} from './db-release-control.mjs';
const demand=(ok,c)=>{if(!ok)throw Error(c)};
const before='f5f5ac246baa9dcf7230ab9f404543b7f5cb6ec8';
const reviewed='4ceb0659e949adfd7938c30457207fb8242f1335';
const fingerprint='afe708d9f8d2d6ea1caf0e67b6e5d67f58b9775cf64dd9c29868f309274e9f5d';
const retryFiles=new Set(['scripts/db-release-restart.mjs','scripts/db-release-adapter.mjs','scripts/db-release-controller.mjs','scripts/db-release-runner.mjs','portal-worker/tests/db_release_control.mjs']);
export function restartScope(base,candidate){
 if(git('merge-base',before,base)!==before)return false;
 const diff=(a,b)=>git('diff','--raw','--no-abbrev','--no-renames',a,b);
 const changed=git('diff','--name-only','--no-renames',before,base).split('\n');
 demand(changed.length===retryFiles.size&&changed.every(p=>retryFiles.has(p)),'DB_RESTART_BASE');
 demand(git('merge-base',reviewed,candidate)===reviewed&&diff(base,candidate)===diff(before,reviewed),'DB_RESTART_DELTA');
 return true;
}
export function attemptRef(plan,restart){
 if(restart)demand(plan.baselineVersion===96&&plan.targetVersion===103,'DB_RESTART_VERSION');
 return 'refs/tags/poppoo-db-release-attempt/'+String(plan.targetVersion).padStart(4,'0')+(restart?'-hf14-r2':'');
}
const list="(SELECT json_group_array(json_array(epoch,kind,id)) FROM (SELECT epoch,kind,id FROM release_invocations ORDER BY epoch,kind,id LIMIT 9))";
const guard=" AND (SELECT COUNT(*) FROM release_invocations)=8 AND "+list+"=?";
const read="SELECT epoch,owner,"+list+" AS items FROM release_barrier WHERE singleton=1";
const close="UPDATE release_barrier SET owner=?,epoch=2 WHERE singleton=1 AND owner IS NULL AND epoch=1"+guard+" RETURNING epoch,owner";
const open="UPDATE release_barrier SET owner=NULL WHERE singleton=1 AND epoch=2 AND owner=?"+guard+" RETURNING epoch,owner";
export function digestItems(items){
 const rows=JSON.parse(items);
 demand(Array.isArray(rows)&&rows.length===8&&rows.every(r=>Array.isArray(r)&&r.length===3&&
   (r[0]===0||r[0]===1)&&['http','cron'].includes(r[1])&&typeof r[2]==='string')&&
   new Set(rows.map(r=>r[2])).size===8,'DB_RESTART_COUNT');
 return createHash('sha256').update(JSON.stringify(rows.map(r=>JSON.stringify(r)).sort())).digest('hex');
}
export function restartControl(context){
 const {control,mode,runId,cf}=context;
 const standard=createControlClient(context);
 const query=async(sql,params)=>{
  const r=await cf('/d1/database/'+control+'/query',{method:'POST',body:{sql,...(params?{params}:{})},label:'DB_RESTART_CONTROL'});
  demand(Array.isArray(r)&&r.length===1&&r[0]?.success===true&&r[0].meta?.served_by_primary===true&&
    Array.isArray(r[0].results)&&r[0].results.length===1,'DB_RESTART_CONTROL_UNCONFIRMED');
  return r[0].results[0];
 };
 let closed=false,opened=false,attempted=false;
 async function inspect(epoch,owner){
  await standard.checkTarget();
  const row=await query(read);
  demand(row.epoch===epoch&&row.owner===owner,'DB_RESTART_LOCK_CHANGED');
  demand(digestItems(row.items)===fingerprint,'DB_RESTART_ROWS_CHANGED');
  return row.items;
 }
 const verify=async proof=>{
  demand(closed&&!opened&&proof?.owner===runId&&proof.epoch===2,'DB_RESTART_NOT_OWNER');
  await inspect(2,runId);
  return {closed:true,owner:runId,epoch:2,active:8,retained:8};
 };
 return {
  status:async()=>{await inspect(1,null);return {epoch:1,owner:null,active:8,retained:8};},
  close:async owner=>{
   demand(mode==='apply'&&owner===runId&&!attempted,'DB_RESTART_CLOSE_FORBIDDEN');
   attempted=true;
   const rows=await inspect(1,null);
   const receipt=await query(close,[runId,rows]);
   demand(receipt.owner===runId&&receipt.epoch===2,'DB_RESTART_CLOSE_UNCONFIRMED');
   closed=true;
   await verify(receipt);
   return receipt;
  },
  verify,
  open:async proof=>{
   await verify(proof);
   const rows=await inspect(2,runId);
   opened=true;
   const receipt=await query(open,[runId,rows]);
   demand(receipt.owner===null&&receipt.epoch===2,'DB_RESTART_OPEN_UNCONFIRMED');
   const s=await standard.status();
   demand(s.owner===null&&s.epoch===2,'DB_RESTART_REOPEN_UNCONFIRMED');
  }
 };
}
