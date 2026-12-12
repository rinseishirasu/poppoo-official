import test from "node:test";
import {activateMemberRoute,reconcileMemberActivation} from "../mail-provider.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {classifyAdditive} from "../../scripts/db-release-plan.mjs";
import {reserveMemberMail,reserveLoginAddress,reserveRegistryMail,beginForwardingRequest,retireMemberMail,memberMailSetupState,prepareMemberForwarding,issueMemberMailProof,acceptMemberMailProof,saveMemberProviderDestination,claimMemberRouteActivation,finishMemberRouteActivation} from "../mail-registry.mjs";

const sqlText=readFileSync(new URL("../migrations/0097_mail_member_registry.sql",import.meta.url),"utf8");
function fixture(){
 const sql=new DatabaseSync(":memory:");
 sql.exec(readFileSync(new URL("../migrations/0001_initial.sql",import.meta.url),"utf8"));
 sql.exec(sqlText);
 const statement=(q,args=[])=>({
  bind:(...p)=>statement(q,p),
  first:async()=>sql.prepare(q).get(...args)??null,
  run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}})
 });
 return {sql,db:{prepare:q=>statement(q),batch:async stmts=>{sql.exec("BEGIN");try{const out=[];for(const st of stmts)out.push(await st.run());sql.exec("COMMIT");return out;}catch(e){sql.exec("ROLLBACK");throw e;}}}};
}
test("migration accepted by additive release planner",()=>assert.equal(classifyAdditive(sqlText).length,5));
test("reserve from committed registry, preserve case and existing IDs, reject ambiguous and retired records",async()=>{
 const {sql,db}=fixture();
 try{
  const members=[{id:"ID_001",published:false},{id:"Ambiguous"},{id:"AMBIGUOUS"},{id:"admin"},{id:"gone",isRetired:true},{id:"occupied"},{id:"owned"}];
  sql.prepare("INSERT INTO accounts(id,email,member_id,role) VALUES(?,?,?,'member')").run("a","occupied@poppoo.jp","other");
  sql.prepare("INSERT INTO accounts(id,email,member_id,role) VALUES(?,?,?,'member')").run("b","owned@poppoo.jp","owned");
  const r=await reserveRegistryMail(db,members,100);
  assert.deepEqual(r.map(x=>x.state),["reserved","blocked","blocked","blocked","blocked","reserved"]);
  assert.equal(r[0].address,"id_001@poppoo.jp");
  assert.equal((await reserveMemberMail(db,"ID_001",members,200)).created_at,100);
  await assert.rejects(reserveMemberMail(db,"Ambiguous",members),/conflict/);
  await assert.rejects(reserveMemberMail(db,"gone",members),/not-eligible/);
  await assert.rejects(reserveMemberMail(db,"unknown",members),/not-eligible/);
  assert.equal(await retireMemberMail(db,"ID_001",300),true);
  await assert.rejects(reserveMemberMail(db,"ID_001",members),/unavailable/);
  await assert.rejects(reserveMemberMail(db,"id_001",[{id:"id_001"}]),/conflict/);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_member_addresses").get().n,2);
 }finally{sql.close();}
});
test("forwarding preparation revokes old proof but never alters current route or account",async()=>{
 const {sql,db}=fixture();
 try{
  await reserveMemberMail(db,"one",[{id:"one"}],100);
  await assert.rejects(beginForwardingRequest(db,"other","x@example.net"),/unavailable/);
  await assert.rejects(beginForwardingRequest(db,"one","x@poppoo.jp"),/loop/);
  const first=await beginForwardingRequest(db,"one","a@example.net",101);
  assert.equal(first.revision,1);
  assert.equal(first.destination,undefined);
  sql.prepare("UPDATE mail_forwarding_requests SET proof_hash='test',proof_verified_at=101,provider_destination_id='fixture' WHERE member_id='one'").run();
  sql.prepare("INSERT INTO mail_member_routes VALUES('one','rule','old@example.net',1,'active',100)").run();
  const second=await beginForwardingRequest(db,"one","b@example.net",102);
  assert.equal(second.revision,2);
  const row=sql.prepare("SELECT * FROM mail_forwarding_requests").get();
  assert.equal(row.proof_hash,null);
  assert.equal(row.proof_verified_at,null);
  assert.equal(row.provider_destination_id,null);
  assert.equal(sql.prepare("SELECT destination FROM mail_member_routes").get().destination,"old@example.net");
  assert.equal(await retireMemberMail(db,"one"),false);
  assert.equal(sql.prepare("SELECT count(*) n FROM accounts").get().n,0);
 }finally{sql.close();}
});

