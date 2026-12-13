import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {classifyAdditive} from "../../scripts/db-release-plan.mjs";
import {saveRecurringRule} from "../streaming-recurring-store.mjs";
import {recurringExceptionsSchemaReady,listRecurringExceptions,saveRecurringException} from "../streaming-recurring-exceptions.mjs";
const read=n=>readFileSync(new URL("../migrations/"+n,import.meta.url),"utf8");
const a={id:"a",member_id:"member-a",role:"member"},b={id:"b",member_id:"member-b",role:"member"};
const now=Date.parse("2026-12-13T12:00:00+09:00");
async function setup(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);INSERT INTO accounts VALUES('a','member-a','member','active'),('b','member-b','member','active');");
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)})});
 const db={prepare:q=>stmt(q)};
 sql.exec(read("0105_streaming_recurring_rules.sql"));
 assert.equal(await recurringExceptionsSchemaReady(db),false);
 const ddl=read("0106_streaming_recurring_exceptions.sql");assert.equal(classifyAdditive(ddl).length,3);sql.exec(ddl);
 assert.equal(await recurringExceptionsSchemaReady(db),true);
 const rule=await saveRecurringRule(db,a,{weekdays:[0],startTime:"23:00",durationMinutes:60,title:"Regular",enabled:true,validFrom:"2026-12-13",validUntil:null},0);
 return {sql,db,input:{ruleId:rule.id,date:"2026-12-20",skipped:true,expectedRevision:0}};
}
test("save and restore exception; history retained; stale update rejected",async t=>{const {sql,db,input}=await setup(t);const e=await saveRecurringException(db,a,input,now);assert.equal(e.revision,1);assert.deepEqual(await listRecurringExceptions(db,a,"2026-12-13"),[e]);const restored=await saveRecurringException(db,a,{...input,expectedRevision:1,skipped:false},now);assert.equal(restored.skipped,false);assert.deepEqual(await listRecurringExceptions(db,a,"2026-12-13"),[restored]);assert.equal(sql.prepare("SELECT COUNT(*) n FROM streaming_recurring_exceptions").get().n,2);await assert.rejects(saveRecurringException(db,a,input,now),/conflict/);});
test("ownership, inactive accounts and invalid dates",async t=>{const {sql,db,input}=await setup(t);await assert.rejects(saveRecurringException(db,b,input,now),/conflict/);for(const date of ["2026-12-12","2026-02-30","2028-01-01"])await assert.rejects(saveRecurringException(db,a,{...input,date},now),/Invalid/);sql.exec("INSERT INTO member_lifecycle_history VALUES('a',1,'paused')");await assert.rejects(saveRecurringException(db,a,input,now),/conflict/);assert.deepEqual(await listRecurringExceptions(db,a,"2026-12-13"),[]);});
test("maximum one hundred future exception dates per rule",async t=>{const {db,input}=await setup(t);for(let i=0;i<100;i++){const date=new Date(Date.parse("2026-12-13T00:00:00Z")+i*86400000).toISOString().slice(0,10);await saveRecurringException(db,a,{...input,date},now);}await assert.rejects(saveRecurringException(db,a,{...input,date:"2027-06-01"},now),/conflict/);});
