import {memberMailAddress} from "./mail-routing.mjs";

// Independent, default-off setup gate. This module performs no writes and
// never trusts a submitted member ID or a client-provided authorization flag.
export const generalMailSetupEnabled=env=>env.POPPOO_MAIL_GENERAL_SETUP_ENABLED==="true"&&env.POPPOO_MAIL_RESERVATION_ENABLED==="true"&&env.POPPOO_MAIL_ROUTING_ENABLED==="true"&&env.POPPOO_MAIL_LIFECYCLE_ENABLED==="true"&&env.POPPOO_MAIL_SETUP_ENABLED!=="true"&&(env.POPPOO_MAIL_LOGIN_ENABLED!=="true"||env.POPPOO_MAIL_GENERAL_POST_LOGIN_ENABLED==="true");
// Linked enrollment is a distinct default-off capability, restricted to a
// live member-mode grant. The token digest is internal, never form input.
export const linkedMailSetupEnabled=env=>generalMailSetupEnabled(env)&&env.POPPOO_MAIL_LINKED_SETUP_ENABLED==="true"&&env.PORTAL_ACCOUNT_LINK_ENABLED==="true"&&env.PORTAL_ACCOUNT_LINK_AUTH_ENABLED==="true";
export const generalMailSessionEnabled=(env,session)=>generalMailSetupEnabled(env)&&(session?.mailLinkedSetup!==true||linkedMailSetupEnabled(env));
export function generalMailAccountCondition(session){
 const shared=" AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.member_id=a.member_id AND other.role='member' AND other.id<>a.id) AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1),'active')<>'left'";
 if(session?.mailLinkedSetup!==true)return "a.password_hash<>'linked-secondary-disabled-v1' AND NOT EXISTS(SELECT 1 FROM account_links l WHERE l.member_id=a.id)"+shared;
 const hash=session.mailContextHash;
 if(typeof hash!=="string"||! /^[a-f0-9]{64}$/.test(hash))return "0=1";
 // A validated lowercase hex digest is a fixed SQL literal, not arbitrary
 // request input. Match this exact grant at each proof/route write boundary.
 return "a.password_hash='linked-secondary-disabled-v1' AND EXISTS(SELECT 1 FROM account_links_active l JOIN account_link_session_grants g ON g.link_id=l.id AND g.link_revision=l.revision JOIN sessions s ON s.token_hash=g.token_hash AND s.account_id=l.member_id WHERE l.member_id=a.id AND s.token_hash='"+hash+"' AND s.expires_at>unixepoch() AND g.expires_at>unixepoch())"+shared;
}
export async function generalMailEligibility(env,session,registry){
 if(!generalMailSetupEnabled(env)||session?.role!=="member"||typeof session.id!=="string"||!session.id||typeof session.member_id!=="string")return null;
 const id=session.member_id;
 let address;
 try{address=memberMailAddress(id);}catch{return null;}
 if(!Array.isArray(registry))return null;
 const matches=registry.filter(m=>typeof m?.id==="string"&&m.id.toLowerCase()===id.toLowerCase());
 if(matches.length!==1||matches[0].id!==id||matches[0].isRetired===true||matches[0].published!==true)return null;
 const lookup=async scoped=>env.DB.prepare("SELECT a.id,r.address FROM accounts a JOIN mail_member_addresses r ON r.member_id=a.member_id WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND r.state='reserved' AND r.address=? AND "+generalMailAccountCondition(scoped)).bind(session.id,id,address).first();
 const normal=await lookup({});
 if(normal?.id===session.id&&normal.address===address)return {id:session.id,member_id:id,role:"member",address};
 if(!linkedMailSetupEnabled(env)||typeof session.mailContextHash!=="string"||! /^[a-f0-9]{64}$/.test(session.mailContextHash))return null;
 const linked=await lookup({...session,mailLinkedSetup:true});
 return linked?.id===session.id&&linked.address===address?{id:session.id,member_id:id,role:"member",address,linked:true}:null;
}

// Separate activation gate: setup alone never permits provider route writes.
export const generalMailActivationEnabled=env=>generalMailSetupEnabled(env)&&env.POPPOO_MAIL_GENERAL_ACTIVATION_ENABLED==="true"&&env.POPPOO_MAIL_ACTIVATION_ENABLED!=="true";
