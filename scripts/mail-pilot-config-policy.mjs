// One-purpose pilot configuration policy. No network operations in this module.
import {bindingList,validateReleaseBindings,isPortalSender} from "./release-renewal.mjs";
import {assertSettingsSame,controlSnapshot,gateHealthMatches,trackingHealthMatches,versionReader,confirmUpload} from "./release-automation.mjs";
import {normalHealth} from "./release-renewal.mjs";
export const PIN="1a5ff16eb6f4f4304133185f74b219c2a97308c5";
export const TARGET="rinsei_shirasu";
export const FLAG="POPPOO_MAIL_PILOT_ACTIVATION_ENABLED";
const require=(v,code)=>{if(!v)throw Error(code);};
const prefix="POPPOO_MAIL_";
const required={PILOT_ENABLED:true,RESERVATION_ENABLED:true,LIFECYCLE_ENABLED:true,ROUTING_ENABLED:true,SETUP_ENABLED:false,LOGIN_ENABLED:false,ACTIVATION_ENABLED:false};
function entry(b,name){return b.find(x=>x.name===name);}
export function pilotBindingPlan(bindings,{verifyEnabled=false}={}){
 require(Array.isArray(bindings)&&bindings.every(x=>typeof x.name==="string")&&new Set(bindings.map(x=>x.name)).size===bindings.length,"PILOT_BINDINGS_INVALID");
 for(const [key,value] of Object.entries(required)){
  const b=entry(bindings,prefix+key);
  require(b?.type==="plain_text"&&b.text===String(value)||!value&&!b,"PILOT_PREREQUISITE_MISMATCH_"+key);
 }
 const target=entry(bindings,prefix+"PILOT_MEMBER_ID");
 require(target?.type==="plain_text"&&target.text===TARGET,"PILOT_TARGET_INVALID");
 const previous=entry(bindings,FLAG);
 require(verifyEnabled?previous?.type==="plain_text"&&previous.text==="true":!previous||previous.type==="plain_text"&&previous.text==="false","PILOT_ALREADY_ENABLED_OR_INVALID");
 require(isPortalSender(entry(bindings,prefix+"SENDER")),"PILOT_SENDER_SCOPE");
 const normal=controlSnapshot(bindings);
 require(normal.PORTAL_MAINTENANCE==="false"&&normal.PORTAL_PRODUCTION_ENABLED==="true"&&normal.PORTAL_PUBLICATION_ENABLED==="true"&&normal.PORTAL_TEST_MODE==="false"&&normal.PORTAL_RECOVERY_ENABLED==="false","PILOT_BASE_CONTROLS");
 if(verifyEnabled)return {planned:null,expected:bindings,normal,target:target.text};
 const planned=bindingList(bindings,{[FLAG]:"true"});
 validateReleaseBindings(bindings,planned);
 const expected=[...bindings.filter(x=>x.name!==FLAG),{name:FLAG,type:"plain_text",text:"true"}];
 return {planned,expected,normal,target:target.text};
}
export function assertPilotHealth(h,bindings){
 require(normalHealth(h,controlSnapshot(bindings))&&h.hotfixRevision==="renewal-hotfix21"&&gateHealthMatches(h,true)&&trackingHealthMatches(h,bindings,true),"PILOT_HEALTH_MISMATCH");
}
export function assertPilotSettings(expected,actual){
 require(Array.isArray(actual)&&new Set(actual.map(x=>x.name)).size===actual.length,"PILOT_BINDINGS_INVALID");
 assertSettingsSame(expected,actual);
 const flag=entry(expected,FLAG),after=entry(actual,FLAG);
 require(flag?.type===after?.type&&flag?.text===after?.text,"PILOT_FLAG_MISMATCH");
 require(isPortalSender(entry(actual,prefix+"SENDER")),"PILOT_SENDER_SCOPE");
}
export function pilotVersionReader(read){return versionReader({read,release:{previous:"renewal-hotfix21",target:"renewal-hotfix21"}});}
export async function executePilotConfiguration({mode,baseline,latest,readSettings,readCron,readMain,readHealth,verifyIntegrity,ensureIdle,upload,markAttempt,confirm=confirmUpload}){
 require(["plan","apply"].includes(mode),"PILOT_MODE_INVALID");
 const {bindings,version,cron,main}=baseline;
 require(main===PIN||main===baseline.reviewedWorkflowMain&&/^[a-f0-9]{40}$/.test(main),"PILOT_MAIN_MISMATCH");
 const verifyEnabled=mode==="plan"&&entry(bindings,FLAG)?.text==="true";
 const policy=pilotBindingPlan(bindings,{verifyEnabled});
 const check=async()=>{require(await readMain()===main&&await latest()===version,"PILOT_CONCURRENT_CHANGE");assertPilotSettings(bindings,await readSettings());require(await readCron()===cron,"PILOT_CRON_CHANGED");assertPilotHealth(await readHealth(),bindings);await verifyIntegrity();await ensureIdle();};
 await check();
 if(mode==="plan")return {status:verifyEnabled?"verified":"planned"};
 // Durable external attempt marker must be acquired before the only upload.
 await markAttempt();
 await check();
 await upload(policy.planned);
 const deployed=await confirm(latest,version);
 require(deployed!==version&&await latest()===deployed&&await readMain()===main,"PILOT_DEPLOYMENT_UNCONFIRMED");
 assertPilotSettings(policy.expected,await readSettings());
 require(await readCron()===cron,"PILOT_CRON_CHANGED");
 await verifyIntegrity();
 assertPilotHealth(await readHealth(),policy.expected);
 return {status:"applied"};
}
