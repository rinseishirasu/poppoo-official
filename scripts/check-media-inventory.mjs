import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const inv=JSON.parse(read("portal-worker/media-route-inventory.json"));
assert.equal(inv.version,1);
assert.equal(inv.entries.length,16);
assert.equal(new Set(inv.entries.map(r=>r.id)).size,inv.entries.length);
const w=read("portal-worker/index.js"),a=read("assets/js/admin.js"),m14=read("portal-worker/migrations/0014_event_masters.sql"),m68=read("portal-worker/migrations/0068_achievement_badge_images.sql"),m12=read("portal-worker/migrations/0012_participation_events.sql"),m2=read("portal-worker/migrations/0002_avatar_requests.sql");
const sources=w+"\n"+a+"\n"+read("portal-worker/media-intake.mjs")+"\n"+read("portal-worker/media-publication.mjs");
for(const row of inv.entries){assert.ok(row.phase&&row.source&&row.target&&row.storage&&row.migration,row.id);for(const f of [...row.read,...row.write])assert.ok(sources.includes(f),row.id+":"+f);}
for(const [source,anchors] of [[w,["/avatars/upload","/events/save","/admin/events/add","/admin/events/edit","/admin/events/master-image-save","/admin/achievements/image-save","e.imageData=bytesBase64(bytes)","previous.imageData","JSON.stringify(imageChange?{...common,imageChange}:common)","INSERT INTO event_master_images","INSERT INTO achievement_badge_images"]],[m2,["image_data BLOB"]],[m12,["payload TEXT"]],[m14,["event_master_images","$.imageChange.data"]],[m68,["image_data BLOB"]],[a,["uploadTalentImage","setupRenewalBannerEditor","cms-media-upload","heroImage","thumbnailImage","avatarImages","seoImage"]]])for(const anchor of anchors)assert.ok(source.includes(anchor),anchor);
assert.equal(inv.entries.find(x=>x.id==="badge").storage,"private-kv");
assert.equal(inv.entries.find(x=>x.id==="participation-event").storage,"temporary-or-private-kv");
assert.ok(inv.entries.some(x=>x.id==="event-master-job"));
console.log("PASS MM-E1 inventory: 16 image paths/contexts, legacy storage anchors, private/public classification (not migration completion)");
