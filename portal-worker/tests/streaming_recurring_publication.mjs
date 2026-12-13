import test from "node:test";
import assert from "node:assert/strict";
import {recurringPublicationPlan,publishRecurringBatch,readRecurringEligibleOwners} from "../streaming-recurring-publication.mjs";
const now=Date.parse("2026-12-13T12:00:00+09:00"),id="11111111-1111-4111-8111-111111111111";
const registry=[{id:"member-a",name:"A",published:true}],schedules=[{id:"manual",memberId:"member-a",date:"2026-12-14",time:"23:00",published:true,title:"Manual"}];
const rules=[{id,memberId:"member-a",weekdays:[0,1],startTime:"23:00",durationMinutes:60,title:"Regular",enabled:true,revision:1,validFrom:"2026-12-13",validUntil:null}];
const owners=[{memberId:"member-a",eligible:true,rules,exceptions:[]}];
const snapshot={head:{sha:"a".repeat(40)},registry,schedules,owners};
const plan=(o={})=>recurringPublicationPlan({...snapshot,now,...o});
test("append only, preserve manual and reject inactive or retired",()=>{assert.equal(plan().length,3);assert.equal(plan({registry:[{...registry[0],isRetired:true}]}).length,0);assert.equal(plan({owners:[{...owners[0],eligible:false}]}).length,0);assert.equal(plan({registry:[...registry,...registry]}).length,0);});
test("duplicate public IDs and owner IDs fail closed",()=>{assert.throws(()=>plan({schedules:[...schedules,...schedules]}));assert.throws(()=>plan({owners:[...owners,...owners]}));});
function adapter({enabled=true,changed=false,ambiguous=false}={}){let reads=0;const events=[];let finalRows;return {events,get rows(){return finalRows},enabled:async()=>enabled,clock:()=>now,readSnapshot:async()=>{reads++;return changed&&reads>1?{...snapshot,owners:[{...owners[0],eligible:false}]}:snapshot;},prepare:async(head,rows)=>{events.push("prepare");assert.equal(head,snapshot.head);finalRows=rows;return "candidate";},publish:async()=>{events.push("publish");if(ambiguous)throw Error("transport");return true;}};}
test("publish exactly one batch, preserve existing rows and generated identifiers",async()=>{const io=adapter();assert.deepEqual(await publishRecurringBatch(io,now),{status:"published",count:3});assert.deepEqual(io.events,["prepare","publish"]);assert.deepEqual(io.rows[0],schedules[0]);assert.equal(new Set(io.rows.map(x=>x.id)).size,4);assert.equal(plan({schedules:io.rows}).length,0);});
test("disabled or changed authority does not publish",async()=>{const off=adapter({enabled:false});assert.equal((await publishRecurringBatch(off,now)).status,"disabled");assert.deepEqual(off.events,[]);const changed=adapter({changed:true});assert.equal((await publishRecurringBatch(changed,now)).status,"stale");assert.deepEqual(changed.events,["prepare"]);});
test("ambiguous ref write never retries",async()=>{const io=adapter({ambiguous:true});assert.equal((await publishRecurringBatch(io,now)).status,"uncertain");assert.deepEqual(io.events,["prepare","publish"]);});

test("D1 owner selection stops paused and departed accounts, resumes eligible owners without deleting rules",async()=>{
 const {DatabaseSync}=await import("node:sqlite");
 const sql=new DatabaseSync(":memory:");
 try{
  sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);CREATE TABLE streaming_recurring_rules(account_id TEXT,member_id TEXT);INSERT INTO accounts VALUES('account-a','member-a','member','active'),('account-b','member-b','member','suspended');INSERT INTO streaming_recurring_rules VALUES('account-a','member-a'),('account-b','member-b');");
  const db={prepare:q=>({all:async()=>({results:sql.prepare(q).all()})})};
  const eligible=async()=> (await readRecurringEligibleOwners(db)).map(x=>x.member_id);
  assert.deepEqual(await eligible(),["member-a"]);
  sql.exec("INSERT INTO member_lifecycle_history VALUES('account-a',1,'paused')");
  assert.deepEqual(await eligible(),[]);
  sql.exec("INSERT INTO member_lifecycle_history VALUES('account-a',2,'active')");
  assert.deepEqual(await eligible(),["member-a"]);
  sql.exec("INSERT INTO member_lifecycle_history VALUES('account-a',3,'left')");
  assert.deepEqual(await eligible(),[]);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM streaming_recurring_rules").get().n,2);
 }finally{sql.close();}
});

test("resume plans only future dates; preserves cancelled occurrences and exceptions",()=>{
 const first=plan();
 const cancelled={...first[0],id:"cancelled",published:false,recurrenceCancelled:true};
 const resumed=Date.parse("2026-12-14T12:00:00+09:00");
 const input={...snapshot,now:resumed,schedules:[...schedules,cancelled],owners:[{...owners[0],exceptions:[{ruleId:id,date:"2026-12-20"}]}]};
 assert.deepEqual(recurringPublicationPlan({...input,owners:[{...input.owners[0],eligible:false}]}),[]);
 const rows=recurringPublicationPlan(input);
 assert.ok(rows.length>0);
 assert.ok(rows.every(r=>Date.parse(r.date+"T"+r.time+":00+09:00")>=resumed&&r.recurrenceKey!==cancelled.recurrenceKey&&r.date!=="2026-12-20"));
 assert.equal(input.schedules.at(-1),cancelled);
});
