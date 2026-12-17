import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {classifyAdditive} from "../../scripts/db-release-plan.mjs";
import {commonAssignmentOverview,saveCommonAssignment,memberCommonConsentOverview,saveCommonConsent} from "../mail-common.mjs";
import {activateCommonRoute,stopCommonRoute,stopWithdrawnCommonRoute,reconcileCommonRoute,syncIneligibleCommonRoutes} from "../mail-common-provider.mjs";
import {sendAccountRecoveryMail,redeemMailAccountRecovery} from "../mail-account-recovery.mjs";
import {findLinkedOfficialLogin,claimLinkedOfficialSession} from "../mail-linked-login.mjs";
import {beginForwardingRequest,claimMemberRouteActivation} from "../mail-registry.mjs";
import {planExistingMailMigration,verifyMigrationDelivery,migrateLinkedMemberLogin,migrateExistingMemberLogin,findLegacyLoginAccount,claimLegacyLoginSession,isReservedLegacyLogin,LEGACY_LOGIN_GRACE_SECONDS} from "../mail-migration.mjs";
const migration=name=>readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");
function fixture(){
 const sql=new DatabaseSync(":memory:");
 for(const name of ["0001_initial.sql","0097_mail_member_registry.sql","0099_mail_common_assignments.sql","0100_mail_common_consent.sql","0101_mail_common_routes.sql"])sql.exec(migration(name));
 sql.exec("CREATE TABLE administrator_authority(account_id TEXT PRIMARY KEY,level TEXT NOT NULL); INSERT INTO accounts(id,email,role,status,password_hash) VALUES('admin','admin@example.net','admin','active','fixture'); INSERT INTO administrator_authority VALUES('admin','system');");
 const stmt=(q,p=[])=>({bind:(...args)=>stmt(q,args),all:async()=>({results:sql.prepare(q).all(...p)}),first:async()=>sql.prepare(q).get(...p)||null,run:async()=>q.includes(" RETURNING ")?{results:sql.prepare(q).all(...p)}:{meta:{changes:Number(sql.prepare(q).run(...p).changes)}}});
 const db={prepare:q=>stmt(q),async batch(ops){sql.exec("BEGIN");try{const out=[];for(const op of ops)out.push(await op.run());sql.exec("COMMIT");return out;}catch(e){sql.exec("ROLLBACK");throw e;}}};
 const add=(id,email,status="active",password="fixture")=>{sql.prepare("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,'member',?,?)").run(id,email,id,status,password);sql.prepare("INSERT INTO mail_member_addresses VALUES(?,?,'reserved',100,NULL)").run(id+"@poppoo.jp",id);};
 return {sql,db,add};
}
test("common assignment migration is additive",()=>assert.equal(classifyAdditive(migration("0099_mail_common_assignments.sql")).length,2));
test("only system admin can save eligible member assignment drafts; stale revision rejected and no rule changes",async()=>{
 const {sql,db,add}=fixture();try{
  add("one","one@poppoo.jp");add("two","two@poppoo.jp");add("legacy","private@example.net");add("stopped","stopped@poppoo.jp","suspended");
  const actor={id:"admin",role:"admin"};
  assert.deepEqual((await commonAssignmentOverview(db)).eligible,["one","two"]);
  await assert.rejects(saveCommonAssignment(db,{id:"one",role:"member"},"info","one",0),/invalid/);
  await assert.rejects(saveCommonAssignment(db,actor,"info","legacy",0),/conflict/);
  await assert.rejects(saveCommonAssignment(db,actor,"fake","one",0),/invalid/);
  await saveCommonAssignment(db,actor,"info","one",0);
  await assert.rejects(saveCommonAssignment(db,actor,"info","two",0),/conflict/);
  await saveCommonAssignment(db,actor,"info","two",1);
  assert.deepEqual((await commonAssignmentOverview(db)).assignments.map(row=>({...row})),[{local_part:"info",member_id:"two",revision:2}]);
  sql.exec("UPDATE administrator_authority SET level='operator'");
  await assert.rejects(saveCommonAssignment(db,actor,"info","one",2),/conflict/);
  assert.equal(sql.prepare("SELECT count(*) n FROM audit_log").get().n,2);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_member_routes").get().n,0);
 }finally{sql.close();}
});
test("migration inventory separates legacy, linked, inactive, conflicting and official accounts without private data",async()=>{
 const {sql,db,add}=fixture();try{
  add("one","one@poppoo.jp");add("legacy","private@example.net");add("linked","linked-private@example.net","active","linked-secondary-disabled-v1");add("stopped","stopped@example.net","suspended");add("clash","clash-private@example.net");
  sql.exec("INSERT INTO accounts(id,email,role,status,password_hash) VALUES('other','clash@poppoo.jp','admin','active','fixture')");
  const result=await planExistingMailMigration(db),state=Object.fromEntries(result.map(x=>[x.memberId,x.state]));
  assert.deepEqual(state,{clash:"conflict",legacy:"legacy-review",linked:"linked-review",one:"official-setup",stopped:"inactive-review"});
  assert.ok(!JSON.stringify(result).includes("example.net"));assert.ok(!JSON.stringify(result).includes("disabled-v1"));
  assert.equal(sql.prepare("SELECT email FROM accounts WHERE id='legacy'").get().email,"private@example.net");
 }finally{sql.close();}
});

function installCommonProofSchema(sql){
 sql.exec(migration("0104_mail_route_attestations.sql"));
 sql.exec("CREATE TABLE account_links(id TEXT,member_id TEXT,revision INTEGER,state TEXT); CREATE VIEW account_links_active AS SELECT * FROM account_links WHERE state=\'active\'; CREATE TABLE account_link_session_grants(token_hash TEXT,link_id TEXT,link_revision INTEGER,expires_at INTEGER); CREATE TABLE member_lifecycle_history(member_id TEXT,state TEXT,revision INTEGER)");
}

