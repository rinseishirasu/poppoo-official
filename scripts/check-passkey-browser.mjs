// Chromium virtual CTAP2 authenticator + real Worker HTTP routing.
// Only the isolated test origin is allowed; no production bindings or network.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import worker from "../portal-worker/index.js";
import {httpFixture,origin,email,password,tokenFrom} from "../portal-worker/tests/security_passkey_http_fixture.mjs";
const {chromium}=createRequire(import.meta.url)("playwright");
const f=await httpFixture();
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.POPPOO_TEST_CHROMIUM_PATH?{executablePath:process.env.POPPOO_TEST_CHROMIUM_PATH}:{})});
 const context=await browser.newContext(),page=await context.newPage();
 const errors=[],results=[];
 const expectRoute=(path,status)=>{const r=[...results].reverse().find(r=>r.path===path&&r.method==="POST");assert.equal(r?.status,status,JSON.stringify({path,method:r?.method,status:r?.status,originMatches:r?.originMatches,hasSession:r?.hasSession,hasCsrf:r?.hasCsrf}));};
 page.on("pageerror",e=>errors.push(e.message));
 await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin)return route.abort();
  const headers=await req.allHeaders();
  const response=await worker.fetch(new Request(req.url(),{method:req.method(),headers:{...headers,"CF-Connecting-IP":"192.0.2.2"},...(req.method()==="POST"?{body:req.postDataBuffer()}:{})}),f.env);
  results.push({path:url.pathname,method:req.method(),status:response.status,token:tokenFrom(response),originMatches:headers.origin===origin,hasSession:headers.cookie?.includes("__Host-poppoo_session=")||false,hasCsrf:headers.cookie?.includes("__Host-poppoo_csrf=")||false});
  const outgoing=Object.fromEntries(response.headers);
  if(response.headers.getSetCookie().length)outgoing["set-cookie"]=response.headers.getSetCookie().join("\n");
  // Playwright does not intercept every redirected URL. Assert the actual
  // Worker status/location/cookies, then terminate at an isolated landing.
  // The browser still receives the original Set-Cookie headers.
  if(url.pathname==="/auth/passkey/complete"&&req.method()==="POST"&&response.status===303){
   assert.equal(response.headers.get("Location"),"/");
   delete outgoing.location;
   outgoing["content-type"]="text/html; charset=utf-8";
   return route.fulfill({status:200,headers:outgoing,body:"<!doctype html><title>Fixture session landing</title><p>Session issued</p>"});
  }
  return route.fulfill({status:response.status,headers:outgoing,body:Buffer.from(await response.arrayBuffer())});
 });
 await context.addCookies([{name:"__Host-poppoo_session",value:f.token,url:origin+"/",secure:true,httpOnly:true,sameSite:"Strict"}]);
 const cdp=await context.newCDPSession(page);
 await cdp.send("WebAuthn.enable",{enableUI:false});
 await cdp.send("WebAuthn.addVirtualAuthenticator",{options:{protocol:"ctap2",transport:"internal",hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
 await page.goto(origin+"/account/passkey");
 await page.locator('input[name="current"]').fill(password);
 await page.locator('input[name="mfa"]').fill(f.recoveryCodes[1]);
 await Promise.all([page.waitForNavigation({waitUntil:"domcontentloaded"}),page.getByRole("button",{name:"パスキー設定を開始"}).click()]);
 expectRoute("/account/passkey",200);
 await page.locator('form[data-passkey-ceremony="create"]').waitFor({timeout:5000});
 await Promise.all([page.waitForNavigation({waitUntil:"domcontentloaded",timeout:15000}),page.locator("[data-passkey-start]").click()]);
 expectRoute("/account/passkey",200);
 assert.match(await page.locator("main").innerText(),/パスキーを登録しました/);
 assert.equal(f.count("security_passkey_credentials"),1);
 assert.equal(await f.readSession(f.token),null);
 assert.ok(!(await context.cookies()).some(c=>c.name==="__Host-poppoo_session"));
 await page.goto(origin+"/");
 await page.locator('input[name="email"]').fill(email);
 await page.locator('input[name="password"]').fill(password);
 await Promise.all([page.waitForNavigation({waitUntil:"domcontentloaded"}),page.locator('button[value="passkey-start"]').click()]);
 expectRoute("/login",200);
 await page.locator('form[data-passkey-ceremony="get"]').waitFor({timeout:5000});
 await Promise.all([page.waitForNavigation({waitUntil:"domcontentloaded",timeout:15000}),page.locator("[data-passkey-start]").click()]);
 expectRoute("/auth/passkey/complete",303);
 const login=results.find(r=>r.path==="/auth/passkey/complete"&&r.method==="POST");
 assert.ok(login);assert.equal(login.status,303);assert.ok(login.token);
 assert.deepEqual({...f.proof(login.token)},{method:"passkey",used:1});
 assert.equal((await f.readSession(login.token)).id,"member");
 assert.ok((await context.cookies()).some(c=>c.name==="__Host-poppoo_session"&&c.value===login.token&&c.httpOnly&&c.secure));
 assert.equal(errors.length,0,errors.join("\n"));
 assert.equal(results.filter(r=>r.path==="/security/passkey.js"&&r.status===200).length,2);
 console.log("Chromium virtual authenticator registration + password/passkey login passed");
}finally{await browser?.close();f.close();}
