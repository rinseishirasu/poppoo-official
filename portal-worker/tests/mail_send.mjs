import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {classifyAdditive} from "../../scripts/db-release-plan.mjs";
import {reserveMemberMail,prepareMemberForwarding,acceptMemberMailProof} from "../mail-registry.mjs";
import {claimMailSend,sendMemberMailProof,MAIL_SEND_LIMIT} from "../mail-send.mjs";
import {checkMemberProviderDestination,activateMemberRoute,reconcileMemberActivation} from "../mail-provider.mjs";
import {issueMemberMailProof,memberMailSetupState} from "../mail-registry.mjs";
const migration=name=>readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");
const fixture=()=>{
 const sql=new DatabaseSync(":memory:");
 for(const name of ["0001_initial.sql","0097_mail_member_registry.sql","0098_mail_send_budget.sql"])sql.exec(migration(name));
 const stmt=(q,p=[])=>({bind:(...args)=>stmt(q,args),first:async()=>sql.prepare(q).get(...p)??null,run:async()=>({meta:{changes:Number(sql.prepare(q).run(...p).changes)}})});
 const db={prepare:q=>stmt(q),async batch(ops){sql.exec("BEGIN");try{const out=[];for(const op of ops)out.push(await op.run());sql.exec("COMMIT");return out;}catch(e){sql.exec("ROLLBACK");throw e;}}},session={id:"one",member_id:"one",role:"member"};
 sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES('one','one@poppoo.jp','one','member','active','fixture')").run();
 return {sql,db,session};
};
test("send budget is additive",()=>assert.equal(classifyAdditive(migration("0098_mail_send_budget.sql")).length,3));
test("proof send is explicitly gated and delivers only to the saved pending destination",async()=>{
 const {sql,db,session}=fixture();
 try{
  await reserveMemberMail(db,"one",[{id:"one"}],100);
  await prepareMemberForwarding(db,session,"private@example.net",101);
  const messages=[],binding={send:async m=>{messages.push(m);return {messageId:"fixture"};}};
  await assert.rejects(sendMemberMailProof({DB:db,POPPOO_MAIL_SENDER:binding},session,102),/disabled/);
  const env={DB:db,POPPOO_MAIL_SEND_ENABLED:"true",POPPOO_MAIL_SENDER:binding};
  assert.equal(await sendMemberMailProof(env,session,102),true);
  assert.equal(messages[0].from,"noreply@poppoo.jp");
  assert.equal(messages[0].to,"private@example.net");
  const code=messages[0].text.match(/[a-f0-9]{64}/)[0];
  await assert.rejects(sendMemberMailProof(env,session,103),/limit/);
  assert.equal(await acceptMemberMailProof(db,session,code,104),true);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_member_routes").get().n,0);
  assert.equal(messages.length,1);
 }finally{sql.close();}
});
test("failed sends count, per-member and global rolling limits are enforced",async()=>{
 const {sql,db,session}=fixture();
 try{
  await reserveMemberMail(db,"one",[{id:"one"}],100);
  await prepareMemberForwarding(db,session,"private@example.net",101);
  const env={DB:db,POPPOO_MAIL_SEND_ENABLED:"true",POPPOO_MAIL_SENDER:{send:async()=>{throw Error("private provider error");}}};
  await assert.rejects(sendMemberMailProof(env,session,102),/^Error: mail-send-failed$/);
  for(const at of [162,222,282,342])assert.equal(await claimMailSend(db,session,at),true);
  assert.equal(await claimMailSend(db,session,402),false);
  const put=sql.prepare("INSERT INTO mail_send_attempts VALUES(?,?,?)");
  for(let i=0;i<MAIL_SEND_LIMIT-5;i++)put.run("fixture-"+i,"other",400);
  assert.equal(await claimMailSend(db,session,90000),false);
  assert.equal(await claimMailSend(db,session,31*86400+401),true);
 }finally{sql.close();}
});

