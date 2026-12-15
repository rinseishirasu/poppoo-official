import test from "node:test";
import assert from "node:assert/strict";
import {classifyExit,interrupted} from "../../scripts/liver-rank-exit-review.mjs";
const base={normal:false,strict:true,owner:interrupted.runId,active:0,retained:8,healthMatches:true};
test("strict candidate requires exit and barrier",()=>assert.equal(classifyExit(base),"worker-exit-and-barrier"));
test("normal candidate only requires opening barrier",()=>assert.equal(classifyExit({...base,normal:true,strict:false}),"barrier-open-only"));
test("normal and open requires no writes",()=>assert.equal(classifyExit({...base,normal:true,strict:false,owner:null}),"already-open"));
test("health mismatch is not actionable",()=>assert.equal(classifyExit({...base,healthMatches:false}),"health-mismatch"));
test("other owner, active writers, strict open or retained drift are rejected",()=>{for(const x of [{owner:"123"},{active:1},{owner:null},{retained:7},{normal:true}])assert.throws(()=>classifyExit({...base,...x}),/RANK_EXIT_/);});
