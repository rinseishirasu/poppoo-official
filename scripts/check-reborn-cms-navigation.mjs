import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("CMS dashboard opens all tools and returns without publishing",async()=>{
 const browser=await chromium.launch();
 try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 await page.route("**/*",r=>r.abort());
 await page.setContent(read("admin.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,""));
 await page.addScriptTag({content:read("assets/js/admin-navigation.js")});
 assert.equal(await page.locator("#cms-quick-actions button").count(),9);
 for(const name of ["preview","history","media","check"]){
 await page.locator('[data-cms-tool="'+name+'"]').click();
 assert.equal(await page.locator("#cms-"+name+"-panel").isVisible(),true);
 assert.equal(await page.locator("#cms-dashboard-view").isVisible(),false);
 await page.keyboard.press("Escape");
 assert.equal(await page.locator("#cms-dashboard-view").isVisible(),true);
 assert.equal(await page.locator("#cms-"+name+"-panel").isVisible(),false);
 }
 await page.setViewportSize({width:390,height:800});
 await page.locator('[data-cms-tool="preview"]').click();
 await page.locator("#cms-preview-close").click();
 assert.equal(await page.locator("#cms-sidebar-toggle").evaluate(e=>e===document.activeElement),true);
 }finally{await browser.close()}
});
