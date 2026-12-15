// LR08: isolate account incarnations even when an administrator reuses a public member ID.
import {initialRankState,normalizeRank,normalizeSchedule} from "./liver-rank-model.mjs";
export const uniqueMember="(SELECT COUNT(*) FROM accounts k WHERE k.role='member' AND k.member_id=a.member_id)=1";
export const notDeleted="NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id)";
export const liveSession="EXISTS(SELECT 1 FROM sessions s JOIN accounts actor ON actor.id=s.account_id WHERE s.account_id=? AND s.token_hash=? AND s.expires_at>unixepoch() AND actor.status='active' AND (actor.role<>'admin' OR s.created_at>datetime('now','-1 hour')))";
export function rankAccountState(r,targetId){
 if(r.revision===null)return initialRankState();
 if(r.account_id!==targetId&&r.target_account_id!==targetId)return {...initialRankState(),revision:r.revision};
 return {revision:r.revision,rank:normalizeRank(r.rank),publicOptIn:r.public_opt_in===1,newsOptIn:r.news_opt_in===1,reminderEnabled:r.reminder_enabled===1,schedule:normalizeSchedule(JSON.parse(r.schedule_json)),recordedAt:r.recorded_at,confirmedAt:r.confirmed_at,changedAt:r.changed_at};
}
export function sessionConstraint(session){
 // The HTTP adapter supplies a digest; internal fixture/service callers do not carry a cookie.
 if(session.rankSessionHash===undefined)return {sql:"",args:[]};
 if(typeof session.rankSessionHash!=="string"||!/^[a-f0-9]{64}$/.test(session.rankSessionHash))throw Error("Rank session unavailable");
 return {sql:" AND "+liveSession,args:[session.id,session.rankSessionHash]};
}