test("consent migration additive and consent bound to assigned active account and verified route revision",async()=>{
 assert.equal(classifyAdditive(migration("0100_mail_common_consent.sql")).length,3);
 const {sql,db,add}=fixture();try{
  installCommonProofSchema(sql);
  add("one","one@poppoo.jp");add("two","two@poppoo.jp");
  const admin={id:"admin",role:"admin"},one={id:"one",role:"member",member_id:"one"},two={id:"two",role:"member",member_id:"two"};
  await saveCommonAssignment(db,admin,"info","one",0);
  await assert.rejects(saveCommonConsent(db,one,"info",1,1,"accepted"),/conflict/);
  sql.exec("INSERT INTO mail_member_routes VALUES('one','rule-1','private@example.net',1,'active',100); INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES('one','private@example.net','provider-1',100,'active',1,100)");
  await assert.rejects(saveCommonConsent(db,one,"info",1,1,"accepted"),/conflict/);
  sql.exec("INSERT INTO mail_route_attestations VALUES('one','rule-1',1,'provider-1',100,100)");
  assert.deepEqual(await memberCommonConsentOverview(db,one),[{local_part:"info",revision:1,route_revision:1,decision:"pending",can_accept:1}]);
  assert.deepEqual(await memberCommonConsentOverview(db,two),[]);
  await assert.rejects(saveCommonConsent(db,two,"info",1,1,"accepted"),/conflict/);
  await assert.rejects(saveCommonConsent(db,{...one,id:"two"},"info",1,1,"accepted"),/conflict/);
  await assert.rejects(saveCommonConsent(db,admin,"info",1,1,"accepted"),/invalid/);
  await saveCommonConsent(db,one,"info",1,1,"accepted");
  assert.equal((await memberCommonConsentOverview(db,one))[0].decision,"accepted");
  assert.equal(await saveCommonConsent(db,one,"info",1,1,"accepted"),true);
  await saveCommonConsent(db,one,"info",1,1,"withdrawn");
  assert.equal((await memberCommonConsentOverview(db,one))[0].decision,"withdrawn");
  sql.exec("UPDATE mail_member_routes SET revision=2; UPDATE mail_forwarding_requests SET revision=2");
  assert.equal((await memberCommonConsentOverview(db,one))[0].decision,"pending");
  await assert.rejects(saveCommonConsent(db,one,"info",1,1,"accepted"),/conflict/);
  await assert.rejects(saveCommonConsent(db,one,"info",1,2,"accepted"),/conflict/);
  sql.exec("UPDATE mail_route_attestations SET route_revision=2");
  await saveCommonConsent(db,one,"info",1,2,"accepted");
  await saveCommonAssignment(db,admin,"info","two",1);
  assert.deepEqual(await memberCommonConsentOverview(db,one),[]);
  await assert.rejects(saveCommonConsent(db,one,"info",1,2,"accepted"),/conflict/);
  assert.equal(sql.prepare("SELECT count(*) n FROM audit_log WHERE action LIKE 'mail.common.consent.%'").get().n,3);
 }finally{sql.close();}
});

test("common routing requires consent, verifies external writes, and stops only owned rules",async()=>{
 assert.equal(classifyAdditive(migration("0101_mail_common_routes.sql")).length,3);
 const {sql,db,add}=fixture();try{
  installCommonProofSchema(sql);
  add("one","one@poppoo.jp");
  const admin={id:"admin",role:"admin"},one={id:"one",role:"member",member_id:"one"};
  const env={DB:db,POPPOO_MAIL_COMMON_ENABLED:"true",POPPOO_MAIL_COMMON_CONSENT_ENABLED:"true",POPPOO_MAIL_COMMON_ROUTING_ENABLED:"true"};
  const id="a".repeat(32),destId="b".repeat(32),target="private@example.net";
  let rule=null,writes=0;
  const payload=(action)=>({id,name:"POPPŌ common info@poppoo.jp",enabled:true,matchers:[{type:"literal",field:"to",value:"info@poppoo.jp"}],actions:[action]});
  const client={getCatchAll:async()=>({enabled:false}),listRules:async()=>rule?[rule]:[],getRule:async()=>rule,getDestination:async()=>({id:destId,email:target,verified:"2026-01-01T00:00:00Z"}),writeCommonRule:async()=>{writes++;return rule=payload({type:"forward",value:[target]});},stopCommonRule:async()=>{writes++;return rule=payload({type:"drop"});}};
  await saveCommonAssignment(db,admin,"info","one",0);
  sql.prepare("INSERT INTO mail_member_routes VALUES('one','member-rule',?,1,'active',100)").run(target);
  sql.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES('one',?,?,100,'active',1,100)").run(target,destId);
  sql.prepare("INSERT INTO mail_route_attestations VALUES('one','member-rule',1,?,100,100)").run(destId);
  await assert.rejects(activateCommonRoute(env,admin,"info",client),/claim-conflict/);
  assert.equal(writes,0);
  await saveCommonConsent(db,one,"info",1,1,"accepted");
  sql.exec("UPDATE mail_route_attestations SET route_revision=2");
  await assert.rejects(activateCommonRoute(env,admin,"info",client),/claim-conflict/);
  assert.equal(writes,0);
  sql.exec("UPDATE mail_route_attestations SET route_revision=1");
  await activateCommonRoute(env,admin,"info",client);
  assert.equal(sql.prepare("SELECT state FROM mail_common_routes").get().state,"active");
  await assert.rejects(activateCommonRoute(env,admin,"info",client),/stop-required/);
  await stopCommonRoute(env,admin,"info",client);
  assert.equal(sql.prepare("SELECT state FROM mail_common_routes").get().state,"stopped");
  assert.equal(writes,2);
  await saveCommonConsent(db,one,"info",1,1,"withdrawn");
  await assert.rejects(activateCommonRoute(env,admin,"info",client),/claim-conflict/);
  assert.equal(writes,2);
 }finally{sql.close();}
});

