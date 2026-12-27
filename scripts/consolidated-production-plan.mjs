// A PLAN has no write token, maintenance switch, deployment or retry option.
import {pathToFileURL} from "node:url";
import {isDeepStrictEqual as same} from "node:util";
import {git,request,health,normalHealth,schemaSql,isPortalSender} from "./release-renewal.mjs";
import {controlSnapshot} from "./release-automation.mjs";
import {inspectDatabase,publicResult} from "./db-release-inspect.mjs";
import {assertControlBinding,inspectFifthRetainedEight,retainedControlSql} from "./db-release-control.mjs";
import {selectWorkerVersion} from "./db-release-adapter.mjs";
import {createCloudflareRequestGuard,makePlanTransports} from "./db-release-runner.mjs";
import {branch,original,refreshFrom,siteBase,priorRelease,siteReviewed,previousCandidate,applicationScope,rehearseScope,certify} from "./consolidated-0123-scope.mjs";

const repo="rinseishirasu/poppoo-official",wp="/workers/scripts/poppoo-member-portal";
const cf="https://api.cloudflare.com/client/v4";
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const cfid=/^[a-f0-9]{32}$/;
const required=(ok,code)=>{if(!ok)throw Error("C123_"+code)};
const sha=x=>typeof x==="string"&&/^[0-9a-f]{40}$/.test(x);
export function assertInvocation(e){
 const oneTime=e.GITHUB_EVENT_NAME==="push"&&e.PLAN_BEFORE===refreshFrom;
 required(e.GITHUB_ACTIONS==="true"&&e.GITHUB_REPOSITORY===repo&&e.GITHUB_REPOSITORY_ID==="1467589467"&&
  e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_WORKFLOW_REF===repo+"/.github/workflows/production-consolidated-plan.yml@refs/heads/main"&&
  e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1"&&
  /^[1-9][0-9]{0,19}$/.test(e.GITHUB_RUN_ID||"")&&(oneTime||e.GITHUB_EVENT_NAME==="workflow_dispatch"),"MAIN_ONLY");
 required(sha(e.GITHUB_SHA)&&![original,refreshFrom,siteBase].includes(e.GITHUB_SHA)&&sha(e.PLAN_CANDIDATE)&&e.GITHUB_SHA!==e.PLAN_CANDIDATE&&
  ![siteReviewed,previousCandidate,priorRelease].includes(e.PLAN_CANDIDATE),"INPUT");
 required(!e.DB_RELEASE_ENABLED&&!e.DB_WORKER_TOKEN&&!e.DB_D1_TOKEN&&!e.DB_CONTROL_TOKEN&&
  !e.RELEASE_GITHUB_TOKEN&&!e.DB_RECOVERY_TOKEN&&!e.DB_RECOVERY_KEY,"READ_ONLY");
}
export function makeReaders(e,base,candidate,requestJson){
 const account=e.CLOUDFLARE_ACCOUNT_ID,token=e.CLOUDFLARE_API_TOKEN,database=e.POPPOO_D1_DATABASE_ID;
 const control=e.POPPOO_RELEASE_CONTROL_DB_ID,githubToken=e.GITHUB_TOKEN;
 required(cfid.test(account||"")&&uuid.test(database||"")&&uuid.test(control||"")&&database!==control&&
  [token,githubToken].every(t=>typeof t==="string"&&t&&t.trim()===t)&&token!==githubToken,"READ_CREDENTIALS");
 const t=makePlanTransports({account,token,githubToken,database,base,candidate,branch,requestJson});
 const root="/d1/database/"+control;
 const controlRead=(path,o={})=>{
  const meta=path===root&&(o.method??"GET")==="GET"&&o.body===undefined;
  const query=path===root+"/query"&&o.method==="POST"&&Object.keys(o.body||{}).join(",")==="sql"&&
    [schemaSql,retainedControlSql.status].includes(o.body.sql);
  required(meta||query,"CONTROL_SQL");
  const opts=query?{method:"POST",body:{sql:o.body.sql}}:{method:"GET"};
  return requestJson(cf,token,"/accounts/"+account+path,{...opts,label:"C123_CONTROL"});
 };
 const db=(path,options)=>path===wp+"/settings"?t.worker(path,options):t.d1(path,options);
 // The diagnostic function owns every URL. Do not expose the API token or a
 // general purpose fetch function to the caller.
 const zone=()=>inspectZone(account,path=>requestJson(cf,token,path,{method:"GET",label:"C123_ZONE"}));
 return Object.freeze({database,control,gh:t.gh,worker:t.worker,db,controlRead,zone});
}

