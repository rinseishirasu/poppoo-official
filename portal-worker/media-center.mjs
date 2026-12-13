// MM-E5a: read-only metadata hub. All byte access and mutations remain in
// the original domain routes. Member scope is the target account, not uploader.
const kinds={icon:"アイコン",header:"ヘッダー",lookbook:"LOOKBOOK",event:"参加イベント", "event-master":"イベントマスター",badge:"バッジ",resource:"公式素材",project:"企画",content:"作品",banner:"CMS画像"};
const states={reserved:"保存確認中",submitted:"提出済み",processing:"公開処理中",published:"公開確定",withdrawn:"取り下げ",rejected:"却下・不要",expired:"期限切れ",abandoned:"中断",ready:"保存済み",retired:"削除待ち",released:"容量解放済み"};
const allowedId=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const mib=n=>(Number(n)/1048576).toFixed(2)+" MiB";
const pageSize=30;
const tempSelect="SELECT 'temporary' AS storage,r.id,r.kind,r.state,r.size_bytes,r.updated_at,r.expires_at,r.released_at,r.owner_id,COALESCE(b.event_id,r.profile_member_id,'') AS target,COALESCE(r.profile_slot,'') AS slot,COALESCE(c.folder,'') AS folder FROM media_requests r LEFT JOIN event_image_bindings b ON b.object_id=r.id AND b.storage='temporary' LEFT JOIN cms_media_bindings c ON c.request_id=r.id";
const privateSelect="SELECT 'private' AS storage,o.id,o.kind,o.state,o.size_bytes,o.updated_at,NULL AS expires_at,o.released_at,o.owner_id,o.target_id AS target,'' AS slot,'' AS folder FROM private_media_objects o LEFT JOIN event_image_bindings b ON b.object_id=o.id AND b.storage='private'";
function scope(session){
 if(session?.role==="admin")return {sql:tempSelect+" UNION ALL "+privateSelect,args:[]};
 if(session?.role!=="member"||typeof session.id!=="string")throw Error("MEDIA_CENTER_FORBIDDEN");
 return {sql:tempSelect+" WHERE (r.kind IN ('icon','header','lookbook') AND r.owner_id=? AND (r.profile_member_id IS NULL OR r.profile_member_id=?)) OR (r.kind='event' AND b.account_id=?) UNION ALL "+privateSelect+" WHERE o.kind='event' AND b.account_id=?",args:[session.id,session.member_id||"",session.id,session.id]};
}
export function parseMediaCenterQuery(url){
 const p=url.searchParams,storage=p.get("storage")||"all",kind=p.get("kind")||"all",state=p.get("state")||"all",offset=p.get("offset")||"0",q=(p.get("q")||"").trim(),history=p.get("history");
 if(!["all","temporary","private"].includes(storage)||kind!=="all"&&!Object.hasOwn(kinds,kind)||state!=="all"&&!Object.hasOwn(states,state)||!/^\d{1,4}$/.test(offset)||Number(offset)>3000||q.length>100||/[\x00-\x1f\x7f]/.test(q)||history!==null&&(!allowedId(history)||storage==="all"))return null;
 for(const key of ["storage","kind","state","offset","q","history"])if(p.getAll(key).length>1)return null;
 return {storage,kind,state,offset:Number(offset),q,history};
}
export async function mediaCenterSnapshot(db,session,query){
 const current=await db.prepare("SELECT id,role,member_id FROM accounts WHERE id=? AND role=? AND status='active'").bind(session.id,session.role).first();
 if(!current||session.role==="member"&&current.member_id!==session.member_id)throw Error("MEDIA_CENTER_FORBIDDEN");
 const scoped=scope(session),admin=session.role==="admin",parts=[],args=[...scoped.args];
 for(const key of ["storage","kind","state"])if(query[key]!=="all"){parts.push(key+"=?");args.push(query[key]);}
 if(query.q){parts.push("(instr(lower(id),lower(?))>0 OR instr(lower(target),lower(?))>0"+(admin?" OR instr(lower(owner_id),lower(?))>0":"")+")");args.push(query.q,query.q,...(admin?[query.q]:[]));}
 if(query.history){parts.push("id=?");args.push(query.history);}
 const result=await db.prepare("SELECT * FROM ("+scoped.sql+")"+(parts.length?" WHERE "+parts.join(" AND "):"")+" ORDER BY updated_at DESC,id DESC LIMIT ? OFFSET ?").bind(...args,query.history?1:pageSize+1,query.history?0:query.offset).all();
 const rows=result.results.slice(0,pageSize);
 let capacity=null,jobs=[],history=[],counts=null;
 if(admin&&!query.history){
 capacity=await db.prepare("SELECT reserved_bytes,reserved_count,private_bytes,private_count FROM media_total_capacity").first();
 counts=await db.prepare("SELECT (SELECT COUNT(*) FROM avatar_requests) AS legacy,(SELECT COUNT(*) FROM media_requests WHERE kind IN ('icon','header','lookbook') AND state='submitted' AND expires_at>unixepoch()) AS profiles,(SELECT COUNT(*) FROM media_requests r JOIN cms_media_bindings b ON b.request_id=r.id WHERE r.state='submitted' AND r.expires_at>unixepoch()) AS cms,(SELECT COUNT(*) FROM private_media_objects WHERE state='reserved') AS unknown").first();
 jobs=(await db.prepare("SELECT 'profile' AS domain,id,state,updated_at FROM media_publication_jobs WHERE state IN ('preparing','prepared','pushing') UNION ALL SELECT 'cms',id,state,updated_at FROM cms_media_jobs WHERE state IN ('preparing','prepared','pushing') UNION ALL SELECT 'event',id,state,CAST(strftime('%s',updated_at) AS INTEGER) FROM event_master_jobs WHERE state IN ('prepared','ready','applying') ORDER BY updated_at DESC,id LIMIT 50").all()).results;
 }
 if(query.history&&rows.length){
 const r=rows[0],table=r.storage==="temporary"?"media_request_history":"private_media_history",key=r.storage==="temporary"?"request_id":"object_id";
 history=(await db.prepare("SELECT revision,state,at"+(admin?",actor_id":"")+" FROM "+table+" WHERE "+key+"=? ORDER BY revision DESC LIMIT 100").bind(r.id).all()).results;
 }
 return {rows:rows.map(r=>admin?r:{storage:r.storage,id:r.id,kind:r.kind,state:r.state,size_bytes:r.size_bytes,updated_at:r.updated_at,expires_at:r.expires_at,released_at:r.released_at,target:r.target,slot:r.slot,folder:r.folder}),more:result.results.length>pageSize,capacity,jobs,history,counts};
}
export async function mediaCenterPage(env,session,url,h){
 const admin=session.role==="admin",base=admin?"/admin/media-center":"/media-center",query=parseMediaCenterQuery(url);
 if(!query)return h.json({error:"Invalid media filter"},400);
 let data;try{data=await mediaCenterSnapshot(env.DB,session,query)}catch(e){return h.json({error:String(e?.message)==="MEDIA_CENTER_FORBIDDEN"?"Forbidden":"Media metadata unavailable"},String(e?.message)==="MEDIA_CENTER_FORBIDDEN"?403:503);}
 const live=await h.readSession();
 if(live?.id!==session.id||live.role!==session.role||live.member_id!==session.member_id)return h.json({error:"Forbidden"},403);
 if(query.history&&!data.rows.length)return h.json({error:"Not found"},404);
 const e=h.esc,link=(path,label)=>'<a href="'+e(path)+'">'+e(label)+'</a>',date=n=>Number.isFinite(Number(n))&&n!==null?new Date(Number(n)*1000).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"}):"—";
 const href=(over={})=>{const p=new URLSearchParams({...query,history:"",...over});if(!p.get("history"))p.delete("history");return base+"?"+p.toString()};
 const options=(values,sel)=>[["all","すべて"],...Object.entries(values)].map(([k,v])=>'<option value="'+e(k)+'"'+(k===sel?" selected":"")+'>'+e(v)+'</option>').join("");
 const action=r=>r.kind==="event"||r.kind==="event-master"?link(admin?"/admin/events":"/events","イベント管理"):r.kind==="badge"?link("/admin/achievements","バッジ管理"):r.kind==="resource"?link("/admin/member-support/resources?category=asset","公式素材管理"):r.folder?link("/admin/cms-media","CMS画像管理"):["icon","header","lookbook"].includes(r.kind)?link(admin?"/admin/media":"/media","プロフィール画像管理"):"";
 const rows=data.rows.map(r=>'<tr><td>'+e(kinds[r.kind]||r.kind)+(r.slot?' / '+e(r.slot):"")+'</td><td>'+e(r.storage==="temporary"?"一時":"永続")+'</td><td>'+e(states[r.state]||r.state)+(r.released_at!==null?' / 容量解放済み':"")+'</td><td>'+e(Math.ceil(r.size_bytes/1024))+' KiB</td><td>'+e(date(r.updated_at))+'</td><td>'+e(date(r.expires_at))+'</td><td><code>'+e(r.id)+'</code>'+(admin?'<br>登録者：'+e(r.owner_id):"")+'</td><td>'+action(r)+' '+link(href({storage:r.storage,kind:"all",state:"all",q:"",offset:0,history:r.id}),"履歴")+'</td></tr>').join("");
 const links=admin?[["/admin/media","プロフィール画像審査"],["/admin/reviews","旧画像・プロフィール審査"],["/admin/events","イベント画像"],["/admin/cms-media","CMS画像・容量回収"],...(h.badges?[["/admin/achievements","バッジ画像"]]:[]),...(h.assets?[["/admin/member-support/resources?category=asset","公式素材画像"]]:[])]:[["/media","プロフィール画像提出"],["/avatars?legacy=1#pf-legacy","旧画像申請"],["/events","イベント画像"],...(h.badges?[["/achievements","バッジ"]]:[]),...(h.assets?[["/member-support/resources?category=asset","公式素材"]]:[])];
 const cards=links.map(([p,label])=>'<a class="portal-tile overview-shortcut" href="'+p+'"><strong>'+e(label)+'</strong><small>開く</small></a>').join("");
 const metric=(label,val)=>'<div class="portal-metric"><small>'+e(label)+'</small><strong>'+e(val)+'</strong></div>';
 const c=data.capacity;
 const capacity=c?'<h3>容量管理（D1予約台帳）</h3><div class="portal-metrics">'+metric("総予約容量",mib(c.reserved_bytes)+" / 750 MiB")+metric("一時KV",mib(c.reserved_bytes-c.private_bytes))+metric("永続KV",mib(c.private_bytes)+" / 150 MiB")+metric("未解放オブジェクト",c.reserved_count+"件")+'</div><p>予約・削除待ちを含む台帳上の計上値です。Cloudflareアカウント全体の実使用量・残りAPI回数ではありません。</p>':"";
 const counts=data.counts?'<h3>対応状況</h3><div class="portal-metrics">'+metric("旧D1画像申請",data.counts.legacy+"件")+metric("プロフィールKV審査待ち",data.counts.profiles+"件")+metric("CMS承認待ち",data.counts.cms+"件")+metric("永続保存確認中",data.counts.unknown+"件")+'</div>':"";
 const jobs=admin&&!query.history?'<h3>未確定画像関連公開ジョブ（最大50件）</h3><p>送信結果不明のジョブを再送せず、対象管理画面で照合してください。</p>'+(data.jobs.map(j=>'<p>'+e(j.domain)+' / '+e(j.state)+' / <code>'+e(j.id)+'</code> '+link(j.domain==="profile"?"/admin/media":j.domain==="cms"?"/admin/cms-media":"/admin/events","照合画面")+'</p>').join("")||"<p>該当ジョブなし</p>"):"";
 const history=query.history?'<h3>状態履歴（最新100件）</h3>'+data.history.map(r=>'<p>Rev '+e(r.revision)+' / '+e(states[r.state]||r.state)+' / '+e(date(r.at))+(admin?' / '+e(r.actor_id||"システム"):"")+'</p>').join("")+"<p>"+link(base,"一覧へ戻る")+"</p>":"";
 if(!admin){
  const label={icon:"アイコン",header:"ヘッダー",avatar1:"LOOK 01",avatar2:"LOOK 02",avatar3:"LOOK 03"};
  const controls='<nav class="sc-nav" aria-label="画像関連の操作">'+links.map(([p,text])=>link(p,text)).join("")+'</nav>';
  const filter='<details'+(query.q||[query.storage,query.kind,query.state].some(v=>v!=="all")?' open':'')+'><summary>画像を絞り込む</summary><form method="get" action="/media-center"><div class="pf-fields"><label>保存方式<select name="storage">'+options({temporary:"一時保存",private:"永続保存"},query.storage)+'</select></label><label>種別<select name="kind">'+options(kinds,query.kind)+'</select></label><label>状態<select name="state">'+options(states,query.state)+'</select></label><label>画像ID・対象ID<input name="q" maxlength="100" value="'+e(query.q)+'"></label></div><button>検索</button><a href="/media-center">条件を解除</a></form></details>';
  const entries=data.rows.map(r=>{
   const destination=["header","icon","lookbook"].includes(r.kind)?"/media#pf-history":r.kind==="event"?"/events":r.kind==="badge"&&h.badges?"/achievements":r.kind==="resource"&&h.assets?"/member-support/resources?category=asset":"";
   const detail=href({storage:r.storage,kind:"all",state:"all",q:"",offset:0,history:r.id});
   return '<article><h3>'+e(Object.hasOwn(label,r.slot)?label[r.slot]:kinds[r.kind]||r.kind)+'</h3><span class="portal-tag">'+e(states[r.state]||r.state)+'</span><p>'+e(r.storage==="temporary"?"一時保存":"永続保存")+' · '+e(Math.ceil(r.size_bytes/1024))+' KiB'+(r.released_at!==null?' · 容量解放済み':'')+'</p><p>更新 '+e(date(r.updated_at))+' JST</p>'+(r.expires_at!==null?'<p>期限 '+e(date(r.expires_at))+' JST</p>':'')+'<small>画像ID '+e(r.id)+'</small><p>'+(query.history?"":link(detail,"状態履歴"))+'　'+(destination?link(destination,"管理画面を開く"):"")+'</p></article>';
  }).join("");
  const pager=(query.offset>0?link(href({offset:Math.max(0,query.offset-pageSize)}),"前へ")+"　":"")+(data.more&&query.offset<3000?link(href({offset:query.offset+pageSize}),"次へ"):"");
  return h.page("avatars","",200,'<div class="pf-work"><small>POPPŌ MEDIA CENTER</small><h2>画像の状態・履歴</h2>'+controls+(query.history?"":filter)+'<div class="pf-ledger">'+(entries||"<p>対象画像はありません。</p>")+'</div>'+(query.history?history:'<p>'+pager+'</p>')+'</div>',session.role);
 }
 return h.page(admin?"reviews":"avatars","",200,h.back+'<div class="portal-hero"><small>POPPŌ MEDIA CENTER</small><h2>画像管理センター</h2><p>画像提出・保存状態・履歴を確認</p></div><p>公開連携：'+(h.publication?"有効":"停止中")+'。この画面は台帳の閲覧専用です。承認・登録・回収は対象画面から行います。</p><div class="portal-grid">'+cards+'</div>'+capacity+counts+jobs+'<h3>画像台帳</h3><form method="get" action="'+base+'"><label>保存方式<select name="storage">'+options({temporary:"一時KV",private:"永続KV"},query.storage)+'</select></label><label>種別<select name="kind">'+options(kinds,query.kind)+'</select></label><label>状態<select name="state">'+options(states,query.state)+'</select></label><label>画像ID・対象ID検索<input name="q" maxlength="100" value="'+e(query.q)+'"></label><button>検索</button></form><div class="media-table-scroll"><table><thead><tr><th>種別</th><th>保存</th><th>状態</th><th>容量</th><th>更新 JST</th><th>期限 JST</th><th>画像ID</th><th>操作</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+(rows?"":"<p>対象画像はありません。</p>")+(!query.history?'<p>'+(query.offset>0?link(href({offset:Math.max(0,query.offset-pageSize)}),"前へ")+"　":"")+(data.more&&query.offset<3000?link(href({offset:query.offset+pageSize}),"次へ"):"")+'</p>':"")+history,session.role);
}
