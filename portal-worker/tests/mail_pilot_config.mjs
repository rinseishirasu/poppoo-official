import test from "node:test";
import assert from "node:assert/strict";
import {FLAG,PIN,pilotBindingPlan,assertPilotSettings,pilotVersionReader,executePilotConfiguration} from "../../scripts/mail-pilot-config-policy.mjs";
const plain=(name,text)=>({name,type:"plain_text",text});
const uuid="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222";
const fixture=()=>[
 ...Object.entries({MAINTENANCE:false,PRODUCTION_ENABLED:true,PUBLICATION_ENABLED:true,TEST_MODE:false,RECOVERY_ENABLED:false,DISCORD_ENABLED:true}).map(([k,v])=>plain("PORTAL_"+k,String(v))),
 ...Object.entries({PILOT_ENABLED:true,RESERVATION_ENABLED:true,LIFECYCLE_ENABLED:true,ROUTING_ENABLED:true,SETUP_ENABLED:false,LOGIN_ENABLED:false,ACTIVATION_ENABLED:false}).map(([k,v])=>plain("POPPOO_MAIL_"+k,String(v))),
 plain("POPPOO_MAIL_PILOT_MEMBER_ID","rinsei_shirasu"),plain(FLAG,"false"),
 {name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]},
 {name:"PASSWORD_PEPPER",type:"secret_text"},{name:"DB",type:"d1",id:uuid},{name:"DB_RELEASE_TRACKING",type:"d1",id:other}
];
test("single override, no other binding materialized",()=>{
 const b=fixture(),p=pilotBindingPlan(b);
 assert.deepEqual(p.planned.filter(x=>x.type!=="inherit"),[plain(FLAG,"true")]);
 assert.equal(p.planned.length,b.length);assertPilotSettings(p.expected,p.expected);
});
test("absent flag can be added without changing other bindings",()=>{
 const b=fixture().filter(x=>x.name!==FLAG);assert.equal(pilotBindingPlan(b).planned.length,b.length+1);
});
for(const key of ["POPPOO_MAIL_SETUP_ENABLED","POPPOO_MAIL_LOGIN_ENABLED","POPPOO_MAIL_ACTIVATION_ENABLED",FLAG]){
 test("reject enabled "+key,()=>{const b=fixture();b.find(x=>x.name===key).text="true";assert.throws(()=>pilotBindingPlan(b));});
}
for(const key of ["POPPOO_MAIL_ROUTING_ENABLED","POPPOO_MAIL_PILOT_ENABLED","POPPOO_MAIL_RESERVATION_ENABLED","POPPOO_MAIL_LIFECYCLE_ENABLED"]){
 test("reject disabled "+key,()=>{const b=fixture();b.find(x=>x.name===key).text="false";assert.throws(()=>pilotBindingPlan(b));});
}
test("reject duplicate, malformed target, sender drift and variable limit",()=>{
 const b=fixture();assert.throws(()=>pilotBindingPlan([...b,b[0]]));
 const c=fixture();c.find(x=>x.name==="POPPOO_MAIL_PILOT_MEMBER_ID").text="bad@id";assert.throws(()=>pilotBindingPlan(c));
 const d=fixture();d.find(x=>x.name==="POPPOO_MAIL_SENDER").allowed_sender_addresses.push("other@poppoo.jp");assert.throws(()=>pilotBindingPlan(d));
 assert.throws(()=>pilotBindingPlan([...fixture(),...Array.from({length:65},(_,i)=>plain("EXTRA_"+i,"x"))]));
});
test("detect unrelated setting drift",()=>{
 const b=fixture(),p=pilotBindingPlan(b),a=structuredClone(p.expected);a.find(x=>x.name==="POPPOO_MAIL_PILOT_MEMBER_ID").text="other";assert.throws(()=>assertPilotSettings(p.expected,a));
});
test("reject active and newest mismatch",async()=>{
 const reader=pilotVersionReader(async()=>[{items:[{id:uuid}]},{deployments:[{id:uuid,versions:[{version_id:other,percentage:100}]}]}]);
 await assert.rejects(reader,/WORKER_UNREVIEWED_ROLLBACK/);
});
test("reject unpinned main before write",async()=>{
 let writes=0;await assert.rejects(()=>executePilotConfiguration({mode:"apply",baseline:{main:"bad"},upload:()=>writes++}),/PILOT_MAIN_MISMATCH/);assert.equal(writes,0);
});

