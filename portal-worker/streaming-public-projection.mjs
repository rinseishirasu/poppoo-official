import {resolveStreamingStatus} from "./streaming-status.mjs";
import {normalizeRealityStreamUrl} from "./reality-stream-url.mjs";
// Pure public projection. Callers must use authoritative current eligibility,
// latest operation and latest URL record, never a client-supplied snapshot.
// A URL is scoped to an occurrence, not to the member or platform profile.
export function projectStreamingStatus({schedule,now,eligible,operation=null,viewing=null,watchEnabled=false}={}){
 const state=resolveStreamingStatus({schedule,now,eligible,operation});
 const result={state,nowStreaming:state==="estimated"||state==="self-reported",watchUrl:null};
 if(state!=="self-reported"||watchEnabled!==true||!viewing||viewing.memberId!==schedule.memberId||viewing.scheduleId!==schedule.id)return result;
 if(!Number.isSafeInteger(viewing.revision)||viewing.revision<1||!Number.isSafeInteger(viewing.sessionRevision)||viewing.sessionRevision<1||!Number.isSafeInteger(operation.revision)||viewing.sessionRevision>operation.revision||!Number.isSafeInteger(viewing.recordedAt)||viewing.recordedAt<0||viewing.recordedAt>now)return result;
 // A URL saved before a valid extension remains valid for that occurrence.
 result.watchUrl=normalizeRealityStreamUrl(viewing.url);
 return result;
}
