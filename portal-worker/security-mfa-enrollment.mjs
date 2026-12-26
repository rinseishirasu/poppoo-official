// Test enrollment and separately gated, staged administrator enrollment.
// Never remove or replace an existing factor with password-only proof.
import {adminMfaEnrollmentEnabled} from "./security-admin-mfa-policy.mjs";
import {mfaCryptoReady} from "./security-mfa-crypto.mjs";
import {mfaSchemaState,mfaReplacementSchemaReady,beginMfaEnrollment,confirmMfaEnrollment} from "./security-mfa-store.mjs";
const clock=()=>Math.floor(Date.now()/1000);
export const mfaTestEnrollmentEnabled=env=>env.PORTAL_TEST_MODE==="true"&&env.PORTAL_PRODUCTION_ENABLED!=="true"&&env.PORTAL_MAINTENANCE!=="true"&&env.PORTAL_RECOVERY_ENABLED!=="true"&&env.POPPOO_SECURITY_MFA_TEST_ENROLLMENT_ENABLED==="true";
const keyValid=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const fields=(form,required)=>[...form.keys()].every(k=>k==="csrf"||required.includes(k))&&required.every(k=>form.getAll(k).length===1);
export async function mfaEnrollmentPage(env,session,form,h){
 const {page,json,esc,verifyPassword,limit,audit,clearSessionCookie,csrfCookieHeader}=h;
 const production=session?.role==="admin"&&adminMfaEnrollmentEnabled(env);
 if(!production&&!mfaTestEnrollmentEnabled(env))return json({error:"Not found"},404);
 if(!session||!["member","admin"].includes(session.role)||!keyValid(session.mailContextHash))return json({error:"Forbidden"},403);
 if(!mfaCryptoReady(env)||await mfaSchemaState(env.DB)!=="ready")return json({error:"MFA setup unavailable"},503);
 const db=env.DB,t=clock();
 const account=await db.prepare("SELECT a.id,a.password_hash,a.email,f.factor_id FROM accounts a JOIN sessions s ON s.account_id=a.id LEFT JOIN security_mfa_factors f ON f.account_id=a.id WHERE a.id=? AND a.role=? AND a.status='active' AND a.password_hash<>'linked-secondary-disabled-v1' AND s.token_hash=? AND s.expires_at>? AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour'))").bind(session.id,session.role,session.mailContextHash,t).first();
 if(!account)return json({error:"Use canonical account and sign in again"},403);
 const sensitive=response=>{response.headers.set("Referrer-Policy","same-origin");return response;};
 const render=(message,status,html)=>sensitive(page(production?"mfaRecoveryCodes":"account",message,status,'<section class="rb-account-panel"><h2>多要素認証（MFA）設定'+(production?"":" — 試験用")+'</h2>'+html+(production?'<form method="post" action="/logout"><button>ログアウト</button></form>':'<p><a href="/account#rb-account-security">アカウント設定へ戻る</a></p>')+'</section>',production?"":session.role));
 const beginForm='<p>認証アプリを利用して、ログイン時の本人確認を強化します。</p><p>登録すると既存セッションが失効し、再ログインが必要です。</p><form method="post" action="/account/mfa"><input type="hidden" name="action" value="begin"><label>現在のパスワード<input name="current" type="password" autocomplete="current-password" maxlength="1024" required></label><button>設定を開始</button></form>';
 const verifyForm=id=>'<form method="post" action="/account/mfa"><input type="hidden" name="action" value="confirm"><input type="hidden" name="enrollment" value="'+esc(id)+'"><label>認証アプリの6桁コード<input name="code" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label><label><input type="checkbox" name="acknowledge" value="yes" required>認証アプリを設定済みで、登録後に再ログインが必要なことを確認しました。</label><button>認証して登録する</button></form>';
 const showRecoveryCodes=(codes,message)=>{
  const list=codes.map(c=>'<li><code>'+esc(c)+'</code></li>').join("");
  const response=sensitive(page("mfaRecoveryCodes",message,200,'<h2>復旧コード</h2><p>次の8個のコードはこの画面でのみ表示されます。安全な場所に保管してください。各コードは1回のみ使用できます。</p><ul id="mfa-recovery-codes">'+list+'</ul><p>全端末のログインを解除しました。認証アプリまたは復旧コードで再ログインしてください。</p><p><a href="/">ログイン画面へ戻る</a></p>'));
  response.headers.set("Referrer-Policy","no-referrer");
  response.headers.set("Set-Cookie",clearSessionCookie());
  response.headers.append("Set-Cookie",csrfCookieHeader("",0));
  return response;
 };
 if(account.factor_id){
  const rotateForm='<p>再発行すると古い復旧コードはすべて無効になります。現在の認証アプリのコード、または未使用の復旧コードが必要です。</p><form method="post" action="/account/mfa"><input type="hidden" name="action" value="rotate"><label>現在のパスワード<input name="current" type="password" autocomplete="current-password" maxlength="1024" required></label><label>認証コードまたは未使用の復旧コード<input name="mfa" type="password" autocomplete="one-time-code" maxlength="39" required></label><label><input type="checkbox" name="acknowledge" value="yes" required>古い復旧コードを無効にして全端末からログアウトすることを確認しました。</label><button>復旧コードを再発行</button></form>';
  const registered='<p>多要素認証は登録済みです。登録済みの認証設定はパスワードだけでは解除できません。</p>';
  const replacementReady=production&&await mfaReplacementSchemaReady(db);
  const replaceStart='<h3>認証アプリの再登録</h3><p>現在の認証情報で本人確認し、新しい認証アプリのコードで再登録します。完了までは現在の認証アプリを利用できます。完了後、旧認証アプリ・旧復旧コード・登録済みパスキー・全端末のログインは無効になります。</p><form method="post" action="/account/mfa"><input type="hidden" name="action" value="replace-begin"><label>現在のパスワード<input name="current" type="password" autocomplete="current-password" maxlength="1024" required></label><label>認証コードまたは未使用の復旧コード<input name="mfa" type="password" autocomplete="one-time-code" maxlength="39" required></label><button>再登録を開始</button></form>';
  const replaceConfirm=id=>'<form method="post" action="/account/mfa"><input type="hidden" name="action" value="replace-confirm"><input type="hidden" name="enrollment" value="'+esc(id)+'"><label>新しい認証アプリの6桁コード<input name="code" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label><label><input type="checkbox" name="acknowledge" value="yes" required>旧認証情報・全端末のログインが無効になり、新しい復旧コードを保管することを確認しました。</label><button>再登録を確定</button></form>';
  if(!form)return render("",200,registered+(production?rotateForm:"")+(replacementReady?replaceStart:""));
  if(replacementReady&&form.get("action")==="replace-begin"&&fields(form,["action","current","mfa"])){
   const current=form.get("current"),code=form.get("mfa");
   if(typeof current!=="string"||!current||new TextEncoder().encode(current).length>1024||typeof code!=="string"||!code||code.length>39)return json({error:"Invalid input"},400);
   if(!await limit(db,"mfa-replacement-begin:"+session.id,5))return json({error:"Too many attempts"},429);
   if(!await verifyPassword(current,account.password_hash,env))return render("現在のパスワードを確認してください。",401,replaceStart);
   const {beginAdminMfaReplacement}=await import("./security-mfa-replacement.mjs");
   const pending=await beginAdminMfaReplacement(env,session,{...account,role:session.role},code);
   if(!pending)return render("認証コードまたはログイン状態を確認してください。",401,replaceStart);
   return render("",200,'<p>新しい認証アプリに手動でアカウントを追加してください。</p><dl><dt>アカウント名</dt><dd>POPPŌ / '+esc(account.email)+'</dd><dt>新しい設定キー</dt><dd><code id="mfa-replacement-key">'+esc(pending.secret)+'</code></dd><dt>種類</dt><dd>時間ベース（TOTP）、SHA-1、6桁、30秒</dd></dl><p>有効期限は10分です。完了するまで旧認証アプリを無効にしないでください。</p>'+replaceConfirm(pending.enrollmentId));
  }
  if(replacementReady&&form.get("action")==="replace-confirm"&&fields(form,["action","enrollment","code","acknowledge"])){
   const id=form.get("enrollment"),code=form.get("code");
   if(!keyValid(id)||typeof code!=="string"||!/^\d{6}$/.test(code)||form.get("acknowledge")!=="yes")return json({error:"Invalid input"},400);
   if(!await limit(db,"mfa-replacement-confirm:"+session.id,10))return json({error:"Too many attempts"},429);
   const {confirmAdminMfaReplacement}=await import("./security-mfa-replacement.mjs");
   const result=await confirmAdminMfaReplacement(env,session,{...account,role:session.role},id,code);
   if(!result)return render("新しい認証コード・有効期限を確認してください。設定キーを再表示するには再登録を開始し直してください。",401,replaceConfirm(id));
   try{await audit(db,session.id,"security.mfa.factor.replace",session.id);}catch{}
   return showRecoveryCodes(result.recoveryCodes,"認証アプリを再登録しました。");
  }
  if(!production||form.get("action")!=="rotate"||!fields(form,["action","current","mfa","acknowledge"])||form.get("acknowledge")!=="yes")return json({error:"MFA already registered"},409);
  const current=form.get("current"),code=form.get("mfa");
  if(typeof current!=="string"||!current||new TextEncoder().encode(current).length>1024||typeof code!=="string"||!code||code.length>39)return json({error:"Invalid input"},400);
  if(!await limit(db,"mfa-recovery-rotate:"+session.id,5))return json({error:"Too many attempts"},429);
  if(!await verifyPassword(current,account.password_hash,env))return render("現在のパスワードを確認してください。",401,registered+rotateForm);
  const {rotateAdminRecoveryCodes}=await import("./security-mfa-recovery-rotation.mjs");
  const codes=await rotateAdminRecoveryCodes(env,session,{...account,role:session.role},code);
  if(!codes)return render("認証コードまたはログイン状態を確認してください。",401,registered+rotateForm);
  try{await audit(db,session.id,"security.mfa.recovery.rotate",session.id);}catch{}
  return showRecoveryCodes(codes,"復旧コードを再発行しました。");
 }
 if(!form)return render("",200,beginForm);
 if(form.get("action")==="begin"&&fields(form,["action","current"])){
  const current=form.get("current");
  if(typeof current!=="string"||!current||new TextEncoder().encode(current).length>1024)return json({error:"Invalid input"},400);
  if(!await limit(db,"mfa-enroll-password:"+session.id,5))return json({error:"Too many attempts"},429);
  if(!await verifyPassword(current,account.password_hash,env))return render("現在のパスワードを確認してください。",401,beginForm);
  const pending=await beginMfaEnrollment(env,session,account.password_hash,t);
  if(!pending)return json({error:"MFA setup unavailable"},409);
  // Display the key just here (no external QR service, URL or persistent browser
  // storage). The confirmation form sends only the opaque enrollment ID + code.
  return render("",200,'<p>お使いの認証アプリに手動でアカウントを追加してください。</p><dl><dt>アカウント名</dt><dd>POPPŌ / '+esc(account.email)+'</dd><dt>設定キー</dt><dd><code id="mfa-setup-key">'+esc(pending.secret)+'</code></dd><dt>種類</dt><dd>時間ベース（TOTP）、SHA-1、6桁、30秒</dd></dl><p>有効期限は10分です。設定キーを第三者へ共有しないでください。</p>'+verifyForm(pending.enrollmentId));
 }
 if(form.get("action")==="confirm"&&fields(form,["action","enrollment","code","acknowledge"])){
  const enrollment=form.get("enrollment"),code=form.get("code");
  if(!keyValid(enrollment)||typeof code!=="string"||!/^\d{6}$/.test(code)||form.get("acknowledge")!=="yes")return json({error:"Invalid input"},400);
  if(!await limit(db,"mfa-enroll-confirm:"+session.id,10))return json({error:"Too many attempts"},429);
  const result=await confirmMfaEnrollment(env,session,enrollment,code,t);
  if(!result)return render("認証コード・有効期限を確認してください。試行回数を超過した場合は設定をやり直してください。",401,verifyForm(enrollment));
  try{await audit(db,session.id,"security.mfa.enroll",session.id);}catch{}
  return showRecoveryCodes(result.recoveryCodes,"多要素認証を登録しました。");
 }
 return json({error:"Invalid MFA setup action"},400);
}