test("official login address only from published member, not from submitted email",async()=>{
 const {sql,db}=fixture();
 try{
  const registry=[{id:"Member_1",published:true},{id:"draft",published:false},{id:"retired",published:true,isRetired:true}];
  assert.equal(await reserveLoginAddress(db,"Member_1",registry,100),"member_1@poppoo.jp");
  await assert.rejects(reserveLoginAddress(db,"draft",registry),/not-eligible/);
  await assert.rejects(reserveLoginAddress(db,"retired",registry),/not-eligible/);
  await assert.rejects(reserveLoginAddress(db,"Member_1",[...registry,{id:"member_1",published:true}]),/conflict/);
  assert.equal(sql.prepare("SELECT count(*) n FROM accounts").get().n,0);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_member_addresses").get().n,1);
 }finally{sql.close();}
});

test("first-login setup is member-bound and cannot be completed by a pending destination",async()=>{
 const {sql,db}=fixture();
 try{
  await reserveMemberMail(db,"one",[{id:"one"}],100);
  await reserveMemberMail(db,"two",[{id:"two"}],100);
  sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,'member','active','fixture')").run("acct1","one@poppoo.jp","one");
  sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,'member','active','fixture')").run("acct2","two@example.net","two");
  const member={id:"acct1",member_id:"one",role:"member"};
  assert.equal((await memberMailSetupState(db,member)).ready,false);
  assert.equal(await memberMailSetupState(db,{...member,member_id:"two"}),null);
  assert.equal(await memberMailSetupState(db,{...member,role:"admin"}),null);
  assert.equal(await memberMailSetupState(db,{id:"acct2",member_id:"two",role:"member"}),null);
  await assert.rejects(prepareMemberForwarding(db,{...member,member_id:"two"},"private@example.net"),/unavailable/);
  const saved=await prepareMemberForwarding(db,member,"private@example.net",101);
  assert.equal(saved.revision,1);
  assert.equal((await prepareMemberForwarding(db,member,"private@example.net",102)).unchanged,true);
  const pending=await memberMailSetupState(db,member);
  assert.equal(pending.ready,false);
  assert.equal(pending.pending_destination,"private@example.net");
  assert.equal(pending.request_revision,1);
  sql.prepare("INSERT INTO mail_member_routes VALUES('one','rule','private@example.net',1,'active',103)").run();
  assert.equal((await memberMailSetupState(db,member)).ready,true);
  await prepareMemberForwarding(db,member,"new@example.net",104);
  const changing=await memberMailSetupState(db,member);
  assert.equal(changing.ready,true);
  assert.equal(changing.active_destination,"private@example.net");
  assert.equal(changing.pending_destination,"new@example.net");
  sql.prepare("UPDATE accounts SET status='suspended' WHERE id='acct1'").run();
  assert.equal(await memberMailSetupState(db,member),null);
 }finally{sql.close();}
});

test("mail proof is member-bound, expires, is single-use and never enables forwarding itself",async()=>{
 const {sql,db}=fixture();
 try{
  const registry=[{id:"one"},{id:"two"}];
  for(const id of ["one","two"]){
   await reserveMemberMail(db,id,registry,100);
   sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,'member','active','fixture')").run(id,id+"@poppoo.jp",id);
  }
  const one={id:"one",member_id:"one",role:"member"},two={id:"two",member_id:"two",role:"member"};
  await prepareMemberForwarding(db,one,"private@example.net",100);
  await prepareMemberForwarding(db,two,"private@example.net",100);
  const first=await issueMemberMailProof(db,one,100);
  assert.match(first.code,/^[a-f0-9]{64}$/);
  assert.notEqual(sql.prepare("SELECT proof_hash FROM mail_forwarding_requests WHERE member_id='one'").get().proof_hash,first.code);
  assert.equal(await acceptMemberMailProof(db,two,first.code,101),false);
  assert.equal(await acceptMemberMailProof(db,one,first.code,1000),false);
  const second=await issueMemberMailProof(db,one,1001);
  await prepareMemberForwarding(db,one,"changed@example.net",1002);
  assert.equal(await acceptMemberMailProof(db,one,second.code,1003),false);
  const third=await issueMemberMailProof(db,one,1004);
  assert.equal(await acceptMemberMailProof(db,one,third.code,1005),true);
  assert.equal(await acceptMemberMailProof(db,one,third.code,1006),false);
  const state=await memberMailSetupState(db,one);
  assert.equal(state.request_state,"proof_verified");
  assert.equal(state.ready,false);
  assert.equal((await prepareMemberForwarding(db,one,"changed@example.net",1007)).unchanged,true);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_member_routes").get().n,0);
  await assert.rejects(issueMemberMailProof(db,one,1008),/unavailable/);
 }finally{sql.close();}
});