test("withdrawal and uncertain stop are scoped to the recipient and recovered by read-back only",async()=>{
 const {sql,db,add}=fixture();try{
  installCommonProofSchema(sql);
  add("one","one@poppoo.jp");add("two","two@poppoo.jp");
  const admin={id:"admin",role:"admin"},one={id:"one",role:"member",member_id:"one"},two={id:"two",role:"member",member_id:"two"};
  const env={DB:db,POPPOO_MAIL_COMMON_ENABLED:"true",POPPOO_MAIL_COMMON_CONSENT_ENABLED:"true",POPPOO_MAIL_COMMON_ROUTING_ENABLED:"true",POPPOO_MAIL_RECOVERY_ENABLED:"true"};
  const id="a".repeat(32),destId="b".repeat(32),target="private@example.net";
  let rule=null,writes=0;
  const payload=action=>({id,name:"POPPŌ common info@poppoo.jp",enabled:true,matchers:[{type:"literal",field:"to",value:"info@poppoo.jp"}],actions:[action]});
  const client={getCatchAll:async()=>({enabled:false}),listRules:async()=>rule?[rule]:[],getRule:async()=>rule,getDestination:async()=>({id:destId,email:target,verified:"2026-01-01T00:00:00Z"}),writeCommonRule:async()=>{writes++;return rule=payload({type:"forward",value:[target]});},stopCommonRule:async()=>{writes++;rule=payload({type:"drop"});throw Error("lost response");}};
  await saveCommonAssignment(db,admin,"info","one",0);
  sql.prepare("INSERT INTO mail_member_routes VALUES('one','member-rule',?,1,'active',100)").run(target);
  sql.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES('one',?,?,100,'active',1,100)").run(target,destId);
  sql.prepare("INSERT INTO mail_route_attestations VALUES('one','member-rule',1,?,100,100)").run(destId);
  await saveCommonConsent(db,one,"info",1,1,"accepted");
  await activateCommonRoute(env,admin,"info",client);
  await assert.rejects(saveCommonAssignment(db,admin,"info","two",1,100,true),/conflict/);
  await assert.rejects(stopCommonRoute(env,one,"info",client),/conflict/);
  await saveCommonConsent(db,one,"info",1,1,"withdrawn");
  await assert.rejects(stopWithdrawnCommonRoute(env,two,"info",1,1,client),/not-recorded/);
  await assert.rejects(stopWithdrawnCommonRoute(env,one,"info",1,1,client),/stop-review/);
  assert.equal(sql.prepare("SELECT state FROM mail_common_routes").get().state,"stop_review");
  await assert.rejects(reconcileCommonRoute(env,one,"info",client),/disabled/);
  await reconcileCommonRoute(env,admin,"info",client);
  assert.equal(sql.prepare("SELECT state FROM mail_common_routes").get().state,"stopped");
  assert.equal(writes,2);
  await saveCommonAssignment(db,admin,"info","two",1,100,true);
 }finally{sql.close();}
});

