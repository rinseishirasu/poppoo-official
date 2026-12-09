import assert from "node:assert/strict";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {reservePrivateMedia,putPrivateMedia,markPrivateMediaReady,readPrivateMedia,privateMediaForRef,retirePrivateMedia,cleanPrivateMedia} from "../private-media.mjs";
import {mediaSha256,MiB} from "../media-storage.mjs";
import {reserveMedia} from "../media-requests.mjs";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"),sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE accounts(id TEXT PRIMARY KEY,role TEXT,status TEXT,member_id TEXT); INSERT INTO accounts VALUES ('member','member','active','public-member'),('other','member','active','public-other'),('admin','admin','active',NULL);");
sql.exec(read("migrations/0071_media_requests.sql"));
let now=Math.floor(Date.now()/1000);sql.function("unixepoch",()=>now);
const db={prepare(q){const stmt=(args=[])=>({bind(...v){return stmt(v)},async first(){return sql.prepare(q).get(...args)||null}});return stmt()}};
const bytes=new Uint8Array(32).fill(9),sha256=await mediaSha256(bytes);
const legacy=await reserveMedia(db,"member",{kind:"header",mime:"image/png",size:32,sha256});
sql.exec(read("migrations/0074_private_media.sql"));
assert.deepEqual({...sql.prepare("SELECT * FROM media_total_capacity").get()},{reserved_bytes:32,reserved_count:1,private_bytes:0,private_count:0});
const store=new Map();let failDelete=false;
const kv={async put(k,b,o){assert.equal(o,undefined);store.set(k,b.slice().buffer)},async get(k){return store.get(k)||null},async delete(k){if(failDelete)throw Error("fixture");store.delete(k)}};
const args={kind:"event",targetId:"event1",mime:"image/png",size:32,sha256};
await assert.rejects(()=>reservePrivateMedia(db,"member",{...args,kind:"badge"}),/FORBIDDEN/);
const r=await reservePrivateMedia(db,"member",args);
await assert.rejects(()=>reservePrivateMedia(db,"member",args),/UNIQUE/);
await assert.rejects(()=>putPrivateMedia(kv,r,new Uint8Array(32)),/INTEGRITY/);
await putPrivateMedia(kv,r,bytes);assert.equal(store.size,1);
assert.equal(await markPrivateMediaReady(db,r,"other"),null);
assert.equal((await markPrivateMediaReady(db,r,"member")).state,"ready");
assert.throws(()=>sql.prepare("INSERT INTO private_media_refs VALUES(?,?,?)").run(r.id,"event","wrong"),/REF_INVALID/);
sql.prepare("INSERT INTO private_media_refs VALUES(?,?,?)").run(r.id,"event","event1");
const ready=await privateMediaForRef(db,"event","event1");
assert.deepEqual(await readPrivateMedia(kv,ready),bytes);
now+=40*86400;
assert.deepEqual(await readPrivateMedia(kv,ready),bytes);
assert.equal(await retirePrivateMedia(db,r.id,2,"member"),null);
sql.prepare("DELETE FROM private_media_refs WHERE ref_kind='event' AND ref_id='event1'").run();
assert.equal((await retirePrivateMedia(db,r.id,2,"member")).state,"retired");
assert.throws(()=>sql.prepare("INSERT INTO private_media_refs VALUES(?,?,?)").run(r.id,"event","event1"),/REF_INVALID/);
assert.equal((await cleanPrivateMedia(db,kv,r.id,"member")).status,"forbidden");
assert.equal((await cleanPrivateMedia(db,kv,r.id,"admin")).status,"retained");
now+=120;failDelete=true;assert.equal((await cleanPrivateMedia(db,kv,r.id,"admin")).status,"retained");
assert.equal(sql.prepare("SELECT private_bytes FROM media_total_capacity").get().private_bytes,32);
failDelete=false;assert.equal((await cleanPrivateMedia(db,kv,r.id,"admin")).status,"released");
assert.equal(sql.prepare("SELECT private_bytes FROM media_total_capacity").get().private_bytes,0);
assert.equal(store.size,0);
assert.throws(()=>sql.prepare("DELETE FROM private_media_objects WHERE id=?").run(r.id),/HISTORY_REQUIRED/);
// Reserve 150MiB without storing fixture bytes (quota test only).
for(let i=0;i<30;i++){
 const actor="p"+i;sql.prepare("INSERT INTO accounts VALUES(?,?,?,?)").run(actor,"admin","active",null);
 await reservePrivateMedia(db,actor,{...args,targetId:"target"+i,size:5*MiB});
}
await assert.rejects(()=>reservePrivateMedia(db,"admin",{...args,targetId:"overflow"}),/PRIVATE_MEDIA_STORAGE_LIMIT/);
// 150MiB private + 32B old temp + 119*5MiB temp < 750MiB.
for(let i=0;i<119;i++){
 const actor="t"+i;sql.prepare("INSERT INTO accounts VALUES(?,?,?,?)").run(actor,"member","active",actor);
 await reserveMedia(db,actor,{kind:"header",mime:"image/png",size:5*MiB,sha256});
}
await assert.rejects(()=>reserveMedia(db,"other",{kind:"header",mime:"image/png",size:5*MiB,sha256}),/MEDIA_STORAGE_LIMIT/);
assert.equal(sql.prepare("SELECT reserved_bytes FROM media_total_capacity").get().reserved_bytes,745*MiB+32);
assert.equal(sql.prepare("PRAGMA foreign_key_check").all().length,0);
assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM media_requests WHERE id=?").get(legacy.id).n,1);
console.log("PASS MM-E3a non-expiring private storage, shared quotas, reference guard, integrity, cleanup and legacy metadata preservation (mock KV)");
