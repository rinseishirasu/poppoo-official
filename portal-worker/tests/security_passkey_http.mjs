import test from "node:test";
import assert from "node:assert/strict";
import {httpFixture,email,password,csrf,otherCsrf,tokenFrom,optionsFrom} from "./security_passkey_http_fixture.mjs";
import {passkeyFixture} from "./security_passkey_fixture.mjs";
import {totpCode} from "../security-mfa-crypto.mjs";
async function fixture(t){const f=await httpFixture();t.after(f.close);return f;}
async function register(f){
 const o=await passkeyFixture();
 let r=await f.get("/account/passkey",{token:f.token});assert.equal(r.status,200);assert.match(await r.text(),/パスキー設定/);
 r=await f.post("/account/passkey",{action:"begin",current:password,mfa:f.recoveryCodes[1]},{token:f.token});
 assert.equal(r.status,200);assert.equal(r.headers.get("Cache-Control"),"no-store");assert.equal(r.headers.get("Referrer-Policy"),"same-origin");
 const html=await r.text();assert.match(html,/data-passkey-ceremony="create"/);assert.match(html,/src="\/security\/passkey.js"/);assert.ok(!html.includes(password)&&!html.includes(f.recoveryCodes[1]));
 const options=optionsFrom(html);assert.equal(f.count("security_passkey_credentials"),0);
 r=await f.post("/account/passkey",{action:"finish",challenge:options.challenge,credential:JSON.stringify(await o.registration(o.makeExpected(options.challenge,f.factor)))},{token:f.token});
 assert.equal(r.status,200);assert.match(await r.text(),/パスキーを登録しました/);assert.match(r.headers.get("Set-Cookie"),/__Host-poppoo_session=;/);assert.equal(f.count("security_passkey_credentials"),1);assert.equal(await f.readSession(f.token),null);
 return o;
}
test("routes are hidden and denied outside the exact test environment; no passwordless enrollment",async t=>{
 const f=await fixture(t);
 let r=await f.get("/");assert.equal(r.status,200);assert.match(await r.text(),/value="passkey-start"/);
 r=await f.get("/security/passkey.js");assert.equal(r.status,200);assert.match(r.headers.get("Content-Type"),/javascript/);assert.equal(r.headers.get("Cache-Control"),"no-store");new Function(await r.text());
 for(const env of [{...f.env,POPPOO_SECURITY_PASSKEY_TEST_ENABLED:"false"},{...f.env,PORTAL_PRODUCTION_ENABLED:"true"},{...f.env,SECURITY_PASSKEY_ORIGIN:"https://wrong.example.invalid"}]){
  r=await f.get("/",{env});assert.ok(!(await r.text()).includes('value="passkey-start"'));
  assert.equal((await f.get("/security/passkey.js",{env})).status,404);
  assert.equal((await f.get("/account/passkey",{env,token:f.token})).status,404);
  assert.equal((await f.post("/auth/passkey/complete",{email,challenge:"x",credential:"{}"},{env})).status,404);
 }
 assert.equal((await f.get("/account/passkey")).status,403);
 assert.equal((await f.post("/account/passkey",{action:"begin",current:"wrong",mfa:f.recoveryCodes[1]},{token:f.token})).status,401);
 assert.equal((await f.post("/account/passkey",{action:"begin",current:password,mfa:f.recoveryCodes[1]},{token:f.token,from:"null"})).status,403);
 assert.equal(f.count("security_passkey_challenges"),0);
});
test("real login endpoints bind password, account, browser and destination; only verified proof issues session",async t=>{
 const f=await fixture(t),o=await register(f);
 const start={email,password,auth_method:"passkey-start",mfa:""};
 let r=await f.post("/login",{...start,password:"wrong"},{token:f.ordinaryToken});assert.equal(r.status,401);assert.equal(f.count("security_passkey_challenges","purpose='assertion'"),0);
 r=await f.post("/login?open=account",start,{token:f.ordinaryToken});assert.equal(r.status,200);assert.equal(tokenFrom(r),"");assert.ok(await f.readSession(f.ordinaryToken));
 const html=await r.text();assert.match(html,/data-passkey-ceremony="get"/);assert.match(html,/action="\/auth\/passkey\/complete\?open=account"/);assert.ok(!html.includes(password));
 const opts=optionsFrom(html),credential=JSON.stringify(await o.assertion(o.makeExpected(opts.challenge,f.factor))),fields={email,challenge:opts.challenge,credential},action="/auth/passkey/complete?open=account";
 r=await f.post(action,fields,{csrf:otherCsrf,token:f.ordinaryToken});assert.equal(r.status,401);assert.equal(tokenFrom(r),"");
 r=await f.post("/auth/passkey/complete",fields,{token:f.ordinaryToken});assert.equal(r.status,401);
 r=await f.post(action,{...fields,email:"ordinary@example.invalid"},{token:f.ordinaryToken});assert.equal(r.status,401);
 r=await f.post(action,fields,{from:"https://other.example.invalid"});assert.equal(r.status,403);
 assert.ok(await f.readSession(f.ordinaryToken));assert.equal(f.count("sessions","account_id='member'"),0);
 r=await f.post(action,fields,{token:f.ordinaryToken});assert.equal(r.status,303);const token=tokenFrom(r);assert.ok(token);assert.equal((await f.readSession(token)).id,"member");assert.deepEqual({...f.proof(token)},{method:"passkey",used:1});assert.equal(await f.readSession(f.ordinaryToken),null);
 r=await f.post(action,fields,{token});assert.equal(r.status,401);assert.ok(await f.readSession(token));
});
test("missing challenge and invalid signatures do not grant access; TOTP and recovery stay available",async t=>{
 const f=await fixture(t),o=await register(f);
 const start={email,password,auth_method:"passkey-start"};
 let r=await f.post("/auth/passkey/complete",{email,challenge:o.expected.challenge,credential:JSON.stringify(await o.assertion())});assert.equal(r.status,401);
 r=await f.post("/login",start);assert.equal(r.status,200);const opts=optionsFrom(await r.text());
 const expected=o.makeExpected(opts.challenge,f.factor),bad=await o.assertion(expected,{flags:0x09});
 r=await f.post("/auth/passkey/complete",{email,challenge:opts.challenge,credential:JSON.stringify(bad)});assert.equal(r.status,401);assert.equal(tokenFrom(r),"");
 r=await f.post("/login",{email,password,mfa:f.recoveryCodes[2]});assert.equal(r.status,303);assert.equal(f.proof(tokenFrom(r)).method,"recovery");
 r=await f.post("/login",{email,password,mfa:await totpCode(f.secret,Math.floor(Date.now()/1000))});assert.equal(r.status,303);assert.equal(f.proof(tokenFrom(r)).method,"totp");
 r=await f.post("/login",{...start,mfa:f.recoveryCodes[3]});assert.equal(r.status,400);
});