test("email recovery uses verified recipient, expires, rejects replay, and revokes sessions",async()=>{
 assert.equal(classifyAdditive(migration("0102_mail_account_recovery.sql")).length,2);
 const {sql,db,add}=fixture();try{
  sql.exec(migration("0102_mail_account_recovery.sql"));
  sql.exec(migration("0104_mail_route_attestations.sql"));
  sql.exec("CREATE TABLE member_lifecycle_history(member_id TEXT,state TEXT,revision INTEGER)");
  sql.exec("CREATE TABLE account_links(member_id TEXT); CREATE TABLE mail_send_attempts(id TEXT PRIMARY KEY,account_id TEXT,attempted_at INTEGER)");
  add("one","one@poppoo.jp");add("linked","linked@poppoo.jp");
  sql.exec("INSERT INTO account_links VALUES('linked'); INSERT INTO mail_member_routes VALUES('one','r1','private@example.net',1,'active',100),('linked','r2','linked@example.net',1,'active',100); INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES('one','private@example.net','p1',100,'active',1,100),('linked','linked@example.net','p2',100,'active',1,100); INSERT INTO sessions(token_hash,account_id,expires_at) VALUES('session1','one',9999999999)");
  sql.exec("INSERT INTO activation_tokens(token_hash,account_id,expires_at) VALUES('old-invite','one',9999999999); UPDATE mail_member_routes SET provider_rule_id='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' WHERE member_id='one'; UPDATE mail_forwarding_requests SET provider_destination_id='bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' WHERE member_id='one'");
  const ruleId="a".repeat(32),destId="b".repeat(32),target="private@example.net";
  let drift=false;
  const rule=()=>({id:ruleId,name:"POPPŌ member one@poppoo.jp",enabled:true,matchers:[{type:"literal",field:"to",value:"one@poppoo.jp"}],actions:[{type:"forward",value:[drift?"other@example.net":target]}]});
  const client={getCatchAll:async()=>({enabled:false}),listRules:async()=>[rule()],getRule:async()=>rule(),getDestination:async()=>({id:destId,email:target,verified:"2026-01-01T00:00:00Z"})};
  const messages=[],env={DB:db,POPPOO_MAIL_ACCOUNT_RECOVERY_ENABLED:"true",POPPOO_MAIL_SEND_ENABLED:"true",POPPOO_MAIL_SENDER:{send:async msg=>messages.push(msg)}};
  db.prepare=q=>{
   const wrap=(stmt,args=[])=>({bind:(...p)=>wrap(stmt,p),first:async()=>stmt.get(...args)||null,all:async()=>({results:stmt.all(...args)}),run:async()=>q.includes(" RETURNING ")?{results:stmt.all(...args)}:{meta:{changes:Number(stmt.run(...args).changes)}}});
   return wrap(sql.prepare(q));
  };
  const t=Math.floor(Date.now()/1000),password="a sufficiently long new password",hashPassword=async()=>"new-fixture-hash";
  assert.equal(await sendAccountRecoveryMail(env,"missing@poppoo.jp",t,client),false);
  assert.equal(await sendAccountRecoveryMail(env,"linked@poppoo.jp",t,client),false);
  assert.equal(await sendAccountRecoveryMail(env,"one@poppoo.jp",t-1000,client),false);
  sql.prepare("INSERT INTO mail_route_attestations VALUES('one',?,1,?,100,100)").run(ruleId,destId);
  sql.exec("INSERT INTO member_lifecycle_history VALUES('one','left',1)");
  assert.equal(await sendAccountRecoveryMail(env,"one@poppoo.jp",t-1000,client),false);
  sql.exec("DELETE FROM member_lifecycle_history");
  assert.equal(await sendAccountRecoveryMail(env,"one@poppoo.jp",t-1000,client),true);
  let code=messages[0].text.match(/[a-f0-9]{64}/)[0];
  assert.equal(await redeemMailAccountRecovery(env,code,password,hashPassword,t,client),false);
  assert.equal(await sendAccountRecoveryMail(env,"one@poppoo.jp",t-120,client),true);
  code=messages[1].text.match(/[a-f0-9]{64}/)[0];
  assert.equal(messages[1].to,"private@example.net");
  assert.ok(!JSON.stringify(sql.prepare("SELECT * FROM mail_account_recovery").all()).includes(code));
  sql.exec("UPDATE mail_member_routes SET revision=2 WHERE member_id='one'; UPDATE mail_forwarding_requests SET revision=2 WHERE member_id='one'");
  assert.equal(await redeemMailAccountRecovery(env,code,password,hashPassword,t,client),false);
  assert.equal(await sendAccountRecoveryMail(env,"one@poppoo.jp",t,client),false);
  sql.exec("UPDATE mail_route_attestations SET route_revision=2 WHERE member_id='one'");
  assert.equal(await sendAccountRecoveryMail(env,"one@poppoo.jp",t,client),true);
  code=messages[2].text.match(/[a-f0-9]{64}/)[0];
  assert.equal(await sendAccountRecoveryMail(env,"one@poppoo.jp",t,client),false);
  drift=true;
  assert.equal(await redeemMailAccountRecovery(env,code,password,hashPassword,t,client),false);
  drift=false;
  assert.equal(await redeemMailAccountRecovery(env,code,password,hashPassword,t,client),true);
  assert.equal(await redeemMailAccountRecovery(env,code,password,hashPassword,t,client),false);
  assert.equal(sql.prepare("SELECT password_hash FROM accounts WHERE id='one'").get().password_hash,"new-fixture-hash");
  assert.equal(sql.prepare("SELECT count(*) n FROM sessions WHERE account_id='one'").get().n,0);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_account_recovery").get().n,1);
  assert.equal(sql.prepare("SELECT count(*) n FROM activation_tokens WHERE account_id='one'").get().n,0);
 }finally{sql.close();}
});

