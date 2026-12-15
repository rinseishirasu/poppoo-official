import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {readMemberRank,changeMemberRank} from "../liver-rank-store.mjs";
import {readManagerRank,correctManagerRank} from "../liver-rank-manager-store.mjs";
import {readAdminRank,correctAdminRank} from "../liver-rank-admin-store.mjs";
import {readRankHistory} from "../liver-rank-history.mjs";
import {readPublicRanks} from "../liver-rank-public.mjs";
import {readAchievementCandidate} from "../liver-rank-automation.mjs";
const uid=n=>String(n).padStart(8,"0")+"-1111-4111-8111-111111111111";
const a={id:uid(1),member_id:"arbitrary_ID",role:"member"},b={id:uid(2),member_id:"manager",role:"member"},op={id:uid(3),role:"admin"};
const now=Date.now(),token="a".repeat(64);
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE account_deletions(account_id TEXT);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);CREATE TABLE sessions(account_id TEXT,token_hash TEXT,expires_at INTEGER,created_at TEXT);CREATE TABLE management_active_staff(account_id TEXT);CREATE TABLE management_active_assignments(member_id TEXT,manager_id TEXT,slot TEXT,revision INTEGER);");
 const insert=sql.prepare("INSERT INTO accounts VALUES(?,?,?,'active')");for(const s of [a,b,op])insert.run(s.id,s.member_id??null,s.role);
 sql.prepare("INSERT INTO management_active_staff VALUES(?)").run(b.id);sql.prepare("INSERT INTO management_active_assignments VALUES(?,?,'primary',1)").run(a.id,b.id);
 for(const f of ["0112_liver_rank_history.sql","0113_liver_rank_news_jobs.sql"])sql.exec(readFileSync(new URL("../migrations/"+f,import.meta.url),"utf8"));
 let beforeWrite=null;
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>{if(q.startsWith("INSERT INTO liver_rank_history")&&beforeWrite){const hook=beforeWrite;beforeWrite=null;hook();}return {results:sql.prepare(q).all(...p)}},first:async()=>sql.prepare(q).get(...p)??null});
 const db={prepare:q=>stmt(q)};
 return {sql,db,hook:f=>{beforeWrite=f}};
}
const command=(rank,expectedRevision,extra={})=>({action:"confirm",rank,expectedRevision,requestId:uid(20+expectedRevision),...extra});
test("reused public member ID does not inherit rank, preferences, schedule or audit history",async t=>{
 const {db,sql}=fixture(t);
 await changeMemberRank(db,a,command("B",0,{publicOptIn:true,newsOptIn:true,schedule:{weekday:3}}),now);
 await changeMemberRank(db,a,command("A",1),now+1);
 const replacement={...a,id:uid(4)};
 sql.prepare("DELETE FROM accounts WHERE id=?").run(a.id);sql.prepare("INSERT INTO accounts VALUES(?,?,?,'active')").run(replacement.id,replacement.member_id,replacement.role);
 sql.prepare("UPDATE management_active_assignments SET member_id=?,revision=2").run(replacement.id);
 const own=await readMemberRank(db,replacement),manager=(await readManagerRank(db,b,replacement.id,"primary")).state,admin=(await readAdminRank(db,op,replacement.id)).state;
 for(const s of [own,manager,admin]){assert.equal(s.revision,2);assert.equal(s.rank,null);assert.equal(s.publicOptIn,false);assert.equal(s.newsOptIn,false);assert.equal(s.confirmedAt,null);assert.equal(s.schedule.weekday,null);}
 assert.deepEqual((await readRankHistory(db,replacement)).records,[]);
 await changeMemberRank(db,replacement,command("A",2),now+2);
 assert.equal(await readAchievementCandidate(db,replacement.id),null);
 assert.deepEqual((await readPublicRanks(db,[{id:replacement.member_id,published:true}],now+3)).ranks,[]);
});
test("duplicate IDs and deleted accounts cannot read or mutate rank",async t=>{
 const {db,sql}=fixture(t);await changeMemberRank(db,a,command("B",0),now);
 sql.prepare("INSERT INTO accounts VALUES(?,?,?,'active')").run(uid(4),a.member_id,"member");
 await assert.rejects(readMemberRank(db,a));await assert.rejects(readManagerRank(db,b,a.id,"primary"));await assert.rejects(readAdminRank(db,op,a.id));
 sql.prepare("DELETE FROM accounts WHERE id=?").run(uid(4));sql.prepare("INSERT INTO account_deletions VALUES(?)").run(a.id);
 await assert.rejects(readMemberRank(db,a));await assert.rejects(readManagerRank(db,b,a.id,"primary"));await assert.rejects(readRankHistory(db,a));await assert.rejects(changeMemberRank(db,a,command("A",1),now+1));
});
test("revoked session cannot commit after initial member, manager or admin authorization",async t=>{
 const {db,sql,hook}=fixture(t);await changeMemberRank(db,a,command("B",0),now);
 const entries=[{s:a,call:s=>changeMemberRank(db,s,command("A",1),now+1)},{s:b,call:s=>correctManagerRank(db,s,{targetId:a.id,slot:"primary",assignmentRevision:1,expectedRevision:1,requestId:uid(50),rank:"A",reason:"確認"},now+1)},{s:op,call:s=>correctAdminRank(db,s,{targetId:a.id,expectedRevision:1,requestId:uid(51),rank:"A",reason:"確認"},now+1)}];
 for(const {s,call} of entries){
  sql.prepare("INSERT INTO sessions VALUES(?,?,unixepoch()+3600,CURRENT_TIMESTAMP)").run(s.id,token);
  hook(()=>sql.prepare("DELETE FROM sessions WHERE account_id=?").run(s.id));
  await assert.rejects(call({...s,rankSessionHash:token}));
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM liver_rank_history").get().n,1);
 }
});
