import test from "node:test";
import assert from "node:assert/strict";
import {estimateStreamingStatus as status} from "../streaming-status.mjs";
const row={published:true,date:"2026-12-13",time:"23:30",endDate:"2026-12-14",endTime:"01:00"};
const start=Date.parse("2026-12-13T23:30:00+09:00"),end=Date.parse("2026-12-14T01:00:00+09:00");
test("JST half-open interval including midnight",()=>{assert.equal(status(row,start-1),"scheduled");assert.equal(status(row,start),"estimated");assert.equal(status(row,end-1),"estimated");assert.equal(status(row,end),"ended");});
test("unpublished and cancelled never estimate",()=>{for(const patch of [{published:false},{published:undefined},{recurrenceCancelled:true},{cancelled:true}])assert.equal(status({...row,...patch},start),"unavailable");});
test("unknown or invalid endpoints never estimate",()=>{for(const patch of [{endTime:""},{endDate:"2026-02-30"},{endDate:row.date},{time:"24:00"},{endDate:undefined}])assert.equal(status({...row,...patch},start),"unknown");assert.equal(status(row,NaN),"unavailable");});
