import test from "node:test";
import assert from "node:assert/strict";
import worker from "../index.js";
import {httpFixture} from "./security_passkey_http_fixture.mjs";
import {recordAuthenticationFailure} from "../security-login-risk.mjs";
import {deliverSecurityDiscord,securityDiscordConfig,securityDiscordSummary} from "../security-discord-notifications.mjs";
// Synthetic URLs are never used on the network.
const url="https://discord.com/api/webhooks/123456789012345678/fixture_token_not_a_real_webhook",clock=()=>Math.floor(Date.now()/1000);
const from=t=>new Date(t*1000).toISOString().replace(".000Z","Z");
async function fixture(t){
 const f=await httpFixture();t.after(f.close);
 return {...f,on:{...f.env,PORTAL_PRODUCTION_ENABLED:"true",PORTAL_TEST_MODE:"false",POPPOO_SECURITY_DISCORD_ENABLED:"true",SECURITY_DISCORD_WEBHOOK_URL:url,SECURITY_DISCORD_ENABLED_FROM:from(clock()-5)}};
}
const ack=()=>Response.json({id:"123456789012345678"});
async function alert(f,id){for(let i=0;i<3;i++)await recordAuthenticationFailure(f.db,id);}
test("separate explicit webhook/activation time required, no delivery in test/maintenance/recovery or before activation",async t=>{
 const f=await fixture(t);await alert(f,"member");let calls=0;
 const fetcher=async()=>{calls++;return ack();};
 for(const e of [{...f.on,POPPOO_SECURITY_DISCORD_ENABLED:"false"},{...f.on,PORTAL_TEST_MODE:"true"},{...f.on,PORTAL_MAINTENANCE:"true"},{...f.on,PORTAL_RECOVERY_ENABLED:"true"},{...f.on,DISCORD_WEBHOOK_URL:url.replace("fixture_token_not_a_real_webhook","other_fixture_token_not_a_webhook")},{...f.on,SECURITY_DISCORD_WEBHOOK_URL:"https://example.invalid/"},{...f.on,SECURITY_DISCORD_ENABLED_FROM:from(clock()+3600)}]){
  assert.equal(securityDiscordConfig(e),null);
  assert.equal((await deliverSecurityDiscord(e,{fetcher})).claimed,0);
 }
 assert.equal(calls,0);
 const future={...f.on,SECURITY_DISCORD_ENABLED_FROM:from(clock()+10)};
 assert.equal((await deliverSecurityDiscord(future,{fetcher,t:clock()+11})).claimed,0);
});
test("actual risk events are claimed once across concurrent cron attempts, payload contains no personal data",async t=>{
 const f=await fixture(t);await alert(f,"member");
 const payloads=[];
 const fetcher=async(u,opt)=>{assert.equal(u,url+"?wait=true");assert.equal(opt.redirect,"manual");const body=JSON.parse(opt.body);assert.deepEqual(body.allowed_mentions,{parse:[]});assert.ok(!JSON.stringify(body).includes("member@example.invalid")&&!body.content.includes("member")&&!body.content.includes("192.0.2"));payloads.push(body);return ack();};
 const result=await Promise.all([deliverSecurityDiscord(f.on,{fetcher}),deliverSecurityDiscord(f.on,{fetcher})]);
 assert.equal(result.reduce((n,v)=>n+v.sent,0),1);assert.equal(payloads.length,1);
 assert.equal((await deliverSecurityDiscord(f.on,{fetcher})).claimed,0);
 assert.deepEqual(await securityDiscordSummary(f.on),{enabled:true,pending:0,review:0,sent:1});
 assert.equal(f.count("audit_log","action='security.login.discord.claimed'"),1);
});
test("ambiguous or rejected delivery is recorded and never automatically retried",async t=>{
 const f=await fixture(t);await alert(f,"member");await alert(f,"ordinary");let calls=0;
 const result=await deliverSecurityDiscord(f.on,{fetcher:async()=>{calls++;return new Response(null,{status:calls===1?503:429});}});
 assert.equal(result.uncertain,1);assert.equal(result.rejected,1);assert.equal(calls,2);
 assert.equal((await deliverSecurityDiscord(f.on,{fetcher:async()=>{throw Error("must not resend");}})).claimed,0);
 assert.deepEqual(await securityDiscordSummary(f.on),{enabled:true,pending:0,review:2,sent:0});
});
test("actual scheduled handler delivers only through isolated fake dedicated webhook, monitor is aggregate",async t=>{
 const f=await fixture(t);await alert(f,"member");
 let calls=0;t.mock.method(globalThis,"fetch",async (u,opt)=>{assert.equal(u,url+"?wait=true");calls++;return ack();});
 const tasks=[];await worker.scheduled({},f.on,{waitUntil:p=>tasks.push(p)});await Promise.all(tasks);
 assert.equal(calls,1);
 const administrator=await f.enrollAdmin();
 const r=await f.get("/admin/system-monitor",{env:f.on,token:administrator.token});assert.equal(r.status,200);const html=await r.text();assert.match(html,/セキュリティDiscord通知待ち/);assert.ok(!html.includes(url));
});
