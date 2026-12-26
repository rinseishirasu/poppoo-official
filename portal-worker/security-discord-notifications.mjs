// Dedicated, privacy-minimizing security notification channel.
// An append-only audit claim precedes each external POST. Ambiguous or
// rejected delivery requires review and is never automatically resent.
const validWebhook=v=>typeof v==="string"&&/^https:\/\/discord\.com\/api\/webhooks\/[0-9]{15,25}\/[A-Za-z0-9_-]{20,200}$/.test(v);
const validId=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const one=r=>r?.success===true&&r.results?.length===1&&r.results[0]?.affected===1;
const clock=()=>Math.floor(Date.now()/1000);
const eventAction="security.login.suspicious",claimAction="security.login.discord.claimed";
const terminalActions=["security.login.discord.sent","security.login.discord.rejected","security.login.discord.uncertain"];
function startTime(env,t){
 const raw=env.SECURITY_DISCORD_ENABLED_FROM;
 if(typeof raw!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(raw))return null;
 const n=Date.parse(raw)/1000;
 if(!Number.isSafeInteger(n)||n<=0||n>t||new Date(n*1000).toISOString()!==raw.replace("Z",".000Z"))return null;
 return Math.max(n,t-86400);
}
export function securityDiscordConfig(env,t=clock()){
 const url=env.SECURITY_DISCORD_WEBHOOK_URL,from=startTime(env,t);
 if(env.POPPOO_SECURITY_DISCORD_ENABLED!=="true"||env.PORTAL_PRODUCTION_ENABLED!=="true"||env.PORTAL_TEST_MODE==="true"||env.PORTAL_MAINTENANCE==="true"||env.PORTAL_RECOVERY_ENABLED==="true")return null;
 if(!validWebhook(url)||from===null||validWebhook(env.DISCORD_WEBHOOK_URL)&&url.split("/")[5]===env.DISCORD_WEBHOOK_URL.split("/")[5])return null;
 return {url,from};
}
const candidateWhere="e.actor_id IS NULL AND e.action=? AND e.created_at>=datetime(?,'unixepoch') AND e.created_at<=datetime(?,'unixepoch') AND NOT EXISTS(SELECT 1 FROM audit_log c WHERE c.actor_id IS NULL AND c.action=? AND c.target_id=e.id)";
async function terminal(db,event,action){
 if(!terminalActions.includes(action))throw Error("Invalid security delivery status");
 const r=await db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,NULL,?,? WHERE EXISTS(SELECT 1 FROM audit_log WHERE actor_id IS NULL AND action=? AND target_id=?) AND NOT EXISTS(SELECT 1 FROM audit_log WHERE actor_id IS NULL AND action IN(?,?,?) AND target_id=?) RETURNING 1 AS affected").bind(crypto.randomUUID(),action,event,claimAction,event,...terminalActions,event).all();
 return one(r);
}
export async function deliverSecurityDiscord(env,{fetcher=fetch,t=clock()}={}){
 const cfg=securityDiscordConfig(env,t);
 if(!cfg)return {enabled:false,claimed:0,sent:0,rejected:0,uncertain:0};
 const db=env.DB,rs=await db.prepare("SELECT e.id FROM audit_log e WHERE "+candidateWhere+" ORDER BY e.created_at,e.id LIMIT 3").bind(eventAction,cfg.from,t,claimAction).all();
 if(rs?.success!==true||!Array.isArray(rs.results))throw Error("Security notification inventory unavailable");
 const counts={enabled:true,claimed:0,sent:0,rejected:0,uncertain:0};
 for(const {id} of rs.results){
  if(!validId(id))continue;
  const claimed=await db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,NULL,?,e.id FROM audit_log e WHERE e.id=? AND "+candidateWhere+" RETURNING 1 AS affected").bind(crypto.randomUUID(),claimAction,id,eventAction,cfg.from,t,claimAction).all();
  if(!one(claimed))continue;
  counts.claimed++;
  let outcome="uncertain";
  try{
   // Do not include account IDs, email/addresses, IPs, timestamps or tokens.
   const res=await fetcher(cfg.url+"?wait=true",{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:"POPPŌ SECURITY MONITOR",content:"短時間に複数のログイン失敗を検知しました。システム管理者はポータルの不審ログイン監査履歴を確認してください。",allowed_mentions:{parse:[]}}),signal:AbortSignal.timeout(8000)});
   if(res.status===200){
    const value=await res.json();
    if(typeof value?.id==="string"&&/^[0-9]{15,25}$/.test(value.id))outcome="sent";
   }else if(res.status>=400&&res.status<500)outcome="rejected";
  }catch{}
  // A crash or failed audit write leaves a visible unresolved claim. Never
  // send the same audit event again merely because its delivery is ambiguous.
  if(!await terminal(db,id,"security.login.discord."+outcome))throw Error("Security notification outcome unknown");
  counts[outcome]++;
 }
 return counts;
}
export async function securityDiscordSummary(env,t=clock()){
 const cfg=securityDiscordConfig(env,t);
 if(!cfg)return {enabled:false,pending:0,review:0,sent:0};
 const db=env.DB,pending=await db.prepare("SELECT count(*) AS n FROM audit_log e WHERE "+candidateWhere).bind(eventAction,cfg.from,t,claimAction).first();
 const rows=await db.prepare(`SELECT
   COALESCE(sum(EXISTS(SELECT 1 FROM audit_log s WHERE s.actor_id IS NULL AND s.action='security.login.discord.sent' AND s.target_id=c.target_id)),0) AS sent,
   COALESCE(sum(NOT EXISTS(SELECT 1 FROM audit_log s WHERE s.actor_id IS NULL AND s.action='security.login.discord.sent' AND s.target_id=c.target_id)),0) AS review
   FROM audit_log c WHERE c.actor_id IS NULL AND c.action=? AND c.created_at>=datetime(?,'unixepoch') AND c.created_at<=datetime(?,'unixepoch')`).bind(claimAction,t-86400,t).first();
 if(!pending||!rows||![pending.n,rows.sent,rows.review].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error("Security notification summary unavailable");
 return {enabled:true,pending:pending.n,sent:rows.sent,review:rows.review};
}
