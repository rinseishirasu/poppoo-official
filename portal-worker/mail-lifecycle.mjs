import {emailRoutingClient,memberMailAddress} from "./mail-routing.mjs";
const now=()=>Math.floor(Date.now()/1000);
const affected=r=>Number(r?.meta?.changes??0);
const locked=new Set(["activating","activation_review"]);
const pilotId=env=>typeof env?.POPPOO_MAIL_PILOT_MEMBER_ID==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(env.POPPOO_MAIL_PILOT_MEMBER_ID)?env.POPPOO_MAIL_PILOT_MEMBER_ID:"";
export async function mailTransitionGuard(db,memberExpression){
 const table=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mail_member_routes'").first();
 if(!table)return "";
 if(!["accounts.member_id","q.account_id"].includes(memberExpression))throw Error("mail-transition-expression");
 const key=memberExpression==="q.account_id"?"(SELECT a.member_id FROM accounts a WHERE a.id=q.account_id)":"accounts.member_id";
 return " AND NOT EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id="+key+" AND t.state<>'stopped') AND NOT EXISTS(SELECT 1 FROM mail_forwarding_requests f WHERE f.member_id="+key+" AND f.state IN ('activating','activation_review'))";
}
const sameAddress=(r,address)=>Array.isArray(r?.matchers)&&r.matchers.some(m=>m.type==="literal"&&m.field==="to"&&String(m.value).toLowerCase()===address);
const owned=(r,row)=>r?.id===row.provider_rule_id&&r.name==="POPPŌ member "+row.address&&(!r.source||r.source==="api")&&r.enabled===true&&r.matchers?.length===1&&sameAddress(r,row.address)&&r.actions?.length===1;
const forward=(r,row)=>owned(r,row)&&r.actions[0].type==="forward"&&r.actions[0].value?.length===1&&r.actions[0].value[0]===row.destination;
const drop=(r,row)=>owned(r,row)&&r.actions[0].type==="drop"&&(!r.actions[0].value||r.actions[0].value.length===0);
export async function loadMailLifecycleRows(db){
 const life=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='member_lifecycle_history'").first();
 const lifecycle=life?",(SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1) AS lifecycle_state":"";
 const attest=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mail_route_attestations'").first();
 const attestation=attest?",CASE WHEN EXISTS(SELECT 1 FROM mail_route_attestations x WHERE x.member_id=t.member_id AND x.provider_rule_id=t.provider_rule_id AND x.route_revision=t.revision AND x.proof_verified_at>0) THEN 1 ELSE 0 END AS current_attestation":"";
 const links=await db.prepare("SELECT name FROM sqlite_master WHERE type='view' AND name='account_links_active'").first();
 const linked=links?",CASE WHEN a.password_hash='linked-secondary-disabled-v1' AND NOT EXISTS(SELECT 1 FROM account_links_active l WHERE l.member_id=a.id) THEN 1 ELSE 0 END AS linked_unavailable":"";
 const result=await db.prepare("SELECT r.member_id,r.address,r.state AS reservation_state,a.status AS account_status,a.email AS account_email,t.provider_rule_id,t.destination,t.revision,t.state AS route_state,q.state AS request_state,CASE WHEN q.state='active' AND q.revision=t.revision AND q.destination=t.destination AND q.proof_verified_at IS NOT NULL AND q.provider_destination_id IS NOT NULL THEN 1 ELSE 0 END AS confirmed_legacy_route"+attestation+lifecycle+linked+" FROM mail_member_addresses r LEFT JOIN accounts a ON a.member_id=r.member_id AND a.role='member' LEFT JOIN mail_member_routes t ON t.member_id=r.member_id LEFT JOIN mail_forwarding_requests q ON q.member_id=r.member_id ORDER BY r.member_id").all();
 return result.results||[];
}
export function lifecycleDecision(row,registry,pilot=""){
 if(!Array.isArray(registry))throw Error("mail-lifecycle-registry-invalid");
 const entries=registry.filter(m=>typeof m?.id==="string"&&m.id.toLowerCase()===String(row.member_id).toLowerCase());
 const registered=entries.length===1&&entries[0].id===row.member_id;
 if(entries.length>1||entries.length===1&&!registered)return "review";
 if(row.reservation_state==="retired"||row.lifecycle_state==="left"||registered&&entries[0].isRetired===true)return "retire";
 // An absent registry entry could be a deletion or bad data; do not silently
 // classify it as retirement. A known inactive account still requires stopping.
 if((row.account_status!=="active"||row.linked_unavailable===1)&&row.provider_rule_id)return "stop";
 if(!registered)return "review";
 if(row.account_status==="active"&&String(row.account_email).toLowerCase()!==row.address&&row.provider_rule_id&&row.member_id!==pilot){
  // Persisted, member-bound proof and matching route revision are required.
  // Do not depend on rollout flags: closing setup must not stop valid receipt.
  if((row.confirmed_legacy_route!==1&&row.current_attestation!==1)||entries[0].published!==true||row.reservation_state!=="reserved"||memberMailAddress(row.member_id)!==row.address)return "stop";
 }
 if(row.member_id===pilot&&row.provider_rule_id&&entries[0].published!==true)return "retire";
 return "keep";
}
export function inspectMailLifecycle(rows,registry,rules,pilot=""){
 if(!Array.isArray(rules))throw Error("mail-lifecycle-inventory-invalid");
 return rows.map(row=>{
  const matches=rules.filter(r=>sameAddress(r,row.address));
  const rule=matches.length===1?matches[0]:null;
  let issue="none";
  if(locked.has(row.request_state)||["stopping","stop_review"].includes(row.route_state))issue="operation-review";
  else if(matches.length>1)issue="duplicate";
  else if(!row.provider_rule_id&&matches.length)issue="untracked";
  else if(row.provider_rule_id&&(!rule||!(row.route_state==="stopped"?drop(rule,row):forward(rule,row))))issue="drift";
  const desired=lifecycleDecision(row,registry,pilot);
  if(issue==="none"&&desired==="review")issue="registry-review";
  if(issue==="none"&&["stop","retire"].includes(desired)&&row.route_state==="active")issue="stop-required";
  return {memberId:row.member_id,address:row.address,reservation:row.reservation_state,account:row.account_status||"unissued",route:row.route_state||"unconfigured",request:row.request_state||"none",desired,issue};
 });
}