test("pilot keeps legacy credentials, verifies only its own destination, never activates routes",async()=>{
 const {sql,db}=fixture();
 try{
  await reserveMemberMail(db,"Pilot_1",[{id:"Pilot_1"}],100);
  sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,'member','active','fixture')").run("pilot","legacy@example.net","Pilot_1");
  const normal={id:"pilot",member_id:"Pilot_1",role:"member"},pilot={...normal,mailPilot:true};
  assert.equal(await memberMailSetupState(db,normal),null);
  assert.equal((await memberMailSetupState(db,pilot)).address,"pilot_1@poppoo.jp");
  assert.equal(await memberMailSetupState(db,{...pilot,member_id:"other"}),null);
  assert.equal(await memberMailSetupState(db,{...pilot,role:"admin"}),null);
  await assert.rejects(prepareMemberForwarding(db,normal,"private@example.net"),/unavailable/);
  await prepareMemberForwarding(db,pilot,"private@example.net",101);
  const proof=await issueMemberMailProof(db,pilot,102);
  assert.equal(await acceptMemberMailProof(db,normal,proof.code,103),false);
  assert.equal(await acceptMemberMailProof(db,pilot,proof.code,103),true);
  assert.equal(await acceptMemberMailProof(db,pilot,proof.code,104),false);
  assert.equal(await saveMemberProviderDestination(db,pilot,1,"private@example.net","a".repeat(32),105),true);
  const state=await memberMailSetupState(db,pilot);
  assert.equal(state.ready,false);
  assert.equal(await claimMemberRouteActivation(db,pilot,state),false);
  await assert.rejects(finishMemberRouteActivation(db,pilot,state,"b".repeat(32)),/invalid/);
  assert.equal(sql.prepare("SELECT email FROM accounts").get().email,"legacy@example.net");
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_member_routes").get().n,0);
  sql.prepare("UPDATE accounts SET status='suspended' WHERE id='pilot'").run();
  assert.equal(await memberMailSetupState(db,pilot),null);
  await assert.rejects(prepareMemberForwarding(db,pilot,"new@example.net"),/unavailable/);
  assert.equal(await saveMemberProviderDestination(db,pilot,1,"private@example.net","a".repeat(32),106),false);
 }finally{sql.close();}
});

test("pilot first-route claim is exclusive and commits without changing legacy credentials",async()=>{
 const {sql,db}=fixture();
 try{
  await reserveMemberMail(db,"Pilot_1",[{id:"Pilot_1"}],100);
  sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,'member','active','fixture')").run("pilot","legacy@example.net","Pilot_1");
  const proofOnly={id:"pilot",member_id:"Pilot_1",role:"member",mailPilot:true},pilot={...proofOnly,mailPilotActivation:true};
  await prepareMemberForwarding(db,proofOnly,"private@example.net",101);
  const proof=await issueMemberMailProof(db,proofOnly,102);
  assert.equal(await acceptMemberMailProof(db,proofOnly,proof.code,103),true);
  assert.equal(await saveMemberProviderDestination(db,proofOnly,1,"private@example.net","a".repeat(32),104),true);
  const state=await memberMailSetupState(db,pilot);
  assert.equal(await claimMemberRouteActivation(db,proofOnly,state),false);
  assert.equal(await claimMemberRouteActivation(db,pilot,state,105),true);
  assert.equal(await claimMemberRouteActivation(db,pilot,state,106),false);
  assert.equal((await memberMailSetupState(db,pilot)).request_state,"activating");
  assert.equal(await memberMailSetupState(db,proofOnly),null);
  await assert.rejects(finishMemberRouteActivation(db,proofOnly,state,"b".repeat(32)),/invalid/);
  assert.equal(await finishMemberRouteActivation(db,pilot,state,"b".repeat(32),107),true);
  const result=await memberMailSetupState(db,pilot);
  assert.equal(result.route_state,"active");assert.equal(result.request_state,"active");
  assert.equal(result.ready,false); // never releases normal official-login gate
  assert.equal(await claimMemberRouteActivation(db,pilot,result),false);
  assert.equal(sql.prepare("SELECT email FROM accounts").get().email,"legacy@example.net");
 }finally{sql.close();}
});