test("provider registration follows member proof, reuses existing destination and never activates a route",async()=>{
 const {sql,db,session}=fixture();
 try{
  await reserveMemberMail(db,"one",[{id:"one"}],100);
  await prepareMemberForwarding(db,session,"private@example.net",101);
  const calls=[],id="a".repeat(32),row={id,email:"private@example.net",verified:null};
  const client={findDestination:async()=>{calls.push("find");return null;},registerDestination:async()=>{calls.push("register");return row;},getDestination:async value=>{calls.push("get");assert.equal(value,id);return {...row,verified:"2026-12-12T00:00:00Z"};}};
  await assert.rejects(checkMemberProviderDestination({DB:db},session,client),/unavailable/);
  assert.deepEqual(calls,[]);
  const proof=await issueMemberMailProof(db,session,102);
  assert.equal(await acceptMemberMailProof(db,session,proof.code,103),true);
  assert.deepEqual(await checkMemberProviderDestination({DB:db},session,client),{verified:false});
  assert.deepEqual(await checkMemberProviderDestination({DB:db},session,client),{verified:true});
  assert.deepEqual(calls,["find","register","get"]);
  assert.equal((await memberMailSetupState(db,session)).ready,false);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_member_routes").get().n,0);
  await prepareMemberForwarding(db,session,"changed@example.net",104);
  await assert.rejects(checkMemberProviderDestination({DB:db},session,client),/unavailable/);
  assert.equal((await memberMailSetupState(db,session)).provider_destination_id,null);
 }finally{sql.close();}
});

test("rule activation creates and replaces an owned rule, rejects collision and locks ambiguous writes",async()=>{
 const {sql,db,session}=fixture();
 try{
  await reserveMemberMail(db,"one",[{id:"one"}],100);
  const id="a".repeat(32),ruleId="b".repeat(32);
  let target="private@example.net",rule=null,creates=0,updates=0,ambiguous=false,verified=true;
  const providerRow=()=>({id,email:target,verified:verified?"2026-12-12T00:00:00Z":null});
  const ruleRow=(destination)=>({id:ruleId,name:"POPPŌ member one@poppoo.jp",enabled:true,matchers:[{type:"literal",field:"to",value:"one@poppoo.jp"}],actions:[{type:"forward",value:[destination]}]});
  const client={findDestination:async()=>providerRow(),getDestination:async()=>providerRow(),listRules:async()=>rule?[rule]:[],getRule:async()=>rule,
   createMemberRule:async(_id,destination)=>{creates++;rule=ruleRow(destination);return rule;},
   updateMemberRule:async(_rid,_id,destination)=>{updates++;rule=ruleRow(destination);if(ambiguous)throw Error("timeout");return rule;}};
  const env={DB:db,POPPOO_MAIL_ACTIVATION_ENABLED:"true"};
  async function prepare(at){await prepareMemberForwarding(db,session,target,at);const p=await issueMemberMailProof(db,session,at+1);assert.equal(await acceptMemberMailProof(db,session,p.code,at+2),true);await checkMemberProviderDestination(env,session,client);}
  await prepare(100);
  verified=false;
  await assert.rejects(activateMemberRoute(env,session,client),/rejected/);
  assert.equal(creates,0);
  verified=true;
  rule=ruleRow("unowned@example.net");
  await assert.rejects(activateMemberRoute(env,session,client),/rejected/);
  assert.equal(creates,0);
  rule=null;
  assert.equal(await activateMemberRoute(env,session,client),true);
  assert.equal(creates,1);
  assert.equal((await memberMailSetupState(db,session)).ready,true);
  await assert.rejects(activateMemberRoute(env,session,client),/unavailable/);
  target="changed@example.net";
  await prepare(200);
  assert.equal((await memberMailSetupState(db,session)).active_destination,"private@example.net");
  assert.equal(await activateMemberRoute(env,session,client),true);
  assert.equal(updates,1);
  assert.equal((await memberMailSetupState(db,session)).active_destination,target);
  target="third@example.net";
  await prepare(300);ambiguous=true;
  await assert.rejects(activateMemberRoute(env,session,client),/review/);
  const state=await memberMailSetupState(db,session);
  assert.equal(state.request_state,"activation_review");
  assert.equal(state.ready,false);
  assert.equal(state.active_destination,"changed@example.net");
  await assert.rejects(prepareMemberForwarding(db,session,"fourth@example.net"),/in-progress/);
  await assert.rejects(activateMemberRoute(env,session,client),/unavailable/);
  assert.equal(updates,2);
  await assert.rejects(reconcileMemberActivation(env,session,client),/disabled/);
  assert.equal(await reconcileMemberActivation({...env,POPPOO_MAIL_RECOVERY_ENABLED:"true"},session,client),true);
  assert.equal(updates,2);
  assert.equal((await memberMailSetupState(db,session)).active_destination,"third@example.net");
  assert.equal((await memberMailSetupState(db,session)).ready,true);
  sql.exec("UPDATE mail_member_routes SET state='stopped'; UPDATE mail_forwarding_requests SET state='stopped',proof_verified_at=NULL,provider_destination_id=NULL");
  rule={...rule,actions:[{type:"drop"}]};ambiguous=false;
  await assert.rejects(activateMemberRoute(env,session,client),/unavailable/);
  await prepare(400);
  assert.equal(await activateMemberRoute(env,session,client),true);
  assert.equal(updates,3);assert.equal(creates,1);
  assert.equal((await memberMailSetupState(db,session)).ready,true);
 }finally{sql.close();}
});


