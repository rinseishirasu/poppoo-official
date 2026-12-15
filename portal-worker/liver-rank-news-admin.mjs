// LR07-C: explicit system-admin recovery. Never republishes an uncertain article.
const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const jobId=v=>typeof v==="string"&&/^rank-a-[a-f0-9]{40}$/.test(v);
const auth="EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id JOIN sessions s ON s.account_id=a.id WHERE p.account_id=? AND p.level='system' AND a.role='admin' AND a.status='active' AND s.token_hash=? AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour'))";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const stamp=v=>Number.isSafeInteger(v)?new Date(v).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",hour12:false})+" JST":"不明";
const labels={queued:"公開待ち",processing:"公開処理中・照合待ち",published:"公開済み",cancelled:"取消",blocked:"停止・要確認"};
const reasons={eligibility:"公開条件を満たさない",head_or_eligibility_changed:"公開条件またはサイト更新状態が変化",existing_article:"同一記事IDが既に存在",prepare_failed:"公開準備失敗",verified_not_published:"未公開を照合済み",cancelled_by_admin:"管理者による取消",interrupted_prepare:"公開候補作成前に中断"};
const path="/admin/rank/news";
const back='<p><a href="/admin/rank">配信者ランク管理</a>　<a href="/admin">ADMIN CENTER</a></p>';
const hidden=(k,v)=>'<input type="hidden" name="'+esc(k)+'" value="'+esc(v)+'">';
const form=(r,action,label)=>'<form method="post" action="'+path+'">'+hidden("id",r.id)+hidden("action",action)+hidden("updated_at",r.updated_at)+'<label><input type="checkbox" name="confirm" value="yes" required>対象と処理内容を確認しました</label><button>'+label+'</button></form>';
export function rankNewsAdminContent(rows,{enabled=false,recovery=false,now=Date.now()}={}){
 const items=rows.map(r=>'<article class="portal-tile"><h3>'+esc(r.member_id)+' ／ '+esc(labels[r.state]||"不明")+'</h3><p>本人確認：'+esc(stamp(r.confirmed_at))+'</p><p>最終処理：'+esc(stamp(r.updated_at))+'</p><p>記事ID：'+esc(r.id)+'</p>'+(r.reason?'<p>理由：'+esc(reasons[r.reason]||"要確認")+'</p>':"")+(r.candidate_sha?'<p>公開候補：'+esc(r.candidate_sha)+'</p>':"")+(r.state==="published"?'<p><a href="https://poppoo.jp/news-detail.html?id='+encodeURIComponent(r.id)+'" target="_blank" rel="noopener noreferrer">記事を確認</a> ／ 非掲載・削除希望は既存CMSで対応してください。</p>':"")+(r.state==="queued"&&enabled?form(r,"cancel","公開待ちを取り消す"):"")+(r.state==="processing"&&recovery&&r.updated_at<=now-900000?form(r,"recover","公開状態を照合・確定する"):"")+'</article>').join("");
 return back+'<div class="portal-hero"><small>ADMIN CENTER / CMS</small><h2>Aランク到達記念NEWS 投稿管理</h2><p>本人確認と掲載同意に基づく自動公開の履歴です。</p></div><section class="portal-section"><h2>公開状況</h2><p>自動公開：'+(enabled?"有効":"停止中")+' ／ 復旧モード：'+(recovery?"有効":"無効")+'</p><p>照合待ちは公開停止・保守・復旧モードで15分経過後に確認してください。復旧時に記事の再投稿は行いません。</p><div class="portal-grid">'+(items||"<p>投稿履歴はありません。</p>")+'</div><p>最新100件を表示します。</p></section>';
}
export async function recoverRankNewsJob(env,session,token,job,h){
 const db=env.DB,clock=h.clock??Date.now;
 if(session?.role!=="admin"||!jobId(job?.id)||!Number.isSafeInteger(job.updated_at)||job.updated_at>clock()-900000||job.state!=="processing"||!h.reconciliationReady(env))throw Error("Recovery unavailable");
 const allowed=()=>db.prepare("SELECT 1 WHERE "+auth).bind(session.id,token).first();
 if(!await allowed())throw Error("Forbidden");
 let state="blocked",reason="interrupted_prepare";
 if(job.candidate_sha!==null){
  if(!sha(job.candidate_sha))throw Error("Invalid candidate");
  const candidate=await h.recoveryGitRead(env,"/git/commits/"+job.candidate_sha);
  if(candidate.sha!==job.candidate_sha||candidate.parents?.length!==1||!sha(candidate.parents[0].sha))throw Error("Invalid ancestry");
  const parent=candidate.parents[0].sha;
  let head=await h.recoveryGitHead(env);
  const compare=()=>h.recoveryGitRead(env,"/compare/"+job.candidate_sha+"..."+head.sha);
  let decision=h.masterRecoveryDecision({state:"ready",commit_sha:job.candidate_sha},await compare(),head.sha,parent);
  if(decision==="retry"){
   if(!await allowed()||!await db.prepare("SELECT 1 FROM liver_rank_news_jobs WHERE id=? AND state='processing' AND updated_at=? AND candidate_sha=?").bind(job.id,job.updated_at,job.candidate_sha).first())throw Error("Authority or job changed");
   head=await h.fenceMasterCandidate(env,job.id,head,"rank achievement NEWS");
   decision=h.masterRecoveryDecision({state:"ready",commit_sha:job.candidate_sha},await compare(),head.sha,parent);
  }
  if(decision==="finish"){state="published";reason=null;}
  else if(decision==="cancel-diverged"){
   const ancestry=await h.recoveryGitRead(env,"/compare/"+parent+"..."+head.sha);
   if(ancestry.behind_by!==0||!["ahead","identical"].includes(ancestry.status)||ancestry.merge_base_commit?.sha!==parent)throw Error("Cannot prove cancellation");
   reason="verified_not_published";
  }else throw Error("Uncertain publication");
  if((await h.recoveryGitHead(env)).sha!==head.sha)throw Error("Head changed");
 }
 const done=await db.prepare("UPDATE liver_rank_news_jobs SET state=?,reason=?,updated_at=? WHERE id=? AND state='processing' AND updated_at=? AND candidate_sha IS ? AND "+auth+" RETURNING id").bind(state,reason,clock(),job.id,job.updated_at,job.candidate_sha,session.id,token).all();
 if(done.results?.length!==1)throw Error("Job or authority changed");
 return state;
}
export async function rankNewsAdminPage(env,session,h,formData=null,token=null){
 const db=env.DB;
 if(session?.role!=="admin"||!await h.systemAdmin(db,session))return h.json({error:"Forbidden"},403);
 if(env.POPPOO_LIVER_RANK_ENABLED!=="true")return h.json({error:"Not found"},404);
 const enabled=h.productionReady(env)&&env.POPPOO_LIVER_RANK_NEWS_ENABLED==="true";
 if(formData){
  const allowed=["id","action","updated_at","confirm","csrf"];
  const keys=["id","action","updated_at","confirm"];
  if([...formData.keys()].some(k=>!allowed.includes(k))||keys.some(k=>formData.getAll(k).length!==1)||formData.getAll("csrf").length>1||formData.get("confirm")!=="yes")return h.json({error:"Invalid form"},400);
  const id=formData.get("id"),action=formData.get("action"),raw=formData.get("updated_at");
  if(!jobId(id)||!/^[0-9]{1,15}$/.test(raw)||!["cancel","recover"].includes(action)||typeof token!=="string")return h.json({error:"Invalid form"},400);
  const updated=Number(raw),now=(h.clock??Date.now)();
  try{
   if(action==="cancel"){
    if(!enabled)return h.json({error:"Unavailable"},403);
    const done=await db.prepare("UPDATE liver_rank_news_jobs SET state='cancelled',reason='cancelled_by_admin',updated_at=? WHERE id=? AND updated_at=? AND state='queued' AND "+auth+" RETURNING id").bind(now,id,updated,session.id,token).all();
    if(done.results?.length!==1)throw Error("Job changed");
   }else{
    const job=await db.prepare("SELECT * FROM liver_rank_news_jobs WHERE id=? AND updated_at=?").bind(id,updated).first();
    await recoverRankNewsJob(env,session,token,job,h);
   }
   return h.redirect(path);
  }catch{return h.json({error:"Job or authority changed; check recovery status"},409);}
 }
 try{
  const {results}=await db.prepare("SELECT id,member_id,state,confirmed_at,updated_at,candidate_sha,reason FROM liver_rank_news_jobs ORDER BY CASE state WHEN 'processing' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END,updated_at DESC,id LIMIT 100").all();
  if(!await h.systemAdmin(db,session))return h.json({error:"Forbidden"},403);
  return h.page("admin","",200,rankNewsAdminContent(results,{enabled,recovery:h.reconciliationReady(env)}),"admin");
 }catch{return h.json({error:"Rank NEWS unavailable"},503);}
}
