import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {changeStreamingSession as command} from "../streaming-session-store.mjs";
import {resolveStreamingStatus} from "../streaming-status.mjs";
const a={id:"a",member_id:"member-a",role:"member"},b={id:"b",member_id:"member-b",role:"member"};
const schedule={id:"s",memberId:"member-a",published:true,date:"2026-12-13",time:"20:00",endDate:"2026-12-13",endTime:"22:00"};
const now=Date.parse("2026-12-13T20:30:00+09:00");
function setup(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);INSERT INTO accounts VALUES('a','member-a','member','active'),('b','member-b','member','active');");
 sql.exec(readFileSync(new URL("../migrations/0107_streaming_session_history.sql",import.meta.url),"utf8"));
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)})});
 return {sql,db:{prepare:q=>stmt(q)}};
}
const start={state:"started",requestId:"r1",expectedRevision:0},end={state:"ended",requestId:"r2",expectedRevision:1};
test("start and end, preserve history and prevent revival",async t=>{
 const {sql,db}=setup(t);const started=await command(db,a,schedule,start,now);
 assert.equal(resolveStreamingStatus({schedule,now,eligible:true,operation:started}),"self-reported");
 await assert.rejects(command(db,a,schedule,start,now),/conflict/);
 const ended=await command(db,a,schedule,end,now+1000);
 assert.equal(resolveStreamingStatus({schedule,now:now+1000,eligible:true,operation:ended}),"ended");
 await assert.rejects(command(db,a,schedule,{...start,requestId:"r3",expectedRevision:2},now+2000),/conflict/);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM streaming_session_history").get().n,2);
});
test("end without start suppresses estimate",async t=>{
 const {db}=setup(t);const ended=await command(db,a,schedule,{...end,expectedRevision:0},now);
 assert.equal(resolveStreamingStatus({schedule,now,eligible:true,operation:ended}),"ended");
});
test("wrong owner, nonpublic, paused and duplicate request blocked",async t=>{
 const {sql,db}=setup(t);
 await assert.rejects(command(db,b,schedule,start,now),/Invalid/);
 await assert.rejects(command(db,a,{...schedule,published:false},start,now),/Invalid/);
 await command(db,a,schedule,start,now);
 await assert.rejects(command(db,a,{...schedule,id:"s2"},start,now),/conflict/);
 sql.exec("INSERT INTO member_lifecycle_history VALUES('a',1,'paused')");
 await assert.rejects(command(db,a,schedule,end,now),/conflict/);
});
