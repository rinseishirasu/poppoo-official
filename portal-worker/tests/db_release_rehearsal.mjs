import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {rehearseD1,fixturePlan,rehearseRecovery,validateRehearsalInvocation,confirmExpectedFailure,makeFaultTransport} from "../../scripts/db-release-rehearsal.mjs";
const database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",controlDatabase="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",rehearsalDatabase="cccccccc-cccc-cccc-cccc-cccccccccccc",base="a".repeat(40),runId="123",bookmark="00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683";
function fixture(fault=""){
 const db=new DatabaseSync(":memory:");if(fault==="nonempty")db.exec("CREATE TABLE existing(id INTEGER)");
 const calls=[];const path="/d1/database/"+rehearsalDatabase;
 const args={base,runId,database,controlDatabase,rehearsalDatabase:fault==="same"?database:rehearsalDatabase,ghMain:async()=>fault==="main"?"b".repeat(40):base,
 readWorker:async()=>({bindings:[{name:"DB",type:"d1",id:database},{name:"RELEASE_CONTROL_DB",type:"d1",id:controlDatabase},...(fault==="bound"?[{name:"OTHER",type:"d1",id:rehearsalDatabase}]:[])]}),
 cf:async(p,o={})=>{calls.push({p,o});assert.ok([path,path+"/query",path+"/time_travel/bookmark"].includes(p));if(p===path)return {uuid:rehearsalDatabase,name:fault==="name"?"other":"poppoo-release-rehearsal",version:"production"};if(p.endsWith("/bookmark"))return {bookmark};const stmts=o.body.batch||[o.body];return stmts.map(s=>({success:true,results:db.prepare(s.sql).all(...(s.params||[])),meta:{served_by_primary:fault!=="replica"}}));}};
 const faultCalls=[];
 args.faultQuery=async(p,body)=>{
  assert.equal(p,path+"/query");faultCalls.push(body);
  if(fault==="timeout")throw Error("REHEARSAL_FAULT_NETWORK_OR_TIMEOUT");
  if(fault==="generic-error")return {status:400,json:{success:false,errors:[{code:7500,message:"D1 error"}]}};
  const atomic=fault!=="partial-commit";
  if(atomic)db.exec("BEGIN");
  try{for(const s of body.batch)db.prepare(s.sql).all(...(s.params||[]));if(atomic)db.exec("COMMIT");return {status:200,json:{success:true}};}
  catch(e){if(atomic)db.exec("ROLLBACK");return {status:400,json:{success:false,errors:[{code:7500,message:e.message}]}};}
 };
 return {db,args,calls,faultCalls};
}
test("isolated actual SQLite rehearsal and private encrypted recovery round trip",async()=>{
 const x=fixture();try{
  const p=await rehearseD1(x.args);assert.equal(p.report.productionWrites,0);assert.equal(p.report.applyCertified,false);assert.equal(p.report.failedDdlBatchAtomic,true);assert.equal(p.report.failedDmlBatchAtomic,true);assert.equal(x.faultCalls.length,2);
  const saved=new Map(),root="/repos/rinseishirasu/poppoo-release-recovery",key="1".repeat(64);
  const gh=async(path,o={})=>{if(path===root)return {id:42,full_name:"rinseishirasu/poppoo-release-recovery",private:true,visibility:"private",default_branch:"main",archived:false,disabled:false};const url=path.split("?")[0],name=url.slice((root+"/contents/").length);
   if(o.method==="PUT"){assert.ok(!saved.has(url));saved.set(url,o.body.content);return {content:{path:name,sha:"c".repeat(40)},commit:{sha:"d".repeat(40)}};}
   return {type:"file",path:name,sha:"c".repeat(40),encoding:"base64",content:saved.get(url)};};
  assert.deepEqual(await rehearseRecovery({point:p,key,repositoryId:42,gh}),{encryptedSettings:true,encryptedCheckpoint:true,privateReadback:true});
  assert.equal(saved.size,2);assert.ok([...saved.values()].every(v=>!Buffer.from(v,"base64").toString().includes(bookmark)));
  await assert.rejects(rehearseD1(x.args),/NOT_EMPTY/);
 }finally{x.db.close();}
});
for(const fault of ["same","main","bound","name","nonempty","replica"])test("refuses unsafe rehearsal: "+fault,async()=>{const x=fixture(fault);try{await assert.rejects(rehearseD1(x.args));assert.ok(x.calls.every(c=>!c.o.body?.batch));}finally{x.db.close();}});
test("manual exact main, first attempt and confirmation only",()=>{const e={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",REHEARSAL_CONFIRMED:"true",GITHUB_SHA:base,GITHUB_RUN_ID:runId};assert.doesNotThrow(()=>validateRehearsalInvocation(e));for(const o of [{REHEARSAL_CONFIRMED:"false"},{GITHUB_RUN_ATTEMPT:"2"},{GITHUB_REF:"refs/heads/dev"}])assert.throws(()=>validateRehearsalInvocation({...e,...o}));});

for(const [fault,code] of [["partial-commit","ROLLBACK_FAILED"],["timeout","NETWORK_OR_TIMEOUT"],["generic-error","UNCONFIRMED"]])test("expected failure is not permission to continue: "+fault,async()=>{const x=fixture(fault);try{await assert.rejects(rehearseD1(x.args),new RegExp(code));assert.equal(x.faultCalls.length,1);assert.ok(x.calls.every(c=>!c.p.endsWith("/bookmark")));}finally{x.db.close();}});
test("fault classifier refuses unrelated HTTP and SQL errors",()=>{
 const result={status:400,json:{success:false,errors:[{code:7500,message:"table rehearsal_fixture already exists"}]}};
 assert.doesNotThrow(()=>confirmExpectedFailure(result,"ddl"));
 for(const status of [401,403,429,500,503])assert.throws(()=>confirmExpectedFailure({...result,status},"ddl"));
 assert.throws(()=>confirmExpectedFailure(result,"dml"));
 assert.throws(()=>confirmExpectedFailure({...result,json:{success:false,errors:[{code:7500,message:"D1 platform failure"}]}},"ddl"));
 const transport=makeFaultTransport({account:"a".repeat(32),token:"fixture",rehearsalDatabase});
 return assert.rejects(transport("/d1/database/"+database+"/query",{batch:[]}),/FORBIDDEN/);
});
