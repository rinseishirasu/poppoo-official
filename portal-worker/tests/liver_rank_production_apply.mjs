import test from "node:test";
import assert from "node:assert/strict";
import {rankApply,assertRankApplyInvocation} from "../../scripts/liver-rank-production-apply.mjs";
const candidate="b".repeat(40);
const env={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:"a".repeat(40),GITHUB_WORKFLOW_REF:"rinseishirasu/poppoo-official/.github/workflows/production-liver-rank-apply.yml@refs/heads/main",DB_RELEASE_ENABLED:"true",RANK_APPLY_CONFIRMATION:"APPLY LIVER RANK 0113"};
test("valid invocation still cannot apply",()=>{assert.doesNotThrow(()=>assertRankApplyInvocation(env,candidate));assert.throws(()=>rankApply(env,candidate),/RANK_APPLY_NOT_CERTIFIED/);});
for(const key of Object.keys(env))test("reject invalid "+key,()=>assert.throws(()=>rankApply({...env,[key]:"invalid"},candidate),/RANK_(TRUSTED_MAIN_ONLY|SHA|APPLY_EXPLICIT_AUTHORIZATION)/));
test("reject invalid candidate",()=>assert.throws(()=>rankApply(env,"invalid"),/RANK_SHA/));
test("reject same candidate",()=>assert.throws(()=>rankApply(env,env.GITHUB_SHA),/RANK_SHA/));