test("member login migration preserves identity and credentials and bounds legacy login",async()=>{
 assert.equal(classifyAdditive(migration("0103_mail_login_migrations.sql")).length,3);
 const {sql,db,add}=fixture();try{
  sql.exec(migration("0103_mail_login_migrations.sql"));
  sql.exec(migration("0104_mail_route_attestations.sql"));
  sql.exec("CREATE TABLE account_links(member_id TEXT); CREATE TABLE member_lifecycle_history(member_id TEXT,state TEXT,revision INTEGER)");
  add("one","Legacy@example.net");add("two","two@example.net");add("linked","linked@example.net");add("stopped","stopped@example.net","suspended");
  sql.exec("INSERT INTO account_links VALUES('linked'); INSERT INTO sessions(token_hash,account_id,expires_at) VALUES('s1','one',9999999999); INSERT INTO activation_tokens(token_hash,account_id,expires_at) VALUES('a1','one',9999999999)");
  const registry=["one","two","linked","stopped"].map(id=>({id,published:true}));
  const admin={id:"admin",role:"admin"},env={DB:db,POPPOO_MAIL_MIGRATION_ENABLED:"true",POPPOO_MAIL_MIGRATION_WRITE_ENABLED:"true",POPPOO_MAIL_LOGIN_ENABLED:"true",POPPOO_MAIL_LEGACY_LOGIN_ENABLED:"true"};
  const t=1000000;
  await assert.rejects(migrateExistingMemberLogin(env,{id:"one",role:"member"},"one",registry,t),/disabled/);
  await assert.rejects(migrateExistingMemberLogin(env,admin,"one",[...registry,{id:"ONE",published:true}],t),/ineligible/);
  await assert.rejects(migrateExistingMemberLogin(env,admin,"linked",registry,t),/conflict/);
  await assert.rejects(migrateExistingMemberLogin(env,admin,"stopped",registry,t),/ineligible/);
  await assert.rejects(migrateExistingMemberLogin({...env,POPPOO_MAIL_MIGRATION_WRITE_ENABLED:"false"},admin,"one",registry,t),/disabled/);
  await assert.rejects(migrateExistingMemberLogin(env,admin,"one",registry,t),/conflict/);
  const ruleId="a".repeat(32),providerId="b".repeat(32),dest="private@example.net";
  sql.prepare("INSERT INTO mail_member_routes VALUES('one',?,?,1,'active',100)").run(ruleId,dest);
  sql.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES('one',?,?,100,'active',1,100)").run(dest,providerId);
  await assert.rejects(migrateExistingMemberLogin(env,admin,"one",registry,t),/conflict/);
  sql.prepare("INSERT INTO mail_route_attestations VALUES('one',?,1,?,100,100)").run(ruleId,providerId);
  sql.exec("INSERT INTO member_lifecycle_history VALUES('one','left',1)");
  await assert.rejects(migrateExistingMemberLogin(env,admin,"one",registry,t),/conflict/);
  sql.exec("DELETE FROM member_lifecycle_history");
  const result=await migrateExistingMemberLogin(env,admin,"one",registry,t);
  assert.equal(result.officialAddress,"one@poppoo.jp");
  assert.equal(result.legacyExpiresAt,t+LEGACY_LOGIN_GRACE_SECONDS);
  const account=sql.prepare("SELECT id,member_id,email,password_hash FROM accounts WHERE id='one'").get();
  assert.equal(account.id,"one");assert.equal(account.member_id,"one");assert.equal(account.email,"one@poppoo.jp");assert.equal(account.password_hash,"fixture");
  assert.equal(sql.prepare("SELECT count(*) n FROM sessions WHERE account_id='one'").get().n,0);
  assert.equal(sql.prepare("SELECT count(*) n FROM activation_tokens WHERE account_id='one'").get().n,0);
  assert.equal((await findLegacyLoginAccount(db,"LEGACY@example.net",t)).id,"one");
  assert.equal((await findLegacyLoginAccount(db,"legacy@example.net",result.legacyExpiresAt-1)).id,"one");
  assert.equal(await findLegacyLoginAccount(db,"legacy@example.net",result.legacyExpiresAt),null);
  const legacy=await findLegacyLoginAccount(db,"legacy@example.net",t);
  assert.equal(await claimLegacyLoginSession(db,"legacy@example.net",legacy,"d".repeat(64),result.legacyExpiresAt),false);
  assert.equal(await claimLegacyLoginSession(db,"legacy@example.net",legacy,"e".repeat(64),result.legacyExpiresAt-1),true);
  sql.exec("INSERT INTO account_links VALUES('one')");
  assert.equal(await claimLegacyLoginSession(db,"legacy@example.net",legacy,"f".repeat(64),t),false);
  sql.exec("DELETE FROM account_links WHERE member_id='one'");
  sql.exec("INSERT INTO member_lifecycle_history VALUES('one','left',1)");
  assert.equal(await findLegacyLoginAccount(db,"legacy@example.net",t),null);
  assert.equal(await claimLegacyLoginSession(db,"legacy@example.net",legacy,"1".repeat(64),t),false);
  sql.exec("DELETE FROM member_lifecycle_history");
  assert.equal(await isReservedLegacyLogin(db,"LEGACY@example.net"),true);
  await assert.rejects(migrateExistingMemberLogin(env,admin,"one",registry,t),/ineligible/);
  sql.exec("UPDATE accounts SET status='suspended' WHERE id='one'");
  assert.equal(await findLegacyLoginAccount(db,"legacy@example.net",t),null);
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_login_migrations").get().n,1);
 }finally{sql.close();}
});

