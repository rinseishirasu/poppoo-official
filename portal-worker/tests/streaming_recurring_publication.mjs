import test from "node:test";
import assert from "node:assert/strict";
import {recurringPublicationPlan,publishRecurringBatch,readRecurringEligibleOwners,planRecurringLifecycleCleanup,readInactiveRecurringRules,readRecurringEpochs} from "../streaming-recurring-publication.mjs";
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

test("inactive recurring cleanup retains past/manual/collab/other rows and never reopens cancelled rows",async()=>{
 const generated=plan().map((s,i)=>({...s,id:"22222222-2222-4222-8222-"+String(i).padStart(12,"0")}));
 const past={...generated[0],id:"33333333-3333-4333-8333-333333333333",date:"2026-12-12",recurrenceKey:id+":2026-12-12"};
 const collab={...generated[0],id:"44444444-4444-4444-8444-444444444444",format:"collab",recurrenceKey:id+":2026-12-15"};
 const all=[...schedules,...generated,past,collab];
 const inactiveRules=[{ruleId:id,memberId:"member-a"}];
 const clean=planRecurringLifecycleCleanup({schedules:all,inactiveRules,now});
 assert.equal(clean.cancelled.length,generated.length);
 assert.equal(clean.schedules.length,all.length);
 assert.deepEqual(clean.schedules[0],schedules[0]);assert.equal(clean.schedules.at(-2),past);assert.equal(clean.schedules.at(-1),collab);
 assert.ok(clean.schedules.slice(1,1+generated.length).every(s=>s.published===false&&s.recurrenceCancelled===true));
 assert.equal(planRecurringLifecycleCleanup({schedules:clean.schedules,inactiveRules,now}).cancelled.length,0);
 assert.equal(recurringPublicationPlan({...snapshot,schedules:clean.schedules,now}).length,0);
 let prepared;const io={enabled:async()=>true,clock:()=>now,readSnapshot:async()=>({...snapshot,schedules:all,owners:[],inactiveRules}),prepare:async(h,rows)=>{prepared=rows;return "candidate"},publish:async()=>true};
 assert.deepEqual(await publishRecurringBatch(io,now),{status:"published",count:generated.length});
 assert.deepEqual(prepared,clean.schedules);
});
test("inactive rules derive from current D1 account authority and public registry",async()=>{
 const {DatabaseSync}=await import("node:sqlite");const sql=new DatabaseSync(":memory:");
 try{
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);CREATE TABLE streaming_recurring_rules(rule_id TEXT,revision INTEGER,account_id TEXT,member_id TEXT);INSERT INTO accounts VALUES('a','member-a','member','active');");
 sql.prepare("INSERT INTO streaming_recurring_rules VALUES(?,1,'a','member-a')").run(id);
 const db={prepare:q=>({all:async()=>({results:sql.prepare(q).all()})})};
 assert.deepEqual(await readInactiveRecurringRules(db,registry),[]);
 sql.exec("INSERT INTO member_lifecycle_history VALUES('a',1,'paused')");
 assert.deepEqual(await readInactiveRecurringRules(db,registry),[{ruleId:id,memberId:"member-a"}]);
 sql.exec("INSERT INTO member_lifecycle_history VALUES('a',2,'active')");
 assert.deepEqual(await readInactiveRecurringRules(db,registry),[]);
 assert.equal((await readInactiveRecurringRules(db,[{...registry[0],isRetired:true}])).length,1);
 sql.exec("DELETE FROM accounts WHERE id='a'");
 assert.equal((await readInactiveRecurringRules(db,registry)).length,1);
 }finally{sql.close();}
});

test("rapid pause/resume retains a durable generation and withdraws only pre-pause occurrences",async()=>{
 const {DatabaseSync}=await import("node:sqlite"),{readFileSync}=await import("node:fs");
 const sql=new DatabaseSync(":memory:");
 try{
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);CREATE TABLE streaming_recurring_rules(rule_id TEXT,revision INTEGER,account_id TEXT,member_id TEXT);INSERT INTO accounts VALUES('a','member-a','member','active');");
 sql.exec(readFileSync(new URL("../migrations/0111_streaming_recurring_authority.sql",import.meta.url),"utf8"));
 sql.prepare("INSERT INTO streaming_recurring_rules VALUES(?,1,'a','member-a')").run(id);
 const db={prepare:q=>({all:async()=>({results:sql.prepare(q).all()})})};
 assert.equal((await readRecurringEpochs(db))[0].epoch,0);
 sql.exec("INSERT INTO member_lifecycle_history VALUES('a',1,'paused'); INSERT INTO member_lifecycle_history VALUES('a',2,'active');");
 const epochs=await readRecurringEpochs(db);assert.equal(epochs[0].epoch,1);
 assert.deepEqual(await readInactiveRecurringRules(db,registry),[]);
 const generated=plan().map((s,i)=>({...s,id:"22222222-2222-4222-8222-"+String(i).padStart(12,"0"),recurrenceAuthorityEpoch:i===0?1:0}));
 const clean=planRecurringLifecycleCleanup({schedules:generated,inactiveRules:[],epochs,now});
 assert.equal(clean.cancelled.length,generated.length-1);assert.equal(clean.schedules[0],generated[0]);
 sql.exec("UPDATE accounts SET status='suspended' WHERE id='a';UPDATE accounts SET status='active' WHERE id='a';");
 assert.equal((await readRecurringEpochs(db))[0].epoch,2);
 let prepared;const io={enabled:async()=>true,clock:()=>now,readSnapshot:async()=>({...snapshot,epochs}),prepare:async(h,rows)=>{prepared=rows;return "candidate"},publish:async()=>true};
 await publishRecurringBatch(io,now);assert.ok(prepared.slice(1).every(s=>s.recurrenceAuthorityEpoch===1));
 }finally{sql.close();}
});
