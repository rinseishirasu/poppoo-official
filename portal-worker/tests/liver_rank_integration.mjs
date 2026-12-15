// LR07-D: actual Worker HTTP and scheduled entrypoints; all GitHub traffic is simulated.
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
import {readFileSync} from "node:fs";
import worker from "../index.js";
if(!crypto.subtle.timingSafeEqual)Object.defineProperty(crypto.subtle,"timingSafeEqual",{value:(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b))});
const uid=n=>String(n).padStart(8,"0")+"-1111-4111-8111-111111111111";
const A=uid(1),B=uid(2),ADMIN=uid(3),OPS=uid(4);
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,member_id TEXT,role TEXT,status TEXT);CREATE TABLE account_deletions(account_id TEXT);CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,account_id TEXT,expires_at INTEGER,created_at TEXT DEFAULT CURRENT_TIMESTAMP);CREATE TABLE login_limits(bucket_hash TEXT PRIMARY KEY,attempts INTEGER,window_until INTEGER);CREATE TABLE member_lifecycle_history(member_id TEXT,revision INTEGER,state TEXT);CREATE TABLE administrator_authority(account_id TEXT,level TEXT);CREATE TABLE portal_notices(id TEXT,title TEXT,created_at TEXT,published INTEGER);CREATE TABLE notice_metadata(notice_id TEXT,revision INTEGER,window_published INTEGER,starts_at INTEGER,ends_at INTEGER,priority TEXT);CREATE TABLE notice_reads(notice_id TEXT,account_id TEXT,read_at TEXT);CREATE TABLE targeted_notices(id TEXT,revision INTEGER,title TEXT,created_at TEXT,recipient_id TEXT,published INTEGER,starts_at INTEGER,ends_at INTEGER,priority TEXT);CREATE TABLE targeted_notice_reads(notice_id TEXT,read_at TEXT);CREATE TABLE member_communication_seen(account_id TEXT,event_key TEXT,PRIMARY KEY(account_id,event_key));");
 const insert=sql.prepare("INSERT INTO accounts VALUES(?,?,?,'active')");
 insert.run(A,"member-a","member");insert.run(B,"member-b","member");insert.run(ADMIN,null,"admin");insert.run(OPS,null,"admin");
 sql.prepare("INSERT INTO administrator_authority VALUES(?,?)").run(ADMIN,"system");sql.prepare("INSERT INTO administrator_authority VALUES(?,?)").run(OPS,"operations");
 for(const f of ["0112_liver_rank_history.sql","0113_liver_rank_news_jobs.sql"])sql.exec(readFileSync(new URL("../migrations/"+f,import.meta.url),"utf8"));
 const tokens=["a","b","c","d"].map(x=>x.repeat(64));
 for(let i=0;i<4;i++)sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(createHash("sha256").update(tokens[i]).digest("hex"),[A,B,ADMIN,OPS][i],Math.floor(Date.now()/1000)+3600);
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)}),first:async()=>sql.prepare(q).get(...p)??null,run:async()=>({success:true,meta:sql.prepare(q).run(...p)})});
 const env={DB:{prepare:q=>stmt(q)},PORTAL_PRODUCTION_ENABLED:"true",PASSWORD_PEPPER:"0".repeat(64),PORTAL_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"offline-test",PORTAL_COMMUNICATION_ENABLED:"true",PORTAL_COMMUNICATION_CENTER_ENABLED:"true",POPPOO_LIVER_RANK_ENABLED:"true",POPPOO_LIVER_RANK_PUBLIC_ENABLED:"true",POPPOO_LIVER_RANK_REMINDERS_ENABLED:"true",POPPOO_LIVER_RANK_NEWS_ENABLED:"true",POPPOO_LIVER_RANK_NEWS_SINCE:String(Date.now()-86400000)};
 const origin="https://portal.poppoo.jp";
 const call=(path,{token=tokens[0],csrf="",body=null,flags={}}={})=>worker.fetch(new Request(origin+path,{method:body===null?"GET":"POST",headers:{Cookie:(token?"__Host-poppoo_session="+token:"")+(csrf?"; __Host-poppoo_csrf="+csrf:""),...(body===null?{}:{"Origin":origin,"Content-Type":"application/x-www-form-urlencoded"})},...(body===null?{}:{body:body.toString()})}),{...env,...flags});
 const cron=async(flags={})=>{const pending=[];await worker.scheduled({}, {...env,...flags},{waitUntil:p=>pending.push(p)});await Promise.all(pending);};
 let head="1".repeat(40),tree="2".repeat(40),serial=10,patches=0;const blobs=new Map(),trees=new Map(),commits=new Map(),baseNews=[{id:"old-news",title:"既存記事",published:true}],talents=[{id:"member-a",name:"試験ライバー",published:true},{id:"member-b",name:"別のライバー",published:true}];
 let news=baseNews,files=new Map();
 const nextSha=()=>String(++serial).padStart(40,"0"),reply=value=>new Response(JSON.stringify(value),{headers:{"Content-Type":"application/json"}});
 t.mock.method(globalThis,"fetch",async(input,options={})=>{
  const u=new URL(typeof input==="string"?input:input.url??input.href),method=options.method??"GET";
  assert.equal(u.hostname,"api.github.com");
  const p=u.pathname.replace("/repos/rinseishirasu/poppoo-official","");
  if(method==="GET"&&p==="/git/ref/heads/main")return reply({object:{sha:head}});
  if(method==="GET"&&p.startsWith("/git/commits/"))return reply({sha:head,tree:{sha:tree}});
  if(method==="GET"&&p.startsWith("/contents/data/")){const data=p.endsWith("talents.json")?talents:news;return reply({encoding:"base64",sha:"3".repeat(40),content:Buffer.from(JSON.stringify(data)).toString("base64")});}
  const body=JSON.parse(options.body??"{}");
  if(method==="POST"&&p==="/git/blobs"){const sha=nextSha();blobs.set(sha,Buffer.from(body.content,"base64").toString());return reply({sha});}
  if(method==="POST"&&p==="/git/trees"){const sha=nextSha();trees.set(sha,body.tree);assert.equal(body.base_tree,tree);return reply({sha});}
  if(method==="POST"&&p==="/git/commits"){const sha=nextSha();commits.set(sha,body);assert.deepEqual(body.parents,[head]);return reply({sha});}
  if(method==="PATCH"&&p==="/git/refs/heads/main"){assert.equal(body.force,false);const commit=commits.get(body.sha);assert.deepEqual(commit.parents,[head]);tree=commit.tree;head=body.sha;patches++;files=new Map(trees.get(tree).map(x=>[x.path,blobs.get(x.sha)]));news=JSON.parse(files.get("data/news.json"));return reply({object:{sha:head}});}
  throw Error("Unexpected offline request "+method+" "+p);
 });
 return {sql,env,call,cron,tokens,news:()=>news,files:()=>files,patches:()=>patches};
}
test("actual Worker member save, notification center, public API, cron publication and ADMIN visibility",async t=>{
 const f=fixture(t);
 const page=await f.call("/member/rank");assert.equal(page.status,200);
 const html=await page.text();const csrf=html.match(/name="csrf" value="([a-f0-9]{64})"/)[1];
 let rev=0;
 const save=async(kind,extra)=>{const body=new URLSearchParams({kind,revision:String(rev),request_id:uid(20+rev),confirm:"yes",csrf,...extra});const res=await f.call("/member/rank/save",{body,csrf});assert.equal(res.status,303);rev++;};
 await save("rank",{rank:"B"});
 await save("preferences",{public_opt_in:"1",news_opt_in:"1",reminder_enabled:"1"});
 // Simulate an overdue previous cycle without changing real system time.
 f.sql.prepare("UPDATE liver_rank_history SET schedule_json=? WHERE member_id=? AND revision=?").run(JSON.stringify({weekday:null,nextDate:"2020-01-01"}),"member-a",2);
 const notice=await f.call("/communication-center?kind=liver_rank_reminder");assert.equal(notice.status,200);assert.match(await notice.text(),/配信者ランクの更新を確認してください/);
 const other=await f.call("/communication-center?kind=liver_rank_reminder",{token:f.tokens[1]});assert.equal(other.status,200);assert.doesNotMatch(await other.text(),/配信者ランクの更新を確認してください/);
 await save("rank",{rank:"A"});
 const cleared=await f.call("/communication-center?kind=liver_rank_reminder");assert.equal(cleared.status,200);assert.doesNotMatch(await cleared.text(),/配信者ランクの更新を確認してください/);
 const publicResponse=await f.call("/public/liver-ranks",{token:""});assert.equal(publicResponse.status,200);assert.deepEqual((await publicResponse.json()).ranks.map(x=>[x.memberId,x.rank]),[["member-a","A"]]);
 await f.cron({PORTAL_MAINTENANCE:"true"});assert.equal(f.patches(),0);
 await f.cron();assert.equal(f.patches(),1);assert.equal(f.news().length,2);
 const article=f.news()[1];assert.equal(article.title,"試験ライバーがAランクに到達しました！");assert.deepEqual(article.memberIds,["member-a"]);assert.equal(article.published,true);
 assert.ok(f.files().has("share-news-"+article.id+".html"));assert.match(f.files().get("share-news-"+article.id+".html"),/試験ライバーがAランクに到達しました！/);assert.match(f.files().get("sitemap.xml"),new RegExp(article.id));
 await f.cron();assert.equal(f.patches(),1);
 const history=await f.call("/admin/rank/news",{token:f.tokens[2]});assert.equal(history.status,200);assert.match(await history.text(),/公開済み/);
 assert.equal((await f.call("/admin/rank/news",{token:f.tokens[3]})).status,403);
 assert.equal((await f.call("/admin/rank/news")).status,403);
 await save("preferences",{public_opt_in:"0",news_opt_in:"0",reminder_enabled:"1"});
 assert.deepEqual((await (await f.call("/public/liver-ranks",{token:""})).json()).ranks,[]);
 await f.cron();assert.equal(f.patches(),1);
});
