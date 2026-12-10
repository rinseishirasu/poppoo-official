import test from "node:test";
import assert from "node:assert/strict";
import {git,signature,schemaSql} from "../../scripts/release-renewal.mjs";
import {assertDbRead,verifyLedger,validateBookmark,inspectDatabase,publicResult,baselineFromGit} from "../../scripts/db-release-inspect.mjs";
const id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",p="/d1/database/"+id,wp="/workers/scripts/poppoo-member-portal";
const bookmark="00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683";
const migrations=Array.from({length:96},(_,i)=>({version:i+1,name:String(i+1).padStart(4,"0")+"_fixture.sql"}));
const ledger=migrations.filter(x=>x.version>70).map(x=>({name:x.name}));
const table=[{name:"d1_migrations"}],objects=[{type:"table",name:"accounts",tbl_name:"accounts",sql:"CREATE TABLE accounts(id INTEGER)"}];
test("trusted repository baseline can be replayed",()=>{const x=baselineFromGit(git("rev-parse","HEAD"));assert.ok(x.version>=96);assert.equal(x.version,x.migrations.length);assert.ok(x.schema.length>100);});
test("read policy rejects restore, writes, wrong database and unknown SQL",()=>{
 const req=o=>assertDbRead({id,...o});
 for(const path of [wp+"/settings",p,p+"/time_travel/bookmark"])assert.doesNotThrow(()=>req({path}));
 assert.doesNotThrow(()=>req({path:p+"/query",method:"POST",body:{sql:schemaSql}}));
 for(const o of [{path:p+"/time_travel/restore",method:"POST",body:{bookmark}},{path:p+"/query",method:"POST",body:{sql:"DELETE FROM accounts"}},{path:p+"/query",method:"POST",body:{sql:schemaSql,params:[]}},{path:p.replace(id,"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb")},{path:wp+"/settings",method:"PATCH",body:{}},{path:p,method:"DELETE"}])assert.throws(()=>req(o),/FORBIDDEN/);
});
test("ledger and bookmark fail closed",()=>{
 assert.equal(verifyLedger(migrations,[],null),"absent");
 assert.equal(verifyLedger(migrations,table,ledger),"verified");
 for(const x of [ledger.slice(1),[...ledger,ledger[0]],[...ledger,{name:"0097_future.sql"}]])assert.throws(()=>verifyLedger(migrations,table,x),/LEDGER/);
 assert.equal(validateBookmark({bookmark}),bookmark);
 for(const x of [null,{}, {bookmark:"invalid"}])assert.throws(()=>validateBookmark(x),/BOOKMARK/);
});
function fixture(fault=""){
 let bindingChecks=0,schemaChecks=0;const calls=[];
 const cf=async(path,o={})=>{calls.push({path,method:o.method||"GET"});
  if(path===wp+"/settings"){bindingChecks++;return {bindings:[{name:"DB",type:"d1",id:fault==="binding"||fault==="binding-drift"&&bindingChecks>1?"wrong":id}]};}
  if(path===p)return {uuid:id,name:"poppoo-member-portal",version:fault==="backend"?"alpha":"production"};
  if(path===p+"/time_travel/bookmark")return fault==="bookmark"?{}:{bookmark};
  assert.equal(path,p+"/query");let result;
  const sql=o.body.sql;
  if(sql===schemaSql){schemaChecks++;result=fault==="schema"||fault==="schema-drift"&&schemaChecks>1?[]:objects;}
  else if(sql==="PRAGMA foreign_key_check")result=fault==="fk"?[{table:"accounts"}]:[];
  else if(sql.startsWith("SELECT stopped"))result=[{stopped:fault==="policy"?0:1}];
  else if(sql.startsWith("SELECT name FROM sqlite_master"))result=fault==="no-ledger"?[]:table;
  else if(sql.startsWith("SELECT name FROM d1_migrations"))result=fault==="ledger"?ledger.slice(1):ledger;
  else if(sql.startsWith("SELECT COUNT(*)"))result=[{n:fault==="busy"?1:0}];
  else throw Error("unexpected query");
  return [{success:true,results:result}];
 };
 return {args:{cf,baseline:{version:96,migrations,schema:signature(objects)},expectedDatabase:id,requireIdle:true},calls};
}
test("read-only inspection and public-safe status",async()=>{
 for(const fault of ["","no-ledger"]){const x=fixture(fault),r=await inspectDatabase(x.args);assert.equal(r.bookmark,bookmark);assert.equal(r.ledger,fault?"absent":"verified");assert.equal(r.liveWrites,0);assert.ok(!JSON.stringify(publicResult(r)).includes(bookmark));assert.ok(x.calls.every(c=>c.method==="GET"||c.method==="POST"&&c.path===p+"/query"));}
});
for(const fault of ["binding","binding-drift","backend","schema","schema-drift","fk","policy","ledger","bookmark","busy"])test("blocks "+fault,async()=>{const x=fixture(fault);await assert.rejects(inspectDatabase(x.args));});
