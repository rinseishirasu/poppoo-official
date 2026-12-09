// HOTFIX 3: static site only. No Worker, D1, KV or settings mutations.
import {existsSync,openSync,closeSync,appendFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {spawnSync} from "node:child_process";
import {request,git,health,waitPublished} from "./release-renewal.mjs";
const BASE="9a1718ed48a3619d711c489aad56187bef763712",REPO="rinseishirasu/poppoo-official",SHA=/^[a-f0-9]{40}$/;
const allowed=new Set([".github/workflows/integrated-check.yml","assets/css/appearance.css","portal-worker/RENEWAL-RELEASE-RUNBOOK.md","portal-worker/tests/hotfix2_verify.mjs","portal-worker/tests/release_runner.mjs","portal-worker/tests/hotfix3_runner.mjs","scripts/Verify-Hotfix2.ps1","scripts/verify-hotfix2.mjs","scripts/check-renewal-browser.mjs","scripts/release-renewal.mjs","scripts/release-hotfix3.mjs","scripts/Release-Hotfix3.ps1"]);
const demand=(c,e)=>{if(!c)throw Error(e)};
export function verifyStaticDiff(files){demand(Array.isArray(files)&&files.length>0&&new Set(files.map(f=>f.filename)).size===files.length&&files.every(f=>allowed.has(f.filename)&&["added","modified"].includes(f.status)),"STATIC_SCOPE_UNEXPECTED");}
async function run(){
 const [sha,mode,paused]=process.argv.slice(2);
 demand(SHA.test(sha||"")&&mode==="--apply"&&paused==="--writers-paused","STATIC_USAGE");
 demand(git("rev-parse","HEAD")===sha&&!git("status","--porcelain","--untracked-files=no"),"CHECKOUT_INVALID");
 const gt=process.env.GH_TOKEN||process.env.GITHUB_TOKEN;demand(gt,"GITHUB_TOKEN_REQUIRED");
 const gh=(p,o)=>request("https://api.github.com",gt,"/repos/"+REPO+p,o);
 const main=async()=>(await gh("/git/ref/heads/main",{label:"MAIN_REF"})).object.sha;
 const runs=await gh("/actions/workflows/integrated-check.yml/runs?head_sha="+sha+"&event=push",{label:"CI_RUNS"});
 const ci=runs.workflow_runs?.find(r=>r.head_sha===sha&&r.head_branch==="development/renewal-hotfix3"&&r.status==="completed"&&r.conclusion==="success");demand(ci,"STATIC_CI_NOT_GREEN");
 const jobs=(await gh("/actions/runs/"+ci.id+"/jobs",{label:"CI_JOBS"})).jobs;
 demand(["test","public-browser"].every(n=>jobs.some(j=>j.name===n&&j.conclusion==="success")),"STATIC_CI_JOBS_NOT_GREEN");
 demand(await main()===BASE,"STATIC_MAIN_CHANGED");
 const cmp=await gh("/compare/"+BASE+"..."+sha,{label:"COMPARE"});demand(cmp.behind_by===0&&cmp.merge_base_commit?.sha===BASE&&cmp.ahead_by>0,"STATIC_ANCESTRY");verifyStaticDiff(cmp.files);
 demand(!git("diff","--name-only",BASE,sha,"portal-worker/index.js",":(glob)portal-worker/*.mjs","portal-worker/migrations","portal-worker/install-v1.sql","data","assets/images"),"STATIC_WORKER_OR_DATA_CHANGE");
 const journal=join(tmpdir(),"poppoo-hotfix3-"+sha+".jsonl");demand(!existsSync(journal),"STATIC_PRIOR_ATTEMPT_REVIEW");
 // Complete the previously interrupted release's remaining read-only checks.
 const verify=spawnSync(process.execPath,["--experimental-sqlite","scripts/verify-hotfix2.mjs"],{stdio:"inherit"});demand(verify.status===0,"HOTFIX2_VERIFY_FAILED");
 demand(await main()===BASE,"STATIC_MAIN_CHANGED");
 const fd=openSync(journal,"wx");closeSync(fd);
 const log=(step,detail={})=>{appendFileSync(journal,JSON.stringify({at:new Date().toISOString(),step,...detail})+"\n");console.log(step);};
 log("HOTFIX3_MAIN_FAST_FORWARD_START",{commit:sha,base:BASE});
 const result=await gh("/git/refs/heads/main",{method:"PATCH",body:{sha,force:false},label:"STATIC_MAIN"});demand(result.object?.sha===sha,"STATIC_MAIN_UNCONFIRMED");
 const published=await waitPublished(gh,main,sha);log("HOTFIX3_PAGES_DEPLOYED",published);
 const h=await health();demand(h.ok===true&&h.hotfixRevision==="renewal-hotfix2"&&h.productionEnabled===true&&h.publicationEnabled===true&&h.maintenanceEnabled===false&&h.schemaReady===true,"STATIC_FINAL_HEALTH_FAILED");
 demand(await main()===published.head,"STATIC_FINAL_HEAD_CHANGED");
 log("HOTFIX3_SUCCESS");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("HOTFIX3_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});
