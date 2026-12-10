import test from "node:test";
import assert from "node:assert/strict";
import {inventory,pendingMigrations,classifyAdditive,rehearse} from "../../scripts/db-release-plan.mjs";
const path=n=>"portal-worker/migrations/"+String(n).padStart(4,"0")+"_fixture.sql";
const paths=Array.from({length:96},(_,i)=>path(i+1));
const read=p=>p===path(97)?"CREATE TABLE release_fixture (id INTEGER PRIMARY KEY, label TEXT NOT NULL);":"-- historical fixture\n";
const old=inventory(paths,read),next=inventory([...paths,path(97)],read);
test("append-only numbered migration inventory",()=>{
 assert.equal(pendingMigrations(old,next)[0].version,97);
 assert.throws(()=>pendingMigrations(old,inventory([...paths,path(97)],p=>p===path(42)?"-- altered":read(p))),/HISTORY_CHANGED/);
 assert.throws(()=>inventory([...paths,path(98)],read),/SEQUENCE/);
 assert.throws(()=>inventory([...paths,path(96)],read),/SEQUENCE/);
 assert.throws(()=>inventory([...paths,"portal-worker/migrations/0097_unsafe.sql.bak"],read),/PATH/);
 assert.throws(()=>pendingMigrations(old,old),/COUNT/);
});
test("only narrow additive statements accepted",()=>{
 assert.equal(classifyAdditive("CREATE TABLE new_table (id INTEGER PRIMARY KEY, label TEXT NOT NULL); CREATE INDEX label_idx ON new_table (label);").length,2);
 for(const s of ["DROP TABLE accounts;","DELETE FROM accounts;","UPDATE accounts SET status='x';","ALTER TABLE accounts DROP COLUMN status;","ATTACH DATABASE 'file' AS x;","PRAGMA foreign_keys=OFF;","CREATE TABLE x AS SELECT * FROM accounts;","CREATE TRIGGER t AFTER INSERT ON accounts BEGIN DELETE FROM accounts; END;","CREATE TABLE sqlite_fake (x INTEGER);","CREATE INDEX idx ON d1_migrations (name);","CREATE TABLE x (a TEXT DEFAULT (random()));","CREATE TABLE x (a TEXT); -- hidden","CREATE TABLE x (a TEXT)"])assert.throws(()=>classifyAdditive(s));
});
test("isolated rehearsal checks each migration and preserves original schema",()=>{
 const plan=rehearse("CREATE TABLE accounts(id INTEGER PRIMARY KEY);",old,pendingMigrations(old,next));
 assert.equal(plan.baselineVersion,96);assert.equal(plan.targetVersion,97);assert.equal(plan.steps[0].objectsAdded,1);assert.equal(plan.liveWrites,0);assert.notEqual(plan.baselineSchemaSha256,plan.targetSchemaSha256);
 const bad=inventory([...paths,path(97)],p=>p===path(97)?"CREATE TABLE accounts (id INTEGER);":read(p));
 assert.throws(()=>rehearse("CREATE TABLE accounts(id INTEGER PRIMARY KEY);",old,pendingMigrations(old,bad)));
});
