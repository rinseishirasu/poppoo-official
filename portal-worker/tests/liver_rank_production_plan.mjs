import test from "node:test";
import assert from "node:assert/strict";
import {assertInvocation,assertControlRead,assertScope,assertGreen,assertHealth} from "../../scripts/liver-rank-production-plan.mjs";
import {retainedControlSql} from "../../scripts/db-release-control.mjs";
const base="a".repeat(40),candidate="b".repeat(40),id="11111111-1111-4111-8111-111111111111";
const env={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:base};
test("only trusted main first-attempt manual plan is accepted",()=>{
 assert.doesNotThrow(()=>assertInvocation(env,candidate));
 for(const change of [{GITHUB_REF:"refs/heads/feature/liver-rank-update"},{GITHUB_EVENT_NAME:"push"},{GITHUB_RUN_ATTEMPT:"2"},{GITHUB_TRIGGERING_ACTOR:"other"}])assert.throws(()=>assertInvocation({...env,...change},candidate));
 assert.throws(()=>assertInvocation(env,base));
});
test("control transport accepts only fixed reads, not mutations or parameterized SQL",()=>{
 const p="/d1/database/"+id;
 assert.doesNotThrow(()=>assertControlRead(p,{},id));
 assert.doesNotThrow(()=>assertControlRead(p+"/query",{method:"POST",body:{sql:retainedControlSql.status}},id));
 for(const sql of [retainedControlSql.close,retainedControlSql.open,"DELETE FROM release_invocations"])assert.throws(()=>assertControlRead(p+"/query",{method:"POST",body:{sql}},id));
 assert.throws(()=>assertControlRead(p+"/query",{method:"POST",body:{sql:retainedControlSql.status,params:[]}},id));
 assert.throws(()=>assertControlRead(p,{method:"DELETE"},id));
});
const names=["0112_liver_rank_history.sql","0113_liver_rank_news_jobs.sql"],pins=["8f54d336b0761aac2868cefffbb27b4582716597","0bcadaa82fb7a809b2a7404038bede944f197d72"],paths=names.map(n=>"portal-worker/migrations/"+n);
const fakeGit=(extra=[],bad=false)=>(cmd,...args)=>cmd==="merge-base"?base:cmd==="diff"?[...paths,...extra].join("\n"):cmd==="ls-tree"?"100644 blob "+(bad?"0".repeat(40):pins[paths.indexOf(args.at(-1))])+"\t"+args.at(-1):"";
const plan=()=>({baselineVersion:111,targetVersion:113,liveWrites:0,steps:names.map(name=>({name}))});
test("scope pins exact SQL and rejects public data or existing release controls",()=>{
 assert.equal(assertScope(base,candidate,fakeGit(),plan).targetVersion,113);
 for(const p of ["data/schedule.json","scripts/db-release-runner.mjs",".github/workflows/production-db-release.yml"])assert.throws(()=>assertScope(base,candidate,fakeGit([p]),plan));
 assert.throws(()=>assertScope(base,candidate,fakeGit([],true),plan));
 assert.throws(()=>assertScope(base,candidate,fakeGit(),()=>({...plan(),targetVersion:114})));
});
const run={head_sha:candidate,head_branch:"feature/liver-rank-update",event:"push",run_attempt:1,status:"completed",conclusion:"success"};
const jobs=["lr01","browser"].map(name=>({name,status:"completed",conclusion:"success",steps:[{name:"Offline migration rehearsal",conclusion:"success"}]}));
test("exact candidate green CI and all jobs are mandatory",()=>{
 assert.doesNotThrow(()=>assertGreen(run,jobs,candidate,"rank"));
 assert.throws(()=>assertGreen({...run,run_attempt:2},jobs,candidate,"rank"));
 assert.throws(()=>assertGreen(run,jobs.slice(0,1),candidate,"rank"));
 assert.throws(()=>assertGreen(run,jobs,candidate,"integrated"));
});
const health={ok:true,hotfixRevision:"renewal-hotfix25",schemaReady:true,featureConfigurationValid:true,productionEnabled:true,publicationEnabled:true,maintenanceEnabled:false,dbReleaseGateVersion:1,dbReleaseGateActive:false,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:false};
test("health admission fails closed on prior revision, maintenance or closed tracking",()=>{
 assert.doesNotThrow(()=>assertHealth(health));
 for(const changed of [{hotfixRevision:"renewal-hotfix24"},{maintenanceEnabled:true},{dbReleaseTrackingClosed:true},{dbReleaseTrackingReady:false}])assert.throws(()=>assertHealth({...health,...changed}));
});
