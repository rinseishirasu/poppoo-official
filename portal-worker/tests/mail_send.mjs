import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {classifyAdditive} from "../../scripts/db-release-plan.mjs";
import {reserveMemberMail,prepareMemberForwarding,acceptMemberMailProof} from "../mail-registry.mjs";
import {claimMailSend,sendMemberMailProof,MAIL_SEND_LIMIT} from "../mail-send.mjs";
const migration=name=>readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");
const fixture=()=>{
 const sql=new DatabaseSync(":memory:");
 for(const name of ["0001_initial.sql","0097_mail_member_registry.sql","0098_mail_send_budget.sql"])sql.exec(migration(name));
 const stmt=(q,p=[])=>({bind:(...args)=>stmt(q,args),first:async()=>sql.prepare(q).get(...p)??null,run:async()=>({meta:{changes:Number(sql.prepare(q).run(...p).changes)}})});
 const db={prepare:q=>stmt(q)},session={id:"one",member_id:"one",role:"member"};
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
