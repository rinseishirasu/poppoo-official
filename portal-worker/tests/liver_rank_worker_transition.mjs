import test from "node:test";
import assert from "node:assert/strict";
import {createRankWorkerTransition,rankTransitionHealth,assertRankFlagsDormant} from "../../scripts/liver-rank-worker-transition.mjs";
import {strictControls} from "../../scripts/db-release-execute.mjs";
const base="a".repeat(40),candidate="b".repeat(40),database="11111111-1111-4111-8111-111111111111",controlDatabase="22222222-2222-4222-8222-222222222222";
const normal={...strictControls,PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true"};
const names=["index.js",...Array.from({length:19},(_,i)=>"module-"+i+".mjs")],paths=names.map(n=>"portal-worker/"+n);
const git=(cmd,...args)=>cmd==="ls-tree"&&args[0]==="-r"?paths.join("\n"):"100644 blob "+"a".repeat(40);
const source=(ref,p)=>"// "+ref+" "+p;
const modules=ref=>names.map(name=>({name,content_type:"application/javascript+module",content_base64:Buffer.from(source(ref,"portal-worker/"+name)).toString("base64")}));
function bindings(controls){return [
 ...Object.entries(controls).map(([name,text])=>({name,text,type:"plain_text"})),
 {name:"DB",id:database,type:"d1"},{name:"RELEASE_CONTROL_DB",id:controlDatabase,type:"d1"},
 {name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]},
 {name:"PORTAL_FEATURE_FLAGS",type:"plain_text",text:JSON.stringify({version:1,flags:{PORTAL_MEDIA_INTAKE_ENABLED:true}})}
];}
function health(phase,closed){
 const strict=["maintenance","candidate"].includes(phase),rank=["candidate","exit"].includes(phase);
 return {ok:true,hotfixRevision:"renewal-hotfix25",schemaReady:true,featureConfigurationValid:true,dbReleaseGateVersion:1,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:closed,dbReleaseGateActive:strict,maintenanceEnabled:strict,productionEnabled:!strict,publicationEnabled:!strict,discordEnabled:!strict,...(rank?{liverRankRevision:"liver-rank-update-rc1",liverRankSchemaReady:true,liverRankEnabled:false,liverRankPublicEnabled:false,liverRankRemindersEnabled:false,liverRankNewsEnabled:false}:{})};
}
test("old and new Worker health are distinguished without changing historical hotfix revision",()=>{
 for(const phase of ["normal","maintenance","candidate","exit"])assert.equal(rankTransitionHealth(health(phase,true),{phase,closed:true,discord:true}),true);
 assert.equal(rankTransitionHealth(health("maintenance",true),{phase:"candidate",closed:true,discord:true}),false);
 assert.equal(rankTransitionHealth({...health("candidate",true),liverRankSchemaReady:false},{phase:"candidate",closed:true,discord:true}),false);
 assert.equal(rankTransitionHealth({...health("exit",true),liverRankNewsEnabled:true},{phase:"exit",closed:true,discord:true}),false);
});
test("all rank flags must be off in both grouped and individual bindings",()=>{
 assert.doesNotThrow(()=>assertRankFlagsDormant(bindings(normal)));
 assert.throws(()=>assertRankFlagsDormant([...bindings(normal),{name:"POPPOO_LIVER_RANK_ENABLED",type:"plain_text",text:"true"}]),/FLAG_ACTIVE/);
 const b=bindings(normal);b.at(-1).text=JSON.stringify({version:1,flags:{POPPOO_LIVER_RANK_NEWS_ENABLED:true}});
 assert.throws(()=>assertRankFlagsDormant(b),/GROUPED_FLAGS/);
});
function fixture(drift=""){
 let phase="normal",version="33333333-3333-4333-8333-333333333333";const calls=[];
 const readSnapshot=async()=>{
  const b=bindings(["maintenance","candidate"].includes(phase)?strictControls:normal);
  if(phase===drift)b.push({name:"POPPOO_LIVER_RANK_ENABLED",type:"plain_text",text:"true"});
  return {version,settings:{bindings:b},legacy:{resources:{bindings:b}},detail:{bindings:b,modules:modules(["candidate","exit"].includes(phase)?candidate:base)},cron:{schedules:[{cron:"* * * * *"}]}};
 };
 const workerFactory=()=>({transition:async(p,input)=>{
  calls.push(p);assert.equal(input.version,version);
  if(p==="maintenance"){assert.ok(input.matchesHealth(health("normal",false),false));assert.ok(input.matchesHealth(health("maintenance",false),true));}
  else{assert.ok(input.matchesBefore(health(phase,true)));assert.ok(input.matchesAfter(health(p,true)));}
  phase=p;version=String(calls.length+4).repeat(8)+"-4444-4444-8444-444444444444";return {version};
 }});
 const runner=createRankWorkerTransition({connection:{database,controlDatabase,account:"a".repeat(32),workerToken:"fixture"},plan:{base,candidate,baselineVersion:111,targetVersion:113},readSnapshot,readHealth:async()=>health(phase,false),authorize:async()=>true,readGit:git,readSource:source,workerFactory});
 return {runner,calls};
}
test("three detached phases preserve modules and settings and enforce exact order",async()=>{
 const f=fixture();await assert.rejects(f.runner.transition("candidate"),/PHASE/);
 for(const p of ["maintenance","candidate","exit"])await f.runner.transition(p);
 assert.deepEqual(f.calls,["maintenance","candidate","exit"]);assert.equal(f.runner.status().phaseIndex,3);
});
test("unexpected binding after maintenance blocks every later transition",async()=>{
 const f=fixture("maintenance");await assert.rejects(f.runner.transition("maintenance"),/FLAG_ACTIVE/);assert.equal(f.runner.status().stopped,true);await assert.rejects(f.runner.transition("candidate"),/PHASE/);assert.deepEqual(f.calls,["maintenance"]);
});
