// Read-only aggregate inventory. No private addresses or account identifiers in output.
import {planExistingMailMigration} from "../portal-worker/mail-migration.mjs";
const states=["invalid-member-id","retired","conflict","linked-review","inactive-review","reservation-required","official-active","official-setup","legacy-review"];
export async function summarizeMailInventory(db){
 const plan=await planExistingMailMigration(db),counts=Object.fromEntries(states.map(s=>[s,0]));
 for(const row of plan){if(!Object.hasOwn(counts,row.state))throw Error("MAIL_INVENTORY_UNKNOWN_STATE");counts[row.state]++;}
 const result=await db.prepare("SELECT state,COUNT(*) AS n FROM mail_member_routes GROUP BY state").all();
 const routes={};
 for(const row of result.results||[]){if(!["active","stopped","stopping","stop_review"].includes(row.state)||!Number.isSafeInteger(row.n)||row.n<0)throw Error("MAIL_INVENTORY_ROUTE_STATE");routes[row.state]=row.n;}
 const reservations=await db.prepare("SELECT state,COUNT(*) AS n FROM mail_member_addresses GROUP BY state").all();
 const reserved={};
 for(const row of reservations.results||[]){if(!["reserved","retired"].includes(row.state)||!Number.isSafeInteger(row.n)||row.n<0)throw Error("MAIL_INVENTORY_RESERVATION_STATE");reserved[row.state]=row.n;}
 return {accounts:plan.length,classification:counts,routes,reservations:reserved};
}
