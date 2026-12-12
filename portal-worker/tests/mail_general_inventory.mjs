import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {summarizeMailInventory} from "../../scripts/mail-general-inventory.mjs";
function fixture(){
 const sql=new DatabaseSync(":memory:");
 for(const name of ["0001_initial.sql","0097_mail_member_registry.sql"])sql.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));
 const add=(id,email,status="active",password="fixture",reserve=true)=>{
 sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,'member',?,?)").run(id,email,id,status,password);
 if(reserve)sql.prepare("INSERT INTO mail_member_addresses VALUES(?,?,'reserved',100,NULL)").run(id+"@poppoo.jp",id);
 };
 const db={prepare(q){assert.match(q,/^SELECT /);return {first:async()=>sql.prepare(q).get()??null,all:async()=>({results:sql.prepare(q).all()})};}};
 return {sql,db,add};
}
test("aggregate inventory is read-only and excludes identifiers and destinations",async()=>{
 const {sql,db,add}=fixture();try{
 add("one","one@poppoo.jp");add("legacy","private@example.net");add("linked","linked@example.net","active","linked-secondary-disabled-v1");add("stopped","stopped@example.net","suspended");add("missing","missing@example.net","active","fixture",false);
 sql.exec("INSERT INTO mail_member_routes VALUES('one','rule-1','hidden@example.net',1,'active',100)");
 const before=JSON.stringify(sql.prepare("SELECT * FROM accounts ORDER BY id").all());
 const report=await summarizeMailInventory(db);
 assert.equal(report.accounts,5);assert.equal(report.classification["official-active"],1);assert.equal(report.classification["legacy-review"],1);assert.equal(report.classification["linked-review"],1);assert.equal(report.classification["inactive-review"],1);assert.equal(report.classification["reservation-required"],1);
 assert.deepEqual(report.routes,{active:1});assert.deepEqual(report.reservations,{reserved:4});assert.deepEqual(report.requests,{});
 assert.doesNotMatch(JSON.stringify(report),/@|rule-1|fixture|disabled-v1/);
 assert.equal(JSON.stringify(sql.prepare("SELECT * FROM accounts ORDER BY id").all()),before);
 }finally{sql.close();}
});
test("empty inventory returns zero counts",async()=>{
 const {sql,db}=fixture();try{const r=await summarizeMailInventory(db);assert.equal(r.accounts,0);assert.equal(Object.values(r.classification).reduce((a,b)=>a+b,0),0);assert.deepEqual(r.routes,{});assert.deepEqual(r.reservations,{});}finally{sql.close();}
});

test("request counts and registry/provider reconciliation remain aggregate and read only",async()=>{
 const {sql,db,add}=fixture();try{
  add("one","one@poppoo.jp");
  sql.exec("INSERT INTO mail_forwarding_requests(member_id,destination,state,revision,updated_at) VALUES('one','hidden@example.net','pending',1,100); INSERT INTO mail_member_routes VALUES('one','rule-1','hidden@example.net',1,'active',100)");
  const report=await summarizeMailInventory(db,{registry:[{id:"one",published:true}],rules:[]});
  assert.deepEqual(report.requests,{pending:1});
  assert.deepEqual(report.reconciliation,{checked:1,issues:{drift:1}});
  assert.doesNotMatch(JSON.stringify(report),/@|rule-1|hidden/);
  await assert.rejects(summarizeMailInventory(db,{registry:[]}),/INCOMPLETE/);
 }finally{sql.close();}
});
