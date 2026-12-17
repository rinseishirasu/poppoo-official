// Verify deployed public artifacts without sending any analytics events.
import {createHash} from "node:crypto";
const demand=(v,k)=>{if(!v)throw Error(k)};
const origin="https://poppoo.jp";
const tag='<script defer src="assets/js/analytics-consent.js" data-poppoo-analytics="G-Z945P64FF8"></script>';
const hash=s=>createHash("sha256").update(s).digest("hex");
export async function verifySocialAnalytics({readText,expectedScript,publicPaths=["/","/policy.html","/news.html","/talents.html"],excludedPaths=["/contact.html","/audition.html"]}){
 demand(typeof readText==="function"&&typeof expectedScript==="string"&&expectedScript.includes('const id="G-Z945P64FF8"')&&publicPaths.includes("/")&&publicPaths.includes("/policy.html"),"SOCIAL_ANALYTICS_CONTEXT");
 for(const path of publicPaths){
  demand(/^\/(?:[a-z-]+\.html)?$/.test(path),"SOCIAL_ANALYTICS_PATH");
  const html=await readText(origin+path);
  demand(typeof html==="string"&&html.split(tag).length===2&&!html.includes("googletagmanager.com/gtag/js"),"SOCIAL_ANALYTICS_TAG");
  if(path==="/policy.html")demand(html.includes("Google Analytics 4")&&html.includes("同意した場合に限り")&&html.includes("計測対象外"),"SOCIAL_ANALYTICS_POLICY");
 }
 for(const path of excludedPaths){
  demand(["/contact.html","/audition.html"].includes(path),"SOCIAL_ANALYTICS_EXCLUDED_PATH");
  const html=await readText(origin+path);demand(typeof html==="string"&&!html.includes("data-poppoo-analytics")&&!html.includes("googletagmanager.com/gtag/js"),"SOCIAL_ANALYTICS_EXCLUSION");
 }
 const script=await readText(origin+"/assets/js/analytics-consent.js");
 demand(typeof script==="string"&&hash(script)===hash(expectedScript),"SOCIAL_ANALYTICS_SCRIPT_DRIFT");
 return Object.freeze({verified:true,measurementId:"G-Z945P64FF8",analyticsEventsSent:0});
}
