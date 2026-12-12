// No candidate or mutation permissions: production installation readiness only.
import {pathToFileURL} from "node:url";
import {request,git,source,health,normalHealth} from "./release-renewal.mjs";
import {baselineFromGit,inspectDatabase} from "./db-release-inspect.mjs";
import {assertControlBinding,createControlClient,assertOpenAndIdle} from "./db-release-control.mjs";
import {controlSnapshot,revision} from "./release-automation.mjs";
const REPO="rinseishirasu/poppoo-official",WP="/workers/scripts/poppoo-member-portal";
const SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,CFID=/^[a-f0-9]{32}$/;
const demand=(v,c)=>{if(!v)throw Error(c)};
export async function verifyReadiness({base,baseline,expectedRevision,database,controlDatabase,cf,ghMain,readHealth,runId}){
 demand(SHA.test(base||"")&&UUID.test(database||"")&&UUID.test(controlDatabase||"")&&database!==controlDatabase&&/^renewal-hotfix[1-9][0-9]{0,3}$/.test(expectedRevision||""),"DB_READINESS_CONTEXT");
 const control=createControlClient({control:controlDatabase,database,mode:"plan",runId,cf});
 const settings=()=>cf(WP+"/settings",{label:"DB_READY_SETTINGS"});
 let openEpoch;
 const check=async()=>{
  demand(await ghMain()===base,"DB_READY_MAIN_CHANGED");
  const b=(await settings()).bindings;assertControlBinding(b,controlDatabase,database);
  const n=controlSnapshot(b);
  demand(n.PORTAL_PRODUCTION_ENABLED==="true"&&n.PORTAL_MAINTENANCE==="false"&&n.PORTAL_PUBLICATION_ENABLED==="true"&&n.PORTAL_TEST_MODE==="false"&&n.PORTAL_RECOVERY_ENABLED==="false","DB_READY_NORMAL_CONTROLS");
  const h=await readHealth();
  demand(normalHealth(h,n)&&h.hotfixRevision===expectedRevision&&h.dbReleaseGateVersion===1&&h.dbReleaseGateActive===false&&h.dbReleaseTrackingVersion===1&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===false,"DB_READY_TRACKING_HEALTH");
  openEpoch=assertOpenAndIdle(await control.status(),openEpoch);
  const [v,d]=await Promise.all([cf(WP+"/versions",{label:"DB_READY_VERSIONS"}),cf(WP+"/deployments",{label:"DB_READY_DEPLOYMENTS"})]);
  const versions=d.deployments?.[0]?.versions;
  demand(versions?.length===1&&versions[0].percentage===100&&UUID.test(versions[0].version_id||"")&&versions[0].version_id===v.items?.[0]?.id,"DB_READY_VERSION_UNCERTAIN");
  return versions[0].version_id;
 };
 const first=await check();
 const inspection=await inspectDatabase({cf,baseline,expectedDatabase:database,requireIdle:true,requirePrimary:true});
 demand(await check()===first&&await ghMain()===base,"DB_READY_VERSION_DRIFT");
 return {schemaVersion:inspection.version,ledger:inspection.ledger,bookmarkAvailable:!!inspection.bookmark,controlBinding:true,trackingReady:true,controlOpen:true,liveWrites:0,applyCertified:false};
}
export function makeReadinessTransport({account,token,database,controlDatabase}){
 demand(CFID.test(account||"")&&token&&UUID.test(database||"")&&UUID.test(controlDatabase||"")&&database!==controlDatabase,"DB_READY_CREDENTIALS");
 const business="/d1/database/"+database,control="/d1/database/"+controlDatabase;
 return (p,o={})=>{
  const method=o.method||"GET";
  const get=method==="GET"&&o.body===undefined&&[WP+"/settings",WP+"/versions",WP+"/deployments",business,business+"/time_travel/bookmark",control].includes(p);
  // The business inspector and control client independently enforce exact fixed SQL.
  // Keep this transport private to the trusted readiness verifier.
  const post=method==="POST"&&[business+"/query",control+"/query"].includes(p)&&o.body&&Object.keys(o.body).length===1&&typeof o.body.sql==="string";
  demand(get||post,"DB_READY_TRANSPORT_FORBIDDEN");
  if(post){if(p===business+"/query")assertBusinessRead({path:p,method,body:o.body,id:database});else demand(controlReadSql.has(o.body.sql),"DB_READY_CONTROL_READ_FORBIDDEN");}
  return request("https://api.cloudflare.com/client/v4",token,"/accounts/"+account+p,o);
 };
}
import {assertDbRead as assertBusinessRead} from "./db-release-inspect.mjs";
import {schemaSql} from "./release-renewal.mjs";
import {barrierSql} from "../portal-worker/db-release-barrier.mjs";
const controlReadSql=new Set([schemaSql,barrierSql.status]);
async function run(){
 const e=process.env,base=e.GITHUB_SHA;
 demand(process.argv.length===2&&e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1","DB_READY_TRUSTED_MAIN_ONLY");
 demand(SHA.test(base||"")&&git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no")&&e.GITHUB_TOKEN,"DB_READY_CHECKOUT");
 const database=e.POPPOO_D1_DATABASE_ID,controlDatabase=e.POPPOO_RELEASE_CONTROL_DB_ID;
 const cf=makeReadinessTransport({account:e.CLOUDFLARE_ACCOUNT_ID,token:e.CLOUDFLARE_API_TOKEN,database,controlDatabase});
 const ghMain=async()=>(await request("https://api.github.com",e.GITHUB_TOKEN,"/repos/"+REPO+"/git/ref/heads/main",{label:"DB_READY_MAIN"})).object?.sha;
 const result=await verifyReadiness({base,baseline:baselineFromGit(base),expectedRevision:"renewal-hotfix"+revision(source(base,"portal-worker/index.js")),database,controlDatabase,cf,ghMain,readHealth:health,runId:e.GITHUB_RUN_ID});
 console.log("DB_INSTALL_READINESS_OK",JSON.stringify(result));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("DB_READINESS_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});