// Execute only for a known owned route, with a durable claim. Uncertain writes
// are never retried automatically. No credentials or destinations are returned.
export async function stopKnownMemberRoute(env,row,desired,client=emailRoutingClient(env)){
 if(env.POPPOO_MAIL_LIFECYCLE_ENABLED!=="true"||!["stop","retire","before-transition"].includes(desired))throw Error("mail-lifecycle-disabled");
 if(row.route_state!=="active"||locked.has(row.request_state)||memberMailAddress(row.member_id)!==row.address)throw Error("mail-stop-unavailable");
 const db=env.DB;
 const links=await db.prepare("SELECT name FROM sqlite_master WHERE type='view' AND name='account_links_active'").first();
 const linkedGuard=links?" AND (a.password_hash IS NOT 'linked-secondary-disabled-v1' OR EXISTS(SELECT 1 FROM account_links_active l WHERE l.member_id=a.id))":"";
 const claim=await db.prepare("UPDATE mail_member_routes SET state='stopping',updated_at=? WHERE member_id=? AND provider_rule_id=? AND revision=? AND state='active' AND NOT EXISTS(SELECT 1 FROM mail_forwarding_requests q WHERE q.member_id=mail_member_routes.member_id AND q.state IN ('activating','activation_review')) AND (? IN ('retire','before-transition') OR NOT EXISTS(SELECT 1 FROM accounts a JOIN mail_member_addresses r ON r.member_id=a.member_id WHERE a.member_id=mail_member_routes.member_id AND a.role='member' AND a.status='active' AND a.email=r.address COLLATE NOCASE"+linkedGuard+"))").bind(now(),row.member_id,row.provider_rule_id,row.revision,desired).run();
 if(affected(claim)!==1)throw Error("mail-stop-conflict");
 let attempted=false;
 try{
  const rules=await client.listRules(),matches=rules.filter(r=>sameAddress(r,row.address));
  if(matches.length!==1||!forward(matches[0],row))throw Error("mail-stop-drift");
  const current=await client.getRule(row.provider_rule_id);
  if(!forward(current,row))throw Error("mail-stop-drift");
  attempted=true;
  const result=await client.stopMemberRule(row.provider_rule_id,row.member_id);
  if(!drop(result,row)||!drop(await client.getRule(row.provider_rule_id),row))throw Error("mail-stop-confirmation-failed");
  await commitStoppedRoute(db,row,"stopping");
  return true;
 }catch{
  await db.prepare("UPDATE mail_member_routes SET state=?,updated_at=? WHERE member_id=? AND provider_rule_id=? AND revision=? AND state='stopping'").bind(attempted?"stop_review":"active",now(),row.member_id,row.provider_rule_id,row.revision).run().catch(()=>{});
  throw Error(attempted?"mail-stop-review":"mail-stop-rejected");
 }
}

