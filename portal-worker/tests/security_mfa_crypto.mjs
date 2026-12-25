import test from "node:test";
import assert from "node:assert/strict";
import {timingSafeEqual} from "node:crypto";
import {mfaCryptoReady,generateTotpSecret,sealTotpSecret,openTotpSecret,totpCode,matchTotpStep,generateRecoveryCode,recoveryCodeDigest} from "../security-mfa-crypto.mjs";
// Cloudflare Workers provides timingSafeEqual; Node's WebCrypto needs this fixture adapter.
if(!crypto.subtle.timingSafeEqual)crypto.subtle.timingSafeEqual=(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b));
const fixture={SECURITY_MFA_MASTER_KEY:"0123456789abcdef".repeat(4),PASSWORD_PEPPER:"f1e2d3c4b5a69788".repeat(4)};
const alternate={...fixture,SECURITY_MFA_MASTER_KEY:"1234567890abcdef".repeat(4)};
const secret="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // RFC 6238 Appendix B SHA1 test seed.
test("RFC 6238 SHA1 test vectors (six-digit truncation, including beyond 2038)",async()=>{
 for(const [time,code] of [[59,"287082"],[1111111109,"081804"],[1111111111,"050471"],[1234567890,"005924"],[2000000000,"279037"],[20000000000,"353130"]])assert.equal(await totpCode(secret,time),code);
});
test("fixed adjacent step window and consumed step exclusion; malformed submissions are rejected",async()=>{
 const time=1800000000,step=time/30;
 const earlier=await totpCode(secret,time-30),current=await totpCode(secret,time),later=await totpCode(secret,time+30),tooOld=await totpCode(secret,time-90);
 assert.equal(await matchTotpStep(secret,earlier,time),step-1);
 assert.equal(await matchTotpStep(secret,current,time),step);
 assert.equal(await matchTotpStep(secret,later,time),step+1);
 assert.equal(await matchTotpStep(secret,current,time,step),null);
 assert.equal(await matchTotpStep(secret,earlier,time,step),null);
 assert.equal(await matchTotpStep(secret,tooOld,time),null);
 for(const value of ["","12345","1234567"," 123456","１２３４５６",123456])assert.equal(await matchTotpStep(secret,value,time),null);
 assert.equal(await matchTotpStep(secret,current,-1),null);
 assert.equal(await matchTotpStep(secret,current,time,NaN),null);
});
test("generated secrets have canonical base32 form and AES-GCM envelopes are randomized and account-bound",async()=>{
 const a=generateTotpSecret(),b=generateTotpSecret();
 assert.match(a,/^[A-Z2-7]{32}$/);assert.notEqual(a,b);
 const sealed=await sealTotpSecret(fixture,"account-a",a),again=await sealTotpSecret(fixture,"account-a",a);
 assert.match(sealed,/^v1\.[a-f0-9]{24}\.[a-f0-9]{72}$/);assert.notEqual(sealed,again);assert.ok(!sealed.includes(a));
 assert.equal(await openTotpSecret(fixture,"account-a",sealed),a);
 assert.equal(await openTotpSecret(fixture,"account-a",again),a);
 await assert.rejects(openTotpSecret(fixture,"account-b",sealed));
 await assert.rejects(openTotpSecret(alternate,"account-a",sealed));
 await assert.rejects(openTotpSecret(fixture,"account-a",sealed.slice(0,-1)+(sealed.endsWith("0")?"1":"0")));
 await assert.rejects(openTotpSecret(fixture,"account-a","v2"+sealed.slice(2)));
 await assert.rejects(sealTotpSecret(fixture,"account-a","invalid"));
});
test("MFA crypto requires a separate configured master key; no permissive fallback",async()=>{
 assert.equal(mfaCryptoReady(fixture),true);
 for(const env of [{},{SECURITY_MFA_MASTER_KEY:"0".repeat(64)},{SECURITY_MFA_MASTER_KEY:"bad"},{...fixture,SECURITY_MFA_MASTER_KEY:fixture.PASSWORD_PEPPER}]){
  assert.equal(mfaCryptoReady(env),false);
  await assert.rejects(sealTotpSecret(env,"account",secret));
 }
});
test("high-entropy recovery codes use account- and key-bound digest, tolerate canonical hyphen/case formatting",async()=>{
 const code=generateRecoveryCode(),other=generateRecoveryCode();
 assert.match(code,/^(?:[A-F0-9]{4}-){7}[A-F0-9]{4}$/);assert.notEqual(code,other);
 const d=await recoveryCodeDigest(fixture,"a",code);
 assert.match(d,/^v1\.[a-f0-9]{64}$/);assert.equal(d,await recoveryCodeDigest(fixture,"a",code.replaceAll("-","").toLowerCase()));
 assert.notEqual(d,await recoveryCodeDigest(fixture,"b",code));
 assert.notEqual(d,await recoveryCodeDigest(alternate,"a",code));
 assert.notEqual(d,await recoveryCodeDigest(fixture,"a",other));
 for(const input of ["",code+"X",code.replace("-"," "),code.slice(1)])assert.equal(await recoveryCodeDigest(fixture,"a",input),null);
 await assert.rejects(recoveryCodeDigest(fixture,"",code));
 await assert.rejects(recoveryCodeDigest({}, "a",code));
});
