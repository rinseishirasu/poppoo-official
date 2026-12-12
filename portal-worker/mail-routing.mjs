// POPPOO mail primitives. No live calls until a caller supplies an enabled binding.
export const MAIL_DOMAIN = "poppoo.jp";
const reserved = new Set(("info contact recruit business press event support report privacy office president vice-president pr sales management member-support planning creative system accounting admin webmaster postmaster hostmaster abuse security billing alerts dmarc noreply notification root mail www portal manager staff api").split(" "));
const commonAliases = new Set("info contact recruit business press event support report privacy office president vice-president pr sales management member-support planning creative system accounting admin webmaster postmaster hostmaster abuse security billing alerts dmarc".split(" "));
const memberLocal = /^[a-z0-9_-]{1,64}$/;

export function memberMailAddress(memberId) {
  if (typeof memberId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(memberId)) throw new Error("member-id-mail-format");
  const local = memberId.toLowerCase();
  if (reserved.has(local)) throw new Error("member-id-mail-reserved");
  return local + "@" + MAIL_DOMAIN;
}

export function planMemberMail(memberIds, occupied = []) {
  const used = new Set(occupied.map(x => String(x).toLowerCase()));
  const result = [];
  for (const memberId of memberIds) {
    try {
      const address = memberMailAddress(memberId);
      if (used.has(address)) throw new Error("member-id-mail-conflict");
      used.add(address);
      result.push({memberId, address, state:"reserved"});
    } catch (err) {
      result.push({memberId, address:null, state:"blocked", reason:err.message});
    }
  }
  return result;
}

export function forwardingAddress(value) {
  if (typeof value !== "string") throw new Error("destination-invalid");
  const email = value.trim();
  // Conservative ASCII dot-atom subset; Cloudflare API imposes a 90-character limit.
  const match = /^([A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*)@([A-Za-z0-9.-]+)$/.exec(email);
  if (!match || email.length > 90 || match[1].length > 64) throw new Error("destination-invalid");
  const domain = match[2].toLowerCase(), labels=domain.split(".");
  if (labels.length < 2 || labels.some(s=>! /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s))) throw new Error("destination-invalid");
  if (domain===MAIL_DOMAIN || domain.endsWith("."+MAIL_DOMAIN)) throw new Error("destination-loop");
  return match[1]+"@"+domain;
}

export function forwardRulePayload(memberId, destination, verifiedDestination, memberProof) {
  const address = memberMailAddress(memberId), target = forwardingAddress(destination);
  // Cloudflare account-wide verification alone is NOT proof for this member.
  // The calling service must establish and persist fresh member-bound proof.
  if (!verifiedDestination || verifiedDestination.email !== target ||
      typeof verifiedDestination.verified !== "string" ||
      !Number.isFinite(Date.parse(verifiedDestination.verified)) ||
      !memberProof || memberProof.memberId !== memberId ||
      memberProof.destination !== target || memberProof.verified !== true)
    throw new Error("destination-unverified");
  return {name:"POPPŌ member "+address,enabled:true,
    matchers:[{type:"literal",field:"to",value:address}],
    actions:[{type:"forward",value:[target]}]};
}

