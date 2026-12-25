// Synthetic WebAuthn authenticator fixture using genuine WebCrypto ES256 keys.
import {passkeyBase64,passkeyBytes,passkeyChallenge,passkeyUserHandle} from "../security-passkey-crypto.mjs";
const enc=new TextEncoder();
const concat=(...v)=>new Uint8Array(Buffer.concat(v.map(x=>Buffer.from(x))));
const bytes=(...v)=>Uint8Array.from(v);
const digest=async b=>new Uint8Array(await crypto.subtle.digest("SHA-256",b));
const prefix=(major,n)=>n<24?bytes((major<<5)|n):n<256?bytes((major<<5)|24,n):bytes((major<<5)|25,n>>8,n&255);
export function cbor(v){
 if(typeof v==="number")return prefix(v>=0?0:1,v>=0?v:-1-v);
 if(typeof v==="string"){const b=enc.encode(v);return concat(prefix(3,b.length),b);}
 if(v instanceof Uint8Array)return concat(prefix(2,v.length),v);
 if(v instanceof Map)return concat(prefix(5,v.size),...[...v].flatMap(([k,x])=>[cbor(k),cbor(x)]));
 throw Error("Unsupported fixture CBOR");
}
function counter(n){const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n);return b;}
const u16=n=>bytes(n>>8,n&255);
function der(raw){
 const int=v=>{
  let i=0;while(i<v.length-1&&v[i]===0)i++;
  let b=v.subarray(i);if(b[0]&128)b=concat(bytes(0),b);
  return concat(bytes(2,b.length),b);
 };
 const payload=concat(int(raw.subarray(0,32)),int(raw.subarray(32,64)));
 return concat(bytes(0x30,payload.length),payload);
}
export async function passkeyFixture(){
 const key=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
 const jwk=await crypto.subtle.exportKey("jwk",key.publicKey);
 const credentialId=passkeyBase64(crypto.getRandomValues(new Uint8Array(32)));
 const makeExpected=(challenge=passkeyChallenge(),factor="1".repeat(64))=>({origin:"https://portal.example.invalid",rpId:"portal.example.invalid",challenge,userHandle:passkeyUserHandle(factor)});
 const expected=makeExpected();
 const credential={credentialId,x:jwk.x,y:jwk.y,signCount:0,backupEligible:true,backedUp:false};
 const cose=new Map([[1,2],[3,-7],[-1,1],[-2,passkeyBytes(jwk.x,32)],[-3,passkeyBytes(jwk.y,32)]]);
 const head=async(e,flags,count)=>concat(await digest(enc.encode(e.rpId)),bytes(flags),counter(count));
 const client=(e,type,changes={})=>enc.encode(JSON.stringify({type,challenge:e.challenge,origin:e.origin,crossOrigin:false,...changes}));
 const registration=async(e=expected,{flags=0x4d,count=0,rawId=credentialId,id=rawId,keyMap=cose,clientChanges={},fmt="none",attStmt=new Map(),append=bytes(),attestationBytes=null}={})=>{
  const idBytes=passkeyBytes(credentialId,1023);
  const auth=concat(await head(e,flags,count),new Uint8Array(16),u16(idBytes.length),idBytes,cbor(keyMap),append);
  const attestation=attestationBytes??cbor(new Map([["fmt",fmt],["authData",auth],["attStmt",attStmt]]));
  return {id,rawId,type:"public-key",response:{clientDataJSON:passkeyBase64(client(e,"webauthn.create",clientChanges)),attestationObject:passkeyBase64(attestation)}};
 };
 const assertion=async(e=expected,{flags=0x0d,count=1,rawId=credentialId,id=rawId,clientChanges={},handle=e.userHandle,signingKey=key.privateKey,append=bytes(),signature=null}={})=>{
  const auth=concat(await head(e,flags,count),append),cd=client(e,"webauthn.get",clientChanges);
  const sig=signature??der(new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},signingKey,concat(auth,await digest(cd)))));
  return {id,rawId,type:"public-key",response:{clientDataJSON:passkeyBase64(cd),authenticatorData:passkeyBase64(auth),signature:passkeyBase64(sig),userHandle:handle}};
 };
 return {key,cose,expected,makeExpected,credential,registration,assertion};
}