test("linked migration preserves canonical admin credentials and blocks stale official alias session claims",async()=>{
 const {sql,db,add}=fixture();try{
  sql.exec(migration("0103_mail_login_migrations.sql"));
  sql.exec(migration("0104_mail_route_attestations.sql"));
  sql.exec("CREATE TABLE account_links(id TEXT,admin_id TEXT,member_id TEXT,revision INTEGER,state TEXT); CREATE VIEW account_links_active AS SELECT * FROM account_links WHERE state='active'; CREATE TABLE member_lifecycle_history(member_id TEXT,state TEXT,revision INTEGER)");
  add("one","legacy@example.net","active","linked-secondary-disabled-v1");
  sql.exec("INSERT INTO accounts(id,email,role,status,password_hash) VALUES('operator','operator@example.net','admin','active','operator-hash'); INSERT INTO account_links VALUES('link1','operator','one',1,'active'); INSERT INTO sessions(token_hash,account_id,expires_at) VALUES('s1','one',9999999999),('s2','operator',9999999999)");
  const admin={id:"admin",role:"admin"},env={DB:db,POPPOO_MAIL_MIGRATION_ENABLED:"true",POPPOO_MAIL_MIGRATION_WRITE_ENABLED:"true",POPPOO_MAIL_LOGIN_ENABLED:"true",POPPOO_MAIL_LINKED_LOGIN_ENABLED:"true"};
  const registry=[{id:"one",published:true}],t=1000000;
  assert.equal(await findLinkedOfficialLogin(db,"one@poppoo.jp"),null);
  await assert.rejects(migrateLinkedMemberLogin(env,{id:"one",role:"member"},"one",registry,t),/disabled/);
  await assert.rejects(migrateLinkedMemberLogin(env,admin,"one",registry,t),/conflict/);
  const ruleId="a".repeat(32),destId="b".repeat(32),target="private@example.net";
  sql.prepare("INSERT INTO mail_member_routes VALUES('one',?,?,1,'active',100)").run(ruleId,target);
  sql.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES('one',?,?,100,'active',1,100)").run(target,destId);
  await assert.rejects(migrateLinkedMemberLogin(env,admin,"one",registry,t),/conflict/);
  sql.prepare("INSERT INTO mail_route_attestations VALUES('one',?,1,?,100,100)").run(ruleId,destId);
  const rule={id:ruleId,name:"POPPŌ member one@poppoo.jp",enabled:true,matchers:[{type:"literal",field:"to",value:"one@poppoo.jp"}],actions:[{type:"forward",value:[target]}]};
  const client={getCatchAll:async()=>({enabled:false}),listRules:async()=>[rule],getRule:async()=>rule,getDestination:async()=>({id:destId,email:target,verified:"2026-01-01T00:00:00Z"})};
  assert.equal(await verifyMigrationDelivery(env,"one",client),true);
  assert.equal(await verifyMigrationDelivery(env,"one",{...client,getCatchAll:async()=>({enabled:true})}),false);
  sql.exec("INSERT INTO member_lifecycle_history VALUES('one','left',1)");
  await assert.rejects(migrateLinkedMemberLogin(env,admin,"one",registry,t),/conflict/);
  sql.exec("DELETE FROM member_lifecycle_history");
  await migrateLinkedMemberLogin(env,admin,"one",registry,t);
  assert.equal(sql.prepare("SELECT password_hash FROM accounts WHERE id='one'").get().password_hash,"linked-secondary-disabled-v1");
  assert.equal(sql.prepare("SELECT email FROM accounts WHERE id='operator'").get().email,"operator@example.net");
  assert.equal(sql.prepare("SELECT count(*) n FROM sessions").get().n,0);
  assert.equal(await findLegacyLoginAccount(db,"legacy@example.net",t),null);
  assert.equal(await isReservedLegacyLogin(db,"legacy@example.net"),true);
  const alias=await findLinkedOfficialLogin(db,"ONE@poppoo.jp");
  assert.equal(alias.id,"operator");assert.equal(alias.password_hash,"operator-hash");
  assert.equal(await claimLinkedOfficialSession(db,"one@poppoo.jp",alias,"a".repeat(64),t),true);
  assert.equal(sql.prepare("SELECT account_id FROM sessions WHERE token_hash=?").get("a".repeat(64)).account_id,"operator");
  sql.exec("UPDATE account_links SET revision=2");
  assert.equal(await claimLinkedOfficialSession(db,"one@poppoo.jp",alias,"b".repeat(64),t),false);
  const fresh=await findLinkedOfficialLogin(db,"one@poppoo.jp");
  sql.exec("INSERT INTO member_lifecycle_history VALUES('one','left',1)");
  assert.equal(await findLinkedOfficialLogin(db,"one@poppoo.jp"),null);
  assert.equal(await claimLinkedOfficialSession(db,"one@poppoo.jp",fresh,"2".repeat(64),t),false);
  sql.exec("DELETE FROM member_lifecycle_history");
  sql.exec("UPDATE accounts SET password_hash='changed-hash' WHERE id='operator'");
  assert.equal(await claimLinkedOfficialSession(db,"one@poppoo.jp",fresh,"c".repeat(64),t),false);
  sql.exec("UPDATE account_links SET state='stopped'");
  assert.equal(await findLinkedOfficialLogin(db,"one@poppoo.jp"),null);
 }finally{sql.close();}
});

test("withdrawal between provider activation and database commit blocks active state and allows verified stop",async()=>{
 const {sql,db,add}=fixture();try{
  installCommonProofSchema(sql);
  add("one","one@poppoo.jp");
  const admin={id:"admin",role:"admin"},one={id:"one",role:"member",member_id:"one"};
  const env={DB:db,POPPOO_MAIL_COMMON_ENABLED:"true",POPPOO_MAIL_COMMON_CONSENT_ENABLED:"true",POPPOO_MAIL_COMMON_ROUTING_ENABLED:"true",POPPOO_MAIL_RECOVERY_ENABLED:"true"};
  const id="a".repeat(32),destId="b".repeat(32),target="private@example.net";
  let rule=null,writes=0;
  const payload=action=>({id,name:"POPPŌ common info@poppoo.jp",enabled:true,matchers:[{type:"literal",field:"to",value:"info@poppoo.jp"}],actions:[action]});
  const client={getCatchAll:async()=>({enabled:false}),listRules:async()=>rule?[rule]:[],getRule:async()=>rule,getDestination:async()=>({id:destId,email:target,verified:"2026-01-01T00:00:00Z"}),writeCommonRule:async()=>{writes++;return rule=payload({type:"forward",value:[target]});},stopCommonRule:async()=>{writes++;return rule=payload({type:"drop"});}};
  await saveCommonAssignment(db,admin,"info","one",0);
  sql.prepare("INSERT INTO mail_member_routes VALUES('one','member-rule',?,1,'active',100)").run(target);
  sql.prepare("INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES('one',?,?,100,'active',1,100)").run(target,destId);
  sql.prepare("INSERT INTO mail_route_attestations VALUES('one','member-rule',1,?,100,100)").run(destId);
  await saveCommonConsent(db,one,"info",1,1,"accepted");
  const batch=db.batch.bind(db);
  let withdraw=true;
  db.batch=async ops=>{
   if(withdraw&&rule?.actions[0]?.type==="forward"){
    withdraw=false;
    sql.exec("UPDATE mail_common_consents SET decision='withdrawn' WHERE local_part='info'");
   }
   return batch(ops);
  };
  await assert.rejects(activateCommonRoute(env,admin,"info",client),/activation-review/);
  assert.equal(sql.prepare("SELECT state FROM mail_common_routes").get().state,"stopped");
  await stopWithdrawnCommonRoute(env,one,"info",1,1,client);
  assert.equal(sql.prepare("SELECT state FROM mail_common_routes").get().state,"stopped");
  assert.equal(writes,2);
  await saveCommonConsent(db,one,"info",1,1,"accepted");
  await activateCommonRoute(env,admin,"info",client);
  assert.equal(sql.prepare("SELECT state FROM mail_common_routes").get().state,"active");
  sql.exec("UPDATE accounts SET status='suspended' WHERE id='one'");
  const lifecycle={...env,POPPOO_MAIL_LIFECYCLE_ENABLED:"true",POPPOO_MAIL_ROUTING_ENABLED:"true"};
  assert.deepEqual(await syncIneligibleCommonRoutes(lifecycle,client),{stopped:1,review:0});
  assert.equal(rule.actions[0].type,"drop");
  assert.equal(writes,4);
  sql.exec("UPDATE accounts SET status='active' WHERE id='one'");
  await activateCommonRoute(env,admin,"info",client);
  assert.deepEqual(await syncIneligibleCommonRoutes(lifecycle,client,[{id:"one",isRetired:true},{id:"ONE",isRetired:false}]),{stopped:0,review:0});
  assert.equal(rule.actions[0].type,"forward");
  assert.deepEqual(await syncIneligibleCommonRoutes(lifecycle,client,[{id:"one",isRetired:true}]),{stopped:1,review:0});
  assert.equal(rule.actions[0].type,"drop");
  assert.equal(sql.prepare("SELECT status FROM accounts WHERE id='one'").get().status,"active");
  assert.equal(sql.prepare("SELECT state FROM mail_member_routes WHERE member_id='one'").get().state,"active");
  assert.equal(sql.prepare("SELECT decision FROM mail_common_consents WHERE local_part='info'").get().decision,"withdrawn");
  assert.equal(writes,6);
 }finally{sql.close();}
});

