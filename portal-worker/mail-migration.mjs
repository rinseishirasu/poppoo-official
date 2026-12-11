import {memberMailAddress} from "./mail-routing.mjs";

// Read-only migration planning. Account IDs and linked credentials are never
// replaced here; legacy login identifiers and password hashes are not returned.
export async function planExistingMailMigration(db){
 const result=await db.prepare("SELECT a.member_id,a.email,a.status,CASE WHEN a.password_hash='linked-secondary-disabled-v1' THEN 1 ELSE 0 END AS linked_secondary,r.address,r.state AS reservation_state,t.state AS route_state,CASE WHEN EXISTS(SELECT 1 FROM accounts other WHERE other.email=r.address COLLATE NOCASE AND other.id<>a.id) THEN 1 ELSE 0 END AS conflict FROM accounts a LEFT JOIN mail_member_addresses r ON r.member_id=a.member_id LEFT JOIN mail_member_routes t ON t.member_id=a.member_id WHERE a.role='member' ORDER BY a.member_id").all();
 return (result.results||[]).map(row=>{
  let official=null,state;
  try{official=memberMailAddress(row.member_id);}catch{state="invalid-member-id";}
  if(!state){
   if(row.reservation_state==="retired")state="retired";
   else if(row.conflict)state="conflict";
   else if(row.linked_secondary)state="linked-review";
   else if(row.status!=="active")state="inactive-review";
   else if(row.address!==official||row.reservation_state!=="reserved")state="reservation-required";
   else if(row.email.toLowerCase()===official)state=row.route_state==="active"?"official-active":"official-setup";
   else state="legacy-review";
  }
  return {memberId:row.member_id,officialAddress:official,state};
 });
}
