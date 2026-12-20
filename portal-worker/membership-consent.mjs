import {memberMailAddress,forwardingAddress} from "./mail-routing.mjs";
import {MAIL_SEND_LIMIT,verificationSendingReady} from "./mail-send.mjs";

export const CONSENT_VERSION="membership-v1";
export const CONSENT_ITEMS=[
 "自分の意思でPOPPŌに加入します。",
 "上記の加入条件・コミュニティ規約を読み、同意します。",
 "活動名・MEMBER ID・期生・所属区分を公式サイトに掲載することに同意します。",
 "ポータルアカウントと公式メールアドレスの発行に同意します。"
];
const CATEGORIES=["正式所属","業務提携","研修生"];
const COHORTS=[...Array.from({length:11},(_,i)=>i+"期生"),"その他"];
const origin="https://poppoo-member-portal.rinsei-shirasu.workers.dev";
const ttl=86400, clock=()=>Math.floor(Date.now()/1000);
const uuid=()=>crypto.randomUUID();
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const codeValid=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const idValid=v=>typeof v==="string"&&/^[a-f0-9-]{36}$/.test(v);
const changed=r=>Number(r?.meta?.changes??0)===1;
const adminGuard="EXISTS(SELECT 1 FROM accounts a JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=? AND a.role='admin' AND a.status='active' AND p.level='system')";
const clean=(v,max)=>typeof v==="string"&&v.trim().length>0&&v.trim().length<=max&&!/[\x00-\x08\x0b-\x1f\x7f]/.test(v)?v.trim():null;
export function openCohorts(settings){
 const value=settings?.[0]?.openCohorts;
 if(value===undefined)return COHORTS.slice(2);
 return Array.isArray(value)&&value.every(v=>COHORTS.includes(v))&&new Set(value).size===value.length?COHORTS.filter(v=>value.includes(v)):[];
}
export function validateCandidate(input,settings){
 const memberId=clean(input.member_id,64),name=clean(input.name,120),category=input.category,cohort=input.cohort,rules=clean(input.rules,5700);
 if(!memberId||!name||!CATEGORIES.includes(category)||!openCohorts(settings).includes(cohort)||!rules)throw Error("invalid-membership");
 memberMailAddress(memberId);
 const email=forwardingAddress(input.email).toLowerCase();
 const snapshot=rules+"\n\n【同意事項 "+CONSENT_VERSION+"】\n"+CONSENT_ITEMS.map((v,i)=>(i+1)+". "+v).join("\n");
 return {memberId,name,category,cohort,rules:snapshot,email};
}
export async function membershipEligible(db,memberId){
 const row=await db.prepare("SELECT 'legacy' AS source,NULL AS email FROM membership_legacy_members WHERE member_id=? COLLATE BINARY UNION ALL SELECT 'consent' AS source,email FROM membership_requests WHERE member_id=? COLLATE BINARY AND state='published' AND consented_at IS NOT NULL AND approved_at IS NOT NULL LIMIT 1").bind(memberId,memberId).first();
 return row||null;
}
export async function createApplication(env,actor,input,datasets,at=clock()){
 const db=env.DB,c=validateCandidate(input,datasets.settings);
 if(datasets.talents.some(t=>String(t.id).toLowerCase()===c.memberId.toLowerCase()))throw Error("member-exists");
 const id=uuid();
 const r=await db.prepare("INSERT INTO membership_requests(id,member_id,name,cohort,category,email,rules_version,rules_body,created_by,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE "+adminGuard+" AND NOT EXISTS(SELECT 1 FROM membership_legacy_members WHERE member_id=? COLLATE NOCASE) AND NOT EXISTS(SELECT 1 FROM accounts WHERE member_id=? COLLATE NOCASE OR email=? COLLATE NOCASE)").bind(id,c.memberId,c.name,c.cohort,c.category,c.email,CONSENT_VERSION,c.rules,actor,at,actor,c.memberId,c.memberId,c.email).run();
 if(!changed(r))throw Error("membership-unavailable");
 return id;
}
export async function sendConsent(env,actor,id,at=clock()){
 if(!idValid(id)||!verificationSendingReady(env))throw Error("mail-unavailable");
 const db=env.DB,row=await db.prepare("SELECT email FROM membership_requests WHERE id=? AND state IN ('draft','pending')").bind(id).first();
 if(!row)throw Error("membership-unavailable");
 const code=token(),hash=await digest(code),attempt=uuid();
 // Share the existing 300-attempt rolling budget, including uncertain sends.
 const results=await db.batch([
  db.prepare("INSERT INTO mail_send_attempts(id,account_id,attempted_at) SELECT ?,?,? WHERE "+adminGuard+" AND EXISTS(SELECT 1 FROM membership_requests WHERE id=? AND state IN ('draft','pending') AND (last_sent_at IS NULL OR last_sent_at<=?)) AND (SELECT count(*) FROM mail_send_attempts WHERE attempted_at>?)<? AND (SELECT count(*) FROM mail_send_attempts WHERE account_id=? AND attempted_at>?)<10").bind(attempt,actor,at,actor,id,at-60,at-31*86400,MAIL_SEND_LIMIT,actor,at-86400),
  db.prepare("UPDATE membership_requests SET state='pending',token_hash=?,expires_at=?,last_sent_at=? WHERE id=? AND state IN ('draft','pending') AND EXISTS(SELECT 1 FROM mail_send_attempts WHERE id=?)").bind(hash,at+ttl,at,id,attempt)
 ]);
 if(!changed(results[0])||!changed(results[1]))throw Error("mail-limit");
 // Never reveal the raw proof to the administrator, logs or public repository.
 await env.POPPOO_MAIL_SENDER.send({from:"noreply@poppoo.jp",to:row.email,subject:"【ぽっぽー】加入内容の確認・本人同意",text:"POPPŌへの加入手続きの確認依頼です。\n以下の専用ページに有効期限24時間のコードを入力してください。\n"+origin+"/membership/consent\n\n"+code+"\n\n本人の意思でのみ同意してください。心当たりがなければ無視してください。コードを運営を含む第三者に渡さないでください。"});
}
export async function loadConsent(db,code,at=clock()){
 if(!codeValid(code))return null;
 return db.prepare("SELECT id,member_id,name,category,cohort,rules_version,rules_body,expires_at FROM membership_requests WHERE token_hash=? AND state='pending' AND expires_at>?").bind(await digest(code),at).first();
}
export async function decideConsent(db,code,action,checks,at=clock()){
 if(!codeValid(code)||!["accept","decline"].includes(action)||action==="accept"&&!CONSENT_ITEMS.every((_,i)=>checks[i]==="yes"))return false;
 const accepting=action==="accept";
 const r=await db.prepare("UPDATE membership_requests SET state=?,consented_at=?,decided_at=?,token_hash=NULL,expires_at=NULL WHERE token_hash=? AND state='pending' AND expires_at>?").bind(accepting?"consented":"declined",accepting?at:null,at,await digest(code),at).run();
 return changed(r);
}
export async function adminDecision(db,actor,id,action,at=clock()){
 if(!idValid(id)||!["approve","cancel"].includes(action))return false;
 const sql=action==="approve"?"UPDATE membership_requests SET state='approved',approved_at=?,approved_by=? WHERE id=? AND state='consented' AND consented_at IS NOT NULL AND ":"UPDATE membership_requests SET state='cancelled',token_hash=NULL,expires_at=NULL WHERE id=? AND state IN ('draft','pending','consented') AND ";
 const args=action==="approve"?[at,actor,id,actor]:[id,actor];
 return changed(await db.prepare(sql+adminGuard).bind(...args).run());
}
export function publicProfile(row){
 // The opaque correlation ID is intentionally public, not an authentication credential.
 const joinDate=new Date((row.approved_at+9*3600)*1000).toISOString().slice(0,10);
 return {id:row.member_id,name:row.name,published:true,cohort:[row.cohort],roles:[row.category],joinDate,activityStatus:"活動中",profileFormat:2,isManagement:false,isRetired:false,avatarImages:[],links:[],membershipRegistrationId:row.id};
}
export async function publishMembership(env,actor,id,deps,at=clock()){
 if(!idValid(id))throw Error("membership-invalid");
 const db=env.DB,get=()=>db.prepare("SELECT * FROM membership_requests WHERE id=? AND state='approved' AND consented_at IS NOT NULL AND approved_at IS NOT NULL AND "+adminGuard).bind(id,actor).first();
 const row=await get();
 if(!row)throw Error("membership-not-approved");
 const profile=publicProfile(row);
 const head=await deps.gitHead(env),{data}=await deps.githubDataset(env,"talents",head.sha);
 const matches=data.filter(t=>String(t.id).toLowerCase()===profile.id.toLowerCase());
 if(matches.length){
  // Retry only when the actual public record corresponds to this exact approved application.
  if(matches.length!==1||matches[0].id!==profile.id||matches[0].membershipRegistrationId!==id||matches[0].name!==profile.name||matches[0].published!==true)throw Error("membership-registry-conflict");
 }else{
  const {data:settings}=await deps.githubDataset(env,"settings",head.sha);
  if(!openCohorts(settings).includes(row.cohort))throw Error("cohort-closed");
  const sha=await deps.buildPublicationCommit(env,head,[...data,profile],null,profile);
  if((await deps.gitHead(env)).sha!==head.sha||!await get())throw Error("publication-conflict");
  const result=await deps.gitCall(env,"/git/refs/heads/main","PATCH",{sha,force:false});
  if(result?.object?.sha!==sha)throw Error("publication-unconfirmed");
 }
 const r=await db.prepare("UPDATE membership_requests SET state='published',published_at=? WHERE id=? AND state='approved' AND "+adminGuard).bind(at,id,actor).run();
 if(!changed(r))throw Error("membership-publication-unconfirmed");
 return profile.id;
}