test("pilot uncertain external write is never replayed; only exact verified rule can be adopted",async()=>{
 const {sql,db}=fixture();
 try{
  await reserveMemberMail(db,"Pilot_1",[{id:"Pilot_1"}],100);
  sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,'member','active','fixture')").run("pilot","legacy@example.net","Pilot_1");
  const pilot={id:"pilot",member_id:"Pilot_1",role:"member",mailPilot:true,mailPilotActivation:true};
  const env={DB:db,POPPOO_MAIL_PILOT_ENABLED:"true",POPPOO_MAIL_PILOT_MEMBER_ID:"Pilot_1",POPPOO_MAIL_PILOT_ACTIVATION_ENABLED:"true",POPPOO_MAIL_LIFECYCLE_ENABLED:"true",POPPOO_MAIL_RESERVATION_ENABLED:"true",POPPOO_MAIL_ROUTING_ENABLED:"true",POPPOO_MAIL_RECOVERY_ENABLED:"true"};
  await prepareMemberForwarding(db,pilot,"private@example.net",101);
  const proof=await issueMemberMailProof(db,pilot,102);
  assert.equal(await acceptMemberMailProof(db,pilot,proof.code,103),true);
  assert.equal(await saveMemberProviderDestination(db,pilot,1,"private@example.net","a".repeat(32),104),true);
  const destination={id:"a".repeat(32),email:"private@example.net",verified:"2026-12-12T00:00:00Z"};
  const rule={id:"b".repeat(32),enabled:true,name:"POPPŌ member pilot_1@poppoo.jp",source:"api",matchers:[{type:"literal",field:"to",value:"pilot_1@poppoo.jp"}],actions:[{type:"forward",value:["private@example.net"]}]};
  let rules=[],writes=0,catchAll=false;
  const client={getDestination:async()=>destination,getCatchAll:async()=>({enabled:catchAll}),listRules:async()=>rules,getRule:async()=>rules[0],createMemberRule:async()=>{writes++;rules=[rule];throw Error("response lost");}};
  await assert.rejects(activateMemberRoute(env,pilot,client),/review/);
  assert.equal(writes,1);
  assert.equal((await memberMailSetupState(db,pilot)).request_state,"activation_review");
  await assert.rejects(activateMemberRoute(env,pilot,client),/unavailable/);
  await assert.rejects(reconcileMemberActivation(env,{...pilot,mailPilotActivation:false},client),/disabled/);
  rules=[];await assert.rejects(reconcileMemberActivation(env,pilot,client),/conflict/);
  rules=[{...rule,actions:[{type:"forward",value:["different@example.net"]}]}];
  await assert.rejects(reconcileMemberActivation(env,pilot,client),/conflict/);
  rules=[rule,rule];await assert.rejects(reconcileMemberActivation(env,pilot,client),/conflict/);
  rules=[rule];catchAll=true;await assert.rejects(reconcileMemberActivation(env,pilot,client),/catch-all/);
  catchAll=false;
  assert.equal(await reconcileMemberActivation(env,pilot,client),true);
  assert.equal(writes,1);
  assert.equal((await memberMailSetupState(db,pilot)).route_state,"active");
  assert.equal(sql.prepare("SELECT email FROM accounts").get().email,"legacy@example.net");
 }finally{sql.close();}
});


