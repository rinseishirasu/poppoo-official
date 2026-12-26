// Optional Worker binding. Share one per-client budget across both read routes.
export async function publicApiLimit(request,env){
 const headers={"Cache-Control":"no-store","Vary":"Origin","X-Content-Type-Options":"nosniff","Content-Type":"application/json"};
 const reject=(status,error,extra={})=>new Response(JSON.stringify({ok:false,error}),{status,headers:{...headers,...extra}});
 const origin=request.headers.get("Origin");
 if(origin&&!["https://poppoo.jp","https://www.poppoo.jp","https://rinseishirasu.github.io"].includes(origin))return reject(403,"Forbidden");
 if(origin)headers["Access-Control-Allow-Origin"]=origin;
 if(request.method!=="GET")return reject(405,"Method not allowed",{Allow:"GET"});
 const unavailable=()=>reject(503,"Service unavailable");
 const ip=request.headers.get("CF-Connecting-IP");
 if(!ip||ip.length>45||!/^[0-9a-fA-F:.]+$/.test(ip))return unavailable();
 try{
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("public:"+ip.toLowerCase()));
  const key=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
  const result=await env.POPPOO_PUBLIC_API_LIMITER.limit({key});
  if(result?.success===true)return null;
  if(result?.success===false)return reject(429,"Too many requests",{"Retry-After":"60"});
 }catch{}
 return unavailable();
}
