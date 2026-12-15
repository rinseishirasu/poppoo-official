// LR10-B: credential-free, exact-scope rehearsal. No network or production writes.
import assert from "node:assert/strict";
import {git} from "./release-renewal.mjs";
import {planFromGit} from "./db-release-plan.mjs";
const pins=Object.freeze({
 "0112_liver_rank_history.sql":"8f54d336b0761aac2868cefffbb27b4582716597",
 "0113_liver_rank_news_jobs.sql":"0bcadaa82fb7a809b2a7404038bede944f197d72"
});
const allowed=p=>[
 ".github/workflows/integrated-check.yml",".github/workflows/liver-rank-check.yml",
 "assets/css/renewal.css","assets/js/pages.js","assets/js/liver-rank.mjs",
 "portal-worker/index.js","portal-worker/tests/reborn-shell.mjs","portal-worker/tests/feature_flags.mjs",
 "scripts/check-liver-rank-browser.mjs","scripts/liver-rank-release-plan.mjs"
].includes(p)||/^docs\/poppoo-liver-rank-[a-z0-9-]+\.md$/.test(p)||/^portal-worker\/liver-rank-[a-z-]+\.mjs$/.test(p)||/^portal-worker\/tests\/liver_rank(?:_[a-z_]+)?\.mjs$/.test(p)||Object.keys(pins).some(name=>p==="portal-worker/migrations/"+name);
const [base,candidate,...extra]=process.argv.slice(2);
assert.equal(extra.length,0);
const changed=git("diff","--name-only","--no-renames",base,candidate).split("\n").filter(Boolean);
assert.ok(changed.length&&changed.every(allowed),"RANK_RELEASE_SCOPE_CHANGED");
for(const [name,blob] of Object.entries(pins)){
 const path="portal-worker/migrations/"+name;
 assert.ok(changed.includes(path),"RANK_MIGRATION_MISSING");
 assert.equal(git("ls-tree",candidate,"--",path),"100644 blob "+blob+"\t"+path,"RANK_MIGRATION_PIN_CHANGED");
}
const plan=planFromGit(base,candidate);
assert.equal(plan.baselineVersion,111);assert.equal(plan.targetVersion,113);
assert.deepEqual(plan.steps.map(s=>s.name),Object.keys(pins));
assert.equal(plan.liveWrites,0);
console.log("RANK_OFFLINE_PLAN_OK",JSON.stringify({...plan,changedFiles:changed.length,applyAuthorized:false}));
