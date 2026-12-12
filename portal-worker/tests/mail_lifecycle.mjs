import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {inspectMailLifecycle,loadMailLifecycleRows,syncMailLifecycle,stopKnownMemberRoute,reconcileStoppedRoute,mailTransitionGuard} from "../mail-lifecycle.mjs";
const id="b".repeat(32),address="one@poppoo.jp",destination="private@example.net";
function fixture(){
 const sql=new DatabaseSync(":memory:");
 for(const name of ["0001_initial.sql","0097_mail_member_registry.sql"])sql.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));
 sql.exec("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES('one','one@poppoo.jp','one','member','active','fixture'); INSERT INTO mail_member_addresses VALUES('one@poppoo.jp','one','reserved',100,NULL);");
 sql.prepare("INSERT INTO mail_member_routes VALUES('one',?,?,1,'active',100)").run(id,destination);
 const stmt=(q,p=[])=>({bind:(...args)=>stmt(q,args),first:async()=>sql.prepare(q).get(...p)??null,all:async()=>({results:sql.prepare(q).all(...p)}),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...p).changes)}})});
 let catchAllEnabled=false,rule={id,name:"POPPŌ member "+address,enabled:true,matchers:[{type:"literal",field:"to",value:address}],actions:[{type:"forward",value:[destination]}]},writes=0,ambiguous=false;
 const client={listRules:async()=>rule?[rule]:[],getCatchAll:async()=>({enabled:catchAllEnabled}),getRule:async()=>rule,stopMemberRule:async()=>{writes++;rule={...rule,actions:[{type:"drop"}]};if(ambiguous)throw Error("timeout");return rule;}};
 return {sql,env:{DB:{prepare:q=>stmt(q),async batch(ops){sql.exec("BEGIN");try{const result=[];for(const op of ops)result.push(await op.run());sql.exec("COMMIT");return result;}catch(e){sql.exec("ROLLBACK");throw e;}}},POPPOO_MAIL_LIFECYCLE_ENABLED:"true"},client,writes:()=>writes,ambiguous:()=>{ambiguous=true;},clearRule:()=>{rule=null;},setCatchAll:value=>{catchAllEnabled=value;}};
}
test("inspection does not expose destination; activity break preserves receipt",async()=>{
 const f=fixture();try{
  const rows=await loadMailLifecycleRows(f.env.DB),rules=await f.client.listRules();
  const report=inspectMailLifecycle(rows,[{id:"one",activityStatus:"休止"}],rules);
  assert.equal(report[0].desired,"keep");assert.equal(report[0].issue,"none");assert.ok(!JSON.stringify(report).includes(destination));
  assert.equal(inspectMailLifecycle(rows,[{id:"one"}],[])[0].issue,"drift");
  assert.equal(inspectMailLifecycle(rows,[{id:"one"}],[...rules,...rules])[0].issue,"duplicate");
  assert.deepEqual(await syncMailLifecycle(f.env,[{id:"one",activityStatus:"休止"}],f.client),{stopped:0,review:0});
  assert.equal(f.writes(),0);
 }finally{f.sql.close();}
});
test("suspension drops exact rule once; retirement retains address",async()=>{
 const f=fixture();try{
  f.sql.exec("UPDATE accounts SET status='suspended'");
  assert.deepEqual(await syncMailLifecycle(f.env,[{id:"one"}],f.client),{stopped:1,review:0});
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_routes").get().state,"stopped");
  assert.deepEqual(await syncMailLifecycle(f.env,[{id:"one",isRetired:true}],f.client),{stopped:0,review:0});
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_addresses").get().state,"retired");
  assert.equal(f.writes(),1);
 }finally{f.sql.close();}
});
test("in-flight activation blocks stop; uncertain stop requires review without repeated writes",async()=>{
 const f=fixture();try{
  f.sql.exec("UPDATE accounts SET status='suspended'; INSERT INTO mail_forwarding_requests(member_id,destination,state,revision,updated_at) VALUES('one','new@example.net','activating',2,100);");
  assert.equal((await syncMailLifecycle(f.env,[{id:"one"}],f.client)).review,1);
  assert.equal(f.writes(),0);
  f.sql.exec("DELETE FROM mail_forwarding_requests");f.ambiguous();
  assert.equal((await syncMailLifecycle(f.env,[{id:"one"}],f.client)).review,1);
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_routes").get().state,"stop_review");
  assert.equal((await syncMailLifecycle(f.env,[{id:"one"}],f.client)).review,1);
  assert.equal(f.writes(),1);
 }finally{f.sql.close();}
});

test("confirmed stop recovery is read-only and invalidates earlier proof",async()=>{
 const f=fixture();try{
  f.sql.exec("UPDATE accounts SET status='suspended'; INSERT INTO mail_forwarding_requests(member_id,destination,state,revision,updated_at,proof_verified_at) VALUES('one','new@example.net','proof_verified',2,100,100)");
  f.ambiguous();
  await syncMailLifecycle(f.env,[{id:"one"}],f.client);
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_routes").get().state,"stop_review");
  await assert.rejects(reconcileStoppedRoute(f.env,"one",f.client),/disabled/);
  assert.equal(await reconcileStoppedRoute({...f.env,POPPOO_MAIL_RECOVERY_ENABLED:"true"},"one",f.client),true);
  assert.equal(f.writes(),1);
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_routes").get().state,"stopped");
  const q=f.sql.prepare("SELECT state,proof_verified_at FROM mail_forwarding_requests").get();
  assert.equal(q.state,"stopped");assert.equal(q.proof_verified_at,null);
 }finally{f.sql.close();}
});

