// Pure rendering plus append-only template revisions; authorization belongs to admin routes.
export const SOCIAL_DEFAULT_TEMPLATES=Object.freeze({
 news:"【お知らせ】\n{{title}}\n{{url}}\n#ぽっぽー",
 member:"【新メンバーのお知らせ】\n{{title}} がぽっぽーに加わりました！\n{{url}}\n#ぽっぽー"
});
const validKind=k=>Object.hasOwn(SOCIAL_DEFAULT_TEMPLATES,k);
const revisionValid=r=>Number.isSafeInteger(r)&&r>=0;
const bad=/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffe\uffff]/u;
const external=/[@＠]|:\/\/|\bwww\.|\b[a-z0-9-]+\.[a-z]{2,}\b/iu;
const weight=s=>2*[...s].length;
const validId=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
export function validateSocialTemplate(kind,template){
 if(!validKind(kind)||typeof template!=="string"||!template.trim()||template.length>500||bad.test(template))throw Error("Invalid social template");
 if(template.split("{{title}}").length!==2||template.split("{{url}}").length!==2||!template.split("\n").includes("{{url}}"))throw Error("Required title and URL tokens");
 const fixed=template.replace("{{title}}","").replace("{{url}}","");
 if(/[{}]/.test(fixed)||external.test(fixed)||weight(fixed)+23+20>280)throw Error("Invalid social template literals or length");
 return template;
}
function safeTitle(value){
 if(typeof value!=="string")throw Error("Invalid public title");
 const s=value.normalize("NFC").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffe\uffff]/gu," ").replace(/https?:\/\/\S+/gi,"").replace(/\b(?:www\.)?[a-z0-9-]+\.[a-z]{2,}\b/gi,"").replace(/[@＠]/gu,"［at］").replace(/\s+/g," ").trim();
 if(!s||/[\ud800-\udfff]/u.test(s))throw Error("Invalid public title");
 return s;
}
export function renderSocialTemplate(record,template=SOCIAL_DEFAULT_TEMPLATES[record?.kind]){
 if(!validKind(record?.kind)||!validId(record.id))throw Error("Invalid public record");
 validateSocialTemplate(record.kind,template);
 const title=safeTitle(record.title),parts=[...title];
 const fixed=template.replace("{{title}}","").replace("{{url}}","");
 const max=Math.min(78,Math.floor((280-23-weight(fixed))/2));
 const fitted=parts.length>max?parts.slice(0,max-1).join("")+"…":title;
 const url="https://poppoo.jp/share-"+record.kind+"-"+record.id+".html?utm_source=x&utm_medium=social&utm_campaign=social_link";
 const text=template.replace(/\{\{(?:title|url)\}\}/g,t=>t==="{{title}}"?fitted:url);
 return {text,weightedUpperBound:weight(fixed)+weight(fitted)+23,truncated:parts.length>max};
}
export async function socialTemplatesReady(db){
 try{return (await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE (type='table' AND name='social_link_templates') OR (type='index' AND name='social_link_templates_revision')").first())?.n===2;}catch{return false;}
}
export async function readSocialTemplate(db,kind,revision=null){
 if(!validKind(kind)||revision!==null&&!revisionValid(revision))throw Error("Invalid template revision");
 if(revision===0)return {kind,revision:0,template:SOCIAL_DEFAULT_TEMPLATES[kind],saved_at:null,actor_id:null};
 const q=revision===null?db.prepare("SELECT * FROM social_link_templates WHERE kind=? ORDER BY revision DESC LIMIT 1").bind(kind):db.prepare("SELECT * FROM social_link_templates WHERE kind=? AND revision=?").bind(kind,revision);
 const r=await q.first();
 if(!r){if(revision!==null)throw Error("Template revision not found");return readSocialTemplate(db,kind,0);}
 if(!revisionValid(r.revision)||r.revision===0)throw Error("Invalid stored revision");
 validateSocialTemplate(kind,r.template);return r;
}
export async function saveSocialTemplate(db,{kind,template,expectedRevision,actorId,now}){
 validateSocialTemplate(kind,template);
 if(!revisionValid(expectedRevision)||expectedRevision>=1000000000||!validId(actorId)||!Number.isSafeInteger(now)||now<=0)throw Error("Invalid template save");
 const r=await db.prepare("INSERT INTO social_link_templates(kind,revision,template,saved_at,actor_id) SELECT ?,?,?,?,? WHERE COALESCE((SELECT MAX(revision) FROM social_link_templates WHERE kind=?),0)=? ON CONFLICT(kind,revision) DO NOTHING RETURNING *").bind(kind,expectedRevision+1,template,now,actorId,kind,expectedRevision).all();
 return r.results?.[0]??null;
}
export async function listSocialTemplateHistory(db,kind){
 if(!validKind(kind))throw Error("Invalid template kind");
 return (await db.prepare("SELECT * FROM social_link_templates WHERE kind=? ORDER BY revision DESC LIMIT 50").bind(kind).all()).results;
}
