import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {recoverRankNewsJob,rankNewsAdminPage,rankNewsAdminContent} from "../liver-rank-news-admin.mjs";
const now=Date.now(),id="rank-a-"+"a".repeat(40),candidate="b".repeat(40),parent="c".repeat(40),fence="d".repeat(40),token="token",admin={id:"admin",role:"admin"};
function fixture(t,candidateSha=candidate,state="processing"){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,role TEXT,status TEXT);CREATE TABLE administrator_authority(account_id TEXT,level TEXT);CREATE TABLE sessions(account_id TEXT,token_hash TEXT,expires_at INTEGER,created_at TEXT);INSERT INTO accounts VALUES('admin','admin','active');INSERT INTO administrator_authority VALUES('admin','system');INSERT INTO sessions VALUES('admin','token',unixepoch()+3600,CURRENT_TIMESTAMP);");
 sql.exec(readFileSync(new URL("../migrations/0113_liver_rank_news_jobs.sql",import.meta.url),"utf8"));
 sql.prepare("INSERT INTO liver_rank_news_jobs(id,member_id,account_id,confirmation_revision,confirmed_at,state,candidate_sha,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)").run(id,"member-a","member-account",2,now-2000000,state,candidateSha,now-2000000,now-1000000);
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)}),first:async()=>sql.prepare(q).get(...p)??null,run:async()=>({success:true,meta:sql.prepare(q).run(...p)})});
 const db={prepare:q=>stmt(q)},job=()=>sql.prepare("SELECT * FROM liver_rank_news_jobs").get();
 const env={DB:db,POPPOO_LIVER_RANK_ENABLED:"true",POPPOO_LIVER_RANK_NEWS_ENABLED:"true"};
 return {sql,db,job,env};
}
const comparison=(status,base,behind_by=0,ahead_by=0)=>({status,merge_base_commit:{sha:base},behind_by,ahead_by});
const decide=(j,c,head,p)=>c.behind_by===0&&["ahead","identical"].includes(c.status)&&c.merge_base_commit.sha===j.commit_sha?"finish":head===p&&c.status==="behind"&&c.merge_base_commit.sha===p?"retry":c.status==="diverged"&&c.behind_by>0&&c.ahead_by>0?"cancel-diverged":"stop";
function helpers(initial,{uncertain=false}={}){
 let head=initial,fences=0;
 const h={clock:()=>now,reconciliationReady:()=>true,productionReady:()=>true,systemAdmin:async(db,s)=>!!await db.prepare("SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=? AND p.level='system' AND a.status='active'").bind(s.id).first(),json:(body,status)=>new Response(JSON.stringify(body),{status}),redirect:()=>new Response(null,{status:303}),page:(_m,_msg,status,content)=>new Response(content,{status}),masterRecoveryDecision:decide,
 recoveryGitHead:async()=>({sha:head,tree:"e".repeat(40)}),
 recoveryGitRead:async(_env,path)=>{
  if(path==="/git/commits/"+candidate)return {sha:candidate,parents:[{sha:parent}]};
  if(uncertain)return comparison("unknown",parent);
  if(path==="/compare/"+candidate+"..."+candidate)return comparison("identical",candidate);
  if(path==="/compare/"+candidate+"..."+parent)return comparison("behind",parent,1,0);
  if(path==="/compare/"+candidate+"..."+fence)return comparison("diverged",parent,1,1);
  if(path==="/compare/"+parent+"..."+fence)return comparison("ahead",parent,0,1);
  throw Error("Unexpected read "+path);
 },
 fenceMasterCandidate:async(_env,j,old,kind)=>{assert.equal(j,id);assert.equal(old.sha,parent);assert.equal(kind,"rank achievement NEWS");fences++;head=fence;return {sha:head,tree:"e".repeat(40)};}
 };
 return {h,fences:()=>fences};
}
test("published candidate is reconciled without any Git ref write",async t=>{
 const {env,job}=fixture(t),{h,fences}=helpers(candidate);
 assert.equal(await recoverRankNewsJob(env,admin,token,job(),h),"published");
 assert.equal(job().state,"published");assert.equal(fences(),0);
});
test("unpublished candidate is fenced with unchanged tree and never retried",async t=>{
 const {env,job}=fixture(t),{h,fences}=helpers(parent);
 assert.equal(await recoverRankNewsJob(env,admin,token,job(),h),"blocked");
 assert.equal(job().reason,"verified_not_published");assert.equal(fences(),1);
});
test("uncertainty and revoked session leave job locked",async t=>{
 const {env,job,sql}=fixture(t),{h,fences}=helpers(parent,{uncertain:true});
 await assert.rejects(recoverRankNewsJob(env,admin,token,job(),h));
 assert.equal(job().state,"processing");assert.equal(fences(),0);
 sql.exec("DELETE FROM sessions");
 await assert.rejects(recoverRankNewsJob(env,admin,token,job(),h));
 assert.equal(job().state,"processing");
});
test("stale preparation without candidate can close in recovery mode",async t=>{
 const {env,job}=fixture(t,null),{h,fences}=helpers(parent);
 assert.equal(await recoverRankNewsJob(env,admin,token,job(),h),"blocked");
 assert.equal(job().reason,"interrupted_prepare");assert.equal(fences(),0);
});
test("only system administrators can cancel queued jobs; stale form denied",async t=>{
 const {env,job,sql}=fixture(t,null,"queued"),{h}=helpers(parent);
 const form=new URLSearchParams({id,action:"cancel",updated_at:String(job().updated_at),confirm:"yes"});
 assert.equal((await rankNewsAdminPage(env,admin,h,form,token)).status,303);
 assert.equal(job().state,"cancelled");
 assert.equal((await rankNewsAdminPage(env,admin,h,form,token)).status,409);
 sql.exec("UPDATE administrator_authority SET level='operations'");
 assert.equal((await rankNewsAdminPage(env,admin,h)).status,403);
});
test("admin history escapes labels and shows recovery only for stale jobs",()=>{
 const r={id,member_id:"<script>",state:"processing",confirmed_at:now,updated_at:now-1000000,candidate_sha:candidate};
 const html=rankNewsAdminContent([r],{recovery:true,now});
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/公開状態を照合・確定する/);
 assert.doesNotMatch(rankNewsAdminContent([r],{recovery:false,now}),/公開状態を照合・確定する/);
});
