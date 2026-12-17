import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import vm from "node:vm";
const code=readFileSync(new URL("../assets/js/analytics-consent.js",import.meta.url),"utf8");
const key="poppoo.analytics.consent.v1",id="G-Z945P64FF8";
function fixture({url="https://poppoo.jp/share-news-example.html?utm_source=x&utm_medium=social&utm_campaign=social_link&email=private%40example.com",stored=null}={}){
 const nodes=[],writes=[],storage=new Map(stored===null?[]:[[key,stored]]),listeners={};
 function node(tag){const n={tag,style:{},children:[],handlers:{},attributes:{},append(...xs){this.children.push(...xs)},setAttribute(k,v){this.attributes[k]=v},addEventListener(k,v){this.handlers[k]=v},focus(){}};nodes.push(n);return n}
 const document={currentScript:{dataset:{poppooAnalytics:id}},documentElement:{lang:"ja"},body:node("body"),head:node("head"),referrer:"https://portal.poppoo.jp/admin?token=private",createElement:node,get cookie(){return "_ga=old; other=keep"},set cookie(v){writes.push(v)}};
 const u=new URL(url);let reloads=0;
 const location={origin:u.origin,pathname:u.pathname,search:u.search,reload(){reloads++}};
 const window={addEventListener(k,v){listeners[k]=v}};
 const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
 const c=vm.createContext({document,window,localStorage,location,URL,URLSearchParams,Date});
 const run=()=>vm.runInContext(code,c);
 const click=label=>nodes.find(n=>n.tag==="button"&&n.textContent===label).handlers.click();
 return {document,window,storage,writes,run,click,network:()=>document.head.children.filter(n=>n.tag==="script"),reloads:()=>reloads};
}
test("GA01 no Google script until explicit consent; only one load and sanitized campaign",()=>{
 const f=fixture();f.run();assert.equal(f.network().length,0);assert.equal(f.window["ga-disable-"+id],true);
 f.click("同意する");assert.equal(f.network().length,1);assert.equal(f.storage.get(key),"granted");
 assert.equal(f.network()[0].src,"https://www.googletagmanager.com/gtag/js?id="+id);
 const commands=f.window.dataLayer.map(x=>Array.from(x));const conf=commands.find(x=>x[0]==="config")[2];assert.equal(conf.allow_google_signals,false);assert.equal(conf.allow_ad_personalization_signals,false);assert.equal(conf.cookie_domain,"none");assert.equal(conf.page_location,"https://poppoo.jp/share-news-example.html?utm_source=x&utm_medium=social&utm_campaign=social_link");assert.equal(conf.page_referrer,"https://portal.poppoo.jp");assert.equal(commands[0][2].analytics_storage,"denied");assert.equal(commands[1][2].ad_user_data,"denied");f.run();assert.equal(f.network().length,1);f.click("アクセス解析設定");f.click("拒否する");assert.equal(f.storage.get(key),"denied");assert.equal(f.window["ga-disable-"+id],true);assert.equal(f.reloads(),1);assert.ok(f.writes.every(x=>x.startsWith("_ga=")));
});

test("GA02 deny or nonpublic host/path cannot load Google",()=>{
 const f=fixture({stored:"denied"});f.run();assert.equal(f.network().length,0);
 for(const url of ["https://portal.poppoo.jp/","https://poppoo.jp/admin.html","https://poppoo.jp/contact.html","https://poppoo.jp/audition.html","https://rinseishirasu.github.io/poppoo-official/"]){const x=fixture({url,stored:"granted"});x.run();assert.equal(x.network().length,0);assert.equal(x.document.body.children.length,0);}
});
test("GA03 production artifact injection includes future detail pages, policy, excludes private pages and rejects duplicates",()=>{
 const dir=mkdtempSync(join(tmpdir(),"poppoo-ga-"));
 try{
  mkdirSync(join(dir,"assets/js"),{recursive:true});writeFileSync(join(dir,"assets/js/analytics-consent.js"),code);
  const plain="<html><head></head><body></body></html>",policy=plain.replace("<body>","<body>ぽっぽー運営が独自にアクセス解析ツール等を導入する場合は、その内容に応じて本ページで案内します。");
  const included=["index.html","policy.html","lang-en.html","share-member-future.html","share-news-new.html"],excluded=["admin.html","contact.html","audition.html","unknown.html"];
  for(const name of [...included,...excluded])writeFileSync(join(dir,name),name==="policy.html"?policy:plain);
  const script=fileURLToPath(new URL("./inject-public-analytics.py",import.meta.url));
  execFileSync("python3",[script,dir]);
  for(const name of included)assert.equal(readFileSync(join(dir,name),"utf8").split('data-poppoo-analytics="'+id+'"').length,2);
  for(const name of excluded)assert.equal(readFileSync(join(dir,name),"utf8"),plain);
  assert.match(readFileSync(join(dir,"policy.html"),"utf8"),/Google Analytics 4/);
  assert.throws(()=>execFileSync("python3",[script,dir],{stdio:"pipe"}));
 }finally{rmSync(dir,{recursive:true,force:true})}
});
