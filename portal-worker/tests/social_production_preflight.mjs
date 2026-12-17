import test from "node:test";
import assert from "node:assert/strict";
import {assertSocialPreflightInvocation} from "../../scripts/social-production-preflight.mjs";
import {socialPlanCertificate as c,assertSocialApplyFrozen} from "../../scripts/social-apply-admission.mjs";
const e={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:"rinseishirasu/poppoo-official/.github/workflows/production-social-apply.yml@refs/heads/main",GITHUB_SHA:"a".repeat(40)};
const git=changed=>(op,a,b)=>op==="rev-parse"?e.GITHUB_SHA:op==="status"?"":op==="merge-base"?(b===c.candidate||a===c.base?a:"wrong"):changed;
test("trusted main permits only release bootstrap files",()=>{assert.doesNotThrow(()=>assertSocialPreflightInvocation(e,c.candidate,git("scripts/social-production-preflight.mjs")));assert.throws(()=>assertSocialPreflightInvocation(e,c.candidate,git("portal-worker/index.js")));assert.throws(()=>assertSocialPreflightInvocation({...e,GITHUB_RUN_ATTEMPT:"2"},c.candidate,git("")));assert.throws(()=>assertSocialPreflightInvocation(e,"b".repeat(40),git("")));assert.throws(assertSocialApplyFrozen,/NOT_CERTIFIED/)});
