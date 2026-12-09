import assert from "node:assert/strict";
import {verifyStaticDiff} from "../../scripts/release-hotfix3.mjs";
assert.doesNotThrow(()=>verifyStaticDiff([{filename:"assets/css/appearance.css",status:"modified"}]));
for(const filename of ["portal-worker/index.js","portal-worker/media-publication.mjs","data/talents.json","portal-worker/migrations/0097.sql","assets/images/talents/a.png"])assert.throws(()=>verifyStaticDiff([{filename,status:"modified"}]),/STATIC_SCOPE/);
assert.throws(()=>verifyStaticDiff([{filename:"assets/css/appearance.css",status:"removed"}]),/STATIC_SCOPE/);
console.log("PASS static-only release scope guard");
