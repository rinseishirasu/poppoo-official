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


// MM-E8b cross-domain integration: all implemented image contexts share the
// complete post-0091 schema, one isolated KV namespace and one capacity ledger.
{
 const full=new DatabaseSync(":memory:");
 full.exec("PRAGMA foreign_keys=ON");
 full.exec(read("install-v1.sql"));
 const files=fs.readdirSync(new URL("../migrations/",import.meta.url)).filter(n=>/^\d{4}_.*\.sql$/.test(n)&&Number(n.slice(0,4))>=10&&Number(n.slice(0,4))<=91).sort();
 assert.equal(files.length,82);
 for(const n of files)full.exec(read("migrations/"+n));
 for(const [id,role,member] of [["a","admin",null],["m","member","member-m"],["n","member","member-n"]]){
  full.prepare("INSERT INTO accounts(id,email,role,status,member_id,password_hash) VALUES(?,?,?,'active',?,'fixture')").run(id,id+"@example.invalid",role,member);
 }
 full.exec("UPDATE media_legacy_write_policy SET stopped=1,activated_at=unixepoch() WHERE singleton=1");
 const d={prepare(q){const stmt=(args=[])=>({bind(...v){return stmt(v)},async first(){return full.prepare(q).get(...args)||null},async all(){return {results:full.prepare(q).all(...args)}}});return stmt()}};
 const objects=new Map(),expirations=new Map();
 const k={async put(key,b,opts){assert.ok(!objects.has(key),"unique KV keys");objects.set(key,b.slice().buffer);expirations.set(key,opts?.expiration??null)},async get(key){return objects.get(key)||null},async delete(key){objects.delete(key)}};
 const png=Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVKsAAAAASUVORK5CYII=","base64"));
 const worker=read("index.js"),parser=new Function(worker.slice(worker.indexOf("function imageMime("),worker.indexOf("function publicAvatar("))+";return imageMime")();
 assert.equal(parser(png,5242880),"image/png");
 const mime="image/png",hash=await mediaSha256(png);
 const {reserveProfileMedia,reserveProxyProfileMedia}=await import("../profile-media.mjs");
 const {transitionMedia,mediaForOwner,mediaForReviewer}=await import("../media-requests.mjs");
 const {putReservedMedia,readReservedMedia}=await import("../media-storage.mjs");
 const {stageCmsMedia}=await import("../cms-media.mjs");
 const {prepareEventImage,readBoundEventImage}=await import("../event-media.mjs");
 const {prepareMasterMedia,readMasterMedia}=await import("../master-media.mjs");
 const {prepareBadgeMedia,readBadgeMedia}=await import("../badge-media.mjs");
 const {prepareResourceMedia,readResourceMedia}=await import("../resource-media.mjs");
 const gallery=["assets/images/talents/a.png","assets/images/talents/b.png","assets/images/talents/c.png"];
 const profile={id:"member-m",published:true,avatarImage:gallery[0],avatarImages:gallery};
 const args={mime,size:png.length,sha256:hash};
 for(const slot of ["icon","header","avatar1","avatar2","avatar3"]){
  const p=await reserveProfileMedia(d,"m",profile,{...args,slot});
  await putReservedMedia(k,p,png);
  assert.equal((await transitionMedia(d,{id:p.id,revision:p.revision,from:"reserved",to:"submitted",actor:"m"})).state,"submitted");
  assert.deepEqual(await readReservedMedia(k,await mediaForOwner(d,"m",p.id)),png);
  assert.equal(await mediaForOwner(d,"n",p.id),null);
 }
 const proxy=await reserveProxyProfileMedia(d,"a","n",{id:"member-n",published:true},{...args,slot:"icon",reason:"Fixture consent"});
 await putReservedMedia(k,proxy,png);
 await transitionMedia(d,{id:proxy.id,revision:proxy.revision,from:"reserved",to:"submitted",actor:"a"});
 assert.deepEqual(await readReservedMedia(k,await mediaForOwner(d,"n",proxy.id)),png);
 assert.equal(await mediaForOwner(d,"m",proxy.id),null);
 for(const folder of ["talents","home","news","common"]){
  const p=await stageCmsMedia({db:d,kv:k,actor:"a",folder,bytes:png,mime,imageMime:parser,confirmed:true});
  assert.match(p.path,new RegExp("^assets/images/"+folder+"/"));
  assert.deepEqual(await readReservedMedia(k,await mediaForReviewer(d,"a",p.id)),png);
  assert.equal(await mediaForReviewer(d,"m",p.id),null);
 }
 for(const [id,actor,visibility] of [["event1","m","public"],["event2","a","private"]]){
  const p=await prepareEventImage({db:d,kv:k,actor,accountId:"m",eventId:id,visibility,bytes:png,mime,imageMime:parser});
  assert.equal(Object.hasOwn(p,"imageData"),false);
  full.prepare("INSERT INTO participation_events(id,account_id,member_id,payload,state,actor_id) VALUES(?,'m','member-m',?,?,?)").run(id,JSON.stringify(p),visibility==="public"?"pending":"private",actor);
  assert.deepEqual((await readBoundEventImage(d,k,full.prepare("SELECT * FROM participation_events WHERE id=?").get(id))).bytes,png);
 }
 full.exec("INSERT INTO event_masters(id,event_key,title,kind,starts_at,ends_at,actor_id) VALUES('master','master-key','Fixture','app','2026-01-01T00:00:00Z','2026-01-02T00:00:00Z','a')");
 const masterOpts={db:d,kv:k,actor:"a",masterId:"master",masterRevision:1,bytes:png,mime,imageMime:parser};
 const marker=await prepareMasterMedia({...masterOpts,imageRevision:0});
 full.prepare("INSERT INTO event_master_images(master_id,mime,data,removed,actor_id,master_revision) VALUES('master',?,?,0,'a',1)").run(mime,marker);
 assert.deepEqual(await readMasterMedia(d,k,"master",full.prepare("SELECT * FROM event_master_images WHERE master_id='master'").get()),png);
 full.prepare("INSERT INTO participation_events(id,account_id,member_id,payload,state,actor_id,master_id,was_public) VALUES('master-event','n','member-n',?,'published','a','master',1)").run(JSON.stringify({eventKey:"master-key"}));
 const jobMarker=await prepareMasterMedia({...masterOpts,imageRevision:1});
 const proposal={title:"Fixture",kind:"app",organizer:"",start:"2026-01-01T00:00:00Z",end:"2026-01-02T00:00:00Z",url:"",imageChange:{revision:1,removed:0,mime,data:jobMarker}};
 full.prepare("INSERT INTO event_master_jobs(id,master_id,master_revision,proposal,event_key,actor_id) VALUES('job','master',1,?,'master-key','a')").run(JSON.stringify(proposal));
 assert.deepEqual(await readMasterMedia(d,k,"master",proposal.imageChange,"job"),png);
 full.exec("INSERT INTO achievement_badge_master(id,title,criteria,evidence_kind,actor_id) VALUES('badge','Fixture','Fixture','activity','a')");
 const badgeMarker=await prepareBadgeMedia({db:d,kv:k,actor:"a",id:"badge",revision:0,bytes:png,mime,imageMime:parser});
 full.prepare("INSERT INTO achievement_badge_images(master_id,mime,image_data,actor_id) VALUES('badge',?,?,'a')").run(mime,badgeMarker);
 assert.deepEqual(await readBadgeMedia(d,k,"badge",full.prepare("SELECT * FROM achievement_badge_images WHERE master_id='badge'").get()),png);
 const resource=await prepareResourceMedia({db:d,kv:k,actor:"a",id:"resource",revision:0,bytes:png,mime,imageMime:parser});
 full.prepare("INSERT INTO member_support_resources(id,title,category,url,created_by,updated_by,image_ref) VALUES('resource','Fixture','asset','https://poppoo.invalid/kv-resource','a','a',?)").run(resource);
 assert.deepEqual((await readResourceMedia(d,k,full.prepare("SELECT * FROM member_support_resources WHERE id='resource'").get())).bytes,png);
 assert.equal(objects.size,16);
 assert.equal([...expirations.values()].filter(x=>x===null).length,5);
 assert.equal([...expirations.values()].filter(x=>Number.isInteger(x)).length,11);
 assert.deepEqual({...full.prepare("SELECT * FROM media_total_capacity").get()},{reserved_bytes:16*png.length,reserved_count:16,private_bytes:5*png.length,private_count:5});
 assert.equal(full.prepare("SELECT count(*) AS n FROM legacy_media_remaining").get().n,0);
 assert.equal(full.prepare("PRAGMA foreign_key_check").all().length,0);
 assert.equal(full.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
 full.close();
 console.log("PASS MM-E8b mixed existing image contexts on full schema: profiles/proxy, CMS folders, event member/admin, master/job, badge, resource; shared capacity and TTL separation");
}
