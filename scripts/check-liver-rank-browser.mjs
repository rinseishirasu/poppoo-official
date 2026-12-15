import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import http from "node:http";
import {chromium} from "playwright";
import {rankPageContent} from "../portal-worker/liver-rank-ui.mjs";
import {rankHistoryContent} from "../portal-worker/liver-rank-history-ui.mjs";
import {managerRankDetail} from "../portal-worker/liver-rank-manager.mjs";
import {adminRankDetail} from "../portal-worker/liver-rank-admin.mjs";
import {rankNewsAdminContent} from "../portal-worker/liver-rank-news-admin.mjs";
import {initialRankState} from "../portal-worker/liver-rank-model.mjs";
const root=path.resolve(fileURLToPath(new URL("../",import.meta.url)));
const {page:renderPage}=await import("data:text/javascript;base64,"+Buffer.from(readFileSync(path.join(root,"portal-worker/index.js"),"utf8")+"\nexport {page};").toString("base64"));
const now=Date.now(),uid="11111111-1111-4111-8111-111111111111";
const state={...initialRankState(),revision:2,rank:"A",confirmedAt:now,changedAt:now,recordedAt:now,publicOptIn:true,newsOptIn:true,schedule:{weekday:3,nextDate:"2026-12-23"}};
const history=rankHistoryContent({records:[{revision:1,rank:"B",action:"confirm",recordedAt:now-86400000},{revision:2,rank:"A",action:"confirm",recordedAt:now}]});
const row={targetId:uid,publicId:"fixture",slot:"primary",assignmentRevision:1,accountStatus:"active",lifecycle:"active",state};
test("real portal renderer: rank forms, history, NEWS management at mobile and desktop widths",async()=>{
 const browser=await chromium.launch();
 try{
 const tab=await browser.newPage();
 await tab.route("**/*",r=>r.abort());
 const screens=[["member","liverRank","member","",rankPageContent(state,()=>uid)+history],["manager","managerCenter","member","manager",managerRankDetail(row,"試験ライバー",()=>uid)+history],["admin","admin","admin","",adminRankDetail(row,"試験ライバー",()=>uid)+history],["admin","admin","admin","",rankNewsAdminContent([{id:"rank-a-"+"a".repeat(40),member_id:"fixture",state:"processing",confirmed_at:now,updated_at:now-1000000,candidate_sha:"b".repeat(40)}],{recovery:true,now})]];
 for(const [context,mode,role,scope,content] of screens){
  const res=renderPage(mode,"",200,content,role,scope);await tab.setContent(await res.text());
  for(const width of [320,390,768,1440]){await tab.setViewportSize({width,height:900});
   for(const theme of ["light","dark"]){
    await tab.evaluate(v=>document.documentElement.dataset.rbTheme=v,theme);
    const check=await tab.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,context:document.querySelector("[data-reborn]")?.getAttribute("data-reborn"),bad:[...document.querySelectorAll('form[method="post"]')].filter(f=>!f.querySelector('input[name="csrf"]')).length,chart:[...document.querySelectorAll("#rank-history svg")].every(e=>e.getBoundingClientRect().width<=innerWidth)}));
    assert.equal(check.context,context);assert.equal(check.bad,0);assert.ok(check.scroll<=check.width+2,JSON.stringify({context,width,theme,check}));assert.ok(check.chart);
   }
  }
 }
 }finally{await browser.close();}
});
const types={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".webp":"image/webp",".jpg":"image/jpeg"};
test("public directory and profile keep avatars and watch links while rank API becomes unavailable",async()=>{
 const server=http.createServer(async(req,res)=>{try{const p=path.resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));if(!p.startsWith(root+path.sep))throw Error();res.writeHead(200,{"Content-Type":types[path.extname(p)]||"application/octet-stream"});res.end(await fs.readFile(p));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+server.address().port;
 let browser;
 try{
 browser=await chromium.launch();
 const context=await browser.newContext({viewport:{width:390,height:800},locale:"ja-JP",reducedMotion:"reduce"});
 let fail=false;
 const member={id:"fixture",name:"試験ライバー",published:true,iconImage:"assets/image/poppoo-icon.png",catchphrase:"テスト"};
 await context.route("**/*",route=>{
  const u=new URL(route.request().url());
  const json=(body,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"Access-Control-Allow-Origin":"*"},body:JSON.stringify(body)});
  if(u.pathname==="/public/liver-ranks")return json(fail?{ok:false}:{ok:true,generatedAt:Date.now(),ranks:[{memberId:"fixture",rank:"A",confirmedDate:"2026-12-15"}]},fail?503:200);
  if(u.pathname==="/public/streaming")return json({ok:true,generatedAt:Date.now(),streams:[{memberId:"fixture",scheduleId:"adhoc-fixture",state:"self-reported",watchUrl:"https://reality.app/viewer/123"}]});
  if(!u.href.startsWith(base+"/"))return route.abort();
  if(u.pathname.endsWith("/data/talents.json"))return json([member]);
  return route.continue();
 });
 const tab=await context.newPage(),errors=[];tab.on("pageerror",e=>errors.push(e.message));
 for(const file of ["talents.html","talent.html?id=fixture"]){
  for(const width of [320,390,1440]){
   await tab.setViewportSize({width,height:900});await tab.goto(base+"/"+file);
   await tab.locator(".pop-liver-rank").first().waitFor({state:"visible"});
   await tab.locator(".pop-streaming-watch").first().waitFor({state:"visible"});
   assert.equal(await tab.locator(".pop-streaming-watch").first().getAttribute("href"),"https://reality.app/viewer/123");
   assert.ok(await tab.locator("img[src*='poppoo-icon.png']").count()>0);
   for(const scheme of ["light","dark"]){await tab.emulateMedia({colorScheme:scheme});assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),file+" "+width+" "+scheme);}
  }
 }
 fail=true;await tab.reload();await tab.locator(".pop-streaming-watch").first().waitFor({state:"visible"});
 await tab.waitForFunction(()=>!!document.querySelector(".pop-liver-rank-slot")&&document.querySelectorAll(".pop-liver-rank").length===0);
 assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
