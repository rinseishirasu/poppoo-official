import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {socialAdminPage} from "../social-link-admin.mjs";
const token="a".repeat(64),sha="b".repeat(40),session={role:"admin",id:"admin"};
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,role TEXT,status TEXT);CREATE TABLE administrator_authority(account_id TEXT,level TEXT);CREATE TABLE audit_log(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT,target_id TEXT);CREATE TABLE sessions(account_id TEXT,token_hash TEXT,expires_at INTEGER,created_at TEXT); INSERT INTO accounts VALUES('admin','admin','active');INSERT INTO administrator_authority VALUES('admin','system');INSERT INTO sessions VALUES('admin','"+token+"',unixepoch()+600,datetime('now'));");
 for(const f of ["0114_social_link_jobs.sql","0115_social_link_api_budget.sql","0116_social_link_templates.sql"])sql.exec(readFileSync(new URL("../migrations/"+f,import.meta.url),"utf8"));
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)}),first:async()=>sql.prepare(q).get(...p),run:async()=>sql.prepare(q).run(...p)});
 const db={prepare:q=>stmt(q),batch:async ss=>{sql.exec("BEGIN");try{const results=[];for(const s of ss)results.push(await s.all());sql.exec("COMMIT");return results;}catch(e){sql.exec("ROLLBACK");throw e;}}};
 const env={DB:db,POPPOO_SOCIAL_LINK_ENABLED:"true",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",SOCIAL_BUFFER_API_KEY:"fixture-key-never-render",SOCIAL_BUFFER_CHANNEL_ID:"fixture-channel",SOCIAL_BUFFER_SERVICE_ID:"fixture-service"};
 const news=[{id:"old",title:"Old",date:"2026-12-16",published:true}],talents=[{id:"member",name:"Member",published:true}];
 const h={clock:()=>1800000000,systemAdmin:async(_db,s)=>s?.role==="admin"&&!!sql.prepare("SELECT 1 FROM administrator_authority WHERE account_id=? AND level='system'").get(s.id),productionReady:e=>e.PORTAL_MAINTENANCE!=="true",publicationReady:e=>e.PORTAL_PUBLICATION_ENABLED==="true",gitHead:async()=>({sha}),githubDataset:async(_e,k)=>({data:k==="news"?news:talents}),publicFetch:async url=>new Response(JSON.stringify(url.endsWith("/news.json")?news:talents)),page:(_a,_b,status,body)=>({status,body}),json:(body,status)=>({body,status}),redirect:path=>({status:302,path})};
 const post=(action,fields={},s=session,tk=token)=>socialAdminPage(env,s,h,new URLSearchParams({action,confirm:"yes",...fields}),tk);
 return {sql,env,h,post,get:s=>socialAdminPage(env,s??session,h),count:table=>sql.prepare("SELECT COUNT(*) n FROM "+table).get().n};
}
test("SL06 system-only page, secrets never rendered, no mutation on GET",async t=>{
 const f=fixture(t);assert.equal((await f.get({id:"member",role:"member"})).status,403);
 const r=await f.get();assert.equal(r.status,200);assert.match(r.body,/SNS連携管理/);assert.match(r.body,/疎通未確認/);assert.ok(!r.body.includes("fixture-key-never-render"));assert.ok(!r.body.includes("fixture-channel"));assert.equal(f.count("social_link_control"),0);
 f.sql.exec("UPDATE administrator_authority SET level='operations'");assert.equal((await f.get()).status,403);
});
test("SL06 preview is read only, escaped, save CAS and expired session rejected",async t=>{
 const f=fixture(t),fields={kind:"news",revision:"0",template:"<script>alert(1)</script> {{title}}\n{{url}}"};
 const p=await f.post("preview",fields);assert.equal(p.status,200);assert.match(p.body,/&lt;script&gt;/);assert.ok(!p.body.includes("<script>alert(1)</script>"));assert.equal(f.count("social_link_templates"),0);
 assert.equal((await f.post("save_template",fields)).status,302);assert.equal((await f.post("save_template",fields)).status,409);assert.equal(f.count("social_link_templates"),1);
 f.sql.exec("UPDATE sessions SET expires_at=0");assert.equal((await f.post("save_template",{...fields,revision:"1"})).status,403);assert.equal(f.count("social_link_templates"),1);
});
test("SL06 explicit atomic activation baseline, pause and resume guarded by revision and ambiguous jobs",async t=>{
 const f=fixture(t);delete f.env.SOCIAL_BUFFER_API_KEY;assert.equal((await f.post("activate")).status,403);f.env.SOCIAL_BUFFER_API_KEY="fixture";
 assert.equal((await f.post("activate")).status,302);assert.equal(f.count("social_link_jobs"),2);assert.equal(f.count("social_link_control"),1);
 assert.equal((await f.post("activate")).status,409);
 assert.equal((await f.post("pause",{revision:"1"})).status,302);assert.equal((await f.post("resume",{revision:"1"})).status,409);
 f.sql.exec("INSERT INTO social_link_jobs(source_kind,source_id,state,post_text,source_sha,reason,created_at,updated_at) VALUES('news','uncertain','uncertain','test','"+sha+"','ambiguous',1800000000,1800000000)");
 assert.equal((await f.post("resume",{revision:"2"})).status,409);
 f.sql.exec("UPDATE social_link_jobs SET state='cancelled',reason='operator_cancelled' WHERE source_id='uncertain'");
 assert.equal((await f.post("resume",{revision:"2"})).status,302);
 f.env.PORTAL_MAINTENANCE="true";assert.equal((await f.post("pause",{revision:"3"})).status,403);
});
test("SL06 activation authority revoked during snapshot leaves no rows",async t=>{
 const f=fixture(t),old=f.h.gitHead;let n=0;f.h.gitHead=async()=>{if(++n===2)f.sql.exec("UPDATE administrator_authority SET level='operations'");return old();};
 assert.equal((await f.post("activate")).status,409);assert.equal(f.count("social_link_control"),0);assert.equal(f.count("social_link_jobs"),0);
});
test("SL06 Worker route uses existing POST allowlist and CSRF guard before mutation",()=>{
 const source=readFileSync(new URL("../index.js",import.meta.url),"utf8");
 assert.ok(source.includes('"/admin/rank/save","/admin/rank/news","/admin/social-link","/profile/save"'));
 assert.ok(source.includes('request.method==="GET"&&path==="/admin/social-link"'));
 assert.ok(source.indexOf('if(path==="/admin/social-link")')>source.indexOf('const csrfCookie=csrfCookieValue(request)'));
});

