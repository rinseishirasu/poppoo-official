/* Basic consent mode: no Google request before explicit opt-in. */
(()=>{
 "use strict";
 const id="G-Z945P64FF8",key="poppoo.analytics.consent.v1",disable="ga-disable-"+id;
 const script=document.currentScript;
 const allowed=/^\/(?:|index\.html|(?:about|talents|talent|schedule|anniversary|activity|contents|events|projects|news|news-detail|policy)\.html|lang-(?:en|ko|zh-Hant|zh-Hans|id|th)\.html|share-(?:member|news)-[A-Za-z0-9_-]+\.html)$/;
 if(location.origin!=="https://poppoo.jp"||!allowed.test(location.pathname)||script?.dataset.poppooAnalytics!==id||window.__poppooAnalyticsConsent)return;
 window.__poppooAnalyticsConsent=true;
 window[disable]=true;
 const read=()=>{try{return localStorage.getItem(key);}catch{return null;}};
 const save=v=>{try{localStorage.setItem(key,v);return localStorage.getItem(key)===v;}catch{return false;}};
 let started=false,choice=read();
 const ja=document.documentElement.lang==="ja";
 const labels=ja?{title:"アクセス解析設定",body:"同意すると、サイト改善のためGoogle Analyticsを使用します。拒否しても閲覧できます。",allow:"同意する",deny:"拒否する",settings:"アクセス解析設定",policy:"詳細",failure:"設定を保存できません。計測は停止します。"}:{title:"Analytics preferences",body:"Allow Google Analytics to help improve this site. You can decline and continue browsing.",allow:"Allow",deny:"Decline",settings:"Analytics preferences",policy:"Details",failure:"Could not save your choice. Analytics remains disabled."};
 function locationForAnalytics(){
  const u=new URL(location.origin+location.pathname),q=new URLSearchParams(location.search);
  // Only known public ID and our own fixed campaign values are included.
  if(/^\/(?:talent|news-detail)\.html$/.test(u.pathname)&&/^[A-Za-z0-9_-]{1,128}$/.test(q.get("id")||""))u.searchParams.set("id",q.get("id"));
  if(q.get("utm_source")==="x"&&q.get("utm_medium")==="social"&&q.get("utm_campaign")==="social_link"){u.searchParams.set("utm_source","x");u.searchParams.set("utm_medium","social");u.searchParams.set("utm_campaign","social_link");}
  return u.href;
 }
 function start(){
  if(started||read()!=="granted")return;
  started=true;window[disable]=false;
  window.dataLayer=window.dataLayer||[];
  window.gtag=function(){window.dataLayer.push(arguments);};
  const ads={ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"};
  window.gtag("consent","default",{...ads,analytics_storage:"denied"});
  window.gtag("consent","update",{...ads,analytics_storage:"granted"});
  window.gtag("js",new Date());
  let ref="";try{ref=document.referrer?new URL(document.referrer).origin:"";}catch{}
  window.gtag("config",id,{allow_google_signals:false,allow_ad_personalization_signals:false,send_page_view:true,page_location:locationForAnalytics(),page_referrer:ref,cookie_domain:"poppoo.jp"});
  const external=document.createElement("script");external.async=true;external.src="https://www.googletagmanager.com/gtag/js?id="+id;document.head.append(external);
 }
 function stop(){
  window[disable]=true;
  if(started)window.gtag?.("consent","update",{analytics_storage:"denied",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});
  for(const c of document.cookie.split(";")){
   const name=c.split("=")[0].trim();
   if(!/^_ga(?:_[A-Za-z0-9_]+)?$/.test(name))continue;
   for(const domain of ["","; Domain=poppoo.jp"])document.cookie=name+"=; Max-Age=0; Path=/; Secure; SameSite=Lax"+domain;
  }
 }
 const container=document.createElement("aside");container.setAttribute("aria-label",labels.title);
 container.style.cssText="position:fixed;bottom:12px;left:12px;right:12px;z-index:1000;max-width:440px;margin-left:auto;background:#fff;color:#182b40;border:1px solid #8b9bad;border-radius:12px;padding:12px;box-shadow:0 4px 20px #0002;font:14px/1.5 system-ui,sans-serif;";
 const panel=document.createElement("div"),title=document.createElement("strong"),body=document.createElement("p"),settings=document.createElement("button"),allow=document.createElement("button"),deny=document.createElement("button"),policy=document.createElement("a");
 title.textContent=labels.title;body.textContent=labels.body;settings.textContent=labels.settings;allow.textContent=labels.allow;deny.textContent=labels.deny;policy.textContent=labels.policy;policy.href="/policy.html#privacy";
 for(const b of [settings,allow,deny]){b.type="button";b.style.cssText="margin:4px;padding:8px 12px;min-height:40px;border:1px solid #64748b;border-radius:7px;background:#fff;color:#182b40;cursor:pointer;font:inherit;";}
 settings.setAttribute("aria-expanded","false");
 function show(open){panel.hidden=!open;settings.hidden=open;settings.setAttribute("aria-expanded",String(open));}
 settings.addEventListener("click",()=>{show(true);allow.focus();});
 allow.addEventListener("click",()=>{if(save("granted")){choice="granted";start();show(false);settings.focus();}else{stop();body.textContent=labels.failure;}});
 deny.addEventListener("click",()=>{const saved=save("denied");choice="denied";stop();if(!saved){body.textContent=labels.failure;return;}if(started){location.reload();return;}show(false);settings.focus();});
 window.addEventListener("storage",e=>{if(e.key===key&&e.newValue!=="granted"){stop();if(started)location.reload();else show(e.newValue!=="denied");}});
 panel.append(title,body,allow,deny,policy);container.append(settings,panel);document.body.append(container);
 show(choice!=="granted"&&choice!=="denied");
 if(choice==="granted")start();
})();
