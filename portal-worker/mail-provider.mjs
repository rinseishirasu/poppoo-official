import {generalMailSessionEnabled,generalMailActivationEnabled} from "./mail-general-access.mjs";
import {hasCurrentMailRouteAttestation,mailRouteAttestationsAvailable} from "./mail-route-attestations.mjs";
import {emailRoutingClient} from "./mail-routing.mjs";
import {memberMailSetupState,saveMemberProviderDestination,claimMemberRouteActivation,releaseMemberRouteClaim,finishMemberRouteActivation} from "./mail-registry.mjs";

// The caller is the authenticated member, not an arbitrary submitted recipient.
// Registration is separate from route activation and cannot release onboarding.
export async function checkMemberProviderDestination(env,session,client=emailRoutingClient(env)){
 if(session?.mailGeneral===true&&!generalMailSessionEnabled(env,session))throw Error("mail-general-disabled");
 const state=await memberMailSetupState(env.DB,session);
 if(!state||state.request_state!=="proof_verified"||state.reservation_state!=="reserved"||(session.mailPilot!==true&&session.mailGeneral!==true&&state.address!==state.email.toLowerCase())||!state.pending_destination)throw Error("mail-provider-unavailable");
 const target=state.pending_destination;
 let row;
 if(state.provider_destination_id)row=await client.getDestination(state.provider_destination_id);
 else{
  row=await client.findDestination(target);
  if(!row){
   try{row=await client.registerDestination(target);}
   catch{
    // Recover a concurrent or ambiguously completed registration via inventory.
    row=await client.findDestination(target);
    if(!row)throw Error("mail-provider-registration-failed");
   }
  }
 }
 if(row?.email!==target||typeof row.id!=="string"||! /^[a-f0-9]{32}$/i.test(row.id)||state.provider_destination_id&&row.id!==state.provider_destination_id)throw Error("mail-provider-destination-mismatch");
 if(!await saveMemberProviderDestination(env.DB,session,state.request_revision,target,row.id))throw Error("mail-provider-stale-request");
 return {verified:typeof row.verified==="string"&&Number.isFinite(Date.parse(row.verified))};
}

const matchesAddress=(rule,address)=>Array.isArray(rule?.matchers)&&rule.matchers.some(m=>m?.type==="literal"&&m.field==="to"&&typeof m.value==="string"&&m.value.toLowerCase()===address);
const exactRule=(rule,address,destination)=>rule?.enabled===true&&rule.name==="POPPŌ member "+address&&(!rule.source||rule.source==="api")&&rule.matchers?.length===1&&matchesAddress(rule,address)&&rule.actions?.length===1&&rule.actions[0]?.type==="forward"&&rule.actions[0].value?.length===1&&rule.actions[0].value[0]===destination&&/^[a-f0-9]{32}$/i.test(rule.id||"");
const exactDrop=(rule,address)=>rule?.enabled===true&&rule.name==="POPPŌ member "+address&&(!rule.source||rule.source==="api")&&rule.matchers?.length===1&&matchesAddress(rule,address)&&rule.actions?.length===1&&rule.actions[0]?.type==="drop"&&(!rule.actions[0].value||rule.actions[0].value.length===0)&&/^[a-f0-9]{32}$/i.test(rule.id||"");
const verifiedDestination=(row,state)=>row?.id===state.provider_destination_id&&row.email===state.pending_destination&&typeof row.verified==="string"&&Number.isFinite(Date.parse(row.verified));