test("retirement before activation requires verified disabled catch-all and no provider rule",async()=>{
 const f=fixture();try{
  f.sql.exec("DELETE FROM mail_member_routes; INSERT INTO mail_forwarding_requests(member_id,destination,state,revision,updated_at,proof_verified_at) VALUES('one','private@example.net','proof_verified',1,100,100)");
  assert.ok((await syncMailLifecycle(f.env,[{id:"one",isRetired:true}],f.client)).review>0);
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_addresses").get().state,"reserved");
  f.clearRule();f.setCatchAll(true);
  assert.ok((await syncMailLifecycle(f.env,[{id:"one",isRetired:true}],f.client)).review>0);
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_addresses").get().state,"reserved");
  f.setCatchAll(false);
  f.sql.exec("UPDATE mail_forwarding_requests SET state='activating'");
  assert.ok((await syncMailLifecycle(f.env,[{id:"one",isRetired:true}],f.client)).review>0);
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_addresses").get().state,"reserved");
  f.sql.exec("UPDATE mail_forwarding_requests SET state='proof_verified'");
  assert.deepEqual(await syncMailLifecycle(f.env,[{id:"one",isRetired:true}],f.client),{stopped:0,review:0});
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_addresses").get().state,"retired");
  assert.equal(f.sql.prepare("SELECT count(*) n FROM mail_forwarding_requests").get().n,0);
  assert.equal(f.writes(),0);
 }finally{f.sql.close();}
});

test("pilot legacy login stays active, suspension blocks until route is stopped",async()=>{
 const f=fixture();try{
  f.env.POPPOO_MAIL_PILOT_MEMBER_ID="one";
  f.sql.exec("UPDATE accounts SET email='legacy@example.net'");
  assert.deepEqual(await syncMailLifecycle(f.env,[{id:"one",published:true}],f.client),{stopped:0,review:0});
  const guard=await mailTransitionGuard(f.env.DB,"accounts.member_id");
  assert.equal(Number(f.sql.prepare("UPDATE accounts SET status='suspended' WHERE id='one'"+guard).run().changes),0);
  const row=(await loadMailLifecycleRows(f.env.DB))[0];
  await stopKnownMemberRoute(f.env,row,"before-transition",f.client);
  assert.equal(Number(f.sql.prepare("UPDATE accounts SET status='suspended' WHERE id='one'"+guard).run().changes),1);
  assert.equal(f.writes(),1);
 }finally{f.sql.close();}
});


test("confirmed general legacy route survives periodic lifecycle and closed setup; suspension still stops",async()=>{
 const f=fixture();try{
  f.sql.exec("UPDATE accounts SET email='legacy@example.net'");
  f.sql.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES('one',?,?,100,'active',1,100)").run(destination,"c".repeat(32));
  const registry=[{id:"one",published:true}];
  assert.deepEqual(await syncMailLifecycle(f.env,registry,f.client),{stopped:0,review:0});
  assert.equal(f.writes(),0);
  f.sql.exec("UPDATE accounts SET status='suspended'");
  assert.deepEqual(await syncMailLifecycle(f.env,registry,f.client),{stopped:1,review:0});
  assert.equal(f.writes(),1);
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_routes").get().state,"stopped");
 }finally{f.sql.close();}
});
test("unconfirmed legacy route is not exempt from lifecycle stop",async()=>{
 const f=fixture();try{
  f.sql.exec("UPDATE accounts SET email='legacy@example.net'");
  assert.deepEqual(await syncMailLifecycle(f.env,[{id:"one",published:true}],f.client),{stopped:1,review:0});
  assert.equal(f.writes(),1);
 }finally{f.sql.close();}
});

test("linked recipient remains active only while canonical link remains available",async()=>{
 const f=fixture();try{
  f.sql.exec("CREATE TABLE account_links(member_id TEXT,state TEXT); CREATE VIEW account_links_active AS SELECT * FROM account_links WHERE state='active'; UPDATE accounts SET password_hash='linked-secondary-disabled-v1'; INSERT INTO account_links VALUES('one','active')");
  const registry=[{id:"one",published:true}];
  assert.deepEqual(await syncMailLifecycle(f.env,registry,f.client),{stopped:0,review:0});
  assert.equal(f.writes(),0);
  f.sql.exec("UPDATE account_links SET state='blocked'");
  assert.deepEqual(await syncMailLifecycle(f.env,registry,f.client),{stopped:1,review:0});
  assert.equal(f.writes(),1);
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_routes").get().state,"stopped");
  assert.equal(f.sql.prepare("SELECT state FROM mail_member_addresses").get().state,"reserved");
 }finally{f.sql.close();}
});
