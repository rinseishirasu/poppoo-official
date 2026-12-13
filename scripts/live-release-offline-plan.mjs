// Offline candidate rehearsal only. No network, no credentials, no live writes.
import {git,source} from "./release-renewal.mjs";
import {planFromGit} from "./db-release-plan.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
const [base,candidate,...extra]=process.argv.slice(2);
try{
 demand(!extra.length&&/^[a-f0-9]{40}$/.test(base||"")&&/^[a-f0-9]{40}$/.test(candidate||""),"LIVE_OFFLINE_SHA");
 demand(git("merge-base",base,candidate)===base,"LIVE_OFFLINE_ANCESTRY");
 const changed=git("diff","--name-only",base,candidate).split("\n").filter(Boolean);
 demand(!changed.some(p=>p.startsWith("data/")||p==="sitemap.xml"||p.startsWith("share-member-")),"LIVE_OFFLINE_PUBLIC_DATA_CHANGED");
 const oldIndex=source(base,"portal-worker/index.js"),newIndex=source(candidate,"portal-worker/index.js");
 demand(oldIndex.includes('hotfixRevision:"renewal-hotfix22"')&&newIndex.includes('hotfixRevision:"renewal-hotfix23"'),"LIVE_OFFLINE_REVISION");
 for(const marker of ["dbReleaseGateVersion:1","dbReleaseTrackingVersion:1","dbReleaseTrack(env,","if(dbGate&&!dbReleaseHealthRequest(request))","if(dbReleaseGateActive(env))return;"])demand(oldIndex.includes(marker)&&newIndex.includes(marker),"LIVE_OFFLINE_GATE");
 const plan=planFromGit(base,candidate);
 demand(plan.baselineVersion===104&&plan.targetVersion===111&&plan.steps.length===7&&plan.liveWrites===0,"LIVE_OFFLINE_SCOPE");
 console.log("LIVE_OFFLINE_PLAN_OK",JSON.stringify(plan));
}catch(e){console.error("LIVE_OFFLINE_PLAN_STOP",e.message);process.exitCode=1;}
