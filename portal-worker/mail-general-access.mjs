import {memberMailAddress} from "./mail-routing.mjs";

// Independent, default-off setup gate. This module performs no writes and
// never trusts a submitted member ID or a client-provided authorization flag.
export const generalMailSetupEnabled=env=>env.POPPOO_MAIL_GENERAL_SETUP_ENABLED==="true"&&env.POPPOO_MAIL_RESERVATION_ENABLED==="true"&&env.POPPOO_MAIL_ROUTING_ENABLED==="true"&&env.POPPOO_MAIL_LIFECYCLE_ENABLED==="true"&&env.POPPOO_MAIL_SETUP_ENABLED!=="true"&&env.POPPOO_MAIL_LOGIN_ENABLED!=="true";
export async function generalMailEligibility(env,session,registry){
 if(!generalMailSetupEnabled(env)||session?.role!=="member"||typeof session.id!=="string"||!session.id||typeof session.member_id!=="string")return null;
 const id=session.member_id;
 let address;
 try{address=memberMailAddress(id);}catch{return null;}
 if(!Array.isArray(registry))return null;
 const matches=registry.filter(m=>typeof m?.id==="string"&&m.id.toLowerCase()===id.toLowerCase());
 if(matches.length!==1||matches[0].id!==id||matches[0].isRetired===true||matches[0].published!==true)return null;
 // Until linked-role integration is separately verified, exclude linked accounts.
 const row=await env.DB.prepare("SELECT a.id,r.address FROM accounts a JOIN mail_member_addresses r ON r.member_id=a.member_id WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND a.password_hash<>'linked-secondary-disabled-v1' AND r.state='reserved' AND r.address=? AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.member_id=a.member_id AND other.role='member' AND other.id<>a.id) AND NOT EXISTS(SELECT 1 FROM account_links l WHERE l.member_id=a.id) AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1),'active')<>'left'").bind(session.id,id,address).first();
 return row?.id===session.id&&row.address===address?{id:session.id,member_id:id,role:"member",address}:null;
}

// Separate activation gate: setup alone never permits provider route writes.
export const generalMailActivationEnabled=env=>generalMailSetupEnabled(env)&&env.POPPOO_MAIL_GENERAL_ACTIVATION_ENABLED==="true"&&env.POPPOO_MAIL_ACTIVATION_ENABLED!=="true";
