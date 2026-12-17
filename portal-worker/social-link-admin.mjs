import {socialRecoveryAction,recoverSocialJob} from "./social-link-recovery.mjs";
// System-admin-only SNS control panel. No Buffer mutation from HTTP routes.
import {socialSchemaReady} from "./social-link-store.mjs";
import {socialBudgetReady,SOCIAL_BUDGET} from "./social-link-budget.mjs";
import {socialTemplatesReady,readSocialTemplate,listSocialTemplateHistory,renderSocialTemplate,validateSocialTemplate} from "./social-link-templates.mjs";
import {verifiedSocialSnapshot,socialRunAllowed} from "./social-link-publication.mjs";
const path="/admin/social-link";
const auth="EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id JOIN sessions s ON s.account_id=a.id WHERE p.account_id=? AND p.level='system' AND a.role='admin' AND a.status='active' AND s.token_hash=? AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour'))";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hidden=(k,v)=>'<input type="hidden" name="'+esc(k)+'" value="'+esc(v)+'">';
const stamp=v=>Number.isSafeInteger(v)?new Date(v*1000).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",hour12:false})+" JST":"未設定";
const kinds=["news","member"],kindLabel={news:"お知らせ",member:"新規メンバー"};
const labels={baseline:"既存情報・対象外",queued:"投稿待ち",sending:"送信処理中",accepted:"Buffer受付済み",published:"X投稿確認済み",uncertain:"送信結果不明",rejected:"受付拒否",cancelled:"取消済み"};
const config=env=>["SOCIAL_BUFFER_API_KEY","SOCIAL_BUFFER_CHANNEL_ID","SOCIAL_BUFFER_SERVICE_ID"].every(k=>typeof env[k]==="string"&&/^[^\x00-\x20\x7f]{1,256}$/.test(env[k]));
const confirm='<label><input type="checkbox" name="confirm" value="yes" required>対象・操作内容を確認しました</label>';
const form=(action,fields,button)=>'<form method="post" action="'+path+'">'+hidden("action",action)+fields+confirm+'<button>'+esc(button)+'</button></form>';
const sample=kind=>({kind,id:"preview-only",title:kind==="news"?"公式サイトからのお知らせ":"サンプルメンバー"});
export function socialAdminContent({control,configured=false,enabled=false,canEdit=false,canEnable=false,counts=[],jobs=[],templates=[],usage={},preview=null,now=0}){
 const controls=control?(control.enabled?form("pause",hidden("revision",control.revision),"自動投稿を停止"):canEnable?form("resume",hidden("revision",control.revision),"自動投稿を再開"):""):(canEnable?form("activate","","現在の公開情報を除外して運用開始"):"");
 const cards=templates.map(t=>{
  const draft=preview?.kind===t.kind?preview.template:t.template,p=renderSocialTemplate(sample(t.kind),draft);
  const fields=hidden("kind",t.kind)+hidden("revision",t.revision)+'<label>テンプレート<textarea name="template" rows="6" maxlength="500" required>'+esc(draft)+'</textarea></label>';
  const editor=canEdit?'<form method="post" action="'+path+'">'+fields+confirm+'<button name="action" value="preview">プレビュー（保存しない）</button><button name="action" value="save_template">保存</button></form>':'<pre>'+esc(t.template)+'</pre>';
  return '<article class="portal-tile"><h3>'+esc(kindLabel[t.kind])+' / Rev. '+esc(t.revision)+'</h3>'+editor+'<p>利用可能：{{title}} と {{url}}（URLは独立行）</p><h4>投稿プレビュー（サンプル・送信なし）</h4><pre>'+esc(p.text)+'</pre><p>保守的文字数上限：'+p.weightedUpperBound+' / 280</p><details><summary>変更履歴（最新50件）</summary>'+((t.history||[]).map(x=>'<p>Rev. '+esc(x.revision)+' / '+esc(stamp(x.saved_at))+'</p><pre>'+esc(x.template)+'</pre>').join("")||"<p>変更なし</p>")+'</details></article>';
 }).join("");
 const list=jobs.map(j=>{const action=canEdit?socialRecoveryAction(j,control?.enabled===0,now):null;const recovery=action?form(action,hidden("kind",j.source_kind)+hidden("id",j.source_id)+hidden("revision",j.revision),action==="cancel_job"?"投稿待ちを取り消す":"Buffer・Xを確認して追跡終了（再送なし）"):"";return '<article class="portal-tile"><h3>'+esc(kindLabel[j.source_kind])+' / '+esc(j.state==="cancelled"&&j.reason==="operator_cancelled"?"管理者による追跡終了（投稿有無は別途確認）":labels[j.state]||"不明")+'</h3><p>ID：'+esc(j.source_id)+' / Rev. '+esc(j.revision)+'</p><p>テンプレート版：'+esc(j.template_revision)+' / '+esc(stamp(j.updated_at))+'</p><pre>'+esc(j.post_text||"")+'</pre>'+(j.reason?'<p>理由：'+esc(j.reason)+'</p>':"")+(j.provider_id?'<p>Buffer ID：'+esc(j.provider_id)+'</p>':"")+recovery+'</article>';}).join("");
 return '<div class="rb-staff-home rb-support-work"><p><a href="/admin">ADMIN CENTER</a></p><div class="portal-hero"><small>WEBSITE &amp; CMS / SOCIAL LINK</small><h2>SNS連携管理</h2><p>公式Xへの投稿状態・テンプレート・API使用状況</p></div><nav class="rb-manager-detail-actions"><a href="#social-state">連携設定</a><a href="#social-templates">テンプレート</a><a href="#social-jobs">投稿履歴</a></nav><section class="rb-staff-panel" id="social-state"><h3>連携設定</h3><p>接続情報：'+(configured?"設定済み（疎通未確認）":"未設定")+' / 自動投稿：'+(enabled?"有効":"停止中")+'</p><p>開始基準：'+esc(stamp(control?.initialized_at))+'</p><p>停止は新規送信を抑止します。すでに送信された投稿は取り消しません。</p>'+(canEdit?controls:"")+'<h4>ローカルAPI利用枠（他の連携は含まない）</h4><p>15分 '+esc(usage.quarterHour??0)+' / '+SOCIAL_BUDGET.quarterHour+'、24時間 '+esc(usage.day??0)+' / '+SOCIAL_BUDGET.day+'、30日 '+esc(usage.month??0)+' / '+SOCIAL_BUDGET.month+'</p></section><section class="rb-staff-panel" id="social-templates"><h3>投稿テンプレート</h3>'+cards+'</section><section class="rb-staff-panel" id="social-jobs"><h3>投稿履歴（最新100件）</h3><p>'+counts.map(c=>esc(labels[c.state]||"不明")+'：'+esc(c.n)).join(" / ")+'</p><p>送信結果不明は自動再送しません。自動投稿を停止し、15分以上経過後にBufferとXの双方を確認して追跡終了できます。追跡終了は未投稿の証明ではありません。元のIDは再登録されません。受付済みの長期未確認投稿はBufferで確認してください。</p>'+(list||"<p>投稿履歴はありません。</p>")+'</section></div>';
}
export async function socialAdminPage(env,session,h,formData=null,token=null){
 const db=env.DB,clock=h.clock??(()=>Math.floor(Date.now()/1000));
 if(session?.role!=="admin"||!await h.systemAdmin(db,session))return h.json({error:"Forbidden"},403);
 if(!await socialSchemaReady(db)||!await socialBudgetReady(db)||!await socialTemplatesReady(db))return h.json({error:"Social schema unavailable"},503);
 const edit=h.productionReady(env),canEnable=edit&&config(env)&&socialRunAllowed(env,h);
 const authorized=()=>db.prepare("SELECT 1 WHERE "+auth).bind(session.id,token).first();
 let preview=null;
 if(formData){
  if(!edit||typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token)||!await authorized())return h.json({error:"Forbidden"},403);
  const action=formData.get("action");
  const fields={preview:["kind","revision","template"],save_template:["kind","revision","template"],activate:[],pause:["revision"],resume:["revision"],cancel_job:["kind","id","revision"],close_uncertain:["kind","id","revision"]};
  if(!Object.hasOwn(fields,action))return h.json({error:"Invalid action"},400);
  const required=["action","confirm",...fields[action]],allowed=[...required,"csrf"];
  if([...formData.keys()].some(k=>!allowed.includes(k))||required.some(k=>formData.getAll(k).length!==1)||formData.getAll("csrf").length>1||formData.get("confirm")!=="yes")return h.json({error:"Invalid form"},400);
  const raw=formData.get("revision"),revision=raw===null?null:/^(0|[1-9]\d{0,8})$/.test(raw)?Number(raw):null;
  if(fields[action].includes("revision")&&revision===null)return h.json({error:"Invalid revision"},400);
  const now=clock();
  try{
   if(action==="preview"||action==="save_template"){
    const kind=formData.get("kind"),template=formData.get("template").replace(/\r\n/g,"\n");
    validateSocialTemplate(kind,template);
    if(action==="preview"){preview={kind,template};}
    else{
     const r=await db.prepare("INSERT INTO social_link_templates(kind,revision,template,saved_at,actor_id) SELECT ?,?,?,?,? WHERE COALESCE((SELECT MAX(revision) FROM social_link_templates WHERE kind=?),0)=? AND "+auth+" ON CONFLICT(kind,revision) DO NOTHING RETURNING revision").bind(kind,revision+1,template,now,session.id,kind,revision,session.id,token).all();
     if(r.results?.length!==1)return h.json({error:"Template or authority changed"},409);
     return h.redirect(path);
    }
   }else if(action==="cancel_job"||action==="close_uncertain"){
    const ok=await recoverSocialJob(db,{kind:formData.get("kind"),id:formData.get("id"),revision,action,actorId:session.id,token,now});
    return ok?h.redirect(path):h.json({error:"Job or authority changed; pause and verify first"},409);
   }else if(action==="activate"){
    if(!canEnable)return h.json({error:"Unavailable"},403);
    const snapshot=await verifiedSocialSnapshot(env,h);
    if(snapshot.records.length>1000||!await authorized()||!socialRunAllowed(env,h))return h.json({error:"Unavailable"},409);
    // CHECK(singleton=1) makes revoked authority abort the entire atomic batch.
    const statements=[db.prepare("INSERT INTO social_link_control(singleton,baseline_sha,initialized_at,enabled) VALUES(CASE WHEN "+auth+" THEN 1 ELSE 0 END,?,?,1)").bind(session.id,token,snapshot.sha,now)];
    for(const r of snapshot.records)statements.push(db.prepare("INSERT INTO social_link_jobs(source_kind,source_id,state,source_sha,created_at,updated_at) VALUES(?,?,'baseline',?,?,?)").bind(r.kind,r.id,snapshot.sha,now,now));
    await db.batch(statements);return h.redirect(path);
   }else{
    if(action==="resume"&&!canEnable)return h.json({error:"Unavailable"},403);
    const next=action==="resume"?1:0;
    const r=await db.prepare("UPDATE social_link_control SET enabled=?,revision=revision+1 WHERE singleton=1 AND revision=? AND enabled=? AND "+auth+(next?" AND NOT EXISTS(SELECT 1 FROM social_link_jobs WHERE state IN ('sending','uncertain'))":"")+" RETURNING revision").bind(next,revision,1-next,session.id,token).all();
    if(r.results?.length!==1)return h.json({error:"Control or authority changed"},409);
    return h.redirect(path);
   }
  }catch{return h.json({error:"Social operation unavailable or invalid"},409);}
 }
 try{
  const control=await db.prepare("SELECT * FROM social_link_control WHERE singleton=1").first();
  const counts=(await db.prepare("SELECT state,COUNT(*) AS n FROM social_link_jobs GROUP BY state").all()).results;
  const jobs=(await db.prepare("SELECT * FROM social_link_jobs WHERE state<>'baseline' ORDER BY CASE state WHEN 'uncertain' THEN 0 WHEN 'sending' THEN 1 WHEN 'queued' THEN 2 ELSE 3 END,updated_at DESC,source_kind,source_id LIMIT 100").all()).results;
  const templates=await Promise.all(kinds.map(async k=>({...await readSocialTemplate(db,k),history:await listSocialTemplateHistory(db,k)})));
  const now=clock(),usage=await db.prepare("SELECT COUNT(CASE WHEN reserved_at>? THEN 1 END) AS quarterHour,COUNT(CASE WHEN reserved_at>? THEN 1 END) AS day,COUNT(CASE WHEN reserved_at>? THEN 1 END) AS month FROM social_link_api_permits").bind(now-900,now-86400,now-2592000).first();
  if(!await h.systemAdmin(db,session))return h.json({error:"Forbidden"},403);
  return h.page("admin","",200,socialAdminContent({control,configured:config(env),enabled:!!control?.enabled&&canEnable,canEdit:edit,canEnable,counts,jobs,templates,usage,preview,now}),"admin");
 }catch{return h.json({error:"Social admin unavailable"},503);}
}
