// Trusted main, read only. Never output individual identifiers or provider payloads.
import {pathToFileURL} from "node:url";
import {request,git,source,health,isPortalSender} from "./release-renewal.mjs";
import {inspectDatabase,baselineFromGit,publicResult} from "./db-release-inspect.mjs";
import {assertMailGeneralDormant} from "./db-release-runner.mjs";
import {diagnoseMailRouting,emailRoutingClient,memberMailAddress} from "../portal-worker/mail-routing.mjs";
const REPO="rinseishirasu/poppoo-official",WP="/workers/scripts/poppoo-member-portal";
const demand=(v,c)=>{if(!v)throw Error(c)};
export const inventorySql=Object.freeze({
 accounts:"SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status",
 reservations:"SELECT state,COUNT(*) AS n FROM mail_member_addresses GROUP BY state",
 requests:"SELECT state,COUNT(*) AS n FROM mail_forwarding_requests GROUP BY state",
 routes:"SELECT state,COUNT(*) AS n FROM mail_member_routes GROUP BY state",
 members:"SELECT a.member_id,a.status,CASE WHEN a.password_hash='linked-secondary-disabled-v1' THEN 1 ELSE 0 END AS linked,CASE WHEN a.email=r.address COLLATE NOCASE THEN 1 ELSE 0 END AS official,r.address,r.state AS reservation FROM accounts a LEFT JOIN mail_member_addresses r ON r.member_id=a.member_id WHERE a.role='member'",
 delivery:"SELECT r.member_id,r.address,r.state AS reservation,t.provider_rule_id,t.destination,t.revision,t.state,q.provider_destination_id,q.proof_verified_at,q.state AS request_state,q.revision AS request_revision,CASE WHEN q.destination=t.destination THEN 1 ELSE 0 END AS matching_destination FROM mail_member_addresses r LEFT JOIN mail_member_routes t ON t.member_id=r.member_id LEFT JOIN mail_forwarding_requests q ON q.member_id=r.member_id"
});
export function summarizeMembers(registry,members){
 demand(Array.isArray(registry)&&Array.isArray(members),"MAIL_PREFLIGHT_INPUT");
 const keys=new Map();for(const m of registry){try{const address=memberMailAddress(m.id);const group=keys.get(address)||[];group.push(m);keys.set(address,group);}catch{}}
 const out={registry:registry.length,published:registry.filter(m=>m.published===true&&m.isRetired!==true).length,invalidRegistry:registry.length-[...keys.values()].flat().length,duplicateRegistry:[...keys.values()].filter(x=>x.length!==1).length,memberAccounts:members.length,linked:0,official:0,unreserved:0,registryMismatch:0,duplicateAccounts:0};
 const ids=new Map();
 for(const m of members){ids.set(m.member_id,(ids.get(m.member_id)||0)+1);out.linked+=m.linked===1?1:0;out.official+=m.official===1?1:0;try{const address=memberMailAddress(m.member_id),group=keys.get(address);if(group?.length!==1||group[0].id!==m.member_id||group[0].isRetired===true)out.registryMismatch++;if(m.reservation!=="reserved"||m.address!==address)out.unreserved++;}catch{out.registryMismatch++;out.unreserved++;}}
 out.duplicateAccounts=[...ids.values()].filter(n=>n>1).length;return out;
}
const matches=(r,address)=>Array.isArray(r?.matchers)&&r.matchers.some(m=>m?.type==="literal"&&m.field==="to"&&typeof m.value==="string"&&m.value.toLowerCase()===address);
const exact=(r,t)=>r?.id===t.provider_rule_id&&r.name==="POPPŌ member "+t.address&&r.enabled===true&&(!r.source||r.source==="api")&&r.matchers?.length===1&&matches(r,t.address)&&r.actions?.length===1&&(t.state==="stopped"?r.actions[0].type==="drop"&&(!r.actions[0].value||r.actions[0].value.length===0):r.actions[0].type==="forward"&&r.actions[0].value?.length===1&&r.actions[0].value[0]===t.destination);
export async function reconcileDelivery(rows,client,pilot){
 const rules=await client.listRules(),catchAll=await client.getCatchAll();
 demand(Array.isArray(rules)&&typeof catchAll?.enabled==="boolean","MAIL_PREFLIGHT_PROVIDER_RESPONSE");
 const out={catchAllDisabled:catchAll.enabled===false,checked:rows.length,activeVerified:0,stoppedVerified:0,untracked:0,drift:0,review:0,pilotVerified:false,unmatchedMemberRules:0};
 for(const t of rows){
  const found=rules.filter(r=>matches(r,t.address));
  if(!t.provider_rule_id){if(found.length)out.untracked++;continue;}
  if(!["active","stopped"].includes(t.state)){out.review++;continue;}
  if(found.length!==1||!exact(found[0],t)||!exact(await client.getRule(t.provider_rule_id),t)){out.drift++;continue;}
  if(t.state==="stopped"){out.stoppedVerified++;continue;}
  if(t.reservation!=="reserved"||t.request_state!=="active"||t.request_revision!==t.revision||t.matching_destination!==1||!(t.proof_verified_at>0)||! /^[a-f0-9]{32}$/i.test(t.provider_destination_id||"")){out.review++;continue;}
  const d=await client.getDestination(t.provider_destination_id);
  if(d?.id!==t.provider_destination_id||d.email!==t.destination||typeof d.verified!=="string"||!Number.isFinite(Date.parse(d.verified))){out.drift++;continue;}
  out.activeVerified++;if(t.member_id===pilot)out.pilotVerified=true;
 }
 out.unmatchedMemberRules=rules.filter(r=>typeof r.name==="string"&&r.name.startsWith("POPPŌ member ")&&!rows.some(t=>matches(r,t.address))).length;
 return out;
}
export function readonlyTransport(url,options={}){
 demand(typeof url==="string"&&url.startsWith("https://api.cloudflare.com/client/v4/")&&options.method==="GET"&&options.body===undefined,"MAIL_PREFLIGHT_PROVIDER_WRITE_FORBIDDEN");
 return fetch(url,{...options,signal:AbortSignal.timeout(20000)});
}
function counts(rows,keys){return rows.map(row=>{demand(Number.isSafeInteger(row.n)&&row.n>=0&&keys.every(k=>typeof row[k]==="string"&&/^[a-z_]+$/.test(row[k])),"MAIL_PREFLIGHT_COUNTS");return Object.fromEntries([...keys.map(k=>[k,row[k]]),["n",row.n]]);});}
async function run(){
 const e=process.env,base=e.GITHUB_SHA;
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1","MAIL_PREFLIGHT_TRUSTED_MAIN_ONLY");
 demand(/^[a-f0-9]{40}$/.test(base||"")&&git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no"),"MAIL_PREFLIGHT_CHECKOUT");
 const account=e.CLOUDFLARE_ACCOUNT_ID,id=e.POPPOO_D1_DATABASE_ID,token=e.CLOUDFLARE_API_TOKEN;
 demand(/^[a-f0-9]{32}$/.test(account||"")&&/^[a-f0-9-]{36}$/.test(id||"")&&token&&e.GITHUB_TOKEN,"MAIL_PREFLIGHT_CREDENTIALS");
 const cf=(p,o)=>request("https://api.cloudflare.com/client/v4",token,"/accounts/"+account+p,o),main=async()=> (await request("https://api.github.com",e.GITHUB_TOKEN,"/repos/"+REPO+"/git/ref/heads/main",{label:"MAIL_PREFLIGHT_MAIN"})).object.sha;
 demand(await main()===base,"MAIL_PREFLIGHT_MAIN_CHANGED");
 const baseline=baselineFromGit(base);demand(baseline.version===104,"MAIL_PREFLIGHT_BASELINE");
 const result=await inspectDatabase({cf,baseline,expectedDatabase:id,requirePrimary:true,requireIdle:true});
 const settings=await cf(WP+"/settings",{label:"MAIL_PREFLIGHT_SETTINGS"});
 assertMailGeneralDormant(settings);demand(settings.bindings.some(isPortalSender),"MAIL_PREFLIGHT_SENDER_SCOPE");
 const value=name=>settings.bindings.find(b=>b.name===name&&b.type==="plain_text")?.text;
 const pilot=value("POPPOO_MAIL_PILOT_MEMBER_ID"),zone=value("POPPOO_MAIL_CF_ZONE_ID"),mailAccount=value("POPPOO_MAIL_CF_ACCOUNT_ID");
 demand(mailAccount===account&&/^[a-f0-9]{32}$/.test(zone||"")&&/^[A-Za-z0-9_-]{1,64}$/.test(pilot||""),"MAIL_PREFLIGHT_PROVIDER_CONFIG");
 const query=async key=>{demand(Object.hasOwn(inventorySql,key),"MAIL_PREFLIGHT_QUERY_FORBIDDEN");const r=await cf("/d1/database/"+id+"/query",{method:"POST",body:{sql:inventorySql[key]},label:"MAIL_PREFLIGHT_SELECT"});demand(r?.length===1&&r[0].success===true&&r[0].meta?.served_by_primary===true&&Array.isArray(r[0].results),"MAIL_PREFLIGHT_SELECT_FAILED");return r[0].results;};
 const registry=JSON.parse(source(base,"data/talents.json")),members=await query("members"),delivery=await query("delivery");
 const aggregate={baseline:publicResult(result),members:summarizeMembers(registry,members),accounts:counts(await query("accounts"),["role","status"]),reservations:counts(await query("reservations"),["state"]),requests:counts(await query("requests"),["state"]),routes:counts(await query("routes"),["state"])};
 console.log("MAIL_PREFLIGHT_D1_OK",JSON.stringify(aggregate));
 // Use only the already authorized GitHub Cloudflare token. Never recover or
 // expose the Worker secret. Missing email-read permission is a hard blocker.
 const providerEnv={POPPOO_MAIL_ROUTING_ENABLED:"true",POPPOO_MAIL_CF_ACCOUNT_ID:account,POPPOO_MAIL_CF_ZONE_ID:zone,POPPOO_MAIL_CF_TOKEN:token};
 const diagnostic=await diagnoseMailRouting(providerEnv,readonlyTransport);
 console.log("MAIL_PREFLIGHT_PROVIDER_DIAGNOSTICS",JSON.stringify(diagnostic));
 demand(Object.values(diagnostic.config).every(Boolean),"MAIL_PREFLIGHT_PROVIDER_CONFIG");
 demand(diagnostic.rules==="ok"&&diagnostic.catchAll==="ok"&&diagnostic.destinations==="ok","MAIL_PREFLIGHT_PROVIDER_ACCESS");
 demand(diagnostic.catchAllEnabled===false,"MAIL_PREFLIGHT_CATCH_ALL_ACTIVE");
 const client=emailRoutingClient(providerEnv,readonlyTransport);
 const provider=await reconcileDelivery(delivery,client,pilot);
 console.log("MAIL_PREFLIGHT_PROVIDER_COUNTS",JSON.stringify(provider));
 const h=await health();demand(h.hotfixRevision==="renewal-hotfix22"&&h.schemaReady===true&&h.dbReleaseGateActive===false&&h.productionEnabled===true&&h.maintenanceEnabled===false&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===false,"MAIL_PREFLIGHT_HEALTH");
 demand(await main()===base,"MAIL_PREFLIGHT_MAIN_CHANGED");
 demand(JSON.stringify(await query("delivery"))===JSON.stringify(delivery),"MAIL_PREFLIGHT_DELIVERY_CHANGED");
 demand(provider.catchAllDisabled&&provider.pilotVerified&&provider.untracked+provider.drift+provider.review+provider.unmatchedMemberRules===0,"MAIL_PREFLIGHT_PROVIDER_REVIEW");
 demand(aggregate.members.duplicateRegistry+aggregate.members.invalidRegistry+aggregate.members.registryMismatch+aggregate.members.duplicateAccounts===0,"MAIL_PREFLIGHT_REGISTRY_REVIEW");
 console.log("MAIL_GENERAL_PREFLIGHT_OK",{liveWrites:0,revision:h.hotfixRevision});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("MAIL_PREFLIGHT_STOP:",/^[A-Z0-9_]+$/.test(e.message)?e.message:"PROVIDER_OR_RUNTIME_REVIEW");process.exitCode=1;});
