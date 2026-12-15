import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {failedRankAttempt as p,assertFailedRankEvidence,assertFailedRankReviewScope,compareFailedRankSnapshot} from "../../scripts/liver-rank-failed-attempt-review.mjs";
import {strictControls} from "../../scripts/db-release-execute.mjs";
import {bindingDigest} from "../../scripts/release-renewal.mjs";
const run={id:Number(p.runId),run_number:13,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure",path:".github/workflows/production-liver-rank-apply.yml"};
const job={id:p.jobId,name:"admission",status:"completed",conclusion:"failure",steps:[{name:"Rank production preflight or certified APPLY",conclusion:"failure"}]};
const lock={ref:p.ref,object:{type:"commit",sha:p.candidate}};
test("failed attempt evidence is exact and lock is never reused",()=>{
 assert.doesNotThrow(()=>assertFailedRankEvidence({run,job,lock}));
 assert.throws(()=>assertFailedRankEvidence({run:{...run,conclusion:"success"},job,lock}),/REVIEW_RUN/);
 assert.throws(()=>assertFailedRankEvidence({run,job,lock:{...lock,object:{...lock.object,sha:p.base}}}),/REVIEW_LOCK/);
});
const connection={database:"11111111-1111-4111-8111-111111111111",controlDatabase:"22222222-2222-4222-8222-222222222222"};
const normal={...strictControls,PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true"};
const extras=[{name:"DB",type:"d1",id:connection.database},{name:"RELEASE_CONTROL_DB",type:"d1",id:connection.controlDatabase},{name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]}];
const bind=c=>[...Object.entries(c).map(([name,text])=>({name,type:"plain_text",text})),...extras];
const modules=[{name:"index.js",content_type:"application/javascript+module",content_base64:"YQ=="}];
const version="33333333-3333-4333-8333-333333333333",cron={schedules:[{cron:"* * * * *"}]};
const record={runId:p.runId,base:p.base,candidate:p.candidate,database:connection.database,workerVersion:version,bindingDigest:bindingDigest(extras),cronDigest:createHash("sha256").update(JSON.stringify(["* * * * *"])).digest("hex"),controls:normal};
const h={ok:true,hotfixRevision:"renewal-hotfix25",schemaReady:true,featureConfigurationValid:true,dbReleaseGateVersion:1,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:false,dbReleaseGateActive:false,maintenanceEnabled:false,productionEnabled:true,publicationEnabled:true,discordEnabled:true};
test("stored strict does not imply active maintenance; exact original version must be active",()=>{
 const snapshot={version,cron,detail:{bindings:bind(normal),modules},legacy:{resources:{bindings:bind(normal)}},settings:{bindings:bind(strictControls)}};
 const input={record,snapshot,modules,connection,h};
 assert.deepEqual(compareFailedRankSnapshot(input),{originalVersionActive:true,activeBindingsMatch:true,cronMatch:true,storedNormal:false,storedStrict:true,storedDigestMatch:true,normalHealth:true});
 assert.throws(()=>compareFailedRankSnapshot({...input,snapshot:{...snapshot,version:"wrong"}}),/REVIEW_ACTIVE_VERSION/);
 assert.throws(()=>compareFailedRankSnapshot({...input,h:{...h,maintenanceEnabled:true}}),/REVIEW_HEALTH/);
 assert.throws(()=>compareFailedRankSnapshot({...input,snapshot:{...snapshot,detail:{...snapshot.detail,bindings:bind(strictControls)}}}),/REVIEW_ACTIVE_BINDINGS/);
});

test("exact scope includes e2e filename and rejects unrelated paths",()=>{
 assert.doesNotThrow(()=>assertFailedRankReviewScope([".github/workflows/production-liver-rank-recovery-review.yml","portal-worker/tests/liver_rank_connected_e2e.mjs","portal-worker/tests/liver_rank_failed_attempt_review.mjs","scripts/liver-rank-connected-apply.mjs","scripts/liver-rank-failed-attempt-review.mjs","scripts/liver-rank-worker-transition.mjs"]));
 assert.throws(()=>assertFailedRankReviewScope(["portal-worker/index.js"]),/REVIEW_BASE_SCOPE/);
 assert.throws(()=>assertFailedRankReviewScope(["scripts/liver-rank-unreviewed.mjs"]),/REVIEW_BASE_SCOPE/);
});
