import test from "node:test";
import assert from "node:assert/strict";
import {projectStreamingStatus as project} from "../streaming-public-projection.mjs";
const now=Date.parse("2026-12-13T20:30:00+09:00");
const schedule={id:"s",memberId:"m",published:true,date:"2026-12-13",time:"20:00",endDate:"2026-12-13",endTime:"22:00"};
const operation={scheduleId:"s",memberId:"m",state:"started",revision:2,recordedAt:now-1000,expiresAt:now+1000};
const viewing={scheduleId:"s",memberId:"m",revision:1,sessionRevision:1,recordedAt:now-2000,url:"https://reality.app/viewer/123?ref=fixture"};
const base={schedule,now,eligible:true,operation,viewing,watchEnabled:true};
test("only a current self-reported session with an eligible URL enables viewing",()=>{
 assert.deepEqual(project(base),{state:"self-reported",nowStreaming:true,watchUrl:"https://reality.app/viewer/123"});
 assert.deepEqual(project({...base,operation:null}),{state:"estimated",nowStreaming:true,watchUrl:null});
 assert.equal(project({...base,watchEnabled:false}).watchUrl,null);
 for(const v of [null,{...viewing,url:null},{...viewing,url:"https://evil.invalid"},{...viewing,memberId:"other"},{...viewing,scheduleId:"other"},{...viewing,sessionRevision:3},{...viewing,recordedAt:now+1}])assert.equal(project({...base,viewing:v}).watchUrl,null);
});
test("end, expiry, unpublishing and ineligibility remove both tag and link",()=>{
 for(const input of [{...base,now:operation.expiresAt},{...base,operation:{...operation,state:"ended"}},{...base,eligible:false},{...base,schedule:{...schedule,published:false}},{...base,schedule:{...schedule,recurrenceCancelled:true}}]){
  const p=project(input);assert.equal(p.nowStreaming,false);assert.equal(p.watchUrl,null);
 }
});
test("ad hoc uses the same self-report condition without a scheduled interval",()=>{
 const adHoc={...schedule,id:"adhoc-fixture",date:undefined,time:undefined,endDate:undefined,endTime:undefined};
 assert.equal(project({...base,schedule:adHoc,operation:null}).watchUrl,null);
 assert.equal(project({...base,schedule:adHoc,operation:{...operation,scheduleId:adHoc.id},viewing:{...viewing,scheduleId:adHoc.id}}).watchUrl,"https://reality.app/viewer/123");
});
