// Conservative observed viewer path; syntax validation only, no network requests.
// Strip all query parameters, including referral/tracking tokens.
export function normalizeRealityStreamUrl(input){
 if(typeof input!=="string"||input.length>500)return null;
 const value=input.trim();
 if(!/^https:\/\/reality\.app\/viewer\/[1-9][0-9]{0,19}\/?(?:\?[^\s#]*)?$/.test(value))return null;
 if(/[\\\u0000-\u001f\u007f]/.test(value))return null;
 try{const url=new URL(value);if(url.origin!=="https://reality.app"||url.username||url.password||url.hash)return null;return url.origin+url.pathname.replace(/\/$/,"");}catch{return null;}
}