test("SL07 uncertain recovery requires pause, elapsed time, live authority and CAS; no retry",async t=>{
 const f=fixture(t);assert.equal((await f.post("activate")).status,302);
 f.sql.exec("INSERT INTO social_link_jobs(source_kind,source_id,state,post_text,source_sha,reason,created_at,updated_at) VALUES('news','unknown','uncertain','test','"+sha+"','ambiguous',1799999000,1799999100)");
 const fields={kind:"news",id:"unknown",revision:"1"};
 assert.equal((await f.post("close_uncertain",fields)).status,409);
 assert.equal((await f.post("pause",{revision:"1"})).status,302);
 assert.match((await f.get()).body,/Buffer・Xを確認して追跡終了/);
 f.sql.exec("UPDATE social_link_jobs SET updated_at=1800000000 WHERE source_id='unknown'");
 assert.equal((await f.post("close_uncertain",fields)).status,409);
 f.sql.exec("UPDATE social_link_jobs SET updated_at=1799999100 WHERE source_id='unknown'");
 assert.equal((await f.post("close_uncertain",{...fields,revision:"2"})).status,409);
 assert.equal(f.count("audit_log"),0);
 assert.equal((await f.post("close_uncertain",fields)).status,302);
 assert.deepEqual({...f.sql.prepare("SELECT state,reason,revision FROM social_link_jobs WHERE source_id='unknown'").get()},{state:"cancelled",reason:"operator_cancelled",revision:2});
 assert.equal(f.count("audit_log"),1);
 assert.equal((await f.post("close_uncertain",fields)).status,409);assert.equal(f.count("audit_log"),1);
 assert.equal((await f.post("resume",{revision:"2"})).status,302);
});
test("SL07 queued cancellation does not permit resending; expired session cannot recover",async t=>{
 const f=fixture(t);await f.post("activate");await f.post("pause",{revision:"1"});
 f.sql.exec("INSERT INTO social_link_jobs(source_kind,source_id,state,post_text,source_sha,created_at,updated_at) VALUES('news','wait','queued','test','"+sha+"',1800000000,1800000000)");
 const fields={kind:"news",id:"wait",revision:"1"};
 f.sql.exec("UPDATE sessions SET expires_at=0");assert.equal((await f.post("cancel_job",fields)).status,403);
 f.sql.exec("UPDATE sessions SET expires_at=unixepoch()+600");assert.equal((await f.post("cancel_job",fields)).status,302);assert.equal(f.count("audit_log"),1);
 assert.equal(f.sql.prepare("SELECT state FROM social_link_jobs WHERE source_id='wait'").get().state,"cancelled");
});