// Read-only verification for recovery; never repair a drifted provider rule.
export async function verifyCurrentMemberDelivery(env,state,client){
 try{
  client=client||emailRoutingClient(env);
  if((await client.getCatchAll())?.enabled!==false)return false;
  const rules=await client.listRules();
  if(!Array.isArray(rules))return false;
  const matches=rules.filter(r=>matchesAddress(r,state.address));
  if(matches.length!==1||matches[0].id!==state.provider_rule_id||!exactRule(matches[0],state.address,state.destination))return false;
  const rule=await client.getRule(state.provider_rule_id);
  if(rule?.id!==state.provider_rule_id||!exactRule(rule,state.address,state.destination))return false;
  return verifiedDestination(await client.getDestination(state.provider_destination_id),{provider_destination_id:state.provider_destination_id,pending_destination:state.destination});
 }catch{return false;}
}

// Pilot write authorization is distinct from the proof-only HTTP session.
// The HTTP entrypoint must not issue it until lifecycle guards are installed.
const pilotWriteEnabled=(env,session)=>session?.mailPilot===true&&session.mailPilotActivation===true&&session.role==="member"&&env.POPPOO_MAIL_PILOT_ENABLED==="true"&&env.POPPOO_MAIL_PILOT_MEMBER_ID===session.member_id&&env.POPPOO_MAIL_PILOT_ACTIVATION_ENABLED==="true"&&env.POPPOO_MAIL_LIFECYCLE_ENABLED==="true"&&env.POPPOO_MAIL_RESERVATION_ENABLED==="true"&&env.POPPOO_MAIL_ROUTING_ENABLED==="true"&&env.POPPOO_MAIL_SETUP_ENABLED!=="true"&&env.POPPOO_MAIL_LOGIN_ENABLED!=="true";
export async function activateMemberRoute(env,session,client=emailRoutingClient(env)){
 const general=session?.mailGeneral===true,pilot=session?.mailPilot===true,change=general&&session.mailGeneralRouteChange===true, firstOnly=pilot||general&&!change;
 if(general&&(!generalMailSessionEnabled(env,session)||!generalMailActivationEnabled(env)||session.mailGeneralActivation!==true||pilot))throw Error("mail-general-activation-disabled");
 if(pilot&&!pilotWriteEnabled(env,session))throw Error("mail-pilot-activation-disabled");
 if(!general&&!pilot&&env.POPPOO_MAIL_ACTIVATION_ENABLED!=="true")throw Error("mail-activation-disabled");
 const state=await memberMailSetupState(env.DB,session);
 if(!state||state.reservation_state!=="reserved"||(!general&&!pilot&&state.address!==state.email.toLowerCase()||firstOnly&&(state.route_id||state.route_state))||state.request_state!=="proof_verified"||!state.provider_destination_id)throw Error("mail-activation-unavailable");
 if(change&&(!state.route_id||!["active","stopped"].includes(state.route_state)||!await mailRouteAttestationsAvailable(env.DB)||state.route_state==="active"&&!await hasCurrentMailRouteAttestation(env.DB,session.member_id)))throw Error("mail-general-route-change-unavailable");
 if(!await claimMemberRouteActivation(env.DB,session,state))throw Error("mail-activation-conflict");
 let writeAttempted=false;
 try{
  const destination=await client.getDestination(state.provider_destination_id);
  if(!verifiedDestination(destination,state))throw Error("mail-provider-unverified");
  if((general||pilot)&&(await client.getCatchAll())?.enabled!==false)throw Error("mail-pilot-catch-all-unsafe");
  const inventory=await client.listRules();
  if(!Array.isArray(inventory))throw Error("mail-rule-inventory-invalid");
  const matching=inventory.filter(r=>matchesAddress(r,state.address));
  if(state.route_id){
   if(matching.length!==1||matching[0].id!==state.route_id||!["active","stopped"].includes(state.route_state))throw Error("mail-rule-conflict");
   const current=await client.getRule(state.route_id);
   if(current.id!==state.route_id||!(state.route_state==="stopped"?exactDrop(current,state.address):exactRule(current,state.address,state.active_destination)))throw Error("mail-rule-drift");
  }else if(matching.length)throw Error("mail-rule-conflict");
  const fresh=await memberMailSetupState(env.DB,session);
  if(!fresh||fresh.request_state!=="activating"||fresh.reservation_state!=="reserved"||fresh.email!==state.email||fresh.request_revision!==state.request_revision||fresh.pending_destination!==state.pending_destination||fresh.provider_destination_id!==state.provider_destination_id||firstOnly&&(fresh.route_id||fresh.route_state)||change&&(fresh.route_id!==state.route_id||fresh.route_revision!==state.route_revision||fresh.route_state!==state.route_state||fresh.active_destination!==state.active_destination))throw Error("mail-activation-stale");
  const proof={memberId:session.member_id,destination:state.pending_destination,verified:true};
  writeAttempted=true;
  const result=state.route_id?await client.updateMemberRule(state.route_id,session.member_id,state.pending_destination,destination,proof):await client.createMemberRule(session.member_id,state.pending_destination,destination,proof);
  if(!result?.id||state.route_id&&result.id!==state.route_id||!exactRule(result,state.address,state.pending_destination))throw Error("mail-rule-response-invalid");
  const confirmed=await client.getRule(result.id);
  if(confirmed.id!==result.id||!exactRule(confirmed,state.address,state.pending_destination))throw Error("mail-rule-confirmation-failed");
  await finishMemberRouteActivation(env.DB,session,state,result.id);
  return true;
 }catch{
  // No blind retry after a possibly successful external write.
  // A stale account or an uncertain response requires operator reconciliation.
  await releaseMemberRouteClaim(env.DB,session,state,writeAttempted).catch(()=>{});
  throw Error(writeAttempted?"mail-activation-review":"mail-activation-rejected");
 }
}

