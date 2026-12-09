// Test the actual staged Pages artifact, not the unversioned source tree.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import {chromium} from "playwright";
const root=path.resolve(process.argv[2]||"");
assert.ok(process.argv[2],"artifact root required");
const types={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".jpg":"image/jpeg",".webp":"image/webp"};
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
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
