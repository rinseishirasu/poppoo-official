import {memberMailAddress, forwardingAddress} from "./mail-routing.mjs";
import {generalMailAccountCondition} from "./mail-general-access.mjs";
import {mailRouteAttestationsAvailable,recordConfirmedMailRouteStatement} from "./mail-route-attestations.mjs";

// These operations are server-side only. Callers must authenticate the actor and
// fetch authoritative member records before passing them to this module.
const clock=()=>Math.floor(Date.now()/1000);
const affected=r=>Number(r?.meta?.changes??0);
const verifiedMember=(member,id)=>member&&member.id===id&&member.isRetired!==true;
// Older schemas may not yet have common routing. Once installed, pending or
// active common forwards block personal route changes even if feature flags are off.
async function commonRouteGuard(db){
 const table=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mail_common_routes'").first();
 return table?" AND NOT EXISTS(SELECT 1 FROM mail_common_routes c WHERE c.member_id=? AND c.state<>'stopped' AND c.state<>'activation_rejected')":"";
}
const get=(db,id)=>db.prepare("SELECT member_id,address,state,created_at,retired_at FROM mail_member_addresses WHERE member_id=?").bind(id).first();

export async function reserveMemberMail(db,memberId,registry,at=clock()){
  if(!Array.isArray(registry)||typeof memberId!=="string"||registry.filter(m=>verifiedMember(m,memberId)).length!==1)
    throw Error("mail-member-not-eligible");
  if(registry.filter(m=>typeof m?.id==="string"&&m.id.toLowerCase()===memberId.toLowerCase()).length!==1)
    throw Error("mail-registry-id-conflict");
  const address=memberMailAddress(memberId);
  const current=await get(db,memberId);
  if(current){
    if(current.address!==address||current.state!=="reserved")throw Error("mail-reservation-unavailable");
    return current;
  }
  // A different account using the address must never be overwritten.
  // Reservation and uniqueness check are executed in one SQL statement.
  await db.prepare("INSERT INTO mail_member_addresses(address,member_id,state,created_at) SELECT ?,?,'reserved',? WHERE NOT EXISTS(SELECT 1 FROM accounts WHERE email=? COLLATE NOCASE AND (member_id IS NULL OR member_id<>?)) ON CONFLICT DO NOTHING")
    .bind(address,memberId,at,address,memberId).run();
  const row=await get(db,memberId);
  if(!row||row.address!==address||row.state!=="reserved")throw Error("mail-reservation-conflict");
  return row;
}

// Account issuance still requires a published, non-retired member.
export async function reserveLoginAddress(db,memberId,registry,at=clock()){
  if(!Array.isArray(registry)||registry.filter(m=>verifiedMember(m,memberId)&&m.published===true).length!==1)
    throw Error("mail-login-member-not-eligible");
  const row=await reserveMemberMail(db,memberId,registry,at);
  return row.address;
}

export async function reserveRegistryMail(db,registry,at=clock()){
  if(!Array.isArray(registry))throw Error("mail-registry-invalid");
  const normalized=new Map();
  for(const m of registry){
    if(typeof m?.id!=="string")continue;
    const key=m.id.toLowerCase();
    normalized.set(key,(normalized.get(key)||0)+1);
  }
  const result=[];
  for(const m of registry){
    if(m?.isRetired===true)continue;
    try{
      if(typeof m?.id!=="string"||normalized.get(m.id.toLowerCase())!==1)throw Error("mail-registry-id-conflict");
      const row=await reserveMemberMail(db,m.id,registry,at);
      result.push({memberId:m.id,address:row.address,state:"reserved"});
    }catch(e){
      // Return only known error codes. No private data or raw DB errors.
      const code=typeof e?.message==="string"&&/^(?:mail-|member-id-mail-)[a-z-]+$/.test(e.message)?e.message:"mail-reservation-failed";
      result.push({memberId:typeof m?.id==="string"?m.id:null,address:null,state:"blocked",reason:code});
    }
  }
  return result;
}