test("common mailbox operation blocks personal forwarding destination changes until stopped",async()=>{
 const {sql,db,add}=fixture();try{
  add("one","one@poppoo.jp");
  const member={id:"one",role:"member",member_id:"one"};
  await beginForwardingRequest(db,"one","old@example.net",100);
  sql.exec("UPDATE mail_forwarding_requests SET state='proof_verified',proof_verified_at=100,provider_destination_id='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' WHERE member_id='one'");
  sql.exec("INSERT INTO mail_common_routes(local_part,assignment_revision,member_id,route_revision,destination,provider_rule_id,operation_id,state,updated_at) VALUES('info',1,'one',1,'old@example.net','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','op','activating',100)");
  const request={provider_destination_id:"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",request_revision:1,pending_destination:"old@example.net"};
  for(const state of ["activating","active","activation_review","stopping","stop_review"]){
   sql.prepare("UPDATE mail_common_routes SET state=?").run(state);
   await assert.rejects(beginForwardingRequest(db,"one","new@example.net",101),/mail-request-unavailable/);
   assert.equal(await claimMemberRouteActivation(db,member,request,101),false);
  }
  sql.exec("UPDATE mail_common_routes SET state='stopped'");
  assert.equal((await beginForwardingRequest(db,"one","new@example.net",102)).revision,2);
 }finally{sql.close();}
});


test("mail diagnostics use only GET and redact credentials and provider data",async()=>{
 const {diagnoseMailRouting}=await import("../mail-routing.mjs");
 const env={POPPOO_MAIL_ROUTING_ENABLED:"true",POPPOO_MAIL_CF_ACCOUNT_ID:"a".repeat(32),POPPOO_MAIL_CF_ZONE_ID:"b".repeat(32),POPPOO_MAIL_CF_TOKEN:"private-token"};
 const calls=[];
 const result=await diagnoseMailRouting(env,async(url,options)=>{
  calls.push(options.method);
  assert.equal(options.redirect,"manual");
  if(url.endsWith("/catch_all"))return new Response(JSON.stringify({success:true,result:{enabled:false}}));
  if(url.includes("/addresses"))return new Response("denied",{status:403});
  return new Response(JSON.stringify({success:true,result:[{email:"private@example.net"}]}));
 });
 assert.deepEqual(calls,["GET","GET","GET"]);
 assert.deepEqual(result,{config:{routing:true,account:true,zone:true,token:true},rules:"ok",catchAll:"ok",destinations:"permission-denied",catchAllEnabled:false});
 assert.ok(!JSON.stringify(result).includes("private"));
 const invalid=await diagnoseMailRouting({...env,POPPOO_MAIL_CF_ZONE_ID:"bad"},async()=>{throw Error("must not call")});
 assert.equal(invalid.config.zone,false);
 assert.equal(invalid.rules,"not-tested");
 const failed=await diagnoseMailRouting(env,async(url)=>{
  if(url.endsWith("/catch_all"))return new Response(JSON.stringify({success:true,result:{enabled:"false"}}));
  if(url.includes("/addresses"))throw Error("private details");
  return new Response(JSON.stringify({success:false,result:[]}));
 });
 assert.equal(failed.rules,"provider-rejected");
 assert.equal(failed.catchAll,"invalid-response");
 assert.equal(failed.destinations,"transport-failed");
 assert.equal(failed.catchAllEnabled,null);
 assert.ok(!JSON.stringify(failed).includes("private"));
});