const validProviderId = id => typeof id==="string" && /^[a-f0-9]{32}$/i.test(id);
// Keep the Workers global receiver when calling the native Fetch API.
const workerFetch = (url, options) => globalThis.fetch(url, options);
function transportFailure(error) {
  if (error instanceof TypeError && /illegal invocation|incompatible receiver|invalid this/i.test(error.message)) return "fetch-context";
  if (error?.name === "AbortError" || error?.name === "TimeoutError") return "transport-timeout";
  return "transport-failed";
}
export function emailRoutingClient(env, transport=workerFetch) {
  if (env.POPPOO_MAIL_ROUTING_ENABLED!=="true") throw new Error("routing-disabled");
  const account = env.POPPOO_MAIL_CF_ACCOUNT_ID, zone = env.POPPOO_MAIL_CF_ZONE_ID;
  const token = env.POPPOO_MAIL_CF_TOKEN;
  if (!validProviderId(account)||!validProviderId(zone)||typeof token!=="string"||! /^[A-Za-z0-9_-]+$/.test(token))
    throw new Error("routing-config-invalid");
  const base="https://api.cloudflare.com/client/v4";
  const addresses="/accounts/"+account+"/email/routing/addresses";
  const rules="/zones/"+zone+"/email/routing/rules";
  async function request(method,path,body,withMeta=false){
    let response, data;
    try{
      response=await transport(base+path,{method,redirect:"manual",
        headers:{Authorization:"Bearer "+token,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},
        ...(body?{body:JSON.stringify(body)}:{})});
      if(response.status>=300&&response.status<400)throw new Error("routing-redirect-rejected");
      data=await response.json();
    }catch(error){if(error?.message==="routing-redirect-rejected")throw error;throw new Error("routing-transport-failed");}
    if (!response.ok || data?.success!==true || !data.result || typeof data.result!=="object")
      throw new Error("routing-provider-rejected");
    return withMeta?data:data.result;
  }
  async function list(path,query=""){
    const out=[];
    for(let page=1;page<=20;page++){
      const data=await request("GET",path+"?per_page=50&page="+page+query,undefined,true);
      if(!Array.isArray(data.result)||data.result.length>50)throw Error("routing-list-invalid");
      out.push(...data.result);
      const info=data.result_info;
      if(info&&Number.isInteger(info.total_pages)){
        if(info.page!==page||info.total_pages<0||info.total_pages>20)throw Error("routing-list-invalid");
        if(page>=info.total_pages)return out;
      }else if(data.result.length<50)return out;
    }
    throw Error("routing-list-incomplete");
  }
  return Object.freeze({
    async findDestination(email){
      const target=forwardingAddress(email);
      const found=[...await list(addresses,"&verified=true"),...await list(addresses,"&verified=false")].filter(row=>row?.email===target);
      const byId=new Map(found.map(row=>[row.id,row]));
      if(byId.size>1||found.some(row=>!validProviderId(row.id)))throw Error("destination-conflict");
      return byId.size===1?[...byId.values()][0]:null;
    },
    listRules:()=>list(rules),
    getCatchAll:()=>request("GET",rules+"/catch_all"),
    getRule:id=>{
      if(!validProviderId(id))throw Error("rule-id-invalid");
      return request("GET",rules+"/"+id);
    },
    stopMemberRule:(id,memberId)=>{
      if(!validProviderId(id))throw Error("rule-id-invalid");
      const address=memberMailAddress(memberId);
      // Explicit drop instead of disabled forwarding: a catch-all must not
      // receive messages intended for a suspended or retired member.
      return request("PUT",rules+"/"+id,{name:"POPPŌ member "+address,enabled:true,matchers:[{type:"literal",field:"to",value:address}],actions:[{type:"drop"}]});
    },
    updateMemberRule:(id,memberId,destination,verifiedDestination,memberProof)=>{
      if(!validProviderId(id))throw Error("rule-id-invalid");
      return request("PUT",rules+"/"+id,forwardRulePayload(memberId,destination,verifiedDestination,memberProof));
    },
    // Common aliases are reserved names, never arbitrary submitted addresses.
    writeCommonRule:(id,local,destination,verifiedDestination,proof)=>{
      if(typeof local!=="string"||!commonAliases.has(local))throw Error("common-alias-invalid");
      if(id!==null&&!validProviderId(id))throw Error("rule-id-invalid");
      const address=local+"@"+MAIL_DOMAIN,target=forwardingAddress(destination);
      if(verifiedDestination?.email!==target||!validProviderId(verifiedDestination.id)||typeof verifiedDestination.verified!=="string"||!Number.isFinite(Date.parse(verifiedDestination.verified))||proof?.local!==local||proof?.destination!==target||proof?.verified!==true)throw Error("destination-unverified");
      return request(id===null?"POST":"PUT",id===null?rules:rules+"/"+id,{name:"POPPŌ common "+address,enabled:true,matchers:[{type:"literal",field:"to",value:address}],actions:[{type:"forward",value:[target]}]});
    },
    stopCommonRule:(id,local)=>{
      if(!validProviderId(id)||!commonAliases.has(local))throw Error("common-rule-invalid");
      const address=local+"@"+MAIL_DOMAIN;
      return request("PUT",rules+"/"+id,{name:"POPPŌ common "+address,enabled:true,matchers:[{type:"literal",field:"to",value:address}],actions:[{type:"drop"}]});
    },
    registerDestination:email=>request("POST",addresses,{email:forwardingAddress(email)}),
    getDestination:id=>{
      if(!validProviderId(id))throw new Error("destination-id-invalid");
      return request("GET",addresses+"/"+id);
    },
    // Only call after a durable reservation, collision check and member-bound verification.
    createMemberRule:(memberId,destination,verifiedDestination,memberProof)=>
      request("POST",rules,forwardRulePayload(memberId,destination,verifiedDestination,memberProof))
  });
}


/** Read-only diagnostics. Never return credentials, addresses or provider payloads. */
export async function diagnoseMailRouting(env, transport=workerFetch) {
  const config={
    routing:env.POPPOO_MAIL_ROUTING_ENABLED==="true",
    account:validProviderId(env.POPPOO_MAIL_CF_ACCOUNT_ID),
    zone:validProviderId(env.POPPOO_MAIL_CF_ZONE_ID),
    token:typeof env.POPPOO_MAIL_CF_TOKEN==="string" && /^[A-Za-z0-9_-]+$/.test(env.POPPOO_MAIL_CF_TOKEN)
  };
  const result={config,rules:"not-tested",catchAll:"not-tested",destinations:"not-tested",catchAllEnabled:null};
  if(!Object.values(config).every(Boolean))return result;
  const base="https://api.cloudflare.com/client/v4";
  async function probe(path,kind){
    try {
      const response=await transport(base+path,{method:"GET",redirect:"manual",headers:{Authorization:"Bearer "+env.POPPOO_MAIL_CF_TOKEN,Accept:"application/json"}});
      if(response.status>=300&&response.status<400)return "redirect-rejected";
      if(response.status===401||response.status===403)return "permission-denied";
      if(!response.ok)return "http-error";
      let data;try{data=await response.json();}catch{return "invalid-response";}
      if(data?.success!==true)return "provider-rejected";
      if(kind==="catchAll"){
        if(typeof data.result?.enabled!=="boolean")return "invalid-response";
        result.catchAllEnabled=data.result.enabled;
      }else if(!Array.isArray(data.result))return "invalid-response";
      return "ok";
    }catch(error){return transportFailure(error);}
  }
  const rules="/zones/"+env.POPPOO_MAIL_CF_ZONE_ID+"/email/routing/rules";
  const addresses="/accounts/"+env.POPPOO_MAIL_CF_ACCOUNT_ID+"/email/routing/addresses";
  [result.rules,result.catchAll,result.destinations]=await Promise.all([
    probe(rules+"?per_page=50&page=1","rules"),
    probe(rules+"/catch_all","catchAll"),
    probe(addresses+"?per_page=50&page=1","destinations")
  ]);
  return result;
}
