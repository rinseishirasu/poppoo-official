// Shared HTTP form validation after authentication and CSRF checks.
export function validateStreamingCommandForm(form,path){
 const action=path.slice("/schedule/live/".length);
 if(!["start","end","extend","adhoc"].includes(action)||path!=="/schedule/live/"+action)return false;
 const one=k=>form.getAll(k).length===1&&typeof form.get(k)==="string";
 const key=k=>one(k)&&/^[A-Za-z0-9_-]{1,128}$/.test(form.get(k));
 if(!key("requestId"))return false;
 if(action==="adhoc")return true;
 if(!key("id")||!one("revision")||!one("expectedRevision")||!/^(0|[1-9][0-9]{0,15})$/.test(form.get("expectedRevision"))||!Number.isSafeInteger(Number(form.get("expectedRevision"))))return false;
 if(action==="start"&&form.get("expectedRevision")!=="0")return false;
 if(action==="end"&&(!one("confirm")||form.get("confirm")!=="yes"))return false;
 if(action==="extend"&&(!one("minutes")||!/^\d{2,3}$/.test(form.get("minutes"))||Number(form.get("minutes"))<15||Number(form.get("minutes"))>120))return false;
 return true;
}