test("mail routing default fetch preserves global receiver and redacts classified exceptions",async()=>{
 const {emailRoutingClient,diagnoseMailRouting}=await import("../mail-routing.mjs");
 const env={POPPOO_MAIL_ROUTING_ENABLED:"true",POPPOO_MAIL_CF_ACCOUNT_ID:"a".repeat(32),POPPOO_MAIL_CF_ZONE_ID:"b".repeat(32),POPPOO_MAIL_CF_TOKEN:"private-token"};
 const original=globalThis.fetch;
 try{
  let calls=0;
  globalThis.fetch=async function(url,options){
   if(this!==globalThis)throw new TypeError("Illegal invocation");
   calls++;assert.equal(options.method,"GET");
   return new Response(JSON.stringify({success:true,result:url.endsWith("/catch_all")?{enabled:false}:[]}));
  };
  assert.deepEqual(await emailRoutingClient(env).listRules(),[]);
  const d=await diagnoseMailRouting(env);
  assert.equal(d.rules,"ok");assert.equal(d.catchAll,"ok");assert.equal(d.destinations,"ok");assert.equal(calls,4);
  const failures=await diagnoseMailRouting(env,async(url)=>{
   if(url.endsWith("/catch_all"))throw new DOMException("private timeout","TimeoutError");
   if(url.includes("/addresses"))throw Error("private details");
   throw new TypeError("Illegal invocation: private-token");
  });
  assert.equal(failures.rules,"fetch-context");
  assert.equal(failures.catchAll,"transport-timeout");
  assert.equal(failures.destinations,"transport-failed");
  assert.ok(!JSON.stringify(failures).includes("private"));
 }finally{globalThis.fetch=original;}
});


test("mail API supports legacy Workers manual redirects and never follows redirects",async()=>{
 const {emailRoutingClient,diagnoseMailRouting}=await import("../mail-routing.mjs");
 const env={POPPOO_MAIL_ROUTING_ENABLED:"true",POPPOO_MAIL_CF_ACCOUNT_ID:"a".repeat(32),POPPOO_MAIL_CF_ZONE_ID:"b".repeat(32),POPPOO_MAIL_CF_TOKEN:"private-token"};
 let calls=0;
 const legacyFetch=async(url,options)=>{
  if(options.redirect!=="manual")throw new TypeError("unsupported redirect mode");
  assert.ok(url.startsWith("https://api.cloudflare.com/client/v4/"));
  calls++;
  return new Response(JSON.stringify({success:true,result:url.endsWith("/catch_all")?{enabled:false}:[]}));
 };
 assert.deepEqual(await emailRoutingClient(env,legacyFetch).listRules(),[]);
 const d=await diagnoseMailRouting(env,legacyFetch);
 assert.equal(d.rules,"ok");assert.equal(d.catchAll,"ok");assert.equal(d.destinations,"ok");assert.equal(calls,4);
 for(const status of [301,302,303,307,308]){
  let redirects=0;
  const redirect=async(url,options)=>{
   assert.equal(options.redirect,"manual");
   assert.ok(url.startsWith("https://api.cloudflare.com/client/v4/"));
   redirects++;
   return new Response(null,{status,headers:{Location:"https://example.invalid/"}});
  };
  await assert.rejects(emailRoutingClient(env,redirect).listRules(),/routing-redirect-rejected/);
  const failed=await diagnoseMailRouting(env,redirect);
  assert.equal(failed.rules,"redirect-rejected");assert.equal(failed.catchAll,"redirect-rejected");assert.equal(failed.destinations,"redirect-rejected");assert.equal(redirects,4);
  assert.ok(!JSON.stringify(failed).includes("example.invalid"));
 }
});

test("linked common consent requires live member grant and current route proof",async()=>{
 const {sql,db,add}=fixture();try{
  installCommonProofSchema(sql);
  add("one","one@poppoo.jp","active","linked-secondary-disabled-v1");
  const admin={id:"admin",role:"admin"},one={id:"one",role:"member",member_id:"one"},hash="a".repeat(64);
  const linked={...one,mailLinkedSetup:true,mailContextHash:hash};
  await saveCommonAssignment(db,admin,"info","one",0);
  sql.exec("INSERT INTO account_links VALUES('link','one',1,'active'); INSERT INTO mail_member_routes VALUES('one','rule-1','private@example.net',1,'active',100); INSERT INTO mail_forwarding_requests(member_id,destination,provider_destination_id,proof_verified_at,state,revision,updated_at) VALUES('one','private@example.net','provider-1',100,'active',1,100); INSERT INTO mail_route_attestations VALUES('one','rule-1',1,'provider-1',100,100)");
  assert.equal((await memberCommonConsentOverview(db,linked))[0].can_accept,0);
  await assert.rejects(saveCommonConsent(db,linked,"info",1,1,"accepted"),/conflict/);
  sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,'one',9999999999)").run(hash);
  sql.prepare("INSERT INTO account_link_session_grants VALUES(?,'link',1,9999999999)").run(hash);
  assert.equal((await memberCommonConsentOverview(db,linked))[0].can_accept,1);
  await assert.rejects(saveCommonConsent(db,one,"info",1,1,"accepted"),/conflict/);
  await saveCommonConsent(db,linked,"info",1,1,"accepted");
  sql.exec("DELETE FROM sessions");
  await assert.rejects(saveCommonConsent(db,linked,"info",1,1,"withdrawn"),/conflict/);
  sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,'one',9999999999)").run(hash);
  await saveCommonConsent(db,linked,"info",1,1,"withdrawn");
  sql.exec("UPDATE account_links SET state='blocked'");
  assert.equal((await memberCommonConsentOverview(db,linked))[0].can_accept,0);
  await assert.rejects(saveCommonConsent(db,linked,"info",1,1,"accepted"),/conflict/);
 }finally{sql.close();}
});
