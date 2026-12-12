// One-time binding only. No mail delivery, account changes, routing or credentials in output.
import { isDeepStrictEqual } from "node:util";
import { git, request, health, poll, bindingList, multipart, validateReleaseBindings, isPortalSender } from "./release-renewal.mjs";
const sender={name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]};
const requireState=(ok,label)=>{if(!ok)throw Error(label)};
const env=process.env;
const base="07ace485311b6e081cba7659a9a35d8ea441bde2";
const branch="development/renewal-hotfix14-mail-sender";
const repo="rinseishirasu/poppoo-official";
const gh=path=>request("https://api.github.com",env.GH_READ,"/repos/"+repo+path,{label:"GITHUB"});
const cf=(path,opts)=>request("https://api.cloudflare.com/client/v4",env.CLOUDFLARE_API_TOKEN,
 "/accounts/"+env.CLOUDFLARE_ACCOUNT_ID+"/workers/scripts/poppoo-member-portal/"+path,opts);
async function live(){
 const h=await health();
 requireState(h.ok===true&&h.hotfixRevision==="renewal-hotfix14"&&h.stage==="production"&&h.schemaReady===true&&
  h.productionEnabled===true&&h.maintenanceEnabled===false&&h.featureConfigurationValid===true&&
  h.dbReleaseGateActive===false&&h.dbReleaseTrackingClosed===false&&h.publicationEnabled===true,"HEALTH");
}
async function version(){
 const [d,v]=await Promise.all([cf("deployments"),cf("versions")]);
 const a=d.deployments?.[0]?.versions;
 requireState(a?.length===1&&a[0].percentage===100&&a[0].version_id&&a[0].version_id===v.items?.[0]?.id,"TRAFFIC");
 return a[0].version_id;
}
const settings=async()=> (await cf("settings")).bindings.sort((a,b)=>a.name.localeCompare(b.name));
async function run(){
 requireState(env.RELEASE_ENABLED==="true"&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REF==="refs/heads/main"&&
 env.GITHUB_EVENT_NAME==="workflow_dispatch"&&env.GITHUB_ACTOR==="rinseishirasu"&&env.GITHUB_RUN_ATTEMPT==="1","RELEASE_GATE");
 requireState(env.CLOUDFLARE_API_TOKEN&&/^[a-f0-9]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID)&&env.GH_READ,"CREDENTIALS");
 const sha=git("rev-parse","HEAD");
 requireState(sha===env.GITHUB_SHA&&git("show","-s","--format=%P",sha)===base,"BASE");
 const ci=await gh("/actions/workflows/integrated-check.yml/runs?event=push&head_sha="+sha);
 const verified=ci.workflow_runs.find(r=>r.head_branch===branch&&r.head_sha===sha&&r.conclusion==="success");
 requireState(verified,"CI");
 const jobs=(await gh("/actions/runs/"+verified.id+"/jobs")).jobs;
 requireState(jobs.some(j=>j.name==="test"&&j.conclusion==="success")&&jobs.every(j=>["success","skipped"].includes(j.conclusion)),"CI_JOBS");
 await live();
 const old=await version(),before=await settings();
 for(const [name,type] of [["DB","d1"],["RELEASE_CONTROL_DB","d1"],["MEDIA_KV","kv_namespace"],["PASSWORD_PEPPER","secret_text"]])
  requireState(before.some(b=>b.name===name&&b.type===type),"BINDINGS");
 requireState(before.some(b=>b.name==="PORTAL_CMS_PUBLIC_ORIGIN"&&b.text==="https://poppoo.jp"),"ORIGIN");
 requireState(!before.some(b=>b.type==="send_email"||b.name.startsWith("POPPOO_MAIL_")),"ALREADY_CONFIGURED");
 const bindings=bindingList(before,{},new Set(),[sender]);
 validateReleaseBindings(before,bindings);
 requireState((await gh("/git/ref/heads/main")).object.sha===sha&&old===await version()&&isDeepStrictEqual(before,await settings()),"DRIFT");
 console.log("SENDER_PREFLIGHT_OK");
 await cf("settings",{method:"PATCH",body:multipart("settings",{bindings}),label:"SENDER_PATCH"});
 console.log("SENDER_PATCH_ACCEPTED");
 await poll(async()=>await version()!==old,"DEPLOYMENT_UNCONFIRMED",14);
 const after=await settings(),bound=after.filter(b=>b.name===sender.name);
 requireState(isDeepStrictEqual(before,after.filter(b=>b.name!==sender.name)),"BINDING_DRIFT");
 requireState(bound.length===1&&isPortalSender(bound[0]),"SENDER_SCOPE_UNCONFIRMED");
 await live();console.log("RESTRICTED_SENDER_VERIFIED");
}
run().catch(e=>{console.error("MAIL_SETUP_STOP",/^[A-Z0-9_]+$/.test(e.message)?e.message:"UNEXPECTED");process.exitCode=1});
