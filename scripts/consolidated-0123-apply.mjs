// Fixed application manifest. Never execute code from the candidate in the release job.
import {isDeepStrictEqual as same} from "node:util";
import {git,source} from "./release-renewal.mjs";
import {applicationScope,rehearseScope} from "./consolidated-0123-scope.mjs";
import {inventory,planFromGit} from "./db-release-plan.mjs";
import {approvedBatches} from "./db-release-execute.mjs";
import {executeIntegratedRelease} from "./db-release-controller.mjs";

export const B="b52a92584c30c2f568e1416ddc0fbb9fcd0fb8e7";
export const R="a710fa0dbe4628a594d0c034181bf27b79c1a663";
export const workflow=".github/workflows/production-consolidated-0123.yml";
export const require97=(ok,code)=>{if(!ok)throw Error("C97_"+code)};
export const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
export const numeric=x=>typeof x==="string"&&/^[1-9]\d*$/.test(x)&&Number.isSafeInteger(Number(x));

export function checkOverlay(base,candidate,runner,read=git){
 require97([base,candidate,runner].every(sha)&&base!==B&&candidate!==R,"OVERLAY_REFS");
 const parents=x=>read("show","-s","--format=%P",x);
 const raw=(a,b)=>read("diff","--raw","--no-abbrev","--no-renames",a,b);
 require97(parents(base)===B&&parents(candidate)===R+" "+base,"OVERLAY_PARENTS");
 require97(read("diff","--name-status","--no-renames",B,base)==="A\t"+workflow&&
  raw(B,base)===raw(R,candidate)&&raw(B,R)===raw(base,candidate),"OVERLAY_DIFF");
 const yaml=read("show",base+":"+workflow);
 require97(yaml.includes("RUNNER_SHA: "+runner)&&yaml.includes("ref: "+runner),"RUNNER_PIN");
}

export function prepare97(base,candidate,runner){
 if(runner!==undefined)checkOverlay(base,candidate,runner);
 else require97(base===B&&candidate===R,"OFFLINE_REFS");
 const scope=applicationScope(B,R),baseline=rehearseScope(scope);
 const plan={...planFromGit(B,R),base,candidate};
 const all=inventory(git("ls-tree","-r","--name-only",R,"portal-worker/migrations").split("\n"),p=>source(R,p));
 const history=all.slice(0,113),migrations=all.slice(113);
 const modules=git("ls-tree","-r","--name-only",R,"portal-worker").split("\n")
  .filter(p=>/^portal-worker\/(index\.js|[a-z0-9-]+\.mjs)$/.test(p)).map(path=>({path,content:source(R,path)}));
 const batches=approvedBatches(plan,migrations,"absent");
 require97(scope.files.length===97&&modules.length===89&&plan.baselineVersion===113&&plan.targetVersion===123&&
  batches.length===10&&batches.reduce((n,b)=>n+b.body.batch.length,0)===35,"INVENTORY");
 return {...scope,plan,history,migrations,modules,baseline,baseRevision:"renewal-hotfix27",targetRevision:"renewal-hotfix29"};
}

export function verifyPlan(p,prepared,proof){
 const {base,candidate}=prepared.plan;
 require97(p.base===base&&p.candidate===candidate&&p.files===97&&p.modules===89&&p.migrations===10&&
  p.schemaVersion===113&&p.targetVersion===123&&p.ledger==="absent"&&p.retained===8&&p.bookmarkAvailable===true&&
  p.liveWrites===0&&p.workerWrites===0&&p.pagesWrites===0&&p.applyAuthorized===false&&
  [p.run,p.attempt,p.ci].every(n=>Number.isSafeInteger(n)&&n>0)&&
  Math.abs(Date.now()-Date.parse(p.checkedAt))<300000,"PLAN");
 const ci={ci:p.ci,run:p.run,attempt:p.attempt};
 require97(!proof||same(ci,proof),"CI_DRIFT");
 return ci;
}

export async function apply97({prepared,database,io,plan,certify,verifyPages,authorize}){
 const ci=verifyPlan(plan,prepared);
 const check=async()=>require97(same(ci,await certify()),"CI_DRIFT");
 return executeIntegratedRelease({prepared,mode:"apply",enabled:true,paused:true,database,ledger:"absent",io:{
  ...io,
  acquireLock:async x=>{
   await authorize(ci);
   await check();
   verifyPlan(plan,prepared,ci);
   return io.acquireLock(x);
  },
  publishCandidateMain:async()=>{await check();return io.publishCandidateMain()},
  exitMaintenance:async()=>{
   await verifyPages();
   await io.assertCandidateMaintenance();
   await io.assertIntegrity();
   await io.assertIdle();
   return io.exitMaintenance();
  }
 }});
}

export async function verifyAssets(readText,readSource=source){
 const js="assets/js/pages.js",css="assets/css/appearance.css";
 const html=await readText("/");
 const version=html.match(/assets\/js\/pages\.js\?v=([a-f0-9]{24})/);
 require97(version,"PAGES_STAMP");
 for(const path of [js,css]){
  const body=await readText("/"+path+"?v="+version[1]);
  const expected=readSource(R,path).replace('import("./streaming.mjs")','import("./streaming.mjs?v='+version[1]+'")');
  require97(body.trimEnd()===expected.trimEnd(),"PAGES_CONTENT");
 }
}
