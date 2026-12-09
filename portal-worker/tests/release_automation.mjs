import test from "node:test";
import assert from "node:assert/strict";
import {revision,verifyCandidate,validateInvocation} from "../../scripts/release-automation.mjs";
const idx=n=>'return {hotfixRevision:"renewal-hotfix'+n+'"}';
const change=(filename,status="modified")=>({filename,status});
test("code-only candidate and branch are derived from revision",()=>{
 assert.deepEqual(verifyCandidate([change("portal-worker/index.js"),change("portal-worker/media-compression.mjs")],idx(5),idx(7)),{previous:"renewal-hotfix5",target:"renewal-hotfix7",branch:"development/renewal-hotfix7"});
 for(const p of ["portal-worker/migrations/0097_x.sql","portal-worker/install-v1.sql","data/talents.json",".github/workflows/integrated-check.yml","scripts/release-automation.mjs","assets/js/site.js","portal-worker/../index.js"])assert.throws(()=>verifyCandidate([change("portal-worker/index.js"),change(p)],idx(5),idx(7)),/SCOPE/);
 assert.throws(()=>verifyCandidate([change("portal-worker/index.js","removed")],idx(5),idx(7)),/SCOPE/);
 assert.throws(()=>verifyCandidate([change("portal-worker/index.js")],idx(5),idx(5)),/ADVANCING/);
 assert.throws(()=>revision(idx(5)+idx(7)),/INVALID/);
});
test("manual trusted main only; plan default; apply requires explicit enable and pause",()=>{
 const valid={sha:"a".repeat(40),base:"b".repeat(40),mode:"plan",paused:"false",enabled:"false",attempt:"1",ref:"refs/heads/main",actor:"rinseishirasu",trigger:"rinseishirasu",actions:"true"};
 assert.doesNotThrow(()=>validateInvocation(valid));
 assert.doesNotThrow(()=>validateInvocation({...valid,mode:"apply",paused:"true",enabled:"true"}));
 for(const o of [{ref:"refs/heads/development/test"},{actor:"other",trigger:"other"},{trigger:"other"},{attempt:"2"},{actions:"false"},{sha:"main"},{sha:valid.base},{mode:"apply"},{mode:"apply",enabled:"true"},{mode:"apply",paused:"true"}])assert.throws(()=>validateInvocation({...valid,...o}));
});
