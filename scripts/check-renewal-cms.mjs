import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const site=read("assets/js/site.js"),admin=read("assets/js/admin.js");
const core=site.slice(site.indexOf("/* Phase 2-A: public CMS contract"),site.indexOf("/* End Phase 2-A public CMS contract."));
const {renewalCmsError:err,renewalCmsConfiguration:resolve,RENEWAL_CMS_SECTIONS:sections,cmsSafeLink:link,cmsTimestamp:stamp,officialXProfile:xProfile,officialXError:xError,cmsJstInput:jst,cmsJstToUtc:utc,cmsBannersForSave:mergeBanners,cmsThemesForSave:mergeThemes}=new Function(core+";return {renewalCmsError,renewalCmsConfiguration,RENEWAL_CMS_SECTIONS,cmsSafeLink,cmsTimestamp,officialXProfile,officialXError,cmsJstInput,cmsJstToUtc,cmsBannersForSave,cmsThemesForSave}")();
const startAt="2026-12-01T00:00:00Z",endAt="2026-12-31T00:00:00Z",now=Date.parse(startAt);
const b={id:"a",title:"News",alt:"News banner",image:"assets/images/home/a.png",url:"news.html",sortOrder:2,startAt,endAt,published:true};
const t={id:"winter",theme:"winter",startAt,endAt,published:true};
const config={version:1,layout:{order:[...sections],hidden:["about"]},banners:[b,{...b,id:"b",sortOrder:1}],themes:[t]};
const rows=c=>[{published:true,renewalCms:c}];
const invalid=c=>{assert.ok(err(c));assert.equal(resolve(rows(c),now).configured,false)};
assert.equal(err(undefined),"");
assert.equal(err(config),"");
assert.equal(resolve([],now).configured,false);
assert.equal(resolve([{published:false,renewalCms:config}],now).configured,false);
assert.equal(resolve([...rows(config),...rows(config)],now).configured,false);
assert.equal(resolve(rows(config),now-1).banners.length,0);
assert.equal(resolve(rows(config),now).theme,"winter");
assert.deepEqual(resolve(rows(config),now).banners.map(b=>b.id),["b","a"]);
assert.equal(resolve(rows(config),Date.parse(endAt)).theme,"default");
assert.equal(resolve(rows(config),Date.parse(endAt)).banners.length,0);
const copy=resolve(rows(config),now);copy.banners[0].title="changed";copy.layout.order.pop();
assert.equal(config.banners[1].title,"News");assert.equal(config.layout.order.length,sections.length);
for(const v of [null,[],{version:2},{version:1,unknown:1},JSON.parse('{"version":1,"__proto__":{}}')])invalid(v);
for(const hidden of [["members"],["hero"],["news"],["schedule"],["join"],["unknown"],["about","about"]])invalid({...config,layout:{order:[...sections],hidden}});
invalid({...config,layout:{order:sections.slice(1),hidden:[]}});
invalid({...config,layout:{order:[...sections].reverse(),hidden:[]}});
for(const v of ["javascript:alert(1)","//example.com","https://u:p@example.com","https://example.com\\bad","http://example.com","../../index.html","admin.html","https:///example.com","https://example.com/\n"])assert.equal(link(v),false,v);
assert.equal(link("https://example.com/news"),true);assert.equal(link("news.html"),true);
for(const patch of [{published:false},{image:"assets/images/home/../bad.png"},{image:"https://example.com/a.svg"},{url:"javascript:alert(1)"},{sortOrder:-1},{alt:""},{endAt:startAt},{startAt:"2026-02-30T00:00:00Z"},{draft:"secret"}])invalid({...config,banners:[{...b,...patch}]});
invalid({...config,banners:[b,b]});
invalid({...config,themes:[t,{...t,id:"overlap"}]});
invalid({...config,themes:[{...t,theme:"custom-css"}]});
assert.equal(err({...config,themes:[t,{...t,id:"next",startAt:endAt,endAt:"2027-01-01T00:00:00Z"}]}),"");
assert.ok(Number.isNaN(stamp("2026-02-29T00:00:00Z")));
assert.ok(admin.includes("renewalCmsError(item.renewalCms)")&&admin.includes("obj.renewalCms=JSON.parse"));
assert.ok(admin.includes('item.renewalCms!==undefined&&item.published!==true'));
console.log("PASS public CMS defaults, approval, exact dates, schedule boundaries, protected layout, safe URLs/images, seasonal conflicts, immutability and CMS preservation");

