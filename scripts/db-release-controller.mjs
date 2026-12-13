// Phase 4-A: trusted-controller preparation and integrated execution.
// No CLI, secrets, or live workflow here. Candidate files are read, never imported.
import {git,source} from "./release-renewal.mjs";
import {restartScope} from "./db-release-restart.mjs";
import {revision} from "./release-automation.mjs";
import {inventory,pendingMigrations,planFromGit} from "./db-release-plan.mjs";
import {executeMigrations} from "./db-release-execute.mjs";
const SHA=/^[a-f0-9]{40}$/;
const demand=(v,c)=>{if(!v)throw Error(c)};
const migration=/^portal-worker\/migrations\/\d{4}_[a-z0-9]+(?:_[a-z0-9]+)*\.sql$/;
const modulePath=/^portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/;
export function assertCandidateScope(files){
 demand(Array.isArray(files)&&files.length>=2&&files.length<=100&&new Set(files.map(x=>x.path)).size===files.length,"DB_RELEASE_SCOPE_INVALID");
 demand(files.some(x=>x.path==="portal-worker/index.js"&&x.status==="M")&&files.some(x=>migration.test(x.path)&&x.status==="A"),"DB_RELEASE_SCOPE_MISSING");
 for(const x of files){
  demand(x.mode==="100644"&&["A","M"].includes(x.status),"DB_RELEASE_FILE_MODE_OR_STATUS");
  demand((migration.test(x.path)&&x.status==="A")||modulePath.test(x.path)||/^portal-worker\/tests\/[A-Za-z0-9_-]+\.(?:mjs|py)$/.test(x.path)||x.path==="portal-worker/RENEWAL-RELEASE-RUNBOOK.md","DB_RELEASE_SCOPE_FORBIDDEN");
 }
}
// Explicit immutable blob pins for the domain/mail planning exception only.
// Default candidate scope and all apply calls remain unchanged.
const domainMailPlanPins=Object.freeze({
  ".github/workflows/integrated-check.yml": {
    "status": "M",
    "sha": "afa4931aa62df2c236cbdf5812ade72675ffa0e5"
  },
  ".github/workflows/pages.yml": {
    "status": "M",
    "sha": "6a52ecfa66a332ba14f3b504763c71d445456662"
  },
  "docs/domain-mail-cutover.md": {
    "status": "A",
    "sha": "7dc123ac4bb95de51d522f0e0578c7ba4d294856"
  },
  "scripts/prepare-custom-domain.py": {
    "status": "A",
    "sha": "3a4db8c54fc6e7b8feaa44a3c5f7d8f590250166"
  }
});
export function assertDomainMailPlanScope(files){
 const extras=files.filter(f=>Object.hasOwn(domainMailPlanPins,f.path));
 demand(extras.length===Object.keys(domainMailPlanPins).length,"DB_DOMAIN_PLAN_SCOPE_MISSING");
 for(const f of extras){
  const pin=domainMailPlanPins[f.path];
  demand(f.mode==="100644"&&f.status===pin.status&&f.sha===pin.sha,"DB_DOMAIN_PLAN_BLOB_CHANGED");
 }
 assertCandidateScope(files.filter(f=>!Object.hasOwn(domainMailPlanPins,f.path)));
 demand(files.length<=100&&new Set(files.map(f=>f.path)).size===files.length,"DB_DOMAIN_PLAN_SCOPE_INVALID");
}
// The independently green, production-planned application delta is immutable.
export const domainMailFrozenBase="22ad63bc41923a74fbe67227b9a302240b7d88a1";
export const domainMailFrozenCandidate="dcf7fc45efaaf0111b8592c8171957b7409aaf25";
const certificationPaths=new Set(["scripts/db-release-controller.mjs","scripts/db-release-runner.mjs",".github/workflows/production-db-release.yml","portal-worker/tests/db_release_controller.mjs","portal-worker/tests/db_release_runner.mjs",".github/workflows/domain-mail-plan-rehearsal.yml"]);
export function assertFrozenDomainMailDelta(base,candidate){
 demand(git("merge-base",domainMailFrozenBase,base)===domainMailFrozenBase,"DB_DOMAIN_CERT_BASE_ANCESTRY");
 const changed=git("diff","--name-only","--no-renames",domainMailFrozenBase,base).split("\n").filter(Boolean);
 demand(changed.every(p=>certificationPaths.has(p)),"DB_DOMAIN_CERT_BASE_DRIFT");
 const raw=(a,b)=>git("diff","--raw","--no-abbrev","--no-renames",a,b);
 demand(raw(base,candidate)===raw(domainMailFrozenBase,domainMailFrozenCandidate),"DB_DOMAIN_CERT_DELTA_CHANGED");
}
// Separate 0103 -> 0104 certification; old 0103 exception is unchanged.
export const mailGeneralFrozenBase="80af2f8f53f5ee7c81880fc488d42be2f7418045";
export const mailGeneralFrozenCandidate="80ff0c8187b8bc8992f57669726291d8540e1203";
const mailGeneralCertificationPaths=new Set(["scripts/db-release-controller.mjs","scripts/db-release-runner.mjs",".github/workflows/production-db-release.yml","portal-worker/tests/db_release_controller.mjs","portal-worker/tests/db_release_runner.mjs",".github/workflows/mail-general-release-rehearsal.yml","scripts/mail-general-preflight.mjs","portal-worker/tests/mail_general_preflight.mjs",".github/workflows/mail-general-preflight.yml","scripts/db-release-adapter.mjs","portal-worker/tests/db_release_adapter.mjs","scripts/db-release-control.mjs","portal-worker/tests/db_release_control.mjs","docs/DR11-run-25-incident.md","scripts/db-release-fifth.mjs","portal-worker/tests/db_release_fifth.mjs"]);
// DR15-A5: exactly the reviewed public-data snapshot already on main.
export const mailGeneralPublicBase="9ac5176b31313470b4e0b35590b37745920f7a15";
const mailGeneralPublicPins=Object.freeze({
 "data/schedule.json":"11e5aa6fbacf09ed98b4005b5282e5960c595449",
 "data/talents.json":"0e092dadbcdfddd0c5058e2442d1b6f713003dec",
 "share-member-rinon.html":"f0b0551937d273f676f3955848975ade534207e8",
 "sitemap.xml":"a8d285c8d60f61a0a6943321dddf8737dc6c9705"
});
export function assertFrozenMailGeneralDelta(base,candidate,readGit=git){
 demand(readGit("merge-base",mailGeneralFrozenBase,base)===mailGeneralFrozenBase,"DB_MAIL_GENERAL_BASE_ANCESTRY");
 const changed=readGit("diff","--name-only","--no-renames",mailGeneralFrozenBase,base).split("\n").filter(Boolean);
 demand(changed.every(p=>mailGeneralCertificationPaths.has(p)||Object.hasOwn(mailGeneralPublicPins,p)),"DB_MAIL_GENERAL_BASE_DRIFT");
 const publicChanges=changed.filter(p=>Object.hasOwn(mailGeneralPublicPins,p));
 if(publicChanges.length){
  demand(publicChanges.length===Object.keys(mailGeneralPublicPins).length&&readGit("merge-base",mailGeneralPublicBase,base)===mailGeneralPublicBase,"DB_MAIL_GENERAL_PUBLIC_BASE");
  for(const [p,sha] of Object.entries(mailGeneralPublicPins)){
   const expected="100644 blob "+sha+"\t"+p;
   demand(readGit("ls-tree",base,"--",p)===expected&&readGit("ls-tree",candidate,"--",p)===expected,"DB_MAIL_GENERAL_PUBLIC_BLOB_DRIFT");
  }
 }
 const raw=(a,b)=>readGit("diff","--raw","--no-abbrev","--no-renames",a,b);
 demand(raw(base,candidate)===raw(mailGeneralFrozenBase,mailGeneralFrozenCandidate),"DB_MAIL_GENERAL_DELTA_CHANGED");
}
export function prepareDbRelease(base,candidate,{domainMailPlanOnly=false,domainMailApplyProfile=false,mailGeneral0104=false}={}){
 demand(Number(domainMailPlanOnly)+Number(domainMailApplyProfile)+Number(mailGeneral0104)<=1,"DB_DOMAIN_PROFILE_CONFLICT");
 demand(SHA.test(base||"")&&SHA.test(candidate||"")&&base!==candidate&&git("merge-base",base,candidate)===base,"DB_RELEASE_ANCESTRY");
 const mode=p=>git("ls-tree",candidate,"--",p).split(" ")[0];
 const files=git("diff","--name-status","--no-renames",base,candidate).split("\n").map(line=>{const [status,path,...rest]=line.split("\t");demand(!rest.length&&path,"DB_RELEASE_DIFF");return {status,path,mode:mode(path),sha:git("ls-tree",candidate,"--",path).split(/\s+/)[2]};});
 const restart=(domainMailApplyProfile||domainMailPlanOnly)&&restartScope(base,candidate);
 if(mailGeneral0104){assertFrozenMailGeneralDelta(base,candidate);const extras=new Set([".github/workflows/integrated-check.yml","docs/mail-general-release.md","docs/poppoo-mail-member-guide.md","scripts/mail-general-inventory.mjs"]);assertCandidateScope(files.filter(f=>!extras.has(f.path)));demand(files.length===22&&files.filter(f=>extras.has(f.path)).length===4,"DB_MAIL_GENERAL_SCOPE");}else if(domainMailApplyProfile){if(!restart)assertFrozenDomainMailDelta(base,candidate);assertDomainMailPlanScope(files);}else if(domainMailPlanOnly)assertDomainMailPlanScope(files);else assertCandidateScope(files);
 const oldIndex=source(base,"portal-worker/index.js"),index=source(candidate,"portal-worker/index.js"),oldRev=revision(oldIndex),newRev=revision(index);
 demand(newRev>oldRev&&oldIndex.includes("dbReleaseTrackingVersion:1")&&index.includes("dbReleaseTrackingVersion:1")&&oldIndex.includes("dbReleaseTrack(env,")&&index.includes("dbReleaseTrack(env,")&&oldIndex.includes("dbReleaseGateVersion:1")&&index.includes("dbReleaseGateVersion:1")&&index.includes("if(dbGate&&!dbReleaseHealthRequest(request))")&&index.includes("if(dbReleaseGateActive(env))return;"),"DB_RELEASE_GATE_OR_REVISION");
 const load=sha=>inventory(git("ls-tree","-r","--name-only",sha,"portal-worker/migrations").split("\n"),p=>source(sha,p));
 const history=load(base),migrations=pendingMigrations(history,load(candidate)),plan=planFromGit(base,candidate);
 if(domainMailPlanOnly||domainMailApplyProfile)demand(plan.baselineVersion===96&&plan.targetVersion===103,"DB_DOMAIN_PLAN_VERSION");
 if(mailGeneral0104)demand(plan.baselineVersion===103&&plan.targetVersion===104&&migrations.length===1&&migrations[0].name==="0104_mail_route_attestations.sql"&&oldRev===21&&newRev===22,"DB_MAIL_GENERAL_VERSION");
 const modules=git("ls-tree","-r","--name-only",candidate,"portal-worker").split("\n").filter(p=>modulePath.test(p)).map(path=>{demand(mode(path)==="100644","DB_RELEASE_MODULE_MODE");return {path,content:source(candidate,path)};});
 demand(modules.length>=20&&modules.length<=100&&modules.some(m=>m.path==="portal-worker/index.js"),"DB_RELEASE_MODULES");
 if(restart)demand(oldRev===13&&newRev===14&&migrations.length===7,"DB_RESTART_REVISION");
 return {restart,plan,history,migrations,modules,branch:"development/db-release-"+String(plan.targetVersion).padStart(4,"0"),baseRevision:"renewal-hotfix"+oldRev,targetRevision:"renewal-hotfix"+newRev,files};
}
// The adapter must be constructed from independently verified CI and exact git blobs.
// Keep maintenance held through DB, Worker and confirmed Pages; never auto-retry.
export async function executeIntegratedRelease({mode,enabled,paused,prepared,ledger,database,io}){
 demand(["plan","apply"].includes(mode),"DB_INTEGRATED_MODE");
 const {plan,migrations}=prepared;
 const args={mode,enabled,paused,plan,migrations,ledger,database,io};
 if(mode==="plan"){
  const r=await executeMigrations(args);
  await io.assertState({phase:"normal",schema:plan.baselineSchemaSha256,ledger,version:plan.baselineVersion});
  await io.assertStrictGateDeployed();await io.assertIdle();
  return {...r,workerWrites:0,pagesWrites:0};
 }
 demand(enabled===true&&paused===true,"DB_INTEGRATED_NOT_ENABLED");
 const r=await executeMigrations(args);
 demand(r.status==="migrated-maintenance-held"&&r.target===plan.targetVersion,"DB_INTEGRATED_MIGRATIONS_UNCONFIRMED");
 try{
  await io.assertMaintenance();await io.assertIntegrity();await io.assertIdle();
  io.log("DB_RELEASE_WORKER_UPLOAD_START");
  await io.uploadCandidateWorker();
  await io.assertCandidateMaintenance();
  io.log("DB_RELEASE_WORKER_HEALTH_OK");
  await io.assertIntegrity();await io.assertIdle();
  io.log("DB_RELEASE_MAIN_FAST_FORWARD_START");
  await io.publishCandidateMain();
  const published=await io.waitCandidatePages();
  demand(published?.head===plan.candidate&&Number.isSafeInteger(published.runId)&&published.runId>0,"DB_INTEGRATED_PAGES_UNCONFIRMED");
  io.log("DB_RELEASE_PAGES_DEPLOYED",{runId:published.runId});
  await io.assertCandidateMaintenance();await io.assertIntegrity();await io.assertIdle();
  io.log("DB_RELEASE_MAINTENANCE_EXIT_START");
  await io.exitMaintenance();
  await io.assertFinalHealth();
  io.log("DB_INTEGRATED_RELEASE_SUCCESS");
  return {status:"applied",target:plan.targetVersion,pagesRunId:published.runId};
 }catch(e){
  // After exit has started, maintenance state may be uncertain; never claim it is held.
  io.log("DB_INTEGRATED_STOP_REVIEW_REQUIRED");throw e;
 }
}
