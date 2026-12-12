import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {classifyAdditive} from "../../scripts/db-release-plan.mjs";
import {backfillMailRouteAttestations} from "../mail-route-attestations.mjs";
const migration=n=>readFileSync(new URL("../migrations/"+n,import.meta.url),"utf8");
test("0104 is additive; confirmed route backfill is idempotent and preserves original records",async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
 for(const n of ["0001_initial.sql","0097_mail_member_registry.sql"])sql.exec(migration(n));
 const add=(id,revision=1,status="active")=>{
 sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,'member',?,'fixture')").run(id,id+"@example.net",id,status);
 sql.prepare("INSERT INTO mail_member_addresses VALUES(?,?,'reserved',100,NULL)").run(id+"@poppoo.jp",id);
 sql.prepare("INSERT INTO mail_member_routes VALUES(?,?,?,1,'active',100)").run(id,id==="one"?"a".repeat(32):id==="two"?"b".repeat(32):"c".repeat(32),id+"@example.net");
 sql.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES(?,?,?,100,'active',?,100)").run(id,id+"@example.net","d".repeat(32),revision);
 };
 add("one");add("two",2);add("three",1,"suspended");
 const prior=()=>JSON.stringify(["accounts","mail_member_addresses","mail_member_routes","mail_forwarding_requests"].map(t=>sql.prepare("SELECT * FROM "+t+" ORDER BY 1").all()));
 const before=prior();
 const ddl=migration("0104_mail_route_attestations.sql");assert.equal(classifyAdditive(ddl).length,1);sql.exec(ddl);
 const stmt=(q,p=[])=>({bind:(...a)=>stmt(q,a),first:async()=>sql.prepare(q).get(...p),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...p).changes)}})});
 const db={prepare:q=>stmt(q)};
 assert.deepEqual(await backfillMailRouteAttestations(db,200),{inserted:1,review:2});
 assert.deepEqual(await backfillMailRouteAttestations(db,300),{inserted:0,review:2});
 assert.equal(sql.prepare("SELECT recorded_at FROM mail_route_attestations").get().recorded_at,200);
 assert.equal(prior(),before);
 }finally{sql.close();}
});
