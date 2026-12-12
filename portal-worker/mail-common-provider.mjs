import {commonMailCatalog,commonRecipientGuard} from "./mail-common.mjs";
import {emailRoutingClient} from "./mail-routing.mjs";
const now=()=>Math.floor(Date.now()/1000);
const changed=r=>Number(r?.meta?.changes??0)===1;
const adminGuard="EXISTS(SELECT 1 FROM accounts a JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=? AND a.role='admin' AND a.status='active' AND p.level='system')";
const candidateSql="SELECT m.local_part,m.revision AS assignment_revision,m.member_id,t.revision AS route_revision,t.destination,q.provider_destination_id FROM mail_common_assignments m JOIN accounts a ON a.member_id=m.member_id AND a.role='member' AND a.status='active' JOIN mail_member_addresses r ON r.member_id=m.member_id AND r.state='reserved' AND a.email=r.address COLLATE NOCASE JOIN mail_member_routes t ON t.member_id=m.member_id AND t.state='active' JOIN mail_forwarding_requests q ON q.member_id=m.member_id AND q.state='active' AND q.revision=t.revision AND q.destination=t.destination AND q.proof_verified_at IS NOT NULL AND q.provider_destination_id IS NOT NULL JOIN mail_common_consents c ON c.local_part=m.local_part AND c.assignment_revision=m.revision AND c.member_id=m.member_id AND c.account_id=a.id AND c.route_revision=t.revision AND c.decision='accepted' WHERE m.local_part=? AND "+commonRecipientGuard;
const routeSql="SELECT * FROM mail_common_routes WHERE local_part=?";
const validId=id=>typeof id==="string"&&/^[a-f0-9]{32}$/i.test(id);
const same=(a,b)=>a&&b&&["local_part","assignment_revision","member_id","route_revision","destination"].every(k=>a[k]===b[k]);
const matching=(r,address)=>Array.isArray(r?.matchers)&&r.matchers.some(m=>m?.type==="literal"&&m.field==="to"&&String(m.value).toLowerCase()===address);
function exact(rule,address,destination,id){
 if(!validId(rule?.id)||(id&&rule.id!==id)||rule.name!=="POPPŌ common "+address||rule.enabled!==true||(rule.source&&rule.source!=="api")||rule.matchers?.length!==1||!matching(rule,address)||rule.actions?.length!==1)return false;
 const a=rule.actions[0];
 return destination===null?a.type==="drop"&&(!a.value||a.value.length===0):a.type==="forward"&&a.value?.length===1&&a.value[0]===destination;
}
function guard(env,actor,local){
 if(env.POPPOO_MAIL_COMMON_ENABLED!=="true"||env.POPPOO_MAIL_COMMON_CONSENT_ENABLED!=="true"||env.POPPOO_MAIL_COMMON_ROUTING_ENABLED!=="true"||actor?.role!=="admin"||typeof actor.id!=="string")throw Error("common-routing-disabled");
 const item=commonMailCatalog.find(x=>x.local===local);
 if(!item)throw Error("common-alias-invalid");
 return item.address;
}
async function inventory(client,address){
 if((await client.getCatchAll())?.enabled!==false)throw Error("common-catchall-unsafe");
 const rules=await client.listRules();
 if(!Array.isArray(rules))throw Error("common-inventory-invalid");
 return rules.filter(r=>matching(r,address));
}
async function transition(db,local,operation,from,to,id,actor){
 const condition=to==="active"&&from==="activating"?" AND "+adminGuard+" AND EXISTS(SELECT 1 FROM ("+candidateSql+") x WHERE x.assignment_revision=mail_common_routes.assignment_revision AND x.member_id=mail_common_routes.member_id AND x.route_revision=mail_common_routes.route_revision AND x.destination=mail_common_routes.destination)":"";
 const result=await db.batch([
  db.prepare("UPDATE mail_common_routes SET state=?,provider_rule_id=COALESCE(?,provider_rule_id),updated_at=? WHERE local_part=? AND operation_id=? AND state=?"+condition).bind(to,id,now(),local,operation,from,...(condition?[actor.id,local]:[])),
  db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),actor.id,"mail.common.route."+to,local)
 ]);
 if(!changed(result[0]))throw Error("common-route-transition-conflict");
}
export async function activateCommonRoute(env,actor,local,client=emailRoutingClient(env)){
 const address=guard(env,actor,local),db=env.DB;
 const old=await db.prepare(routeSql).bind(local).first();
 if(old&&old.state!=="stopped")throw Error("common-route-stop-required");
 const operation=crypto.randomUUID();
 const result=await db.prepare("INSERT INTO mail_common_routes(local_part,assignment_revision,member_id,route_revision,destination,provider_rule_id,operation_id,state,updated_at) SELECT x.local_part,x.assignment_revision,x.member_id,x.route_revision,x.destination,NULL,?,'activating',? FROM ("+candidateSql+") x WHERE "+adminGuard+" ON CONFLICT(local_part) DO UPDATE SET assignment_revision=excluded.assignment_revision,member_id=excluded.member_id,route_revision=excluded.route_revision,destination=excluded.destination,operation_id=excluded.operation_id,state='activating',updated_at=excluded.updated_at WHERE mail_common_routes.state='stopped' AND mail_common_routes.operation_id=?").bind(operation,now(),local,actor.id,old?.operation_id??"").run();
 if(!changed(result))throw Error("common-route-claim-conflict");
 let attempted=false,providerId=null;
 try{
  const row=await db.prepare(routeSql).bind(local).first(),candidate=await db.prepare(candidateSql).bind(local).first();
  if(row?.operation_id!==operation||!same(row,candidate))throw Error("common-consent-stale");
  const dest=await client.getDestination(candidate.provider_destination_id);
  if(dest?.id!==candidate.provider_destination_id||dest.email!==row.destination||typeof dest.verified!=="string"||!Number.isFinite(Date.parse(dest.verified)))throw Error("common-provider-unverified");
  const matches=await inventory(client,address);
  if(row.provider_rule_id){
   if(matches.length!==1||!exact(matches[0],address,null,row.provider_rule_id)||!exact(await client.getRule(row.provider_rule_id),address,null,row.provider_rule_id))throw Error("common-rule-drift");
  }else if(matches.length)throw Error("common-rule-conflict");
  if(!same(row,await db.prepare(candidateSql).bind(local).first())||!await db.prepare("SELECT 1 AS ok WHERE "+adminGuard).bind(actor.id).first())throw Error("common-consent-stale");
  attempted=true;
  const response=await client.writeCommonRule(row.provider_rule_id??null,local,row.destination,dest,{local,destination:row.destination,verified:true});
  if(!exact(response,address,row.destination,row.provider_rule_id))throw Error("common-rule-response-invalid");
  providerId=response.id;
  if(!exact(await client.getRule(providerId),address,row.destination,providerId)||!same(row,await db.prepare(candidateSql).bind(local).first()))throw Error("common-rule-review-required");
  await transition(db,local,operation,"activating","active",providerId,actor);
  return true;
 }catch{
  // A verified provider identity may be stopped explicitly; ambiguous writes are not replayed.
  await transition(db,local,operation,"activating",attempted?"activation_review":"activation_rejected",providerId,actor).catch(()=>{});
  if(providerId){
   // Only a known rule, still ineligible at the atomic stop claim, can be
   // compensated. Unidentified provider writes remain in review.
   try{await stopCommonRouteInternal(env,{id:null},local,client,true);}catch{}
  }
  throw Error(attempted?"common-activation-review":"common-activation-rejected");
 }
}
export async function stopCommonRoute(env,actor,local,client=emailRoutingClient(env)){
 return stopCommonRouteInternal(env,actor,local,client,false);
}
async function stopCommonRouteInternal(env,actor,local,client,lifecycle){
 const member=actor?.role==="member";
 const address=lifecycle?commonMailCatalog.find(x=>x.local===local)?.address:guard(env,member?{id:actor.id,role:"admin"}:actor,local),db=env.DB,operation=crypto.randomUUID();
 if(!address)throw Error("common-alias-invalid");
 // A member may only stop an owned route for which their withdrawal is recorded.
 const memberGuard="EXISTS(SELECT 1 FROM accounts a JOIN mail_common_consents c ON c.account_id=a.id WHERE a.id=? AND a.role='member' AND a.status='active' AND a.member_id=mail_common_routes.member_id AND c.member_id=a.member_id AND c.local_part=mail_common_routes.local_part AND c.assignment_revision=mail_common_routes.assignment_revision AND c.route_revision=mail_common_routes.route_revision AND c.decision='withdrawn')";
 const lifecycleGuard="NOT EXISTS(SELECT 1 FROM ("+candidateSql+") x WHERE x.assignment_revision=mail_common_routes.assignment_revision AND x.member_id=mail_common_routes.member_id AND x.route_revision=mail_common_routes.route_revision AND x.destination=mail_common_routes.destination)";
 const result=await db.prepare("UPDATE mail_common_routes SET state='stopping',operation_id=?,updated_at=? WHERE local_part=? AND (state='active' OR (state IN ('activation_review','stop_review') AND provider_rule_id IS NOT NULL)) AND "+(lifecycle?lifecycleGuard:member?memberGuard:adminGuard)).bind(operation,now(),local,lifecycle?local:actor.id).run();
 if(!changed(result))throw Error("common-stop-conflict");
 let attempted=false;
 try{
  const row=await db.prepare(routeSql).bind(local).first();
  if(row?.operation_id!==operation||!validId(row.provider_rule_id))throw Error("common-stop-stale");
  const rules=await client.listRules();
  if(!Array.isArray(rules))throw Error("common-inventory-invalid");
  const matches=rules.filter(r=>matching(r,address));
  if(matches.length!==1||!exact(matches[0],address,row.destination,row.provider_rule_id)||!exact(await client.getRule(row.provider_rule_id),address,row.destination,row.provider_rule_id))throw Error("common-rule-drift");
  attempted=true;
  const response=await client.stopCommonRule(row.provider_rule_id,local);
  if(!exact(response,address,null,row.provider_rule_id)||!exact(await client.getRule(row.provider_rule_id),address,null,row.provider_rule_id))throw Error("common-stop-review-required");
  await transition(db,local,operation,"stopping","stopped",row.provider_rule_id,actor);
  return true;
 }catch{
  await transition(db,local,operation,"stopping","stop_review",null,actor).catch(()=>{});
  throw Error(attempted?"common-stop-review":"common-stop-rejected");
 }
}