test("general first-route activation coexists with active pilot and preserves both legacy credentials",async()=>{
 const {sql,db}=fixture();
 try{
  sql.exec("CREATE TABLE account_links(member_id TEXT); CREATE TABLE member_lifecycle_history(member_id TEXT,state TEXT,revision INTEGER)");
  const registry=[{id:"Pilot_1",published:true},{id:"Member_2",published:true}];
  const {generalMailEligibility,generalMailActivationEnabled}=await import("../mail-general-access.mjs");
  for(const [id,email] of [["Pilot_1","pilot@example.net"],["Member_2","member@example.net"]]){
   await reserveMemberMail(db,id,registry,100);
   sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,'member','active','fixture')").run(id,email,id);
  }
  const pilot={id:"Pilot_1",member_id:"Pilot_1",role:"member",mailPilot:true,mailPilotActivation:true};
  sql.prepare("INSERT INTO mail_member_routes VALUES(?,?,?,1,'active',100)").run("Pilot_1","a".repeat(32),"pilot-destination@example.net");
  sql.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,state,revision,updated_at) VALUES(?,?,'active',1,100)").run("Pilot_1","pilot-destination@example.net");
  const env={DB:db,POPPOO_MAIL_GENERAL_SETUP_ENABLED:"true",POPPOO_MAIL_RESERVATION_ENABLED:"true",POPPOO_MAIL_ROUTING_ENABLED:"true",POPPOO_MAIL_LIFECYCLE_ENABLED:"true"};
  const normal={id:"Member_2",member_id:"Member_2",role:"member"};
  assert.equal(generalMailActivationEnabled(env),false);
  assert.equal(await generalMailEligibility({...env,POPPOO_MAIL_LOGIN_ENABLED:"true"},normal,registry),null);
  assert.equal((await generalMailEligibility({...env,POPPOO_MAIL_LOGIN_ENABLED:"true",POPPOO_MAIL_GENERAL_POST_LOGIN_ENABLED:"true"},normal,registry)).address,"member_2@poppoo.jp");
  assert.equal(await generalMailEligibility({...env,POPPOO_MAIL_LOGIN_ENABLED:"true",POPPOO_MAIL_GENERAL_POST_LOGIN_ENABLED:"true",POPPOO_MAIL_SETUP_ENABLED:"true"},normal,registry),null);
  assert.equal((await generalMailEligibility(env,normal,registry)).address,"member_2@poppoo.jp");
  assert.equal(await generalMailEligibility(env,{...normal,role:"admin"},registry),null);
  assert.equal(await generalMailEligibility(env,normal,[...registry,{id:"member_2",published:true}]),null);
  const general={...normal,mailGeneral:true};
  await prepareMemberForwarding(db,general,"destination@example.net",101);
  const proof=await issueMemberMailProof(db,general,102);
  assert.equal(await acceptMemberMailProof(db,pilot,proof.code,103),false);
  assert.equal(await acceptMemberMailProof(db,general,proof.code,103),true);
  const destId="b".repeat(32),ruleId="c".repeat(32),target="destination@example.net";
  assert.equal(await saveMemberProviderDestination(db,general,1,target,destId,104),true);
  const state=await memberMailSetupState(db,general);
  assert.equal(await claimMemberRouteActivation(db,general,state,105),false);
  const authorized={...general,mailGeneralActivation:true};
  let writes=0,rule=null;
  const client={getCatchAll:async()=>({enabled:false}),listRules:async()=>rule?[rule]:[],getDestination:async()=>({id:destId,email:target,verified:"2026-01-01T00:00:00Z"}),createMemberRule:async()=>{writes++;return rule={id:ruleId,name:"POPPŌ member member_2@poppoo.jp",enabled:true,matchers:[{type:"literal",field:"to",value:"member_2@poppoo.jp"}],actions:[{type:"forward",value:[target]}]};},getRule:async()=>rule};
  await assert.rejects(activateMemberRoute(env,authorized,client),/disabled/);
  env.POPPOO_MAIL_GENERAL_ACTIVATION_ENABLED="true";
  await activateMemberRoute(env,authorized,client);
  assert.equal(writes,1);
  assert.equal((await memberMailSetupState(db,pilot)).active_destination,"pilot-destination@example.net");
  assert.equal((await memberMailSetupState(db,general)).route_state,"active");
  await assert.rejects(prepareMemberForwarding(db,general,"other@example.net"),/route-change-unavailable/);
  await assert.rejects(activateMemberRoute(env,authorized,client),/unavailable/);
  assert.equal(writes,1);
  assert.deepEqual(sql.prepare("SELECT email FROM accounts ORDER BY id").all().map(x=>x.email),["member@example.net","pilot@example.net"]);
 }finally{sql.close();}
});