// Request preparation only: this does NOT send email, verify a destination,
// change account credentials, or activate an external forwarding rule.
export async function beginForwardingRequest(db,memberId,destination,at=clock()){
  const target=forwardingAddress(destination);
  const row=await get(db,memberId);
  if(row?.state!=="reserved")throw Error("mail-reservation-unavailable");
  // Keep existing active route separate until new proof and provider checks pass.
  const commonGuard=await commonRouteGuard(db);
  const result=await db.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,state,revision,updated_at) SELECT ?,?,'pending',1,? WHERE EXISTS(SELECT 1 FROM mail_member_addresses WHERE member_id=? AND state='reserved')"+commonGuard+" ON CONFLICT(member_id) DO UPDATE SET destination=excluded.destination,provider_destination_id=NULL,proof_hash=NULL,proof_expires_at=NULL,proof_verified_at=NULL,state='pending',revision=mail_forwarding_requests.revision+1,updated_at=excluded.updated_at WHERE mail_forwarding_requests.state NOT IN ('activating','activation_review')")
    .bind(memberId,target,at,memberId,...(commonGuard?[memberId]:[])).run();
  if(affected(result)!==1)throw Error("mail-request-unavailable");
  return db.prepare("SELECT member_id,state,revision,updated_at FROM mail_forwarding_requests WHERE member_id=?").bind(memberId).first();
}

// Retirement keeps the address occupied forever. Refuse to retire while a
// provider route exists; live route disable/reconciliation must happen first.
export async function retireMemberMail(db,memberId,at=clock()){
  const result=await db.prepare("UPDATE mail_member_addresses SET state='retired',retired_at=? WHERE member_id=? AND state='reserved' AND NOT EXISTS(SELECT 1 FROM mail_member_routes WHERE member_id=?) AND NOT EXISTS(SELECT 1 FROM mail_forwarding_requests WHERE member_id=?)")
    .bind(at,memberId,memberId,memberId).run();
  return affected(result)===1;
}

// Only the authenticated member account may access its own official address.
// Linked administrator accounts are not treated as the member identity.
export async function memberMailSetupState(db,session){
  if(session?.role!=="member"||typeof session.member_id!=="string")return null;
  const row=await db.prepare("SELECT a.email,r.address,r.state AS reservation_state,q.destination AS pending_destination,q.state AS request_state,q.revision AS request_revision,q.provider_destination_id AS provider_destination_id,t.destination AS active_destination,t.state AS route_state,t.provider_rule_id AS route_id,t.revision AS route_revision FROM accounts a LEFT JOIN mail_member_addresses r ON r.member_id=a.member_id LEFT JOIN mail_forwarding_requests q ON q.member_id=a.member_id LEFT JOIN mail_member_routes t ON t.member_id=a.member_id WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active'").bind(session.id,session.member_id).first();
  if(!row)return null;
  if(session.mailGeneral===true){
    if(row.reservation_state!=="reserved"||row.address!==memberMailAddress(session.member_id))return null;
    const eligible=await db.prepare("SELECT 1 AS ok FROM accounts a WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND "+generalMailAccountCondition(session)).bind(session.id,session.member_id).first();
    if(!eligible)return null;
  }else if(session.mailPilot===true){if(row.reservation_state!=="reserved"||row.address!==memberMailAddress(session.member_id))return null;if(session.mailPilotActivation!==true&&(row.route_state||row.route_id||["active","activating","activation_review"].includes(row.request_state)))return null;}else if(!row.email.toLowerCase().endsWith("@poppoo.jp"))return null;
  return {...row,ready:row.reservation_state==="reserved"&&row.email.toLowerCase()===row.address&&row.route_state==="active"&&!!row.active_destination&&!["activating","activation_review"].includes(row.request_state)};
}

