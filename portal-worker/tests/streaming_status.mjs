import test from "node:test";
import assert from "node:assert/strict";
import {estimateStreamingStatus as status} from "../streaming-status.mjs";
const row={published:true,date:"2026-12-13",time:"23:30",endDate:"2026-12-14",endTime:"01:00"};
const start=Date.parse("2026-12-13T23:30:00+09:00"),end=Date.parse("2026-12-14T01:00:00+09:00");
test("JST half-open interval including midnight",()=>{assert.equal(status(row,start-1),"scheduled");assert.equal(status(row,start),"estimated");assert.equal(status(row,end-1),"estimated");assert.equal(status(row,end),"ended");});
test("unpublished and cancelled never estimate",()=>{for(const patch of [{published:false},{published:undefined},{recurrenceCancelled:true},{cancelled:true}])assert.equal(status({...row,...patch},start),"unavailable");});
test("unknown or invalid endpoints never estimate",()=>{for(const patch of [{endTime:""},{endDate:"2026-02-30"},{endDate:row.date},{time:"24:00"},{endDate:undefined}])assert.equal(status({...row,...patch},start),"unknown");assert.equal(status(row,NaN),"unavailable");});

import {resolveStreamingStatus as resolve} from "../streaming-status.mjs";
const owned={...row,id:"occurrence",memberId:"member-a"};
const op={scheduleId:owned.id,memberId:owned.memberId,state:"started",recordedAt:start-60000,expiresAt:end+60000};
const check=(patch={})=>resolve({schedule:owned,now:start,eligible:true,operation:op,...patch});
test("self-reported start overrides schedule including early start and extension",()=>{assert.equal(check({now:start-1}),"self-reported");assert.equal(check({now:end}),"self-reported");assert.equal(check({now:op.expiresAt}),"ended");});
test("explicit end suppresses same occurrence estimate",()=>{assert.equal(check({operation:{...op,state:"ended",recordedAt:start}}),"ended");assert.equal(check({operation:null}),"estimated");});
test("eligibility and publication override all operations",()=>{assert.equal(check({eligible:false}),"unavailable");assert.equal(check({eligible:undefined}),"unavailable");for(const patch of [{published:false},{recurrenceCancelled:true},{cancelled:true}])assert.equal(check({schedule:{...owned,...patch}}),"unavailable");});
test("invalid, future or unrelated operations fail closed",()=>{for(const patch of [{scheduleId:"other"},{memberId:"other"},{recordedAt:start+1},{expiresAt:op.recordedAt},{state:"invalid"},{expiresAt:undefined}])assert.equal(check({operation:{...op,...patch}}),"unknown");});