export async function commonRouteOverview(db){
 const rows=(await db.prepare("SELECT local_part,state FROM mail_common_routes ORDER BY local_part").all()).results||[];
 const out=[];
 for(const item of commonMailCatalog){
  const candidate=await db.prepare(candidateSql).bind(item.local).first();
  out.push({local:item.local,consentReady:!!candidate,state:rows.find(r=>r.local_part===item.local)?.state||"unconfigured"});
 }
 return out;
}

export async function stopWithdrawnCommonRoute(env,actor,local,revision,routeRevision,client){
 if(actor?.role!=="member"||typeof actor.id!=="string"||!commonMailCatalog.some(x=>x.local===local))throw Error("common-withdraw-invalid");
 const db=env.DB;
 const consent=await db.prepare("SELECT c.local_part FROM mail_common_consents c JOIN accounts a ON a.id=c.account_id AND a.member_id=c.member_id WHERE c.local_part=? AND c.assignment_revision=? AND c.route_revision=? AND c.decision='withdrawn' AND a.id=? AND a.role='member' AND a.status='active'").bind(local,revision,routeRevision,actor.id).first();
 if(!consent)throw Error("common-withdraw-not-recorded");
 const row=await db.prepare(routeSql).bind(local).first();
 if(!row||row.state==="stopped")return true;
 if(row.member_id!==actor.member_id||row.assignment_revision!==revision||row.route_revision!==routeRevision||!["active","activation_review","stop_review"].includes(row.state))throw Error("common-withdraw-stop-pending");
 return stopCommonRoute(env,actor,local,client);
}