export async function prepareMemberForwarding(db,session,destination,at=clock()){
  const state=await memberMailSetupState(db,session);
  if(!state||state.reservation_state!=="reserved"||(session.mailPilot!==true&&session.mailGeneral!==true&&state.address!==state.email.toLowerCase()))throw Error("mail-setup-unavailable");
  if(["activating","activation_review"].includes(state.request_state))throw Error("mail-activation-in-progress");
  const target=forwardingAddress(destination);
  // Avoid resetting proof on repeated submission of the same address.
  if(state.pending_destination===target&&["pending","proof_verified"].includes(state.request_state))return {unchanged:true};
  if(state.ready&&state.active_destination===target)return {unchanged:true};
  if(session.mailGeneral===true){
    if(state.route_state||state.route_id){
      if(session.mailGeneralRouteChange!==true||!["active","stopped"].includes(state.route_state)||!state.route_id||!await mailRouteAttestationsAvailable(db))throw Error("mail-general-route-change-unavailable");
      if(state.route_state==="active"&&state.active_destination===target&&state.request_state==="active")return {unchanged:true};
      const commonGuard=await commonRouteGuard(db);
      const result=await db.prepare("UPDATE mail_forwarding_requests SET destination=?,provider_destination_id=NULL,proof_hash=NULL,proof_expires_at=NULL,proof_verified_at=NULL,state='pending',revision=revision+1,updated_at=? WHERE member_id=? AND revision=? AND state IN ('active','pending','proof_verified','stopped') AND "+generalChangeProofGuard(session)+commonGuard).bind(target,at,session.member_id,state.request_revision,session.id,...(commonGuard?[session.member_id]:[])).run();
      if(affected(result)!==1)throw Error("mail-general-route-change-unavailable");
      return {state:"pending"};
    }
    const result=await db.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,state,revision,updated_at) SELECT ?,?,'pending',1,? WHERE EXISTS(SELECT 1 FROM accounts a JOIN mail_member_addresses r ON r.member_id=a.member_id WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND r.state='reserved' AND r.address=? AND "+generalMailAccountCondition(session)+") AND NOT EXISTS(SELECT 1 FROM mail_member_routes WHERE member_id=?) ON CONFLICT(member_id) DO UPDATE SET destination=excluded.destination,provider_destination_id=NULL,proof_hash=NULL,proof_expires_at=NULL,proof_verified_at=NULL,state='pending',revision=mail_forwarding_requests.revision+1,updated_at=excluded.updated_at WHERE mail_forwarding_requests.state IN ('pending','proof_verified','stopped')").bind(session.member_id,target,at,session.id,session.member_id,state.address,session.member_id).run();
    if(affected(result)!==1)throw Error("mail-general-request-unavailable");
    return {state:"pending"};
  }
  if(session.mailPilot===true){
    const result=await db.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,state,revision,updated_at) SELECT ?,?,'pending',1,? WHERE EXISTS(SELECT 1 FROM accounts a JOIN mail_member_addresses r ON r.member_id=a.member_id WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND r.state='reserved' AND r.address=?) AND NOT EXISTS(SELECT 1 FROM mail_member_routes WHERE member_id=?) ON CONFLICT(member_id) DO UPDATE SET destination=excluded.destination,provider_destination_id=NULL,proof_hash=NULL,proof_expires_at=NULL,proof_verified_at=NULL,state='pending',revision=mail_forwarding_requests.revision+1,updated_at=excluded.updated_at WHERE mail_forwarding_requests.state IN ('pending','proof_verified','stopped')").bind(session.member_id,target,at,session.id,session.member_id,state.address,session.member_id).run();
    if(affected(result)!==1)throw Error("mail-pilot-request-unavailable");
    return {state:"pending"};
  }
  return beginForwardingRequest(db,session.member_id,target,at);
}

