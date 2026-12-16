// Buffer GraphQL transport. No account discovery, billing, edit/delete, or auto retry.
const endpoint="https://api.buffer.com";
const channelQuery="query SocialChannel($id: ChannelId!) { channel(input:{id:$id}) { id service serviceId isDisconnected isLocked isQueuePaused } }";
const createMutation="mutation SocialCreate($input: CreatePostInput!) { createPost(input:$input) { __typename ... on PostActionSuccess { post { id channelId status } } ... on MutationError { message } } }";
const postQuery="query SocialPost($id: PostId!) { post(input:{id:$id}) { id channelId status sentAt schedulingType } }";
const id=v=>typeof v==="string"&&v.length>=1&&v.length<=256&&!/[\x00-\x20\x7f]/.test(v);
const stopped=reason=>({state:"not_attempted",reason});
const uncertain=()=>({state:"uncertain",reason:"ambiguous"});
const statuses=new Set(["scheduled","sending","sent","error","draft","needs_approval"]);
export function parseBufferRateLimits(value){
 if(typeof value!=="string")return null;
 const out={};
 for(const part of value.split(",")){
  const m=/^\s*"(15m|24h|30d)"\s*;\s*r=(\d+)\s*;\s*t=(\d+)\s*$/.exec(part);
  if(!m||Object.hasOwn(out,m[1]))return null;
  const remaining=Number(m[2]),resetSeconds=Number(m[3]);
  if(!Number.isSafeInteger(remaining)||!Number.isSafeInteger(resetSeconds))return null;
  out[m[1]]={remaining,resetSeconds};
 }
 return Object.keys(out).length===3?out:null;
}
export function createBufferClient({apiKey,channelId,serviceId,fetcher=fetch,reserveRequest}={}){
 if(!id(apiKey)||!id(channelId)||!id(serviceId)||typeof fetcher!=="function"||typeof reserveRequest!=="function")throw Error("Invalid Buffer configuration");
 // Every request, including status checks, requires a durable budget permit from caller.
 // A permit must be consumed before the network call; missing/failed permits fail closed.
 async function request(query,variables){
  let permit;try{permit=await reserveRequest();}catch{return {attempted:false,reason:"budget"};}
  if(permit!==true)return {attempted:false,reason:"budget"};
  try{
   const r=await fetcher(endpoint,{method:"POST",redirect:"error",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(10000)});
   const rate=parseBufferRateLimits(r.headers.get("RateLimit"));
   if(!r.ok)return {attempted:true,reason:r.status===429?"rate_limited":"http_error",rate};
   const body=await r.json();
   if(!body||typeof body!=="object"||Array.isArray(body)||body.errors!==undefined&&(!Array.isArray(body.errors)||body.errors.length>0)||!body.data||typeof body.data!=="object")return {attempted:true,reason:"graphql_error",rate};
   return {attempted:true,data:body.data,rate};
  }catch{return {attempted:true,reason:"transport_error"};}
 }
 async function checkChannel(){
  const result=await request(channelQuery,{id:channelId});
  if(!result.data)return {ok:false,reason:result.reason||"channel_unavailable"};
  const c=result.data.channel;
  if(c?.id!==channelId||c.service!=="twitter"||c.serviceId!==serviceId||c.isDisconnected!==false||c.isLocked!==false||c.isQueuePaused!==false)return {ok:false,reason:"channel_unavailable"};
  // Do not send if headers are absent/malformed or any free quota is exhausted.
  if(!result.rate||Object.values(result.rate).some(x=>x.remaining<1))return {ok:false,reason:"rate_limited"};
  return {ok:true,rate:result.rate};
 }
 async function createPost(text){
  if(typeof text!=="string"||!text.trim()||[...text].length>1000)throw Error("Invalid post text");
  const channel=await checkChannel();
  if(!channel.ok)return stopped(channel.reason);
  const result=await request(createMutation,{input:{channelId,text,schedulingType:"automatic",mode:"shareNow",assets:[],needsApproval:false}});
  if(!result.attempted)return stopped(result.reason);
  // Any ambiguous mutation outcome is never retried, including HTTP 429/5xx and top-level errors.
  const action=result.data?.createPost;
  if(action?.__typename==="PostActionSuccess"&&id(action.post?.id)&&action.post.channelId===channelId&&statuses.has(action.post.status))return {state:"accepted",providerId:action.post.id};
  if(["InvalidInputError","LimitReachedError","UnauthorizedError","NotFoundError"].includes(action?.__typename))return {state:"rejected",reason:"provider_rejected"};
  return uncertain();
 }
 async function readPost(providerId){
  if(!id(providerId))throw Error("Invalid provider ID");
  const result=await request(postQuery,{id:providerId}),p=result.data?.post;
  if(p?.id!==providerId||p.channelId!==channelId||!statuses.has(p.status)||p.schedulingType!=="automatic")return {state:"unknown",reason:result.reason||"unverified"};
  if(p.status==="sent"&&typeof p.sentAt==="string"&&Number.isFinite(Date.parse(p.sentAt)))return {state:"published",providerId};
  if(p.status==="error")return {state:"provider_error",providerId};
  return {state:"pending",providerId};
 }
 return Object.freeze({checkChannel,createPost,readPost});
}
