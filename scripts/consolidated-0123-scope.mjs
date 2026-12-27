// The reviewed application is a source of data only. The caller runs on the
// separately tested main commit. No candidate JS, workflows or shell are run.
import {createHash} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {git,source,schemaSql,signature} from "./release-renewal.mjs";
import {baselineFromGit} from "./db-release-inspect.mjs";
import {verifyRemoteCandidate} from "./db-release-runner.mjs";

export const original="f8102b05e796ac6b45bea055f460699042b4c901";
export const reviewed="c4074bf98981ef26609c6b6eaa57f2ee0662d882";
// The admin changes are already published. Only the five PLAN files may
// change on top of this exact main. Never publish an older data snapshot.
export const refreshFrom="76606e0c165e7364843707f397998c16328b97f9";
// The site branch still carries the PLAN files from before PLAN #9.
// Check its full application diff against that source base, then require
// byte-identical raw records on top of the latest PLAN-only main.
export const siteBase="57a6cc84b30429b9b17e8238d913152105f9333e";
export const priorRelease="391fe1474aee2b818e61d748010115c45c68ac89";
export const previousCandidate="8b9b57b5f98c0627ed210488b18cb36ff50b7dd4";
export const siteReviewed="214fdd1a9526aea5241e5c6b6e1900e799c246f0";
export const sitePaths=Object.freeze([
  "about.html",
  "assets/css/appearance.css",
  "assets/js/admin.js",
  "assets/js/contents.js",
  "assets/js/management.js",
  "assets/js/pages.js",
  "assets/js/search.js",
  "assets/js/site.js",
  "data/showcase.json",
  "docs/public-hp-catalog.md",
  "scripts/check-member-update.mjs",
  "scripts/check-public-rc2.mjs",
  "scripts/check-renewal-browser.mjs",
  "scripts/check-renewal-responsive.mjs",
  "talents.html"
]);
export const published=Object.freeze({
  "data/schedule.json": "a2a3c44386b8f6056ea86b4ece15e29d607d6c64",
  "data/talents.json": "6b085d3d50bd1be8a10d2f95f58ee9a3ccad858e",
  "share-member-bakkania.html": "ea399c26860688b2629a963992ab6c80dde1c92f",
  "share-member-hujinohana_momo.html": "5482fc98f835993caf00aead35e54b362e014c33",
  "sitemap.xml": "6011acb07fbbefb30800273775fe65c7019066c2"
});
export const branch="development/db-release-0123";
export const controls=[
 ".github/workflows/production-consolidated-plan.yml",
 "docs/consolidated-0123-plan.md",
 "scripts/check-consolidated-production-plan.mjs",
 "scripts/consolidated-0123-scope.mjs",
 "scripts/consolidated-production-plan.mjs"
];
const schema113="23747734c23846a69b38f51dd040949e48d9eff36bc5a21e660958fff7d7e182";
const schema123="15eeafb791d9a33eabf1744e10edb3daf1fa02d46fa8ea87526d7cf2616edbe3";
const hash=s=>createHash("sha256").update(s).digest("hex");
const valid=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const requireOk=(ok,code)=>{if(!ok)throw Error("C123_"+code)};
const raw=(read,a,b)=>read("diff","--raw","--no-abbrev","--no-renames",a,b);

