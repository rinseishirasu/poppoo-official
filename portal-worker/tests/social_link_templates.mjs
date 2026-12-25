import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {classifyAdditive} from "../../scripts/db-release-plan.mjs";
import {SOCIAL_DEFAULT_TEMPLATES,validateSocialTemplate,renderSocialTemplate,socialTemplatesReady,readSocialTemplate,saveSocialTemplate,listSocialTemplateHistory} from "../social-link-templates.mjs";
const now=1800000000,ddl=readFileSync(new URL("../migrations/0116_social_link_templates.sql",import.meta.url),"utf8");
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 const stmt=(q,p=[])=>({bind:(...v)=>stmt(q,v),all:async()=>({results:sql.prepare(q).all(...p)}),first:async()=>sql.prepare(q).get(...p)});
 return {sql,db:{prepare:q=>stmt(q)}};
}
test("SL05 additive schema, immutable defaults and append-only CAS history",async t=>{
 const f=fixture(t);assert.equal(await socialTemplatesReady(f.db),false);assert.equal(classifyAdditive(ddl).length,2);f.sql.exec(ddl);assert.equal(await socialTemplatesReady(f.db),true);
 const old=await readSocialTemplate(f.db,"news");assert.equal(old.revision,0);assert.equal(old.template,SOCIAL_DEFAULT_TEMPLATES.news);
 const base={kind:"news",template:"新着：{{title}}\n{{url}}\n#POPPŌ",expectedRevision:0,actorId:"admin",now};
 const a=await saveSocialTemplate(f.db,base);assert.equal(a.revision,1);assert.equal(await saveSocialTemplate(f.db,base),null);
 const b=await saveSocialTemplate(f.db,{...base,template:SOCIAL_DEFAULT_TEMPLATES.news,expectedRevision:1});assert.equal(b.revision,2);
 assert.equal((await readSocialTemplate(f.db,"news")).revision,2);assert.equal((await readSocialTemplate(f.db,"news",1)).template,base.template);
 assert.equal((await readSocialTemplate(f.db,"news",0)).template,old.template);
 assert.deepEqual((await listSocialTemplateHistory(f.db,"news")).map(r=>r.revision),[2,1]);
 assert.equal((await readSocialTemplate(f.db,"member")).revision,0);
 await assert.rejects(readSocialTemplate(f.db,"news",3),/not found/);
});
test("SL05 title and isolated URL required exactly once; invalid templates rejected",()=>{
 for(const t of ["{{title}}","{{title}} {{url}}","{{title}}{{title}}\n{{url}}","{{title}}\n{{url}}\n{{url}}","{{title}}\n{{url}}\n{{secret}}","{{title}}\n{{url}}\n@someone","{{title}}\n{{url}}\nhttps://example.com","{{title}}\n{{url}}\nexample.com","{{title}}\n{{url}}\n"+"あ".repeat(120),"{{title}}\n{{url}}\u0000"])assert.throws(()=>validateSocialTemplate("news",t));
 assert.throws(()=>validateSocialTemplate("other",SOCIAL_DEFAULT_TEMPLATES.news));
});
test("SL05 conservative character budget, Unicode, public URL and inert substitutions",()=>{
 for(const kind of ["news","member"]){
  const r=renderSocialTemplate({kind,id:"member-123",title:"🎉日本語".repeat(200)});
  assert.equal(r.truncated,true);assert.ok(r.weightedUpperBound<=280);assert.ok(r.text.includes("https://poppoo.jp/share-"+kind+"-member-123.html"));
 }
 const r=renderSocialTemplate({kind:"news",id:"n",title:"タイトル @someone https://example.com {{url}}"});
 assert.ok(!r.text.includes("@someone"));assert.ok(!r.text.includes("example.com"));assert.ok(r.text.includes("{{url}}"));assert.equal(r.text.match(/https:\/\//g).length,1);
 assert.throws(()=>renderSocialTemplate({kind:"news",id:"../wrong",title:"Title"}));
});
