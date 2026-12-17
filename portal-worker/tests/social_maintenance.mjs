import test from "node:test";
import assert from "node:assert/strict";
import {createSocialMaintenanceState,createSocialControlTransport} from "../../scripts/social-maintenance.mjs";
import {retainedControlSql} from "../../scripts/db-release-control.mjs";
const runId="123",control="11111111-2222-3333-4444-555555555555",path="/d1/database/"+control+"/query";
const receipt={durable:true,verified:true,digest:"a".repeat(64)},pages={verified:true,runId:456};
function fixture({retained=8,failClose=false,failFinal=false}={}){
 let owner=null,epoch=2;const calls=[];
 const barrier={status:async()=>({owner,epoch,retained,active:0}),close:async id=>{calls.push("close");if(failClose)throw Error("ambiguous");owner=id;epoch++;return {owner,epoch}},verify:async()=>({owner,epoch,retained,active:0,closed:true}),open:async()=>{calls.push("open");owner=null}};
 const checks={assertNormal:async()=>{},assertMaintenance:async()=>{},assertIdle:async()=>{},assertIntegrity:async()=>{},assertFinalNormal:async()=>{if(failFinal)throw Error("health")}};
 return {calls,m:createSocialMaintenanceState({barrier,runId,checks,drainOptions:{maxChecks:1,intervalMs:0}})};
}
test("retained eight close drain and reopen in order",async()=>{const {m,calls}=fixture();await assert.rejects(m.reopen(pages));await m.prepare();await m.closeAndDrain(receipt);for(const v of [113,114,115,116])await m.verifyDrained(v);await m.reopen(pages);assert.deepEqual(calls,["close","open"]);assert.equal(m.status().stage,"reopened");await assert.rejects(m.reopen(pages))});
test("retained drift and ambiguous close stop without retry",async()=>{const a=fixture({retained:7});await assert.rejects(a.m.prepare());assert.equal(a.m.status().failed,true);const b=fixture({failClose:true});await b.m.prepare();await assert.rejects(b.m.closeAndDrain(receipt));await assert.rejects(b.m.closeAndDrain(receipt));assert.deepEqual(b.calls,["close"])});
test("missing recovery receipt or final health prevents writes",async()=>{const a=fixture();await a.m.prepare();await assert.rejects(a.m.closeAndDrain({}));assert.deepEqual(a.calls,[]);const b=fixture({failFinal:true});await b.m.prepare();await b.m.closeAndDrain(receipt);await assert.rejects(b.m.reopen(pages));assert.deepEqual(b.calls,["close"])});
test("control transport denies arbitrary SQL, wrong target and wrong owner",async()=>{const calls=[];const send=createSocialControlTransport({control,runId,send:async(...a)=>calls.push(a)});await send(path,{method:"POST",body:{sql:retainedControlSql.status}});await send(path,{method:"POST",body:{sql:retainedControlSql.close,params:[runId,"2","[]"]}});for(const [p,o] of [[path,{method:"POST",body:{sql:"DELETE FROM release_invocations"}}],[path,{method:"POST",body:{sql:retainedControlSql.close,params:["999","2","[]"]}}],["/d1/database/other/query",{method:"POST",body:{sql:retainedControlSql.close,params:[runId,"2","[]"]}}]])assert.throws(()=>send(p,o));assert.equal(calls.length,2)});
