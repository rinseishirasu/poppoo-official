// Dedicated one-time configuration runner; no DB mutation or main update.
import {pathToFileURL} from "node:url";
import {request,health,ensureNotBusy,multipart,source,git,schemaSql} from "./release-renewal.mjs";
import {verifyCodeOnlySchema} from "./release-automation.mjs";
import {baselineFromGit} from "./db-release-inspect.mjs";
import {PIN,TARGET,pilotBindingPlan,pilotVersionReader,executePilotConfiguration} from "./mail-pilot-config-policy.mjs";
const REPO="rinseishirasu/poppoo-official",BRANCH="refs/heads/main",WORKER="poppoo-member-portal";
const SHA=/^[a-f0-9]{40}$/;
const WORKFLOW=".github/workflows/production-mail-pilot-config.yml";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const CFID=/^[a-f0-9]{32}$/;
const demand=(v,e)=>{if(!v)throw Error(e);};
const sqls=new Set([schemaSql,"PRAGMA foreign_key_check","SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'","SELECT name FROM d1_migrations ORDER BY name","SELECT stopped FROM media_legacy_write_policy WHERE singleton=1",...[
 ["publication_jobs","state='processing'"],["collab_publication_jobs","state='processing'"],["event_master_jobs","state IN ('prepared','ready','applying')"],["participation_events","state='publishing'"],["review_notifications","state='sending'"],["message_notifications","state='sending'"],["member_communication_deliveries","state='sending'"],["communication_shared_deliveries","state='sending'"]
].map(([t,w])=>"SELECT COUNT(*) AS n FROM "+t+" WHERE "+w)]);
const targetSql="SELECT COUNT(*) AS n FROM accounts a JOIN mail_member_addresses r ON r.member_id=a.member_id JOIN mail_forwarding_requests q ON q.member_id=a.member_id WHERE a.member_id='rinsei_shirasu' AND a.role='member' AND a.status='active' AND r.address='rinsei_shirasu@poppoo.jp' AND r.state='reserved' AND q.state='proof_verified' AND q.proof_verified_at IS NOT NULL AND q.provider_destination_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM mail_member_routes t WHERE t.member_id=a.member_id)";
sqls.add(targetSql);
export function validatePilotInvocation(env,mode,paused){
 demand(["plan","apply"].includes(mode)&&env.GITHUB_ACTIONS==="true"&&env.GITHUB_EVENT_NAME==="workflow_dispatch"&&env.GITHUB_REPOSITORY===REPO&&env.GITHUB_REF===BRANCH&&env.GITHUB_ACTOR==="rinseishirasu"&&env.GITHUB_TRIGGERING_ACTOR===env.GITHUB_ACTOR&&env.GITHUB_RUN_ATTEMPT==="1","PILOT_INVOCATION_DENIED");
 demand(mode!=="apply"||(paused==="true"&&env.RELEASE_ENABLED==="true"),"PILOT_APPLY_DISABLED");
}
export function assertPilotApi(mode,service,path,method="GET",body){
 const wp="/workers/scripts/"+WORKER;
 if(service==="cf"){
  if(method==="GET"&&body===undefined&&([wp+"/settings",wp+"/versions",wp+"/deployments",wp+"/schedules"].includes(path)||/^\/d1\/database\/[a-f0-9-]{36}$/.test(path)||/^\/storage\/kv\/namespaces\/[a-f0-9]{32}$/.test(path)))return;
  if(method==="POST"&&/^\/d1\/database\/[a-f0-9-]{36}\/query$/.test(path)&&Object.keys(body||{}).length===1&&sqls.has(body.sql))return;
  if(mode==="apply"&&method==="PUT"&&path===wp&&body instanceof FormData)return;
 }
 if(service==="gh"){
  if(method==="GET"&&body===undefined&&path==="/git/ref/heads/main")return;
  if(mode==="apply"&&method==="POST"&&path==="/git/refs"&&body?.ref==="refs/tags/poppoo-mail-pilot-activation-attempt"&&body.sha===PIN&&Object.keys(body).length===2)return;
 }
 throw Error("PILOT_API_DENIED");
}
async function run(){
 const [mode,paused]=process.argv.slice(2),env=process.env;
 validatePilotInvocation(env,mode,paused);
 const main=env.GITHUB_SHA,candidate=env.PILOT_RUNNER_SHA;
 demand(SHA.test(main||"")&&SHA.test(candidate||"")&&git("rev-parse","HEAD")===candidate&&git("merge-base",PIN,candidate)===PIN&&!git("status","--porcelain","--untracked-files=no"),"PILOT_CHECKOUT_INVALID");
 demand(git("merge-base",PIN,main)===PIN&&git("diff","--name-status",PIN,main)==="A\t"+WORKFLOW,"PILOT_WORKFLOW_BOOTSTRAP_INVALID");
 const history=git("rev-list","--parents",PIN+".."+main).split("\n");
 demand(history.length>=1&&history.length<=10&&history.every((line,i)=>{const [sha,parent,...extra]=line.split(" ");return !extra.length&&parent===(i+1<history.length?history[i+1].split(" ")[0]:PIN)&&git("diff","--name-only",parent,sha)===WORKFLOW;}),"PILOT_WORKFLOW_HISTORY_INVALID");
 const account=env.CLOUDFLARE_ACCOUNT_ID,ct=env.CLOUDFLARE_API_TOKEN,gt=env.RELEASE_GITHUB_TOKEN;
 demand(CFID.test(account||"")&&ct&&gt,"PILOT_CREDENTIALS_MISSING");
 const call=(service,path,o={})=>{assertPilotApi(mode,service,path,o.method,o.body);return service==="cf"?request("https://api.cloudflare.com/client/v4",ct,"/accounts/"+account+path,o):request("https://api.github.com",gt,"/repos/"+REPO+path,o);};
 const cf=(p,o)=>call("cf",p,o),gh=(p,o)=>call("gh",p,o),wp="/workers/scripts/"+WORKER;
 const readMain=async()=>(await gh("/git/ref/heads/main")).object.sha;
 demand(await readMain()===main,"PILOT_MAIN_MISMATCH");
 const settings=()=>cf(wp+"/settings"),old=await settings(),bindings=old.bindings;
 const policy=pilotBindingPlan(bindings,{verifyEnabled:mode==="plan"&&bindings.find(x=>x.name==="POPPOO_MAIL_PILOT_ACTIVATION_ENABLED")?.text==="true"});demand(policy.target===TARGET,"PILOT_TARGET_INVALID");
 const latest=pilotVersionReader(()=>Promise.all([cf(wp+"/versions"),cf(wp+"/deployments")]));
 const version=await latest();
 const readCron=async()=>{const c=(await cf(wp+"/schedules")).schedules;demand(Array.isArray(c)&&c.length>0&&c.every(x=>typeof x.cron==="string"),"PILOT_CRON_INVALID");return JSON.stringify(c.map(x=>x.cron).sort());};
 const cron=await readCron();
 const db=bindings.find(x=>x.name==="DB"&&x.type==="d1"),kv=bindings.find(x=>x.name==="MEDIA_KV"&&x.type==="kv_namespace");
 demand(UUID.test(db?.id||"")&&CFID.test(kv?.namespace_id||""),"PILOT_RESOURCE_INVALID");
 demand((await cf("/d1/database/"+db.id)).name===WORKER&&(await cf("/storage/kv/namespaces/"+kv.namespace_id)).id===kv.namespace_id,"PILOT_RESOURCE_MISMATCH");
 const rows=async sql=>{const r=await cf("/d1/database/"+db.id+"/query",{method:"POST",body:{sql}});demand(Array.isArray(r)&&r.length===1&&r[0].success===true,"PILOT_D1_READ_FAILED");return r[0].results;};
 const schema=baselineFromGit(PIN);demand(schema.version===103,"PILOT_SCHEMA_MISMATCH");
 const ledger=await verifyCodeOnlySchema({baseline:schema,rows});
 const verifyIntegrity=async()=>{await verifyCodeOnlySchema({baseline:schema,rows,expectedLedger:ledger});demand((await rows(targetSql))[0]?.n===1,"PILOT_PROOF_STATE_MISMATCH");};
 const modules=git("ls-tree","-r","--name-only",PIN,"portal-worker").split("\n").filter(p=>/^portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/.test(p));
 demand(modules.length===35&&modules.includes("portal-worker/index.js")&&/^\d{4}-\d{2}-\d{2}$/.test(old.compatibility_date||""),"PILOT_MODULES_INVALID");
 const metaKeys=["compatibility_date","compatibility_flags","usage_model","limits","placement","observability","logpush","tail_consumers","cache_options"];
 const canonical=v=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):Array.isArray(v)?v.map(canonical):v;
 const metaSnapshot=s=>JSON.stringify(metaKeys.map(k=>canonical(s[k]??null)));
 const readSettings=async()=>{const s=await settings();demand(metaSnapshot(s)===metaSnapshot(old),"PILOT_METADATA_CHANGED");return s.bindings;};
 const upload=async planned=>{const meta={main_module:"index.js",bindings:planned,compatibility_date:old.compatibility_date,compatibility_flags:old.compatibility_flags||[]};for(const k of metaKeys.slice(2))if(old[k]!=null)meta[k]=old[k];const form=multipart("metadata",meta);for(const p of modules){const n=p.split("/").pop();form.append(n,new Blob([source(PIN,p)],{type:"application/javascript+module"}),n);}console.log("PILOT_UPLOAD_START");await cf(wp,{method:"PUT",body:form});};
 const markAttempt=async()=>{const ref="refs/tags/poppoo-mail-pilot-activation-attempt";const r=await gh("/git/refs",{method:"POST",body:{ref,sha:PIN}});demand(r.ref===ref&&r.object?.sha===PIN,"PILOT_LOCK_UNCONFIRMED");console.log("PILOT_ATTEMPT_LOCKED");};
 const result=await executePilotConfiguration({mode,baseline:{bindings,version,cron,main,reviewedWorkflowMain:main},latest,readSettings,readCron,readMain,readHealth:health,verifyIntegrity,ensureIdle:()=>ensureNotBusy(rows),upload,markAttempt});
 console.log(result.status==="verified"?"PILOT_VERIFY_OK":result.status==="planned"?"PILOT_PLAN_OK":"PILOT_APPLY_OK");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("PILOT_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW");process.exitCode=1;});
