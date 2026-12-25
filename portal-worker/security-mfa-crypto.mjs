// RFC 6238 TOTP and recovery-code primitives. No account/session mutation here.
// The caller must apply attempt throttles and persist accepted steps atomically.
// Do not enable or require MFA until enrollment, recovery and session gates exist.
const text=new TextEncoder();
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const keyVersion="v1";
const stepSeconds=30;
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
const bytesFromHex=value=>Uint8Array.from(value.match(/../g),x=>parseInt(x,16));
const validAccount=id=>typeof id==="string"&&id.length>0&&id.length<=128&&!/[\x00-\x1f\x7f]/.test(id);
export function mfaCryptoReady(env){
 const key=env?.SECURITY_MFA_MASTER_KEY,pepper=env?.PASSWORD_PEPPER;
 return typeof key==="string"&&/^[a-f0-9]{64}$/i.test(key)&&!/^([a-f0-9]{2})\1{31}$/i.test(key)&&!(typeof pepper==="string"&&key.toLowerCase()===pepper.toLowerCase());
}
async function purposeKey(env,purpose){
 if(!mfaCryptoReady(env))throw Error("MFA key unavailable");
 const material=await crypto.subtle.importKey("raw",bytesFromHex(env.SECURITY_MFA_MASTER_KEY),"HKDF",false,["deriveKey"]);
 const derive={name:"HKDF",hash:"SHA-256",salt:text.encode("poppoo-security-mfa-v1"),info:text.encode(purpose)};
 return purpose==="totp-seal"?crypto.subtle.deriveKey(derive,material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]):crypto.subtle.deriveKey(derive,material,{name:"HMAC",hash:"SHA-256",length:256},false,["sign"]);
}
function encodeSecret(bytes){
 let out="",value=0,bits=0;
 for(const byte of bytes){
  value=(value<<8)|byte;bits+=8;
  while(bits>=5){bits-=5;out+=alphabet[(value>>>bits)&31];}
  value&=(1<<bits)-1;
 }
 if(bits)out+=alphabet[(value<<(5-bits))&31];
 return out;
}
function decodeSecret(secret){
 if(typeof secret!=="string"||!(/^[A-Z2-7]{32}$/.test(secret)))throw Error("Invalid TOTP secret");
 const out=[];let value=0,bits=0;
 for(const char of secret){
  value=(value<<5)|alphabet.indexOf(char);bits+=5;
  if(bits>=8){bits-=8;out.push((value>>>bits)&255);value&=(1<<bits)-1;}
 }
 if(bits!==0||out.length!==20)throw Error("Invalid TOTP secret");
 return Uint8Array.from(out);
}
export function generateTotpSecret(){return encodeSecret(crypto.getRandomValues(new Uint8Array(20)));}
const aad=id=>{if(!validAccount(id))throw Error("Invalid MFA account");return text.encode(JSON.stringify(["poppoo-totp",keyVersion,id]));};
export async function sealTotpSecret(env,accountId,secret){
 const clear=decodeSecret(secret),additionalData=aad(accountId);
 try{
  const iv=crypto.getRandomValues(new Uint8Array(12)),key=await purposeKey(env,"totp-seal");
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData,tagLength:128},key,clear);
  return keyVersion+"."+hex(iv)+"."+hex(ciphertext);
 }finally{clear.fill(0);}
}
export async function openTotpSecret(env,accountId,sealed){
 const additionalData=aad(accountId);
 if(typeof sealed!=="string"||!/^v1\.[a-f0-9]{24}\.[a-f0-9]{72}$/.test(sealed))throw Error("Invalid MFA secret");
 const [,iv,ciphertext]=sealed.split(".");
 let clear=null;
 try{
  const key=await purposeKey(env,"totp-seal");
  clear=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:bytesFromHex(iv),additionalData,tagLength:128},key,bytesFromHex(ciphertext)));
  if(clear.length!==20)throw Error("Invalid MFA secret");
  return encodeSecret(clear);
 }catch{throw Error("MFA secret unavailable");}
 finally{clear?.fill(0);}
}
async function totpKey(secret){
 const bytes=decodeSecret(secret);
 try{return await crypto.subtle.importKey("raw",bytes,{name:"HMAC",hash:"SHA-1"},false,["sign"]);}
 finally{bytes.fill(0);}
}
async function codeAtStep(key,step){
 if(!Number.isSafeInteger(step)||step<0)throw Error("Invalid TOTP step");
 const counter=new ArrayBuffer(8);
 new DataView(counter).setBigUint64(0,BigInt(step),false);
 const mac=new Uint8Array(await crypto.subtle.sign("HMAC",key,counter));
 const offset=mac[mac.length-1]&15;
 const value=((mac[offset]&127)<<24)|(mac[offset+1]<<16)|(mac[offset+2]<<8)|mac[offset+3];
 return String(value%1000000).padStart(6,"0");
}
export async function totpCode(secret,unixSeconds){
 if(!Number.isSafeInteger(unixSeconds)||unixSeconds<0)throw Error("Invalid TOTP time");
 return codeAtStep(await totpKey(secret),Math.floor(unixSeconds/stepSeconds));
}
// Match current/adjacent 30-second steps; do not reuse a previously consumed step.
// Match is not authorization: the caller must atomically consume the result.
export async function matchTotpStep(secret,submitted,unixSeconds,lastConsumedStep=-1){
 if(typeof submitted!=="string"||!/^\d{6}$/.test(submitted)||!Number.isSafeInteger(unixSeconds)||unixSeconds<0||!Number.isSafeInteger(lastConsumedStep)||lastConsumedStep< -1)return null;
 if(typeof crypto.subtle.timingSafeEqual!=="function")throw Error("MFA comparison unavailable");
 const center=Math.floor(unixSeconds/stepSeconds),key=await totpKey(secret),input=text.encode(submitted);
 let match=null;
 for(const step of [center-1,center,center+1].filter(s=>s>=0)){
  const code=text.encode(await codeAtStep(key,step));
  const same=crypto.subtle.timingSafeEqual(input,code);
  if(same&&step>lastConsumedStep)match=step;
 }
 return match;
}
export function generateRecoveryCode(){
 const raw=hex(crypto.getRandomValues(new Uint8Array(16))).toUpperCase();
 return raw.match(/.{4}/g).join("-");
}
const normalizeRecovery=code=>{
 if(typeof code!=="string"||code.length>39)return null;
 const normalized=code.toUpperCase();
 return /^(?:[A-F0-9]{32}|(?:[A-F0-9]{4}-){7}[A-F0-9]{4})$/.test(normalized)?normalized.replaceAll("-",""):null;
};
export async function recoveryCodeDigest(env,accountId,code){
 if(!validAccount(accountId))throw Error("Invalid MFA account");
 const value=normalizeRecovery(code);
 if(!value)return null;
 const key=await purposeKey(env,"recovery-digest");
 return keyVersion+"."+hex(await crypto.subtle.sign("HMAC",key,text.encode(JSON.stringify(["poppoo-mfa-recovery",keyVersion,accountId,value]))));
}
