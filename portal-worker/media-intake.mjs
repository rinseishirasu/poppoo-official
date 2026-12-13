// MM-C: header-only, test-gated by the Worker. No GitHub writes or approval.
import {MEDIA_POLICY,mediaSha256,putReservedMedia,readReservedMedia} from "./media-storage.mjs";
import {mediaForOwner,mediaForReviewer,transitionMedia} from "./media-requests.mjs";
import {profileSlotKind,profileSlotSnapshot,reserveProfileMedia,reserveProxyProfileMedia} from "./profile-media.mjs";
import {approveMediaHeader,rejectMediaHeader,reconcileMediaPublication,abandonUnpushedJob} from "./media-publication.mjs";
const max=MEDIA_POLICY.kinds.header, bodyMax=max+65536;
const profileSlots=Object.freeze({icon:"プロフィールアイコン",header:"ヘッダー画像",avatar1:"LOOK 01",avatar2:"LOOK 02",avatar3:"LOOK 03"});
const isProfileKind=k=>["icon","header","lookbook"].includes(k);
const slotLabel=s=>Object.hasOwn(profileSlots,s)?profileSlots[s]:"画像";
const labels={reserved:"受付確認中",submitted:"審査待ち",processing:"公開処理中",published:"公開済み",withdrawn:"取り下げ",rejected:"却下",expired:"期限切れ",abandoned:"受付中断"};
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const ownForm=(form,key)=>{const items=form.getAll(key);return items.length===1?items[0]:null};
const formatDate=seconds=>new Date(seconds*1000+9*3600000).toISOString().slice(0,16).replace("T"," ")+" JST";
const hidden=(e,k,v)=>'<input type="hidden" name="'+e(k)+'" value="'+e(v)+'">';
import {mediaCompressionResponse} from "./media-compression.mjs";
async function readBody(request,cap){
 const length=request.headers.get("Content-Length");
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>cap))return null;
 const reader=request.body?.getReader();if(!reader)return new Uint8Array();
 let size=0;const chunks=[];
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>cap){await reader.cancel();return null}chunks.push(value)}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}return bytes;
}
async function parseMutation(request,url,h,upload){
 if(request.headers.get("Origin")!==url.origin||["cross-site","same-site"].includes(request.headers.get("Sec-Fetch-Site")))return h.json({error:"Cross-origin request rejected"},403);
 const type=request.headers.get("Content-Type")||"";
 if(upload?!type.startsWith("multipart/form-data;"):!type.startsWith("application/x-www-form-urlencoded"))return h.json({error:"Invalid request"},400);
 const bytes=await readBody(request,upload?bodyMax:8192);if(bytes===null)return h.json({error:"Request too large"},413);
 let form;try{form=upload?await new Request(request.url,{method:"POST",headers:{"Content-Type":type},body:bytes}).formData():new URLSearchParams(new TextDecoder().decode(bytes))}catch{return h.json({error:"Invalid form"},400)}
 const csrf=h.csrfCookieValue(request),submitted=ownForm(form,"csrf");
 if(!csrf||typeof submitted!=="string"||!/^[a-f0-9]{64}$/.test(submitted)||!await h.equalSecret(csrf,submitted))return h.json({error:"CSRF check failed"},403);
 return form;
}
async function memberPage(env,session,h,selected=""){
 const rows=(await env.DB.prepare("SELECT id,state,size_bytes,expires_at,revision,COALESCE(profile_slot,'header') AS slot FROM media_requests WHERE owner_id=? AND kind IN ('header','icon','lookbook') ORDER BY (state IN ('reserved','submitted','processing')) DESC,created_at DESC,id LIMIT 50").bind(session.id).all()).results;
 const old=(await env.DB.prepare("SELECT slot FROM avatar_requests WHERE account_id=?").bind(session.id).all()).results;
 const active=new Set([...old.map(r=>r.slot),...rows.filter(r=>["reserved","submitted","processing"].includes(r.state)).map(r=>r.slot)]);
 const members=await h.publishedMembers(env),matches=members.filter(m=>m.id===session.member_id&&m.published===true&&m.isRetired!==true);
 const member=matches.length===1?matches[0]:null;
 const available=new Set();
 const gallery=[];
 if(member){
  for(const [slot,label] of Object.entries(profileSlots)){
   let snapshot;
   try{snapshot=profileSlotSnapshot(member,slot)}catch{continue}
   const src=snapshot.paths[slot.startsWith("avatar")?Number(slot.slice(-1))-1:0];
   const pending=active.has(slot);
   if(!pending)available.add(slot);
   const image=src?'<img src="https://rinseishirasu.github.io/poppoo-official/'+h.esc(src)+'" loading="lazy" referrerpolicy="no-referrer" alt="'+h.esc(label)+'">':'<p>未登録</p>';
   const action=pending?'<span class="portal-tag">申請中</span>':'<a data-pf-slot="'+slot+'" href="/media?slot='+slot+'#pf-upload">'+(src?"差し替える":"画像を選ぶ")+'</a>';
   gallery.push('<div class="pf-photo" data-slot="'+slot+'"><strong>'+h.esc(label)+'</strong>'+image+action+'</div>');
  }
 }
 const options=[...available].map(slot=>'<option value="'+slot+'"'+(slot===selected?" selected":"")+'>'+h.esc(slotLabel(slot))+'（最大'+(slot==="icon"?2:5)+'MiB）</option>').join("");
 const items=rows.map(r=>{
  const visible=["submitted","processing"].includes(r.state)&&r.expires_at>Math.floor(Date.now()/1000);
  const preview=visible?'<img loading="lazy" class="avatar-preview" src="/media/image?id='+encodeURIComponent(r.id)+'" alt="提出画像">':"";
  const cancel=r.state==="submitted"?'<details class="pf-withdraw"><summary>申請を取り下げる</summary><form method="post" action="/media/withdraw">'+hidden(h.esc,"id",r.id)+hidden(h.esc,"revision",r.revision)+'<button>取り下げる</button></form></details>':"";
  const retry=available.has(r.slot)&&["rejected","expired","abandoned","withdrawn"].includes(r.state)?'<a class="pf-retry" data-pf-slot="'+r.slot+'" href="/media?slot='+r.slot+'#pf-upload">同じ枠で再申請</a>':"";
  return '<article><span class="portal-tag">'+h.esc(labels[r.state]||r.state)+'</span> <strong>'+h.esc(slotLabel(r.slot))+'</strong><p>'+h.esc(Math.ceil(r.size_bytes/1024))+' KiB</p>'+(visible?'<small>一時保存期限 '+h.esc(formatDate(r.expires_at))+'</small>':"")+preview+cancel+retry+'</article>';
 }).join("");
 const nav='<nav class="sc-nav" aria-label="画像管理の操作"><a href="#pf-upload">画像を提出</a><a href="#pf-history">申請履歴</a><a href="/profile#pf-lookbook">衣装名・説明を編集</a><a href="/profile">プロフィール編集</a></nav>';
 const legacy='<a href="/avatars?legacy=1#pf-legacy">旧申請・審査履歴'+(old.length?"（審査待ち "+old.length+"件）":"")+'</a>';
 const info='<p>PNG・JPEG・WebP、縦横2048px以内。アイコンは2MiB、ヘッダー・LOOKBOOKは5MiBまで。ヘッダー推奨1600×600。</p><details><summary>提出前の確認事項</summary><p>画像選択後、端末内で画像を確認し、必要に応じてサイズとメタデータを調整します。提出画像は非公開で30日間一時保存します。LOOKBOOKは差し替え前の衣装名・説明文を引き継ぎます。</p></details>';
 const upload=options?'<form method="post" action="/media/upload" enctype="multipart/form-data" data-media-intake="true"><label>申請枠<select name="slot" required><option value="">選択してください</option>'+options+'</select></label><label>画像<input type="file" name="image" accept="image/png,image/jpeg,image/webp" required></label><button type="button" data-compress>端末内で画像を圧縮する</button><p data-compress-status role="status"></p><img class="avatar-preview" data-local-preview hidden alt="選択画像のプレビュー"><label><input type="checkbox" name="rights" value="yes" required>掲載許諾・権利・選択した画像枠（LOOKBOOKの説明文引継ぎを含む）を確認しました</label><button>非公開で申請する</button></form>':'<p>現在申請可能な枠がありません。旧申請・公開画像の状態を確認してください。</p>';
 const current='<section><h2>公開中の画像</h2><p>差し替えたい枠を選ぶと、提出フォームに反映されます。</p><div class="pf-pictures">'+gallery.join("")+'</div>'+(gallery.length?"":"<p>表示できる画像枠がありません。</p>")+'<p>'+legacy+'</p></section>';
 const panel='<section class="pf-upload" id="pf-upload"><h2>プロフィール画像申請'+(h.mediaGit?"":"（テスト）")+'</h2><p>'+(h.mediaGit?"運営承認後に公開します。":"現在は公開処理を行いません。")+'</p>'+info+upload+'</section>';
 const history='<section id="pf-history"><h2>申請履歴 <small>最新50件</small></h2><p><a href="/media-center">画像の状態・履歴を検索</a></p><div class="pf-ledger">'+(items||"<p>申請はありません。</p>")+'</div></section>';
 return h.page("avatars","",200,'<div class="pf-work">'+nav+(old.length?'<p class="pf-note">旧申請の審査中は同じ枠に申請できません。'+legacy+'</p>':"")+'<div class="pf-columns pf-media">'+current+panel+'</div>'+history+'</div>');
}
async function reviewerPage(env,h){
 const rows=(await env.DB.prepare("SELECT r.id,r.state,r.size_bytes,r.expires_at,r.revision,COALESCE(r.profile_slot,'header') AS slot,COALESCE(r.profile_member_id,a.member_id) AS member_id,a.member_id AS current_member_id,a.status AS account_status FROM media_requests r LEFT JOIN accounts a ON a.id=r.owner_id WHERE r.kind IN ('header','icon','lookbook') AND r.state IN ('submitted','processing') ORDER BY r.created_at,r.id LIMIT 100").all()).results;
 let registry=null;
 if(h.mediaGit)try{registry=await h.mediaGit.registry()}catch{}
 let proxyForm="";
 if(h.proxyEnabled&&registry){const accounts=(await env.DB.prepare("SELECT id,member_id FROM accounts WHERE role='member' AND status='active' ORDER BY member_id LIMIT 200").all()).results;const choices=accounts.filter(a=>registry.data.some(m=>m.id===a.member_id&&m.published===true&&m.isRetired!==true)).map(a=>'<option value="'+h.esc(a.id)+'">'+h.esc(a.member_id)+'</option>').join("");if(choices)proxyForm='<details><summary>運営による代理申請</summary><form method="post" enctype="multipart/form-data" action="/admin/media/proxy-upload"><label>対象メンバー<select name="owner" required><option value="">選択してください</option>'+choices+'</select></label><label>画像枠<select name="slot" required>'+Object.entries(profileSlots).map(([k,v])=>'<option value="'+k+'">'+h.esc(v)+'</option>').join("")+'</select></label><label>画像<input type="file" name="image" accept="image/png,image/jpeg,image/webp" required></label><label>代理申請理由<textarea name="reason" maxlength="300" required></textarea></label><label><input type="checkbox" name="rights" value="yes" required>本人の依頼・掲載許諾を確認しました</label><button>本人名義の審査待ちに登録</button></form><p>本人が取り下げ可能です。公開は別途既存審査から実施します。</p></details>';}
 const form=(action,fields,label)=>'<form method="post" action="/admin/media/'+action+'">'+Object.entries(fields).map(([k,v])=>hidden(h.esc,k,v)).join("")+'<label><input type="checkbox" name="confirm" value="yes" required>内容・権限・公開範囲を確認しました</label><button>'+h.esc(label)+'</button></form>';
 const items=rows.map(r=>{
  const available=r.state==="submitted"&&r.expires_at>Math.floor(Date.now()/1000)+120;
  const matches=registry?.data?.filter(m=>m.id===r.member_id)||[];
  const canApprove=available&&r.account_status==="active"&&r.member_id===r.current_member_id&&matches.length===1&&matches[0].published===true&&matches[0].isRetired!==true&&/^[a-f0-9]{40}$/.test(registry?.sha||"");
  const buttons=h.mediaGit&&available?(canApprove?form("approve",{id:r.id,revision:r.revision,dataset:registry.sha},"承認して公式サイトへ公開"):"")+form("reject",{id:r.id,revision:r.revision},"却下（非公開）"):"";
  return '<article><strong>'+h.esc(r.member_id||"対象なし")+' / '+h.esc(slotLabel(r.slot))+'</strong><p>'+h.esc(labels[r.state]||r.state)+' / '+h.esc(Math.ceil(r.size_bytes/1024))+' KiB</p><p>'+h.esc(formatDate(r.expires_at))+'</p>'+(r.expires_at>Math.floor(Date.now()/1000)?'<img loading="lazy" class="avatar-preview" src="/admin/media/image?id='+encodeURIComponent(r.id)+'" alt="審査画像">':'<p>保存期限切れ</p>')+buttons+'</article>';
 }).join("");
 let jobs="";
 if(h.mediaGit){
  const result=(await env.DB.prepare("SELECT id,state,member_id,updated_at FROM media_publication_jobs WHERE state IN ('preparing','prepared','pushing') ORDER BY updated_at,id LIMIT 50").all()).results;
  jobs='<h2>公開処理・結果照合</h2>'+ (result.map(j=>'<article><strong>'+h.esc(j.member_id)+'</strong><p>'+h.esc(j.state)+'</p>'+(j.state==="pushing"?form("reconcile",{job:j.id},"公開結果を照合（再送しない）"):form("recover",{job:j.id},"未送信ジョブを解除"))+'</article>').join("")||"<p>確認待ちのジョブはありません。</p>");
 }
 return h.page("reviews","",200,'<p><a href="/admin/reviews">既存審査へ戻る</a></p><h2>プロフィール画像審査'+(h.mediaGit?"":"（テスト）")+'</h2><p>'+(h.mediaGit?"承認すると公開GitHubに反映します。結果不明時は公開結果を照合してください。":"閲覧専用。実公開は無効です。")+'</p>'+(!registry&&h.mediaGit?'<p>公開台帳取得不可。承認停止中です。</p>':"")+proxyForm+(items||"<p>審査待ちはありません。</p>")+jobs);
}
async function proxyUpload(request,env,url,session,h){
 if(!h.proxyEnabled||!h.mediaGit)return h.json({error:"Proxy unavailable"},403);
 if(!await h.limit(env.DB,"media-proxy:"+session.id,10))return h.json({error:"Too many requests"},429);
 const form=await parseMutation(request,url,h,true);if(form instanceof Response)return form;
 const owner=ownForm(form,"owner"),slot=ownForm(form,"slot"),reason=ownForm(form,"reason"),file=ownForm(form,"image"),kind=profileSlotKind(slot);
 if(typeof owner!=="string"||!UUID.test(owner)||!kind||typeof reason!=="string"||!reason.trim()||reason.length>300||ownForm(form,"rights")!=="yes"||!file||typeof file.arrayBuffer!=="function"||file.size<24||file.size>MEDIA_POLICY.kinds[kind])return h.json({error:"Invalid proxy submission"},400);
 const account=await env.DB.prepare("SELECT id,member_id FROM accounts WHERE id=? AND role='member' AND status='active'").bind(owner).first();
 if(!account)return h.json({error:"Member unavailable"},404);
 const matches=(await h.publishedMembers(env)).filter(m=>m.id===account.member_id&&m.published===true&&m.isRetired!==true);
 if(matches.length!==1)return h.json({error:"Profile unavailable"},404);
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=h.imageMime(bytes,MEDIA_POLICY.kinds[kind]);
 if(!mime||mime!==file.type)return h.json({error:"Invalid image"},400);
 try{
 if(!await h.proxySessionValid())return h.json({error:"Forbidden"},403);
 const row=await reserveProxyProfileMedia(env.DB,session.id,owner,matches[0],{slot,mime,size:bytes.length,sha256:await mediaSha256(bytes),reason});
 await putReservedMedia(env.MEDIA_KV,row,bytes);
 if(!await h.proxySessionValid())return h.json({error:"Submission needs reconciliation"},503);
 const next=await transitionMedia(env.DB,{id:row.id,revision:row.revision,from:"reserved",to:"submitted",actor:session.id});
 return next?h.redirect("/admin/media"):h.json({error:"Submission needs reconciliation"},503);
 }catch{return h.json({error:"Proxy submission unavailable or limit reached"},409);}
}
function publicationNotice(h,result){
 const uncertain=result.status==="uncertain";
 const messages={"uncertain":"公開結果を確認できませんでした。公開ジョブは保持されています。再申請・再承認せず、審査画面の「公開結果を照合」を利用してください。","preparation-failed":"公開準備を完了できませんでした。審査画面で最新の状態を確認してください。","conflict":"申請状態が変更されています。審査画面を開き直してください。","unavailable":"保管画像を取得できませんでした。運営にご確認ください。","invalid-image":"画像の安全性検査に合格しませんでした。","not-reconcilable":"照合可能な公開ジョブではありません。"};
 return h.page("reviews","",result.status==="unavailable"?503:409,'<h2>'+ (uncertain?"公開結果の確認待ち":"公開処理のお知らせ")+'</h2><p>'+h.esc(messages[result.status]||"公開処理を完了できませんでした。")+'</p>'+(result.jobId?'<p>ジョブID：<code>'+h.esc(result.jobId)+'</code></p>':"")+(result.reason?'<p>診断コード：<code>'+h.esc(result.reason)+'</code></p>':"")+'<p><a href="/admin/media">プロフィール画像審査に戻る</a></p>');
}
async function adminMutation(request,env,url,session,h){
 if(!h.mediaGit)return h.json({error:"Not found"},404);
 if(!await h.limit(env.DB,"media-review:"+session.id,10))return h.json({error:"Too many requests"},429);
 const form=await parseMutation(request,url,h,false);
 if(form instanceof Response)return form;
 if(ownForm(form,"confirm")!=="yes")return h.json({error:"Confirmation required"},400);
 const p=url.pathname;
 if(p==="/admin/media/reconcile"||p==="/admin/media/recover"){
  const job=ownForm(form,"job");
  if(typeof job!=="string"||!UUID.test(job))return h.json({error:"Invalid job"},400);
  if(p.endsWith("/recover"))return await abandonUnpushedJob(env.DB,session.id,job)?h.redirect("/admin/media"):h.json({error:"Job cannot be reset"},409);
  const result=await reconcileMediaPublication(env.DB,h.mediaGit,session.id,job);
  return result.status==="published"?h.redirect("/admin/media"):publicationNotice(h,result);
 }
 const id=ownForm(form,"id"),rev=ownForm(form,"revision");
 if(typeof id!=="string"||!UUID.test(id)||typeof rev!=="string"||!/^[1-9]\d{0,8}$/.test(rev))return h.json({error:"Invalid request"},400);
 if(p==="/admin/media/reject")return await rejectMediaHeader(env.DB,session.id,id,Number(rev),true)?h.redirect("/admin/media"):h.json({error:"Submission changed"},409);
 const datasetSha=ownForm(form,"dataset");
 if(typeof datasetSha!=="string"||!/^[a-f0-9]{40}$/.test(datasetSha))return h.json({error:"Invalid registry revision"},400);
 const result=await approveMediaHeader({db:env.DB,kv:env.MEDIA_KV,git:h.mediaGit,imageMime:h.imageMime,actor:session.id,id,revision:Number(rev),datasetSha,confirmed:true});
 if(result.status==="published")return h.redirect("/admin/media");
 return publicationNotice(h,result);
}
export async function handleMediaIntake(request,env,url,session,h){
 const p=url.pathname,admin=p.startsWith("/admin/");
 // Defense in depth. Worker must derive session from current authenticated request.
 if(!session||session.role!==(admin?"admin":"member"))return h.json({error:"Forbidden"},403);
 if(request.method==="GET"){
  if(p==="/media")return memberPage(env,session,h,url.searchParams.get("slot"));
  if(p==="/admin/media")return reviewerPage(env,h);
  if(p==="/media/compress.js")return mediaCompressionResponse(h.imageMime);
  if(p==="/media/image"||p==="/admin/media/image"){
   const id=url.searchParams.get("id");
   if(!UUID.test(id||""))return h.json({error:"Not found"},404);
   if(!await h.limit(env.DB,"media-preview:"+session.id,120))return h.json({error:"Too many requests"},429);
   const lookup=admin?mediaForReviewer:mediaForOwner,row=await lookup(env.DB,session.id,id);
   if(!row||!isProfileKind(row.kind)||!["submitted","processing"].includes(row.state))return h.json({error:"Not found"},404);
   const bytes=await readReservedMedia(env.MEDIA_KV,row);
   if(!bytes)return h.json({error:"Image not available yet"},503);
   const current=await lookup(env.DB,session.id,id);
   if(!current||current.revision!==row.revision||current.state!==row.state)return h.json({error:"Not found"},404);
   return new Response(bytes,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Cross-Origin-Resource-Policy":"same-origin","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"}});
  }
 }
 if(admin&&request.method==="POST"&&p==="/admin/media/proxy-upload")return proxyUpload(request,env,url,session,h);
 if(admin&&request.method==="POST"&&["/admin/media/approve","/admin/media/reject","/admin/media/reconcile","/admin/media/recover"].includes(p))return adminMutation(request,env,url,session,h);
 if(request.method!=="POST"||!["/media/upload","/media/withdraw"].includes(p)||admin)return h.json({error:"Not found"},404);
 if(!await h.limit(env.DB,"media-mutation:"+session.id,10))return h.json({error:"Too many requests"},429);
 const upload=p==="/media/upload",form=await parseMutation(request,url,h,upload);
 if(form instanceof Response)return form;
 if(!upload){
  const id=ownForm(form,"id"),rev=ownForm(form,"revision");
  if(typeof id!=="string"||!UUID.test(id)||typeof rev!=="string"||!/^[1-9]\d{0,8}$/.test(rev))return h.json({error:"Invalid request"},400);
  const row=await mediaForOwner(env.DB,session.id,id);
  if(!row||!isProfileKind(row.kind)||row.state!=="submitted"||row.revision!==Number(rev))return h.json({error:"Submission changed"},409);
  return await transitionMedia(env.DB,{id,revision:row.revision,from:"submitted",to:"withdrawn",actor:session.id})?h.redirect("/media"):h.json({error:"Submission changed"},409);
 }
 if(ownForm(form,"rights")!=="yes")return h.json({error:"Rights confirmation required"},400);
 const slot=ownForm(form,"slot"),kind=profileSlotKind(slot);
 if(!kind)return h.json({error:"Invalid profile slot"},400);
 const slotMax=MEDIA_POLICY.kinds[kind],file=ownForm(form,"image");
 if(!file||typeof file.arrayBuffer!=="function"||file.size<24||file.size>slotMax)return h.json({error:"Invalid image size"},400);
 const matches=(await h.publishedMembers(env)).filter(m=>m.id===session.member_id&&m.published===true&&m.isRetired!==true),member=matches.length===1?matches[0]:null;
 if(!member)return h.json({error:"Profile unavailable"},404);
 try{profileSlotSnapshot(member,slot)}catch{return h.json({error:"Profile slot unavailable or legacy images need review"},409)}
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=h.imageMime(bytes,slotMax);
 if(!mime||file.type!==mime)return h.json({error:"Unsupported image structure, dimensions or metadata",message:"画像の形式・寸法・メタデータが受付条件に合いません。画像申請画面で再選択し、端末内での調整後に申請してください。",maxDimension:2048,maxBytes:slotMax},400);
 const sha256=await mediaSha256(bytes);
 let row;try{row=await reserveProfileMedia(env.DB,session.id,member,{slot,mime,size:bytes.byteLength,sha256})}catch(e){
  if(/MEDIA_(?:ACTIVE_REQUEST_EXISTS|MEMBER_LIMIT|STORAGE_LIMIT|FORBIDDEN|LEGACY_SLOT_PENDING|PROFILE_TARGET_REQUIRED)|UNIQUE constraint/.test(String(e?.message)))return h.json({error:"Submission unavailable or limit reached"},409);
  throw e;
 }
 // New UUID per reservation. On uncertain put/transition failure retain reservation;
 // recovery and cleanup belong to MM-D. Never delete an uncertain live object.
 await putReservedMedia(env.MEDIA_KV,row,bytes);
 const next=await transitionMedia(env.DB,{id:row.id,revision:row.revision,from:"reserved",to:"submitted",actor:session.id});
 if(!next)return h.json({error:"Submission needs reconciliation"},503);
 return h.redirect("/media");
}
