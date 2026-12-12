import test from "node:test";
import assert from "node:assert/strict";
import {memberMailAddress,planMemberMail,forwardingAddress,forwardRulePayload,emailRoutingClient} from "../mail-routing.mjs";

test("arbitrary existing ID format is preserved except lowercase",()=>{
  assert.equal(memberMailAddress("RinSei_123"),"rinsei_123@poppoo.jp");
  assert.equal(memberMailAddress("001"),"001@poppoo.jp");
  assert.equal(memberMailAddress("A-001"),"a-001@poppoo.jp");
  for(const id of ["","a b","foo@bar","日本語","a".repeat(65),"INFO","noreply","PostMaster"])assert.throws(()=>memberMailAddress(id));
});
test("collision planning never silently rewrites ID or uses activity name",()=>{
  const result=planMemberMail(["Abc","ABC","existing","fresh","admin"],["EXISTING@poppoo.jp"]);
  assert.deepEqual(result.map(x=>x.state),["reserved","blocked","blocked","reserved","blocked"]);
  assert.equal(result[0].address,"abc@poppoo.jp");
  assert.equal(result[1].reason,"member-id-mail-conflict");
});
test("reject forwarding loops and invalid destinations",()=>{
  assert.equal(forwardingAddress(" User+poppoo@EXAMPLE.NET "),"User+poppoo@example.net");
  for(const s of ["x@poppoo.jp","x@a.poppoo.jp","x@bad..net","x@-bad.net","x\ny@example.net","x..y@example.net","a".repeat(65)+"@example.net"])assert.throws(()=>forwardingAddress(s));
});
const target="person@example.net", verified={email:target,verified:"2026-12-12T00:00:00Z"},proof={memberId:"Fixture_1",destination:target,verified:true};
test("member-bound proof and provider verification both required",()=>{
  assert.throws(()=>forwardRulePayload("Fixture_1",target,verified,null),/unverified/);
  assert.throws(()=>forwardRulePayload("Fixture_1",target,{...verified,verified:null},proof),/unverified/);
  assert.throws(()=>forwardRulePayload("Fixture_1",target,verified,{...proof,memberId:"other"}),/unverified/);
  assert.deepEqual(forwardRulePayload("Fixture_1",target,verified,proof),{name:"POPPŌ member fixture_1@poppoo.jp",enabled:true,matchers:[{type:"literal",field:"to",value:"fixture_1@poppoo.jp"}],actions:[{type:"forward",value:[target]}]});
});
test("disabled by default; API paths, payloads and sanitized errors",async()=>{
  const env={POPPOO_MAIL_ROUTING_ENABLED:"true",POPPOO_MAIL_CF_ACCOUNT_ID:"a".repeat(32),POPPOO_MAIL_CF_ZONE_ID:"b".repeat(32),POPPOO_MAIL_CF_TOKEN:"fixture_secret"};
  const calls=[];
  const mock=async(url,opts)=>{calls.push({url,opts});return new Response(JSON.stringify({success:true,result:{id:"c".repeat(32),...verified}}));};
  assert.throws(()=>emailRoutingClient({},mock),/routing-disabled/);
  assert.throws(()=>emailRoutingClient({...env,POPPOO_MAIL_CF_ZONE_ID:"bad"},mock),/config-invalid/);
  const client=emailRoutingClient(env,mock);
  await client.registerDestination(target);
  await client.getDestination("c".repeat(32));
  assert.throws(()=>client.createMemberRule("Fixture_1",target,verified,null),/unverified/);
  await client.createMemberRule("Fixture_1",target,verified,proof);
  assert.equal(calls.length,3);
  assert.equal(calls[0].url,"https://api.cloudflare.com/client/v4/accounts/"+"a".repeat(32)+"/email/routing/addresses");
  assert.deepEqual(JSON.parse(calls[0].opts.body),{email:target});
  assert.equal(calls[1].opts.method,"GET");
  assert.equal(calls[2].url,"https://api.cloudflare.com/client/v4/zones/"+"b".repeat(32)+"/email/routing/rules");
  assert.equal(calls[2].opts.redirect,"manual");
  assert.deepEqual(JSON.parse(calls[2].opts.body).actions,[{type:"forward",value:[target]}]);
  const fail=emailRoutingClient(env,async()=>new Response(JSON.stringify({success:false,errors:[{message:"fixture_secret"}]}),{status:403}));
  await assert.rejects(fail.registerDestination(target),/^Error: routing-provider-rejected$/);
});