// Read-back only: never repeat an uncertain external operation. Unknown rule
// identity or in-flight operations require manual investigation.
export async function reconcileCommonRoute(env,actor,local,client=emailRoutingClient(env)){
 const address=guard(env,actor,local),db=env.DB;
 if(env.POPPOO_MAIL_RECOVERY_ENABLED!=="true"||!await db.prepare("SELECT 1 AS ok WHERE "+adminGuard).bind(actor.id).first())throw Error("common-recovery-forbidden");
 const row=await db.prepare(routeSql).bind(local).first();
 if(!row||!["activation_review","stop_review"].includes(row.state)||!validId(row.provider_rule_id))throw Error("common-recovery-unavailable");
 const rules=await client.listRules();
 if(!Array.isArray(rules))throw Error("common-inventory-invalid");
 const matches=rules.filter(r=>matching(r,address));
 if(matches.length!==1||matches[0].id!==row.provider_rule_id)throw Error("common-recovery-conflict");
 const current=await client.getRule(row.provider_rule_id);
 let next;
 if(exact(matches[0],address,null,row.provider_rule_id)&&exact(current,address,null,row.provider_rule_id))next="stopped";
 else if(row.state==="activation_review"&&exact(matches[0],address,row.destination,row.provider_rule_id)&&exact(current,address,row.destination,row.provider_rule_id)){
  const candidate=await db.prepare(candidateSql).bind(local).first();
  if(!same(row,candidate)||(await client.getCatchAll())?.enabled!==false)throw Error("common-recovery-stop-required");
  const dest=await client.getDestination(candidate.provider_destination_id);
  if(dest?.id!==candidate.provider_destination_id||dest.email!==row.destination||typeof dest.verified!=="string"||!Number.isFinite(Date.parse(dest.verified)))throw Error("common-recovery-stop-required");
  next="active";
 }else throw Error("common-recovery-conflict");
 // Re-check the authority and consent in the same conditional write.
 const condition=next==="active"?" AND EXISTS(SELECT 1 FROM ("+candidateSql+") x WHERE x.assignment_revision=mail_common_routes.assignment_revision AND x.member_id=mail_common_routes.member_id AND x.route_revision=mail_common_routes.route_revision AND x.destination=mail_common_routes.destination)":"";
 const args=[next,now(),local,row.operation_id,row.state,row.provider_rule_id,actor.id,...(next==="active"?[local]:[])];
 const result=await db.batch([
  db.prepare("UPDATE mail_common_routes SET state=?,updated_at=? WHERE local_part=? AND operation_id=? AND state=? AND provider_rule_id=? AND "+adminGuard+condition).bind(...args),
  db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),actor.id,"mail.common.route.reconciled."+next,local)
 ]);
 if(!changed(result[0]))throw Error("common-recovery-conflict");
 return true;
}

