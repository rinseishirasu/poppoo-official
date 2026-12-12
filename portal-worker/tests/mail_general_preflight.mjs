import test from "node:test";
import assert from "node:assert/strict";
import {summarizeMembers,reconcileDelivery,readonlyTransport,inventorySql} from "../../scripts/mail-general-preflight.mjs";
test("inventory excludes identities and reports conflicts",()=>{
 const r=summarizeMembers([{id:"one",published:true},{id:"TWO"},{id:"two"},{id:"admin"}],[{member_id:"one",linked:1,official:0,reservation:"reserved",address:"one@poppoo.jp"},{member_id:"missing",linked:0,official:0}]);
 assert.equal(r.invalidRegistry,1);assert.equal(r.duplicateRegistry,1);assert.equal(r.registryMismatch,1);assert.equal(r.unreserved,1);assert.equal(r.linked,1);assert.doesNotMatch(JSON.stringify(r),/@|missing|one/);
 assert.ok(Object.values(inventorySql).every(s=>s.startsWith("SELECT ")&&!s.includes(";")));
 assert.throws(()=>readonlyTransport("https://api.cloudflare.com/client/v4/x",{method:"PUT"}),/FORBIDDEN/);
});
test("readback detects drift and verifies pilot without disclosing private addresses",async()=>{
 const t={member_id:"one",address:"one@poppoo.jp",reservation:"reserved",provider_rule_id:"a".repeat(32),destination:"private@example.net",revision:1,state:"active",provider_destination_id:"b".repeat(32),proof_verified_at:100,request_state:"active",request_revision:1,matching_destination:1};
 const rule={id:t.provider_rule_id,name:"POPPŌ member "+t.address,enabled:true,matchers:[{type:"literal",field:"to",value:t.address}],actions:[{type:"forward",value:[t.destination]}]};
 const c={listRules:async()=>[rule],getCatchAll:async()=>({enabled:false}),getRule:async()=>rule,getDestination:async()=>({id:t.provider_destination_id,email:t.destination,verified:"2026-01-01T00:00:00Z"})};
 const r=await reconcileDelivery([t],c,"one");assert.equal(r.pilotVerified,true);assert.equal(r.activeVerified,1);assert.doesNotMatch(JSON.stringify(r),/@|private/);
 const drift=await reconcileDelivery([t],{...c,getDestination:async()=>({})},"one");assert.equal(drift.drift,1);assert.equal(drift.pilotVerified,false);
});
