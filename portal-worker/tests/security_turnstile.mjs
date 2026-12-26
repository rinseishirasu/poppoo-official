import test from "node:test";
import assert from "node:assert/strict";
import {httpFixture,email,password,origin,tokenFrom,optionsFrom} from "./security_passkey_http_fixture.mjs";
import {passkeyFixture} from "./security_passkey_fixture.mjs";
import {turnstileConfig,verifyLoginTurnstile} from "../security-turnstile.mjs";
const host=new URL(origin).hostname,site="fixture-public-turnstile-key",secret="fixture-private-turnstile-key";
async function fixture(t){const f=await httpFixture();t.after(f.close);return {...f,on:{...f.env,POPPOO_SECURITY_TURNSTILE_ENABLED:"true",SECURITY_TURNSTILE_SITE_KEY:site,SECURITY_TURNSTILE_SECRET_KEY:secret,SECURITY_TURNSTILE_HOSTNAME:host}};}
const response=(extra={})=>Response.json({success:true,hostname:host,action:"portal-login",challenge_ts:new Date().toISOString(),...extra});
const field=token=>({"cf-turnstile-response":token});
const ordinary={email:"ordinary@example.invalid",password};
test("login widget only with explicit matching configuration; CSP narrow, secret never exposed; CMS uses same login gate",async t=>{
 const f=await fixture(t),env=f.on;
 let r=await f.get("/",{env});assert.equal(r.status,200);let html=await r.text();const csp=r.headers.get("Content-Security-Policy");
 assert.match(html,/class="cf-turnstile"/);assert.ok(html.includes(site)&&!html.includes(secret));assert.match(html,/data-action="portal-login"/);assert.match(csp,/frame-src https:\/\/challenges\.cloudflare\.com/);assert.match(csp,/script-src 'nonce-[^']+' https:\/\/challenges\.cloudflare\.com/);assert.ok(!csp.includes("unsafe-inline"));
 r=await f.get("/");assert.ok(!(await r.text()).includes("cf-turnstile"));assert.ok(!r.headers.get("Content-Security-Policy").includes("challenges.cloudflare.com"));
 for(const bad of [{...env,SECURITY_TURNSTILE_SECRET_KEY:""},{...env,SECURITY_TURNSTILE_HOSTNAME:"wrong.example.invalid"},{...env,PORTAL_PRODUCTION_ENABLED:"true",SECURITY_TURNSTILE_SITE_KEY:"1x00000000000000000000AA"}]){
  assert.equal(turnstileConfig(bad,new URL(origin)),null);r=await f.get("/",{env:bad});assert.equal(r.status,503);assert.ok(!(await r.text()).includes(secret));
 }
 const cmsEnv={...env,PORTAL_TEST_MODE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_CMS_EVENTS_ENABLED:"true"};
 r=await f.get("/admin/events/connect?challenge="+"a".repeat(64),{env:cmsEnv});assert.equal(r.status,200);html=await r.text();assert.match(html,/cf-turnstile/);assert.match(html,/action="\/login\?cms=/);
});
test("actual password-entry route fails closed without verified token and rejects hostname/action/replay",async t=>{
 const f=await fixture(t);let calls=0,mode="valid";
 t.mock.method(globalThis,"fetch",async (u,opt)=>{
  calls++;assert.equal(u,"https://challenges.cloudflare.com/turnstile/v0/siteverify");assert.equal(opt.redirect,"manual");assert.equal(opt.body.get("secret"),secret);assert.ok(!opt.body.has("remoteip"));
  if(mode==="host")return response({hostname:"wrong.example.invalid"});
  if(mode==="action")return response({action:"other"});
  if(mode==="expired")return response({challenge_ts:"2000-01-01T00:00:00Z"});
  if(mode==="unavailable")return new Response(null,{status:503});
  return response();
 });
 let r=await f.post("/login",ordinary,{env:f.on});assert.equal(r.status,401);assert.equal(calls,0);
 const duplicate=new URLSearchParams({...ordinary,...field("fixture-first")});duplicate.append("cf-turnstile-response","fixture-second");
 r=await f.post("/login",duplicate,{env:f.on});assert.equal(r.status,401);assert.equal(calls,0);
 for(const m of ["host","action","expired","unavailable"]){mode=m;r=await f.post("/login",{...ordinary,...field("fixture-"+m)},{env:f.on});assert.equal(r.status,m==="unavailable"?503:401);assert.equal(tokenFrom(r),"");}
 mode="valid";r=await f.post("/login",{...ordinary,...field("fixture-valid")},{env:f.on});assert.equal(r.status,303);const token=tokenFrom(r);assert.ok(token);
 r=await f.post("/login",{...ordinary,...field("fixture-valid")},{env:f.on,token});assert.equal(r.status,401);assert.ok(await f.readSession(token));
 assert.equal(f.count("login_limits","bucket_hash GLOB 'turnstile-v1:*'"),1);
});
test("concurrent provider success admits only one redemption; cleanup never deletes other rate buckets",async t=>{
 const f=await fixture(t),url=new URL(origin),form=new URLSearchParams(field("fixture-concurrent")),now=Math.floor(Date.now()/1000);
 f.sql.prepare("INSERT INTO login_limits(bucket_hash,attempts,window_until) VALUES('turnstile-v1:expired',1,?),('other-rate-bucket',1,?)").run(now-1,now-1);
 const results=await Promise.all([verifyLoginTurnstile(f.on,url,form,{fetcher:async()=>response(),t:now}),verifyLoginTurnstile(f.on,url,form,{fetcher:async()=>response(),t:now})]);
 assert.deepEqual(results.sort(),["denied","verified"]);assert.equal(f.count("login_limits","bucket_hash='turnstile-v1:expired'"),0);assert.equal(f.count("login_limits","bucket_hash='other-rate-bucket'"),1);
});
test("passkey assertion follows verified Turnstile password step without returning a second widget token",async t=>{
 const f=await fixture(t),o=await passkeyFixture();
 let r=await f.post("/account/passkey",{action:"begin",current:password,mfa:f.recoveryCodes[1]},{token:f.token,env:f.on});assert.equal(r.status,200);
 const registration=optionsFrom(await r.text());
 r=await f.post("/account/passkey",{action:"finish",challenge:registration.challenge,credential:JSON.stringify(await o.registration(o.makeExpected(registration.challenge,f.factor)))},{token:f.token,env:f.on});assert.equal(r.status,200);
 let calls=0;t.mock.method(globalThis,"fetch",async u=>{assert.equal(u,"https://challenges.cloudflare.com/turnstile/v0/siteverify");calls++;return response();});
 r=await f.post("/login",{email,password,auth_method:"passkey-start"},{env:f.on});assert.equal(r.status,401);assert.equal(calls,0);
 r=await f.post("/login",{email,password,auth_method:"passkey-start",...field("fixture-passkey")},{env:f.on});assert.equal(r.status,200);const opts=optionsFrom(await r.text());
 r=await f.post("/auth/passkey/complete",{email,challenge:opts.challenge,credential:JSON.stringify(await o.assertion(o.makeExpected(opts.challenge,f.factor)))},{env:f.on});
 assert.equal(r.status,303);assert.equal(f.proof(tokenFrom(r)).method,"passkey");assert.equal(calls,1);
});
