// Real WebCrypto keys and ES256 signatures, synthetic authenticator messages.
// Distinct from physical/browser WebAuthn interoperability certification.
import test from "node:test";
import assert from "node:assert/strict";
import {passkeyBase64,passkeyBytes,passkeyChallenge,passkeyUserHandle,passkeyRp,verifyPasskeyRegistration,verifyPasskeyAssertion,passkeyRegistrationOptions,passkeyAssertionOptions} from "../security-passkey-crypto.mjs";
import {passkeyFixture} from "./security_passkey_fixture.mjs";
const bytes=(...v)=>Uint8Array.from(v);
test("RP exact HTTPS origin, canonical base64url and 32-byte challenge; required user verification",async()=>{
 const f=await passkeyFixture(),e=f.expected;
 assert.deepEqual(passkeyRp(e.origin,e.rpId),{origin:e.origin,rpId:e.rpId});
 for(const [url,rp] of [["http://portal.example.invalid",e.rpId],[e.origin+"/",e.rpId],[e.origin,"example.invalid"],[e.origin+":8443",e.rpId],["https://evil.example.invalid",e.rpId]])assert.equal(passkeyRp(url,rp),null);
 for(const v of ["","ab=","a","a ","a/","AB"])assert.throws(()=>passkeyBytes(v,32));
 assert.equal(passkeyBytes(e.challenge,32).length,32);
 const create=passkeyRegistrationOptions(e,"member@example.invalid"),get=passkeyAssertionOptions(e,[f.credential.credentialId]);
 assert.equal(create.authenticatorSelection.userVerification,"required");assert.equal(create.authenticatorSelection.residentKey,"required");assert.equal(create.pubKeyCredParams[0].alg,-7);assert.equal(get.userVerification,"required");assert.equal(get.allowCredentials.length,1);
});
test("none attestation and P-256 COSE credential are parsed from authenticator data",async()=>{
 const f=await passkeyFixture(),result=await verifyPasskeyRegistration(await f.registration(),f.expected);
 assert.deepEqual(result,f.credential);
 for(const invalid of [
  {flags:0x49},{flags:0x4c},{flags:0x5d&~8},{flags:0xcd},{flags:0x6d},{flags:0x0d},
  {clientChanges:{origin:"https://evil.example.invalid"}},{clientChanges:{challenge:passkeyChallenge()}},{clientChanges:{crossOrigin:true}},{clientChanges:{topOrigin:f.expected.origin}},
  {rawId:passkeyChallenge()},{id:passkeyChallenge()},{fmt:"packed"},{attStmt:new Map([["sig",bytes(1)]])},{append:bytes(0)},{keyMap:new Map([...f.cose,[3,-257]])},
  {keyMap:new Map([...f.cose,[-2,new Uint8Array(32)]])},{attestationBytes:bytes(0xbf,0xff)}
 ])assert.equal(await verifyPasskeyRegistration(await f.registration(f.expected,invalid),f.expected),null);
});
test("signed assertion verifies origin, RP, raw ID, UV/UP and user handle, rejects altered signature and counter replay",async()=>{
 const f=await passkeyFixture(),e=f.expected,c=f.credential;
 const a=await f.assertion();
 assert.deepEqual(await verifyPasskeyAssertion(a,e,c),{signCount:1,backupEligible:true,backedUp:false});
 assert.equal(await verifyPasskeyAssertion(a,e,{...c,signCount:1}),null);
 assert.equal(await verifyPasskeyAssertion(a,{...e,challenge:passkeyChallenge()},c),null);
 assert.equal(await verifyPasskeyAssertion(a,{...e,origin:"https://evil.example.invalid",rpId:"evil.example.invalid"},c),null);
 const invalid=[{flags:9},{flags:12},{flags:5},{flags:0x8d},{flags:0x1d&~8},{flags:0x4d},{clientChanges:{type:"webauthn.create"}},{clientChanges:{crossOrigin:true}},{clientChanges:{origin:"https://evil.example.invalid"}},{handle:passkeyChallenge()},{rawId:passkeyChallenge()},{id:passkeyChallenge()},{append:bytes(1)},{signature:bytes(0x30,6,2,1,0,2,1,1)}];
 for(const change of invalid)assert.equal(await verifyPasskeyAssertion(await f.assertion(e,change),e,c),null);
 const other=await passkeyFixture();assert.equal(await verifyPasskeyAssertion(await f.assertion(e,{signingKey:other.key.privateKey}),e,c),null);
 assert.equal(await verifyPasskeyAssertion(await f.assertion(e,{count:0}),e,{...c,signCount:1}),null);
 assert.deepEqual(await verifyPasskeyAssertion(await f.assertion(e,{count:0,flags:0x1d,handle:null}),e,c),{signCount:0,backupEligible:true,backedUp:true});
 const raw=passkeyBytes(a.response.signature,72);raw[raw.length-1]^=1;
 assert.equal(await verifyPasskeyAssertion({...a,response:{...a.response,signature:passkeyBase64(raw)}},e,c),null);
});
