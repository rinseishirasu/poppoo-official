import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {RANKS,normalizeRank,normalizeSchedule,initialRankState,applyRankCommand,expectedOccurrence,reminderDue} from "../liver-rank-model.mjs";
import {readMemberRank,changeMemberRank} from "../liver-rank-store.mjs";
const at=s=>Date.parse(s+"+09:00");
const now=at("2026-12-15T12:00:00");
const confirm=(state,rank,when=now,extra={})=>applyRankCommand(state,{action:"confirm",rank,...extra},when);
const settings=(state,schedule,when=now)=>applyRankCommand(state,{action:"settings",schedule},when);
test("rank enum, empty state and invalid settings",()=>{
 const s=initialRankState();assert.equal(s.rank,null);assert.equal(s.publicOptIn,false);assert.equal(s.schedule.weekday,null);
 for(const rank of RANKS)assert.equal(confirm(s,rank).rank,rank);
 for(const rank of ["S","C4","c1",undefined,1,null])assert.throws(()=>confirm(s,rank));
 assert.equal(normalizeRank("inactive"),"inactive");
 for(const schedule of [{weekday:7},{weekday:"1"},{time:"12:00"},{weekday:1,time:"24:00"},{nextDate:"2026-02-30"},{nextTime:"12:00"},{dateReminderTime:"25:00"},{nextDate:"2026-12-14"}])assert.throws(()=>settings(s,schedule));
});
test("date only, late-night notification, one-off priority, and no Monday default",()=>{
 const s=initialRankState();
 const wed=settings(s,{weekday:3,time:"12:00"});
 assert.equal(wed.schedule.nextDate,"2026-12-16");assert.equal(reminderDue(wed),at("2026-12-16T13:00:00"));
 const late=settings(s,{weekday:4,time:"23:30"});
 assert.equal(reminderDue(late),at("2026-12-18T00:30:00"));
 const sat=settings(s,{weekday:6});assert.equal(sat.schedule.nextDate,"2026-12-19");assert.equal(sat.schedule.nextTime,null);assert.equal(reminderDue(sat),at("2026-12-19T18:00:00"));
 const override=settings(wed,{weekday:3,time:"12:00",nextDate:"2026-12-20",nextTime:"23:30"});
 assert.equal(reminderDue(override),at("2026-12-21T00:30:00"));
 const consumed=confirm(override,"B",at("2026-12-21T00:45:00"));
 assert.equal(consumed.schedule.nextDate,"2026-12-23");
});
test("early promotion preserves schedule; same rank confirmation separates dates",()=>{
 const initial=confirm(initialRankState(),"C1",now,{schedule:{nextDate:"2026-12-19",nextTime:"12:00"},publicOptIn:true});
 const early=confirm(initial,"C2",at("2026-12-16T09:00:00"));
 assert.equal(early.schedule.nextDate,"2026-12-19");assert.equal(early.changedAt,early.confirmedAt);
 const same=confirm(early,"C2",at("2026-12-19T12:30:00"));
 assert.equal(same.changedAt,early.changedAt);assert.notEqual(same.confirmedAt,early.confirmedAt);
 assert.equal(same.schedule.nextDate,null);assert.equal(reminderDue(same),at("2026-12-26T12:30:00"));
 const inactive=confirm(same,"inactive",at("2026-12-20T12:00:00"));
 assert.equal(inactive.publicOptIn,false);assert.equal(reminderDue(inactive),null);
});
test("date-only recurrence across years, postponement and settings do not alter rank dates",()=>{
 const time=at("2026-12-31T10:00:00");
 const s=confirm(initialRankState(),"A",time,{schedule:{weekday:4}});
 assert.equal(s.schedule.nextDate,"2026-12-31");
 const next=confirm(s,"A",time);
 assert.equal(next.schedule.nextDate,"2027-01-07");
 const moved=settings(next,{weekday:4,nextDate:"2027-01-09"},time+1000);
 assert.equal(moved.schedule.nextDate,"2027-01-09");assert.equal(moved.confirmedAt,s.confirmedAt);assert.equal(moved.changedAt,s.changedAt);
 assert.equal(expectedOccurrence(moved.schedule).time,null);
 assert.equal(reminderDue({...moved,reminderEnabled:false}),null);
 assert.equal(reminderDue(initialRankState(),time),at("2027-01-07T10:00:00"));
});
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT); CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT); INSERT INTO accounts VALUES('a','member-a','member','active'),('b','member-b','member','active');");
 sql.exec(readFileSync(new URL("../migrations/0112_liver_rank_history.sql",import.meta.url),"utf8"));
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)})});
 return {sql,db:{prepare:q=>stmt(q)}};
}
const a={id:"a",member_id:"member-a",role:"member"},b={id:"b",member_id:"member-b",role:"member"};
test("atomic history, optimistic revision, privacy, and lifecycle owner guards",async t=>{
 const {sql,db}=fixture(t);
 assert.deepEqual(await readMemberRank(db,a),initialRankState());
 const cmd={action:"confirm",rank:"C2",requestId:"r1",expectedRevision:0};
 const first=await changeMemberRank(db,a,cmd,now);assert.equal(first.publicOptIn,false);
 await assert.rejects(changeMemberRank(db,a,cmd,now),/conflict/);
 await assert.rejects(changeMemberRank(db,a,{...cmd,expectedRevision:1},now),/conflict/);
 const changed=await changeMemberRank(db,a,{...cmd,requestId:"r2",expectedRevision:1,publicOptIn:true},now+1000);
 assert.equal(changed.changedAt,first.changedAt);assert.equal(changed.confirmedAt,now+1000);assert.equal(changed.publicOptIn,true);
 assert.equal((await readMemberRank(db,b)).rank,null);
 await assert.rejects(readMemberRank(db,{...a,member_id:b.member_id}),/unavailable/);
 await assert.rejects(changeMemberRank(db,{...a,role:"admin"},cmd,now),/Invalid/);
 sql.exec("INSERT INTO member_lifecycle_history VALUES('a',1,'paused')");
 await assert.rejects(changeMemberRank(db,a,{...cmd,requestId:"r3",expectedRevision:2},now+2000),/unavailable/);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM liver_rank_history").get().n,2);
});
test("two requests against the same revision have one winner",async t=>{
 const {db,sql}=fixture(t);
 const result=await Promise.allSettled(["x","y"].map(requestId=>changeMemberRank(db,a,{action:"confirm",rank:"B",requestId,expectedRevision:0},now)));
 assert.equal(result.filter(r=>r.status==="fulfilled").length,1);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM liver_rank_history").get().n,1);
});
