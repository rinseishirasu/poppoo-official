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

test("extend active session, reject duplicate, expired and ended sessions",async t=>{
 const {db}=setup(t);const first=await command(db,a,schedule,start,now);
 const input={state:"extend",requestId:"extend1",expectedRevision:1,minutes:30};
 const extended=await command(db,a,schedule,input,now+1000);
 assert.equal(extended.expiresAt,first.expiresAt+30*60000);
 assert.equal(extended.revision,2);
 await assert.rejects(command(db,a,schedule,input,now+2000),/conflict/);
 await assert.rejects(command(db,a,schedule,{...input,requestId:"expired",expectedRevision:2},extended.expiresAt),/conflict/);
 await command(db,a,schedule,{...end,expectedRevision:2},now+3000);
 await assert.rejects(command(db,a,schedule,{...input,requestId:"ended",expectedRevision:3},now+4000),/conflict/);
});
test("extension bounds and absolute 24h ceiling",async t=>{
 const {db}=setup(t);await command(db,a,schedule,start,now);
 for(const minutes of [0,14,121,1.5])await assert.rejects(command(db,a,schedule,{state:"extend",requestId:"bad",expectedRevision:1,minutes},now),/Invalid/);
 for(let i=0;i<6;i++)await command(db,a,schedule,{state:"extend",requestId:"x"+i,expectedRevision:i+1,minutes:120},now+1000+i);
 await assert.rejects(command(db,a,schedule,{state:"extend",requestId:"over",expectedRevision:7,minutes:15},now+2000),/conflict/);
});

import {startAdHocStreaming,readActiveStreamingSession} from "../streaming-session-store.mjs";
test("ad hoc and scheduled starts share an atomic member-wide active guard",async t=>{
 const {db}=setup(t);const live=await startAdHocStreaming(db,a,"adhoc1",now);
 assert.match(live.scheduleId,/^adhoc-/);
 assert.deepEqual(await readActiveStreamingSession(db,a,now),live);
 assert.equal(await readActiveStreamingSession(db,b,now),null);
 await assert.rejects(startAdHocStreaming(db,a,"adhoc2",now),/conflict/);
 await assert.rejects(command(db,a,schedule,start,now),/conflict/);
 const synthetic={id:live.scheduleId,memberId:a.member_id,published:true};
 await command(db,a,synthetic,{...end,expectedRevision:1},now+1000);
 assert.equal(await readActiveStreamingSession(db,a,now+1000),null);
 await command(db,a,schedule,start,now+2000);
 await assert.rejects(startAdHocStreaming(db,a,"adhoc3",now+2000),/conflict/);
});
test("expired ad hoc session does not block a new start",async t=>{
 const {db}=setup(t);const first=await startAdHocStreaming(db,a,"first",now);
 const second=await startAdHocStreaming(db,a,"second",first.expiresAt);
 assert.notEqual(first.scheduleId,second.scheduleId);
 assert.deepEqual(await readActiveStreamingSession(db,a,first.expiresAt),second);
});

