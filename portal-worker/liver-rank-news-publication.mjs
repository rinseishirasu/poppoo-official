// LR07-B: bounded private outbox processing. Git ref updates are never forced.
import {enqueueAchievement,readAchievementCandidate} from "./liver-rank-automation.mjs";
import {readPublicRanks} from "./liver-rank-public.mjs";
const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const eventId=v=>typeof v==="string"&&/^rank-a-[a-f0-9]{40}$/.test(v);
const day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
const one=r=>r.results?.length===1;
export function achievementConfig(env){
 const raw=env.POPPOO_LIVER_RANK_NEWS_SINCE;
 const since=typeof raw==="string"&&/^\d{13}$/.test(raw)?Number(raw):null;
 return {enabled:env.POPPOO_LIVER_RANK_ENABLED==="true"&&env.POPPOO_LIVER_RANK_PUBLIC_ENABLED==="true"&&env.POPPOO_LIVER_RANK_NEWS_ENABLED==="true"&&env.PORTAL_MAINTENANCE!=="true"&&Number.isSafeInteger(since),since};
}
export function achievementArticle(job,talent,now){
 if(!eventId(job.id)||typeof talent?.name!=="string"||!talent.name.trim()||talent.name.length>100||talent.id!==job.member_id||talent.published!==true||talent.isRetired===true||!Number.isSafeInteger(job.confirmed_at)||job.confirmed_at>now)throw Error("Invalid achievement");
 const name=talent.name.trim(),confirmed=day(job.confirmed_at);
 return {id:job.id,title:name+"がAランクに到達しました！",date:day(now),category:"活動実績",summary:name+"がREALITYの配信者ランクでAランクに到達したことを本人より報告いただきました。",body:"ぽっぽー参加ライバーの"+name+"が、REALITYの配信者ランクでAランクに到達したことを本人より報告いただきました。\n\n本人による確認日："+confirmed+"（日本時間）\n\n日頃より応援してくださる皆さま、ありがとうございます。今後とも"+name+"の活動をよろしくお願いいたします。",memberIds:[talent.id],thumbnailImage:"",published:true};
}
const active="a.role='member' AND a.status='active' AND COALESCE((SELECT l.state FROM member_lifecycle_history l WHERE l.member_id=a.id ORDER BY l.revision DESC LIMIT 1),'active')='active' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id) AND (SELECT COUNT(*) FROM accounts x WHERE x.role='member' AND x.member_id=a.member_id)=1";
export async function discoverAchievements(db,config,now){
 // Only consider the first confirmed A following a confirmed lower rank, with no later disqualifying change.
 // Exclude already processed events so repeated A confirmations cannot starve new jobs.
 const rows=await db.prepare("SELECT a.id FROM accounts a JOIN liver_rank_history c ON c.member_id=a.member_id AND c.account_id=a.id WHERE "+active+" AND c.action='confirm' AND c.rank='A' AND c.public_opt_in=1 AND c.news_opt_in=1 AND c.confirmed_at BETWEEN ? AND ? AND EXISTS(SELECT 1 FROM liver_rank_history p WHERE p.member_id=c.member_id AND p.account_id=a.id AND p.action='confirm' AND p.revision=(SELECT MAX(z.revision) FROM liver_rank_history z WHERE z.member_id=c.member_id AND z.account_id=a.id AND z.action='confirm' AND z.revision<c.revision) AND p.rank IN ('E','D1','D2','D3','C1','C2','C3','B')) AND NOT EXISTS(SELECT 1 FROM liver_rank_history x WHERE x.member_id=c.member_id AND x.revision>c.revision AND (x.rank IS NOT 'A' OR x.public_opt_in<>1 OR x.news_opt_in<>1 OR x.action IN ('manager_correction','admin_correction'))) AND NOT EXISTS(SELECT 1 FROM liver_rank_news_jobs j WHERE j.account_id=a.id AND j.confirmation_revision=c.revision) ORDER BY c.confirmed_at,a.id LIMIT 10").bind(config.since,now).all();
 for(const row of rows.results)await enqueueAchievement(db,row.id,{...config,now});
}
async function eligibleJob(db,job,config,now,talents){
 if(!eventId(job.id)||job.confirmed_at<config.since||job.confirmed_at>now)return null;
 const c=await readAchievementCandidate(db,job.account_id);
 if(!c||c.memberId!==job.member_id||c.revision!==job.confirmation_revision||c.confirmedAt!==job.confirmed_at)return null;
 const projection=await readPublicRanks(db,talents,now);
 if(!projection.ranks.some(r=>r.memberId===job.member_id&&r.rank==="A"))return null;
 const matching=talents.filter(t=>t?.id===job.member_id&&t.published===true&&t.isRetired!==true);
 return matching.length===1?matching[0]:null;
}
export async function runAchievementPublication(env,h){
 const config=achievementConfig(env),db=env.DB,clock=h.clock??Date.now,now=clock();
 if(!config.enabled||!h.publicationReady(env)||!Number.isSafeInteger(now)||now<config.since)return {state:"disabled"};
 await discoverAchievements(db,config,now);
 const row=await db.prepare("SELECT * FROM liver_rank_news_jobs WHERE state='queued' AND NOT EXISTS(SELECT 1 FROM liver_rank_news_jobs WHERE state='processing') ORDER BY created_at,id LIMIT 1").first();
 if(!row)return {state:"idle"};
 const claim=await db.prepare("UPDATE liver_rank_news_jobs SET state='processing',updated_at=? WHERE id=? AND state='queued' AND NOT EXISTS(SELECT 1 FROM liver_rank_news_jobs WHERE state='processing') RETURNING id").bind(now,row.id).all();
 if(!one(claim))return {state:"busy"};
 const finish=async(state,reason,shaValue=null)=>db.prepare("UPDATE liver_rank_news_jobs SET state=?,reason=?,updated_at=? WHERE id=? AND state='processing' AND candidate_sha IS ?").bind(state,reason,clock(),row.id,shaValue).run();
 let recorded=false;
 try{
  const head=await h.gitHead(env);
  const [news,talents]=await Promise.all([h.githubDataset(env,"news",head.sha),h.githubDataset(env,"talents",head.sha)]);
  if(!Array.isArray(news.data)||!Array.isArray(talents.data)||new Set(news.data.map(x=>x.id)).size!==news.data.length)throw Error("Invalid dataset");
  // Never re-create an existing deterministic article; uncertain jobs require reconciliation.
  if(news.data.some(n=>n.id===row.id)){await finish("blocked","existing_article");return {state:"blocked"};}
  const talent=await eligibleJob(db,row,config,clock(),talents.data);
  if(!talent){await finish("cancelled","eligibility");return {state:"cancelled"};}
  const article=achievementArticle(row,talent,clock()),next=[...news.data,article],share=h.sharePageHtml("news",article);
  if(!share||!sha(head.sha)||!sha(head.tree))throw Error("Invalid candidate");
  const entries=[];
  for(const [path,content] of [["data/news.json",h.encodeGitHubJson(next)],[share.path,h.bytesBase64(new TextEncoder().encode(share.content))],["sitemap.xml",h.bytesBase64(new TextEncoder().encode(h.sitemapXml(talents.data,next)))]])entries.push({path,mode:"100644",type:"blob",sha:await h.gitBlob(env,content)});
  const tree=await h.gitCall(env,"/git/trees","POST",{base_tree:head.tree,tree:entries});if(!sha(tree.sha))throw Error("Invalid tree");
  const commit=await h.gitCall(env,"/git/commits","POST",{message:"Publish member-confirmed A rank achievement NEWS",tree:tree.sha,parents:[head.sha]});if(!sha(commit.sha))throw Error("Invalid commit");
  // Before persisting candidate, check current head and current consent. Recheck after recording too.
  if((await h.gitHead(env)).sha!==head.sha||!h.publicationReady(env)||!await eligibleJob(db,row,config,clock(),talents.data)){await finish("cancelled","head_or_eligibility_changed");return {state:"cancelled"};}
  const save=await db.prepare("UPDATE liver_rank_news_jobs SET candidate_sha=?,updated_at=? WHERE id=? AND state='processing' AND candidate_sha IS NULL RETURNING id").bind(commit.sha,clock(),row.id).all();
  if(!one(save))throw Error("Candidate unavailable");
  recorded=true;
  if((await h.gitHead(env)).sha!==head.sha||!h.publicationReady(env)||!await eligibleJob(db,row,config,clock(),talents.data))return {state:"recovery_required"};
  if(!await db.prepare("SELECT 1 AS ok FROM liver_rank_news_jobs WHERE id=? AND state='processing' AND candidate_sha=?").bind(row.id,commit.sha).first())return {state:"recovery_required"};
  const ref=await h.gitCall(env,"/git/refs/heads/main","PATCH",{sha:commit.sha,force:false});if(ref.object?.sha!==commit.sha)throw Error("Unconfirmed ref");
  await finish("published",null,commit.sha);
  return {state:"published"};
 }catch{
  if(!recorded)await finish("blocked","prepare_failed");
  // Candidate may have reached main. Never retry the ref automatically.
  return {state:recorded?"recovery_required":"blocked"};
 }
}