// Separate member-bound verification from Cloudflare's account-wide destination
// verification. The raw code is returned only to the trusted delivery service.
const proofDigest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,"0")).join("");
const activeAccountGuard="EXISTS(SELECT 1 FROM accounts a JOIN mail_member_addresses r ON r.member_id=a.member_id WHERE a.id=? AND a.member_id=mail_forwarding_requests.member_id AND a.role='member' AND a.status='active' AND a.email=r.address COLLATE NOCASE AND r.state='reserved')";
// Pilot authorization is set only by the authenticated HTTP entrypoint; never from form data.
const pilotActivationGuard=activeAccountGuard.replace("a.email=r.address COLLATE NOCASE","r.address=lower(a.member_id)||'@poppoo.jp' AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.member_id=a.member_id AND other.role='member' AND other.id<>a.id)");
const pilotLifecycleGuard=async db=>await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='member_lifecycle_history'").first()?" AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1),'active')<>'left'":"";
const pilotClaimGuard=async db=>pilotActivationGuard.replace(/\)$/, (await pilotLifecycleGuard(db))+")");
const generalProofGuard=session=>activeAccountGuard.replace("a.email=r.address COLLATE NOCASE","r.address=lower(a.member_id)||'@poppoo.jp' AND "+generalMailAccountCondition(session)+" AND NOT EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=a.member_id)");
const generalChangeProofGuard=session=>activeAccountGuard.replace("a.email=r.address COLLATE NOCASE","r.address=lower(a.member_id)||'@poppoo.jp' AND "+generalMailAccountCondition(session)+" AND EXISTS(SELECT 1 FROM mail_member_routes t LEFT JOIN mail_route_attestations x ON x.member_id=t.member_id AND x.provider_rule_id=t.provider_rule_id AND x.route_revision=t.revision WHERE t.member_id=a.member_id AND ((t.state='active' AND x.proof_verified_at>0) OR t.state='stopped'))");
const proofAccountGuard=session=>session?.mailGeneral===true?(session.mailGeneralRouteChange===true?generalChangeProofGuard(session):generalProofGuard(session)):session?.mailPilot===true?activeAccountGuard.replace("a.email=r.address COLLATE NOCASE","r.address=lower(a.member_id)||'@poppoo.jp' AND NOT EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=a.member_id)"):activeAccountGuard;
export async function issueMemberMailProof(db,session,at=clock()){
  const state=await memberMailSetupState(db,session);
  if(!state||state.reservation_state!=="reserved"||(session.mailPilot!==true&&session.mailGeneral!==true&&state.address!==state.email.toLowerCase())||state.request_state!=="pending"||!state.pending_destination)throw Error("mail-proof-unavailable");
  const code=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
  const hash=await proofDigest(code);
  const updated=await db.prepare("UPDATE mail_forwarding_requests SET proof_hash=?,proof_expires_at=?,proof_verified_at=NULL,updated_at=? WHERE member_id=? AND revision=? AND destination=? AND state='pending' AND "+proofAccountGuard(session)).bind(hash,at+900,at,session.member_id,state.request_revision,state.pending_destination,session.id).run();
  if(affected(updated)!==1)throw Error("mail-proof-unavailable");
  return {code,destination:state.pending_destination,revision:state.request_revision,expiresAt:at+900};
}
export async function acceptMemberMailProof(db,session,code,at=clock()){
  if(session?.role!=="member"||typeof session.member_id!=="string"||typeof code!=="string"||!/^[a-f0-9]{64}$/.test(code))return false;
  const hash=await proofDigest(code);
  const result=await db.prepare("UPDATE mail_forwarding_requests SET proof_hash=NULL,proof_expires_at=NULL,proof_verified_at=?,state='proof_verified',updated_at=? WHERE member_id=? AND state='pending' AND proof_hash=? AND proof_expires_at>? AND "+proofAccountGuard(session)).bind(at,at,session.member_id,hash,at,session.id).run();
  return affected(result)===1;
}