// Visibility and state are distinct. In particular a 404 may mean missing
// entitlement. Do not report an absent or inaccessible entry point as "off".
export async function inspectZone(account,get){
 const result={zone:"unknown",proxy:"unknown",managed:"unknown",custom:"unknown",rate:"unknown",bot:"unknown"};
 const optional=async(path,decode)=>{
  try{return decode(await get(path))}
  catch(e){
   if(e.message==="C123_ZONE_HTTP_429"||e.message==="DB_CF_RATE_GUARD_STOPPED")throw e;
   return /^C123_ZONE_HTTP_40[13]$/.test(e.message)?"unreadable":"unknown";
  }
 };
 const zone=await optional("/zones?name=poppoo.jp&account.id="+account+"&status=active",rows=>{
  if(!Array.isArray(rows)||rows.length!==1)return "unknown";
  const z=rows[0];
  return z.name==="poppoo.jp"&&z.status==="active"&&z.account?.id===account&&cfid.test(z.id)?z:"unknown";
 });
 if(typeof zone!=="object"){result.zone=zone;return result}
 result.zone=zone.paused===false?"active":zone.paused===true?"paused":"unknown";
 const root="/zones/"+zone.id;
 result.proxy=await optional(root+"/dns_records?name=poppoo.jp&per_page=100",rows=>{
  if(!Array.isArray(rows)||rows.length>=100)return "unknown";
  const web=rows.filter(r=>r.name==="poppoo.jp"&&["A","AAAA","CNAME"].includes(r.type));
  if(!web.length||!web.every(r=>typeof r.proxied==="boolean"))return "unknown";
  return web.every(r=>r.proxied)?"proxied":web.some(r=>r.proxied)?"mixed":"dns-only";
 });
 for(const [key,phase] of Object.entries({managed:"http_request_firewall_managed",custom:"http_request_firewall_custom",rate:"http_ratelimit"})){
  result[key]=await optional(root+"/rulesets/phases/"+phase+"/entrypoint",r=>{
   if(r?.phase!==phase||!Array.isArray(r.rules)||!r.rules.every(x=>typeof x.enabled==="boolean"&&typeof x.action==="string"))return "unknown";
   return r.rules.some(x=>x.enabled&&(key!=="managed"||x.action==="execute"))?"enabled-rules":"no-enabled-rules";
  });
 }
 result.bot=await optional(root+"/bot_management",b=>{
  if(b?.fight_mode===true)return "fight-mode";
  if(b?.sbfm_definitely_automated!=null||b?.sbfm_likely_automated!=null)return "super-settings";
  return b?.fight_mode===false?"fight-mode-off":"unknown";
 });
 return result;
}

