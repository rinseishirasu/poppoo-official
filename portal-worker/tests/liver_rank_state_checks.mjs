import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {signature,schemaSql} from "../../scripts/release-renewal.mjs";
import {createRankStateChecks} from "../../scripts/liver-rank-state-checks.mjs";
const database="11111111-1111-4111-8111-111111111111";
const schemas=[[],[{type:"table",name:"a",tbl_name:"a",sql:"CREATE TABLE a(x)"}],[{type:"table",name:"b",tbl_name:"b",sql:"CREATE TABLE b(x)"}]];
const digests=schemas.map(s=>createHash("sha256").update(signature(s)).digest("hex"));
const plan={baselineVersion:111,targetVersion:113,baselineSchemaSha256:digests[0],targetSchemaSha256:digests[2],steps:[{version:112,schemaSha256:digests[1]},{version:113,schemaSha256:digests[2]}]};
function fixture(){
 let version=111,phase="normal",closed=false,primary=true,retained=8,accounts=2;
 const reads=[];
 const readDb=async(path,o)=>{reads.push(o);if(o.method==="GET")return {uuid:database,name:"poppoo-member-portal",version:"production"};const sql=o.body.sql;const results=sql===schemaSql?schemas[version-111]:sql.includes("media_legacy_write_policy")?[{stopped:1}]:sql.includes("GROUP BY role")?[{role:"member",status:"active",n:accounts}]:sql.includes("COUNT(*)")?[{n:0}]:[];return [{success:true,meta:{served_by_primary:primary},results}];};
 const readHealth=async()=>{const strict=["maintenance","candidate"].includes(phase),rank=["candidate","exit"].includes(phase);return {ok:true,hotfixRevision:"renewal-hotfix25",schemaReady:true,featureConfigurationValid:true,dbReleaseGateVersion:1,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:closed,dbReleaseGateActive:strict,maintenanceEnabled:strict,productionEnabled:!strict,publicationEnabled:!strict,discordEnabled:false,...(rank?{liverRankRevision:"liver-rank-update-rc1",liverRankSchemaReady:true,liverRankEnabled:false,liverRankPublicEnabled:false,liverRankRemindersEnabled:false,liverRankNewsEnabled:false}:{})};};
 const c=createRankStateChecks({plan,database,readDb,readHealth,readBarrier:async()=>({owner:closed?"99":null,epoch:3,retained,active:0,totalActive:retained}),discord:false,probeGate:async()=>true});
 return {c,reads,set:o=>{if(o.version!==undefined)version=o.version;if(o.phase!==undefined)phase=o.phase;if(o.closed!==undefined)closed=o.closed;if(o.primary!==undefined)primary=o.primary;if(o.retained!==undefined)retained=o.retained;if(o.accounts!==undefined)accounts=o.accounts;},check:()=>c.assertState({version,phase,closed,ledger:"absent",runId:"99"})};
}
test("checks 111,112,113 then candidate and exit without writes",async()=>{const f=fixture();await f.check();await f.c.assertIdle();for(const o of [{phase:"maintenance",closed:true},{version:112},{version:113},{phase:"candidate"},{phase:"exit"},{closed:false}]){f.set(o);await f.check();}assert.ok(f.reads.every(o=>o.method==="GET"||/^(SELECT |PRAGMA foreign_key_check)/.test(o.body.sql)));});
test("rejects primary, retained and account drift",async()=>{const f=fixture();await f.check();f.set({primary:false});await assert.rejects(f.check(),/PRIMARY/);f.set({primary:true,retained:7});await assert.rejects(f.check(),/BARRIER/);f.set({retained:8,accounts:3});await assert.rejects(f.check(),/ACCOUNT_DRIFT/);});
test("rejects incorrect version and ledger",async()=>{const f=fixture();await assert.rejects(f.c.assertState({phase:"normal",version:112,closed:false,ledger:"absent"}),/PHASE/);await assert.rejects(f.c.assertState({phase:"normal",version:111,closed:false,ledger:"verified"}),/PHASE/);});
