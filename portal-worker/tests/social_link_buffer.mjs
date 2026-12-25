import test from "node:test";
import assert from "node:assert/strict";
import {createBufferClient,parseBufferRateLimits} from "../social-link-buffer.mjs";
const rates='"15m"; r=149; t=897, "24h"; r=599; t=86397, "30d"; r=999; t=2591997';
const channel={id:"official",service:"twitter",serviceId:"12345",isDisconnected:false,isLocked:false,isQueuePaused:false};
const success={__typename:"PostActionSuccess",post:{id:"remote",channelId:"official",status:"sending"}};
const response=(data,{status=200,rate=rates}={})=>new Response(JSON.stringify(data),{status,headers:rate===null?{}:{RateLimit:rate}});
const channelResponse=(patch={},options={})=>response({data:{channel:{...channel,...patch}}},options);
function fixture(replies,permits=[]){
 const calls=[];let count=0;
 const client=createBufferClient({apiKey:"fixture-secret",channelId:"official",serviceId:"12345",reserveRequest:async()=>{count++;return permits.length?permits.shift():true;},fetcher:async(url,opts)=>{
  calls.push({url,opts,body:JSON.parse(opts.body)});if(!replies.length)throw Error("Unexpected request");const r=replies.shift();if(r instanceof Error)throw r;return r;
 }});
 return {client,calls,count:()=>count};
}
test("SL03 rate header requires all three unique windows",()=>{
 assert.equal(parseBufferRateLimits(rates)["30d"].remaining,999);
 for(const v of [null,"",'"15m"; r=1; t=2',rates+', "30d"; r=1; t=2',rates.replace("999","-1")])assert.equal(parseBufferRateLimits(v),null);
});
test("SL03 pinned official X channel, variables and shareNow, accepted not published",async()=>{
 const f=fixture([channelResponse(),response({data:{createPost:success}})]);
 const text='Japanese 告知 "quoted" https://poppoo.jp/';
 assert.deepEqual(await f.client.createPost(text),{state:"accepted",providerId:"remote"});
 assert.equal(f.count(),2);assert.equal(f.calls.length,2);
 for(const c of f.calls){assert.equal(c.url,"https://api.buffer.com");assert.equal(c.opts.redirect,"error");assert.equal(c.opts.headers.Authorization,"Bearer fixture-secret");assert.equal(c.opts.method,"POST");}
 assert.equal(f.calls[1].body.query.includes(text),false);
 assert.deepEqual(f.calls[1].body.variables.input,{channelId:"official",text,schedulingType:"automatic",mode:"shareNow",assets:[],needsApproval:false});
});
test("SL03 wrong account, disconnected, locked, paused, unknown quota block mutations",async()=>{
 for(const r of [channelResponse({service:"instagram"}),channelResponse({serviceId:"999"}),channelResponse({id:"other"}),channelResponse({isDisconnected:true}),channelResponse({isLocked:true}),channelResponse({isQueuePaused:true}),channelResponse({}, {rate:null}),channelResponse({}, {rate:rates.replace("999","0")})]){
  const f=fixture([r]);assert.equal((await f.client.createPost("hello")).state,"not_attempted");assert.equal(f.calls.length,1);
 }
});
test("SL03 budget failure makes no mutation; all requests consume permits",async()=>{
 const a=fixture([], [false]);assert.deepEqual(await a.client.createPost("hello"),{state:"not_attempted",reason:"budget"});assert.equal(a.calls.length,0);
 const b=fixture([channelResponse()],[true,false]);assert.deepEqual(await b.client.createPost("hello"),{state:"not_attempted",reason:"budget"});assert.equal(b.calls.length,1);assert.equal(b.count(),2);
});
test("SL03 ambiguous mutation responses never automatically retry or leak errors",async()=>{
 for(const r of [new Error("fixture-secret"),response({}, {status:429}),response({}, {status:503}),response({errors:[{message:"fixture-secret"}]}),response({data:{createPost:{__typename:"UnexpectedError",message:"fixture-secret"}}}),response({data:{createPost:{...success,post:{...success.post,channelId:"other"}}}})]){
  const f=fixture([channelResponse(),r]);assert.deepEqual(await f.client.createPost("hello"),{state:"uncertain",reason:"ambiguous"});assert.equal(f.calls.length,2);
 }
});
test("SL03 explicit typed rejection distinguished from ambiguous send",async()=>{
 for(const type of ["InvalidInputError","LimitReachedError","UnauthorizedError","NotFoundError"]){
  const f=fixture([channelResponse(),response({data:{createPost:{__typename:type,message:"private"}}})]);assert.deepEqual(await f.client.createPost("hello"),{state:"rejected",reason:"provider_rejected"});
 }
});
test("SL03 read only status confirms sent only for matching automatic post",async()=>{
 const base={id:"remote",channelId:"official",status:"sent",sentAt:"2026-12-16T00:00:00Z",schedulingType:"automatic"};
 for(const [patch,state] of [[{},"published"],[{status:"sending"},"pending"],[{status:"error"},"provider_error"],[{channelId:"other"},"unknown"],[{id:"other"},"unknown"],[{schedulingType:"notification"},"unknown"],[{sentAt:null},"pending"]]){
  const f=fixture([response({data:{post:{...base,...patch}}})]);assert.equal((await f.client.readPost("remote")).state,state);assert.equal(f.calls.length,1);assert.match(f.calls[0].body.query,/^query /);
 }
});