export function checkSettings(bindings,control,database){
 assertControlBinding(bindings,control,database);
 required(bindings.every(b=>typeof b.name==="string")&&new Set(bindings.map(b=>b.name)).size===bindings.length,"BINDINGS");
 const normal=controlSnapshot(bindings);
 required(normal.PORTAL_MAINTENANCE==="false"&&normal.PORTAL_TEST_MODE==="false"&&normal.PORTAL_RECOVERY_ENABLED==="false"&&
  normal.PORTAL_PRODUCTION_ENABLED==="true"&&normal.PORTAL_PUBLICATION_ENABLED==="true","MODE");
 required(bindings.filter(b=>b.type==="send_email"||b.name==="POPPOO_MAIL_SENDER").every(isPortalSender),"SENDER");
 const limitFlag="POPPOO_SECURITY_PUBLIC_LIMIT_ENABLED";
 for(const b of bindings){
  if(b.name==="POPPOO_SOCIAL_LINK_ENABLED"||(/^POPPOO_SECURITY_.*(?:ENABLED|REQUIRED)$/.test(b.name)&&b.name!==limitFlag))
   required(b.type==="plain_text"&&b.text==="false","FEATURE_ACTIVATION");
 }
 const limits=bindings.filter(b=>b.name==="POPPOO_PUBLIC_API_LIMITER"||b.type==="ratelimit");
 const flag=bindings.find(b=>b.name===limitFlag);
 required(!flag||(flag.type==="plain_text"&&["true","false"].includes(flag.text)),"LIMIT_FLAG");
 required(limits.length<=1&&(flag?.text!=="true"||limits.length===1),"LIMIT_MISSING");
 if(limits.length){
  const [b]=limits,s=b.simple;
  required(b.name==="POPPOO_PUBLIC_API_LIMITER"&&b.type==="ratelimit"&&typeof b.namespace_id==="string"&&/^[1-9][0-9]*$/.test(b.namespace_id)&&
   Object.keys(b).every(k=>["type","name","namespace_id","simple"].includes(k))&&s?.period===60&&
   Number.isSafeInteger(s.limit)&&s.limit>0&&Object.keys(s).every(k=>["limit","period","mitigation_timeout"].includes(k))&&
   (!Object.hasOwn(s,"mitigation_timeout")||s.mitigation_timeout===0),"LIMIT_FORMAT");
 }
 return normal;
}
async function snapshot(read,readHealth){
 const worker=s=>read.worker(wp+s,{label:"C123_WORKER"});
 const version=selectWorkerVersion(await worker("/versions"),await worker("/deployments"));
 const settings=await worker("/settings");
 const bindings=settings.bindings,normal=checkSettings(bindings,read.control,read.database);
 const crons=(await worker("/schedules")).schedules;
 required(Array.isArray(crons)&&crons.length>0&&crons.every(c=>typeof c.cron==="string"),"CRON");
 const h=await readHealth();
 required(h?.stage==="production"&&h.hotfixRevision==="renewal-hotfix27"&&normalHealth(h,normal)&&
  h.testModeEnabled===false&&h.authenticationEnabled===true&&h.dbReleaseGateVersion===1&&
  h.dbReleaseTrackingVersion===1&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===false&&
  h.dbReleaseGateActive===false,"HEALTH");
 // Never print, persist or return binding values from the top-level PLAN.
 return {version,bindings:[...bindings].sort((a,b)=>a.name.localeCompare(b.name)),
  compatibility:settings.compatibility_date,flags:settings.compatibility_flags,crons:crons.map(c=>c.cron).sort()};
}
async function counters(read){
 const rows=async sql=>{
  const a=await read.db("/d1/database/"+read.database+"/query",{method:"POST",body:{sql},label:"C123_COUNTS"});
  required(Array.isArray(a)&&a.length===1&&a[0]?.success===true&&a[0].meta?.served_by_primary===true&&Array.isArray(a[0].results),"COUNTS");
  return a[0].results;
 };
 required((await rows("SELECT COUNT(*) AS n FROM private_media_objects WHERE state='reserved'"))[0]?.n===0,"MEDIA_BUSY");
 return rows("SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status");
}
export async function inspectPlan({scope,baseline,read,runId,readHealth=health}){
 const check=()=>certify(read.gh,scope);
 const retained=()=>inspectFifthRetainedEight({control:read.control,database:read.database,runId,cf:read.controlRead});
 const ci=await check(),first=await snapshot(read,readHealth);
 const before=await retained(),counts=await counters(read);
 const db=await inspectDatabase({cf:read.db,baseline,expectedDatabase:read.database,requireIdle:true,requirePrimary:true});
 required(db.version===113&&db.bookmark&&db.liveWrites===0&&["verified","absent"].includes(db.ledger),"D1_RESULT");
 required(same(counts,await counters(read)),"COUNTS_CHANGED");
 const after=await retained();
 required(before.epoch===after.epoch&&before.retained===8&&after.retained===8,"BARRIER_DRIFT");
 required(same(first,await snapshot(read,readHealth)),"WORKER_DRIFT");
 required(same(ci,await check()),"CI_DRIFT");
 return {...scope.plan,...ci,files:scope.files.length,modules:89,migrations:scope.migrations.length,...publicResult(db),
  retained:after.retained,workerWrites:0,pagesWrites:0,applyAuthorized:false};
}
async function run(){
 const e=process.env;
 assertInvocation(e);
 required(process.argv.length===2&&git("rev-parse","HEAD")===e.GITHUB_SHA&&git("status","--porcelain","--untracked-files=no")==="","CHECKOUT");
 const scope=applicationScope(e.GITHUB_SHA,e.PLAN_CANDIDATE);
 const baseline=rehearseScope(scope);
 const guard=createCloudflareRequestGuard({requestJson:request});
 const read=makeReaders(e,e.GITHUB_SHA,e.PLAN_CANDIDATE,guard.requestJson);
 await certify(read.gh,scope);
 const zone=await read.zone();
 console.log("C123_ZONE_OBSERVATION",JSON.stringify(zone));
 const result=await inspectPlan({scope,baseline,read,runId:e.GITHUB_RUN_ID});
 required(result.files===97&&result.modules===89&&result.migrations===10,"RESULT_SCOPE");
 const partial=Object.values(zone).some(v=>["unknown","unreadable"].includes(v));
 console.log("C123_DATABASE_PLAN_OK",JSON.stringify({...result,applicationFiles:82,publicSiteFiles:15,zoneObservation:partial?"incomplete":"available"}));
 if(partial)console.log("::warning::Some zone settings could not be read. Review separately before release.");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{
 const code=/^(?:C123|DB|IN_FLIGHT|HEALTH)_[A-Z0-9_]{1,80}$/.test(e?.message)?e.message:"REVIEW_REQUIRED";
 console.error("C123_PLAN_STOP",code);
 process.exitCode=1;
});
