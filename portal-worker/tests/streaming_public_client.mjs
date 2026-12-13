import test from "node:test";
import assert from "node:assert/strict";
import {parseStreamingSnapshot,createStreamingClient} from "../../assets/js/streaming.mjs";
const now=1000000;
const row={memberId:"m",scheduleId:"s",state:"self-reported",watchUrl:"https://reality.app/viewer/123"};
const payload={ok:true,generatedAt:now,streams:[row]};
test("safe, fresh snapshot only; never trust arbitrary URL",()=>{
 assert.deepEqual(parseStreamingSnapshot(payload,now),[row]);
 assert.equal(parseStreamingSnapshot({...payload,streams:[{...row,state:"estimated"}]},now)[0].watchUrl,null);
 assert.equal(parseStreamingSnapshot({...payload,streams:[{...row,watchUrl:"https://evil.invalid"}]},now)[0].watchUrl,null);
 assert.throws(()=>parseStreamingSnapshot(payload,now+120001));
 assert.throws(()=>parseStreamingSnapshot({...payload,streams:[row,row]},now));
});
test("single in-flight fetch, no credentials, hidden tab cancellation and failure clears data",async()=>{
 const doc=new EventTarget();doc.hidden=false;let calls=0,fail=false;const updates=[];
 const client=createStreamingClient({endpoint:"https://portal.example.invalid/public/streaming",doc,clock:()=>now,fetcher:async(url,opts)=>{calls++;assert.equal(opts.credentials,"omit");assert.equal(opts.cache,"no-store");if(fail)throw Error("offline");return new Response(JSON.stringify(payload));},onUpdate:rows=>updates.push(rows)});
 try{
 client.start();client.start();await client.refresh();await new Promise(r=>setImmediate(r));assert.equal(calls,1);assert.deepEqual(updates.at(-1),[row]);
 doc.hidden=true;doc.dispatchEvent(new Event("visibilitychange"));assert.deepEqual(updates.at(-1),[]);await client.refresh();assert.equal(calls,1);
 fail=true;doc.hidden=false;doc.dispatchEvent(new Event("visibilitychange"));await new Promise(r=>setImmediate(r));assert.equal(calls,2);assert.deepEqual(updates.at(-1),[]);
 }finally{client.stop();}
});