test("lifecycle transition atomically closes scheduled and ad hoc sessions without reviving on resume",async t=>{
 const {sql,db}=setup(t);
 sql.exec(readFileSync(new URL("../migrations/0108_streaming_session_urls.sql",import.meta.url),"utf8"));
 sql.exec(readFileSync(new URL("../migrations/0109_streaming_session_lifecycle.sql",import.meta.url),"utf8"));
 const now=Date.now()-1000;
 await command(db,a,schedule,start,now);
 const {changeStreamingUrl,readStreamingUrl}=await import("../streaming-session-url-store.mjs");
 await changeStreamingUrl(db,a,{scheduleId:schedule.id,requestId:"url",expectedRevision:0,sessionRevision:1,url:"https://reality.app/viewer/123"},now);
 const other=await startAdHocStreaming(db,b,"other",now);
 sql.exec("INSERT INTO member_lifecycle_history VALUES('a',1,'paused')");
 const ended=sql.prepare("SELECT * FROM streaming_session_history WHERE member_id='member-a' ORDER BY revision DESC LIMIT 1").get();
 assert.equal(ended.state,"ended");assert.equal(ended.revision,2);assert.equal(ended.expires_at,null);
 assert.equal(await readActiveStreamingSession(db,a),null);
 assert.equal((await readStreamingUrl(db,a,schedule.id)).url,null);
 assert.equal((await readActiveStreamingSession(db,b)).scheduleId,other.scheduleId);
 sql.exec("INSERT INTO member_lifecycle_history VALUES('a',2,'active')");
 assert.equal(await readActiveStreamingSession(db,a),null);
 assert.equal((await readStreamingUrl(db,a,schedule.id)).url,null);
 assert.equal(resolveStreamingStatus({schedule,now:Date.now(),eligible:true,operation:{memberId:ended.member_id,scheduleId:ended.schedule_id,state:ended.state,recordedAt:ended.recorded_at,expiresAt:ended.expires_at}}),"ended");
 await assert.rejects(command(db,a,schedule,{...start,requestId:"revive",expectedRevision:2},Date.now()),/conflict/);
 const next=await startAdHocStreaming(db,a,"new",Date.now());
 sql.exec("BEGIN; INSERT INTO member_lifecycle_history VALUES('a',3,'left'); ROLLBACK;");
 assert.equal((await readActiveStreamingSession(db,a)).scheduleId,next.scheduleId);
 sql.exec("INSERT INTO member_lifecycle_history VALUES('a',3,'left')");
 assert.equal(await readActiveStreamingSession(db,a),null);
 assert.equal(sql.prepare("SELECT count(*) n FROM streaming_session_urls").get().n,1);
 assert.equal(sql.prepare("SELECT count(*) n FROM streaming_session_history WHERE member_id='member-a'").get().n,4);
});

test("account suspension, re-invitation, identity change and deletion cannot revive old streams",async t=>{
 const {sql,db}=setup(t);
 sql.exec(readFileSync(new URL("../migrations/0109_streaming_session_lifecycle.sql",import.meta.url),"utf8"));
 sql.exec(readFileSync(new URL("../migrations/0110_streaming_session_account.sql",import.meta.url),"utf8"));
 const now=Date.now()-1000;
 const first=await startAdHocStreaming(db,a,"before-suspension",now);
 const other=await startAdHocStreaming(db,b,"other-account",now);
 const latest=id=>sql.prepare("SELECT state FROM streaming_session_history WHERE schedule_id=? ORDER BY revision DESC LIMIT 1").get(id).state;
 sql.exec("UPDATE accounts SET status='suspended' WHERE id='a'");
 assert.equal(latest(first.scheduleId),"ended");assert.equal(latest(other.scheduleId),"started");
 sql.exec("UPDATE accounts SET status='active' WHERE id='a'");
 assert.equal(await readActiveStreamingSession(db,a),null);
 const second=await startAdHocStreaming(db,a,"before-invite",Date.now());
 sql.exec("UPDATE accounts SET status='invited' WHERE id='a'");
 assert.equal(latest(second.scheduleId),"ended");
 sql.exec("UPDATE accounts SET status='active' WHERE id='a'");
 const third=await startAdHocStreaming(db,a,"before-change",Date.now());
 sql.exec("UPDATE accounts SET member_id='member-c' WHERE id='a'");
 assert.equal(latest(third.scheduleId),"ended");
 sql.exec("UPDATE accounts SET member_id='member-a' WHERE id='a'");
 assert.equal(await readActiveStreamingSession(db,a),null);
 const fourth=await startAdHocStreaming(db,a,"before-delete",Date.now());
 sql.exec("DELETE FROM accounts WHERE id='a'");
 assert.equal(latest(fourth.scheduleId),"ended");
 assert.equal(latest(other.scheduleId),"started");
 assert.equal(sql.prepare("SELECT count(*) n FROM streaming_session_history WHERE account_id='a'").get().n,8);
});
