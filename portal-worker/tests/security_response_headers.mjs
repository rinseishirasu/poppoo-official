import test from "node:test";
import assert from "node:assert/strict";
import worker,{securePortalResponse} from "../index.js";

test("HTML has MIME and frame protections, does not rewrite CSP, cookies or body",async()=>{
 const csp="default-src 'none'; script-src 'nonce-fixture'; frame-ancestors 'none'; base-uri 'none'";
 const headers=new Headers({"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":csp,"Cache-Control":"no-store","Referrer-Policy":"same-origin"});
 headers.append("Set-Cookie","__Host-test1=one; Path=/; Secure; HttpOnly; SameSite=Strict");
 headers.append("Set-Cookie","__Host-test2=two; Path=/; Secure; HttpOnly; SameSite=Strict");
 const original=new Response("<html>fixture</html>",{status:403,headers});
 const r=securePortalResponse(original);
 assert.equal(r.status,403);
 assert.equal(r.headers.get("X-Content-Type-Options"),"nosniff");
 assert.equal(r.headers.get("X-Frame-Options"),"DENY");
 assert.equal(r.headers.get("Content-Security-Policy"),csp);
 assert.equal(r.headers.get("Referrer-Policy"),"same-origin");
 assert.equal(r.headers.get("Cache-Control"),"no-store");
 assert.deepEqual(r.headers.getSetCookie(),headers.getSetCookie());
 assert.equal(await r.text(),"<html>fixture</html>");
});

test("missing HTML referrer policy uses a private fallback and remains idempotent",()=>{
 const r=securePortalResponse(new Response("fixture",{headers:{"Content-Type":"Text/HTML; charset=UTF-8"}}));
 assert.equal(r.headers.get("Referrer-Policy"),"no-referrer");
 assert.equal(r.headers.get("X-Frame-Options"),"DENY");
 assert.equal(securePortalResponse(r),r);
});

test("public JSON, CORS preflight and redirect preserve status, cache and destination",async()=>{
 const json=securePortalResponse(new Response('{"ok":true}',{headers:{"Content-Type":"application/json","Access-Control-Allow-Origin":"https://poppoo.jp","Cache-Control":"public, max-age=30"}}));
 assert.equal(json.headers.get("X-Content-Type-Options"),"nosniff");
 assert.equal(json.headers.get("X-Frame-Options"),null);
 assert.equal(json.headers.get("Cache-Control"),"public, max-age=30");
 assert.equal(json.headers.get("Access-Control-Allow-Origin"),"https://poppoo.jp");
 assert.deepEqual(await json.json(),{ok:true});
 const preflight=securePortalResponse(new Response(null,{status:204,headers:{"Access-Control-Allow-Methods":"GET, OPTIONS"}}));
 assert.equal(preflight.status,204);
 assert.equal(preflight.headers.get("Access-Control-Allow-Methods"),"GET, OPTIONS");
 assert.equal(preflight.body,null);
 const redirect=securePortalResponse(Response.redirect("https://portal.poppoo.jp/account",303));
 assert.equal(redirect.status,303);
 assert.equal(redirect.headers.get("Location"),"https://portal.poppoo.jp/account");
 assert.equal(redirect.headers.get("X-Content-Type-Options"),"nosniff");
});

test("early failure paths remain JSON, no-store, and fail closed",async()=>{
 for(const env of [{PORTAL_FEATURE_FLAGS:"[]"},{PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false"}]){
  const r=await worker.fetch(new Request("https://portal.poppoo.jp/"),env);
  assert.equal(r.status,503);
  assert.equal(r.headers.get("X-Content-Type-Options"),"nosniff");
  assert.equal(r.headers.get("Cache-Control"),"no-store");
  assert.match(r.headers.get("Content-Type"),/^application\/json/);
 }
});
