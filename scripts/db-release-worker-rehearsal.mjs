// Isolated synthetic Worker only; never mutate the live portal.
import {pathToFileURL} from "node:url";
import {request,git,bindingList,validateReleaseBindings,multipart,poll} from "./release-renewal.mjs";
import {strictControls} from "./db-release-execute.mjs";
import {assertControlBinding} from "./db-release-control.mjs";
import {validateRehearsalInvocation} from "./db-release-rehearsal.mjs";
const WP="/workers/scripts/poppoo-release-rehearsal-worker",PROD="/workers/scripts/poppoo-member-portal";
const ORIGIN="https://poppoo-release-rehearsal-worker.rinsei-shirasu.workers.dev";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const demand=(x,c)=>{if(!x)throw Error(c)};
const normal=Object.freeze({PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"});
const dummy="poppoo-synthetic-not-a-real-secret";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const reads=["/settings","/versions","/deployments","/schedules"];
function fixtureCode(revision){
 return 'export default {async fetch(request,env){if(request.method!=="GET"||new URL(request.url).pathname!=="/health")return new Response(null,{status:404});const controls='+JSON.stringify(Object.keys(normal))+';let db=false;try{db=(await env.REHEARSAL_DB.prepare("SELECT 1 AS ok").first()).ok===1;}catch{}return Response.json({fixture:"poppoo-release-rehearsal",revision:'+JSON.stringify(revision)+',controls:Object.fromEntries(controls.map(k=>[k,env[k]])),secretPreserved:env.REHEARSAL_SECRET==='+JSON.stringify(dummy)+',dbReady:db},{headers:{"Cache-Control":"no-store"}});}};';
}
function latest(v,d){
 const a=d?.deployments?.[0]?.versions;
 demand(a?.length===1&&a[0].percentage===100&&UUID.test(a[0].version_id||"")&&a[0].version_id===v?.items?.[0]?.id,"WORKER_REHEARSAL_VERSION_UNCONFIRMED");
 return a[0].version_id;
}
function inspectBindings(b,expected,database){
 demand(Array.isArray(b)&&b.length===8&&new Set(b.map(x=>x.name)).size===8,"WORKER_REHEARSAL_BINDING_COUNT");
 for(const [name,text] of Object.entries(expected))demand(b.some(x=>x.name===name&&x.type==="plain_text"&&x.text===text),"WORKER_REHEARSAL_CONTROL_MISMATCH");
 demand(b.some(x=>x.name==="REHEARSAL_DB"&&x.type==="d1"&&x.id===database)&&b.some(x=>x.name==="REHEARSAL_SECRET"&&x.type==="secret_text"),"WORKER_REHEARSAL_BINDING_MISMATCH");
}
export async function rehearseWorker({base,database,controlDatabase,rehearsalDatabase,worker,readProduction,d1,ghMain,readHealth,waitHealth=async check=>poll(check,"WORKER_REHEARSAL_HEALTH",12)}){
 demand([database,controlDatabase,rehearsalDatabase].every(x=>UUID.test(x||""))&&new Set([database,controlDatabase,rehearsalDatabase]).size===3,"WORKER_REHEARSAL_TARGET");
 const prod=async()=>{
  demand(await ghMain()===base,"WORKER_REHEARSAL_MAIN_CHANGED");
  const b=(await readProduction("/settings")).bindings;assertControlBinding(b,controlDatabase,database);
  demand(!b.some(x=>x.type==="d1"&&x.id===rehearsalDatabase),"WORKER_REHEARSAL_LIVE_BINDING");
  const v=latest(await readProduction("/versions"),await readProduction("/deployments"));
  const m=await d1("/d1/database/"+rehearsalDatabase,{label:"WORKER_REHEARSAL_DB"});
  demand(m?.uuid===rehearsalDatabase&&m.name==="poppoo-release-rehearsal"&&m.version==="production","WORKER_REHEARSAL_DB_IDENTITY");
  return v;
 };
 const pv=await prod();
 const read=async suffix=>{demand(reads.includes(suffix),"WORKER_REHEARSAL_READ_SCOPE");return worker(WP+suffix,{label:"WORKER_REHEARSAL_READ"});};
 const stable=async()=>{demand(await prod()===pv,"WORKER_REHEARSAL_PRODUCTION_DRIFT");const s=await read("/schedules");demand(Array.isArray(s.schedules)&&s.schedules.length===0,"WORKER_REHEARSAL_CRON_FORBIDDEN");};
 await stable();
 const initial=await read("/settings");
 demand(Array.isArray(initial.bindings)&&initial.bindings.length===0&&/^\d{4}-\d{2}-\d{2}$/.test(initial.compatibility_date||""),"WORKER_REHEARSAL_EMPTY_WORKER_REQUIRED");
 const date=initial.compatibility_date,flags=initial.compatibility_flags||[];
 demand(Array.isArray(flags)&&flags.every(f=>typeof f==="string"),"WORKER_REHEARSAL_FLAGS");
 let version=latest(await read("/versions"),await read("/deployments")),stage=0;
 const checkSettings=async expected=>{const s=await read("/settings");inspectBindings(s.bindings,expected,rehearsalDatabase);demand(s.compatibility_date===date&&same(s.compatibility_flags||[],flags),"WORKER_REHEARSAL_METADATA_DRIFT");return s;};
 const checkHealth=async(rev,controls)=>{await waitHealth(async()=>{const h=await readHealth();return h?.fixture==="poppoo-release-rehearsal"&&h.revision===rev&&h.secretPreserved===true&&h.dbReady===true&&Object.keys(normal).every(k=>h.controls?.[k]===controls[k])&&Object.keys(h.controls||{}).length===6;});};
 const upload=(rev,bindings)=>{const form=multipart("metadata",{main_module:"index.js",bindings,compatibility_date:date,compatibility_flags:flags});form.append("index.js",new Blob([fixtureCode(rev)],{type:"application/javascript+module"}),"index.js");return form;};
 const mutate=async(method,form,expected,revision,oldControls)=>{
  await stable();demand(latest(await read("/versions"),await read("/deployments"))===version,"WORKER_REHEARSAL_VERSION_DRIFT");
  if(oldControls)await checkSettings(oldControls);else demand((await read("/settings")).bindings?.length===0,"WORKER_REHEARSAL_NOT_EMPTY");
  const steps=[["PUT",WP],["PATCH",WP+"/settings"],["PUT",WP],["PATCH",WP+"/settings"]];
  const [m,p]=steps[stage]||[];demand(m===method&&form instanceof FormData,"WORKER_REHEARSAL_WRITE_SCOPE");stage++;
  await worker(p,{method,body:form,label:"WORKER_REHEARSAL_WRITE"});
  const next=latest(await read("/versions"),await read("/deployments"));demand(next!==version,"WORKER_REHEARSAL_VERSION_NOT_CHANGED");version=next;
  await checkSettings(expected);await checkHealth(revision,expected);await stable();
 };
 const seed=[...Object.entries(normal).map(([name,text])=>({name,type:"plain_text",text})),{name:"REHEARSAL_DB",type:"d1",id:rehearsalDatabase},{name:"REHEARSAL_SECRET",type:"secret_text",text:dummy}];
 validateReleaseBindings([],seed);
 await mutate("PUT",upload("fixture-1",seed),normal,"fixture-1",null);
 const strict=await checkSettings(normal),a=bindingList(strict.bindings,strictControls);validateReleaseBindings(strict.bindings,a);
 await mutate("PATCH",multipart("settings",{bindings:a}),strictControls,"fixture-1",normal);
 const held=await checkSettings(strictControls),b=bindingList(held.bindings);validateReleaseBindings(held.bindings,b);
 await mutate("PUT",upload("fixture-2",b),strictControls,"fixture-2",strictControls);
 const restore=await checkSettings(strictControls),c=bindingList(restore.bindings,normal);validateReleaseBindings(restore.bindings,c);
 await mutate("PATCH",multipart("settings",{bindings:c}),normal,"fixture-2",strictControls);
 demand(stage===4,"WORKER_REHEARSAL_INCOMPLETE");
 return {isolatedWorker:true,settingsPatch:true,codeUpload:true,versionChanges:4,bindingInheritance:true,secretInheritance:true,settingsRestored:true,productionWrites:0,applyCertified:false};
}
async function run(){
 const e=process.env;validateRehearsalInvocation(e);
 const base=e.GITHUB_SHA;
 demand(process.argv.length===2&&git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no"),"WORKER_REHEARSAL_CHECKOUT");
 const account=e.CLOUDFLARE_ACCOUNT_ID,token=e.DB_WORKER_REHEARSAL_TOKEN,ro=e.DB_WORKER_READ_TOKEN,gt=e.GITHUB_TOKEN;
 demand(/^[a-f0-9]{32}$/.test(account||"")&&[token,ro,gt].every(t=>typeof t==="string"&&t.length>0)&&new Set([token,ro,gt]).size===3,"WORKER_REHEARSAL_CREDENTIALS");
 const cf=(t,p,o)=>request("https://api.cloudflare.com/client/v4",t,"/accounts/"+account+p,o);
 const worker=(p,o)=>{demand((reads.some(s=>p===WP+s)&&(o.method||"GET")==="GET"&&o.body===undefined)||(p===WP&&o.method==="PUT"&&o.body instanceof FormData)||(p===WP+"/settings"&&o.method==="PATCH"&&o.body instanceof FormData),"WORKER_REHEARSAL_TRANSPORT_FORBIDDEN");return cf(token,p,o);};
 const readProduction=s=>{demand(["/settings","/versions","/deployments"].includes(s),"WORKER_REHEARSAL_PROD_READ");return cf(ro,PROD+s,{label:"WORKER_REHEARSAL_PROD"});};
 const d1=(p,o)=>{demand(p==="/d1/database/"+e.DB_REHEARSAL_DATABASE_ID,"WORKER_REHEARSAL_D1_READ");return cf(ro,p,o);};
 const ghMain=async()=>(await request("https://api.github.com",gt,"/repos/rinseishirasu/poppoo-official/git/ref/heads/main",{label:"WORKER_REHEARSAL_MAIN"})).object?.sha;
 const readHealth=async()=>{const r=await fetch(ORIGIN+"/health",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});if(!r.ok)return null;return r.json();};
 const result=await rehearseWorker({base,database:e.POPPOO_D1_DATABASE_ID,controlDatabase:e.POPPOO_RELEASE_CONTROL_DB_ID,rehearsalDatabase:e.DB_REHEARSAL_DATABASE_ID,worker,readProduction,d1,ghMain,readHealth});
 console.log("DB_REHEARSAL_WORKER_OK",JSON.stringify(result));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("WORKER_REHEARSAL_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});
