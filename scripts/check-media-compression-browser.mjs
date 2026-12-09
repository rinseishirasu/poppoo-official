import assert from "node:assert/strict";
import fs from "node:fs";
import {chromium,webkit} from "playwright";
import {mediaCompressionResponse} from "../portal-worker/media-compression.mjs";
const worker=fs.readFileSync(new URL("../portal-worker/index.js",import.meta.url),"utf8");
const parser=new Function(worker.slice(worker.indexOf("function imageMime("),worker.indexOf("function publicAvatar("))+";return imageMime")();
const src=await mediaCompressionResponse(parser).text();
const engine=process.argv.includes("--webkit")?webkit:chromium;
const browser=await engine.launch({headless:true});
try{
 const page=await browser.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",r=>r.abort());
 await page.setContent('<form action="https://fixture.invalid/media/upload" method="post"><label>Slot<select name="slot"><option value="header">Header</option><option value="icon">Icon</option></select></label><label>Image<input name="image" type="file" required></label><button type="button" data-compress>Prepare</button><p data-compress-status></p><img data-local-preview hidden><button type="submit">Submit</button></form>');
 await page.addScriptTag({content:src});
 await page.evaluate(()=>{window.submissions=0;document.querySelector("form").addEventListener("submit",e=>{if(!e.defaultPrevented)window.submissions++;e.preventDefault()})});
 const input=page.locator("input[type=file]"),status=page.locator("[data-compress-status]");
 const image=async(w,h)=>Buffer.from(await page.evaluate(async([w,h])=>{const c=document.createElement("canvas");c.width=w;c.height=h;c.getContext("2d").fillRect(0,0,w,h);return Array.from(new Uint8Array(await (await new Promise(r=>c.toBlob(r,"image/png"))).arrayBuffer()))},[w,h]));
 const nativePNG=await image(100,50);
 // Construct a portable clean PNG fixture even if WebKit embeds an ICC profile.
 const stripFixture=b=>{const parts=[b.subarray(0,8)];let p=8;while(p+12<=b.length){const n=b.readUInt32BE(p),end=p+n+12,type=b.toString("ascii",p+4,p+8);if(!["iCCP","eXIf","tEXt","zTXt","iTXt","tIME"].includes(type))parts.push(b.subarray(p,end));p=end;}return Buffer.concat(parts)};
 const png=stripFixture(nativePNG);assert.equal(parser(png,5242880),"image/png");
 await input.setInputFiles({name:"clean.png",mimeType:"image/png",buffer:png});
 await page.waitForFunction(()=>document.querySelector("[data-compress-status]").textContent.includes("元の画像"));
 assert.equal(await input.evaluate(el=>el.files[0].name),"clean.png");
 // Insert a valid PNG tEXt chunk (metadata rejected by server).
 const crc32=b=>{let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0};
 const data=Buffer.from("Comment\0fixture"),chunk=Buffer.alloc(data.length+12);chunk.writeUInt32BE(data.length);chunk.write("tEXt",4);data.copy(chunk,8);chunk.writeUInt32BE(crc32(chunk.subarray(4,8+data.length)),8+data.length);
 const metadata=Buffer.concat([png.subarray(0,33),chunk,png.subarray(33)]);assert.equal(parser(metadata,5242880),"");
 await input.setInputFiles({name:"metadata.png",mimeType:"image/png",buffer:metadata});
 await page.waitForFunction(()=>document.querySelector("[data-compress-status]").textContent.includes("画像調整済み"));
 const uploaded=async()=>{const f=await input.evaluate(async el=>({name:el.files[0].name,type:el.files[0].type,bytes:Array.from(new Uint8Array(await el.files[0].arrayBuffer()))}));return {...f,bytes:Uint8Array.from(f.bytes)}};
 let f=await uploaded();assert.equal(parser(f.bytes,5242880),f.type);assert.ok(f.name.startsWith("prepared."));
 await page.locator('button[type="submit"]').click();assert.equal(await page.evaluate(()=>window.submissions),1);
 const large=await image(2300,1000);assert.equal(parser(large,5242880),"");
 await input.setInputFiles({name:"large.png",mimeType:"image/png",buffer:large});
 await page.waitForFunction(()=>document.querySelector("[data-compress-status]").textContent.includes("画像調整済み"));
 f=await uploaded();assert.equal(parser(f.bytes,5242880),f.type);
 await input.setInputFiles({name:"broken.png",mimeType:"image/png",buffer:Buffer.alloc(40)});
 await page.waitForFunction(()=>document.querySelector("[data-compress-status]").textContent.includes("調整できません"));
 await page.locator('button[type="submit"]').click();assert.equal(await page.evaluate(()=>window.submissions),1);
 // Force the two APIs which commonly differ on mobile to fail.
 await page.evaluate(()=>{window.createImageBitmap=async()=>{throw Error("fixture unavailable")};window.DataTransfer=function(){throw Error("fixture assignment unavailable")}});
 await input.setInputFiles({name:"mobile-metadata.png",mimeType:"image/png",buffer:metadata});
 await page.waitForFunction(()=>document.querySelector("[data-compress-status]").textContent.includes("画像調整済み"));
 const formImage=await page.evaluate(async()=>{const f=new FormData(document.querySelector("form")).get("image");return {name:f.name,type:f.type,bytes:Array.from(new Uint8Array(await f.arrayBuffer()))}});
 assert.ok(formImage.name.startsWith("prepared."));assert.equal(parser(Uint8Array.from(formImage.bytes),5242880),formImage.type);
 assert.equal(await input.evaluate(el=>el.files[0].name),"mobile-metadata.png");
 await page.locator('button[type="submit"]').click();assert.equal(await page.evaluate(()=>window.submissions),2);
 await input.setInputFiles({name:"clean.png",mimeType:"image/png",buffer:png});
 await page.waitForFunction(()=>document.querySelector("[data-compress-status]").textContent.includes("元の画像"));
 await page.evaluate(()=>{HTMLCanvasElement.prototype.toBlob=function(callback){callback(null)}});
 await page.locator("[data-compress]").click();await page.waitForFunction(()=>document.querySelector("[data-compress-status]").textContent.includes("そのまま申請"));
 await page.locator('button[type="submit"]').click();assert.equal(await page.evaluate(()=>window.submissions),3);
 assert.deepEqual(errors,[]);console.log("PASS HF33 mobile decoding, formdata fallback, original-file retention and server validation",process.argv.includes("--webkit")?"WebKit":"Chromium");
}finally{await browser.close()}