export async function syncMailLifecycle(env,registry,client=emailRoutingClient(env)){
 if(env.POPPOO_MAIL_LIFECYCLE_ENABLED!=="true")throw Error("mail-lifecycle-disabled");
 const rows=await loadMailLifecycleRows(env.DB);
 const inventory=await client.listRules();
 const report=inspectMailLifecycle(rows,registry,inventory,pilotId(env));
 let stopped=0,review=0;
 for(const item of report){
  if(item.issue==="stop-required"){
   const row=rows.find(r=>r.member_id===item.memberId);
   try{await stopKnownMemberRoute(env,row,item.desired,client);stopped++;}
   catch{review++;}
  }else if(item.issue!=="none")review++;
 }
 // Retired addresses with a confirmed drop rule are permanently reserved.
 // Missing/untracked routes and interrupted writes require reconciliation first.
 const current=await loadMailLifecycleRows(env.DB),after=await client.listRules();
 const unconfigured=current.filter(row=>lifecycleDecision(row,registry,pilotId(env))==="retire"&&row.reservation_state==="reserved"&&!row.provider_rule_id&&!row.route_state&&!locked.has(row.request_state));
 let catchAllDisabled=false;
 if(unconfigured.length)try{catchAllDisabled=(await client.getCatchAll())?.enabled===false;}catch{}
 for(const row of unconfigured){
  if(!catchAllDisabled||after.some(r=>sameAddress(r,row.address))){review++;continue;}
  // Atomic tombstone: claiming activation requires a reserved address, while
  // retiring requires no route or in-flight activation. Keep the address unique.
  const at=now(),db=env.DB;
  const result=await db.batch([
   db.prepare("UPDATE mail_member_addresses SET state='retired',retired_at=? WHERE member_id=? AND address=? AND state='reserved' AND NOT EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=mail_member_addresses.member_id) AND NOT EXISTS(SELECT 1 FROM mail_forwarding_requests q WHERE q.member_id=mail_member_addresses.member_id AND q.state IN ('activating','activation_review'))").bind(at,row.member_id,row.address),
   db.prepare("DELETE FROM mail_forwarding_requests WHERE member_id=? AND EXISTS(SELECT 1 FROM mail_member_addresses r WHERE r.member_id=mail_forwarding_requests.member_id AND r.state='retired' AND r.retired_at=?) AND state NOT IN ('activating','activation_review')").bind(row.member_id,at)
  ]);
  if(affected(result[0])!==1)review++;
 }
 for(const row of current){
  if(lifecycleDecision(row,registry,pilotId(env))!=="retire"||row.reservation_state==="retired"||row.route_state!=="stopped"||locked.has(row.request_state))continue;
  const matches=after.filter(r=>sameAddress(r,row.address));
  if(matches.length!==1||!drop(matches[0],row)){review++;continue;}
  await env.DB.prepare("UPDATE mail_member_addresses SET state='retired',retired_at=? WHERE member_id=? AND state='reserved' AND EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=mail_member_addresses.member_id AND t.state='stopped' AND t.provider_rule_id=?) AND NOT EXISTS(SELECT 1 FROM mail_forwarding_requests q WHERE q.member_id=mail_member_addresses.member_id AND q.state IN ('activating','activation_review'))").bind(now(),row.member_id,row.provider_rule_id).run();
 }
 return {stopped,review};
}

