import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {changeMemberRank,readMemberRank} from "../liver-rank-store.mjs";
import {correctAdminRank} from "../liver-rank-admin-store.mjs";
import {readAchievementCandidate,enqueueAchievement,readRankReminderEvents} from "../liver-rank-automation.mjs";
import {rankPageContent,rankFormInput} from "../liver-rank-ui.mjs";
const uid=n=>String(n).padStart(8,"0")+"-1111-4111-8111-111111111111";
const a={id:uid(1),member_id:"member-a",role:"member"},op={id:uid(2),role:"admin"};
const at=s=>Date.parse(s+"+09:00"),now=at("2026-12-15T12:00:00");
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE account_deletions(account_id TEXT);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);");
 sql.prepare("INSERT INTO accounts VALUES(?,?,?,'active')").run(a.id,a.member_id,a.role);
 sql.prepare("INSERT INTO accounts VALUES(?,NULL,'admin','active')").run(op.id);
 for(const f of ["0112_liver_rank_history.sql","0113_liver_rank_news_jobs.sql"])sql.exec(readFileSync(new URL("../migrations/"+f,import.meta.url),"utf8"));
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)})});
 const db={prepare:q=>stmt(q)};
 const cmd=(input,rev,time=now+rev)=>changeMemberRank(db,a,{...input,expectedRevision:rev,requestId:uid(10+rev)},time);
 return {sql,db,cmd};
}
const opt={publicOptIn:true,newsOptIn:true};
const settings={action:"settings",...opt};
const confirm=rank=>({action:"confirm",rank});
test("first A is not a promotion, repeated A does not duplicate, lower-to-A creates one durable job per confirmation",async t=>{
 const {db,sql,cmd}=fixture(t);
 await cmd({...confirm("A"),...opt},0);assert.equal(await readAchievementCandidate(db,a.id),null);
 await cmd(confirm("A"),1);assert.equal(await readAchievementCandidate(db,a.id),null);
 await cmd(confirm("B"),2);await cmd(confirm("A"),3);
 const c=await readAchievementCandidate(db,a.id);assert.equal(c.revision,4);
 await cmd(confirm("A"),4);assert.equal((await readAchievementCandidate(db,a.id)).revision,4);
 const opts={enabled:true,since:now,now:now+100};
 assert.equal(await enqueueAchievement(db,a.id,{...opts,enabled:false}),null);
 assert.equal(await enqueueAchievement(db,a.id,{...opts,since:now+4}),null);
 const ids=await Promise.all([enqueueAchievement(db,a.id,opts),enqueueAchievement(db,a.id,opts)]);
 assert.equal(ids.filter(Boolean).length,1);assert.match(ids.find(Boolean),/^rank-a-[a-f0-9]{40}$/);
 await cmd(confirm("C3"),5);assert.equal(await readAchievementCandidate(db,a.id),null);
 await cmd(confirm("A"),6);assert.ok(await enqueueAchievement(db,a.id,opts));assert.equal(sql.prepare("SELECT COUNT(*) n FROM liver_rank_news_jobs").get().n,2);
});
test("both consents required at promotion; withdrawal cancels candidate and late opt-in cannot recreate it",async t=>{
 const {db,cmd}=fixture(t);
 await cmd({...confirm("B"),publicOptIn:true},0);await cmd(confirm("A"),1);
 await cmd(settings,2);assert.equal(await readAchievementCandidate(db,a.id),null);
 await cmd(confirm("B"),3);await cmd(confirm("A"),4);assert.ok(await readAchievementCandidate(db,a.id));
 await cmd({action:"settings",publicOptIn:false},5);assert.equal((await readMemberRank(db,a)).newsOptIn,false);assert.equal(await readAchievementCandidate(db,a.id),null);
 await cmd(settings,6);assert.equal(await readAchievementCandidate(db,a.id),null);
});
test("proxy correction alone never creates NEWS, member confirmation required, lifecycle stops eligibility",async t=>{
 const {db,cmd,sql}=fixture(t);
 await cmd({...confirm("B"),...opt},0);
 await correctAdminRank(db,op,{targetId:a.id,expectedRevision:1,requestId:uid(30),rank:"A",reason:"訂正"},now+1);
 assert.equal(await readAchievementCandidate(db,a.id),null);
 assert.equal((await readMemberRank(db,a)).newsOptIn,true);
 await cmd(confirm("A"),2);assert.equal((await readAchievementCandidate(db,a.id)).revision,3);
 sql.prepare("INSERT INTO member_lifecycle_history VALUES(?,1,'paused')").run(a.id);
 assert.equal(await readAchievementCandidate(db,a.id),null);
});
test("private reminder at 01:00 JST, one repeat after 24h, stable keys, confirmation and opt-out suppress",async t=>{
 const {db,cmd}=fixture(t);
 assert.deepEqual(await readRankReminderEvents(db,a.id,now),[]);
 await cmd({...confirm("B"),schedule:{weekday:3}},0);
 const due=at("2026-12-16T01:00:00");
 assert.deepEqual(await readRankReminderEvents(db,a.id,due-1),[]);
 const first=await readRankReminderEvents(db,a.id,due);assert.equal(first.length,1);
 assert.equal(first[0].category,"liver_rank_internal_only");
 assert.deepEqual(await readRankReminderEvents(db,a.id,due+1),first);
 const repeat=await readRankReminderEvents(db,a.id,due+86400000);assert.equal(repeat.length,2);assert.notEqual(repeat[0].key,repeat[1].key);
 assert.equal((await readRankReminderEvents(db,a.id,due+3*86400000)).length,2);
 await cmd(confirm("B"),1,due+86400000);assert.deepEqual(await readRankReminderEvents(db,a.id,due+86400000),[]);
 await cmd({action:"settings",reminderEnabled:false},2,due+86400001);assert.deepEqual(await readRankReminderEvents(db,a.id,due+8*86400000),[]);
});
test("NEWS opt-in form is explicit and separate",async t=>{
 const {db}=fixture(t);const html=rankPageContent(await readMemberRank(db,a),()=>uid(10));
 assert.match(html,/Aランク到達時に公式NEWSを自動掲載する/);assert.match(html,/外部のコピー/);
 const f=new URLSearchParams({kind:"preferences",revision:"0",request_id:uid(10),confirm:"yes",public_opt_in:"1",reminder_enabled:"1",news_opt_in:"0"});
 assert.equal(rankFormInput(f).newsOptIn,false);f.delete("news_opt_in");assert.throws(()=>rankFormInput(f));
});
