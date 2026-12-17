import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {saveSocialTemplate} from "../social-link-templates.mjs";
import {classifyAdditive} from "../../scripts/db-release-plan.mjs";
import {reserveSocialRequest,socialBudgetReady,SOCIAL_BUDGET} from "../social-link-budget.mjs";
import {initializeVerifiedSocialBaseline,runSocialPublication,verifiedSocialSnapshot,socialPostText} from "../social-link-publication.mjs";
const now=1800000000,sha="a".repeat(40);
const migration=n=>readFileSync(new URL("../migrations/"+n,import.meta.url),"utf8");
const news=(id,extra={})=>({id,title:"NEWS "+id,date:"2026-12-16",published:true,...extra});
const member=(id,extra={})=>({id,name:"MEMBER "+id,published:true,...extra});
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec(migration("0114_social_link_jobs.sql"));sql.exec(migration("0115_social_link_api_budget.sql"));sql.exec(migration("0116_social_link_templates.sql"));
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)}),first:async()=>sql.prepare(q).get(...p),run:async()=>sql.prepare(q).run(...p)});
 const db={prepare:q=>stmt(q),batch:async ss=>{sql.exec("BEGIN");try{const r=[];for(const s of ss)r.push(await s.run());sql.exec("COMMIT");return r;}catch(e){sql.exec("ROLLBACK");throw e;}}};
 const env={DB:db,POPPOO_SOCIAL_LINK_ENABLED:"true",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true"};
 let clock=now,mainNews=[news("old"),news("draft",{published:false})],mainMembers=[member("old"),member("retired",{isRetired:true})],publicNews=null,publicMembers=null,share=true,outcome={state:"accepted",providerId:"remote"};
 const calls=[];
 const h={clock:()=>clock,publicationReady:()=>true,gitHead:async()=>({sha}),githubDataset:async(_e,kind)=>({data:kind==="news"?mainNews:mainMembers}),publicFetch:async url=>{
  if(url.endsWith("/data/news.json"))return new Response(JSON.stringify(publicNews??mainNews));
  if(url.endsWith("/data/talents.json"))return new Response(JSON.stringify(publicMembers??mainMembers));
  return new Response(share?'<link rel="canonical" href="'+url+'">':"",{status:share?200:404});
 },client:{createPost:async text=>{calls.push(text);return outcome;},readPost:async id=>({state:"published",providerId:id})}};
 return {db,sql,env,h,calls,addNews:r=>mainNews.push(r),addMember:r=>mainMembers.push(r),setPublicNews:r=>publicNews=r,setShare:v=>share=v,setOutcome:v=>outcome=v,advance:s=>clock+=s,enable:()=>sql.exec("UPDATE social_link_control SET enabled=1"),job:id=>sql.prepare("SELECT * FROM social_link_jobs WHERE source_id=? AND source_kind='news'").get(id)};
}
test("SL04 durable budget additive, disabled and concurrent admission",async t=>{
 const f=fixture(t);assert.equal(classifyAdditive(migration("0115_social_link_api_budget.sql")).length,2);assert.equal(await socialBudgetReady(f.db),true);
 assert.equal(await reserveSocialRequest(f.db,now,"disabled"),false);
 await initializeVerifiedSocialBaseline(f.env,f.h,now);f.enable();
 const admitted=await Promise.all(Array.from({length:130},(_,i)=>reserveSocialRequest(f.db,now,"r"+i)));
 assert.equal(admitted.filter(Boolean).length,SOCIAL_BUDGET.quarterHour);
 assert.equal(await reserveSocialRequest(f.db,now-1,"rollback"),false);
 assert.equal(await reserveSocialRequest(f.db,now+900,"next"),true);
});
test("SL04 only synchronized deployed records, old/retired/drafts excluded; accept then confirm",async t=>{
 const f=fixture(t);await initializeVerifiedSocialBaseline(f.env,f.h,now);
 assert.equal((await runSocialPublication(f.env,f.h)).state,"disabled");f.enable();
 f.addNews(news("new"));f.addNews(news("private",{published:false}));f.addNews(news("future",{date:"2099-01-01"}));
 f.setPublicNews([news("old")]);assert.equal((await runSocialPublication(f.env,f.h)).state,"public_unverified");assert.equal(f.calls.length,0);
 f.setPublicNews(null);assert.equal((await runSocialPublication(f.env,f.h)).state,"accepted");assert.equal(f.calls.length,1);assert.match(f.calls[0],/share-news-new\.html/);assert.equal(f.job("old").state,"baseline");assert.equal(f.job("private"),undefined);assert.equal(f.job("future"),undefined);
 assert.equal((await runSocialPublication(f.env,f.h)).state,"idle");f.advance(1800);
 assert.equal((await runSocialPublication(f.env,f.h)).state,"status_checked");assert.equal(f.job("new").state,"published");assert.equal(f.calls.length,1);
});
test("SL04 share not deployed and no mutation attempt defer with cooldown; uncertain stops later sends",async t=>{
 const f=fixture(t);await initializeVerifiedSocialBaseline(f.env,f.h,now);f.enable();f.addNews(news("new"));f.setShare(false);
 assert.equal((await runSocialPublication(f.env,f.h)).state,"deferred");assert.equal(f.calls.length,0);
 f.setShare(true);assert.equal((await runSocialPublication(f.env,f.h)).state,"idle");f.advance(900);f.setOutcome({state:"not_attempted",reason:"budget"});
 assert.equal((await runSocialPublication(f.env,f.h)).state,"deferred");f.advance(900);f.setOutcome({state:"uncertain",reason:"ambiguous"});
 assert.equal((await runSocialPublication(f.env,f.h)).state,"uncertain");f.addNews(news("newer"));f.advance(900);
 assert.equal((await runSocialPublication(f.env,f.h)).state,"idle");assert.equal(f.calls.length,2);assert.equal(f.job("newer").state,"queued");
});
test("SL04 maintenance and missing schema stop network; duplicate publication IDs fail closed",async t=>{
 const f=fixture(t);await initializeVerifiedSocialBaseline(f.env,f.h,now);f.enable();f.env.PORTAL_MAINTENANCE="true";assert.equal((await runSocialPublication(f.env,f.h)).state,"disabled");
 delete f.env.PORTAL_MAINTENANCE;f.addNews(news("old"));await assert.rejects(verifiedSocialSnapshot(f.env,f.h),/Invalid public dataset/);assert.equal(f.calls.length,0);
});
test("SL04 default Japanese post length and canonical URL",()=>{
 const text=socialPostText({kind:"member",id:"new",title:"あ".repeat(200)});assert.match(text,/share-member-new\.html\?utm_source=x&utm_medium=social&utm_campaign=social_link/);assert.ok(2*[...text.replace(/https:\/\/\S+/,"")].length+23<=280);
});

test("SL05 queued jobs retain original revision after template edit; new jobs use new version",async t=>{
 const f=fixture(t);await initializeVerifiedSocialBaseline(f.env,f.h,now);f.enable();
 f.addNews(news("a"));f.setShare(false);
 assert.equal((await runSocialPublication(f.env,f.h)).state,"deferred");
 assert.equal(f.job("a").template_revision,0);
 const updated=await saveSocialTemplate(f.db,{kind:"news",template:"新着情報：{{title}}\n{{url}}\n#POPPŌ",expectedRevision:0,actorId:"admin",now});
 assert.equal(updated.revision,1);f.addNews(news("b"));f.setShare(true);f.advance(900);
 assert.equal((await runSocialPublication(f.env,f.h)).state,"accepted");assert.match(f.calls[0],/^【お知らせ】/);
 f.setOutcome({state:"accepted",providerId:"remote-b"});
 assert.equal((await runSocialPublication(f.env,f.h)).state,"accepted");
 assert.equal(f.job("b").template_revision,1);assert.match(f.calls[1],/^新着情報：/);
});
