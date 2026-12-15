// LR10-C1: fail-closed admission shell. No live transport or credentials.
import {pathToFileURL} from "node:url";
import {assertInvocation} from "./liver-rank-production-plan.mjs";
import {assertRankApplyFrozen} from "./liver-rank-apply-preflight.mjs";
export function assertRankApplyInvocation(e,candidate){
 assertInvocation(e,candidate);
 if(e.GITHUB_WORKFLOW_REF!=="rinseishirasu/poppoo-official/.github/workflows/production-liver-rank-apply.yml@refs/heads/main"||e.DB_RELEASE_ENABLED!=="true"||e.RANK_APPLY_CONFIRMATION!=="APPLY LIVER RANK 0113") throw Error("RANK_APPLY_EXPLICIT_AUTHORIZATION");
}
export function rankApply(e,candidate){
 assertRankApplyInvocation(e,candidate);
 assertRankApplyFrozen();
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{rankApply(process.env,process.argv[2]);}catch(e){console.error("RANK_APPLY_STOP",/^RANK_[A-Z0-9_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;}
}
