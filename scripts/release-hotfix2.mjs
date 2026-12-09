// HOTFIX 2 is code-only: never migrate, create KV, or modify settings.
import {openSync,closeSync,appendFileSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {request,health,poll,waitPublished,bindingList,bindingDigest,validateReleaseBindings,buildReleaseSchemas,loadMigrations,identifySchema,schemaSql,normalHealth,ensureNotBusy,multipart,source,git} from "./release-renewal.mjs";
const BASE="0d3def3c780463f3e3b3b5aa3ef6a48fa8790083",REPO="rinseishirasu/poppoo-official",WORKER="poppoo-member-portal",SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,CFID=/^[a-f0-9]{32}$/;
const allowed=new Set([".github/workflows/integrated-check.yml","assets/css/appearance.css","assets/js/pages.js","portal-worker/index.js","portal-worker/media-publication.mjs","portal-worker/cms-media.mjs","portal-worker/media-intake.mjs","portal-worker/tests/media_publication.mjs","portal-worker/tests/cms_media.mjs","portal-worker/tests/release_runner.mjs","portal-worker/tests/hotfix2_runner.mjs","scripts/check-renewal-browser.mjs","scripts/check-schedule-update.mjs","scripts/release-renewal.mjs","scripts/release-hotfix2.mjs","scripts/Release-Hotfix2.ps1","portal-worker/RENEWAL-RELEASE-RUNBOOK.md"]);
const demand=(c,e)=>{if(!c)throw Error(e)};
export function verifyDiff(files){demand(Array.isArray(files)&&files.length>0&&new Set(files.map(f=>f.filename)).size===files.length&&files.every(f=>allowed.has(f.filename)&&["added","modified"].includes(f.status)),"HOTFIX_SCOPE_UNEXPECTED");}
const controls=["PORTAL_MAINTENANCE","PORTAL_PUBLICATION_ENABLED","PORTAL_DISCORD_ENABLED","PORTAL_TEST_MODE","PORTAL_RECOVERY_ENABLED","PORTAL_PRODUCTION_ENABLED"];
export function controlSnapshot(bindings){return Object.fromEntries(controls.map(k=>{const b=bindings.find(x=>x.name===k);demand(b?.type==="plain_text"&&["true","false"].includes(b.text),"CONTROL_BINDING_MISSING");return [k,b.text]}));}
export function assertSettingsSame(before,after){demand(before.length===after.length&&bindingDigest(before)===bindingDigest(after)&&JSON.stringify(controlSnapshot(before))===JSON.stringify(controlSnapshot(after)),"HOTFIX_BINDINGS_CHANGED");}
async function run(){
 const [sha,mode,paused]=process.argv.slice(2);
 demand(SHA.test(sha||"")&&["--plan","--apply"].includes(mode)&&(mode==="--plan"||paused==="--writers-paused"),"HOTFIX_USAGE");
 demand(Number(process.versions.node.split(".")[0])>=22&&git("rev-parse","HEAD")===sha&&!git("status","--porcelain","--untracked-files=no"),"CHECKOUT_INVALID");
 const account=process.env.CLOUDFLARE_ACCOUNT_ID,ct=process.env.CLOUDFLARE_API_TOKEN,gt=process.env.GH_TOKEN||process.env.GITHUB_TOKEN;
 demand(CFID.test(account||"")&&ct&&gt,"LOCAL_CREDENTIALS_REQUIRED");
 const cf=(p,o)=>request("https://api.cloudflare.com/client/v4",ct,"/accounts/"+account+p,o),gh=(p,o)=>request("https://api.github.com",gt,"/repos/"+REPO+p,o),wp="/workers/scripts/"+WORKER;
 const settings=()=>cf(wp+"/settings",{label:"WORKER_SETTINGS"}),main=async()=>(await gh("/git/ref/heads/main",{label:"MAIN_REF"})).object.sha;
 const latest=async()=>{const [v,d]=await Promise.all([cf(wp+"/versions",{label:"WORKER_VERSIONS"}),cf(wp+"/deployments",{label:"WORKER_DEPLOYMENTS"})]);const a=d.deployments?.[0]?.versions;demand(a?.length===1&&a[0].percentage===100&&a[0].version_id===v.items?.[0]?.id&&UUID.test(a[0].version_id),"WORKER_VERSION_UNCERTAIN");return a[0].version_id;};
 const runs=await gh("/actions/workflows/integrated-check.yml/runs?head_sha="+sha+"&event=push",{label:"CI_RUNS"});
 const ci=runs.workflow_runs?.find(r=>r.head_sha===sha&&r.head_branch==="development/renewal-hotfix2"&&r.status==="completed"&&r.conclusion==="success");demand(ci,"HOTFIX_CI_NOT_GREEN");
 const jobs=(await gh("/actions/runs/"+ci.id+"/jobs",{label:"CI_JOBS"})).jobs;
 demand(["test","public-browser"].every(n=>jobs.some(j=>j.name===n&&j.conclusion==="success")),"HOTFIX_CI_JOBS_NOT_GREEN");
 demand(await main()===BASE,"HOTFIX_MAIN_CHANGED");
 const cmp=await gh("/compare/"+BASE+"..."+sha,{label:"HOTFIX_COMPARE"});demand(cmp.behind_by===0&&cmp.merge_base_commit?.sha===BASE&&cmp.ahead_by>0,"HOTFIX_ANCESTRY");verifyDiff(cmp.files);
 demand(!git("diff","--name-only",BASE,sha,"portal-worker/migrations","portal-worker/install-v1.sql"),"HOTFIX_DB_CHANGE_FORBIDDEN");
 const old=await settings(),b=old.bindings,version=await latest(),h=await health();
 const normal=controlSnapshot(b);demand(normal.PORTAL_MAINTENANCE==="false"&&normal.PORTAL_PRODUCTION_ENABLED==="true"&&normal.PORTAL_PUBLICATION_ENABLED==="true"&&normal.PORTAL_TEST_MODE==="false"&&normal.PORTAL_RECOVERY_ENABLED==="false"&&normalHealth(h,normal)&&h.hotfixRevision==="renewal-hotfix1","HOTFIX_BASE_HEALTH");
 demand(b.some(x=>x.name==="PASSWORD_PEPPER"&&x.type==="secret_text")&&b.some(x=>x.name==="GITHUB_PUBLISH_TOKEN"&&x.type==="secret_text"),"HOTFIX_SECRETS_MISSING");
 const db=b.find(x=>x.name==="DB"&&x.type==="d1"),kv=b.find(x=>x.name==="MEDIA_KV"&&x.type==="kv_namespace");
 demand(UUID.test(db?.id||"")&&CFID.test(kv?.namespace_id||""),"HOTFIX_BINDINGS_MISSING");
 demand((await cf("/d1/database/"+db.id,{label:"DB_ID"})).name===WORKER&&(await cf("/storage/kv/namespaces/"+kv.namespace_id,{label:"KV_ID"})).id===kv.namespace_id,"HOTFIX_TARGET_MISMATCH");
 const rows=async sql=>{const r=await cf("/d1/database/"+db.id+"/query",{method:"POST",body:{sql},label:"D1_READ"});demand(Array.isArray(r)&&r.length&&r.every(x=>x.success===true),"D1_READ_FAILED");return r[0].results;};
 const schemas=buildReleaseSchemas(source(sha,"portal-worker/install-v1.sql"),loadMigrations(sha));
 const integrity=async()=>{demand(identifySchema(schemas,await rows(schemaSql))===96&&(await rows("PRAGMA foreign_key_check")).length===0&&(await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===1,"HOTFIX_DB_NOT_READY");};
 await integrity();await ensureNotBusy(rows);
 const cron=async()=>{const x=(await cf(wp+"/schedules",{label:"CRON_READ"})).schedules;demand(Array.isArray(x)&&x.length>0&&x.every(c=>typeof c.cron==="string"),"HOTFIX_CRON_MISSING");return JSON.stringify(x.map(c=>c.cron).sort())};
 const oldCron=await cron(),planned=bindingList(b);validateReleaseBindings(b,planned);
 const modules=git("ls-tree","-r","--name-only",sha,"portal-worker").split("\n").filter(p=>/^portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/.test(p));demand(modules.length>=20&&modules.includes("portal-worker/index.js"),"HOTFIX_MODULES_INCOMPLETE");
 demand(source(sha,"portal-worker/index.js").includes('hotfixRevision:"renewal-hotfix2"')&&/^\d{4}-\d{2}-\d{2}$/.test(old.compatibility_date||""),"HOTFIX_METADATA_INVALID");
 const meta={main_module:"index.js",bindings:planned,compatibility_date:old.compatibility_date,compatibility_flags:old.compatibility_flags||[]};
 for(const k of ["usage_model","limits","placement","observability","logpush","tail_consumers","cache_options"])if(old[k]!==undefined&&old[k]!==null)meta[k]=old[k];
 const form=multipart("metadata",meta);for(const p of modules){const n=p.split("/").pop();form.append(n,new Blob([source(sha,p)],{type:"application/javascript+module"}),n);}
 const journal=join(tmpdir(),"poppoo-hotfix2-"+sha+".jsonl");demand(!existsSync(journal),"HOTFIX_PRIOR_ATTEMPT_REVIEW");
 console.log("HOTFIX_PRECHECK_OK",JSON.stringify({commit:sha,ci:ci.run_number,modules:modules.length,migrations:0,settingsWrites:0}));
 if(mode==="--plan")return;
 demand(await main()===BASE&&await latest()===version,"HOTFIX_CONCURRENT_CHANGE");assertSettingsSame(b,(await settings()).bindings);await ensureNotBusy(rows);
 const fd=openSync(journal,"wx");closeSync(fd);
 const log=(step,detail={})=>{appendFileSync(journal,JSON.stringify({at:new Date().toISOString(),step,...detail})+"\n");console.log(step);};
 log("HOTFIX_WORKER_UPLOAD_START",{oldVersion:version});
 await cf(wp,{method:"PUT",body:form,label:"HOTFIX_WORKER_UPLOAD"});
 const deployed=await latest();demand(deployed!==version,"HOTFIX_VERSION_NOT_CHANGED");assertSettingsSame(b,(await settings()).bindings);demand(await cron()===oldCron,"HOTFIX_CRON_CHANGED");
 await poll(async()=>{const n=await health();return normalHealth(n,normal)&&n.hotfixRevision==="renewal-hotfix2"},"HOTFIX_HEALTH_FAILED");log("HOTFIX_WORKER_HEALTH_OK",{version:deployed});
 demand(await main()===BASE&&await latest()===deployed,"HOTFIX_BEFORE_MAIN_CHANGED");
 log("HOTFIX_MAIN_FAST_FORWARD_START");const pushed=await gh("/git/refs/heads/main",{method:"PATCH",body:{sha,force:false},label:"HOTFIX_MAIN"});demand(pushed.object?.sha===sha,"HOTFIX_MAIN_UNCONFIRMED");
 const published=await waitPublished(gh,main,sha);log("HOTFIX_PAGES_DEPLOYED",published);
 assertSettingsSame(b,(await settings()).bindings);await integrity();demand(await cron()===oldCron&&await latest()===deployed&&await main()===published.head,"HOTFIX_FINAL_STATE_CHANGED");
 const final=await health();demand(normalHealth(final,normal)&&final.hotfixRevision==="renewal-hotfix2","HOTFIX_FINAL_HEALTH_FAILED");
 log("HOTFIX_SUCCESS");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("HOTFIX_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});