// Recovery is read-only at the provider. Adopt only an exact, verified result
// of an earlier write that definitively entered review; never replay writes.
export async function reconcileMemberActivation(env,session,client=emailRoutingClient(env)){
 const general=session?.mailGeneral===true,pilot=session?.mailPilot===true,change=general&&session.mailGeneralRouteChange===true, firstOnly=pilot||general&&!change;
 if(general&&(!generalMailSessionEnabled(env,session)||!generalMailActivationEnabled(env)||session.mailGeneralActivation!==true||pilot))throw Error("mail-general-activation-disabled");
 if(pilot&&!pilotWriteEnabled(env,session))throw Error("mail-pilot-activation-disabled");
 if(env.POPPOO_MAIL_RECOVERY_ENABLED!=="true")throw Error("mail-recovery-disabled");
 const state=await memberMailSetupState(env.DB,session);
 if(!state||state.request_state!=="activation_review"||state.reservation_state!=="reserved"||(!general&&!pilot&&state.address!==state.email.toLowerCase())||firstOnly&&(state.route_id||state.route_state)||!state.provider_destination_id)throw Error("mail-recovery-unavailable");
 if((general||pilot)&&(await client.getCatchAll())?.enabled!==false)throw Error("mail-pilot-catch-all-unsafe");
 if(change&&(!state.route_id||!["active","stopped"].includes(state.route_state)||!await mailRouteAttestationsAvailable(env.DB)||state.route_state==="active"&&!await hasCurrentMailRouteAttestation(env.DB,session.member_id)))throw Error("mail-general-route-change-unavailable");
 const destination=await client.getDestination(state.provider_destination_id);
 if(!verifiedDestination(destination,state))throw Error("mail-recovery-unverified");
 const matches=(await client.listRules()).filter(r=>matchesAddress(r,state.address));
 if(matches.length!==1||!exactRule(matches[0],state.address,state.pending_destination)||state.route_id&&matches[0].id!==state.route_id)throw Error("mail-recovery-conflict");
 const rule=await client.getRule(matches[0].id);
 if(rule.id!==matches[0].id||!exactRule(rule,state.address,state.pending_destination))throw Error("mail-recovery-drift");
 await finishMemberRouteActivation(env.DB,session,state,rule.id);
 return true;
}
