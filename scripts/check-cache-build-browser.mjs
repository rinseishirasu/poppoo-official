// Test the actual staged Pages artifact, not the unversioned source tree.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import {chromium} from "playwright";
const root=path.resolve(process.argv[2]||"");
assert.ok(process.argv[2],"artifact root required");
const types={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".jpg":"image/jpeg",".webp":"image/webp"};
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  const file=path.resolve(root,"."+pathname);
  if(!file.startsWith(root+path.sep))throw Error("path");
  const bytes=await fs.readFile(file);
  res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream","Cache-Control":path.extname(file)===".html"?"no-cache":"public, max-age=3600"});res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({colorScheme:"dark",viewport:{width:375,height:800}});
 await context.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
 const page=await context.newPage(),errors=[],failed=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("response",r=>{if(r.url().startsWith(base+"/")&&/\/assets\/(?:js|css)\//.test(r.url())&&!r.ok())failed.push(r.url())});
 const html=await fs.readdir(root);
 const share=html.find(n=>/^share-member-.*\.html$/.test(n));
 const pages=["index.html","about.html","talents.html","schedule.html","news.html","activity.html","anniversary.html","policy.html","lang-en.html",...(share?[share]:[])];
 let version;
 for(const file of pages){
  const resp=await page.goto(base+"/"+file,{waitUntil:"networkidle"});assert.equal(resp.status(),200,file);
  await page.waitForFunction(()=>document.documentElement.dataset.poppooDesign==="renewal"&&Array.from(document.styleSheets).some(s=>s.href&&new URL(s.href).pathname.endsWith("/appearance.css")));
  const refs=await page.evaluate(()=>[...document.querySelectorAll('script[src],link[rel~="stylesheet"][href]')].map(e=>new URL(e.src||e.href,location.href)).filter(u=>u.origin===location.origin&&/\/assets\/(?:css|js)\//.test(u.pathname)).map(u=>({path:u.pathname,version:u.searchParams.get("v")})));
  assert.ok(refs.length>=5,file+" local assets missing");
  for(const ref of refs){assert.match(ref.version||"",/^[a-f0-9]{24}$/,JSON.stringify(ref));version??=ref.version;assert.equal(ref.version,version);}
  for(const name of ["shared-renewal.css","design-system.css","appearance.css"])assert.ok(refs.some(r=>r.path.endsWith("/"+name)),file+" dynamic CSS missing "+name);
  assert.deepEqual(errors,[],file);assert.deepEqual(failed,[],file);
 }
 console.log("PASS staged versioned CSS/JS including dynamic appearance, localized and generated detail pages",version);
 await context.close();
 // Live state fixture: use the staged bundle, no real API or production writes.
 const live=await browser.newContext({colorScheme:"dark",viewport:{width:375,height:800},reducedMotion:"reduce",timezoneId:"Asia/Tokyo"});
 try{
  const members=JSON.parse(await fs.readFile(path.join(root,"data/talents.json"),"utf8")).filter(t=>t.published===true&&t.isRetired!==true&&/^[A-Za-z0-9_-]+$/.test(t.id));
  assert.ok(members.length>=2);
  const member=members[0],guest=members[1];
  const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const schedule={id:"live-fixture",memberId:member.id,published:true,date,time:"12:00",endDate:date,endTime:"23:59",title:"LIVE fixture",platform:"REALITY"};
  const adhoc={memberId:guest.id,scheduleId:"adhoc-00000000-0000-4000-8000-000000000001",state:"self-reported",watchUrl:"https://reality.app/viewer/456"};
  let state="live",calls=0;
  await live.route("**/*",async route=>{
   const u=new URL(route.request().url());
   if(u.pathname==="/public/streaming"){
    calls++;
    if(state==="offline")return route.fulfill({status:503,headers:{"Access-Control-Allow-Origin":"*"},body:"{}"});
    const streams=state==="ended"?[]:state==="estimated"?[{memberId:member.id,scheduleId:schedule.id,state:"estimated",watchUrl:"https://reality.app/viewer/123"}]:[{memberId:member.id,scheduleId:schedule.id,state:"self-reported",watchUrl:"https://reality.app/viewer/123"},adhoc,...members.slice(2).map(t=>({memberId:t.id,scheduleId:"fixture-"+t.id,state:"estimated",watchUrl:null}))];
    return route.fulfill({json:{ok:true,generatedAt:Date.now(),streams},headers:{"Access-Control-Allow-Origin":"*"}});
   }
   if(u.origin!==base)return route.abort();
   if(u.pathname.endsWith("/data/schedule.json"))return route.fulfill({json:[schedule]});
   return route.continue();
  });
  const lp=await live.newPage(),liveErrors=[];lp.on("pageerror",e=>liveErrors.push(e.message));
  const open=async file=>{
   const before=calls;
   const module=lp.waitForResponse(r=>new URL(r.url()).pathname.endsWith("/assets/js/streaming.mjs"),{timeout:15000});
   await lp.goto(base+"/"+file,{waitUntil:"load"});
   const response=await module;assert.equal(response.status(),200);assert.equal(new URL(response.url()).searchParams.get("v"),version);
   await lp.waitForFunction(()=>document.querySelector(".pop-streaming-tag"),null,{timeout:15000});
   assert.equal(calls,before+1,"single initial request: "+file);
  };
  await open("index.html");assert.ok(await lp.locator(".pop-streaming-tag").count()>0);
  await open("talents.html");assert.equal(await lp.locator('.pop-streaming-slot[data-stream-member="'+member.id+'"] .pop-streaming-watch').getAttribute("href"),"https://reality.app/viewer/123");
  await open("talent.html?id="+encodeURIComponent(member.id));assert.equal(await lp.locator(".profile-intro .pop-streaming-watch").getAttribute("href"),"https://reality.app/viewer/123");
  await open("schedule.html");assert.equal(await lp.locator('[data-stream-schedule="live-fixture"] .pop-streaming-watch').getAttribute("href"),"https://reality.app/viewer/123");
  assert.equal(await lp.locator("#pop-adhoc-streaming .pop-streaming-watch").getAttribute("href"),adhoc.watchUrl);
  const refresh=async next=>{
   state=next;const before=calls;
   await lp.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
   await lp.waitForFunction(()=>!document.querySelector(".pop-streaming-tag"));
   const response=lp.waitForResponse(r=>new URL(r.url()).pathname==="/public/streaming",{timeout:15000});
   await lp.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
   await response;
   assert.ok(calls>before);
  };
  // Trigger a real lifecycle refresh; no 60-second sleeps.
  await refresh("estimated");await lp.waitForFunction(()=>document.querySelector(".pop-streaming-tag.is-estimated"));
  assert.equal(await lp.locator(".pop-streaming-watch").count(),0);
  await refresh("ended");assert.equal(await lp.locator(".pop-streaming-tag").count(),0);
  await refresh("live");await lp.waitForFunction(()=>document.querySelector(".pop-streaming-watch"));
  await refresh("offline");assert.equal(await lp.locator(".pop-streaming-watch").count(),0);
  assert.deepEqual(liveErrors,[]);
  console.log("PASS LIVE four pages, ad hoc, estimated, end and offline on staged mobile dark bundle");
 }finally{await live.close();}

}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