async function commitStoppedRoute(db,row,expected){
 const at=now();
 const attest=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mail_route_attestations'").first();
 const result=await db.batch([
  db.prepare("UPDATE mail_forwarding_requests SET state='stopped',proof_hash=NULL,proof_expires_at=NULL,proof_verified_at=NULL,provider_destination_id=NULL,updated_at=? WHERE member_id=? AND state NOT IN ('activating','activation_review') AND EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=mail_forwarding_requests.member_id AND t.provider_rule_id=? AND t.revision=? AND t.state=?)").bind(at,row.member_id,row.provider_rule_id,row.revision,expected),
  db.prepare("UPDATE mail_member_routes SET state='stopped',updated_at=? WHERE member_id=? AND provider_rule_id=? AND revision=? AND state=? AND NOT EXISTS(SELECT 1 FROM mail_forwarding_requests q WHERE q.member_id=mail_member_routes.member_id AND q.state IN ('activating','activation_review'))").bind(at,row.member_id,row.provider_rule_id,row.revision,expected),
  ...(attest?[db.prepare("DELETE FROM mail_route_attestations WHERE member_id=? AND provider_rule_id=? AND route_revision=? AND EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=mail_route_attestations.member_id AND t.provider_rule_id=mail_route_attestations.provider_rule_id AND t.revision=mail_route_attestations.route_revision AND t.state='stopped')").bind(row.member_id,row.provider_rule_id,row.revision)]:[])
 ]);
 if(affected(result[1])!==1)throw Error("mail-stop-commit-failed");
}

// A confirmed drop is the only stop-review result adopted automatically.
// No provider mutation is performed by recovery, and an in-flight stop is
// deliberately not recoverable through this function.
export async function reconcileStoppedRoute(env,memberId,client=emailRoutingClient(env)){
 if(env.POPPOO_MAIL_RECOVERY_ENABLED!=="true")throw Error("mail-recovery-disabled");
 const row=(await loadMailLifecycleRows(env.DB)).find(r=>r.member_id===memberId);
 if(!row||row.route_state!=="stop_review"||locked.has(row.request_state))throw Error("mail-recovery-unavailable");
 const matches=(await client.listRules()).filter(r=>sameAddress(r,row.address));
 if(matches.length!==1||!drop(matches[0],row)||!drop(await client.getRule(row.provider_rule_id),row))throw Error("mail-recovery-conflict");
 await commitStoppedRoute(env.DB,row,"stop_review");
 return true;
}

export async function stopBeforeAccountTransition(env,accountId){
 const db=env.DB;
 const table=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mail_member_routes'").first();
 if(!table)return;
 const account=await db.prepare("SELECT member_id FROM accounts WHERE id=? AND role='member'").bind(accountId).first();
 if(!account?.member_id)return;
 const rows=await loadMailLifecycleRows(db),matches=rows.filter(r=>r.member_id===account.member_id);
 if(matches.length>1)throw Error("mail-transition-ambiguous");
 const row=matches[0];
 if(!row)return;
 if(locked.has(row.request_state)||["stopping","stop_review"].includes(row.route_state))throw Error("mail-transition-review");
 if(row.route_state==="active")await stopKnownMemberRoute(env,row,"before-transition");
 else if(row.route_state&&row.route_state!=="stopped")throw Error("mail-transition-review");
}
