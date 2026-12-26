// Server-side Turnstile validation for password-entry routes. Do not trust a
// rendered widget, browser-provided hostname, or an unvalidated response.
const clock=()=>Math.floor(Date.now()/1000);
const validKey=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{10,255}$/.test(v);
const dummy=v=>/^[123]x0{5,}/i.test(v);
export const TURNSTILE_LOGIN_ACTION="portal-login";
export function turnstileConfig(env,url){
 if(env.POPPOO_SECURITY_TURNSTILE_ENABLED!=="true")return {enabled:false};
 const siteKey=env.SECURITY_TURNSTILE_SITE_KEY,secret=env.SECURITY_TURNSTILE_SECRET_KEY,host=env.SECURITY_TURNSTILE_HOSTNAME;
 if(!validKey(siteKey)||!validKey(secret)||siteKey===secret||typeof host!=="string"||host.length>253||!host.includes(".")||!host.split(".").every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))||url?.hostname!==host||url.protocol!=="https:"||url.port)return null;
 if(env.PORTAL_PRODUCTION_ENABLED==="true"&&(dummy(siteKey)||dummy(secret)))return null;
 return {enabled:true,siteKey,secret,host};
}
const one=r=>r?.success===true&&r.results?.length===1&&r.results[0]?.affected===1;
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,"0")).join("");
export async function verifyLoginTurnstile(env,url,form,{fetcher=fetch,t=clock()}={}){
 const cfg=turnstileConfig(env,url);
 if(!cfg)return "unavailable";
 if(!cfg.enabled)return "not-required";
 const values=form.getAll("cf-turnstile-response"),token=values[0];
 if(values.length!==1||typeof token!=="string"||token.length<1||token.length>2048||!/^[!-~]+$/.test(token))return "denied";
 let value;
 try{
  const response=await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",redirect:"manual",body:new URLSearchParams({secret:cfg.secret,response:token}),signal:AbortSignal.timeout(5000)});
  if(response.status!==200)return "unavailable";
  value=await response.json();
 }catch{return "unavailable";}
 const issued=typeof value?.challenge_ts==="string"?Date.parse(value.challenge_ts)/1000:NaN;
 if(value?.success!==true||value.hostname!==cfg.host||value.action!==TURNSTILE_LOGIN_ACTION||!Number.isFinite(issued)||issued<t-300||issued>t+30)return "denied";
 // This additional local CAS prevents concurrent redemption even during
 // provider-side token-convergence windows. Store only a purpose-separated
 // digest, and delete only expired entries from this specific namespace.
 const bucket="turnstile-v1:"+await hash("poppoo-turnstile-login-v1:"+token);
 const db=env.DB;
 const result=await db.batch([
  db.prepare("DELETE FROM login_limits WHERE bucket_hash IN (SELECT bucket_hash FROM login_limits WHERE bucket_hash GLOB 'turnstile-v1:*' AND window_until<=? LIMIT 100)").bind(t),
  db.prepare("INSERT INTO login_limits(bucket_hash,attempts,window_until) VALUES (?,1,?) ON CONFLICT(bucket_hash) DO NOTHING RETURNING 1 AS affected").bind(bucket,t+600)
 ]);
 return result?.length===2&&result[0]?.success===true&&one(result[1])?"verified":"denied";
}
