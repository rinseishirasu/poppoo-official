import {emailRoutingClient} from "./mail-routing.mjs";
import {memberMailSetupState,saveMemberProviderDestination} from "./mail-registry.mjs";

// The caller is the authenticated member, not an arbitrary submitted recipient.
// Registration is separate from route activation and cannot release onboarding.
export async function checkMemberProviderDestination(env,session,client=emailRoutingClient(env)){
 const state=await memberMailSetupState(env.DB,session);
 if(!state||state.request_state!=="proof_verified"||state.reservation_state!=="reserved"||state.address!==state.email.toLowerCase()||!state.pending_destination)throw Error("mail-provider-unavailable");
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
