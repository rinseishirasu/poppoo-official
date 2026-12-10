import test from "node:test";
import assert from "node:assert/strict";
import {encryptCheckpoint,decryptCheckpoint,persistCheckpoint,encryptSettings,decryptSettings,verifyRecoveryAccess} from "../../scripts/db-release-recovery.mjs";
const point=()=>({database:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",base:"a".repeat(40),candidate:"b".repeat(40),bookmark:"00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683",checkedAt:new Date().toISOString()});
const key="ab".repeat(32),runId="123456",repositoryId=123,root="/repos/rinseishirasu/poppoo-release-recovery",blob="c".repeat(40),commit="d".repeat(40);
test("authenticated encryption and independent nonce",()=>{
 const p=point(),a=encryptCheckpoint(p,runId,key),b=encryptCheckpoint(p,runId,key);
 assert.notEqual(a.nonce,b.nonce);assert.notEqual(a.ciphertext,b.ciphertext);
 assert.ok(!JSON.stringify(a).includes(p.bookmark)&&!JSON.stringify(a).includes(p.database));
 assert.equal(decryptCheckpoint(a,key).bookmark,p.bookmark);
 for(const env of [{...a,candidate:"e".repeat(40)},{...a,runId:"999"},{...a,tag:"00".repeat(16)},{...a,ciphertext:"AAAA"}])assert.throws(()=>decryptCheckpoint(env,key),/AUTHENTICATION/);
 assert.throws(()=>decryptCheckpoint(a,"cd".repeat(32)),/AUTHENTICATION/);
 assert.throws(()=>encryptCheckpoint(p,runId,"invalid"),/KEY/);
});
function fixture(fault=""){
 const p=point(),calls=[];let saved,repoReads=0;
 const path="checkpoints/"+p.candidate+"/"+runId+".json",url=root+"/contents/"+path;
 const gh=async(u,o)=>{calls.push({u,method:o.method,body:o.body});
 if(u===root){repoReads++;return {id:fault==="wrong-id"?999:repositoryId,full_name:"rinseishirasu/poppoo-release-recovery",private:fault!=="public"&&!(fault==="visibility-drift"&&repoReads>1),visibility:fault==="public"?"public":"private",default_branch:"main",archived:false,disabled:false};}
 if(o.method==="PUT"){assert.equal(u,url);assert.ok(!("sha" in o.body));assert.equal(o.body.branch,"main");saved=o.body.content;if(fault==="conflict"||fault==="timeout")throw Error(fault);return {content:{path,sha:blob},commit:{sha:commit}};}
 assert.ok([url+"?ref="+commit,url+"?ref=main"].includes(u));
 return {type:"file",path,sha:blob,encoding:"base64",content:fault==="corrupt"||fault==="current-drift"&&u.endsWith("=main")?"AAAA":saved};
 };
 return {args:{point:p,runId,key,repositoryId,gh},calls};
}
test("durable receipt only after private repository and byte readback",async()=>{
 const x=fixture(),r=await persistCheckpoint(x.args);assert.equal(r.durable,true);assert.equal(r.verified,true);assert.match(r.digest,/^[a-f0-9]{64}$/);assert.equal(x.calls.length,5);
 assert.equal(x.calls.filter(c=>c.method==="PUT").length,1);
 const content=Buffer.from(x.calls.find(c=>c.method==="PUT").body.content,"base64").toString();
 assert.ok(!content.includes(x.args.point.bookmark)&&!content.includes(x.args.point.database));
 assert.ok(!JSON.stringify(r).includes(x.args.point.bookmark));
});
for(const f of ["public","wrong-id","conflict","timeout","corrupt","visibility-drift","current-drift"])test("fails closed without overwrite/retry: "+f,async()=>{
 const x=fixture(f);await assert.rejects(persistCheckpoint(x.args));assert.equal(x.calls.filter(c=>c.method==="PUT").length,["public","wrong-id"].includes(f)?0:1);
});
test("stale checkpoint and malformed key never reach storage",async()=>{
 const x=fixture();await assert.rejects(persistCheckpoint({...x.args,point:{...x.args.point,checkedAt:new Date(Date.now()-120000).toISOString()}}),/STALE/);await assert.rejects(persistCheckpoint({...x.args,key:"invalid"}),/KEY/);assert.equal(x.calls.length,0);
});

test("settings envelope excludes secrets, binds version and run context",()=>{
 const p={...point(),workerVersion:"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",bindingDigest:"a".repeat(64),cronDigest:"b".repeat(64),controls:{PORTAL_MAINTENANCE:"false",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false",PORTAL_PRODUCTION_ENABLED:"true"},extraSecret:"never-store-this"};
 const e=encryptSettings(p,runId,key),s=decryptSettings(e,key);
 assert.equal(s.workerVersion,p.workerVersion);assert.deepEqual(s.controls,p.controls);assert.equal(s.extraSecret,undefined);assert.equal(s.bookmark,undefined);
 assert.throws(()=>decryptCheckpoint(e,key));assert.throws(()=>decryptSettings({...e,runId:"999"},key));
 assert.throws(()=>encryptSettings({...p,controls:{...p.controls,PORTAL_MAINTENANCE:"true"}},runId,key));
});

test("read-only preflight checks key, private repository, reported push access",async()=>{
 const calls=[];const repo={id:repositoryId,full_name:"rinseishirasu/poppoo-release-recovery",private:true,visibility:"private",default_branch:"main",archived:false,disabled:false,permissions:{push:true}};
 const gh=async(path,o)=>{calls.push({path,method:o.method});return repo;};
 assert.deepEqual(await verifyRecoveryAccess({key,repositoryId,gh}),{privateRepository:true,writePermissionReported:true,keyFormatValid:true});
 assert.deepEqual(calls,[{path:root,method:"GET"}]);
 for(const r of [{...repo,private:false},{...repo,id:999},{...repo,permissions:{push:false}},{...repo,permissions:undefined}])await assert.rejects(verifyRecoveryAccess({key,repositoryId,gh:async()=>r}));
 await assert.rejects(verifyRecoveryAccess({key:"invalid",repositoryId,gh}),/KEY/);assert.equal(calls.length,1);
});
