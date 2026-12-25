// Test-only WebAuthn UI and HTTP helpers. Browser-provided JSON is verified
// exclusively by the server-side passkey store; the browser cannot issue proof.
import {mfaCryptoReady} from "./security-mfa-crypto.mjs";
import {passkeyRp,passkeyHash,passkeyBytes} from "./security-passkey-crypto.mjs";
import {passkeyTestEnabled,passkeySchemaState,beginPasskeyRegistration,finishPasskeyRegistration,beginPasskeyAssertion,finishPasskeyAssertion} from "./security-passkey-store.mjs";
const keyValid=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const challengeValid=v=>{try{return passkeyBytes(v,32).length===32;}catch{return false;}};
const fields=(form,required)=>[...form.keys()].every(k=>k==="csrf"||required.includes(k))&&form.getAll("csrf").length===1&&required.every(k=>form.getAll(k).length===1);
export function passkeyUiAvailable(env,url){
 const rp=passkeyRp(env.SECURITY_PASSKEY_ORIGIN,env.SECURITY_PASSKEY_RP_ID);
 return !!(passkeyTestEnabled(env)&&rp&&url?.origin===rp.origin&&mfaCryptoReady(env));
}
export function parsePasskeyCredential(value){
 if(typeof value!=="string"||value.length<10||value.length>16000)return null;
 try{const obj=JSON.parse(value);return obj&&typeof obj==="object"&&!Array.isArray(obj)&&typeof obj.rawId==="string"&&obj.rawId.length<=1364&&obj.type==="public-key"&&obj.response&&typeof obj.response==="object"&&!Array.isArray(obj.response)?obj:null;}catch{return null;}
}
export async function passkeyLoginBinding(csrf,email,accountId,route,action){
 if(!keyValid(csrf)||typeof email!=="string"||email.length<1||email.length>254||typeof accountId!=="string"||accountId.length<1||accountId.length>128||!["normal","legacy","linked-official"].includes(route)||typeof action!=="string"||!/^\/auth\/passkey\/complete(?:\?(?:open=[a-zA-Z0-9_-]{1,64}|cms=[a-f0-9]{64}))?$/.test(action))throw Error("Passkey browser binding unavailable");
 return passkeyHash(JSON.stringify(["poppoo-passkey-browser-v1",csrf,email,accountId,route,action]));
}
// HTML form POSTs under no-referrer serialize Origin as null in Chromium.
// Preserve the existing exact-Origin CSRF policy; same-origin only discloses
// the referring URL to this same test portal, with no challenge in the URL.
const sensitive=response=>{response.headers.set("Referrer-Policy","same-origin");return response;};
function ceremony(page,esc,mode,options,action,extra,cancel){
 const title=mode==="create"?"パスキーを登録する":"パスキーで本人確認する";
 const desc=mode==="create"?"端末の認証方法で本人確認し、パスキーを登録してください。登録後は全端末からログアウトされます。":"端末の指紋認証・顔認証・PINなどで本人確認してください。";
 const hidden=Object.entries(extra).map(([k,v])=>'<input type="hidden" name="'+esc(k)+'" value="'+esc(v)+'">').join("");
 const html='<section class="portal-tile"><h2>'+title+'</h2><p>'+desc+'</p><p>認証の有効時間は2分です。処理が失敗した場合は最初からやり直してください。</p><form method="post" action="'+esc(action)+'" data-passkey-ceremony="'+mode+'" data-passkey-options="'+esc(JSON.stringify(options))+'">'+hidden+'<input type="hidden" name="challenge" value="'+esc(options.challenge)+'"><input type="hidden" name="credential" value=""><button type="button" data-passkey-start>'+title+'</button><p role="status" data-passkey-status aria-live="polite"></p></form><p><a href="'+esc(cancel)+'">キャンセルして戻る</a></p></section>';
 return sensitive(page("passkeyCeremony","",200,html));
}
export async function passkeyLoginStart(env,url,account,email,route,csrf,action,h){
 if(!passkeyUiAvailable(env,url))return h.json({error:"Not found"},404);
 const binding=await passkeyLoginBinding(csrf,email,account.id,route,action);
 // Password verification occurred in the common login router. Starting a
 // challenge never revokes an old session or grants any new session.
 const options=await beginPasskeyAssertion(env,account,binding);
 if(!options)return h.loginFailure("パスキー認証を開始できませんでした。登録済み端末を確認するか認証コードをご利用ください。",401);
 return ceremony(h.page,h.esc,"get",options,action,{email},"/");
}
export async function passkeyLoginFinish(env,url,account,email,route,csrf,action,form,tokenHash){
 if(!passkeyUiAvailable(env,url)||!fields(form,["email","challenge","credential"]))return {status:"denied"};
 const challenge=form.get("challenge"),credential=parsePasskeyCredential(form.get("credential"));
 if(!challengeValid(challenge)||!credential)return {status:"denied"};
 const binding=await passkeyLoginBinding(csrf,email,account.id,route,action);
 return finishPasskeyAssertion(env,account,binding,challenge,credential,tokenHash);
}
export async function passkeyEnrollmentPage(env,url,session,form,h){
 const {page,json,esc,verifyPassword,limit,audit,clearSessionCookie,csrfCookieHeader}=h;
 if(!passkeyUiAvailable(env,url))return json({error:"Not found"},404);
 if(!session||!keyValid(session.mailContextHash)||!["admin","member"].includes(session.role))return json({error:"Forbidden"},403);
 if(await passkeySchemaState(env.DB)!=="ready")return json({error:"Passkey setup unavailable"},503);
 const db=env.DB,account=await db.prepare("SELECT a.id,a.role,a.email,a.password_hash,a.status,f.factor_id,(SELECT count(*) FROM security_passkey_credentials k WHERE k.account_id=a.id AND k.factor_id=f.factor_id) AS credential_count FROM accounts a LEFT JOIN security_mfa_factors f ON f.account_id=a.id JOIN sessions s ON s.account_id=a.id WHERE a.id=? AND a.role=? AND a.status='active' AND a.password_hash<>'linked-secondary-disabled-v1' AND s.token_hash=? AND s.expires_at>unixepoch() AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour'))").bind(session.id,session.role,session.mailContextHash).first();
 if(!account)return json({error:"Use canonical account and sign in again"},403);
 const render=(message,status,html)=>sensitive(page("account",message,status,'<section class="rb-account-panel"><h2>パスキー設定 — 試験用</h2>'+html+'<p><a href="/account#rb-account-security">アカウント設定へ戻る</a></p></section>',session.role));
 if(!account.factor_id)return form?json({error:"MFA enrollment required"},403):render("",200,'<p>先に多要素認証（MFA）を設定してください。</p><p><a href="/account/mfa">MFA設定へ</a></p>');
 const count=Number(account.credential_count);
 if(!Number.isSafeInteger(count)||count<0||count>5)return json({error:"Passkey setup unavailable"},503);
 const info='<p>登録済みのパスキー：'+count+'件（最大5件）</p><p>パスキーはパスワードに加える認証方法です。認証アプリ・復旧コードも引き続き使えます。試験環境専用です。</p>';
 const begin=info+(count>=5?'<p>登録上限に達しています。変更・解除機能は現在試験対象外です。</p>':'<form method="post" action="/account/passkey"><input type="hidden" name="action" value="begin"><label>現在のパスワード<input name="current" type="password" autocomplete="current-password" maxlength="1024" required></label><label>新しい認証コード（認証アプリまたは未使用の復旧コード）<input name="mfa" type="password" autocomplete="one-time-code" maxlength="39" required></label><p>登録済みの認証手段でもう一度本人確認を行います。</p><button>パスキー設定を開始</button></form>');
 if(!form)return render("",200,begin);
 if(form.get("action")==="begin"&&fields(form,["action","current","mfa"])){
  const current=form.get("current"),mfa=form.get("mfa");
  if(typeof current!=="string"||!current||new TextEncoder().encode(current).length>1024||typeof mfa!=="string"||!mfa||mfa.length>39)return json({error:"Invalid input"},400);
  if(!await limit(db,"passkey-enroll-password:"+session.id,5))return json({error:"Too many attempts"},429);
  if(!await verifyPassword(current,account.password_hash,env))return render("現在のパスワードまたは認証コードを確認してください。",401,begin);
  const options=await beginPasskeyRegistration(env,session,account,mfa);
  if(!options)return render("登録を開始できませんでした。認証コード・試行回数・登録件数を確認してください。",401,begin);
  return ceremony(page,esc,"create",options,"/account/passkey",{action:"finish"},"/account/passkey");
 }
 if(form.get("action")==="finish"&&fields(form,["action","challenge","credential"])){
  const challenge=form.get("challenge"),credential=parsePasskeyCredential(form.get("credential"));
  if(!challengeValid(challenge)||!credential)return json({error:"Invalid input"},400);
  if(!await finishPasskeyRegistration(env,session,account,challenge,credential))return render("パスキー登録を確認できませんでした。設定をやり直してください。",401,begin);
  try{await audit(db,session.id,"security.passkey.register",session.id);}catch{}
  const response=sensitive(page("passkeyComplete","パスキーを登録しました。",200,'<p>全端末のログインを解除しました。次回はパスワードとパスキー、または認証アプリ・復旧コードでログインできます。</p><p><a href="/">ログイン画面へ戻る</a></p>'));
  response.headers.set("Set-Cookie",clearSessionCookie());response.headers.append("Set-Cookie",csrfCookieHeader("",0));return response;
 }
 return json({error:"Invalid passkey setup action"},400);
}
// Explicit conversion instead of relying on the newer parse*FromJSON/toJSON
// helpers. No external scripts or storage, no saved password or MFA code.
export const PASSKEY_BROWSER_SCRIPT=`(() => {
 "use strict";
 const form=document.querySelector("form[data-passkey-ceremony]");
 if(!form)return;
 const button=form.querySelector("[data-passkey-start]"),status=form.querySelector("[data-passkey-status]"),output=form.elements.namedItem("credential");
 if(!button||!status||!output)return;
 const decode=value=>{
  if(typeof value!=="string"||!(/^[A-Za-z0-9_-]+$/).test(value))throw Error("Invalid options");
  const s=atob(value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"="));
  return Uint8Array.from(s,c=>c.charCodeAt(0));
 };
 const encode=value=>{
  if(!(value instanceof ArrayBuffer))throw Error("Invalid device response");
  let s="";for(const x of new Uint8Array(value))s+=String.fromCharCode(x);
  return btoa(s).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");
 };
 form.addEventListener("submit",e=>{if(!output.value)e.preventDefault();});
 if(!window.isSecureContext||!window.PublicKeyCredential||!navigator.credentials){button.disabled=true;status.textContent="この環境ではパスキーを利用できません。認証コードをご利用ください。";return;}
 button.addEventListener("click",async()=>{
  if(button.disabled)return;
  button.disabled=true;status.textContent="端末で本人確認を行ってください。";output.value="";
  try{
   const mode=form.dataset.passkeyCeremony,pk=JSON.parse(form.dataset.passkeyOptions);
   if(!["create","get"].includes(mode))throw Error("Invalid operation");
   pk.challenge=decode(pk.challenge);
   if(pk.user)pk.user.id=decode(pk.user.id);
   for(const key of ["allowCredentials","excludeCredentials"])if(pk[key])pk[key]=pk[key].map(v=>({...v,id:decode(v.id)}));
   const c=mode==="create"?await navigator.credentials.create({publicKey:pk}):await navigator.credentials.get({publicKey:pk});
   if(!c||c.type!=="public-key"||!c.response)throw Error("No credential");
   const response={clientDataJSON:encode(c.response.clientDataJSON)};
   if(mode==="create")response.attestationObject=encode(c.response.attestationObject);
   else{response.authenticatorData=encode(c.response.authenticatorData);response.signature=encode(c.response.signature);response.userHandle=c.response.userHandle===null?null:encode(c.response.userHandle);}
   output.value=JSON.stringify({id:c.id,rawId:encode(c.rawId),type:c.type,response});
   status.textContent="確認結果を送信しています。";
   form.requestSubmit();
  }catch{output.value="";status.textContent="パスキーの本人確認を完了できませんでした。もう一度試すか、認証コードをご利用ください。";button.disabled=false;}
 });
})();`;