test("reject a different valid member ID",()=>{const b=fixture();b.find(x=>x.name==="POPPOO_MAIL_PILOT_MEMBER_ID").text="another_member";assert.throws(()=>pilotBindingPlan(b),/PILOT_TARGET_INVALID/);});

import {validatePilotInvocation,assertPilotApi} from "../../scripts/mail-pilot-config.mjs";
const env={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",RELEASE_ENABLED:"true"};
test("owner-only invocation and paused writers",()=>{
 validatePilotInvocation(env,"plan","false");validatePilotInvocation(env,"apply","true");
 assert.throws(()=>validatePilotInvocation(env,"apply","false"));
 for(const [k,v] of [["GITHUB_ACTOR","other"],["GITHUB_RUN_ATTEMPT","2"],["GITHUB_EVENT_NAME","push"],["GITHUB_REF","refs/heads/development/mail-pilot-activation-config"]])assert.throws(()=>validatePilotInvocation({...env,[k]:v},"plan","true"));
});
test("plan forbids writes and arbitrary SQL",()=>{
 const p="/workers/scripts/poppoo-member-portal";assertPilotApi("plan","cf",p+"/settings");
 assert.throws(()=>assertPilotApi("plan","cf",p,"PUT",new FormData()));
 assert.throws(()=>assertPilotApi("plan","gh","/git/refs","POST",{ref:"refs/tags/poppoo-mail-pilot-activation-attempt",sha:PIN}));
 assert.throws(()=>assertPilotApi("apply","cf","/d1/database/"+uuid+"/query","POST",{sql:"DELETE FROM accounts"}));
 assert.throws(()=>assertPilotApi("apply","cf",p+"/settings","PATCH",{}));
 assert.throws(()=>assertPilotApi("apply","gh","/git/refs/heads/main","PATCH",{sha:PIN}));
});

test("manually enabled pilot is accepted only for read-only verification",()=>{
 const b=fixture();b.find(x=>x.name===FLAG).text="true";
 const result=pilotBindingPlan(b,{verifyEnabled:true});
 assert.equal(result.planned,null);assert.deepEqual(result.expected,b);
 assert.throws(()=>pilotBindingPlan(b),/PILOT_ALREADY_ENABLED_OR_INVALID/);
 assert.throws(()=>pilotBindingPlan(fixture(),{verifyEnabled:true}),/PILOT_ALREADY_ENABLED_OR_INVALID/);
 for(const key of ["POPPOO_MAIL_LIFECYCLE_ENABLED","POPPOO_MAIL_ROUTING_ENABLED"]){
  const c=structuredClone(b);c.find(x=>x.name===key).text="false";assert.throws(()=>pilotBindingPlan(c,{verifyEnabled:true}));
 }
 const c=structuredClone(b);c.find(x=>x.name===FLAG).type="secret_text";assert.throws(()=>pilotBindingPlan(c,{verifyEnabled:true}));
});
test("apply rejects a manually enabled pilot before marker or upload",async()=>{
 const b=fixture();b.find(x=>x.name===FLAG).text="true";let writes=0;
 await assert.rejects(()=>executePilotConfiguration({mode:"apply",baseline:{main:PIN,bindings:b},markAttempt:()=>writes++,upload:()=>writes++}),/PILOT_ALREADY_ENABLED_OR_INVALID/);
 assert.equal(writes,0);
});
