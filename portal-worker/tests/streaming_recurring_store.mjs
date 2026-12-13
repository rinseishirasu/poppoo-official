import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {recurringRulesSchemaReady,listRecurringRules,saveRecurringRule} from "../streaming-recurring-store.mjs";
import {classifyAdditive} from "../../scripts/db-release-plan.mjs";
const ddl=readFileSync(new URL("../migrations/0105_streaming_recurring_rules.sql",import.meta.url),"utf8");
const a={id:"a",member_id:"member-a",role:"member"},b={id:"b",member_id:"member-b",role:"member"};
const input={weekdays:[1,5],startTime:"23:30",durationMinutes:90,title:"Regular",enabled:true,validFrom:"2026-12-13",validUntil:null};
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT); CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT,PRIMARY KEY(member_id,revision)); INSERT INTO accounts VALUES('a','member-a','member','active'),('b','member-b','member','active');");
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)})});
 return {sql,db:{prepare:q=>stmt(q)}};
}
test("migration additive; existing accounts unchanged; schema probe",async t=>{const {sql,db}=fixture(t);assert.equal(await recurringRulesSchemaReady(db),false);const before=sql.prepare("SELECT * FROM accounts").all();assert.equal(classifyAdditive(ddl).length,2);sql.exec(ddl);assert.equal(await recurringRulesSchemaReady(db),true);assert.deepEqual(sql.prepare("SELECT * FROM accounts").all(),before);});
test("create, edit, disable and keep all revisions",async t=>{const {sql,db}=fixture(t);sql.exec(ddl);const r=await saveRecurringRule(db,a,input,0);assert.equal(r.revision,1);assert.deepEqual(await listRecurringRules(db,a),[r]);const next=await saveRecurringRule(db,a,{...r,enabled:false},1);assert.equal(next.revision,2);assert.deepEqual(await listRecurringRules(db,a),[next]);assert.equal(sql.prepare("SELECT COUNT(*) n FROM streaming_recurring_rules").get().n,2);await assert.rejects(saveRecurringRule(db,a,r,1),/conflict/);});
test("foreign rule cannot be edited; inactive/paused/left/invalid session rejected",async t=>{const {sql,db}=fixture(t);sql.exec(ddl);const r=await saveRecurringRule(db,a,input,0);assert.deepEqual(await listRecurringRules(db,b),[]);await assert.rejects(saveRecurringRule(db,b,r,1),/conflict/);await assert.rejects(saveRecurringRule(db,{...a,role:"admin"},input,0),/Forbidden/);sql.exec("INSERT INTO member_lifecycle_history VALUES('a',1,'paused')");await assert.rejects(saveRecurringRule(db,a,input,0),/conflict/);assert.deepEqual(await listRecurringRules(db,a),[]);sql.exec("INSERT INTO member_lifecycle_history VALUES('a',2,'left')");await assert.rejects(saveRecurringRule(db,a,input,0),/conflict/);sql.exec("UPDATE accounts SET status='suspended' WHERE id='b'");await assert.rejects(saveRecurringRule(db,b,input,0),/conflict/);});
test("quota, server assigned IDs and validation",async t=>{const {sql,db}=fixture(t);sql.exec(ddl);await assert.rejects(saveRecurringRule(db,a,{...input,id:"forced"},0),/server/);await assert.rejects(saveRecurringRule(db,a,{...input,startTime:"24:00"},0),/Invalid/);for(let i=0;i<20;i++)await saveRecurringRule(db,a,input,0);await assert.rejects(saveRecurringRule(db,a,input,0),/conflict/);assert.equal((await listRecurringRules(db,a)).length,20);});
