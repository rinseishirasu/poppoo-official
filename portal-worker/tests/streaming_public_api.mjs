import test from "node:test";
import assert from "node:assert/strict";
import {streamingPublicResponse,readPublicStreaming,createStreamingDatasetLoader} from "../streaming-public-api.mjs";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
test("public API denies disabled routes, foreign origins and writes; never caches",async()=>{
 let calls=0;const load=async()=>{calls++;return {ok:true,streams:[]}};
 const req=(method="GET",origin="https://poppoo.jp")=>new Request("https://portal.example.invalid/public/streaming",{method,headers:{Origin:origin}});
 assert.equal((await streamingPublicResponse(req(),{enabled:false,load})).status,404);
 assert.equal((await streamingPublicResponse(req("POST"),{enabled:true,load})).status,405);
 assert.equal((await streamingPublicResponse(req("GET","https://evil.invalid"),{enabled:true,load})).status,403);
 const r=await streamingPublicResponse(req(),{enabled:true,load});assert.equal(r.status,200);assert.equal(r.headers.get("Access-Control-Allow-Origin"),"https://poppoo.jp");assert.equal(r.headers.get("Cache-Control"),"no-store");assert.equal(calls,1);
 assert.equal((await streamingPublicResponse(req(),{enabled:true,load:async()=>{throw Error("private")}})).status,503);
});
test("public snapshot includes only eligible active streams and minimal fields",async t=>{
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);INSERT INTO accounts VALUES('a','m','member','active'),('b','n','member','suspended');");
 for(const p of ["0107_streaming_session_history.sql","0108_streaming_session_urls.sql"])sql.exec(readFileSync(new URL("../migrations/"+p,import.meta.url),"utf8"));
 const db={prepare:q=>({all:async()=>({results:sql.prepare(q).all()})})};
 const now=Date.parse("2026-12-13T20:30:00+09:00"),schedule={id:"s",memberId:"m",published:true,date:"2026-12-13",time:"20:00",endDate:"2026-12-13",endTime:"22:00"},talents=[{id:"m",published:true},{id:"n",published:true}];
 const input={schedules:[schedule,{...schedule,id:"n-s",memberId:"n"}],talents,now,watchEnabled:true,sessionEnabled:true};
 assert.deepEqual((await readPublicStreaming(db,input)).streams,[{memberId:"m",scheduleId:"s",state:"estimated",watchUrl:null}]);
 sql.prepare("INSERT INTO streaming_session_history VALUES(?,?,?,?,?,?,?,?)").run("m","s",1,"a","private-request","started",now-100,now+100);
 sql.prepare("INSERT INTO streaming_session_urls VALUES(?,?,?,?,?,?,?,?)").run("m","s",1,"a","private-url-request",1,now-50,"https://reality.app/viewer/123");
 assert.deepEqual((await readPublicStreaming(db,input)).streams,[{memberId:"m",scheduleId:"s",state:"self-reported",watchUrl:"https://reality.app/viewer/123"}]);
 assert.deepEqual((await readPublicStreaming(db,{...input,now:now+100})).streams,[]);
 sql.exec("INSERT INTO member_lifecycle_history VALUES('a',1,'paused')");
 assert.deepEqual((await readPublicStreaming(db,input)).streams,[]);
});

test("dataset loader coalesces requests, expires promptly and does not serve stale data on error",async()=>{
 let now=1000,calls=0;const load=createStreamingDatasetLoader({ttl:15000,clock:()=>now});
 const fixture={schedules:[],talents:[]};
 const fetch=async()=>{calls++;return fixture};
 assert.deepEqual(await Promise.all([load(fetch),load(fetch),load(fetch)]),[fixture,fixture,fixture]);assert.equal(calls,1);
 now+=14999;await load(fetch);assert.equal(calls,1);
 now+=1;await assert.rejects(load(async()=>{throw Error("offline")}),/offline/);
 await load(fetch);assert.equal(calls,2);
});