export async function sendMembershipActivation(env,actor,id,prepareLogin,legacyReservationGuard,at=clock()){
 if(!idValid(id)||!verificationSendingReady(env))throw Error("mail-unavailable");
 const db=env.DB;
 const row=await db.prepare("SELECT * FROM membership_requests WHERE id=? AND state='published' AND consented_at IS NOT NULL AND "+adminGuard).bind(id,actor).first();
 if(!row)throw Error("membership-unavailable");
 const login=await prepareLogin(row);
 const guard=await legacyReservationGuard(db);
 let account=await db.prepare("SELECT id,email,status FROM accounts WHERE member_id=? COLLATE BINARY AND role='member'").bind(row.member_id).first();
 if(!account){
  await db.prepare("INSERT INTO accounts(id,email,member_id,role,status) SELECT ?,?,?,'member','invited' WHERE "+adminGuard+" AND EXISTS(SELECT 1 FROM membership_requests WHERE id=? AND state='published' AND consented_at IS NOT NULL)"+guard+" ON CONFLICT DO NOTHING").bind(uuid(),login,row.member_id,actor,id,...(guard?[login]:[])).run();
  account=await db.prepare("SELECT id,email,status FROM accounts WHERE member_id=? COLLATE BINARY AND role='member'").bind(row.member_id).first();
 }
 if(!account||account.email.toLowerCase()!==login.toLowerCase())throw Error("account-conflict");
 if(account.status==="active")return "active";
 if(account.status!=="invited")throw Error("account-unavailable");
 const code=token(),hash=await digest(code),attempt=uuid();
 const results=await db.batch([
  db.prepare("INSERT INTO mail_send_attempts(id,account_id,attempted_at) SELECT ?,?,? WHERE "+adminGuard+" AND EXISTS(SELECT 1 FROM membership_requests WHERE id=? AND state='published' AND (last_activation_sent_at IS NULL OR last_activation_sent_at<=?)) AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='invited' AND role='member') AND (SELECT count(*) FROM mail_send_attempts WHERE attempted_at>?)<? AND (SELECT count(*) FROM mail_send_attempts WHERE account_id=? AND attempted_at>?)<10").bind(attempt,actor,at,actor,id,at-60,account.id,at-31*86400,MAIL_SEND_LIMIT,actor,at-86400),
  db.prepare("UPDATE membership_requests SET last_activation_sent_at=? WHERE id=? AND EXISTS(SELECT 1 FROM mail_send_attempts WHERE id=?)").bind(at,id,attempt),
  db.prepare("DELETE FROM activation_tokens WHERE account_id=? AND EXISTS(SELECT 1 FROM mail_send_attempts WHERE id=?)").bind(account.id,attempt),
  db.prepare("INSERT INTO activation_tokens(token_hash,account_id,expires_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM mail_send_attempts WHERE id=?) AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='invited')").bind(hash,account.id,at+ttl,attempt,account.id)
 ]);
 if(!changed(results[0])||!changed(results[1])||!changed(results[3]))throw Error("mail-limit");
 await env.POPPOO_MAIL_SENDER.send({from:"noreply@poppoo.jp",to:row.email,subject:"【ぽっぽー】正式加入・ポータル初回設定",text:"正式加入手続きが完了しました。\nログインID："+login+"\n初回設定ページ："+origin+"/activate\n以下のコードを入力してパスワードを設定してください。有効期限は24時間です。\n\n"+code+"\n\nコードは他の人に渡さないでください。"});
 return "sent";
}

