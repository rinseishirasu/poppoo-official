// Read-only GitHub attestation. This job has no Cloudflare access.
import {appendFileSync} from "node:fs";
import {request} from "./release-renewal.mjs";
import {base,candidate} from "./consolidated-offline-plan.mjs";
import {branch,prepareConsolidatedRelease,verifyConsolidatedRemote} from "./consolidated-release-profile.mjs";
const repo="rinseishirasu/poppoo-official";
const e=process.env;
try{
 if(process.argv.length!==2||e.GITHUB_ACTIONS!=="true"||e.GITHUB_REPOSITORY!==repo||
    e.GITHUB_REF!=="refs/heads/development/consolidated-update-20261226"||!e.GITHUB_TOKEN||!e.GITHUB_STEP_SUMMARY)throw Error("STAGE_CONTEXT");
 const prepared=prepareConsolidatedRelease(base,candidate);
 const reads=new Set(["/git/ref/heads/main","/git/ref/heads/"+branch,"/compare/"+base+"..."+candidate,
  "/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push"]);
 const gh=async(path,opts)=>{
  if(!reads.has(path)&&!/^\/actions\/runs\/[1-9][0-9]*\/jobs$/.test(path))throw Error("STAGE_READ_SCOPE");
  if(opts?.body!==undefined||(opts?.method||"GET")!=="GET")throw Error("STAGE_MUTATION");
  return request("https://api.github.com",e.GITHUB_TOKEN,"/repos/"+repo+path,{label:"STAGE_READ"});
 };
 const ci=await verifyConsolidatedRemote(gh,prepared);
 const report={base,candidate,branch,ci,files:prepared.files.length,modules:prepared.modules.length,
  migrations:prepared.migrations.length,liveWrites:0,productionAuthorized:false};
 console.log("CONSOLIDATED_RELEASE_STAGED",JSON.stringify(report));
 const lines=["## 統合リリース候補の照合","",
  "専用ブランチ "+branch+" の CI #"+ci+" と対象コミットを確認しました。",
  "","- main 基準 "+base,"- 候補 "+candidate,
  "- 対象82ファイル（通常67、追加15）",
  "- Workerモジュール "+prepared.modules.length+" 本、DB移行 "+prepared.migrations.length+" 件",
  "- 実環境への書き込みなし。本番適用は未承認。","",
  "| 種別 | パス | Git オブジェクトID |","| --- | --- | --- |"];
 for(const f of prepared.files)lines.push("| "+f.status+" | "+f.path+" | "+f.sha+" |");
 appendFileSync(e.GITHUB_STEP_SUMMARY,lines.join("\n")+"\n");
}catch(e){
 console.error("CONSOLIDATED_RELEASE_STOP",/^[A-Z0-9_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");
 process.exitCode=1;
}
