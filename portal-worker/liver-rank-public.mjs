// LR05 public projection: never return history, account identifiers or schedule settings.
import {RANKS} from "./liver-rank-model.mjs";
const origins=new Set(["https://poppoo.jp","https://www.poppoo.jp","https://rinseishirasu.github.io"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
export async function publicRankResponse(request,{enabled,load}){
 const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Vary":"Origin"};
 const origin=request.headers.get("Origin"),reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return reply({ok:false},403);
 if(origin)headers["Access-Control-Allow-Origin"]=origin;
 if(request.method!=="GET"){headers.Allow="GET";return reply({ok:false},405);}
 if(!enabled)return reply({ok:false},404);
 try{return reply(await load());}catch{return reply({ok:false},503);}
}
export async function readPublicRanks(db,talents,now=Date.now()){
 if(!Array.isArray(talents)||talents.length>2000||!Number.isSafeInteger(now)||now<0)throw Error("Rank unavailable");
 const counts=new Map();for(const t of talents)if(key(t?.id))counts.set(t.id,(counts.get(t.id)||0)+1);
 const eligible=new Set(talents.filter(t=>key(t?.id)&&counts.get(t.id)===1&&t.published===true&&t.isRetired!==true).map(t=>t.id));
 // Revision ordering, not timestamps, determines whether a proxy correction has been reconfirmed.
 // The current account must be the same account that supplied the last confirmation.
 const {results:rows}=await db.prepare("SELECT h.member_id,h.rank,c.confirmed_at FROM liver_rank_history h JOIN accounts a ON a.member_id=h.member_id AND a.role='member' AND a.status='active' JOIN liver_rank_history c ON c.member_id=h.member_id AND c.revision=(SELECT MAX(z.revision) FROM liver_rank_history z WHERE z.member_id=h.member_id AND z.action IN ('confirm','manager_correction','admin_correction')) WHERE h.revision=(SELECT MAX(v.revision) FROM liver_rank_history v WHERE v.member_id=h.member_id) AND h.public_opt_in=1 AND EXISTS(SELECT 1 FROM liver_rank_history p WHERE p.member_id=h.member_id AND p.revision=(SELECT MAX(q.revision) FROM liver_rank_history q WHERE q.member_id=h.member_id AND q.public_opt_in=1 AND COALESCE((SELECT prev.public_opt_in FROM liver_rank_history prev WHERE prev.member_id=q.member_id AND prev.revision=q.revision-1),0)=0) AND p.account_id=a.id AND p.action IN ('confirm','settings')) AND c.action='confirm' AND c.account_id=a.id AND c.rank=h.rank AND c.confirmed_at=h.confirmed_at AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id) AND COALESCE((SELECT l.state FROM member_lifecycle_history l WHERE l.member_id=a.id ORDER BY l.revision DESC LIMIT 1),'active')='active' AND (SELECT COUNT(*) FROM accounts x WHERE x.role='member' AND x.member_id=a.member_id)=1 LIMIT 2001").all();
 if(rows.length>2000)throw Error("Rank capacity exceeded");
 const ranks=[];
 for(const r of rows){
  if(!eligible.has(r.member_id)||!RANKS.includes(r.rank)||!Number.isSafeInteger(r.confirmed_at)||r.confirmed_at<0||r.confirmed_at>now)continue;
  // Public granularity is a date only, not a private confirmation timestamp.
  ranks.push({memberId:r.member_id,rank:r.rank,confirmedDate:new Date(r.confirmed_at+9*3600000).toISOString().slice(0,10)});
 }
 return {ok:true,generatedAt:now,ranks};
}
