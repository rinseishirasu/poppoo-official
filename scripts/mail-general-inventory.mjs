// Read-only aggregate inventory. No private addresses or account identifiers in output.
import {planExistingMailMigration} from "../portal-worker/mail-migration.mjs";
import {loadMailLifecycleRows,inspectMailLifecycle} from "../portal-worker/mail-lifecycle.mjs";
const states=["invalid-member-id","retired","conflict","linked-review","inactive-review","reservation-required","official-active","official-setup","legacy-review"];
export async function summarizeMailInventory(db,{registry=null,rules=null,pilot=""}={}){
 const plan=await planExistingMailMigration(db),counts=Object.fromEntries(states.map(s=>[s,0]));
 for(const row of plan){if(!Object.hasOwn(counts,row.state))throw Error("MAIL_INVENTORY_UNKNOWN_STATE");counts[row.state]++;}
 const result=await db.prepare("SELECT state,COUNT(*) AS n FROM mail_member_routes GROUP BY state").all();
 const routes={};
 for(const row of result.results||[]){if(!["active","stopped","stopping","stop_review"].includes(row.state)||!Number.isSafeInteger(row.n)||row.n<0)throw Error("MAIL_INVENTORY_ROUTE_STATE");routes[row.state]=row.n;}
 const reservations=await db.prepare("SELECT state,COUNT(*) AS n FROM mail_member_addresses GROUP BY state").all();
 const reserved={};
 for(const row of reservations.results||[]){if(!["reserved","retired"].includes(row.state)||!Number.isSafeInteger(row.n)||row.n<0)throw Error("MAIL_INVENTORY_RESERVATION_STATE");reserved[row.state]=row.n;}
 const requests={};
 const pending=await db.prepare("SELECT state,COUNT(*) AS n FROM mail_forwarding_requests GROUP BY state").all();
 for(const row of pending.results||[]){if(!["pending","proof_verified","activating","activation_review","active","stopped"].includes(row.state)||!Number.isSafeInteger(row.n)||row.n<0)throw Error("MAIL_INVENTORY_REQUEST_STATE");requests[row.state]=row.n;}
 const report={accounts:plan.length,classification:counts,routes,reservations:reserved,requests};
 if(registry!==null||rules!==null){
  if(!Array.isArray(registry)||!Array.isArray(rules))throw Error("MAIL_INVENTORY_RECONCILIATION_INCOMPLETE");
  const inspected=inspectMailLifecycle(await loadMailLifecycleRows(db),registry,rules,pilot),issues={};
  for(const row of inspected)issues[row.issue]=(issues[row.issue]||0)+1;
  report.reconciliation={checked:inspected.length,issues};
 }
 return report;
}
