import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import http from "node:http";
import {chromium} from "playwright";
const root=path.resolve(fileURLToPath(new URL("../",import.meta.url))),types={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml",".mp3":"audio/mpeg"};
const server=http.createServer(async(req,res)=>{
 try{const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname),file=path.resolve(root,"."+pathname);
  if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
  const bytes=await fs.readFile(file);res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream"});res.end(bytes);
 }catch{res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 const members=JSON.parse(await fs.readFile(path.join(root,"data/talents.json"),"utf8"));
 const news=JSON.parse(await fs.readFile(path.join(root,"data/news.json"),"utf8"));
 const member=members.find(x=>x.published===true),article=news.find(x=>x.published===true);
 const routes=["index.html","talents.html","schedule.html","news.html","anniversary.html","about.html","audition.html","contact.html","policy.html","favorites.html","search.html","activity.html","events.html","projects.html",...(member?["talent.html?id="+encodeURIComponent(member.id)]:[]),...(article?["news-detail.html?id="+encodeURIComponent(article.id)]:[])];
 const context=await browser.newContext({viewport:{width:320,height:800},reducedMotion:"reduce",colorScheme:"light",locale:"ja-JP"});
 await context.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 const legacyWait=process.env.POPPOO_CI_LEGACY_WAIT==="1";
 console.log("CI_BROWSER_WAIT="+(legacyWait?"networkidle":"load+local-settle"));
 function createNavigator(page,errors){
  page.on("pageerror",e=>errors.push(e.message));
  // Track the requests of the fixture page, including asynchronously loaded
  // JSON, CSS and images. The public scripts load local datasets in chains.
  // Do not substitute DOMContentLoaded alone for the previous network wait.
  const pending=new Set();
  let lastActivity=performance.now();
  page.on("request",request=>{pending.add(request);lastActivity=performance.now()});
  const complete=request=>{pending.delete(request);lastActivity=performance.now()};
  page.on("requestfinished",complete);
  page.on("requestfailed",complete);
  async function settleFixture(){
   const deadline=performance.now()+30000;
   // A short quiet window handles chained data fetches and layout updates.
   // Keep a hard timeout and never proceed with outstanding requests.
   while(pending.size||performance.now()-lastActivity<125){
    if(performance.now()>=deadline)throw Error("Fixture requests did not settle: "+pending.size);
    await new Promise(resolve=>setTimeout(resolve,25));
   }
  }
  async function open(file,width,lang="ja"){
   await page.setViewportSize({width,height:800});
   const url=new URL(file,base+"/");url.searchParams.set("lang",lang);
   // Force a new document for fixture changes, even when only the fragment differs.
   await page.goto("about:blank");
   const response=await page.goto(url.href,{waitUntil:legacyWait?"networkidle":"load"});
   assert.equal(response.status(),200,file);
   await page.waitForFunction(()=>document.documentElement.dataset.poppooDesign==="renewal"&&!!document.querySelector("#site-header .nav")&&Array.from(document.styleSheets).some(s=>s.href?.endsWith("/design-system.css")));
   await page.evaluate(()=>document.fonts.ready);
   if(!legacyWait)await settleFixture();
   const bounds=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,header:document.querySelector("#site-header").getBoundingClientRect().width}));
   assert.ok(bounds.scroll<=bounds.viewport+2,JSON.stringify({file,width,lang,bounds}));
   assert.ok(bounds.header<=bounds.viewport+2,"header overflow");
   assert.deepEqual(errors,[],file+" runtime errors");
   console.log("PASS "+file+" "+width+"px "+lang);
  }
  return open;
 }
 const open=createNavigator(page,errors);
 const initialCases=[
  ...routes.map(file=>[file,320,"ja"]),
  ...["index.html","talents.html","schedule.html",...(member?["talent.html?id="+encodeURIComponent(member.id)]:[])].map(file=>[file,375,"ja"]),
  ...["en","ko","zh-Hant","zh-Hans","id","th"].map(lang=>["index.html",320,lang]),
  ...[768,1280,1440].map(width=>["index.html",width,"ja"])
 ];
 // Only the independent initial rendering matrix is parallelized. Every
 // later shared-state fixture, appearance transition and CMS test stays serial.
 const serialMatrix=legacyWait||process.env.POPPOO_CI_SERIAL_BROWSER==="1";
 if(serialMatrix){
  for(const args of initialCases)await open(...args);
 }else{
  const parallelism=2;
  const batches=Array.from({length:parallelism},(_,i)=>initialCases.filter((_,j)=>j%parallelism===i));
  const results=await Promise.allSettled(batches.map(async batch=>{
   const isolated=await browser.newContext({viewport:{width:320,height:800},reducedMotion:"reduce",colorScheme:"light",locale:"ja-JP"});
   try{
    await isolated.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
    const isolatedPage=await isolated.newPage(),isolatedErrors=[];
    const visit=createNavigator(isolatedPage,isolatedErrors);
    for(const args of batch)await visit(...args);
    assert.deepEqual(isolatedErrors,[]);
    return batch.length;
   }finally{await isolated.close()}
  }));
  for(const result of results)if(result.status==="rejected")throw result.reason;
  assert.equal(results.reduce((sum,result)=>sum+result.value,0),initialCases.length);
 }
 console.log("CI_BROWSER_INITIAL_MATRIX="+initialCases.length+" workers="+(serialMatrix?1:2));

 // LF05/LF06/LF07: real TOP cards, live and rank API fixtures, no external traffic.
 const liveContext=await browser.newContext({viewport:{width:320,height:800},reducedMotion:"reduce",colorScheme:"light",locale:"ja-JP"});
 try{
  const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const liveMembers=[
   {id:"lf-estimated",name:"長い活動名のテストメンバー",published:true,isManagement:true,joinDate:today,cohort:["1期生"]},
   {id:"lf-reported",name:"Reported member with long name",published:true,joinDate:today},
   {id:"lf-idle",name:"配信なし",published:true}
  ];
  let liveRows=[{memberId:"lf-estimated",scheduleId:"lf-1",state:"estimated"},{memberId:"lf-reported",scheduleId:"lf-2",state:"self-reported",watchUrl:"https://reality.app/viewer/123"}];
  const rankRows=[{memberId:"lf-estimated",rank:"A",confirmedDate:today},{memberId:"lf-reported",rank:"D3",confirmedDate:today}];
  let homeRows=[];
  const sample=await liveContext.newPage();
  const groupImages=await sample.evaluate(()=>[[1600,700],[640,1080]].map(([w,h])=>{
   const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext("2d");ctx.fillStyle="#28aedd";ctx.fillRect(0,0,w,h);
   return canvas.toDataURL().split(",")[1];
  }));
  await sample.close();
  await liveContext.route("**/*",route=>{
   const u=new URL(route.request().url()),json=value=>route.fulfill({json:value,headers:{"Access-Control-Allow-Origin":"*"}});
   if(u.pathname==="/public/streaming")return json({ok:true,generatedAt:Date.now(),streams:liveRows});
   if(u.pathname==="/public/liver-ranks")return json({ok:true,generatedAt:Date.now(),ranks:rankRows});
   if(u.origin!==base)return route.abort();
   if(u.pathname.endsWith("/data/talents.json"))return json(liveMembers);
   if(u.pathname.endsWith("/data/home.json"))return json(homeRows);
   if(u.pathname.endsWith("/data/settings.json")||u.pathname.endsWith("/data/schedule.json"))return json([]);
   if(u.pathname.endsWith("/assets/images/home/broken.png"))return route.fulfill({status:404,body:""});
   for(const [i,src] of groupImages.entries())if(u.pathname.endsWith("/assets/images/home/group-"+i+".png"))return route.fulfill({contentType:"image/png",body:Buffer.from(src,"base64")});
   return route.continue();
  });
  const lp=await liveContext.newPage(),liveErrors=[],visit=createNavigator(lp,liveErrors);
  for(const [width,lang,scheme] of [[320,"ja","light"],[375,"en","dark"],[390,"ja","light"],[430,"ja","dark"],[768,"en","light"],[1280,"ja","dark"]]){
   await lp.emulateMedia({colorScheme:scheme});
   await visit("index.html",width,lang);
   const cards=lp.locator("#home-talents");
   await cards.locator(".pop-streaming-tag.is-estimated").waitFor();
   await cards.locator(".pop-streaming-tag.is-reported").waitFor();
   await cards.locator(".pop-liver-rank").first().waitFor();
   assert.equal(await lp.locator("#home-featured :is(.home-mosaic-grid,.pop-spotlight-controls,.home-group-open)").count(),0);
   assert.equal(await lp.locator("#home-featured>img").getAttribute("src"),"assets/image/poppoo-icon.png");
   const stats=await cards.evaluate(el=>Array.from(el.querySelectorAll(".pop-member-card")).map(card=>{
    const bounds=card.getBoundingClientRect(),arrow=card.querySelector(".pop-member-arrow").getBoundingClientRect();
    const children=Array.from(card.querySelectorAll("h3,.talent-badges,.pop-liver-rank,.pop-streaming-slot:not([hidden])")).map(node=>{
     const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top};
    });
    const slot=card.querySelector(".pop-streaming-slot"),tag=slot?.querySelector(".pop-streaming-tag"),note=slot?.querySelector(".pop-streaming-note");
    return {bounds:{left:bounds.left,right:bounds.right},arrowBottom:arrow.bottom,children,active:!slot?.hidden,tagWidth:tag?.getBoundingClientRect().width||0,noteWidth:note?.getBoundingClientRect().width||0,watch:slot?.querySelectorAll("a").length||0,nested:card.querySelectorAll("a a").length};
   }));
   assert.equal(stats.length,3);
   for(const s of stats){
    assert.ok(s.children.every(x=>x.left>=s.bounds.left-1&&x.right<=s.bounds.right+1&&x.top>=s.arrowBottom-1),JSON.stringify(s));
    if(s.active)assert.ok(s.tagWidth>=65&&s.noteWidth>=65,JSON.stringify(s));
    assert.equal(s.nested,0,"no nested watch anchor");
   }
   assert.equal(stats.filter(s=>s.active).length,2);
   assert.equal(stats.filter(s=>s.watch===1).length,1);
   assert.deepEqual(liveErrors,[]);
   console.log("PASS LF07 live + rank member cards "+width+"px "+lang+" "+scheme);
  }
  liveRows=[];await visit("index.html",375);
  await lp.locator("#home-talents .pop-liver-rank").first().waitFor();
  assert.equal(await lp.locator("#home-talents .pop-streaming-slot:not([hidden])").count(),0);
  console.log("PASS LF07 inactive live slots hidden; rank retained");

  for(const [i,width,scheme] of [[0,320,"dark"],[1,1440,"light"],[0,1440,"dark"],[1,375,"light"]]){
   const src="assets/images/home/group-"+i+".png";
   homeRows=[{published:true,heroImage:src,featuredIds:["lf-idle"]}];
   await lp.emulateMedia({colorScheme:scheme});await visit("index.html",width);
   const group=lp.locator("#home-featured"),openArt=group.locator(".home-group-open");
   await openArt.waitFor();
   assert.equal(await group.locator("img").count(),1);
   assert.equal(await group.locator("img").getAttribute("src"),src);
   assert.match(await group.locator("img").getAttribute("alt"),/全メンバー/);
   assert.equal(await group.locator("a,.pop-spotlight-controls,.home-mosaic-member").count(),0);
   assert.equal(await lp.locator("#home-talents h3").first().textContent(),"配信なし");
   assert.equal(await lp.locator("#home-talents .pop-member-card").count(),3);
   const checkImage=async locator=>{
    const box=await locator.evaluate(async img=>{
     await img.decode();
     const r=img.getBoundingClientRect();
     return {fit:getComputedStyle(img).objectFit,natural:img.naturalWidth,width:r.width,height:r.height,left:r.left,right:r.right,viewport:innerWidth};
    });
    assert.ok(box.natural>0&&box.fit==="contain"&&box.width>0&&box.height>0&&box.left>=-1&&box.right<=box.viewport+1,JSON.stringify(box));
   };
   await checkImage(openArt.locator("img"));
   const frameHeight=await openArt.evaluate(el=>el.offsetHeight);
   await openArt.focus();await lp.keyboard.press("Enter");
   const viewer=lp.locator("dialog.home-group-viewer[open]");
   await viewer.waitFor();await checkImage(viewer.locator("img"));
   assert.equal(await openArt.evaluate(el=>el.offsetHeight),frameHeight);
   assert.equal(await lp.locator('img[src="'+src+'"]').count(),1);
   if(i===0)await lp.keyboard.press("Escape");else await viewer.locator("button").click();
   await viewer.waitFor({state:"detached"});
   await checkImage(openArt.locator("img"));
   assert.ok(await openArt.evaluate(b=>document.activeElement===b));
   assert.deepEqual(liveErrors,[]);
  }
  for(const row of [{published:true,heroImage:"assets/images/home/broken.png"},{published:true,heroImage:"https://example.invalid/group.png"},{published:false,heroImage:"assets/images/home/group-0.png"}]){
   homeRows=[row];await visit("index.html",390);
   assert.equal(await lp.locator("#home-featured>img").getAttribute("src"),"assets/image/poppoo-icon.png");
   assert.equal(await lp.locator("#home-featured button").count(),0);
  }
  console.log("PASS TOP group art, uncropped wide and tall images, viewer, focus, picks and safe fallback");
 }finally{await liveContext.close();}

 await open("index.html",320);
 const toggle=page.locator("#site-header .menu-toggle"),nav=page.locator("#main-navigation");
 await toggle.click();assert.equal(await toggle.getAttribute("aria-expanded"),"true");
 const group=nav.locator("details").first();await group.locator("summary").click();assert.equal(await group.getAttribute("open"),"");
 const expanded=await nav.boundingBox();assert.ok(expanded&&expanded.x>=-1&&expanded.x+expanded.width<=321,"mobile expanded navigation overflow");
 await page.keyboard.press("Escape");assert.equal(await group.getAttribute("open"),null);
 await page.keyboard.press("Escape");assert.equal(await toggle.getAttribute("aria-expanded"),"false");
 const sizes=await page.locator("#site-header .menu-toggle, #site-header .pop-search-link").evaluateAll(els=>els.map(el=>({w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height})));
 assert.ok(sizes.every(s=>s.w>=44&&s.h>=44),"touch targets");
 const mode=await page.evaluate(()=>({scroll:getComputedStyle(document.documentElement).scrollBehavior,animation:getComputedStyle(document.querySelector(".pop-hero-copy")).animationName}));
 assert.equal(mode.scroll,"auto");assert.equal(mode.animation,"none");
 await page.emulateMedia({reducedMotion:"no-preference"});
 await page.evaluate(()=>document.querySelector(".pop-hero-copy").classList.add("pop-reveal-active"));
 assert.equal(await page.locator(".pop-hero-copy").evaluate(el=>getComputedStyle(el).animationName),"popRenewalEnter");
 await page.emulateMedia({reducedMotion:"reduce"});
 await page.waitForFunction(()=>!document.querySelector(".pop-reveal-active"));
 assert.equal(await page.locator(".pop-hero-copy").evaluate(el=>getComputedStyle(el).animationName),"none");
 assert.deepEqual(errors,[]);
 console.log("PASS mobile menu keyboard/touch, reduced motion and runtime preference switching");

 // D09: automatic system preference, manual override, persistence and cross-tab synchronization.
 await page.emulateMedia({colorScheme:"dark"});
 await page.waitForFunction(()=>document.documentElement.dataset.poppooColorScheme==="dark");
 const appearance=page.locator("#site-footer [data-poppoo-appearance-select]");
 assert.equal(await appearance.inputValue(),"system");
 await page.waitForFunction(()=>Array.from(document.styleSheets).some(s=>s.href?.endsWith("/appearance.css")));
 const colors=await page.evaluate(()=>{const s=getComputedStyle(document.documentElement);return Object.fromEntries(["text","bg","surface","soft","muted","action","action-hover","on-action","success","success-bg","warning","warning-bg","danger","danger-bg"].map(k=>[k,s.getPropertyValue("--pop-ui-"+k).trim()]))});
 const lum=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 for(const [a,b] of [["text","bg"],["text","surface"],["muted","surface"],["muted","soft"],["action","surface"],["on-action","action"],["on-action","action-hover"],["success","success-bg"],["warning","warning-bg"],["danger","danger-bg"]]){
  const x=lum(colors[a]),y=lum(colors[b]);assert.ok((Math.max(x,y)+.05)/(Math.min(x,y)+.05)>=4.5,a+"/"+b);
 }
 assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),"rgb(16, 27, 44)");
 await appearance.selectOption("light");
 assert.equal(await page.locator("html").getAttribute("data-poppoo-color-scheme"),"light");
 await open("news.html",320);
 assert.equal(await page.locator("html").getAttribute("data-poppoo-color-scheme"),"light");
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("dark");
 for(const file of routes){await open(file,320);assert.equal(await page.locator("html").getAttribute("data-poppoo-color-scheme"),"dark")}
 await open("index.html",1440);
 assert.equal(await page.locator("#main-navigation [data-poppoo-appearance-select]").inputValue(),"dark");
 await page.emulateMedia({colorScheme:"light"});
 assert.equal(await page.locator("html").getAttribute("data-poppoo-color-scheme"),"dark");
 const other=await context.newPage();
 await other.goto(base+"/index.html",{waitUntil:"networkidle"});
 assert.equal(await other.locator("html").getAttribute("data-poppoo-color-scheme"),"dark");
 await page.locator("#site-header .menu-toggle").click();
 await page.locator("#main-navigation [data-poppoo-appearance-select]").selectOption("system");
 await other.waitForFunction(()=>document.documentElement.dataset.poppooAppearance==="system");
 await other.close();
 await page.waitForFunction(()=>document.documentElement.dataset.poppooColorScheme==="light");
 await page.emulateMedia({colorScheme:"dark"});
 await page.waitForFunction(()=>document.documentElement.dataset.poppooColorScheme==="dark");
 await page.emulateMedia({colorScheme:"light"});
 await page.waitForFunction(()=>document.documentElement.dataset.poppooColorScheme==="light");
 assert.deepEqual(errors,[]);
 console.log("PASS D09 system/manual/persistence, cross-tab, dark routes and token contrast");


 // Phase 2-B: local fixtures only, never call the production publishing API.
 const order=["hero","banners","today","events","members","news","schedule","projects","contents","about","join"];
 const custom=["hero","today","news","members","schedule","join","about","events","banners","projects","contents"];
 let config=[{published:true,renewalCms:{version:1,layout:{order:custom,hidden:["about","events"]}}}];
 await context.route("**/data/settings.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify(config)}));
 await context.route("**/data/home.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify([{published:true,hideNews:true,hideJoin:true}])}));
 const fixtureDay=await page.evaluate(()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10));
 await context.route("**/data/talents.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify([{id:"fixture",name:"Fixture Member",published:true}])}));
 await context.route("**/data/schedule.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify([{id:"visible",memberId:"fixture",date:fixtureDay,time:"09:00",title:"Visible fixture",published:true},{id:"private",memberId:"fixture",date:fixtureDay,time:"10:00",title:"Private fixture",published:false},{id:"missing",memberId:"unknown",date:fixtureDay,time:"11:00",title:"Missing member",published:true}])}));
 await open("index.html",320,"en");
 await page.waitForFunction(()=>document.querySelector("main").dataset.cmsLayout==="custom");
 assert.deepEqual(await page.locator("main > [data-cms-section]").evaluateAll(els=>els.map(e=>e.dataset.cmsSection)),custom);
 assert.equal(await page.locator('[data-cms-section="about"]').isVisible(),false);
 assert.equal(await page.locator('[data-cms-section="news"]').isVisible(),true);
 assert.equal(await page.locator('[data-cms-section="join"]').isVisible(),true);
 assert.equal(await page.locator("#home-today-title").textContent(),"Today's streams");
 assert.equal(await page.locator("#home-today-list .home-today-card").count(),1);
 assert.match(await page.locator("#home-today-list").textContent(),/Visible fixture/);
 assert.equal(await page.locator(".home-today-time strong").textContent(),"09:00");
 assert.equal(await page.locator("#home-official-x").isVisible(),false);
 assert.doesNotMatch(await page.locator("#home-today-list").textContent(),/Private fixture|Missing member/);
 assert.equal(await page.locator('[data-cms-section="schedule"] h2').textContent(),"Streams from tomorrow");
 assert.equal(await page.locator("#schedule-list .schedule-item").count(),0);
 assert.match(await page.locator("#schedule-list").textContent(),/No streams scheduled from tomorrow/);
 config=[{published:true,renewalCms:{version:1,layout:{order,hidden:["today"]}}}];
 await open("index.html",320,"en");
 assert.equal(await page.locator('[data-cms-section="today"]').isVisible(),false);
 assert.deepEqual(await page.locator("#schedule-list .schedule-title").allTextContents(),["Visible fixture"]);

 config=[{published:true,renewalCms:{version:1,layout:{order,hidden:["news"]}}}];
 await open("index.html",320);
 await page.waitForFunction(()=>document.querySelector("main").dataset.cmsLayout==="default");
 assert.equal(await page.locator('[data-cms-section="news"]').isVisible(),false);
 config=[{published:true,renewalCms:{version:1,layout:{order:custom,hidden:["about"]}}}];
 await open("index.html",1440);
 assert.equal(await page.locator('[data-cms-section="news"]').isVisible(),true);
 const adminPage=await context.newPage(),adminErrors=[];
 adminPage.on("pageerror",e=>adminErrors.push(e.message));
 await adminPage.setViewportSize({width:1280,height:800});
 await adminPage.goto(base+"/admin.html",{waitUntil:"networkidle"});
 assert.equal(await adminPage.locator('meta[name="poppoo-media-intake-mode"]').getAttribute("content"),"kv-required");
 assert.equal(await adminPage.locator("#cms-media-files").count(),0);
 assert.equal(await adminPage.locator("#cms-media-upload-folder").count(),0);
 assert.equal(await adminPage.locator("#cms-media-upload").textContent(),"ポータル画像管理を開く");

 if(!await adminPage.locator("#cms-sidebar").isVisible())await adminPage.locator("#cms-sidebar-toggle").click();
 await adminPage.locator('[data-kind="settings"]').click();
 const editor=adminPage.locator("[data-renewal-layout-editor]");
 await editor.waitFor();
 assert.equal(await editor.locator("[data-layout-enabled]").isChecked(),true);
 assert.equal(await editor.locator('[data-layout-visible="news"]').isDisabled(),true);
 await editor.locator('[data-layout-section="news"] [data-layout-move="-1"]').click();
 assert.equal(await editor.locator("[data-layout-section]").nth(1).getAttribute("data-layout-section"),"news");
 await editor.locator('[data-layout-visible="events"]').uncheck();
 assert.equal(await editor.locator('[data-layout-visible="events"]').isChecked(),false);
 assert.equal(await adminPage.locator("#publish-button").isDisabled(),true);
 assert.deepEqual(adminErrors,[]);
 assert.equal(await adminPage.locator('[name="officialXUrl"]').inputValue(),"");
 await adminPage.close();
 // Official X: only local mocked data; no real account or external network requests.
 config=[{published:true,officialXUrl:"https://x.com/fixture_only",officialXEmbed:true}];
 // Legacy hideNews also hides its nested official X region; test this separately.
 await open("index.html",320,"en");
 assert.equal(await page.locator("#home-official-x").isVisible(),false);
 config=[{...config[0],renewalCms:{version:1,layout:{order,hidden:[]}}}];
 await open("index.html",320,"en");
 await page.waitForFunction(()=>document.querySelector("main").dataset.cmsLayout==="custom");
 await page.locator("#home-official-x").waitFor({state:"visible"});
 assert.equal(await page.locator("#home-official-x").isVisible(),true);
 assert.equal(await page.locator("#home-official-x a").first().getAttribute("href"),"https://x.com/fixture_only");
 assert.equal(await page.locator('script[src="https://platform.twitter.com/widgets.js"]').count(),0);
 await page.locator("#home-official-x button").click();
 assert.equal(await page.locator('script[src="https://platform.twitter.com/widgets.js"]').count(),1);
 assert.equal(await page.locator("#home-official-x a").first().isVisible(),true);
 config=[{published:true,officialXUrl:"https://evil.example/fixture",renewalCms:{version:1,layout:{order,hidden:[]}}}];
 await open("index.html",320);
 assert.equal(await page.locator("#home-official-x").isVisible(),false);
 console.log("PASS official X optional profile and consent-triggered widget fallback");
 console.log("PASS Phase 2-B custom and fallback layout, required routes, public today list, localized labels, admin controls");

 // Phase 2-C: fixtures only, never publish or upload to GitHub.
 const startAt=new Date(Date.now()-86400000).toISOString().replace(/\.\d{3}Z$/,"Z"),endAt=new Date(Date.now()+86400000).toISOString().replace(/\.\d{3}Z$/,"Z");
 const banner={id:"fixture-banner",title:"Banner fixture",alt:"Banner image",image:"assets/images/home/fixture.png",url:"news.html",sortOrder:10,startAt,endAt,published:true};
 config=[{published:true,renewalCms:{version:1,layout:{order,hidden:[]},banners:[banner,{...banner,id:"first-banner",sortOrder:1},{...banner,id:"expired-banner",startAt:"2000-01-01T00:00:00Z",endAt:"2000-01-02T00:00:00Z"}]}}];
 await open("index.html",320,"en");
 await page.locator("#home-banners").waitFor({state:"visible"});
 assert.deepEqual(await page.locator("[data-banner-id]").evaluateAll(els=>els.map(el=>el.dataset.bannerId)),["first-banner","fixture-banner"]);
 assert.equal(await page.locator("[data-banner-id]").first().getAttribute("href"),base+"/news.html?lang=en");
 assert.equal(await page.locator("[data-banner-id] img").first().getAttribute("alt"),"Banner image");
 config=[{published:true,renewalCms:{version:1,layout:{order,hidden:["banners"]},banners:[banner]}}];
 await open("index.html",320);assert.equal(await page.locator("#home-banners").isVisible(),false);
 config=[{published:true,renewalCms:{version:1,banners:[banner]}}];
 const bannerAdmin=await context.newPage(),bannerErrors=[];bannerAdmin.on("pageerror",e=>bannerErrors.push(e.message));await bannerAdmin.setViewportSize({width:1280,height:800});
 await bannerAdmin.goto(base+"/admin.html",{waitUntil:"networkidle"});if(!await bannerAdmin.locator("#cms-sidebar").isVisible())await bannerAdmin.locator("#cms-sidebar-toggle").click();await bannerAdmin.locator('[data-kind="settings"]').click();
 const be=bannerAdmin.locator("[data-renewal-banner-editor]");await be.waitFor();assert.equal(await be.locator("[data-banner-row]").count(),1);assert.equal(await be.locator('[data-banner-field="title"]').inputValue(),"Banner fixture");await be.locator("[data-banner-add]").click();assert.equal(await be.locator("[data-banner-row]").count(),2);await be.locator("[data-banner-remove]").last().click();assert.equal(await be.locator("[data-banner-row]").count(),1);assert.equal(await bannerAdmin.locator("#publish-button").isDisabled(),true);assert.deepEqual(bannerErrors,[]);await bannerAdmin.close();
 console.log("PASS Phase 2-C active banners, ordering, visibility, links, admin add/remove");
 // Phase 2-D: each palette and D09 independence; approved local fixture only.
 const season={id:"season-fixture",theme:"spring",startAt,endAt,published:true};
 for(const theme of ["spring","summer","autumn","winter"]){
  config=[{published:true,renewalCms:{version:1,themes:[{...season,theme}]}}];
  await open("index.html",320);await page.waitForFunction(t=>document.documentElement.dataset.poppooSeason===t,theme);
  await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("light");
  const light=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--pop-brand-soft").trim());assert.ok(light);
  await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("dark");
  assert.equal(await page.locator("html").getAttribute("data-poppoo-season"),theme);assert.equal(await page.locator("html").getAttribute("data-poppoo-color-scheme"),"dark");
  const dark=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--pop-brand-soft").trim());assert.notEqual(light,dark);
  await open("news.html",320);assert.equal(await page.locator("html").getAttribute("data-poppoo-season"),theme);assert.equal(await page.locator("html").getAttribute("data-poppoo-color-scheme"),"dark");
 }
 config=[{published:true,renewalCms:{version:1,themes:[{...season,startAt:"2000-01-01T00:00:00Z",endAt:"2000-01-02T00:00:00Z"}]}}];await open("index.html",320);assert.equal(await page.locator("html").getAttribute("data-poppoo-season"),"default");assert.equal(await page.locator("html").getAttribute("data-poppoo-color-scheme"),"dark");
 config=[{published:true,renewalCms:{version:1,themes:[season]}}];const themeAdmin=await context.newPage(),themeErrors=[];themeAdmin.on("pageerror",e=>themeErrors.push(e.message));await themeAdmin.setViewportSize({width:1280,height:800});await themeAdmin.goto(base+"/admin.html",{waitUntil:"networkidle"});if(!await themeAdmin.locator("#cms-sidebar").isVisible())await themeAdmin.locator("#cms-sidebar-toggle").click();await themeAdmin.locator('[data-kind="settings"]').click();const te=themeAdmin.locator("[data-renewal-theme-editor]");await te.waitFor();assert.equal(await te.locator("[data-theme-row]").count(),1);await te.locator('[data-theme-field="theme"]').selectOption("winter");assert.equal(await te.locator("[data-theme-preview]").getAttribute("data-theme-preview"),"winter");await te.locator("[data-theme-add]").click();assert.equal(await te.locator("[data-theme-row]").count(),2);await te.locator("[data-theme-remove]").last().click();assert.equal(await te.locator("[data-theme-row]").count(),1);assert.equal(await themeAdmin.locator("#publish-button").isDisabled(),true);assert.deepEqual(themeErrors,[]);await themeAdmin.close();
 console.log("PASS Phase 2-D seasonal palette, expiry, D09 independence, theme editor");
 // Phase 2-E: preserve approved policies, recruitment status, history and article routes.
 config=[];await open("policy.html",320,"en");assert.equal(await page.locator("#policy-guide-heading").textContent(),"Site usage guidelines");assert.equal(await page.locator('.public-info-summary a[href="#rules"]').count(),1);assert.equal(await page.locator("#rules").count(),1);
 await open("audition.html",320);assert.equal(await page.locator(".audition-status").isVisible(),true);assert.equal(await page.locator(".audition-status a").count(),0);assert.equal(await page.locator("#join-index-title").isVisible(),true);
 config=[{published:true,applicationUrl:"https://example.invalid/apply"}];await open("audition.html",320);assert.equal(await page.locator(".audition-status a").getAttribute("href"),"https://example.invalid/apply");
 config=[];await open("about.html",320);assert.equal(await page.locator("#about-history").isVisible(),true);assert.match(await page.locator("#about-history time").getAttribute("datetime"),/2026-11-25/);assert.equal(await page.locator("#about-history-news a").count(),1);assert.equal(await page.locator("#about-us img").getAttribute("src"),"assets/image/poppoo-icon.png");
 await context.route("**/data/news.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify([{id:"fixture-news",published:true,title:"Fixture A",date:"2026-12-01",category:"お知らせ",body:"A"},{id:"fixture-news2",published:true,title:"Fixture B",date:"2026-12-02",category:"活動情報",body:"B"},{id:"private-news",published:false,title:"Private",date:"2026-12-03",category:"お知らせ"}])}));
 await open("news.html",320);await page.locator("#news-category-shortcuts").waitFor({state:"visible"});assert.equal(await page.locator("#news-list .news-card").count(),2);assert.doesNotMatch(await page.locator("#news-list").textContent(),/Private/);await page.locator('[data-news-shortcut="お知らせ"]').click();assert.equal(await page.locator("#news-list .news-card").count(),1);assert.match(await page.locator("#news-list").textContent(),/Fixture A/);assert.equal(await page.locator('[data-news-shortcut="お知らせ"]').getAttribute("aria-pressed"),"true");await page.locator('[data-news-shortcut=""]').click();assert.equal(await page.locator("#news-list .news-card").count(),2);
 console.log("PASS Phase 2-E policy navigation, recruitment state, approved history and news category shortcuts");

 // Phase 2-F: combined local settings and draft roundtrip; no production endpoints.
 const combined={published:true,officialXUrl:"https://x.com/fixture_only",officialXEmbed:false,renewalCms:{version:1,layout:{order:custom,hidden:["about"]},banners:[banner],themes:[{...season,theme:"winter"}]}};
 config=[combined];
 await open("index.html",320,"en");
 await page.waitForFunction(()=>document.querySelector("main").dataset.cmsLayout==="custom"&&document.documentElement.dataset.poppooSeason==="winter");
 assert.equal(await page.locator("#home-banners").isVisible(),true);assert.equal(await page.locator("#home-official-x").isVisible(),true);assert.equal(await page.locator("#home-official-x button").count(),0);assert.equal(await page.locator('[data-cms-section="about"]').isVisible(),false);
 assert.deepEqual(await page.locator("main > [data-cms-section]").evaluateAll(els=>els.map(el=>el.dataset.cmsSection)),custom);
 assert.equal(await page.locator("html").getAttribute("data-poppoo-color-scheme"),"dark");
 await open("index.html",1440,"ja");assert.equal(await page.locator("#home-banners").isVisible(),true);
 const combinedAdmin=await context.newPage(),combinedErrors=[];combinedAdmin.on("pageerror",e=>combinedErrors.push(e.message));await combinedAdmin.setViewportSize({width:1280,height:800});await combinedAdmin.goto(base+"/admin.html",{waitUntil:"networkidle"});if(!await combinedAdmin.locator("#cms-sidebar").isVisible())await combinedAdmin.locator("#cms-sidebar-toggle").click();await combinedAdmin.locator('[data-kind="settings"]').click();
 await combinedAdmin.locator('[data-banner-field="title"]').fill("Edited local banner");await combinedAdmin.locator("#save-button").click();
 const draft=await combinedAdmin.evaluate(()=>JSON.parse(localStorage.getItem("poppoo-admin-draft-v1"))?.settings?.[0]);
 assert.ok(draft);assert.equal(draft.renewalCms.banners[0].title,"Edited local banner");assert.deepEqual(draft.renewalCms.layout,combined.renewalCms.layout);assert.deepEqual(draft.renewalCms.themes,combined.renewalCms.themes);assert.equal(draft.officialXUrl,combined.officialXUrl);assert.equal(draft.officialXEmbed,false);
 assert.equal(await combinedAdmin.locator("#publish-button").isDisabled(),true);assert.deepEqual(combinedErrors,[]);
 await combinedAdmin.evaluate(()=>{localStorage.removeItem("poppoo-admin-draft-v1");localStorage.removeItem("poppoo-admin-draft-v1-baseline")});await combinedAdmin.close();
 config=[{...combined,renewalCms:{...combined.renewalCms,themes:[season,{...season,id:"overlap"}]}}];
 await open("index.html",320);await page.waitForFunction(()=>document.querySelector("main").dataset.cmsLayout==="default");assert.equal(await page.locator("#home-banners").isVisible(),false);assert.equal(await page.locator("html").getAttribute("data-poppoo-season"),"default");assert.equal(await page.locator("#home-official-x").isVisible(),false);
 console.log("PASS Phase 2-F combined TOP, seasonal/appearance independence, local draft roundtrip and invalid configuration fallback");
 // Phase 3-B3: local profile fixture; never publish or upload.
 let tabMember={id:"fixture",name:"Fixture Member",nameEn:"Fixture Roman",bio:"Fixture biography",likes:"Fixture interests",tags:["Talk"],published:true,profileFormat:2,avatarImages:["assets/images/talents/fixture-look.png"]};
 await context.route("**/data/talents.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify([tabMember])}));
 await open("talent.html?id=fixture",320);
 const tabs=page.locator(".profile-renewal-tabs [role=tab]");
 const aboutTab=page.locator("#profile-tab-about"),activityTab=page.locator("#profile-tab-activity"),galleryTab=page.locator("#profile-tab-gallery");
 await aboutTab.waitFor({state:"visible"});
 assert.equal(await aboutTab.getAttribute("aria-selected"),"true");
 assert.equal(await page.locator(".profile-name-en").textContent(),"Fixture Roman");
 assert.equal(await page.locator("#profile-panel-about").isVisible(),true);
 assert.equal(await page.locator("#profile-panel-activity").isVisible(),false);
 assert.equal(await activityTab.isVisible(),true);
 await aboutTab.focus();await page.keyboard.press("ArrowRight");
 assert.equal(await activityTab.getAttribute("aria-selected"),"true");
 assert.equal(await page.locator("#profile-panel-about").isVisible(),false);
 assert.equal(await page.locator("#profile-panel-activity").isVisible(),true);
 await page.keyboard.press("Home");assert.equal(await aboutTab.getAttribute("aria-selected"),"true");
 await galleryTab.click();assert.equal(await galleryTab.getAttribute("aria-selected"),"true");
 assert.equal(await page.locator("#profile-panel-gallery").isVisible(),true);
 assert.equal(await page.locator('[role=tabpanel]:visible').count(),1);
 assert.equal(await tabs.evaluateAll(nodes=>nodes.filter(n=>n.tabIndex===0&&!n.hidden).length),1);
 await open("talent.html?id=fixture#profile-about",320);
 assert.equal(await aboutTab.getAttribute("aria-selected"),"true");
 await open("talent.html?id=fixture#profile-panel-activity",1440,"en");
 assert.equal(await activityTab.getAttribute("aria-selected"),"true");
 tabMember={...tabMember,hiddenSections:["gallery","activity","nameEn"]};
 await open("talent.html?id=fixture#profile-panel-gallery",320);
 assert.equal(await galleryTab.isVisible(),false);
 assert.equal(await page.locator(".profile-name-en").count(),0);
 assert.equal(await aboutTab.getAttribute("aria-selected"),"true");
 console.log("PASS Phase 3-B3 tab keyboard, section links, visibility and responsive layout");
 // Phase 3-B4: local image fixtures and approved profile privacy checks.
 const coverPath="assets/images/talents/fixture-header-12345678-1234-1234-1234-123456789abc.png";
 const portraitPath="assets/images/talents/fixture-icon.png";
 const imageFixture=await fs.readFile(path.join(root,"assets/image/poppoo-icon.png"));
 let coverMissing=false,coverRequests=0;
 await context.route("**/"+coverPath,route=>{coverRequests++;return route.fulfill(coverMissing?{status:404,body:""}:{contentType:"image/png",body:imageFixture})});
 await context.route("**/"+portraitPath,route=>route.fulfill({contentType:"image/png",body:imageFixture}));
 tabMember={...tabMember,hiddenSections:[],headerImage:coverPath,iconImage:portraitPath};
 await open("talent.html?id=fixture",320);
 await page.waitForFunction(()=>document.querySelector(".profile-renewal-cover img")?.naturalWidth>0);
 assert.equal(await page.locator(".profile-renewal-cover img").getAttribute("src"),coverPath);
 assert.equal(new URL(await page.locator(".profile-avatar img").getAttribute("src"),base+"/").href,new URL(portraitPath,base+"/").href);
 await open("talent.html?id=fixture",1440,"en");
 assert.equal(await page.locator(".profile-name-en").textContent(),"Fixture Roman");
 coverMissing=true;await open("talent.html?id=fixture",320);
 await page.waitForFunction(()=>!document.querySelector(".profile-renewal-cover img"));
 assert.equal(await page.locator(".profile-renewal-cover").isVisible(),true);
 coverMissing=false;const previousCoverRequests=coverRequests;
 tabMember={...tabMember,hiddenSections:["header","nameEn"]};
 await open("talent.html?id=fixture",320);
 assert.equal(await page.locator(".profile-renewal-cover img,.profile-name-en").count(),0);
 assert.equal(coverRequests,previousCoverRequests);
 tabMember={...tabMember,hiddenSections:[],headerImage:coverPath.replace("fixture-header","other-header")};
 await open("talent.html?id=fixture",320);
 assert.equal(await page.locator(".profile-renewal-cover img").count(),0);
 tabMember={id:"fixture",name:"Legacy member",published:true};
 await open("talent.html?id=fixture",320);
 assert.equal(await page.locator(".profile-renewal-cover").isVisible(),true);
 tabMember={...tabMember,published:false,nameEn:"Private",headerImage:coverPath};
 await open("talent.html?id=fixture",320);
 assert.equal(await page.locator(".profile-renewal-cover,.profile-name-en,.profile-renewal-tabs").count(),0);
 console.log("PASS Phase 3-B4 approved header, portrait priority, missing image, visibility and legacy profile");
 // Phase 3-C1b: category/date filtering, stable legacy order and failed-image handling.
 const lookPaths=["assets/images/talents/fixture-look-a.png","assets/images/talents/fixture-look-b.png","assets/images/talents/fixture-look-c.png"];
 await context.route("**/"+lookPaths[0],route=>route.fulfill({contentType:"image/png",body:imageFixture}));
 await context.route("**/"+lookPaths[1],route=>route.fulfill({status:404,body:""}));
 await context.route("**/"+lookPaths[2],route=>route.fulfill({contentType:"image/png",body:imageFixture}));
 tabMember={id:"fixture",name:"Fixture Member",published:true,profileFormat:2,avatarImages:lookPaths,lookbook:[{src:lookPaths[0],title:"First",category:"通常衣装",publishedDate:"2026-12-09"},{src:lookPaths[1],title:"Second",category:"季節衣装"},{src:lookPaths[2],description:"Legacy caption"}]};
 await open("talent.html?id=fixture#profile-panel-gallery",320);
 const lookPicker=page.locator("#lookbook-category-filter"),visibleLooks=page.locator(".avatar-lookbook-item:visible");
 await lookPicker.waitFor({state:"visible"});
 assert.equal(await visibleLooks.count(),3);
 assert.equal(await page.locator(".lookbook-date time").getAttribute("datetime"),"2026-12-09");
 await lookPicker.selectOption("1");
 await page.waitForFunction(()=>!!document.querySelector(".avatar-unavailable[data-look-index='1']"));
 assert.equal(await visibleLooks.count(),1);
 assert.match(await visibleLooks.textContent(),/Second/);
 assert.equal(await page.locator(".lookbook-filter-count").textContent(),"1 / 3");
 await lookPicker.selectOption("uncategorized");
 assert.equal(await visibleLooks.count(),1);
 assert.match(await visibleLooks.textContent(),/LOOK 03/);
 await lookPicker.selectOption("all");
 assert.equal(await visibleLooks.count(),3);
 await open("talent.html?id=fixture#profile-panel-gallery",1440,"en");
 assert.equal(await visibleLooks.count(),3);
 tabMember={...tabMember,lookbook:[{src:lookPaths[0],title:"First"}]};
 await open("talent.html?id=fixture#profile-panel-gallery",320);
 assert.equal(await lookPicker.count(),0);
 assert.equal(await visibleLooks.count(),3);
 tabMember={...tabMember,hiddenSections:["gallery"]};
 await open("talent.html?id=fixture",320);
 assert.equal(await page.locator(".avatar-lookbook-item,#lookbook-category-filter").count(),0);
 console.log("PASS Phase 3-C1b LOOKBOOK category/date, legacy fallback, failed image and responsive filtering");
 // Phase 3-C2: generated silent WAV fixture, never upload or access live audio.
 const voicePaths=["assets/audio/talents/fixture/intro.wav","assets/audio/talents/fixture/greeting.wav"];
 const samples=8000*8,wav=Buffer.alloc(44+samples*2);
 wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(samples*2,40);
 let voiceRequests=0,voiceMissing=false;
 for(const path of voicePaths)await context.route("**/"+path,route=>{voiceRequests++;return route.fulfill(voiceMissing?{status:404,body:""}:{contentType:"audio/wav",body:wav})});
 tabMember={id:"fixture",name:"Fixture Voice",published:true,profileFormat:2,bio:"Fixture biography",voiceIntro:voicePaths[0],voiceGreeting:voicePaths[1],voiceIntroText:"Fixture transcript"};
 await open("talent.html?id=fixture#profile-panel-voice",320);
 const players=page.locator(".profile-voice-item audio");
 assert.equal(await players.count(),2);assert.equal(voiceRequests,0);
 assert.equal(await players.first().getAttribute("preload"),"none");
 await page.locator(".profile-voice-transcript summary").click();assert.equal(await page.locator(".profile-voice-transcript p").textContent(),"Fixture transcript");
 await players.first().evaluate(a=>a.play());
 await page.waitForFunction(()=>document.querySelector("audio").currentTime>0);
 assert.equal(await page.locator(".profile-voice-state").first().textContent(),"再生中");
 await players.nth(1).evaluate(a=>a.play());
 await page.waitForFunction(()=>document.querySelectorAll("audio")[0].paused&&!document.querySelectorAll("audio")[1].paused);
 await page.waitForFunction(()=>document.querySelectorAll("audio")[1].currentTime>0&&!document.querySelectorAll(".profile-voice-restart")[1].disabled);
 await page.locator(".profile-voice-restart").nth(1).click();
 assert.equal(await players.nth(1).evaluate(a=>a.paused&&a.currentTime===0),true);
 await players.first().evaluate(a=>a.play());
 await page.locator("#profile-tab-about").click();
 assert.equal(await players.first().evaluate(a=>a.paused),true);
 await page.locator("#profile-tab-voice").click();
 assert.equal(await players.first().evaluate(a=>a.paused),true);
 await open("talent.html?id=fixture#profile-panel-voice",1440,"en");
 assert.equal(await players.count(),2);
 voiceMissing=true;
 await open("talent.html?id=fixture#profile-panel-voice",320);
 await players.first().evaluate(a=>a.play().catch(()=>{}));
 await page.locator(".profile-voice-error").first().waitFor({state:"visible"});
 assert.equal(await page.locator(".profile-voice-restart").first().isDisabled(),true);
 const priorVoiceRequests=voiceRequests;tabMember={...tabMember,hiddenSections:["voice"]};
 await open("talent.html?id=fixture",320);
 assert.equal(await players.count(),0);assert.equal(voiceRequests,priorVoiceRequests);
 tabMember={...tabMember,hiddenSections:[],voiceIntro:"assets/audio/talents/other/intro.wav",voiceGreeting:""};
 await open("talent.html?id=fixture",320);
 assert.equal(await players.count(),0);assert.equal(voiceRequests,priorVoiceRequests);
 console.log("PASS Phase 3-C2 native voice controls, no preload, playback isolation, restart, error and privacy");
 // M07: directory shortcuts, approved Roman name and hidden/retired member safety.
 await context.unroute("**/data/talents.json*");
 const directoryFixtures=[
 {id:"directory-a",name:"Alpha",nameEn:"Roman Alpha",cohort:["1期生"],published:true,profileFormat:2},
 {id:"directory-b",name:"Beta",nameEn:"Hidden Roman",hiddenSections:["nameEn"],cohort:["2期生"],published:true,profileFormat:2},
 {id:"directory-retired",name:"Retired",nameEn:"Roman Retired",isRetired:true,cohort:["1期生"],published:true,profileFormat:2},
 {id:"directory-private",name:"Private",cohort:["1期生"],published:false,profileFormat:2}
 ];
 await context.route("**/data/talents.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify(directoryFixtures)}));
 await open("talents.html",320);
 const directoryCards=page.locator("#talent-grid .talent-card"),directorySearch=page.locator("#talent-search"),quick=page.locator(".member-cohort-quick button");
 assert.equal(await directoryCards.count(),2);
 assert.equal(await page.locator(".member-directory-name-en").count(),1);
 assert.equal(await page.locator(".member-directory-name-en").textContent(),"Roman Alpha");
 assert.equal(await quick.count(),3);
 await page.locator('[data-cohort-quick="1期生"]').click();
 assert.equal(await directoryCards.count(),1);
 assert.match(await directoryCards.textContent(),/Alpha/);
 assert.equal(await page.locator('[data-cohort-quick="1期生"]').getAttribute("aria-pressed"),"true");
 assert.equal(new URL(page.url()).searchParams.get("cohort"),"1期生");
 await page.locator('[data-cohort-quick=""]').click();
 await directorySearch.fill("Roman Alpha");assert.equal(await directoryCards.count(),1);
 await directorySearch.fill("Hidden Roman");assert.equal(await directoryCards.count(),0);
 await directorySearch.fill("Roman Retired");assert.equal(await directoryCards.count(),0);
 await directorySearch.fill("");
 await page.locator('[data-member-view="list"]').click();
 assert.equal(await directoryCards.count(),2);
 await open("talents.html?cohort="+encodeURIComponent("2期生"),1440,"en");
 assert.equal(await directoryCards.count(),1);
 assert.match(await directoryCards.textContent(),/Beta/);
 console.log("PASS Phase 3-D1 directory approved Roman name, cohort filters, retired and hidden exclusion");
 // M08/M09: local schedule and anniversary fixtures with JST calendar dates.
 const jstToday=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 const jstTomorrow=new Date(Date.parse(jstToday+"T00:00:00Z")+86400000).toISOString().slice(0,10);
 const yesterday=new Date(Date.parse(jstToday+"T00:00:00Z")-86400000).toISOString().slice(0,10);
 const fixtureMember={id:"directory-a",name:"Fixture Upcoming",published:true,profileFormat:2,birthday:jstToday.slice(5),bio:"Fixture"};
 let upcomingMembers=[fixtureMember];
 await context.unroute("**/data/talents.json*");
 await context.route("**/data/talents.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify(upcomingMembers)}));
 await context.unroute("**/data/schedule.json*");
 await context.route("**/data/schedule.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify([
 {memberId:fixtureMember.id,published:true,date:yesterday,time:"23:59",title:"Past slot"},
 {memberId:fixtureMember.id,published:false,date:jstToday,time:"23:59",title:"Private slot"},
 {memberIds:[fixtureMember.id],published:true,date:jstTomorrow,time:"08:00",title:"Next fixture stream",platform:"REALITY"}
 ])}));
 await open("talent.html?id="+fixtureMember.id,320);
 assert.match(await page.locator(".profile-next-stream").textContent(),/Next fixture stream/);
 assert.equal(await page.locator(".profile-anniversary-days").textContent(),"本日");
 assert.equal(await page.locator(".profile-next-stream time").getAttribute("datetime"),jstTomorrow+"T08:00:00+09:00");
 await open("talents.html",320);
 assert.match(await page.locator(".member-next-stream").textContent(),/Next fixture stream/);
 upcomingMembers=[{...fixtureMember,hiddenSections:["schedule","facts"]}];
 await open("talent.html?id="+fixtureMember.id,320);
 assert.equal(await page.locator(".profile-upcoming-highlights").count(),0);
 await open("talents.html",1440,"en");
 assert.equal(await page.locator(".member-next-stream").count(),0);
 console.log("PASS M08/M09 next public schedule, JST birthday today, hidden fields and responsive cards");
 // M10: public-only on-device card generation.
 upcomingMembers=[{...fixtureMember,nameEn:"Roman Fixture",catchphrase:"Fixture caption",iconImage:portraitPath}];
 await open("talent.html?id="+fixtureMember.id,320);
 await page.locator("#profile-share-disclosure summary").click();
 await page.locator(".profile-card-create").click();
 const cardCanvas=page.locator(".digital-profile-card canvas"),cardDownload=page.locator(".profile-card-download");
 assert.equal(await cardCanvas.isVisible(),true);
 assert.equal(await cardCanvas.evaluate(c=>c.width===1200&&c.height===630),true);
 assert.match(await cardDownload.getAttribute("href"),/^data:image\/png;base64,/);
 assert.equal(await cardDownload.getAttribute("download"),"poppoo-"+fixtureMember.id+".png");
 assert.match(await page.locator(".digital-profile-card .text-link").getAttribute("href"),/share-member-directory-a\.html$/);
 upcomingMembers=[{...fixtureMember,hiddenSections:["nameEn","card"]}];
 await open("talent.html?id="+fixtureMember.id,320);
 assert.equal(await page.locator(".digital-profile-card").count(),0);
 upcomingMembers=[{...fixtureMember,published:false}];
 await open("talent.html?id="+fixtureMember.id,320);
 assert.equal(await page.locator(".digital-profile-card").count(),0);
 console.log("PASS M10 local PNG generation, canonical link and visibility");
 // M11b: only the explicitly approved historical collaboration appears.
 upcomingMembers=[fixtureMember,{id:"directory-partner",name:"Partner",published:true,profileFormat:2},{id:"directory-private-partner",name:"Private Partner",published:false,profileFormat:2}];
 await context.unroute("**/data/schedule.json*");
 const pastCollab={id:"fixture-collab",published:true,scheduleSource:"admin",format:"collab",date:yesterday,time:"10:00",title:"Approved collaboration",memberId:fixtureMember.id,memberIds:[fixtureMember.id,"directory-partner","directory-private-partner"],guests:[{name:"Approved Guest",url:""}],platform:"REALITY",collabHistoryApproved:true};
 await context.route("**/data/schedule.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify([pastCollab,{...pastCollab,id:"unapproved-collab",title:"Unapproved collaboration",collabHistoryApproved:false},{...pastCollab,id:"future-collab",title:"Future collaboration",date:jstTomorrow}])}));
 await open("talent.html?id="+fixtureMember.id+"#profile-collab-history",320);
 const historyCards=page.locator(".profile-collab-item");
 assert.equal(await historyCards.count(),1);
 assert.equal(await historyCards.first().isVisible(),true);
 assert.match(await historyCards.textContent(),/Approved collaboration/);
 assert.match(await historyCards.textContent(),/Approved Guest/);
 assert.equal(await historyCards.locator('a[href*="directory-partner"]').count(),1);
 assert.doesNotMatch(await historyCards.textContent(),/Private Partner|Unapproved collaboration|Future collaboration/);
 upcomingMembers=[{...fixtureMember,hiddenSections:["collab"]},...upcomingMembers.slice(1)];
 await open("talent.html?id="+fixtureMember.id,320);
 assert.equal(await historyCards.count(),0);
 console.log("PASS M11b approved historical collaborations, partner visibility and profile deep link");
 // M12: approved fan information, dedicated tab and visibility.
 upcomingMembers=[{...fixtureMember,fanName:"Fixture Fans",oshiMark:"🚄💙",streamTag:"#FixtureStream",fanArtTag:"#FixtureArt"}];
 await open("talent.html?id="+fixtureMember.id+"#profile-fan-information",320);
 assert.equal(await page.locator("#profile-tab-fan").getAttribute("aria-selected"),"true");
 assert.equal(await page.locator(".profile-fan-item").count(),4);
 assert.equal(await page.locator(".profile-fan-value").nth(2).textContent(),"#FixtureStream");
 await page.locator('[data-fan-copy="streamTag"]').click();
 await page.waitForFunction(()=>document.querySelector(".profile-fan-status")?.textContent.trim().length>0);
 await page.locator("#profile-tab-about").click();
 assert.equal(await page.locator(".fan-information").isVisible(),false);
 await open("talent.html?id="+fixtureMember.id+"#profile-panel-fan",1440,"en");
 assert.equal(await page.locator(".fan-information").isVisible(),true);
 upcomingMembers=[{...upcomingMembers[0],hiddenSections:["fan"]}];
 await open("talent.html?id="+fixtureMember.id,320);
 assert.equal(await page.locator("#profile-tab-fan").isVisible(),false);
 assert.equal(await page.locator(".profile-fan-item").count(),0);
 upcomingMembers=[fixtureMember];
 await open("talent.html?id="+fixtureMember.id,320);
 assert.equal(await page.locator("#profile-tab-fan").isVisible(),false);
 console.log("PASS M12 fan information tab, copy action, hidden and empty fields");
 // M13 F2: operator work editor, local draft only.
 const fixtureWork={id:"00000000-0000-4000-8000-000000000001",category:"music",title:"Existing work",description:"Existing description",date:yesterday,url:"https://example.invalid/song",published:true};
 upcomingMembers=[{...fixtureMember,works:[fixtureWork],oshiMark:"🚄💙"}];
 const workAdmin=await context.newPage(),workAdminErrors=[];
 workAdmin.on("pageerror",e=>workAdminErrors.push(e.message));
 await workAdmin.setViewportSize({width:1280,height:800});
 await workAdmin.goto(base+"/admin.html",{waitUntil:"networkidle"});
 if(!await workAdmin.locator("#cms-sidebar").isVisible())await workAdmin.locator("#cms-sidebar-toggle").click();
 await workAdmin.locator('[data-kind="talents"]').click();
 await workAdmin.locator("#content-list [data-edit]").first().click();
 await workAdmin.locator("#cms-profile-tabs button").filter({hasText:"作品管理"}).click();
 const workEditor=workAdmin.locator("[data-member-works-editor]");
 assert.equal(await workEditor.locator("[data-work-row]").count(),1);
 await workEditor.locator("[data-work-add]").click();
 const newWork=workEditor.locator("[data-work-row]").last();
 await newWork.locator('[data-work-field="title"]').fill("New local work");
 await newWork.locator('[data-work-field="date"]').fill(jstToday);
 await newWork.locator('[data-work-field="url"]').fill("https://example.invalid/new");
 await workAdmin.locator("#save-button").click();
 assert.match(await workAdmin.locator("#admin-status").textContent(),/掲載権利/);
 await workEditor.locator("[data-work-confirm]").check();
 await workAdmin.locator("#save-button").click();
 const workDraft=await workAdmin.evaluate(()=>JSON.parse(localStorage.getItem("poppoo-admin-draft-v1"))?.talents?.[0]);
 assert.ok(workDraft);assert.deepEqual(workDraft.works[0],fixtureWork);
 assert.equal(workDraft.works[1].title,"New local work");assert.equal(workDraft.works[1].published,false);
 assert.equal(workDraft.oshiMark,"🚄💙");
 assert.equal(await workAdmin.locator("#publish-button").isDisabled(),true);
 await workAdmin.locator("#content-list [data-edit]").first().click();
 await workAdmin.locator("#cms-profile-tabs button").filter({hasText:"作品管理"}).click();
 await workEditor.locator("[data-work-remove]").last().click();
 await workEditor.locator("[data-work-confirm]").check();
 await workAdmin.locator("#save-button").click();
 const reducedDraft=await workAdmin.evaluate(()=>JSON.parse(localStorage.getItem("poppoo-admin-draft-v1"))?.talents?.[0]);
 assert.deepEqual(reducedDraft.works,[fixtureWork]);assert.deepEqual(workAdminErrors,[]);
 await workAdmin.evaluate(()=>{localStorage.removeItem("poppoo-admin-draft-v1");localStorage.removeItem("poppoo-admin-draft-v1-baseline")});await workAdmin.close();
 console.log("PASS M13 F2 work editor local draft, consent, add, remove and existing data preservation");
 // M13/P03 F4/F5: works directory, TOP, member tab and visibility.
 const imagePath="assets/images/common/00000000-0000-4000-8000-000000000003.png";
 await context.route("**/"+imagePath,route=>route.fulfill({contentType:"image/png",body:imageFixture}));
 const video={...fixtureWork,id:"00000000-0000-4000-8000-000000000004",category:"video",title:"Fixture video",date:jstToday,thumbnailImage:imagePath};
 const work2={...fixtureWork,id:"00000000-0000-4000-8000-000000000005",title:"Second member work"};
 const privateWork={...fixtureWork,id:"00000000-0000-4000-8000-000000000006",title:"Private work",published:false};
 const futureWork={...fixtureWork,id:"00000000-0000-4000-8000-000000000007",title:"Future work",date:jstTomorrow};
 upcomingMembers=[{...fixtureMember,works:[fixtureWork,video,privateWork,futureWork]},{id:"directory-partner",name:"Partner",published:true,works:[work2]},{id:"hidden-work-member",name:"Hidden works",published:true,hiddenSections:["works"],works:[work2]}];
 await open("contents.html",320);
 const worksCards=page.locator("#works-grid .work-card");await worksCards.first().waitFor();
 assert.equal(await worksCards.count(),3);assert.match(await worksCards.first().textContent(),/Fixture video/);
 assert.equal(await worksCards.first().locator("img").getAttribute("src"),imagePath);
 assert.doesNotMatch(await page.locator("#works-grid").textContent(),/Private work|Future work|Hidden works/);
 await page.locator("#works-category").selectOption("music");assert.equal(await worksCards.count(),2);
 await page.locator("#works-member").selectOption(fixtureMember.id);assert.equal(await worksCards.count(),1);
 assert.equal(new URL(page.url()).searchParams.get("member"),fixtureMember.id);
 await page.locator("#works-reset").click();assert.equal(await worksCards.count(),3);
 await page.locator("#works-search").fill("Fixture video");assert.equal(await worksCards.count(),1);
 assert.equal(await worksCards.locator('a[target="_blank"]').getAttribute("rel"),"noopener noreferrer");
 assert.equal(await worksCards.locator('a[target="_blank"]').getAttribute("href"),video.url);
 await worksCards.locator("a.btn").click();
 assert.match(await page.locator("dialog[open]").textContent(),/Fixture video/);
 const workExternal=page.locator('dialog[open] a[target="_blank"]');assert.equal(await workExternal.getAttribute("rel"),"noopener noreferrer");
 assert.equal(await workExternal.getAttribute("href"),video.url);
 await page.keyboard.press("Escape");await page.locator("dialog[open]").waitFor({state:"detached"});
 const goods={...fixtureWork,title:"Test goods",category:"goods",price:"500 JPY",until:jstToday};
 const special={...video,title:"Test special",category:"special",memberId:fixtureMember.id};
 const releases=[goods,special,{...privateWork,category:"goods"},{...futureWork,category:"goods"},{...work2,category:"goods",until:yesterday},
  {...fixtureWork,id:"00000000-0000-4000-8000-000000000008",category:"goods",url:"javascript:alert(1)"},
  {...fixtureWork,id:"00000000-0000-4000-8000-000000000009",category:"goods",memberId:"no-such-member"}];
 const showcaseFixture=route=>route.fulfill({json:releases});
 await context.route("**/data/showcase.json",showcaseFixture);
 await open("contents.html?category=goods",320);
 assert.equal(await worksCards.count(),1);assert.match(await worksCards.textContent(),/500 JPY/);
 await worksCards.locator("a.btn").click();
 const detail=new URL(page.url());assert.ok(detail.searchParams.has("item"));
 await open("contents.html"+detail.search,1440);
 assert.match(await page.locator("dialog[open]").textContent(),/Test goods/);
 await page.keyboard.press("Escape");
 await page.locator('.air-tabs [data-key="special"]').click();
 assert.equal(await worksCards.count(),1);assert.match(await worksCards.textContent(),/Test special/);
 await open("index.html",1440);
 assert.equal(await page.locator(".air-top a:visible").count(),10);
 assert.ok(await page.locator(".air-top").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await open("search.html?q=Test%20goods",320);await page.locator('[data-search-kind="work"]').click();
 assert.equal(await page.locator(".pop-search-result").count(),1);
 await context.unroute("**/data/showcase.json",showcaseFixture);
 console.log("PASS public goods, specials, invalid records, detail permalinks and quick navigation");
 await open("contents.html?member="+fixtureMember.id,1440,"en");assert.equal(await worksCards.count(),2);
 await open("talent.html?id="+fixtureMember.id+"#profile-works",320);
 assert.equal(await page.locator("#profile-tab-works").getAttribute("aria-selected"),"true");
 assert.equal(await page.locator(".profile-works .work-card").count(),2);
 await open("index.html",320);
 assert.equal(await page.locator("#home-contents .work-card").count(),3);
 upcomingMembers=[{...fixtureMember,works:[fixtureWork],hiddenSections:["works"]}];
 await open("talent.html?id="+fixtureMember.id,320);assert.equal(await page.locator(".profile-works").count(),0);
 await open("contents.html",320);assert.equal(await worksCards.count(),0);
 await open("index.html",320);assert.equal(await page.locator("#home-contents").isVisible(),false);
 console.log("PASS M13/P03 directory filtering, profile and TOP integration, hidden and future works");
 // F6: site search and all supported works UI languages; private data never indexed.
 upcomingMembers=[{...fixtureMember,works:[fixtureWork,video,privateWork,futureWork]},{id:"hidden-work-member",name:"Hidden works",published:true,hiddenSections:["works"],works:[work2]}];
 await open("search.html?q=Fixture%20video",320);
 await page.locator('[data-search-kind="work"]').click();
 assert.equal(await page.locator(".pop-search-result").count(),1);
 assert.match(await page.locator(".pop-search-result").getAttribute("href"),/contents\.html\?member=directory-a/);
 await open("search.html?q=Private%20work",320);
 await page.locator('[data-search-kind="work"]').click();assert.equal(await page.locator(".pop-search-result").count(),0);
 await open("search.html?q=Future%20work",320);
 await page.locator('[data-search-kind="work"]').click();assert.equal(await page.locator(".pop-search-result").count(),0);
 await open("search.html?q=Second%20member%20work",320);
 await page.locator('[data-search-kind="work"]').click();assert.equal(await page.locator(".pop-search-result").count(),0);
 for(const [lang,label] of Object.entries({en:"Works",ko:"작품 목록","zh-Hant":"作品列表","zh-Hans":"作品列表",id:"Daftar karya",th:"รายการผลงาน"})){
  await open("contents.html",320,lang);assert.equal(await page.locator("main h1").textContent(),label);assert.equal(await worksCards.count(),2);
  assert.notEqual(await worksCards.first().locator('a[target="_blank"]').textContent(),"作品を見る（外部サイト）");
 }
 console.log("PASS Phase 3 F6 public works search and six translated interfaces");

 // Phase 4-G: shared schedule ordering, local favorites, event expiry, project approval projection, anniversary view.
 upcomingMembers=[fixtureMember,{id:"phase4-partner",name:"Phase4 Partner",published:true,profileFormat:2},{id:"phase4-retired",name:"Retired participant",published:true,isRetired:true},{id:"phase4-private",name:"Private participant",published:false}];
 await page.evaluate(id=>localStorage.setItem("poppoo-favorites-v1",JSON.stringify([id])),fixtureMember.id);
 const sched=[
 {id:"phase4-tba",memberId:fixtureMember.id,date:jstToday,time:"",title:"TBA fixture",published:true},
 {id:"phase4-evening",memberId:"phase4-partner",date:jstToday,time:"21:00",title:"Evening fixture",published:true},
 {id:"phase4-morning",memberIds:[fixtureMember.id,"phase4-partner"],format:"collab",guests:[{name:"External guest",url:""}],date:jstToday,time:"08:00",title:"Morning fixture",published:true},
 {id:"phase4-private-slot",memberId:fixtureMember.id,date:jstToday,time:"07:00",title:"Private schedule fixture",published:false},
 {id:"hf19-future",memberId:fixtureMember.id,date:jstTomorrow,time:"20:00",title:"Tomorrow fixture",published:true}];
 await context.route("**/data/schedule.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify(sched)}));
 await open("schedule.html?period=today",320);
 assert.deepEqual(await page.locator("#schedule-list .schedule-title").allTextContents(),["Morning fixture","Evening fixture","TBA fixture"]);
 assert.match(await page.locator("#schedule-list .schedule-is-collab").textContent(),/External guest/);
 await page.locator("#schedule-favorite-filter").click();
 assert.deepEqual(await page.locator("#schedule-list .schedule-title").allTextContents(),["Morning fixture","TBA fixture"]);
 await page.locator('[data-schedule-view="week"]').click();
 assert.equal(await page.locator("#schedule-calendar").isVisible(),true);
 assert.deepEqual(await page.locator("#schedule-list .schedule-title").allTextContents(),["Morning fixture","TBA fixture"]);
 await open("index.html",320);
 assert.match(await page.locator("#home-today-link").getAttribute("href"),/period=today/);
 assert.match(await page.locator("#home-today-list").textContent(),/Morning fixture/);
 assert.equal(await page.locator('[data-cms-section="schedule"] h2').textContent(),"明日以降の配信予定");
 assert.deepEqual(await page.locator("#schedule-list .schedule-title").allTextContents(),["Tomorrow fixture"]);
 assert.doesNotMatch(await page.locator("#home-today-list").textContent(),/Tomorrow fixture/);
 console.log("PASS HF19 distinct JST today/future TOP previews and hidden-today fallback");
 console.log("PASS Phase 4-A/B schedule sorting, collaboration and local favorites");
 // HF01/HF02/HF04/HF05: compare actual painted text and ancestor surfaces,
 // not just the theme tokens. Fixture rows guarantee nonempty data.
 async function checkRenderedContrast(selector){
  const result=await page.locator(selector).evaluateAll(els=>{
   const rgb=s=>{const m=s.match(/^rgba?\(([^)]+)\)$/);if(!m)return null;const p=m[1].split(",").map(Number);return p.length===3?[...p,1]:p;};
   const blend=(f,b)=>[0,1,2].map(i=>f[i]*f[3]+b[i]*(1-f[3])).concat(1);
   const lum=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
   return els.filter(el=>el.getClientRects().length&&el.textContent.trim()).map(el=>{
    const layers=[];for(let n=el;n;n=n.parentElement){const s=getComputedStyle(n);if(s.backgroundImage!=="none")throw Error("Unexpected gradient in contrast fixture");const c=rgb(s.backgroundColor);if(c&&c[3])layers.push(c);if(c?.[3]===1)break;}
    const bg=layers.reverse().reduce((b,f)=>blend(f,b),[255,255,255,1]);
    const fg=blend(rgb(getComputedStyle(el).color),bg),a=lum(fg),b=lum(bg);
    return {text:el.textContent.trim(),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),bg};
   });
  });
  assert.ok(result.length>0,"No rendered fixture for "+selector);
  for(const row of result)assert.ok(row.ratio>=4.5,JSON.stringify({selector,...row}));
 }
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("dark");
 for(const width of [320,1440]){
  await open("index.html",width);
  await page.locator(".home-schedule-day .schedule-title").first().waitFor();
  await checkRenderedContrast(".home-schedule-day .schedule-title,.home-schedule-day .schedule-time,.home-schedule-day .schedule-meta a,.home-schedule-day .schedule-platform-label");
  await checkRenderedContrast(".home-today-card h3,.home-today-time strong");
  await open("schedule.html?period=today",width);
  await page.locator("#schedule-list .schedule-title").first().waitFor();
  await checkRenderedContrast("#schedule-list .schedule-title,#schedule-list .schedule-time,#schedule-list .schedule-meta a,#schedule-list .schedule-platform-label");
  await open("talent.html?id="+encodeURIComponent(fixtureMember.id),width);
  await page.locator("#profile-tab-activity").click();
  await page.locator(".profile-schedule-item").first().waitFor();
  await checkRenderedContrast(".profile-schedule-item time,.profile-schedule-item strong,.profile-schedule-item>div,.profile-schedule-platform");
 }
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("light");
 await open("index.html",320);
 await checkRenderedContrast(".home-schedule-day .schedule-title,.home-schedule-day .schedule-time");
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("system");
 console.log("PASS HF01/HF02 actual schedule contrast in TOP, schedule and profile; light regression");

 const instant=Date.now(),eventFixture={id:"phase4-entry-a",masterId:"phase4-master",memberId:fixtureMember.id,title:"Approved event fixture",published:true,style:"serious",kind:"app",start:new Date(instant-3600000).toISOString(),end:new Date(instant+3600000).toISOString(),masterImage:"assets/images/event-masters/phase4-master.png"};
 const endedEvent={...eventFixture,id:"phase4-ended",masterId:"phase4-ended-master",title:"Approved result fixture",start:new Date(instant-7200000).toISOString(),end:new Date(instant-60000).toISOString(),result:"Approved result details",resultActivityApproved:true};
 let eventRows=[eventFixture,{...eventFixture,id:"phase4-entry-b",memberId:"phase4-partner"},{...eventFixture,id:"phase4-retired-entry",memberId:"phase4-retired"},{...eventFixture,id:"phase4-private-entry",memberId:"phase4-private"},{...eventFixture,id:"phase4-hidden-entry",published:false,title:"Unpublished event fixture"},endedEvent];
 await context.route("**/data/events.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify(eventRows)}));
 await context.route("**/"+eventFixture.masterImage,route=>route.fulfill({contentType:"image/png",body:imageFixture}));
 await open("events.html",320);
 assert.equal(await page.locator(".participation-event-group").count(),1);
 assert.equal(await page.locator(".participation-card").count(),2);
 assert.equal(await page.locator(".participation-card .participation-image").first().getAttribute("src"),eventFixture.masterImage);
 assert.match(await page.locator(".participation-countdown").first().textContent(),/開催終了まで/);
 assert.doesNotMatch(await page.locator("#participation-events").textContent(),/Retired participant|Private participant|Unpublished event fixture|Approved result fixture/);
 await open("events.html?event=master-phase4-master",1440,"en");
 assert.equal(await page.locator("#events-page-title").textContent(),eventFixture.title);
 assert.equal(await page.locator(".participation-card").count(),2);
 assert.match(await page.locator(".participation-countdown").first().textContent(),/Ends in/);
 await open("activity.html",320);
 assert.match(await page.locator("#activity-timeline").textContent(),/Approved result details/);
 await open("search.html?q=Approved%20event%20fixture",320);
 await page.locator('[data-search-kind="event"]').click();assert.equal(await page.locator(".pop-search-result").count(),1);
 assert.match(await page.locator(".pop-search-result").getAttribute("href"),/events\.html\?event=master-phase4-master/);
 await open("events.html?event=master-phase4-ended-master",320);
 assert.equal(await page.locator(".participation-card").count(),0);
 console.log("PASS Phase 4-C/D event grouping, image, countdown, expiry, approved activity and search");
 // HF17: reproduce nested profile achievements with explicit records and approved event results.
 const previousActivityMembers=upcomingMembers;
 upcomingMembers=upcomingMembers.map(m=>m.id===fixtureMember.id?{...m,achievements:[{date:"2026-10-05",title:"Fixture profile achievement",description:"15th place"}]}:m);
 for(const scheme of ["dark","light"]){
  await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption(scheme);
  for(const width of [320,1440]){
   await open("talent.html?id="+encodeURIComponent(fixtureMember.id)+"#activity-achievements",width);
   await page.locator("#profile-tab-activity").click();
   const cards=page.locator(".profile-achievement");
   assert.equal(await cards.count(),2);
   assert.match(await page.locator("#activity-achievements").textContent(),/Fixture profile achievement/);
   assert.match(await page.locator("#activity-achievements").textContent(),/Approved result details/);
   for(const selector of [".profile-achievement h3",".profile-achievement time",".profile-achievement p"])await checkRenderedContrast(selector);
   if(scheme==="dark"){
    const bg=await cards.first().evaluate(el=>getComputedStyle(el).backgroundColor);
    assert.equal(bg,"rgb(34, 52, 75)","dark profile achievement surface");
   }
   await open("activity.html?member="+encodeURIComponent(fixtureMember.id),width);
   assert.match(await page.locator("#activity-timeline").textContent(),/Fixture profile achievement/);
   for(const selector of [".activity-record h3",".activity-record-date",".activity-record p",".activity-member-label",".activity-record .text-link"])await checkRenderedContrast(selector);
  }
 }
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("system");
 upcomingMembers=previousActivityMembers;
 console.log("PASS HF17 profile achievements and activity timeline, both record sources, light/dark and mobile/desktop");
 // HF18: real pale and saturated member accents must not wash out identity text.
 const identityMembers=upcomingMembers;
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("dark");
 for(const imageColor of ["#E9E3F4","#FFFFFF","#142F56","#FF4488"]){
  upcomingMembers=identityMembers.map(m=>m.id===fixtureMember.id?{...m,imageColor,catchphrase:"Profile contrast fixture"}:m);
  for(const width of [320,1440]){
   await open("talent.html?id="+encodeURIComponent(fixtureMember.id),width);
   await page.locator(".profile-intro h1").waitFor();
   for(const selector of [".profile-intro h1",".profile-identity-label",".profile-intro .lead"])await checkRenderedContrast(selector);
   assert.equal(await page.locator(".profile-top").evaluate(el=>getComputedStyle(el,"::before").content),"none");
   assert.equal(await page.locator(".profile-top").evaluate(el=>getComputedStyle(el).backgroundImage),"none");
   await open("talents.html",width);
   await page.locator("#talent-grid .talent-card h3").first().waitFor();
   await checkRenderedContrast("#talent-grid .talent-card h3");
   await checkRenderedContrast("#talent-grid .talent-card .card-body p");
  }
 }
 upcomingMembers=identityMembers;
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("system");
 console.log("PASS HF18 dark identity contrast across four member accents and two viewport widths");
 // Public roles remain absent across the directory, profile, About and search.
 const badgeMembers=upcomingMembers;
 upcomingMembers=[
  {...fixtureMember,isManagement:true,roles:["代表","企画・調整部"],cohort:["1期生"],joinDate:jstToday,activityStatus:"活動中",tags:["雑談","歌"],imageColor:"#142F56"},
  {id:"hf23-manager",name:"Fixture manager",published:true,isManagement:true,roles:["盛り上げ会長"],cohort:["1期生"],activityStatus:"活動休止中",profileFormat:2},
  {id:"hf23-support",name:"Fixture support",published:true,isManagement:true,roles:["広報・IT部門"],activityStatus:"準備中",profileFormat:2},
  {id:"hf23-member",name:"Fixture member",published:true,activityStatus:"不定期活動",profileFormat:2},
  {id:"hf23-hidden",name:"Private manager",published:false,isManagement:true,roles:["非公開役職"]},
  {id:"hf23-retired",name:"Retired manager",published:true,isManagement:true,isRetired:true,roles:["退会済み役職"]}
 ];
 for(const scheme of ["dark","light"]){
  await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption(scheme);
  for(const width of [320,1440]){
   await open("about.html",width);
   await page.locator("#about-management .management-member").first().waitFor();
   assert.equal(await page.locator("#about-management .management-member").count(),4);
   assert.equal(await page.locator("#about-management .management-role").count(),0);
   assert.match(await page.locator("#management-team-list").textContent(),/Fixture member/);
   assert.doesNotMatch(await page.locator("main").textContent(),/代表者|盛り上げ会長|企画・調整部|広報・IT部門|非公開役職|退会済み役職|Private manager|Retired manager|運営メンバー兼所属ライバー/);
   for(const selector of [".management-info h3",".management-more",".management-placeholder"])await checkRenderedContrast("#about-management "+selector);
   await open("talents.html",width);
   assert.equal(await page.locator("#role-filter,.role-pill,.member-category-pill").count(),0);
   assert.doesNotMatch(await page.locator("#talent-grid").textContent(),/盛り上げ会長|企画・調整部|広報・IT部門/);
   for(const selector of [".cohort-pill",".member-new-pill",".pop-member-status",".member-card-genres span"])await checkRenderedContrast("#talent-grid "+selector);
   await open("talent.html?id="+encodeURIComponent(fixtureMember.id),width);
   assert.equal(await page.locator(".profile-intro .role-pill,.profile-intro .member-category-pill").count(),0);
   assert.doesNotMatch(await page.locator(".profile-intro").textContent(),/企画・調整部/);
   for(const selector of [".profile-intro .cohort-pill",".profile-intro .member-new-pill",".profile-intro .pop-member-status"])await checkRenderedContrast(selector);
   if(scheme==="dark")await checkRenderedContrast(".profile-color-label strong");
  }
 }
 await open("search.html?q="+encodeURIComponent("盛り上げ会長"),320);
 await page.locator('[data-search-kind="member"]').click();
 assert.equal(await page.locator(".pop-search-result").count(),0);
 upcomingMembers=badgeMembers;
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("system");
 console.log("PASS HF20-HF23 hidden public roles and remaining member badges in both schemes and viewports");
 // HF34: actual icon geometry, including non-square originals and empty icons.
 const hf34Members=upcomingMembers;
 const hf34Config=config;
 const hf34Path="assets/images/talents/hf34-landscape.png";
 const hf34PNG=Buffer.from(await page.evaluate(()=>{const c=document.createElement("canvas");c.width=320;c.height=160;const ctx=c.getContext("2d");ctx.fillStyle="#77aacc";ctx.fillRect(0,0,320,160);return c.toDataURL("image/png").split(",")[1]}),"base64");
 await context.route("**/"+hf34Path,r=>r.fulfill({contentType:"image/png",body:hf34PNG}));
 upcomingMembers=[
  {...fixtureMember,iconImage:portraitPath,imageColor:"#FFFFFF"},
  {id:"hf34-wide",name:"Fixture wide",published:true,iconImage:hf34Path,imageColor:"#E9E3F4"},
  {id:"hf34-empty",name:"Fixture empty",published:true,imageColor:"#142F56"}
 ];
 config=[{published:true,renewalCms:{version:1,layout:{order,hidden:[]}}}];
 async function verifyCardArt(selector){
  await page.locator(selector+" .pop-member-art").first().waitFor();
  await page.locator(selector+" img").evaluateAll(els=>els.forEach(el=>el.loading="eager"));
  await page.waitForFunction(s=>[...document.querySelectorAll(s+" .pop-member-art>img")].every(img=>img.complete&&img.naturalWidth>0),selector);
  const frames=await page.locator(selector+" .pop-member-art").evaluateAll(els=>els.map(el=>{
   const box=el.getBoundingClientRect(),style=getComputedStyle(el),img=el.querySelector(":scope>img"),i=img?.getBoundingClientRect(),card=el.closest(".pop-member-card"),cardStyle=card&&getComputedStyle(card);
   return {w:box.width,h:box.height,bg:style.backgroundColor,gradient:style.backgroundImage,fit:img&&getComputedStyle(img).objectFit,iw:i?.width,ih:i?.height,naturalWidth:img?.naturalWidth,naturalHeight:img?.naturalHeight,border:cardStyle?.borderTopColor,line:getComputedStyle(document.documentElement).getPropertyValue("--pop-ui-line").trim(),theme:getComputedStyle(document.documentElement).getPropertyValue("--pop-ui-soft").trim()};
  }));
  assert.ok(frames.length>=3,selector);
  const rgb=async v=>page.evaluate(value=>{const el=document.createElement("span");el.style.color=value;document.body.append(el);const result=getComputedStyle(el).color;el.remove();return result},v);
  for(const f of frames){
   assert.ok(f.w>0&&Math.abs(f.w-f.h)<=1,JSON.stringify({selector,...f}));
   assert.equal(f.gradient,"none");assert.equal(f.bg,await rgb(f.theme));
   if(f.border)assert.equal(f.border,await rgb(f.line));
   if(f.fit){assert.equal(f.fit,"cover");assert.ok(Math.abs(f.iw-f.w)<=1&&Math.abs(f.ih-f.h)<=1,JSON.stringify(f));}
  }
  assert.ok(frames.some(f=>f.naturalWidth===320&&f.naturalHeight===160),"rectangular image fixture");
  await checkRenderedContrast(selector+" .pop-member-placeholder");
 }
 for(const scheme of ["dark","light"]){
  await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption(scheme);
  for(const width of [320,375,1440]){
   await open("index.html",width);
   await verifyCardArt("#home-talents");
   await open("talents.html",width);
   await page.locator('[data-member-view="grid"]').click();
   await verifyCardArt("#talent-grid");
   await page.locator('[data-member-view="list"]').click();
   await verifyCardArt("#talent-grid");
  }
 }
 upcomingMembers=hf34Members;config=hf34Config;
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("system");
 console.log("PASS HF34 square icon geometry and theme surfaces on TOP, grid and list, portrait/wide/empty fixtures");
 // HF35: share utility stays after CMS sections; all three disclosures share one accessible component.
 const shareConfig=config;
 config=[{published:true,renewalCms:{version:1,layout:{order:custom,hidden:["about","events"]}}}];
 for(const scheme of ["dark","light"]){
  await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption(scheme);
  for(const width of [320,1440]){
   for(const [file,selector] of [["index.html",".pop-page-share-disclosure"],["talent.html?id="+fixtureMember.id,"#profile-share-disclosure"],["news-detail.html?id=fixture-news","#news-share-disclosure"]]){
    await open(file,width);
    const disclosure=page.locator(selector),summary=disclosure.locator("summary");
    await summary.waitFor();
    if(file==="index.html"){
     await page.waitForFunction(()=>document.querySelector("main.renewal-home")?.dataset.cmsLayout==="custom");
     assert.equal(await page.locator("main.renewal-home").evaluate(el=>el.lastElementChild.classList.contains("pop-page-share-wrap")),true);
    }
    const geometry=await summary.evaluate(el=>{const s=getComputedStyle(el),box=el.getBoundingClientRect();return {height:box.height,radius:parseFloat(s.borderTopLeftRadius),padding:parseFloat(s.paddingLeft),list:s.listStyleType,arrow:getComputedStyle(el,"::after").content};});
    assert.ok(geometry.height>=44&&geometry.radius>=8&&geometry.padding>=10,JSON.stringify(geometry));
    assert.equal(geometry.list,"none");assert.notEqual(geometry.arrow,"none");
    await checkRenderedContrast(selector+" summary");
    await summary.focus();await page.keyboard.press("Enter");assert.equal(await disclosure.getAttribute("open"),"");
    await checkRenderedContrast(selector+" .pop-share-heading");
    await checkRenderedContrast(selector+" .pop-share-copy");
    await summary.click();assert.equal(await disclosure.getAttribute("open"),null);
   }
  }
 }
 config=shareConfig;
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("system");
 console.log("PASS HF35 share placement and accessible disclosures in both themes and widths");





 const proj={id:"phase4-project",title:"Approved project fixture",summary:"Public project summary",date:jstToday,published:true,body:"PRIVATE_INTERNAL_BODY"};
 await context.route("**/data/projects.json*",route=>route.fulfill({contentType:"application/json",body:JSON.stringify([proj,{...proj,id:"phase4-private-project",published:false,title:"Private project fixture"},{...proj,id:"phase4-future-project",date:jstTomorrow,title:"Future project fixture"}])}));
 await open("projects.html",320);
 assert.equal(await page.locator("#projects-grid .project-public-card").count(),1);
 assert.doesNotMatch(await page.locator("#projects-grid").textContent(),/PRIVATE_INTERNAL_BODY|Private project fixture|Future project fixture/);
 config=[{published:true,renewalCms:{version:1,layout:{order,hidden:[]}}}];
 await open("index.html",320);assert.equal(await page.locator("#home-projects .project-public-card").count(),1);
 config=[{published:true,renewalCms:{version:1,layout:{order,hidden:["projects"]}}}];
 await open("index.html",320);assert.equal(await page.locator("#home-projects").isVisible(),false);
 await open("search.html?q=Approved%20project%20fixture",320);
 await page.locator('[data-search-kind="project"]').click();assert.equal(await page.locator(".pop-search-result").count(),1);
 const projectSearchUrl=new URL(await page.locator(".pop-search-result").getAttribute("href"),page.url());assert.ok(projectSearchUrl.pathname.endsWith("/projects.html"));assert.equal(projectSearchUrl.hash,"#project-phase4-project");assert.equal(projectSearchUrl.searchParams.get("lang"),"ja");
 console.log("PASS Phase 4-E approved project directory, TOP visibility and search");
 upcomingMembers=[{...fixtureMember,birthday:"02-29"}];
 await open("anniversary.html?month=2027-03",320);
 assert.match(await page.locator("#anniversary-list").textContent(),/2月29日/);
 await page.locator("#anniversary-view-list").click();assert.equal(await page.locator("#anniversary-overview").isVisible(),false);
 assert.equal(new URL(page.url()).searchParams.get("view"),"list");
 await page.locator("#anniversary-month-picker").fill("2028-02");await page.locator("#anniversary-month-picker").dispatchEvent("change");
 assert.equal(await page.locator("#anniversary-month-picker").inputValue(),"2028-02");
 assert.equal(await page.locator("#anniversary-date-29").count(),1);
 await page.locator("#anniversary-view-both").click();assert.equal(await page.locator("#anniversary-overview").isVisible(),true);
 await page.locator('[data-anniversary-date="2028-02-29"].anniversary-day').click();
 assert.equal(await page.locator('[data-anniversary-date="2028-02-29"].anniversary-day').getAttribute("aria-pressed"),"true");
 assert.equal(await page.locator("#anniversary-date-29").evaluate(el=>el.classList.contains("anniversary-date-selected")),true);
 console.log("PASS Phase 4-F list/calendar, month jump, leap year and date selection");
 // HF03/HF04: use the populated local fixtures, not an empty production dataset.
 // A selector is mandatory; each nonempty target is evaluated for real contrast.
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("dark");
 for(const width of [320,1440]){
  await open("anniversary.html?month=2028-02",width);
  await page.locator("#anniversary-date-29 .anniversary-member-event").first().waitFor();
  await checkRenderedContrast("#anniversary-list .anniversary-name");
  await checkRenderedContrast(".anniversary-table .anniversary-day");
  await checkRenderedContrast(".anniversary-day-count");
  await checkRenderedContrast("#anniversary-date-29 .anniversary-shift-note,.anniversary-date-header .anniversary-countdown-label");
  await open("events.html",width);
  await page.locator(".participation-card").first().waitFor();
  await checkRenderedContrast(".participation-card h3");
  await checkRenderedContrast(".participation-card .participation-date,.participation-card .participation-kind,.participation-countdown");
  await open("projects.html",width);
  await page.locator(".project-public-card").first().waitFor();
  await checkRenderedContrast(".project-public-card h2,.project-public-card h3,.project-public-card p");
  upcomingMembers=[{...fixtureMember,works:[fixtureWork]}];
  await open("contents.html",width);
  await page.locator(".work-card").first().waitFor();
  await checkRenderedContrast(".work-card-body h3,.work-card-description,.work-card-meta");
  await open("news.html",width);
  await page.locator("#news-list .news-card").first().waitFor();
  await checkRenderedContrast("#news-list .news-card h3");
  await checkRenderedContrast("#news-list .news-card time");
  await checkRenderedContrast("#news-list .news-card .pill");
  await open("policy.html",width);
  await checkRenderedContrast(".policy-number");
  const policySurface=await page.locator(".policy-articles").evaluate(el=>({background:getComputedStyle(el).backgroundColor,border:getComputedStyle(el).borderTopColor,children:el.querySelectorAll(".policy-article").length}));
  assert.equal(policySurface.background,"rgba(0, 0, 0, 0)");assert.equal(policySurface.border,"rgba(0, 0, 0, 0)");assert.equal(policySurface.children,9);
  await checkRenderedContrast(".policy-footer-note p,.policy-footer-note a");
  await open("index.html",width);
  await checkRenderedContrast(".home-news-category");
  await open("news-detail.html?id=fixture-news",width);
  await page.locator(".news-detail-article").waitFor();
  await checkRenderedContrast(".news-detail-article h1");
  await checkRenderedContrast(".news-prose p");
  upcomingMembers=[{...fixtureMember,birthday:"02-29"}];
 }
 await page.locator("#site-footer [data-poppoo-appearance-select]").selectOption("system");
 console.log("PASS HF03/HF04 populated news, event, project, works and anniversary contrast at mobile and desktop widths");

 await page.evaluate(()=>localStorage.removeItem("poppoo-favorites-v1"));


 await context.close();
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