test("general destination replacement preserves prior attestation until verified provider update and reconciles without replay",async()=>{
 const {sql,db}=fixture();
 try{
  sql.exec(readFileSync(new URL("../migrations/0104_mail_route_attestations.sql",import.meta.url),"utf8"));
  sql.exec("CREATE TABLE account_links(member_id TEXT); CREATE TABLE member_lifecycle_history(member_id TEXT,state TEXT,revision INTEGER)");
  await reserveMemberMail(db,"one",[{id:"one",published:true}],100);
  sql.exec("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES('one','legacy@example.net','one','member','active','fixture')");
  const member={id:"one",member_id:"one",role:"member",mailGeneral:true,mailGeneralActivation:true};
  const env={DB:db,POPPOO_MAIL_GENERAL_SETUP_ENABLED:"true",POPPOO_MAIL_GENERAL_ACTIVATION_ENABLED:"true",POPPOO_MAIL_RESERVATION_ENABLED:"true",POPPOO_MAIL_ROUTING_ENABLED:"true",POPPOO_MAIL_LIFECYCLE_ENABLED:"true",POPPOO_MAIL_RECOVERY_ENABLED:"true"};
  const old="old@example.net",target="new@example.net",ruleId="a".repeat(32),oldId="b".repeat(32),newId="c".repeat(32);
  let rule=null,writes=0,uncertain=false,verified=true;
  const client={getCatchAll:async()=>({enabled:false}),listRules:async()=>rule?[rule]:[],getRule:async()=>rule,getDestination:async id=>({id,email:id===oldId?old:target,verified:verified?"2026-01-01T00:00:00Z":null}),createMemberRule:async()=>{writes++;return rule={id:ruleId,name:"POPPŌ member one@poppoo.jp",enabled:true,matchers:[{type:"literal",field:"to",value:"one@poppoo.jp"}],actions:[{type:"forward",value:[old]}]};},updateMemberRule:async(id,memberId,dest)=>{assert.equal(id,ruleId);assert.equal(memberId,"one");assert.equal(dest,target);writes++;rule={...rule,actions:[{type:"forward",value:[dest]}]};if(uncertain)throw Error("lost response");return rule;}};
  await prepareMemberForwarding(db,member,old,101);
  let proof=await issueMemberMailProof(db,member,102);
  assert.equal(await acceptMemberMailProof(db,member,proof.code,103),true);
  assert.equal(await saveMemberProviderDestination(db,member,1,old,oldId,104),true);
  await activateMemberRoute(env,member,client);
  assert.equal(sql.prepare("SELECT route_revision FROM mail_route_attestations").get().route_revision,1);
  const change={...member,mailGeneralRouteChange:true};
  await prepareMemberForwarding(db,change,target,110);
  assert.equal(sql.prepare("SELECT destination FROM mail_member_routes").get().destination,old);
  assert.equal(sql.prepare("SELECT route_revision FROM mail_route_attestations").get().route_revision,1);
  proof=await issueMemberMailProof(db,change,111);
  assert.equal(await acceptMemberMailProof(db,change,proof.code,112),true);
  assert.equal(await saveMemberProviderDestination(db,change,2,target,newId,113),true);
  verified=false;
  await assert.rejects(activateMemberRoute(env,change,client),/rejected/);
  assert.equal(writes,1);
  verified=true;uncertain=true;
  await assert.rejects(activateMemberRoute(env,change,client),/review/);
  assert.equal(writes,2);
  assert.equal(sql.prepare("SELECT route_revision FROM mail_route_attestations").get().route_revision,1);
  assert.equal(await reconcileMemberActivation(env,change,client),true);
  assert.equal(writes,2);
  assert.equal(sql.prepare("SELECT destination FROM mail_member_routes").get().destination,target);
  assert.equal(sql.prepare("SELECT route_revision FROM mail_route_attestations").get().route_revision,2);
  // Simulate a confirmed stop from the lifecycle worker, then require fresh proof.
  sql.exec("UPDATE mail_member_routes SET state='stopped'; UPDATE mail_forwarding_requests SET state='stopped',proof_verified_at=NULL,provider_destination_id=NULL; DELETE FROM mail_route_attestations; UPDATE accounts SET status='suspended'");
  rule={...rule,actions:[{type:"drop"}]};
  await assert.rejects(prepareMemberForwarding(db,change,target,120),/unavailable/);
  sql.exec("UPDATE accounts SET status='active'");
  await prepareMemberForwarding(db,change,target,121);
  assert.equal(await acceptMemberMailProof(db,change,proof.code,122),false);
  await assert.rejects(activateMemberRoute(env,change,client),/unavailable/);
  proof=await issueMemberMailProof(db,change,123);
  assert.equal(await acceptMemberMailProof(db,change,proof.code,124),true);
  assert.equal(await saveMemberProviderDestination(db,change,3,target,newId,125),true);
  uncertain=false;
  assert.equal(await activateMemberRoute(env,change,client),true);
  assert.equal(writes,3);
  assert.equal(sql.prepare("SELECT state FROM mail_member_routes").get().state,"active");
  assert.equal(sql.prepare("SELECT route_revision FROM mail_route_attestations").get().route_revision,3);
  assert.equal(sql.prepare("SELECT email FROM accounts").get().email,"legacy@example.net");
 }finally{sql.close();}
});