test("admin delivery test uses only system admin external address, shared budget and sanitized audit",async()=>{
 const {sql,db,session}=fixture();
 try{
  const {sendAdminMailTest}=await import("../mail-send.mjs");
  sql.exec("CREATE TABLE administrator_authority(account_id TEXT PRIMARY KEY,level TEXT NOT NULL); INSERT INTO accounts(id,email,role,status,password_hash) VALUES('admin','private@example.net','admin','active','fixture'); INSERT INTO administrator_authority VALUES('admin','system')");
  const actor={id:"admin",role:"admin"},messages=[];
  const env={DB:db,POPPOO_MAIL_MANAGEMENT_ENABLED:"true",POPPOO_MAIL_SEND_ENABLED:"true",POPPOO_MAIL_SENDER:{send:async m=>messages.push(m)}};
  await assert.rejects(sendAdminMailTest({...env,POPPOO_MAIL_SEND_ENABLED:"false"},actor,100),/unavailable/);
  await assert.rejects(sendAdminMailTest(env,session,100),/unavailable/);
  sql.exec("UPDATE administrator_authority SET level='operations'");
  await assert.rejects(sendAdminMailTest(env,actor,100),/unavailable/);
  sql.exec("UPDATE administrator_authority SET level='system'; UPDATE accounts SET email='admin@poppoo.jp' WHERE id='admin'");
  await assert.rejects(sendAdminMailTest(env,actor,100),/unavailable/);
  sql.exec("UPDATE accounts SET email='private@example.net' WHERE id='admin'");
  assert.equal(await sendAdminMailTest(env,{...actor,email:"other@example.net"},100),true);
  assert.equal(messages[0].to,"private@example.net");assert.equal(messages[0].from,"noreply@poppoo.jp");
  await assert.rejects(sendAdminMailTest(env,actor,101),/limit/);
  await assert.rejects(sendAdminMailTest({...env,POPPOO_MAIL_SENDER:{send:async()=>{throw Error("private-provider-error")}}},actor,160),/^Error: mail-test-send-failed$/);
  await sendAdminMailTest(env,actor,220);
  await assert.rejects(sendAdminMailTest(env,actor,280),/limit/);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_send_attempts").get().n,3);
  const audit=sql.prepare("SELECT action,target_id FROM audit_log WHERE actor_id='admin'").all();
  assert.equal(audit.length,6);assert.equal(audit.filter(r=>r.action==="mail.test.accepted").length,2);assert.equal(audit.filter(r=>r.action==="mail.test.uncertain").length,1);
  assert.ok(!JSON.stringify(audit).includes("private"));
  const put=sql.prepare("INSERT INTO mail_send_attempts VALUES(?,?,?)");
  for(let i=0;i<MAIL_SEND_LIMIT-3;i++)put.run("budget-"+i,"other",300);
  await assert.rejects(sendAdminMailTest(env,actor,90000),/limit/);
  assert.equal(await claimMailSend(db,session,90000),false);
  assert.equal(messages.length,2);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_member_routes").get().n,0);
 }finally{sql.close();}
});
