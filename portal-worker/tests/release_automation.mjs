import test from "node:test";
import assert from "node:assert/strict";
import {revision,verifyCandidate,validateInvocation,assertRequestPolicy} from "../../scripts/release-automation.mjs";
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
 const valid={sha:"a".repeat(40),base:"b".repeat(40),mode:"plan",paused:"false",enabled:"false",attempt:"1",ref:"refs/heads/main",actor:"rinseishirasu",trigger:"rinseishirasu",actions:"true",event:"workflow_dispatch",repository:"rinseishirasu/poppoo-official"};
 assert.doesNotThrow(()=>validateInvocation(valid));
 assert.doesNotThrow(()=>validateInvocation({...valid,mode:"apply",paused:"true",enabled:"true"}));
 for(const o of [{ref:"refs/heads/development/test"},{actor:"other",trigger:"other"},{trigger:"other"},{attempt:"2"},{actions:"false"},{event:"push"},{repository:"another/project"},{sha:"main"},{sha:valid.base},{mode:"apply"},{mode:"apply",enabled:"true"},{mode:"apply",paused:"true"}])assert.throws(()=>validateInvocation({...valid,...o}));
});

test("plan can never write and apply permits only exact code upload and release refs",()=>{
 const sha="a".repeat(40),target="renewal-hotfix7",worker="/workers/scripts/poppoo-member-portal",db="/d1/database/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/query";
 const req=(o)=>assertRequestPolicy({mode:"plan",service:"cf",sha,target,...o});
 const post={service:"gh",method:"POST",path:"/git/refs",body:{sha,ref:"refs/tags/poppoo-release-attempt/"+target}};
 const patch={service:"gh",method:"PATCH",path:"/git/refs/heads/main",body:{sha,force:false}};
 assert.doesNotThrow(()=>req({path:worker+"/settings"}));
 assert.doesNotThrow(()=>req({path:db,method:"POST",body:{sql:"PRAGMA foreign_key_check"}}));
 assert.doesNotThrow(()=>req({path:db,method:"POST",body:{sql:"SELECT COUNT(*) AS n FROM publication_jobs WHERE state='processing'"}}));
 for(const o of [{path:worker,method:"PUT",body:new FormData()},post,patch,{path:db,method:"POST",body:{sql:"DELETE FROM members"}},{path:db,method:"POST",body:{sql:"PRAGMA foreign_key_check",params:[]}},{path:worker+"/settings",method:"PATCH",body:{}}])assert.throws(()=>req(o),/FORBIDDEN/);
 for(const o of [post,patch,{path:worker,method:"PUT",body:new FormData()}])assert.doesNotThrow(()=>req({...o,mode:"apply"}));
 for(const o of [{...patch,body:{sha,force:true}},{...patch,body:{sha:"b".repeat(40),force:false}},{...post,body:{sha,ref:"refs/tags/other"}},{path:worker+"/settings",method:"PATCH",body:{}},{path:db,method:"POST",body:{sql:"UPDATE members SET x=1"}},{path:"/storage/kv/namespaces/abc/values/x",method:"PUT",body:"x"}])assert.throws(()=>req({...o,mode:"apply"}),/FORBIDDEN/);
});