export async function saveMemberProviderDestination(db,session,revision,destination,providerId,at=clock()){
  if(session?.role!=="member"||typeof providerId!=="string"||!/^[a-f0-9]{32}$/i.test(providerId))return false;
  const result=await db.prepare("UPDATE mail_forwarding_requests SET provider_destination_id=?,updated_at=? WHERE member_id=? AND revision=? AND destination=? AND state='proof_verified' AND proof_verified_at IS NOT NULL AND (provider_destination_id IS NULL OR provider_destination_id=?) AND "+proofAccountGuard(session)).bind(providerId,at,session.member_id,revision,destination,providerId,session.id).run();
  return affected(result)===1;
}

// A durable, non-expiring claim serializes external writes. An interrupted or
// ambiguous write stays locked for reconciliation; never blindly retry it.
export async function claimMemberRouteActivation(db,session,state,at=clock()){
 if(session?.role!=="member"||session.mailGeneral===true&&session.mailGeneralActivation!==true||session.mailPilot===true&&session.mailPilotActivation!==true||!state?.provider_destination_id)return false;
 const pilot=session.mailPilot===true, general=session.mailGeneral===true, change=general&&session.mailGeneralRouteChange===true, firstOnly=pilot||general&&!change;
 if(change&&(!state?.route_id||!["active","stopped"].includes(state.route_state)||!await mailRouteAttestationsAvailable(db)))return false;
 if(firstOnly&&(state.route_id||state.route_state||state.address!==memberMailAddress(session.member_id)))return false;
 const accountGuard=general?(change?generalChangeProofGuard(session):generalProofGuard(session)):pilot?await pilotClaimGuard(db):activeAccountGuard;
 const commonGuard=await commonRouteGuard(db);
 const r=await db.prepare("UPDATE mail_forwarding_requests SET state='activating',updated_at=? WHERE member_id=? AND revision=? AND destination=? AND provider_destination_id=? AND state='proof_verified' AND proof_verified_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=mail_forwarding_requests.member_id AND t.state NOT IN ('active','stopped')) AND "+(accountGuard+(firstOnly?" AND NOT EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=mail_forwarding_requests.member_id)":""))+commonGuard).bind(at,session.member_id,state.request_revision,state.pending_destination,state.provider_destination_id,session.id,...(commonGuard?[session.member_id]:[])).run();
 return affected(r)===1;
}
export async function releaseMemberRouteClaim(db,session,state,uncertain,at=clock()){
 const r=await db.prepare("UPDATE mail_forwarding_requests SET state=?,updated_at=? WHERE member_id=? AND revision=? AND destination=? AND state='activating'").bind(uncertain?"activation_review":"proof_verified",at,session.member_id,state.request_revision,state.pending_destination).run();
 return affected(r)===1;
}
export async function finishMemberRouteActivation(db,session,state,ruleId,at=clock()){
 if(session?.role!=="member"||session.mailGeneral===true&&session.mailGeneralActivation!==true||session.mailPilot===true&&session.mailPilotActivation!==true||! /^[a-f0-9]{32}$/i.test(ruleId))throw Error("mail-rule-invalid");
 const pilot=session.mailPilot===true, general=session.mailGeneral===true, change=general&&session.mailGeneralRouteChange===true, firstOnly=pilot||general&&!change;
 if(change&&(!state?.route_id||!["active","stopped"].includes(state.route_state)||!await mailRouteAttestationsAvailable(db)))throw Error("mail-rule-invalid");
 if(change&&ruleId!==state.route_id)throw Error("mail-rule-invalid");
 if(firstOnly&&(state.route_id||state.route_state||state.address!==memberMailAddress(session.member_id)))throw Error("mail-rule-invalid");
 let guard="EXISTS(SELECT 1 FROM mail_forwarding_requests q JOIN accounts a ON a.member_id=q.member_id JOIN mail_member_addresses r ON r.member_id=q.member_id WHERE q.member_id=? AND q.revision=? AND q.destination=? AND q.provider_destination_id=? AND q.state IN ('activating','activation_review') AND q.proof_verified_at IS NOT NULL AND a.id=? AND a.role='member' AND a.status='active' AND a.email=r.address COLLATE NOCASE AND r.state='reserved')";
 const accountGuard=general?activeAccountGuard.replace("a.email=r.address COLLATE NOCASE","r.address=lower(a.member_id)||'@poppoo.jp' AND "+generalMailAccountCondition(session)):pilot?await pilotClaimGuard(db):activeAccountGuard;
 if(general)guard=guard.replace("a.email=r.address COLLATE NOCASE","r.address=lower(a.member_id)||'@poppoo.jp' AND "+generalMailAccountCondition(session))+(change?" AND EXISTS(SELECT 1 FROM mail_member_routes t LEFT JOIN mail_route_attestations x ON x.member_id=t.member_id AND x.provider_rule_id=t.provider_rule_id AND x.route_revision=t.revision WHERE t.member_id=? AND t.provider_rule_id=? AND t.revision=? AND ((t.state='active' AND x.proof_verified_at>0) OR t.state='stopped'))":" AND NOT EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=?)");
 else if(pilot)guard=guard.replace("a.email=r.address COLLATE NOCASE","r.address=lower(a.member_id)||'@poppoo.jp' AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.member_id=a.member_id AND other.role='member' AND other.id<>a.id)").replace(/\)$/, (await pilotLifecycleGuard(db))+")")+" AND NOT EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=?)";
 const attest=await mailRouteAttestationsAvailable(db);
 // No-op conflicts must be detected before updating any of the three records.
 if(attest)guard+=" AND EXISTS(SELECT 1 FROM mail_forwarding_requests f WHERE f.member_id=? AND f.revision=? AND f.proof_verified_at>0 AND length(f.provider_destination_id)=32 AND lower(f.provider_destination_id) NOT GLOB '*[^0-9a-f]*') AND NOT EXISTS(SELECT 1 FROM mail_route_attestations x WHERE (x.member_id=? OR x.provider_rule_id=?) AND (x.member_id<>? OR x.provider_rule_id<>? OR x.route_revision>=?))";
 const attestationArgs=attest?[session.member_id,state.request_revision,session.member_id,ruleId,session.member_id,ruleId,state.request_revision]:[];
 const out=await db.batch([
  db.prepare("INSERT INTO mail_member_routes(member_id,provider_rule_id,destination,revision,state,updated_at) SELECT ?,?,?,?,'active',? WHERE "+guard+" ON CONFLICT(member_id) DO UPDATE SET destination=excluded.destination,revision=excluded.revision,state='active',updated_at=excluded.updated_at WHERE mail_member_routes.provider_rule_id=excluded.provider_rule_id AND mail_member_routes.revision<excluded.revision").bind(session.member_id,ruleId,state.pending_destination,state.request_revision,at,session.member_id,state.request_revision,state.pending_destination,state.provider_destination_id,session.id,...(change?[session.member_id,state.route_id,state.route_revision]:firstOnly?[session.member_id]:[]),...attestationArgs),
  db.prepare("UPDATE mail_forwarding_requests SET state='active',updated_at=? WHERE member_id=? AND revision=? AND changes()=1 AND state IN ('activating','activation_review') AND EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=mail_forwarding_requests.member_id AND t.provider_rule_id=? AND t.revision=mail_forwarding_requests.revision AND t.destination=mail_forwarding_requests.destination AND t.state='active') AND "+accountGuard).bind(at,session.member_id,state.request_revision,ruleId,session.id),
  ...(attest?[recordConfirmedMailRouteStatement(db,session.member_id,ruleId,state.request_revision,at,true)]:[])
 ]);
 if(affected(out[0])!==1||affected(out[1])!==1||attest&&affected(out[2])!==1)throw Error("mail-route-commit-failed");
 return true;
}
