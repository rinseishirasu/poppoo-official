import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {readPublicRanks,publicRankResponse} from "../liver-rank-public.mjs";
import {changeMemberRank} from "../liver-rank-store.mjs";
import {correctAdminRank} from "../liver-rank-admin-store.mjs";
import {parseRankSnapshot,createRankClient,renderRankSlot} from "../../assets/js/liver-rank.mjs";
import {renderStreamingSlot} from "../../assets/js/streaming.mjs";
const uid=n=>String(n).padStart(8,"0")+"-1111-4111-8111-111111111111";
const a={id:uid(1),member_id:"member-a",role:"member"},op={id:uid(2),role:"admin"};
const now=Date.parse("2026-12-16T00:00:00+09:00");
const talents=[{id:a.member_id,published:true}];
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE account_deletions(account_id TEXT);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);");
 sql.prepare("INSERT INTO accounts VALUES(?,?,?,'active')").run(a.id,a.member_id,a.role);
 sql.prepare("INSERT INTO accounts VALUES(?,NULL,'admin','active')").run(op.id);
 sql.exec(readFileSync(new URL("../migrations/0112_liver_rank_history.sql",import.meta.url),"utf8"));
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)})});
 return {sql,db:{prepare:q=>stmt(q)}};
}
test("public opt-in, source date, eligibility and revocation",async t=>{
 const {db,sql}=fixture(t);
 const read=(list=talents)=>readPublicRanks(db,list,now+100);
 assert.deepEqual((await read()).ranks,[]);
 await changeMemberRank(db,a,{action:"confirm",rank:"C2",requestId:uid(10),expectedRevision:0,schedule:{weekday:4}},now);
 assert.deepEqual((await read()).ranks,[]);
 await changeMemberRank(db,a,{action:"settings",publicOptIn:true,requestId:uid(11),expectedRevision:1},now+1);
 const expected=[{memberId:a.member_id,rank:"C2",confirmedDate:"2026-12-16"}];
 assert.deepEqual((await read()).ranks,expected);
 for(const list of [[],[{...talents[0],published:false}],[{...talents[0],isRetired:true}],[...talents,...talents]])assert.deepEqual((await read(list)).ranks,[]);
 sql.prepare("INSERT INTO member_lifecycle_history VALUES(?,1,'paused')").run(a.id);assert.deepEqual((await read()).ranks,[]);
 sql.prepare("INSERT INTO member_lifecycle_history VALUES(?,2,'active')").run(a.id);assert.deepEqual((await read()).ranks,expected);
 sql.prepare("INSERT INTO accounts VALUES(?,?,'member','suspended')").run(uid(3),a.member_id);assert.deepEqual((await read()).ranks,[]);
 sql.prepare("DELETE FROM accounts WHERE id=?").run(uid(3));
 await changeMemberRank(db,a,{action:"settings",publicOptIn:false,requestId:uid(12),expectedRevision:2},now+2);
 assert.deepEqual((await read()).ranks,[]);
});
test("proxy correction remains hidden through settings edits until member reconfirms",async t=>{
 const {db,sql}=fixture(t);
 const read=()=>readPublicRanks(db,talents,now+100);
 await changeMemberRank(db,a,{action:"confirm",rank:"C2",publicOptIn:true,requestId:uid(10),expectedRevision:0},now);
 await correctAdminRank(db,op,{targetId:a.id,expectedRevision:1,requestId:uid(20),rank:"A",reason:"確認"},now);
 assert.deepEqual((await read()).ranks,[]);
 await changeMemberRank(db,a,{action:"settings",schedule:{weekday:4},requestId:uid(11),expectedRevision:2},now);
 assert.deepEqual((await read()).ranks,[]);
 await changeMemberRank(db,a,{action:"confirm",rank:"A",requestId:uid(12),expectedRevision:3},now);
 assert.equal((await read()).ranks[0].rank,"A");
 sql.prepare("INSERT INTO account_deletions VALUES(?)").run(a.id);
 assert.deepEqual((await read()).ranks,[]);
});
test("replacement account cannot inherit public consent",async t=>{
 const {db,sql}=fixture(t);
 await changeMemberRank(db,a,{action:"confirm",rank:"B",publicOptIn:true,requestId:uid(10),expectedRevision:0},now);
 sql.prepare("DELETE FROM accounts WHERE id=?").run(a.id);
 const b={...a,id:uid(3)};sql.prepare("INSERT INTO accounts VALUES(?,?,?,'active')").run(b.id,b.member_id,b.role);
 await changeMemberRank(db,b,{action:"confirm",rank:"A",requestId:uid(11),expectedRevision:1},now+1);
 assert.deepEqual((await readPublicRanks(db,talents,now+100)).ranks,[]);
});
test("HTTP public response is read-only, origin restricted, no-store and fail closed",async()=>{
 const req=(method="GET",origin="https://poppoo.jp")=>new Request("https://portal.poppoo.jp/public/liver-ranks",{method,headers:{Origin:origin}});
 const load=async()=>({ok:true,generatedAt:now,ranks:[]});
 const res=await publicRankResponse(req(),{enabled:true,load});assert.equal(res.status,200);assert.equal(res.headers.get("cache-control"),"no-store");assert.equal(res.headers.get("access-control-allow-origin"),"https://poppoo.jp");assert.equal(res.headers.get("set-cookie"),null);
 assert.equal((await publicRankResponse(req("POST"),{enabled:true,load})).status,405);
 assert.equal((await publicRankResponse(req("GET","https://evil.example"),{enabled:true,load})).status,403);
 assert.equal((await publicRankResponse(req(),{enabled:false,load})).status,404);
 const err=await publicRankResponse(req(),{enabled:true,load:async()=>{throw Error("secret")}});assert.equal(err.status,503);assert.deepEqual(await err.json(),{ok:false});
});
const row={memberId:a.member_id,rank:"A",confirmedDate:"2026-12-16"};
const snapshot={ok:true,generatedAt:now,ranks:[row]};
test("snapshot rejects invalid, stale, duplicated, future date and unknown ranks",()=>{
 assert.equal(parseRankSnapshot(snapshot,now).get(a.member_id).rank,"A");
 for(const value of [{...snapshot,ranks:[row,row]},{...snapshot,ranks:[{...row,rank:"S"}]},{...snapshot,ranks:[{...row,confirmedDate:"2026-02-30"}]},{...snapshot,ranks:[{...row,confirmedDate:"2026-12-17"}]},{...snapshot,generatedAt:now-120001}])assert.throws(()=>parseRankSnapshot(value,now));
});
test("rank polling clears on failure and stop, never sends credentials",async()=>{
 const doc=new EventTarget();doc.hidden=false;
 let fail=false,options,seen=new Map();
 const c=createRankClient({endpoint:"https://portal.poppoo.jp/public/liver-ranks",doc,clock:()=>now,onUpdate:r=>{seen=r},fetcher:async(_,o)=>{options=o;return fail?new Response("",{status:503}):new Response(JSON.stringify(snapshot));}});
 try{
  c.start();await new Promise(resolve=>setImmediate(resolve));assert.equal(seen.get(a.member_id).rank,"A");assert.equal(options.credentials,"omit");assert.equal(options.cache,"no-store");
  fail=true;await c.refresh();assert.equal(seen.size,0);
 }finally{c.stop();}
 assert.equal(seen.size,0);
});
function node(doc){return {ownerDocument:doc,children:[],hidden:false,append(...n){this.children.push(...n)},replaceChildren(){this.children=[]},setAttribute(k,v){this[k]=v}}}
test("badge detail and stream slot coexist; clearing rank does not change watch link",()=>{
 const doc={createElement(){return node(doc)}},slot=node(doc),live=node(doc);
 renderRankSlot(slot,parseRankSnapshot(snapshot,now),{memberId:a.member_id,detail:true});
 assert.equal(slot.hidden,false);assert.equal(slot.children[0].children[0].textContent,"ランク A");
 renderStreamingSlot(live,[{memberId:a.member_id,scheduleId:"s1",state:"self-reported",watchUrl:"https://reality.app/viewer/123"}],{memberId:a.member_id});
 assert.equal(live.children[2].href,"https://reality.app/viewer/123");
 renderRankSlot(slot,new Map(),{memberId:a.member_id});assert.equal(slot.hidden,true);assert.equal(live.children[2].href,"https://reality.app/viewer/123");
});