export async function syncIneligibleCommonRoutes(env,client=emailRoutingClient(env),registry=null){
 if(env.POPPOO_MAIL_LIFECYCLE_ENABLED!=="true"||env.POPPOO_MAIL_ROUTING_ENABLED!=="true")throw Error("common-lifecycle-disabled");
 const db=env.DB,table=await db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type='table' AND name='mail_common_routes'").first();
 if(!table)return {stopped:0,review:0};
 if(registry!==null){
  if(!Array.isArray(registry))throw Error("common-lifecycle-registry-invalid");
  const counts=new Map();
  for(const m of registry)if(typeof m?.id==="string")counts.set(m.id.toLowerCase(),(counts.get(m.id.toLowerCase())||0)+1);
  for(const m of registry){
   if(typeof m?.id!=="string"||m.isRetired!==true||counts.get(m.id.toLowerCase())!==1)continue;
   await db.batch([
    db.prepare("UPDATE mail_common_consents SET decision='withdrawn',decided_at=? WHERE member_id=? AND decision='accepted'").bind(now(),m.id),
    db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,NULL,'mail.common.consent.retired',? WHERE changes()>0").bind(crypto.randomUUID(),m.id)
   ]);
  }
 }
 const rows=(await db.prepare("SELECT local_part,state,assignment_revision,member_id,route_revision,destination FROM mail_common_routes WHERE state NOT IN ('stopped','activation_rejected')").all()).results||[];
 let stopped=0,review=0;
 for(const row of rows){
  if(!commonMailCatalog.some(x=>x.local===row.local_part)){review++;continue;}
  if(same(row,await db.prepare(candidateSql).bind(row.local_part).first()))continue;
  try{await stopCommonRouteInternal(env,{id:null},row.local_part,client,true);stopped++;}catch{review++;}
 }
 return {stopped,review};
}