assert.equal(xProfile("https://twitter.com/Fixture_123/"),"https://x.com/Fixture_123");
for(const v of ["https://evil.example/foo","https://x.com/home","https://x.com/foo/status/123","http://x.com/foo","https://x.com/foo?x=1","https://x.com@evil.example/foo"])assert.equal(xProfile(v),"");
assert.equal(xError({officialXUrl:"",officialXEmbed:false}),"");assert.ok(xError({officialXEmbed:true}));assert.ok(xError({officialXUrl:"https://x.com/home"}));
console.log("PASS official X profile validation");

assert.equal(jst("2026-12-09T15:00:00Z"),"2026-12-10T00:00:00");assert.equal(utc("2026-12-10T00:00"),"2026-12-09T15:00:00Z");assert.equal(utc("2026-02-30T00:00"),"");assert.equal(utc("2026-12-10T00:00:15"),"2026-12-09T15:00:15Z");
const merged=mergeBanners(config,[]);assert.equal(merged.banners,undefined);assert.deepEqual(merged.layout,config.layout);assert.deepEqual(merged.themes,config.themes);assert.equal(config.banners.length,2);assert.equal(mergeBanners({version:1,banners:[b]},[]),undefined);assert.equal(mergeBanners(undefined,[b]).banners.length,1);
console.log("PASS JST conversion and banner settings preservation");

const withoutThemes=mergeThemes(config,[]);assert.equal(withoutThemes.themes,undefined);assert.deepEqual(withoutThemes.layout,config.layout);assert.deepEqual(withoutThemes.banners,config.banners);assert.equal(config.themes.length,1);assert.equal(mergeThemes({version:1,themes:[t]},[]),undefined);assert.deepEqual(mergeThemes(undefined,[t]),{version:1,themes:[t]});for(const theme of ["spring","summer","autumn","winter"]){assert.equal(resolve(rows({version:1,themes:[{...t,theme}]}),now).theme,theme)}
console.log("PASS seasonal allowlist and configuration preservation");

 // Phase 2-F: combined configuration, single atomic rejection and preservation.
const full={published:true,officialXUrl:"https://x.com/fixture_only",officialXEmbed:true,renewalCms:config};
assert.equal(xError(full),"");
assert.equal(resolve([full],now).configured,true);
assert.equal(resolve([full],now).theme,"winter");
assert.equal(resolve([full],now).banners.length,2);
assert.deepEqual(resolve([full],now).layout.hidden,["about"]);
const changed=mergeThemes(mergeBanners(config,[{...b,title:"Edited"}]),[{...t,theme:"spring"}]);
assert.equal(err(changed),"");assert.deepEqual(changed.layout,config.layout);assert.equal(config.banners[0].title,"News");assert.equal(config.themes[0].theme,"winter");
for(const broken of [{...config,banners:[{...b,url:"javascript:alert(1)"}]},{...config,themes:[t,{...t,id:"overlap"}]},{...config,layout:{order:[...sections],hidden:["members"]}}]){
 const fallback=resolve([{...full,renewalCms:broken}],now);assert.equal(fallback.configured,false);assert.equal(fallback.theme,"default");assert.equal(fallback.banners.length,0);assert.deepEqual(fallback.layout.hidden,[]);
}
console.log("PASS Phase 2-F combined configuration, preservation and fail-closed fallback");
