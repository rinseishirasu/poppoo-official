import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {buildSchemas,identifySchema,groupedBindings} from "../../scripts/release-renewal.mjs";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8");
const migrations=readdirSync(new URL("migrations/",root)).filter(x=>/^\d{4}_.+\.sql$/.test(x)).sort().map(name=>({version:Number(name.slice(0,4)),sql:read("migrations/"+name)}));
const schemas=buildSchemas(read("install-v1.sql"),migrations);
assert.equal(schemas.size,27);assert.equal(new Set(schemas.values()).size,27);
const db=new DatabaseSync(":memory:");db.exec(read("install-v1.sql"));db.exec("PRAGMA foreign_keys=ON");
const rows=()=>db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name<>'d1_migrations' AND tbl_name<>'d1_migrations' ORDER BY type,name").all();
for(const m of migrations.filter(x=>x.version>=10)){db.exec(m.sql);if(m.version>=70)assert.equal(identifySchema(schemas,rows()),m.version);}
db.exec("CREATE TABLE unexpected_fixture(id TEXT)");assert.throws(()=>identifySchema(schemas,rows()),/SCHEMA_UNKNOWN/);db.close();
const keys=["PORTAL_MEDIA_INTAKE_ENABLED","PORTAL_MEDIA_PUBLICATION_ENABLED","PORTAL_SCHEDULED_PUBLICATION_ENABLED","PORTAL_OFFICIAL_PROJECTS_ENABLED","PORTAL_OTHER_ENABLED"];
const b=[{name:"PORTAL_FEATURE_FLAGS",type:"plain_text",text:JSON.stringify({version:1,flags:{PORTAL_OTHER_ENABLED:true}})},{name:"PORTAL_OTHER_ENABLED",type:"plain_text",text:"false"},{name:"PASSWORD_PEPPER",type:"secret_text"}];
const g=groupedBindings(b,keys);assert.equal(g.flags.PORTAL_OTHER_ENABLED,false);assert.equal(g.flags.PORTAL_MEDIA_INTAKE_ENABLED,true);assert.equal(g.flags.PASSWORD_PEPPER,undefined);
assert.throws(()=>groupedBindings([...b,{name:"PORTAL_OTHER_ENABLED",type:"plain_text",text:"true"}],keys),/DUPLICATE/);
assert.throws(()=>groupedBindings([{name:"PORTAL_FEATURE_FLAGS",type:"plain_text",text:'{"version":1,"flags":{"PORTAL_MAINTENANCE":true}}'}],keys),/INVALID_GROUPED_KEY/);
console.log("PASS release runner schema signatures 0070-0096 and grouped config compatibility; no production calls");