test("linked general enrollment requires a live exact member-mode grant and preserves canonical credentials",async()=>{
 const {sql,db}=fixture();
 try{
  sql.exec(readFileSync(new URL("../migrations/0104_mail_route_attestations.sql",import.meta.url),"utf8"));
  sql.exec("CREATE TABLE account_links(id TEXT,admin_id TEXT,member_id TEXT,revision INTEGER,state TEXT); CREATE VIEW account_links_active AS SELECT * FROM account_links WHERE state='active'; CREATE TABLE account_link_session_grants(token_hash TEXT,link_id TEXT,link_revision INTEGER,expires_at INTEGER); CREATE TABLE member_lifecycle_history(member_id TEXT,state TEXT,revision INTEGER)");
  const hash="a".repeat(64),other="b".repeat(64),expires=Math.floor(Date.now()/1000)+3600;
  sql.exec("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES('one','legacy@example.net','one','member','active','linked-secondary-disabled-v1'); INSERT INTO accounts(id,email,role,status,password_hash) VALUES('operator','operator@example.net','admin','active','operator-hash'); INSERT INTO account_links VALUES('l','operator','one',1,'active')");
  sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,'one',?)").run(hash,expires);
  sql.prepare("INSERT INTO account_link_session_grants VALUES(?,'l',1,?)").run(hash,expires);
  const members=[{id:"one",published:true}];await reserveMemberMail(db,"one",members,100);
  const {generalMailEligibility}=await import("../mail-general-access.mjs");
  const env={DB:db,POPPOO_MAIL_GENERAL_SETUP_ENABLED:"true",POPPOO_MAIL_GENERAL_ACTIVATION_ENABLED:"true",POPPOO_MAIL_RESERVATION_ENABLED:"true",POPPOO_MAIL_ROUTING_ENABLED:"true",POPPOO_MAIL_LIFECYCLE_ENABLED:"true",PORTAL_ACCOUNT_LINK_ENABLED:"true",PORTAL_ACCOUNT_LINK_AUTH_ENABLED:"true"};
  const actor={id:"one",member_id:"one",role:"member",mailContextHash:hash};
  assert.equal(await generalMailEligibility(env,actor,members),null);
  env.POPPOO_MAIL_LINKED_SETUP_ENABLED="true";
  assert.equal(await generalMailEligibility(env,{...actor,role:"admin"},members),null);
  assert.equal(await generalMailEligibility(env,{...actor,mailContextHash:other},members),null);
  assert.equal((await generalMailEligibility(env,actor,members)).linked,true);
  const scoped={...actor,mailGeneral:true,mailGeneralActivation:true,mailLinkedSetup:true};
  await assert.rejects(prepareMemberForwarding(db,{...scoped,mailLinkedSetup:false},"private@example.net"),/unavailable/);
  await prepareMemberForwarding(db,scoped,"private@example.net",101);
  const proof=await issueMemberMailProof(db,scoped,102);
  sql.exec("UPDATE account_links SET revision=2");
  assert.equal(await acceptMemberMailProof(db,scoped,proof.code,103),false);
  sql.exec("UPDATE account_links SET revision=1");
  assert.equal(await acceptMemberMailProof(db,scoped,proof.code,103),true);
  const id="c".repeat(32),destId="d".repeat(32),target="private@example.net";
  assert.equal(await saveMemberProviderDestination(db,scoped,1,target,destId,104),true);
  let rule=null,writes=0;
  const client={getCatchAll:async()=>({enabled:false}),listRules:async()=>rule?[rule]:[],getRule:async()=>rule,getDestination:async()=>({id:destId,email:target,verified:"2026-01-01T00:00:00Z"}),createMemberRule:async()=>{writes++;return rule={id,name:"POPPŌ member one@poppoo.jp",enabled:true,matchers:[{type:"literal",field:"to",value:"one@poppoo.jp"}],actions:[{type:"forward",value:[target]}]};}};
  await assert.rejects(activateMemberRoute({...env,POPPOO_MAIL_LINKED_SETUP_ENABLED:"false"},scoped,client),/disabled/);
  await activateMemberRoute(env,scoped,client);
  assert.equal(writes,1);
  assert.equal(sql.prepare("SELECT route_revision FROM mail_route_attestations").get().route_revision,1);
  assert.equal(sql.prepare("SELECT password_hash FROM accounts WHERE id='operator'").get().password_hash,"operator-hash");
  assert.equal(sql.prepare("SELECT password_hash FROM accounts WHERE id='one'").get().password_hash,"linked-secondary-disabled-v1");
  assert.equal(sql.prepare("SELECT count(*) n FROM sessions WHERE account_id='operator'").get().n,0);
  sql.exec("DELETE FROM sessions");
  assert.equal(await memberMailSetupState(db,scoped),null);
 }finally{sql.close();}
});

