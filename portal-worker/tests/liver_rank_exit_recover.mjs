import test from "node:test";
import assert from "node:assert/strict";
import {assertDetachedExit,assertOpenReceipt} from "../../scripts/liver-rank-exit-recover.mjs";
const meta={main_module:"index.js",compatibility_date:"2026-12-01",compatibility_flags:[]};
const base={ids:["new","old"],active:"old",detail:{...meta,id:"new",created_on:"2026-12-15T13:49:00Z"},source:{...meta,id:"old",created_on:"2026-12-15T13:47:00Z"}};
test("exact newer detached version only",()=>{assertDetachedExit(base);for(const x of [{ids:["new","other","old"]},{detail:{...base.detail,created_on:"2026-12-15T13:51:00Z"}},{detail:{...base.detail,compatibility_flags:["unknown"]}}])assert.throws(()=>assertDetachedExit({...base,...x}),/RANK_EXIT_/);});
test("primary atomic reopen receipt required",()=>{const row={success:true,meta:{served_by_primary:true},results:[{owner:null,epoch:6}]};assertOpenReceipt([row]);for(const x of [{...row,meta:{}},{...row,results:[{owner:"other",epoch:6}]},{...row,results:[{owner:null,epoch:7}]}])assert.throws(()=>assertOpenReceipt([x]),/RANK_EXIT_/);});
