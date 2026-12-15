import test from "node:test";
import assert from "node:assert/strict";
import {rankApply,assertRankApplyInvocation} from "../../scripts/liver-rank-production-apply.mjs";
const candidate="b".repeat(40);
const env={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:"a".repeat(40),GITHUB_WORKFLOW_REF:"rinseishirasu/poppoo-official/.github/workflows/production-liver-rank-apply.yml@refs/heads/main",DB_RELEASE_ENABLED:"true",RANK_APPLY_CONFIRMATION:"APPLY LIVER RANK 0113"};
test("valid invocation still cannot apply",()=>{assert.doesNotThrow(()=>assertRankApplyInvocation(env,candidate));assert.throws(()=>rankApply(env,candidate),/RANK_APPLY_NOT_CERTIFIED/);});
for(const key of Object.keys(env))test("reject invalid "+key,()=>assert.throws(()=>rankApply({...env,[key]:"invalid"},candidate),/RANK_(TRUSTED_MAIN_ONLY|SHA|APPLY_EXPLICIT_AUTHORIZATION)/));
test("reject invalid candidate",()=>assert.throws(()=>rankApply(env,"invalid"),/RANK_SHA/));
test("reject same candidate",()=>assert.throws(()=>rankApply(env,env.GITHUB_SHA),/RANK_SHA/));

test("parse exact timestamped PLAN receipt, reject missing, malformed or duplicate receipts",async()=>{
 const {parseRankPlanLog}=await import("../../scripts/liver-rank-production-apply.mjs");
 const receipt={base:env.GITHUB_SHA,candidate,liveWrites:0,applyAuthorized:false};
 const line="2026-12-15T11:10:26.6676530Z RANK_PRODUCTION_PLAN_OK "+JSON.stringify(receipt);
 assert.deepEqual(parseRankPlanLog("unrelated log\n"+line+"\n"),receipt);
 assert.throws(()=>parseRankPlanLog("no receipt"),/LOG_COUNT/);
 assert.throws(()=>parseRankPlanLog(line+"\n"+line),/LOG_COUNT/);
 assert.throws(()=>parseRankPlanLog("RANK_PRODUCTION_PLAN_OK {"),/LOG_JSON/);
});
test("admission rejects ref drift before log or migration access",async()=>{
 const {prepareRankApplyAdmission}=await import("../../scripts/liver-rank-production-apply.mjs");
 let logCalls=0;
 await assert.rejects(prepareRankApplyAdmission({e:env,candidate,read:async()=>({object:{sha:candidate}}),readJobLog:async()=>{logCalls++;}}),/REF_DRIFT/);
 assert.equal(logCalls,0);
});

test("GitHub evidence reads are scoped and signed log redirect carries no authorization",async()=>{
 const {createRankEvidenceReaders}=await import("../../scripts/liver-rank-production-apply.mjs");
 const calls=[];
 const fetchImpl=async(url,opts)=>{calls.push({url,opts});return url.startsWith("https://api.github.com/")&&url.endsWith("/logs")?new Response(null,{status:302,headers:{location:"https://productionresultssa.blob.core.windows.net/logs/job?sig=fixture"}}):url.includes(".blob.core.windows.net")?new Response("receipt"):new Response(JSON.stringify({object:{sha:candidate}}));};
 const r=createRankEvidenceReaders({token:"fixture",fetchImpl});
 assert.deepEqual(await r.read("/git/ref/heads/main"),{object:{sha:candidate}});
 assert.equal(await r.readJobLog(123),"receipt");
 assert.equal(calls[0].opts.headers.Authorization,"Bearer fixture");
 assert.equal(calls[2].opts.headers.Authorization,undefined);
 assert.ok(calls.every(x=>x.opts.method==="GET"&&x.opts.redirect==="manual"));
 await assert.rejects(r.read("/git/refs"),/EVIDENCE_PATH/);
 await assert.rejects(r.read("https://example.com"),/EVIDENCE_PATH/);
 await assert.rejects(r.readJobLog(-1),/EVIDENCE_JOB/);
 const bad=createRankEvidenceReaders({token:"fixture",fetchImpl:async()=>new Response(null,{status:302,headers:{location:"https://example.com/log"}})});
 await assert.rejects(bad.readJobLog(123),/LOG_REDIRECT/);
});

test("workflow admission requires trusted main and numeric exact PLAN identifiers, without enabling APPLY",async()=>{
 const {rankAdmissionCertificate,runRankWorkflow}=await import("../../scripts/liver-rank-production-apply.mjs");
 const e={...env,DB_RELEASE_ENABLED:"false",RANK_APPLY_CONFIRMATION:"",RANK_PLAN_RUN_ID:"123",RANK_PLAN_RUN_NUMBER:"24",RANK_PLAN_JOB_ID:"456"};
 assert.deepEqual(rankAdmissionCertificate(e,candidate),{base:env.GITHUB_SHA,candidate,runId:123,runNumber:24,jobId:456,baseline:111,target:113,ledger:"absent",retained:8,liveWrites:0,applyAuthorized:false});
 assert.throws(()=>rankAdmissionCertificate({...e,RANK_PLAN_JOB_ID:"1e3"},candidate),/CERT_INPUT/);
 assert.throws(()=>rankAdmissionCertificate({...e,GITHUB_REF:"refs/heads/dev"},candidate),/TRUSTED_MAIN_ONLY/);
 await assert.rejects(runRankWorkflow({e:env,candidate,mode:"apply"}),/WRITERS_PAUSED_REQUIRED/);
 await assert.rejects(runRankWorkflow({e,candidate,mode:"admission",readGit:()=>"wrong"}),/CHECKOUT/);
});

test("production entry requires explicit paused writers and authorization before credential access",async()=>{
 const {assertRankExecutionAuthorization,runRankWorkflow}=await import("../../scripts/liver-rank-production-apply.mjs");
 const e={...env,RANK_WRITERS_PAUSED:"true"};
 assert.doesNotThrow(()=>assertRankExecutionAuthorization(e,candidate));
 for(const key of ["DB_RELEASE_ENABLED","RANK_APPLY_CONFIRMATION","RANK_WRITERS_PAUSED","GITHUB_WORKFLOW_REF","GITHUB_RUN_ATTEMPT"]){
  let reads=0;await assert.rejects(runRankWorkflow({e:{...e,[key]:"invalid"},candidate,mode:"apply",fetchImpl:async()=>{reads++;}}));assert.equal(reads,0);
 }
 await assert.rejects(runRankWorkflow({e:{...e,RANK_PLAN_RUN_ID:"123",RANK_PLAN_RUN_NUMBER:"27",RANK_PLAN_JOB_ID:"456"},candidate,mode:"apply",readGit:()=>"wrong"}),/CHECKOUT/);
});
