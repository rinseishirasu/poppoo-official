// Read-only verification of interrupted HOTFIX 2.
import {readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {request,health,bindingList,validateReleaseBindings,buildReleaseSchemas,loadMigrations,identifySchema,schemaSql,normalHealth,source,git,successfulMainRun,deployJobSucceeded} from "./release-renewal.mjs";
import {controlSnapshot,assertSettingsSame} from "./release-hotfix2.mjs";
const RELEASE="ca6fa0c2cd48ba71265629fbbad91015ecb85eea",REPO="rinseishirasu/poppoo-official",WORKER="poppoo-member-portal",UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,SHA=/^[a-f0-9]{40}$/,CFID=/^[a-f0-9]{32}$/;
const demand=(ok,msg)=>{if(!ok)throw Error(msg)};
export function verifyJournal(entries){
 const steps=entries.map(x=>x.step),prefix=["HOTFIX_WORKER_UPLOAD_START","HOTFIX_WORKER_HEALTH_OK","HOTFIX_MAIN_FAST_FORWARD_START"];
 demand(JSON.stringify(steps.slice(0,3))===JSON.stringify(prefix)&&steps.length>=3&&steps.length<=5&&steps.slice(3).every((s,i)=>s===["HOTFIX_PAGES_DEPLOYED","HOTFIX_SUCCESS"][i]),"JOURNAL_STAGE_UNSAFE");
 const version=entries[1].version;demand(UUID.test(version||"")&&UUID.test(entries[0].oldVersion||"")&&version!==entries[0].oldVersion,"JOURNAL_VERSION_INVALID");return version;
}
export function verifiedAncestry(sha,head,c){return SHA.test(head)&&c?.behind_by===0&&["ahead","identical"].includes(c.status)&&c.merge_base_commit?.sha===sha;}
async function run(){
 const account=process.env.CLOUDFLARE_ACCOUNT_ID,ct=process.env.CLOUDFLARE_API_TOKEN,gt=process.env.GH_TOKEN||process.env.GITHUB_TOKEN;
 demand(CFID.test(account||"")&&ct&&gt,"LOCAL_CREDENTIALS_REQUIRED");
 const cf=(p,o)=>request("https://api.cloudflare.com/client/v4",ct,"/accounts/"+account+p,o),gh=(p,o)=>request("https://api.github.com",gt,"/repos/"+REPO+p,o),wp="/workers/scripts/"+WORKER;
 const version=verifyJournal(readFileSync(join(tmpdir(),"poppoo-hotfix2-"+RELEASE+".jsonl"),"utf8").trim().split(/\r?\n/).map(JSON.parse));
 const main=async()=>(await gh("/git/ref/heads/main",{label:"MAIN_REF"})).object.sha;
 const head=await main(),cmp=await gh("/compare/"+RELEASE+"..."+head,{label:"ANCESTRY"});
 demand(verifiedAncestry(RELEASE,head,cmp),"RELEASE_NOT_ON_MAIN");
 demand(!git("diff","--name-only",RELEASE,head,"portal-worker/index.js",":(glob)portal-worker/*.mjs","portal-worker/migrations","portal-worker/install-v1.sql"),"CURRENT_WORKER_SOURCE_CHANGED");
 const pages=(await gh("/actions/workflows/426837622/runs?head_sha="+RELEASE+"&branch=main&event=push",{label:"PAGES_RUNS"})).workflow_runs?.find(r=>successfulMainRun(r,RELEASE,426837622,"Deploy static site to GitHub Pages"));
 demand(pages&&deployJobSucceeded((await gh("/actions/runs/"+pages.id+"/jobs",{label:"PAGES_JOBS"})).jobs),"ORIGINAL_PAGES_UNVERIFIED");
 const settings=async()=>(await cf(wp+"/settings",{label:"SETTINGS"})).bindings,bindings=await settings(),normal=controlSnapshot(bindings);
 demand(normal.PORTAL_PRODUCTION_ENABLED==="true"&&normal.PORTAL_PUBLICATION_ENABLED==="true"&&normal.PORTAL_MAINTENANCE==="false"&&normal.PORTAL_TEST_MODE==="false"&&normal.PORTAL_RECOVERY_ENABLED==="false","CONTROL_STATE_INVALID");
 validateReleaseBindings(bindings,bindingList(bindings));
 demand(bindings.some(b=>b.name==="PASSWORD_PEPPER"&&b.type==="secret_text")&&bindings.some(b=>b.name==="GITHUB_PUBLISH_TOKEN"&&b.type==="secret_text"),"SECRETS_MISSING");
 const db=bindings.find(x=>x.name==="DB"&&x.type==="d1"),kv=bindings.find(x=>x.name==="MEDIA_KV"&&x.type==="kv_namespace");
 demand(UUID.test(db?.id||"")&&CFID.test(kv?.namespace_id||""),"BINDINGS_MISSING");
 demand((await cf("/d1/database/"+db.id,{label:"DB_ID"})).name===WORKER&&(await cf("/storage/kv/namespaces/"+kv.namespace_id,{label:"KV_ID"})).id===kv.namespace_id,"TARGET_MISMATCH");
 const rows=async sql=>{const r=await cf("/d1/database/"+db.id+"/query",{method:"POST",body:{sql},label:"D1_READ"});demand(Array.isArray(r)&&r.length&&r.every(x=>x.success===true),"D1_READ_FAILED");return r[0].results;};
 const schemas=buildReleaseSchemas(source(RELEASE,"portal-worker/install-v1.sql"),loadMigrations(RELEASE));
 demand(identifySchema(schemas,await rows(schemaSql))===96&&(await rows("PRAGMA foreign_key_check")).length===0&&(await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===1,"DB_INTEGRITY_FAILED");
 const cron=async()=>{const s=(await cf(wp+"/schedules",{label:"CRON"})).schedules;demand(Array.isArray(s)&&s.length>0&&s.every(x=>typeof x.cron==="string"),"CRON_MISSING");return JSON.stringify(s.map(x=>x.cron).sort())};
 const beforeCron=await cron();
 const deployed=async()=>{const d=await cf(wp+"/deployments",{label:"DEPLOYMENTS"}),v=d.deployments?.[0]?.versions;return v?.length===1&&v[0].percentage===100?v[0].version_id:null;};
 demand(await deployed()===version,"DEPLOYED_VERSION_MISMATCH");
 const h=await health();demand(normalHealth(h,normal)&&h.hotfixRevision==="renewal-hotfix2","HEALTH_FAILED");
 const counts=await rows("SELECT 'profile' AS kind,COUNT(*) AS n FROM media_publication_jobs WHERE state='pushing' UNION ALL SELECT 'cms',COUNT(*) FROM cms_media_jobs WHERE state='pushing'");
 assertSettingsSame(bindings,await settings());demand(await cron()===beforeCron&&await deployed()===version&&await main()===head,"STATE_CHANGED_DURING_READ");
 console.log("HOTFIX2_READ_ONLY_VERIFY_OK",JSON.stringify({release:RELEASE,main:head,pagesRun:pages.id,workerVersion:version,schema:96,foreignKeyViolations:0,cronCount:JSON.parse(beforeCron).length,pendingImageJobs:counts,baselineBindingAndCronEquality:"not-recorded-in-original-journal"}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("HOTFIX2_VERIFY_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});
