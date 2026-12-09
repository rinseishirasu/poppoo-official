// MM-C: header-only, test-gated by the Worker. No GitHub writes or approval.
import {MEDIA_POLICY,mediaSha256,putReservedMedia,readReservedMedia} from "./media-storage.mjs";
import {reserveMedia,mediaForOwner,mediaForReviewer,transitionMedia} from "./media-requests.mjs";
const max=MEDIA_POLICY.kinds.header, bodyMax=max+65536;
const labels={reserved:"受付確認中",submitted:"審査待ち",processing:"公開処理中",published:"公開済み",withdrawn:"取り下げ",rejected:"却下",expired:"期限切れ",abandoned:"受付中断"};
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const ownForm=(form,key)=>{const items=form.getAll(key);return items.length===1?items[0]:null};
const formatDate=seconds=>new Date(seconds*1000+9*3600000).toISOString().slice(0,16).replace("T"," ")+" JST";
const hidden=(e,k,v)=>'<input type="hidden" name="'+e(k)+'" value="'+e(v)+'">';
const js=String.raw`(()=>{
 const form=document.querySelector('[data-media-intake]');if(!form)return;
 const input=form.querySelector('[name=image]'),compress=form.querySelector('[data-compress]'),status=form.querySelector('[data-compress-status]'),preview=form.querySelector('[data-local-preview]');
 let currentUrl="",busy=false,version=0;
 const clear=()=>{if(currentUrl)URL.revokeObjectURL(currentUrl);currentUrl="";preview.hidden=true;preview.removeAttribute("src")};
 function show(file){clear();if(!file||!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>20*1048576)return;currentUrl=URL.createObjectURL(file);preview.src=currentUrl;preview.hidden=false}
 input.addEventListener("change",()=>{version++;show(input.files[0]);status.textContent=input.files[0]?"選択中："+Math.ceil(input.files[0].size/1024)+" KiB":""});
 compress.addEventListener("click",async()=>{const file=input.files[0],v=version;if(!file||busy)return;if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>20*1048576){status.textContent="20MiB以下のPNG/JPG/WebPを選択してください。";return}busy=true;compress.disabled=true;let bitmap;
 try{bitmap=await createImageBitmap(file);if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>32000000)throw Error("画像が大きすぎます");const scale=Math.min(1,2048/bitmap.width,2048/bitmap.height,Math.sqrt(4194304/(bitmap.width*bitmap.height)));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.floor(bitmap.width*scale));canvas.height=Math.max(1,Math.floor(bitmap.height*scale));canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);const blob=await new Promise(r=>canvas.toBlob(r,"image/webp",.88));if(!blob||blob.type!=="image/webp"||blob.size>5*1048576)throw Error("圧縮できません");if(version!==v)return;const dt=new DataTransfer();dt.items.add(new File([blob],"header.webp",{type:blob.type}));input.files=dt.files;show(input.files[0]);status.textContent="圧縮済み："+Math.ceil(blob.size/1024)+" KiB。プレビューを確認してください。"}catch{status.textContent="圧縮できませんでした。端末で静止画に書き出して再選択してください。"}finally{bitmap?.close();busy=false;compress.disabled=false}});
 form.addEventListener("submit",e=>{if(busy||!input.files[0]||input.files[0].size>5*1048576){e.preventDefault();status.textContent="圧縮処理の終了を待ち、5MiB以下の画像を選択してください。"}});
 window.addEventListener("pagehide",clear);
})();`;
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
async function memberPage(env,session,h){
 const rows=(await env.DB.prepare("SELECT id,state,size_bytes,expires_at,revision FROM media_requests WHERE owner_id=? AND kind='header' ORDER BY created_at DESC,id LIMIT 30").bind(session.id).all()).results;
 const active=rows.some(r=>["reserved","submitted","processing"].includes(r.state));
 const items=rows.map(r=>'<article><strong>'+h.esc(labels[r.state]||r.state)+'</strong><p>'+h.esc(Math.ceil(r.size_bytes/1024))+' KiB / '+h.esc(formatDate(r.expires_at))+'</p>'+((r.state==="submitted"||r.state==="processing")&&r.expires_at>Math.floor(Date.now()/1000)?'<img loading="lazy" class="avatar-preview" src="/media/image?id='+encodeURIComponent(r.id)+'" alt="提出したヘッダー画像">':"")+(r.state==="submitted"?'<form method="post" action="/media/withdraw">'+hidden(h.esc,"id",r.id)+hidden(h.esc,"revision",r.revision)+'<button>取り下げる</button></form>':"")+'</article>').join("");
 return h.page("avatars","",200,'<p><a href="/avatars">既存画像管理へ戻る</a></p><h2>ヘッダー画像申請（テスト）</h2><p class="portal-notice">非公開KVへ一時保存。PNG/JPG/WebP・5MiB以下、縦横2048px以内。推奨1600×600。30日間保管します。現在は公開処理を行いません。</p>'+(active?'<p>受付済みの申請があります。取り下げるか審査終了後に再申請してください。</p>':'<form method="post" action="/media/upload" enctype="multipart/form-data" data-media-intake="true"><label>ヘッダー画像<input type="file" name="image" accept="image/png,image/jpeg,image/webp" required></label><button type="button" data-compress>端末内で画像を圧縮する</button><p data-compress-status role="status"></p><img class="avatar-preview" data-local-preview hidden alt="選択画像のプレビュー"><label><input type="checkbox" name="rights" value="yes" required>掲載許諾・権利を確認しました</label><button>非公開で申請する</button></form>')+'<h2>申請履歴</h2>'+(items||"<p>申請はありません。</p>"));
}
async function reviewerPage(env,h){
 const rows=(await env.DB.prepare("SELECT r.id,r.state,r.size_bytes,r.expires_at,a.member_id FROM media_requests r JOIN accounts a ON a.id=r.owner_id WHERE r.kind='header' AND r.state IN ('submitted','processing') ORDER BY r.created_at,r.id LIMIT 100").all()).results;
 const items=rows.map(r=>'<article><strong>'+h.esc(r.member_id||"対象なし")+'</strong><p>'+h.esc(labels[r.state]||r.state)+' / '+h.esc(Math.ceil(r.size_bytes/1024))+' KiB</p><p>'+h.esc(formatDate(r.expires_at))+'</p>'+(r.expires_at>Math.floor(Date.now()/1000)?'<img loading="lazy" class="avatar-preview" src="/admin/media/image?id='+encodeURIComponent(r.id)+'" alt="審査画像">':'<p>保存期限切れ</p>')+'</article>').join("");
 return h.page("reviews","",200,'<p><a href="/admin/reviews">既存審査へ戻る</a></p><h2>ヘッダー画像審査（テスト）</h2><p>閲覧専用。公開承認・差し戻し・削除処理は後続工程で有効化します。</p>'+(items||"<p>審査待ちはありません。</p>"));
}
export async function handleMediaIntake(request,env,url,session,h){
 const p=url.pathname,admin=p.startsWith("/admin/");
 // Defense in depth. Worker must derive session from current authenticated request.
 if(!session||session.role!==(admin?"admin":"member"))return h.json({error:"Forbidden"},403);
 if(request.method==="GET"){
  if(p==="/media")return memberPage(env,session,h);
  if(p==="/admin/media")return reviewerPage(env,h);
  if(p==="/media/compress.js")return new Response(js,{headers:{"Content-Type":"text/javascript; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
  if(p==="/media/image"||p==="/admin/media/image"){
   const id=url.searchParams.get("id");
   if(!UUID.test(id||""))return h.json({error:"Not found"},404);
   if(!await h.limit(env.DB,"media-preview:"+session.id,120))return h.json({error:"Too many requests"},429);
   const lookup=admin?mediaForReviewer:mediaForOwner,row=await lookup(env.DB,session.id,id);
   if(!row||row.kind!=="header"||!["submitted","processing"].includes(row.state))return h.json({error:"Not found"},404);
   const bytes=await readReservedMedia(env.MEDIA_KV,row);
   if(!bytes)return h.json({error:"Image not available yet"},503);
   const current=await lookup(env.DB,session.id,id);
   if(!current||current.revision!==row.revision||current.state!==row.state)return h.json({error:"Not found"},404);
   return new Response(bytes,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Cross-Origin-Resource-Policy":"same-origin","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"}});
  }
 }
 if(request.method!=="POST"||!["/media/upload","/media/withdraw"].includes(p)||admin)return h.json({error:"Not found"},404);
 if(!await h.limit(env.DB,"media-mutation:"+session.id,10))return h.json({error:"Too many requests"},429);
 const upload=p==="/media/upload",form=await parseMutation(request,url,h,upload);
 if(form instanceof Response)return form;
 if(!upload){
  const id=ownForm(form,"id"),rev=ownForm(form,"revision");
  if(typeof id!=="string"||!UUID.test(id)||typeof rev!=="string"||!/^[1-9]\d{0,8}$/.test(rev))return h.json({error:"Invalid request"},400);
  const row=await mediaForOwner(env.DB,session.id,id);
  if(!row||row.kind!=="header"||row.state!=="submitted"||row.revision!==Number(rev))return h.json({error:"Submission changed"},409);
  return await transitionMedia(env.DB,{id,revision:row.revision,from:"submitted",to:"withdrawn",actor:session.id})?h.redirect("/media"):h.json({error:"Submission changed"},409);
 }
 if(ownForm(form,"rights")!=="yes")return h.json({error:"Rights confirmation required"},400);
 const file=ownForm(form,"image");
 if(!file||typeof file.arrayBuffer!=="function"||file.size<24||file.size>max)return h.json({error:"Invalid image size"},400);
 const member=(await h.publishedMembers(env)).find(m=>m.id===session.member_id&&m.published===true&&m.isRetired!==true);
 if(!member)return h.json({error:"Profile unavailable"},404);
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=h.imageMime(bytes,max);
 if(!mime||file.type!==mime)return h.json({error:"Unsupported image structure, dimensions or metadata"},400);
 const sha256=await mediaSha256(bytes);
 let row;try{row=await reserveMedia(env.DB,session.id,{kind:"header",mime,size:bytes.byteLength,sha256})}catch(e){
  if(/MEDIA_(?:ACTIVE_REQUEST_EXISTS|MEMBER_LIMIT|STORAGE_LIMIT|FORBIDDEN)/.test(String(e?.message)))return h.json({error:"Submission unavailable or limit reached"},409);
  throw e;
 }
 // New UUID per reservation. On uncertain put/transition failure retain reservation;
 // recovery and cleanup belong to MM-D. Never delete an uncertain live object.
 await putReservedMedia(env.MEDIA_KV,row,bytes);
 const next=await transitionMedia(env.DB,{id:row.id,revision:row.revision,from:"reserved",to:"submitted",actor:session.id});
 if(!next)return h.json({error:"Submission needs reconciliation"},503);
 return h.redirect("/media");
}