test("attestation conflict rejects route finalization before changing route or request",async()=>{
 const {sql,db}=fixture();try{
  sql.exec(readFileSync(new URL("../migrations/0104_mail_route_attestations.sql",import.meta.url),"utf8"));
  sql.exec("CREATE TABLE account_links(member_id TEXT); CREATE TABLE member_lifecycle_history(member_id TEXT,state TEXT,revision INTEGER); INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES('one','legacy@example.net','one','member','active','fixture')");
  await reserveMemberMail(db,"one",[{id:"one",published:true}],100);
  const session={id:"one",member_id:"one",role:"member",mailGeneral:true,mailGeneralActivation:true};
  const ruleId="a".repeat(32),destId="b".repeat(32),target="private@example.net";
  await prepareMemberForwarding(db,session,target,101);
  const proof=await issueMemberMailProof(db,session,102);
  assert.equal(await acceptMemberMailProof(db,session,proof.code,103),true);
  assert.equal(await saveMemberProviderDestination(db,session,1,target,destId,104),true);
  const state=await memberMailSetupState(db,session);
  assert.equal(await claimMemberRouteActivation(db,session,state,105),true);
  sql.prepare("INSERT INTO mail_route_attestations VALUES('other',?,1,?,100,100)").run(ruleId,destId);
  await assert.rejects(finishMemberRouteActivation(db,session,state,ruleId,106),/commit-failed/);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_member_routes").get().n,0);
  assert.equal(sql.prepare("SELECT state FROM mail_forwarding_requests").get().state,"activating");
  assert.equal(sql.prepare("SELECT member_id FROM mail_route_attestations").get().member_id,"other");
  sql.exec("DELETE FROM mail_route_attestations");
  assert.equal(await finishMemberRouteActivation(db,session,state,ruleId,107),true);
  assert.equal(sql.prepare("SELECT state FROM mail_forwarding_requests").get().state,"active");
  assert.equal(sql.prepare("SELECT member_id FROM mail_route_attestations").get().member_id,"one");
 }finally{sql.close();}
});
