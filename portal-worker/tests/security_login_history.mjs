import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {ownLoginHistory} from "../index.js";

const memberToken="a".repeat(64),adminToken="b".repeat(64),secondaryToken="c".repeat(64),t=1800000000;
function fixture(testContext){
 const sql=new DatabaseSync(":memory:");
 testContext.after(()=>sql.close());
 sql.exec(`CREATE TABLE accounts(id TEXT PRIMARY KEY,role TEXT,status TEXT,password_hash TEXT);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,account_id TEXT,expires_at INTEGER,created_at TEXT);
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT,target_id TEXT,created_at TEXT);
 CREATE INDEX audit_log_actor_action_created ON audit_log(actor_id,action,created_at DESC);
 INSERT INTO accounts VALUES ('m','member','active','fixture'),('a','admin','active','fixture'),('s','member','active','linked-secondary-disabled-v1');
 INSERT INTO audit_log VALUES ('1','m','login','m','2026-12-25 02:00:00'),('2','a','login','a','2026-12-25 03:00:00'),('3','m','login','a','2026-12-25 04:00:00'),('4',NULL,'login.failure','m','2026-12-25 05:00:00'),('5','m','account.update','m','2026-12-25 06:00:00'),('6','s','login','s','2026-12-25 07:00:00');`);
 const insert=sql.prepare("INSERT INTO sessions VALUES(?,?,?,datetime('now'))");
 insert.run(memberToken,"m",t+600);
 insert.run(adminToken,"a",t+600);
 insert.run(secondaryToken,"s",t+600);
 const db={prepare:q=>({bind:(...p)=>({all:async()=>({results:sql.prepare(q).all(...p)})})})};
 return {sql,db};
}
const member={id:"m",role:"member",mailContextHash:memberToken},admin={id:"a",role:"admin",mailContextHash:adminToken};
test("personal login history only returns own successful records with no metadata",async ctx=>{
 const {db}=fixture(ctx);
 assert.deepEqual(await ownLoginHistory(db,member,t),["2026-12-25 02:00:00"]);
 assert.deepEqual(await ownLoginHistory(db,admin,t),["2026-12-25 03:00:00"]);
 assert.deepEqual(await ownLoginHistory(db,{...member,id:"a",role:"admin"},t),[]);
 assert.deepEqual(await ownLoginHistory(db,{...admin,mailContextHash:memberToken},t),[]);
 assert.deepEqual(await ownLoginHistory(db,{...member,role:"admin"},t),[]);
});
test("revoked, expired, inactive, stale administrator and linked-secondary sessions cannot read history",async ctx=>{
 const {db,sql}=fixture(ctx);
 assert.deepEqual(await ownLoginHistory(db,null,t),[]);
 assert.deepEqual(await ownLoginHistory(db,{...member,mailContextHash:"invalid"},t),[]);
 assert.deepEqual(await ownLoginHistory(db,{id:"s",role:"member",mailContextHash:secondaryToken},t),[]);
 sql.prepare("UPDATE sessions SET created_at=datetime('now','-2 hours') WHERE token_hash=?").run(adminToken);
 assert.deepEqual(await ownLoginHistory(db,admin,t),[]);
 sql.prepare("UPDATE accounts SET status='suspended' WHERE id='m'").run();
 assert.deepEqual(await ownLoginHistory(db,member,t),[]);
 sql.prepare("UPDATE accounts SET status='active' WHERE id='m'").run();
 assert.deepEqual(await ownLoginHistory(db,member,t+700),[]);
 sql.prepare("DELETE FROM sessions WHERE token_hash=?").run(memberToken);
 assert.deepEqual(await ownLoginHistory(db,member,t),[]);
});
test("latest 20 successful logins returned newest-first",async ctx=>{
 const {db,sql}=fixture(ctx),add=sql.prepare("INSERT INTO audit_log VALUES(?,?,?,?,?)");
 for(let i=0;i<25;i++)add.run("fixture"+i,"m","login","m","2026-12-26 01:"+String(i).padStart(2,"0")+":00");
 const rows=await ownLoginHistory(db,member,t);
 assert.equal(rows.length,20);
 assert.equal(rows[0],"2026-12-26 01:24:00");
 assert.equal(rows[19],"2026-12-26 01:05:00");
});
