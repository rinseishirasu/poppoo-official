// LR02 authenticated adapter. Main Worker checks CSRF and same-origin before POST.
import {readRankHistory} from "./liver-rank-history.mjs";
import {rankHistoryContent,historyUnavailable} from "./liver-rank-history-ui.mjs";
import {readMemberRank,changeMemberRank} from "./liver-rank-store.mjs";
import {rankFormInput,rankPageContent,rankSummaryContent} from "./liver-rank-ui.mjs";
export const rankEnabled=env=>env.POPPOO_LIVER_RANK_ENABLED==="true"&&env.PORTAL_MAINTENANCE!=="true";
const back='<p><a href="/member/rank">ランク管理を開き直す</a></p>';
export async function memberRankPage(env,session,h,form=null,saved=false){
 if(!rankEnabled(env)||!h.memberModeEnabled(env))return h.json({error:"Not found"},404);
 if(session?.role!=="member")return h.json({error:"Forbidden"},403);
 if(form){
  let input;try{input=rankFormInput(form)}catch{return h.page("liverRank","入力内容を確認してください。",400,back);}
  try{await changeMemberRank(env.DB,session,input)}catch{return h.page("liverRank","保存できませんでした。最新の状態と入力内容をご確認ください。",409,back);}
  return h.redirect("/member/rank?saved=1");
 }
 try{const state=await readMemberRank(env.DB,session);const history=await readRankHistory(env.DB,session).then(rankHistoryContent).catch(()=>historyUnavailable);return h.page("liverRank",saved?"配信者ランク情報を保存しました。":"",200,rankPageContent(state)+history);}
 catch{return h.page("liverRank","配信者ランク管理を利用できません。",503,back);}
}
export async function memberRankSummary(env,session){
 if(!rankEnabled(env))return "";
 try{return rankSummaryContent(await readMemberRank(env.DB,session));}
 catch{return '<section class="portal-section"><h2>配信者ランク</h2><p>現在の登録状況を取得できませんでした。</p><a href="/member/rank">ランク管理を開く</a></section>';}
}
