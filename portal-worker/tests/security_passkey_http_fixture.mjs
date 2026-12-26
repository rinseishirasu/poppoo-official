// Local-only Worker/D1 test fixture; no network calls or actual user credentials.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {createHash,timingSafeEqual} from "node:crypto";
import worker,{hashPassword,readSession} from "../index.js";
import {beginMfaEnrollment,confirmMfaEnrollment,claimMfaAdmission} from "../security-mfa-store.mjs";
import {totpCode} from "../security-mfa-crypto.mjs";
if(!crypto.subtle.timingSafeEqual)crypto.subtle.timingSafeEqual=(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b));
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8");
export const origin="https://portal.example.invalid",email="member@example.invalid",password="Fixture-password-for-WebAuthn-route-tests",csrf="c".repeat(64),otherCsrf="d".repeat(64);
export const hash=v=>createHash("sha256").update(v).digest("hex");
const clock=()=>Math.floor(Date.now()/1000);
export const tokenFrom=r=>r.headers.get("Set-Cookie")?.match(/__Host-poppoo_session=([a-f0-9]{64})/)?.[1]||"";
export const optionsFrom=html=>JSON.parse(html.match(/data-passkey-options="([^"]+)"/)?.[1].replaceAll("&quot;",'"').replaceAll("&#39;","'").replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&"));
export async function httpFixture(){
 const sql=new DatabaseSync(":memory:");
 try{
 sql.exec("PRAGMA foreign_keys=ON;");sql.exec(read("install-v1.sql"));
 for(const name of readdirSync(new URL("migrations/",root)).filter(n=>/^\d{4}_.*\.sql$/.test(n)&&Number(n.slice(0,4))>=10&&Number(n.slice(0,4))<=122).sort())sql.exec(read("migrations/"+name));
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({success:true,results:sql.prepare(q).all(...p)}),first:async col=>{const row=sql.prepare(q).get(...p);return col?row?.[col]??null:row??null;},run:async()=>({success:true,meta:{changes:Number(sql.prepare(q).run(...p).changes)}})});
 const db={prepare:q=>stmt(q),batch:async items=>{sql.exec("BEGIN");try{const out=[];for(const s of items)out.push(await s.all());sql.exec("COMMIT");return out;}catch(e){sql.exec("ROLLBACK");throw e;}}};
 const env={DB:db,PASSWORD_PEPPER:"f1e2d3c4b5a69788".repeat(4),SECURITY_MFA_MASTER_KEY:"0123456789abcdef".repeat(4),SECURITY_PASSKEY_ORIGIN:origin,SECURITY_PASSKEY_RP_ID:new URL(origin).hostname,PORTAL_TEST_MODE:"true",POPPOO_SECURITY_PASSKEY_TEST_ENABLED:"true",POPPOO_SECURITY_MFA_TEST_ENROLLMENT_ENABLED:"true"};
 const passwordHash=await hashPassword(password,env),account={id:"member",role:"member",email,password_hash:passwordHash};
 for(const [id,role,mail,member] of [["system","admin","system@example.invalid",null],[account.id,account.role,account.email,"member-id"],["ordinary","member","ordinary@example.invalid","ordinary-id"]])sql.prepare("INSERT INTO accounts(id,role,email,status,password_hash,member_id) VALUES(?,?,?,'active',?,?)").run(id,role,mail,passwordHash,member);
 const add=(id,token)=>sql.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)").run(hash(token),id,clock()+1800);
 const initial=hash("initial"),token=hash("member-session"),ordinaryToken=hash("ordinary-session");
 add(account.id,initial);add("ordinary",ordinaryToken);
 const session={id:account.id,role:account.role,mailContextHash:hash(initial)},t=clock();
 const m=await beginMfaEnrollment(env,session,passwordHash,t);assert.ok(m);
 const r=await confirmMfaEnrollment(env,session,m.enrollmentId,await totpCode(m.secret,t-30),t);assert.ok(r);
 assert.deepEqual(await claimMfaAdmission(env,account,hash(token),r.recoveryCodes[0],clock()),{status:"verified",method:"recovery"});
 add(account.id,token);
 const factor=sql.prepare("SELECT factor_id FROM security_mfa_factors WHERE account_id=?").get(account.id).factor_id;
 const enrollAdmin=async()=>{
  const a=sql.prepare("SELECT id,role,email,password_hash FROM accounts WHERE id='system'").get();
  const before=hash("admin-initial"),after=hash("admin-mfa-session"),t=clock();add(a.id,before);
  const principal={id:a.id,role:a.role,mailContextHash:hash(before)};
  const pending=await beginMfaEnrollment(env,principal,a.password_hash,t);assert.ok(pending);
  const result=await confirmMfaEnrollment(env,principal,pending.enrollmentId,await totpCode(pending.secret,t-30),t);assert.ok(result);
  assert.deepEqual(await claimMfaAdmission(env,a,hash(after),result.recoveryCodes[0],clock()),{status:"verified",method:"recovery"});add(a.id,after);
  return {token:after,recoveryCodes:result.recoveryCodes,secret:pending.secret};
 };
 const cookies=(session,c)=>[session?"__Host-poppoo_session="+session:"",c?"__Host-poppoo_csrf="+c:""].filter(Boolean).join("; ");
 const post=(path,fields,opts={})=>{
  const body=new URLSearchParams(fields);if(!body.has("csrf"))body.set("csrf",opts.csrf||csrf);
  const from=opts.from||origin;
  return worker.fetch(new Request(origin+path,{method:"POST",headers:{Origin:from,"Sec-Fetch-Site":from===origin?"same-origin":"cross-site","CF-Connecting-IP":opts.ip||"192.0.2.1",Cookie:cookies(opts.token,opts.csrf||csrf)},body}),opts.env||env);
 };
 const get=(path,opts={})=>worker.fetch(new Request(origin+path,{headers:{Cookie:cookies(opts.token,opts.csrf||csrf),Accept:"text/html"}}),opts.env||env);
 const count=(table,where="1")=>sql.prepare("SELECT count(*) n FROM "+table+" WHERE "+where).get().n;
 const proof=t=>sql.prepare("SELECT method,used FROM security_mfa_session_proofs WHERE token_hash=?").get(hash(t));
 return {sql,db,env,account,token,ordinaryToken,factor,enrollAdmin,recoveryCodes:r.recoveryCodes,secret:m.secret,post,get,count,proof,close:()=>sql.close(),readSession:t=>readSession(db,t)};
 }catch(e){sql.close();throw e;}
}
