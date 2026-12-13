import test from "node:test";
import assert from "node:assert/strict";
import {inventory,pendingMigrations,classifyAdditive,classifyReviewedMigration,rehearse} from "../../scripts/db-release-plan.mjs";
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

test("LIVE pinned SQL only: complete trigger bodies, altered SQL and names rejected",async()=>{
 const {readFileSync,readdirSync}=await import("node:fs"),{DatabaseSync}=await import("node:sqlite");
 const root=new URL("../migrations/",import.meta.url);
 const names=readdirSync(root).filter(n=>Number(n.slice(0,4))>=105&&Number(n.slice(0,4))<=111).sort();
 assert.equal(names.length,7);
 const db=new DatabaseSync(":memory:");
 try{
 db.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);");
 for(const name of names){
  const m={name,path:"portal-worker/migrations/"+name,version:Number(name.slice(0,4)),sql:readFileSync(new URL(name,root),"utf8")};
  const statements=classifyReviewedMigration(m);
  assert.throws(()=>classifyReviewedMigration({...m,sql:m.sql+"-- modified\n"}),/PIN_CHANGED/);
  assert.throws(()=>classifyReviewedMigration({...m,path:"elsewhere/"+name}),/PIN_CHANGED/);
  for(const s of statements){if(s.kind==="trigger")assert.match(s.statement,/END;$/);db.exec(s.statement);}
 }
 assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE type='trigger'").get().n,6);
 }finally{db.close();}
});
