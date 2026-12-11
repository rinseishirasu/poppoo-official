import test from "node:test";
import assert from "node:assert/strict";
import {commonMailCatalog,inspectCommonMail} from "../mail-common.mjs";
import {memberMailAddress,emailRoutingClient} from "../mail-routing.mjs";
test("common aliases are reserved and all initial candidates are in the catalog",()=>{
 assert.equal(commonMailCatalog.length,29);
 assert.equal(new Set(commonMailCatalog.map(x=>x.address)).size,29);
 assert.equal(commonMailCatalog.filter(x=>x.initial).length,12);
 for(const row of commonMailCatalog)assert.throws(()=>memberMailAddress(row.local.toUpperCase()),/reserved/);
 assert.ok(inspectCommonMail().every(x=>x.state==="unverified"));
});
test("inventory reports forwarding configuration, not deliverability or personal destinations",()=>{
 const rule={id:"private-rule-id",enabled:true,matchers:[{type:"literal",field:"to",value:"INFO@poppoo.jp"}],actions:[{type:"forward",value:["private@example.net"]}]};
 const state=(rules,local="info")=>inspectCommonMail(rules).find(r=>r.local===local).state;
 assert.equal(state([rule]),"forward-configured");
 assert.equal(state([rule],"recruit"),"unconfigured");
 assert.equal(state([rule,rule]),"duplicate");
 assert.equal(state([{...rule,enabled:false}]),"disabled");
 assert.equal(state([{...rule,actions:[{type:"drop"}]}]),"review");
 assert.ok(!JSON.stringify(inspectCommonMail([rule])).includes("private"));
});
test("catch-all inspection uses GET and never changes provider settings",async()=>{
 const env={POPPOO_MAIL_ROUTING_ENABLED:"true",POPPOO_MAIL_CF_ACCOUNT_ID:"a".repeat(32),POPPOO_MAIL_CF_ZONE_ID:"b".repeat(32),POPPOO_MAIL_CF_TOKEN:"fixture"};
 let calls=0;
 const client=emailRoutingClient(env,async(url,options)=>{
  calls++;assert.ok(url.endsWith("/zones/"+"b".repeat(32)+"/email/routing/rules/catch_all"));assert.equal(options.method,"GET");
  return {ok:true,json:async()=>({success:true,result:{enabled:false}})};
 });
 assert.deepEqual(await client.getCatchAll(),{enabled:false});assert.equal(calls,1);
});