export function checkPublished(ref,read=git){
 for(const [path,sha] of Object.entries(published)){
  requireOk(read("ls-tree",ref,"--",path)==="100644 blob "+sha+"\t"+path,"PUBLISHED_DATA");
 }
}
export function assertBootstrap(base,read=git){
 requireOk(valid(base)&&base!==refreshFrom&&read("show","-s","--format=%P",base)===refreshFrom,"BASE");
 const changed=raw(read,refreshFrom,base).split("\n").map(line=>{
  const row=/^:100644 100644 [a-f0-9]{40} [a-f0-9]{40} M\t(.+)$/.exec(line);
  requireOk(row,"CONTROL_MODE");return row[1];
 });
 requireOk(JSON.stringify(changed.sort())===JSON.stringify([...controls].sort()),"CONTROL_FILES");
 checkPublished(base,read);
}
// Compare raw Git records including both blob IDs, both modes, status and path.
// Neither an additional name nor a replacement under a reviewed name is allowed.
export function reviewedFiles(rows,app,site){
 const lines=rows.split("\n");
 const files=lines.map(line=>{
  const r=/^:(?:100644|000000) 100644 [a-f0-9]{40} ([a-f0-9]{40}) ([AM])\t([A-Za-z0-9_./-]+)$/.exec(line);
  requireOk(r,"FILE_MODE");return {path:r[3],status:r[2],sha:r[1]};
 });
 const names=new Set(files.map(f=>f.path));
 requireOk(files.length===97&&names.size===97&&sitePaths.length===15&&
  sitePaths.every(p=>names.has(p))&&new Set(sitePaths).size===15&&
  files.filter(f=>f.path.startsWith("portal-worker/")).length===67&&
  !files.some(f=>/membership[-_]consent/.test(f.path)),"SCOPE");
 const isSite=(_,i)=>sitePaths.includes(files[i].path);
 const core=lines.filter((line,i)=>!isSite(line,i));
 requireOk(core.length===82&&core.join("\n")===app,"APPLICATION_DRIFT");
 requireOk(lines.filter(isSite).join("\n")===site,"SITE_DRIFT");
 const data=files.filter(f=>f.path.startsWith("data/"));
 requireOk(data.length===1&&data[0].path==="data/showcase.json"&&data[0].status==="A"&&
  data[0].sha==="fe51488c7066f6687ef680d6bfaa4f7768ef205c","CATALOG");
 return files;
}
export function applicationScope(base,candidate,read=git){
 requireOk(valid(base)&&valid(candidate)&&base!==candidate,"REF_FORMAT");
 if(base===siteBase)requireOk(candidate===siteReviewed,"REVIEW");
 else {
  assertBootstrap(base,read);
  // Preserve the previous release head (fast-forward), the checked main
  // (HEAD^2 for the offline job), and the exact site revision in order.
  requireOk(read("show","-s","--format=%P",candidate)===priorRelease+" "+base+" "+siteReviewed,"PARENTS");
 }
 checkPublished(base,read);
 checkPublished(candidate,read);
 requireOk(read("merge-base",base,candidate)===base&&
  read("merge-base",previousCandidate,siteReviewed)===previousCandidate,"ANCESTRY");
 const rows=raw(read,base,candidate);
 requireOk(rows===raw(read,siteBase,siteReviewed),"APPLICATION_DRIFT");
 const files=reviewedFiles(rows,raw(read,original,reviewed),raw(read,previousCandidate,siteReviewed));
 const modules=read("ls-tree","-r",candidate,"portal-worker").split("\n")
  .filter(line=>/^100644 blob [a-f0-9]{40}\tportal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/.test(line));
 requireOk(modules.length===89,"MODULES");
 const migrations=files.filter(f=>f.path.startsWith("portal-worker/migrations/"));
 requireOk(migrations.length===10&&migrations.every((m,i)=>m.status==="A"&&
  m.path.startsWith("portal-worker/migrations/0"+(114+i)+(i<3?"_social_link_":"_security_"))),"MIGRATIONS");
 return {plan:{base,candidate,baselineVersion:113,targetVersion:123},files,branch,migrations};
}

// Recheck the exact pre-reviewed SQL in memory. Never send it to D1.
// The production reader needs the 0113 schema only, not a generic migration grant.
export function rehearseScope(scope){
 const {base,candidate}=scope.plan;
 const baseline=baselineFromGit(base);
 requireOk(baseline.version===113&&hash(baseline.schema)===schema113,"BASE_SCHEMA");
 const db=new DatabaseSync(":memory:",{allowExtension:false});
 try{
  db.exec(source(base,"portal-worker/install-v1.sql"));
  db.exec("PRAGMA foreign_keys=ON");
  for(const m of baseline.migrations)if(m.version>=10)db.exec(m.sql);
  const rows=()=>db.prepare(schemaSql).all();
  const before=rows();
  requireOk(hash(signature(before))===schema113,"REPLAY_BASE");
  for(const {path,sha} of scope.migrations){
   requireOk(git("rev-parse",reviewed+":"+path)===sha&&git("rev-parse",candidate+":"+path)===sha,"SQL_OBJECT");
   db.exec(source(reviewed,path));
   requireOk(!db.prepare("PRAGMA foreign_key_check").all().length,"REPLAY_INTEGRITY");
  }
  const after=rows();
  requireOk(after.length===before.length+35&&hash(signature(after))===schema123&&
    db.prepare("PRAGMA integrity_check").get().integrity_check==="ok","TARGET_SCHEMA");
  return baseline;
 }finally{db.close()}
}
export function requireGreen(run,jobs,candidate){
 requireOk(run?.head_sha===candidate&&run.head_branch===branch&&run.event==="push"&&
  run.workflow_id===440725654&&run.path===".github/workflows/integrated-check.yml"&&
  run.status==="completed"&&run.conclusion==="success"&&
  [run.id,run.run_number,run.run_attempt].every(n=>Number.isSafeInteger(n)&&n>0),"CI_RUN");
 for(const name of ["test","change-scope","mobile-media","chromium-media","public-browser-render","cache-build","public-browser"]){
  const same=jobs.filter(j=>j.name===name);
  requireOk(same.length===1&&same[0].run_id===run.id&&same[0].run_attempt===run.run_attempt&&
    same[0].status==="completed"&&same[0].conclusion==="success","CI_JOBS");
 }
}
export async function certify(gh,scope){
 let run;
 const {candidate}=scope.plan;
 const guarded=async(path,options)=>{
  const data=await gh(path,options);
  if(path==="/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push"){
   const matches=data.workflow_runs.filter(r=>r.head_sha===candidate&&r.head_branch===branch&&r.event==="push")
    .sort((a,b)=>b.run_number-a.run_number);
   run=matches[0];
   requireOk(run&&matches.filter(r=>r.run_number===run.run_number).length===1,"CI_MISSING");
   return {workflow_runs:[run]};
  }
  if(path.startsWith("/actions/runs/")){
   requireOk(run&&path==="/actions/runs/"+run.id+"/jobs","CI_ID");
   requireGreen(run,data.jobs,candidate);
  }
  return data;
 };
 const ci=await verifyRemoteCandidate(guarded,scope);
 requireOk(run&&ci===run.run_number,"CI_MISMATCH");
 return {ci,run:run.id,attempt:run.run_attempt};
}
