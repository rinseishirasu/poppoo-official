// Conservative opt-in CI selection. No credentials, network calls, or writes.
import {execFileSync} from "node:child_process";
import {appendFileSync} from "node:fs";
import assert from "node:assert/strict";

export function classify(event,ref,records){
 // Release branches and manually dispatched runs never use the fast path.
 if(event!=="push"||!/^development\/ci-fast-[a-z0-9-]+$/.test(ref)||!Array.isArray(records)||!records.length)return "full";
 // Only regular modifications/additions to documentation and existing mail
 // module/test families are eligible. All other paths, deletes, renames,
 // workflow changes, public data, migrations and unknown changes run full.
 return records.every(({status,path})=>(
  (["A","M"].includes(status)&&/^docs\/[a-zA-Z0-9_/-]+\.md$/.test(path))||
  (status==="M"&&/^portal-worker\/(?:mail-[a-z0-9-]+\.mjs|tests\/mail_[a-z0-9_]+\.mjs)$/.test(path))
 ))?"fast":"full";
}
export function parseDiff(raw){
 if(!raw)return [];
 const parts=raw.split("\0");
 if(parts.pop()!==""||parts.length%2!==0)throw Error("Invalid diff");
 const rows=[];
 for(let i=0;i<parts.length;i+=2)rows.push({status:parts[i],path:parts[i+1]});
 return rows;
}
function selfTest(){
 const fast="development/ci-fast-mail",m=path=>({status:"M",path});
 const docs=m("docs/mail-general-release.md"),mail=m("portal-worker/mail-registry.mjs");
 assert.equal(classify("push",fast,[docs,mail]),"fast");
 for(const p of ["portal-worker/index.js","portal-worker/migrations/0104_mail_route_attestations.sql","data/talents.json","assets/js/site.js",".github/workflows/integrated-check.yml","scripts/check-renewal-browser.mjs","portal-worker/media-compression.mjs","unknown.txt"])assert.equal(classify("push",fast,[mail,m(p)]),"full",p);
 assert.equal(classify("push",fast,[{status:"D",path:docs.path}]),"full");
 assert.equal(classify("push",fast,[{status:"R100",path:docs.path}]),"full");
 assert.equal(classify("push",fast,[]),"full");
 assert.equal(classify("workflow_dispatch",fast,[mail]),"full");
 assert.equal(classify("push","development/db-release-0104",[mail]),"full");
 assert.deepEqual(parseDiff("M\0docs/test.md\0"),[m("docs/test.md")]);
 assert.throws(()=>parseDiff("M\0docs/test.md"));
 console.log("CI_SCOPE_SELF_TEST_OK");
}
if(process.argv.includes("--self-test"))selfTest();
else{
 let scope="full";
 try{
  const event=process.env.GITHUB_EVENT_NAME||"",ref=process.env.GITHUB_REF_NAME||"";
  if(event==="push"&&/^development\/ci-fast-[a-z0-9-]+$/.test(ref)){
   // Compare the whole candidate against current main, not just last push.
   const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:8*1024*1024});
   git("merge-base","--is-ancestor","refs/remotes/origin/main","HEAD");
   scope=classify(event,ref,parseDiff(git("diff","--name-status","-z","--no-renames","refs/remotes/origin/main","HEAD")));
  }
 }catch{console.log("CI_SCOPE_FALLBACK_FULL");}
 console.log("CI_SCOPE="+scope);
 appendFileSync(process.env.GITHUB_OUTPUT,"scope="+scope+"\n");
}
