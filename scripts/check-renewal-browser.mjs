import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import http from "node:http";
import {chromium} from "playwright";
const root=path.resolve(fileURLToPath(new URL("../",import.meta.url))),types={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml",".mp3":"audio/mpeg"};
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
 const routes=["index.html","talents.html","schedule.html","news.html","anniversary.html","about.html","audition.html","contact.html","policy.html","favorites.html","search.html","activity.html",...(member?["talent.html?id="+encodeURIComponent(member.id)]:[]),...(article?["news-detail.html?id="+encodeURIComponent(article.id)]:[])];
 const context=await browser.newContext({viewport:{width:320,height:800},reducedMotion:"reduce",colorScheme:"light",locale:"ja-JP"});
 await context.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 async function open(file,width,lang="ja"){
  await page.setViewportSize({width,height:800});
  const url=new URL(file,base+"/");url.searchParams.set("lang",lang);
  // Force a new document for fixture changes, even when only the fragment differs.
  await page.goto("about:blank");
  const response=await page.goto(url.href,{waitUntil:"networkidle"});
  assert.equal(response.status(),200,file);
  await page.waitForFunction(()=>document.documentElement.dataset.poppooDesign==="renewal"&&!!document.querySelector("#site-header .nav")&&Array.from(document.styleSheets).some(s=>s.href?.endsWith("/design-system.css")));
  await page.evaluate(()=>document.fonts.ready);
  const bounds=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,header:document.querySelector("#site-header").getBoundingClientRect().width}));
  assert.ok(bounds.scroll<=bounds.viewport+2,JSON.stringify({file,width,lang,bounds}));
  assert.ok(bounds.header<=bounds.viewport+2,"header overflow");
  assert.deepEqual(errors,[],file+" runtime errors");
  console.log("PASS "+file+" "+width+"px "+lang);
 }
 for(const file of routes)await open(file,320);
 for(const file of ["index.html","talents.html","schedule.html",...(member?["talent.html?id="+encodeURIComponent(member.id)]:[])])await open(file,375);
 for(const lang of ["en","ko","zh-Hant","zh-Hans","id","th"])await open("index.html",320,lang);
 for(const width of [768,1280,1440])await open("index.html",width);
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
 await context.close();
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
