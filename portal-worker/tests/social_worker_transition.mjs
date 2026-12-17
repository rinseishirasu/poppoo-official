import test from "node:test";
import assert from "node:assert/strict";
import {socialBindingProof,socialCronProof,assertSocialDormant,assertSocialWorkerSnapshot,createSocialWorkerTransition,socialHealthMatches} from "../../scripts/social-worker-transition.mjs";
import {strictControls} from "../../scripts/db-release-execute.mjs";
const database="11111111-2222-3333-4444-555555555555",controlDatabase="22222222-2222-3333-4444-555555555555";
const normal={...strictControls,PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true"};
const fixed=[{name:"DB",type:"d1",id:database},{name:"RELEASE_CONTROL_DB",type:"d1",id:controlDatabase},{name:"TOKEN",type:"secret_text"},{name:"POPPOO_SOCIAL_LINK_ENABLED",type:"plain_text",text:"false"}];
const bindings=c=>[...fixed,...Object.entries(c).map(([name,text])=>({name,text,type:"plain_text"}))];
const cron={schedules:[{cron:"*/5 * * * *"}]};
const baseline={bindings:socialBindingProof(bindings(normal)),cron:socialCronProof(cron)};
function snap(c,version="v1",b=bindings(c),cr=cron){return {version,detail:{bindings:b},settings:{bindings:b},legacy:{resources:{bindings:b}},cron:cr}}
const health=p=>({ok:true,hotfixRevision:p==="maintenance"?"renewal-hotfix27":"renewal-hotfix28",schemaReady:true,featureConfigurationValid:true,maintenanceEnabled:p!=="exit",productionEnabled:p==="exit",dbReleaseGateActive:p!=="exit",publicationEnabled:p==="exit",discordEnabled:p==="exit",socialLinkConfigured:false});
test("preserve exact noncontrol bindings and cron",()=>{assertSocialWorkerSnapshot({snapshot:snap(normal),baseline,database,controlDatabase,controls:normal});for(const s of [snap(normal,"v1",bindings(normal).filter(b=>b.name!=="TOKEN")),snap(normal,"v1",bindings(normal),{schedules:[]})])assert.throws(()=>assertSocialWorkerSnapshot({snapshot:s,baseline,database,controlDatabase,controls:normal}));assert.throws(()=>assertSocialDormant([{name:"POPPOO_SOCIAL_LINK_ENABLED",type:"plain_text",text:"true"}]));assert.equal(socialHealthMatches({...health("candidate"),socialLinkConfigured:true},"candidate"),false)});
function fixture(fail=false){let p="initial",version="v1";const calls=[];const api={status:()=>({}),transition:async phase=>{calls.push(phase);p=phase;version+="x";return {version}}};const m=createSocialWorkerTransition({api,readSnapshot:async()=>snap(p==="initial"||p==="exit"?normal:strictControls,version),readHealth:async()=>({...health(p),socialLinkConfigured:fail}),database,controlDatabase,normal,baseline,authorize:async()=>true,inputs:async()=>({})});return {m,calls}}
test("ordered transitions and no duplicate exit",async()=>{const {m,calls}=fixture();await assert.rejects(m.transition("candidate"));for(const p of ["maintenance","candidate","exit"])await m.transition(p);assert.deepEqual(calls,["maintenance","candidate","exit"]);await assert.rejects(m.transition("exit"))});
test("active social flag stops before exit",async()=>{const {m,calls}=fixture(true);await m.transition("maintenance");await assert.rejects(m.transition("candidate"));await assert.rejects(m.transition("exit"));assert.deepEqual(calls,["maintenance","candidate"])});
