import {renderSocialTemplate,socialTemplatesReady,readSocialTemplate} from "./social-link-templates.mjs";
import {socialSchemaReady,socialEnabled,initializeSocialBaseline,enqueueSocialJob,claimSocialJob,settleSocialSend,deferUnattemptedSocialJob,claimSocialStatusCheck,confirmSocialPublished} from "./social-link-store.mjs";
import {createBufferClient} from "./social-link-buffer.mjs";
import {reserveSocialRequest,pruneSocialPermits,socialBudgetReady} from "./social-link-budget.mjs";
const base="https://poppoo.jp/";
const sha=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const validId=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const date=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const day=now=>new Date(now*1000+9*3600000).toISOString().slice(0,10);
const clean=s=>s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").replace(/\s+/g," ").trim().replace(/@/g,"＠").replace(/https?:\/\//gi,"");
function project(rows,kind){
 if(!Array.isArray(rows)||rows.length>1000||rows.some(r=>!r||typeof r!=="object"||!validId(r.id))||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error("Invalid public dataset");
 return rows.filter(r=>r.published===true).map(r=>{
  const title=kind==="news"?r.title:r.name;
  if(typeof title!=="string"||!clean(title)||kind==="news"&&!date(r.date))throw Error("Invalid public record");
  return {kind,id:r.id,title:clean(title),date:kind==="news"?r.date:null,retired:kind==="member"&&r.isRetired===true};
 }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}
const key=r=>r.kind+":"+r.id;
const eligible=(r,now)=>!r.retired&&(r.kind!=="news"||r.date<=day(now));
export function socialPostText(r,template){return renderSocialTemplate(r,template).text;}
async function readPublic(fetcher,file){
 const r=await fetcher(base+"data/"+file+".json",{method:"GET",redirect:"error",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("Public dataset unavailable");
 const raw=await r.text();if(raw.length>1500000)throw Error("Public dataset too large");
 return JSON.parse(raw);
}
// Require the current pinned main snapshot and independently served Pages datasets
// to agree on every published record relevant to posting. No fallback to main only.
export async function verifiedSocialSnapshot(env,h){
 const head=await h.gitHead(env);if(!sha(head?.sha))throw Error("Invalid main");
 const fetcher=h.publicFetch??fetch;
 const [news,talents,pubNews,pubTalents]=await Promise.all([h.githubDataset(env,"news",head.sha),h.githubDataset(env,"talents",head.sha),readPublic(fetcher,"news"),readPublic(fetcher,"talents")]);
 const a=[...project(news.data,"news"),...project(talents.data,"member")],b=[...project(pubNews,"news"),...project(pubTalents,"member")];
 if(JSON.stringify(a)!==JSON.stringify(b)||(await h.gitHead(env)).sha!==head.sha)throw Error("Public deployment not synchronized");
 return {sha:head.sha,records:a};
}
// Baseline all already-published identities (including retired members/future dated
// records). New first publications can be discovered after explicit enablement.
export async function initializeVerifiedSocialBaseline(env,h,now){
 const snapshot=await verifiedSocialSnapshot(env,h);
 await initializeSocialBaseline(env.DB,snapshot.sha,snapshot.records,now);
}
async function shareAvailable(fetcher,r){
 try{
  const url=base+"share-"+(r.kind==="member"?"member":"news")+"-"+r.id+".html";
  const response=await fetcher(url,{method:"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!response.ok)return false;
  const html=await response.text();
  return html.length<=500000&&html.includes('rel="canonical" href="'+url+'"');
 }catch{return false;}
}
export function socialRunAllowed(env,h){
 return env.POPPOO_SOCIAL_LINK_ENABLED==="true"&&env.PORTAL_PRODUCTION_ENABLED==="true"&&env.PORTAL_PUBLICATION_ENABLED==="true"&&env.PORTAL_MAINTENANCE!=="true"&&env.PORTAL_TEST_MODE!=="true"&&env.PORTAL_RECOVERY_ENABLED!=="true"&&h.publicationReady(env);
}
// Not connected to production cron until the release/authorization review.
export async function runSocialPublication(env,h){
 const db=env.DB,clock=h.clock??(()=>Math.floor(Date.now()/1000));
 if(!socialRunAllowed(env,h)||!await socialSchemaReady(db)||!await socialBudgetReady(db)||!await socialTemplatesReady(db)||!await socialEnabled(db))return {state:"disabled"};
 let snapshot;try{snapshot=await verifiedSocialSnapshot(env,h);}catch{return {state:"public_unverified"};}
 const now=clock(),current=new Map(snapshot.records.filter(r=>eligible(r,now)).map(r=>[key(r),r]));
 const client=h.client??createBufferClient({apiKey:env.SOCIAL_BUFFER_API_KEY,channelId:env.SOCIAL_BUFFER_CHANNEL_ID,serviceId:env.SOCIAL_BUFFER_SERVICE_ID,fetcher:h.bufferFetch??fetch,reserveRequest:()=>reserveSocialRequest(db,clock())});
 // Work remains bounded per tick. Existing IDs are never re-enqueued.
 const existing=(await db.prepare("SELECT source_kind,source_id FROM social_link_jobs").all()).results;
 const known=new Set(existing.map(r=>r.source_kind+":"+r.source_id));
 const templates=new Map();
 for(const r of [...current.values()].filter(r=>!known.has(key(r))).slice(0,10)){
  if(!templates.has(r.kind))templates.set(r.kind,await readSocialTemplate(db,r.kind));
  const t=templates.get(r.kind);
  await enqueueSocialJob(db,{kind:r.kind,id:r.id,sha:snapshot.sha,text:socialPostText(r,t.template),templateRevision:t.revision},now);
 }
 await pruneSocialPermits(db,now);
 const job=await claimSocialJob(db,now);
 if(job){
  // Re-read both deployed and main data; reject changed content rather than send
  // an outdated approved text. Missing/unpublished content is cancelled.
  let latest;try{latest=await verifiedSocialSnapshot(env,h);}catch{await deferUnattemptedSocialJob(db,job,clock());return {state:"public_unverified"};}
  const r=latest.records.find(x=>key(x)===job.source_kind+":"+job.source_id&&eligible(x,clock()));
  let original;try{original=await readSocialTemplate(db,job.source_kind,job.template_revision);}catch{await deferUnattemptedSocialJob(db,job,clock());return {state:"template_unverified"};}
  if(!r||socialPostText(r,original.template)!==job.post_text){await settleSocialSend(db,job,{state:"cancelled",reason:"not_public"},clock());return {state:"cancelled"};}
  if(!socialRunAllowed(env,h)||!await socialEnabled(db)||!await shareAvailable(h.publicFetch??fetch,r)||(await h.gitHead(env)).sha!==latest.sha){await deferUnattemptedSocialJob(db,job,clock());return {state:"deferred"};}
  let outcome;try{outcome=await client.createPost(job.post_text);}catch{outcome={state:"uncertain",reason:"ambiguous"};}
  if(outcome.state==="not_attempted"){await deferUnattemptedSocialJob(db,job,clock());return {state:"deferred"};}
  const settled=await settleSocialSend(db,job,outcome,clock());
  return {state:settled?.state??"uncertain"};
 }
 const accepted=await claimSocialStatusCheck(db,now);
 if(accepted){
  const outcome=await client.readPost(accepted.provider_id);
  if(outcome.state==="published"&&outcome.providerId===accepted.provider_id)await confirmSocialPublished(db,accepted,accepted.provider_id,clock());
  return {state:"status_checked"};
 }
 return {state:"idle"};
}
