// Restrictive WebAuthn ES256 verifier for the POPPŌ second-factor passkey path.
// Only explicit, configured HTTPS RP origins, attestation "none", P-256 keys,
// required user verification, and standard non-extension authenticator data.
// No browser assertions are trusted as verification results by themselves.
const text=new TextEncoder(),utf8=new TextDecoder("utf-8",{fatal:true});
const demand=(ok)=>{if(!ok)throw Error("Invalid WebAuthn response");};
const isBytes=v=>v instanceof Uint8Array;
export function passkeyBase64(bytes){
 demand(isBytes(bytes)&&bytes.length<=16384);
 let s="";for(const b of bytes)s+=String.fromCharCode(b);
 return btoa(s).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
}
export function passkeyBytes(value,max=16384){
 demand(typeof value==="string"&&value.length>0&&value.length<=Math.ceil(max*4/3)&&/^[A-Za-z0-9_-]+$/.test(value)&&value.length%4!==1);
 const bytes=Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/").padEnd(Math.ceil(value.length/4)*4,"=")),c=>c.charCodeAt(0));
 demand(bytes.length>0&&bytes.length<=max&&passkeyBase64(bytes)===value);
 return bytes;
}
const hex=v=>Array.from(v,b=>b.toString(16).padStart(2,"0")).join("");
export async function passkeyHash(value){return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",typeof value==="string"?text.encode(value):value)));}
export function passkeyChallenge(){return passkeyBase64(crypto.getRandomValues(new Uint8Array(32)));}
export function passkeyUserHandle(factorId){
 demand(typeof factorId==="string"&&/^[a-f0-9]{64}$/.test(factorId));
 return passkeyBase64(Uint8Array.from(factorId.match(/../g),v=>parseInt(v,16)));
}
export function passkeyRp(origin,rpId){
 try{
  const u=new URL(origin);
  if(typeof origin!=="string"||u.protocol!=="https:"||u.origin!==origin||u.hostname!==rpId||u.port||u.username||u.password||typeof rpId!=="string"||rpId.length>253||!(/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(rpId))||!rpId.includes(".")||rpId.split(".").some(v=>!v||v.length>63||v.startsWith("-")||v.endsWith("-")))return null;
  return {origin,rpId};
 }catch{return null;}
}
const eq=(a,b)=>{
 if(!isBytes(a)||!isBytes(b)||a.length!==b.length)return false;
 let x=0;for(let i=0;i<a.length;i++)x|=a[i]^b[i];return x===0;
};
const sha256=async v=>new Uint8Array(await crypto.subtle.digest("SHA-256",v));
const concat=(a,b)=>{const v=new Uint8Array(a.length+b.length);v.set(a);v.set(b,a.length);return v;};
const record=v=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const bounded=(bytes,max)=>{demand(isBytes(bytes)&&bytes.length>0&&bytes.length<=max);return bytes;};

// Definite-length, bounded CBOR subset for attestationObject and COSE_Key.
// Reject duplicate keys, unsupported tags/types, nonminimal lengths, indefinite
// containers and overlong input, rather than treating malformed data as valid.
function cborOne(bytes,offset=0){
 let p=offset,nodes=0;
 const take=n=>{demand(Number.isSafeInteger(n)&&n>=0&&p+n<=bytes.length);const v=bytes.subarray(p,p+n);p+=n;return v;};
 const num=ai=>{
  if(ai<24)return ai;
  const length=({24:1,25:2,26:4})[ai];demand(length);
  let n=0;for(const x of take(length))n=n*256+x;
  demand(n>=({1:24,2:256,4:65536})[length]);return n;
 };
 function read(depth){
  demand(depth<=5&&++nodes<=96);
  const h=take(1)[0],major=h>>>5,len=num(h&31);
  if(major===0||major===1)return major===0?len:-1-len;
  if(major===2)return new Uint8Array(take(len));
  if(major===3){demand(len<=128);return utf8.decode(take(len));}
  if(major===4){demand(len<=16);return Array.from({length:len},()=>read(depth+1));}
  if(major===5){
   demand(len<=16);const out=new Map();
   for(let i=0;i<len;i++){const key=read(depth+1);demand((typeof key==="string"||Number.isSafeInteger(key))&&!out.has(key));out.set(key,read(depth+1));}
   return out;
  }
  demand(false);
 }
 return {value:read(0),next:p};
}
function exactKeys(map,keys){return map instanceof Map&&map.size===keys.length&&keys.every(k=>map.has(k));}
function clientData(response,expected,type){
 demand(record(response)&&record(response.response)&&response.type==="public-key"&&response.id===response.rawId);
 const rawId=passkeyBytes(response.rawId,1023);
 demand(passkeyRp(expected?.origin,expected?.rpId)&&passkeyBytes(expected.challenge,32).length===32);
 const bytes=passkeyBytes(response.response.clientDataJSON,4096);
 const data=JSON.parse(utf8.decode(bytes));
 demand(record(data)&&data.type===type&&data.challenge===expected.challenge&&data.origin===expected.origin&&(data.crossOrigin===undefined||data.crossOrigin===false)&&data.topOrigin===undefined);
 return {rawId,bytes};
}
async function authHead(auth,expected,registration){
 demand(auth.length>=37&&eq(auth.subarray(0,32),await sha256(text.encode(expected.rpId))));
 const flags=auth[32],backupEligible=!!(flags&8),backedUp=!!(flags&16);
 // UP + UV required; reserved flags or unrequested extension data rejected.
 demand((flags&5)===5&&(flags&0xa2)===0&&(!backedUp||backupEligible)&&!!(flags&64)===registration);
 const signCount=new DataView(auth.buffer,auth.byteOffset,auth.byteLength).getUint32(33);
 return {signCount,backupEligible,backedUp};
}
async function importKey(x,y){
 demand(isBytes(x)&&x.length===32&&isBytes(y)&&y.length===32);
 return crypto.subtle.importKey("jwk",{kty:"EC",crv:"P-256",x:passkeyBase64(x),y:passkeyBase64(y),ext:true},{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
}
export async function verifyPasskeyRegistration(response,expected){
 try{
  const {rawId}=clientData(response,expected,"webauthn.create");
  const bytes=passkeyBytes(response.response.attestationObject,8192),att=cborOne(bytes);
  demand(att.next===bytes.length&&exactKeys(att.value,["fmt","authData","attStmt"])&&att.value.get("fmt")==="none"&&exactKeys(att.value.get("attStmt"),[]));
  const auth=bounded(att.value.get("authData"),4096),head=await authHead(auth,expected,true);
  demand(auth.length>=55);
  const length=new DataView(auth.buffer,auth.byteOffset,auth.byteLength).getUint16(53);
  demand(length>0&&length<=1023&&55+length<auth.length&&eq(auth.subarray(55,55+length),rawId));
  const key=cborOne(auth,55+length),cose=key.value;
  demand(key.next===auth.length&&exactKeys(cose,[1,3,-1,-2,-3])&&cose.get(1)===2&&cose.get(3)===-7&&cose.get(-1)===1);
  const x=cose.get(-2),y=cose.get(-3);
  await importKey(x,y);
  return {credentialId:response.rawId,x:passkeyBase64(x),y:passkeyBase64(y),...head};
 }catch{return null;}
}
// WebAuthn ES256 ECDSA signature is ASN.1 DER; WebCrypto verifies P1363
// (fixed-width r||s). Only minimal, positive and nonzero DER integers accepted.
function derSignature(bytes){
 let p=0;demand(bytes.length>=8&&bytes.length<=72&&bytes[p++]===0x30&&bytes[p++]===bytes.length-2);
 const integer=()=>{
  demand(bytes[p++]===2);const n=bytes[p++];
  demand(Number.isInteger(n)&&n>=1&&n<=33&&p+n<=bytes.length);
  let v=bytes.subarray(p,p+n);p+=n;demand(!(v[0]&128)&&!(v.length>1&&v[0]===0&&!(v[1]&128)));
  if(v[0]===0)v=v.subarray(1);
  demand(v.length>0&&v.length<=32&&v.some(b=>b!==0));
  const out=new Uint8Array(32);out.set(v,32-v.length);return out;
 };
 const r=integer(),s=integer();demand(p===bytes.length);return concat(r,s);
}
export async function verifyPasskeyAssertion(response,expected,credential){
 try{
  const {rawId,bytes}=clientData(response,expected,"webauthn.get");
  demand(credential&&response.rawId===credential.credentialId&&eq(rawId,passkeyBytes(credential.credentialId,1023)));
  demand(Number.isSafeInteger(credential.signCount)&&credential.signCount>=0&&credential.signCount<=0xffffffff&&typeof credential.backupEligible==="boolean");
  const auth=passkeyBytes(response.response.authenticatorData,128);demand(auth.length===37);
  const head=await authHead(auth,expected,false);
  demand(head.backupEligible===credential.backupEligible&&(credential.signCount===0&&head.signCount===0||head.signCount>credential.signCount));
  const handle=response.response.userHandle;
  if(handle!==undefined&&handle!==null)demand(typeof expected.userHandle==="string"&&handle===expected.userHandle&&passkeyBytes(handle,32).length===32);
  const key=await importKey(passkeyBytes(credential.x,32),passkeyBytes(credential.y,32));
  const signed=concat(auth,await sha256(bytes)),sig=derSignature(passkeyBytes(response.response.signature,72));
  if(!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,sig,signed))return null;
  return head;
 }catch{return null;}
}
export function passkeyRegistrationOptions(expected,accountLabel,credentials=[]){
 demand(passkeyRp(expected?.origin,expected?.rpId)&&passkeyBytes(expected.challenge,32).length===32&&passkeyBytes(expected.userHandle,32).length===32);
 demand(typeof accountLabel==="string"&&accountLabel.length>=1&&accountLabel.length<=254&&Array.isArray(credentials)&&credentials.length<=5);
 for(const id of credentials)passkeyBytes(id,1023);
 return {challenge:expected.challenge,rp:{id:expected.rpId,name:"POPPŌ"},user:{id:expected.userHandle,name:accountLabel,displayName:"POPPŌ"},pubKeyCredParams:[{type:"public-key",alg:-7}],timeout:120000,attestation:"none",authenticatorSelection:{residentKey:"required",requireResidentKey:true,userVerification:"required"},excludeCredentials:credentials.map(id=>({type:"public-key",id}))};
}
export function passkeyAssertionOptions(expected,credentials){
 demand(passkeyRp(expected?.origin,expected?.rpId)&&passkeyBytes(expected.challenge,32).length===32&&Array.isArray(credentials)&&credentials.length>=1&&credentials.length<=5);
 for(const id of credentials)passkeyBytes(id,1023);
 return {challenge:expected.challenge,rpId:expected.rpId,timeout:120000,userVerification:"required",allowCredentials:credentials.map(id=>({type:"public-key",id}))};
}
