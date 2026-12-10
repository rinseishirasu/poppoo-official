import test from "node:test";
import assert from "node:assert/strict";
import {assertRecoveryRequest,makeTransports,sameControls} from "../../scripts/db-release-adapter.mjs";
const candidate="b".repeat(40),runId="123",root="/repos/rinseishirasu/poppoo-release-recovery",url=root+"/contents/checkpoints/"+candidate+"/"+runId+".json";
const env={version:1,algorithm:"AES-256-GCM",candidate,runId,nonce:"1".repeat(24),tag:"2".repeat(32),ciphertext:"YWJj"};
const body={branch:"main",message:"Store encrypted D1 recovery checkpoint",content:Buffer.from(JSON.stringify(env)).toString("base64")};
test("recovery transport only permits encrypted create and exact readback",()=>{
 const req=o=>assertRecoveryRequest({candidate,runId,...o});
 for(const path of [root,url+"?ref=main",url+"?ref="+"a".repeat(40)])assert.doesNotThrow(()=>req({path}));
 assert.doesNotThrow(()=>req({path:url,method:"PUT",body}));
 for(const o of [{path:url,method:"DELETE"},{path:url,method:"PUT",body:{...body,sha:"a".repeat(40)}},{path:url,method:"PUT",body:{...body,content:Buffer.from(JSON.stringify({...env,bookmark:"plaintext"})).toString("base64")}},{path:url+"?ref=other"},{path:root+"/actions/secrets"},{path:url.replace("/123.json","/124.json"),method:"PUT",body}])assert.throws(()=>req(o));
});
test("separate tokens required; constructing transports does not call network",()=>{
 const args={account:"a".repeat(32),workerToken:"w",d1Token:"d",githubToken:"g",recoveryToken:"r",candidate,runId};
 assert.equal(typeof makeTransports(args).d1,"function");assert.throws(()=>makeTransports({...args,d1Token:"w"}),/SEPARATE/);assert.throws(()=>makeTransports({...args,recoveryToken:""}),/SEPARATE/);
});

test("control comparison independent of binding order",()=>{const a={PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};const b=Object.fromEntries(Object.entries(a).reverse());assert.equal(sameControls(a,b),true);assert.equal(sameControls(a,{...b,PORTAL_TEST_MODE:"true"}),false);assert.equal(sameControls(a,{...b,extra:"false"}),false);});

test("settings and bookmark storage paths are distinct",()=>{
 const path=url.replace("/checkpoints/","/settings/"),e={...env,version:2},b={...body,message:"Store encrypted D1 pre-maintenance settings",content:Buffer.from(JSON.stringify(e)).toString("base64")};
 assert.doesNotThrow(()=>assertRecoveryRequest({path,method:"PUT",body:b,candidate,runId}));
 assert.throws(()=>assertRecoveryRequest({path,method:"PUT",body,candidate,runId}));
 assert.throws(()=>assertRecoveryRequest({path:url,method:"PUT",body:b,candidate,runId}));
});
