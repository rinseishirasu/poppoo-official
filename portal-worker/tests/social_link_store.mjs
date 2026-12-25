import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {classifyAdditive,classifyReviewedMigration} from "../../scripts/db-release-plan.mjs";
import {socialSchemaReady,initializeSocialBaseline,enqueueSocialJob,claimSocialJob,settleSocialSend,confirmSocialPublished} from "../social-link-store.mjs";
const ddl=readFileSync(new URL("../migrations/0114_social_link_jobs.sql",import.meta.url),"utf8"),sha="a".repeat(40),now=1800000000;
const job=(id,kind="news")=>({kind,id,sha,text:"Official announcement https://poppoo.jp/"});
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE legacy(id TEXT PRIMARY KEY,body TEXT); INSERT INTO legacy VALUES('one','preserve');");
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)}),first:async()=>sql.prepare(q).get(...p),execute:()=>sql.prepare(q).run(...p)});
 const db={prepare:q=>stmt(q),batch:async statements=>{sql.exec("BEGIN");try{const result=statements.map(s=>s.execute());sql.exec("COMMIT");return result;}catch(e){sql.exec("ROLLBACK");throw e;}}};
 return {sql,db};
}
async function enable(f,keys=[]){f.sql.exec(ddl);await initializeSocialBaseline(f.db,sha,keys,now);f.sql.exec("UPDATE social_link_control SET enabled=1 WHERE singleton=1");}
test("SL02 migration additive, legacy schema and data preserved, disabled by default",async t=>{
 const f=fixture(t),before=f.sql.prepare("SELECT * FROM legacy").all();
 assert.equal(await socialSchemaReady(f.db),false);const migration={name:"0114_social_link_jobs.sql",path:"portal-worker/migrations/0114_social_link_jobs.sql",version:114,sql:ddl};assert.throws(()=>classifyAdditive(ddl),/DB_MIGRATION_UNSUPPORTED_SQL/);assert.equal(classifyReviewedMigration(migration).length,3);assert.throws(()=>classifyReviewedMigration({...migration,sql:ddl+"\n"}),/DB_LIVE_MIGRATION_PIN_CHANGED/);f.sql.exec(ddl);
 assert.equal(await socialSchemaReady(f.db),true);assert.deepEqual(f.sql.prepare("SELECT * FROM legacy").all(),before);
 assert.equal(await enqueueSocialJob(f.db,job("new"),now),false);
 await initializeSocialBaseline(f.db,sha,[{kind:"news",id:"old"}],now);
 assert.equal(f.sql.prepare("SELECT enabled FROM social_link_control").get().enabled,0);
 assert.equal(await enqueueSocialJob(f.db,job("new"),now),false);
 assert.equal(await claimSocialJob(f.db,now),null);
 assert.deepEqual(f.sql.prepare("PRAGMA integrity_check").all().map(r=>r.integrity_check),["ok"]);
});
test("SL02 baseline atomic, old public IDs suppressed, duplicates cannot reinitialize",async t=>{
 const f=fixture(t);f.sql.exec(ddl);
 await assert.rejects(initializeSocialBaseline(f.db,sha,[{kind:"news",id:"old"},{kind:"news",id:"old"}],now),/Invalid baseline/);
 assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM social_link_control").get().n,0);
 await initializeSocialBaseline(f.db,sha,[{kind:"news",id:"old"}],now);
 await assert.rejects(initializeSocialBaseline(f.db,sha,[{kind:"member",id:"other"}],now));
 assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM social_link_jobs").get().n,1);
 f.sql.exec("UPDATE social_link_control SET enabled=1");
 assert.equal(await enqueueSocialJob(f.db,job("old"),now),false);
 assert.equal(await enqueueSocialJob(f.db,job("old","member"),now),true);
 assert.equal(await enqueueSocialJob(f.db,job("old","member"),now),false);
});
test("SL02 atomic claim, immutable dedupe, accepted differs from published, stale CAS rejected",async t=>{
 const f=fixture(t);await enable(f);
 assert.equal(await enqueueSocialJob(f.db,job("a"),now),true);assert.equal(await enqueueSocialJob(f.db,job("b"),now),true);
 const claimed=await Promise.all([claimSocialJob(f.db,now),claimSocialJob(f.db,now)]);
 assert.equal(claimed.filter(Boolean).length,1);
 const a=claimed.find(Boolean);assert.equal(a.source_id,"a");assert.equal(a.state,"sending");
 assert.equal(await settleSocialSend(f.db,{...a,revision:1},{state:"accepted",providerId:"remote-a"},now),null);
 const accepted=await settleSocialSend(f.db,a,{state:"accepted",providerId:"remote-a"},now);assert.equal(accepted.state,"accepted");
 assert.equal(await confirmSocialPublished(f.db,accepted,"other",now),null);
 const published=await confirmSocialPublished(f.db,accepted,"remote-a",now);assert.equal(published.state,"published");
 assert.equal(await enqueueSocialJob(f.db,{...job("a"),text:"edited"},now),false);
 assert.equal((await claimSocialJob(f.db,now)).source_id,"b");
});
test("SL02 ambiguous result blocks outbound sends indefinitely; no automatic retry",async t=>{
 const f=fixture(t);await enable(f);await enqueueSocialJob(f.db,job("a"),now);await enqueueSocialJob(f.db,job("b"),now);
 const a=await claimSocialJob(f.db,now);
 assert.equal(await claimSocialJob(f.db,now+86400),null);
 const uncertain=await settleSocialSend(f.db,a,{state:"uncertain",reason:"ambiguous"},now+1);assert.equal(uncertain.state,"uncertain");
 assert.equal(await claimSocialJob(f.db,now+86400),null);
 await assert.rejects(settleSocialSend(f.db,uncertain,{state:"queued"},now+2),/Invalid send outcome/);
 assert.equal(await settleSocialSend(f.db,a,{state:"accepted",providerId:"late"},now+2),null);
});
test("SL02 disable stops claims, explicit rejection and cancellation retain dedupe",async t=>{
 const f=fixture(t);await enable(f);await enqueueSocialJob(f.db,job("a"),now);await enqueueSocialJob(f.db,job("b"),now);
 f.sql.exec("UPDATE social_link_control SET enabled=0");
 assert.equal(await claimSocialJob(f.db,now),null);assert.equal(await enqueueSocialJob(f.db,job("c"),now),false);
 f.sql.exec("UPDATE social_link_control SET enabled=1");
 const a=await claimSocialJob(f.db,now);assert.equal((await settleSocialSend(f.db,a,{state:"rejected",reason:"provider_rejected"},now)).state,"rejected");
 const b=await claimSocialJob(f.db,now);assert.equal((await settleSocialSend(f.db,b,{state:"cancelled",reason:"not_public"},now)).state,"cancelled");
 assert.equal(await enqueueSocialJob(f.db,job("a"),now),false);assert.equal(await enqueueSocialJob(f.db,job("b"),now),false);
});
test("SL02 malformed keys, times, SHA, payload and direct constraint violations fail closed",async t=>{
 const f=fixture(t);await enable(f);
 for(const x of [{...job("a"),kind:"private"},{...job("a"),id:"../secret"},{...job("a"),sha:"bad"},{...job("a"),text:" "},{...job("a"),text:"x".repeat(1001)}])await assert.rejects(enqueueSocialJob(f.db,x,now),/Invalid social job/);
 await assert.rejects(claimSocialJob(f.db,0),/Invalid time/);
 await enqueueSocialJob(f.db,job("a"),now);
 assert.throws(()=>f.sql.exec("UPDATE social_link_jobs SET state='published'"));
 assert.throws(()=>f.sql.exec("UPDATE social_link_jobs SET state='uncertain'"));
});
