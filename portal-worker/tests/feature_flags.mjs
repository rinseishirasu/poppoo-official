import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../index.js",import.meta.url),"utf8");
const start=source.indexOf("const GROUPED_FEATURE_KEYS="),end=source.indexOf("const encoder",start);
const {resolveFeatureEnvironment,keys}=new Function(source.slice(start,end)+";return {resolveFeatureEnvironment,keys:GROUPED_FEATURE_KEYS};")();
const critical=["PORTAL_PRODUCTION_ENABLED","PORTAL_PUBLICATION_ENABLED","PORTAL_DISCORD_ENABLED","PORTAL_RECOVERY_ENABLED","PORTAL_MAINTENANCE","PORTAL_TEST_MODE"];
const rankKeys=["POPPOO_LIVER_RANK_ENABLED","POPPOO_LIVER_RANK_PUBLIC_ENABLED","POPPOO_LIVER_RANK_REMINDERS_ENABLED","POPPOO_LIVER_RANK_NEWS_ENABLED","POPPOO_SOCIAL_LINK_ENABLED"];
assert.equal(keys.length,64);
for(const k of rankKeys){assert.ok(keys.includes(k));assert.equal(resolveFeatureEnvironment({})[k],undefined);}
assert.ok(keys.includes("PORTAL_MEDIA_PUBLICATION_ENABLED"));
assert.ok(keys.includes("PORTAL_MEDIA_INTAKE_ENABLED"));
assert.ok(keys.includes("PORTAL_STREAMING_RECURRING_ENABLED"));
assert.equal(resolveFeatureEnvironment({}).PORTAL_STREAMING_RECURRING_ENABLED,undefined);
assert.deepEqual(new Set(keys),new Set([...source.matchAll(/env\.(PORTAL_[A-Z0-9_]+_ENABLED)\b/g)].map(m=>m[1]).filter(k=>!critical.includes(k)).concat(rankKeys)));
const db={},env={DB:db,PASSWORD_PEPPER:"fixture",PORTAL_PRODUCTION_ENABLED:"true"};
assert.equal(resolveFeatureEnvironment(env),env);
const flags=Object.fromEntries(keys.map(k=>[k,true]));
const raw={version:1,flags},grouped={...env,PORTAL_FEATURE_FLAGS:JSON.stringify(raw)};
const effective=resolveFeatureEnvironment(grouped);
assert.equal(effective.DB,db);assert.equal(effective.PASSWORD_PEPPER,"fixture");
for(const k of keys){assert.equal(effective[k],"true");assert.equal(grouped[k],undefined);}
for(const k of keys){assert.equal(resolveFeatureEnvironment({...grouped,[k]:"false"})[k],"false");assert.equal(resolveFeatureEnvironment({...env,PORTAL_FEATURE_FLAGS:{version:1,flags:{[k]:false}}})[k],"false");}
for(const k of critical)assert.equal(resolveFeatureEnvironment({...env,PORTAL_FEATURE_FLAGS:{version:1,flags:{[k]:true}}}),null);
assert.equal(resolveFeatureEnvironment({...env,PORTAL_FEATURE_FLAGS:{version:1,flags:{}}}).PORTAL_ORGANIZATION_ENABLED,undefined);
assert.equal(resolveFeatureEnvironment({...env,PORTAL_FEATURE_FLAGS:"[]"}),null);
// Media intake must remain opt-in; grouped settings cannot override explicit OFF.
assert.equal(resolveFeatureEnvironment(env).PORTAL_MEDIA_INTAKE_ENABLED,undefined);
assert.equal(resolveFeatureEnvironment({...env,PORTAL_FEATURE_FLAGS:{version:1,flags:{PORTAL_MEDIA_INTAKE_ENABLED:true}},PORTAL_MEDIA_INTAKE_ENABLED:"false"}).PORTAL_MEDIA_INTAKE_ENABLED,"false");
assert.equal(resolveFeatureEnvironment({...env,PORTAL_FEATURE_FLAGS:{version:1,flags:[],extra:1}}),null);
console.log("PASS 64 optional flags: compatibility, strict allowlist, critical controls, bindings, override precedence");
