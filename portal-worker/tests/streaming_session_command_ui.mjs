import test from "node:test";
import assert from "node:assert/strict";
import {streamingControlContent} from "../streaming-session-ui.mjs";
import {validateStreamingCommandForm as valid} from "../streaming-session-command.mjs";
const path=a=>"/schedule/live/"+a;
const fields={id:"fixture",requestId:"request-1",revision:"sha",expectedRevision:"1"};
const form=(p={})=>new URLSearchParams({...fields,...p});
test("end requires one explicit confirmation, malformed and repeated fields denied",()=>{
 assert.equal(valid(form(),path("end")),false);
 assert.equal(valid(form({confirm:"yes"}),path("end")),true);
 const dup=form({confirm:"yes"});dup.append("confirm","no");assert.equal(valid(dup,path("end")),false);
 assert.equal(valid(form({confirm:"no"}),path("end")),false);
 assert.equal(valid(form({expectedRevision:"9999999999999999"}),path("extend")),false);
 assert.equal(valid(form({minutes:"0x1e"}),path("extend")),false);
 assert.equal(valid(form({minutes:"30"}),path("extend")),true);
 assert.equal(valid(form(),path("start")),false);
 assert.equal(valid(form({expectedRevision:"0"}),path("start")),true);
});
test("offline and active controls are mutually exclusive; escape user text",()=>{
 let i=0;const opts={revision:'"><script>',requestId:()=>"r"+(++i),now:0};
 const offline=streamingControlContent({...opts,active:null,candidates:[{id:"fixture",date:"2026-12-13",time:"20:00",title:"<script>bad</script>"}]});
 assert.match(offline,/action="\/schedule\/live\/start"/);assert.match(offline,/action="\/schedule\/live\/adhoc"/);assert.doesNotMatch(offline,/<script>/);assert.doesNotMatch(offline,/action="\/schedule\/live\/end"/);
 const active=streamingControlContent({...opts,active:{scheduleId:"adhoc-fixture",revision:2,expiresAt:3600000},candidates:[]});
 assert.match(active,/name="confirm" value="yes" required/);assert.match(active,/action="\/schedule\/live\/extend"/);assert.match(active,/action="\/schedule\/live\/end"/);assert.doesNotMatch(active,/action="\/schedule\/live\/adhoc"/);
});

test("URL form is available only during an active session and escapes values",()=>{
 const opts={revision:"sha",requestId:()=>"fixture",now:0,candidates:[],viewing:{revision:2,url:'https://reality.app/viewer/123'}};
 const active={scheduleId:"adhoc-fixture",revision:3,expiresAt:3600000};
 const html=streamingControlContent({...opts,active});
 assert.match(html,/name="urlRevision" value="2"/);
 assert.match(html,/name="sessionRevision" value="3"/);
 assert.match(html,/視聴URLを保存する/);
 assert.match(html,/視聴URLを削除する/);
 assert.doesNotMatch(streamingControlContent({...opts,active:null}),/action="\/schedule\/live\/url"/);
 assert.doesNotMatch(streamingControlContent({...opts,active,viewing:null}),/action="\/schedule\/live\/url"/);
 assert.doesNotMatch(streamingControlContent({...opts,active,viewing:{revision:0,url:null}}),/視聴URLを削除する/);
});