export function publicConsentForm(esc,code="",row=null){
 if(!row)return '<p>本人のメールに届いた確認コードを入力してください。コードは他の人に渡さないでください。</p><form method="post" action="/membership/consent"><input type="hidden" name="action" value="preview"><label>確認コード<input name="code" required maxlength="64" autocomplete="off" spellcheck="false"></label><button>加入内容を確認</button></form>';
 return '<p>次の加入内容を本人の意思で確認してください。</p><dl><dt>活動名</dt><dd>'+esc(row.name)+'</dd><dt>MEMBER ID</dt><dd>'+esc(row.member_id)+'</dd><dt>期生</dt><dd>'+esc(row.cohort)+'</dd><dt>所属区分</dt><dd>'+esc(row.category)+'</dd></dl><h2>加入条件・規約</h2><pre style="white-space:pre-wrap">'+esc(row.rules_body)+'</pre><form method="post" action="/membership/consent"><input type="hidden" name="code" value="'+esc(code)+'"><input type="hidden" name="action" value="accept">'+CONSENT_ITEMS.map((item,i)=>'<label><input type="checkbox" name="agree'+i+'" value="yes" required> '+esc(item)+'</label>').join("")+'<button>加入に同意する</button></form><form method="post" action="/membership/consent"><input type="hidden" name="code" value="'+esc(code)+'"><input type="hidden" name="action" value="decline"><button>加入を辞退する</button></form>';
}
export function adminMembershipForm(esc,rows,settings){
 const states={draft:"準備中",pending:"本人同意待ち",consented:"本人同意済み",declined:"辞退",cancelled:"取消",approved:"正式加入承認済み・公開処理待ち",published:"登録済み"};
 const form=(id,action,label)=>'<form method="post" action="/admin/membership"><input type="hidden" name="id" value="'+esc(id)+'"><input type="hidden" name="action" value="'+action+'"><button>'+label+'</button></form>';
 const mask=email=>{const [local,domain]=String(email).split("@");return local.slice(0,1)+"***@"+domain;};
 const cards=rows.map(row=>'<article><h3>'+esc(row.name)+'</h3><p>'+esc(row.member_id)+' / '+esc(row.cohort)+' / '+esc(row.category)+'</p><p>送信先：'+esc(mask(row.email))+'</p><p>'+esc(row.state==="pending"&&row.expires_at<=clock()?"期限切れ":states[row.state])+'</p>'+(row.consented_at?'<p>本人同意日時：'+esc(new Date(row.consented_at*1000).toISOString())+'</p>':"")+'<details><summary>配付した規約</summary><pre>'+esc(row.rules_body)+'</pre></details>'+(['draft','pending'].includes(row.state)?form(row.id,"send","同意依頼を送信・再送"):"")+(row.state==="consented"?form(row.id,"approve","本人同意を確認して正式加入を承認"):"")+(row.state==="approved"?form(row.id,"publish","正式メンバーを公開・結果照合"):"")+(row.state==="published"?form(row.id,"activate","本人宛て初回設定メールを送信・再送"):"")+(["draft","pending","consented"].includes(row.state)?form(row.id,"cancel","加入依頼を取り消す"):"")+'</article>').join("");
 return '<p><a href="/admin/accounts">アカウント管理へ戻る</a></p><h2>新規加入管理</h2><p>同意前の申請情報は非公開です。本人同意と運営承認がそろうまで公式登録できません。</p><form method="post" action="/admin/membership"><input type="hidden" name="action" value="create"><label>活動名<input name="name" required maxlength="120"></label><label>MEMBER ID<input name="member_id" required maxlength="64" pattern="[A-Za-z0-9_\\-]+"></label><label>期生<select name="cohort" required><option value="">選択してください</option>'+openCohorts(settings).map(x=>'<option>'+esc(x)+'</option>').join("")+'</select></label><label>所属区分<select name="category" required>'+CATEGORIES.map(x=>'<option>'+esc(x)+'</option>').join("")+'</select></label><label>加入者本人のメールアドレス<input name="email" type="email" required maxlength="90"></label><label>本人に提示する加入条件・コミュニティ規約<textarea name="rules" required maxlength="5700" rows="8"></textarea></label><button>加入申請を作成</button></form><h2>加入手続き一覧（最新100件）</h2>'+(cards||"<p>申請はありません。</p>");
}
