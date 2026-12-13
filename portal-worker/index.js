// Portal authentication: initial administrator and login.
const PORTAL_REVISION="renewal-update-rc1";
// Renewal configuration: only explicitly listed optional features may be consolidated.
const GROUPED_FEATURE_KEYS=Object.freeze([
 "PORTAL_ACCOUNT_LINK_AUTH_ENABLED",
 "PORTAL_ACCOUNT_LINK_ENABLED",
 "PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED",
 "PORTAL_ACHIEVEMENT_BADGES_ENABLED",
 "PORTAL_ACTIVITY_ANALYTICS_ENABLED",
 "PORTAL_ACTIVITY_EXPORT_ENABLED",
 "PORTAL_BADGE_IMAGES_ENABLED",
 "PORTAL_BADGE_REMOVAL_ENABLED",
 "PORTAL_BADGE_REVOCATION_ENABLED",
 "PORTAL_BUSINESS_NAVIGATION_ENABLED",
 "PORTAL_CALENDAR_ENABLED",
 "PORTAL_CALENDAR_ICS_ENABLED",
 "PORTAL_CMS_EVENTS_ENABLED",
 "PORTAL_COLLAB_BOARD_ENABLED",
 "PORTAL_COMMUNICATION_CENTER_ENABLED",
 "PORTAL_COMMUNICATION_ENABLED",
 "PORTAL_COMMUNICATION_SHARED_DISCORD_ENABLED",
 "PORTAL_CONFIG_HISTORY_ENABLED",
 "PORTAL_CREATIVE_ASSETS_ENABLED",
 "PORTAL_DELEGATION_EXPIRY_ENABLED",
 "PORTAL_DELETION_CONFIRM_ENABLED",
 "PORTAL_DELETION_IMPACT_ENABLED",
 "PORTAL_DEPARTMENT_WORK_ENABLED",
 "PORTAL_EXTENDED_EXPORT_ENABLED",
 "PORTAL_EXTENDED_REMINDERS_ENABLED",
 "PORTAL_HANDOVER_ENABLED",
 "PORTAL_INACTIVE_GOVERNANCE_ENABLED",
 "PORTAL_INCIDENT_CENTER_ENABLED",
 "PORTAL_KNOWLEDGE_CENTER_ENABLED",
 "PORTAL_LIFECYCLE_ENABLED",
 "PORTAL_MANAGEMENT_ENABLED",
 "PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED",
 "PORTAL_MANAGEMENT_MEETING_OUTCOMES_ENABLED",
 "PORTAL_MEMBER_CARDS_ENABLED",
 "PORTAL_MEDIA_INTAKE_ENABLED",
 "PORTAL_MEDIA_PUBLICATION_ENABLED",
 "PORTAL_MEMBER_DISCORD_ENABLED",
 "PORTAL_MEMBER_REFLECTIONS_ENABLED",
 "PORTAL_MEMBER_SUPPORT_ENABLED",
 "PORTAL_MEMBER_VOICE_ENABLED",
 "PORTAL_MONTHLY_PLAN_ENABLED",
 "PORTAL_OFFICIAL_PROJECTS_ENABLED",
 "PORTAL_ORGANIZATION_ADVANCE_ENABLED",
 "PORTAL_ORGANIZATION_ENABLED",
 "PORTAL_PARTNERSHIP_CENTER_ENABLED",
 "PORTAL_PROJECT_OPERATIONS_ENABLED",
 "PORTAL_RECURRING_OPERATIONS_ENABLED",
 "PORTAL_RETENTION_POLICY_ENABLED",
 "PORTAL_SCHEDULED_PUBLICATION_ENABLED",
 "PORTAL_STAFF_ENABLED",
 "PORTAL_STAFF_MEETINGS_ENABLED",
 "PORTAL_STAFF_NOTICES_ENABLED",
 "PORTAL_STAFF_REQUESTS_ENABLED",
 "PORTAL_STAFF_RESOURCES_ENABLED",
 "PORTAL_STREAMING_RECURRING_ENABLED",
 "PORTAL_SUPPORT_DELEGATION_ENABLED",
 "PORTAL_SUPPORT_DESK_ENABLED",
 "PORTAL_SURVEYS_ENABLED",
 "PORTAL_UNIFIED_SEARCH_ENABLED"
]);
function resolveFeatureEnvironment(env){
 const raw=env.PORTAL_FEATURE_FLAGS;
 if(raw===undefined)return env;
 let value;
 try{value=typeof raw==="string"&&raw.length<=8192?JSON.parse(raw):typeof raw==="object"?raw:null;}catch{return null;}
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==2||!Object.hasOwn(value,"version")||value.version!==1||!Object.hasOwn(value,"flags"))return null;
 const flags=value.flags;
 if(!flags||typeof flags!=="object"||Array.isArray(flags)||Object.keys(flags).length>GROUPED_FEATURE_KEYS.length)return null;
 for(const [key,enabled] of Object.entries(flags))if(!GROUPED_FEATURE_KEYS.includes(key)||typeof enabled!=="boolean")return null;
 // Individual variables take precedence, including explicit OFF. Never copy or parse secrets.
 const resolved=Object.create(env);
 for(const key of GROUPED_FEATURE_KEYS)if(env[key]===undefined&&Object.hasOwn(flags,key))Object.defineProperty(resolved,key,{value:String(flags[key]),enumerable:true});
 return resolved;
}

const encoder = new TextEncoder();
const ITERATIONS = 100000; // Compatibility test only; review before production.
const STRONG_ITERATIONS=600000;
const configuredIterations=env=>env.PASSWORD_KDF_ITERATIONS==="600000"?STRONG_ITERATIONS:ITERATIONS;
// Reject unverified runtime settings rather than silently weakening credentials.
const kdfConfigValid=env=>env.PASSWORD_KDF_ITERATIONS===undefined||env.PASSWORD_KDF_ITERATIONS==="100000";
const ADMIN_SESSION_SECONDS=3600, MEMBER_SESSION_SECONDS=28800, AUTH_IP_LIMIT=12, AUTH_EMAIL_LIMIT=5;
const sessionLifetime=role=>role==="admin"?ADMIN_SESSION_SECONDS:MEMBER_SESSION_SECONDS;
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
function randomToken(){return hex(crypto.getRandomValues(new Uint8Array(32)));}
async function digest(value){return hex(await crypto.subtle.digest("SHA-256",encoder.encode(value)));}
// Keep the measured 100k compatibility setting for this test build.
// New credentials additionally use a separately stored high-entropy HMAC key.
const pepperReady=env=>typeof env.PASSWORD_PEPPER==="string"&&/^[a-f0-9]{64}$/i.test(env.PASSWORD_PEPPER);
async function prehash(password,env){
 if(!pepperReady(env))throw Error("Password pepper missing");
 const key=await crypto.subtle.importKey("raw",Uint8Array.from(env.PASSWORD_PEPPER.match(/../g),v=>parseInt(v,16)),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return hex(await crypto.subtle.sign("HMAC",key,encoder.encode(password)));
}
async function derive(password,salt,iterations=ITERATIONS){
 const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
 return hex(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:encoder.encode(salt),iterations},key,256));
}
const passwordValid=p=>typeof p==="string"&&p.length>=20&&encoder.encode(p).length<=1024;
export async function hashPassword(password,env){
 if(!passwordValid(password))throw Error("Invalid password length");
 if(!kdfConfigValid(env))throw Error("Invalid KDF configuration");
 const salt=randomToken(),iterations=configuredIterations(env);
 return "pbkdf2-sha256-hmac-v1$"+iterations+"$"+salt+"$"+await derive(await prehash(password,env),salt,iterations);
}
export async function verifyPassword(password,stored,env){
 if(typeof password!=="string"||encoder.encode(password).length>1024||typeof stored!=="string")return false;
 const [algorithm,iterations,salt,expected,...extra]=stored.split("$");
 if(extra.length||!["pbkdf2-sha256","pbkdf2-sha256-hmac-v1"].includes(algorithm)||(![String(ITERATIONS),String(STRONG_ITERATIONS)].includes(iterations)||algorithm==="pbkdf2-sha256"&&iterations!==String(ITERATIONS))||!/^[a-f0-9]{64}$/.test(salt||"")||!/^[a-f0-9]{64}$/.test(expected||""))return false;
 if(algorithm==="pbkdf2-sha256-hmac-v1"&&!pepperReady(env))return false;
 const actual=await derive(algorithm==="pbkdf2-sha256-hmac-v1"?await prehash(password,env):password,salt,Number(iterations));
 const bytes=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
 return crypto.subtle.timingSafeEqual(bytes(actual),bytes(expected));
}
// D1 meta.changes includes trigger writes. RETURNING counts only directly affected rows.
const oneAffected=result=>result?.success===true&&Array.isArray(result.results)&&result.results.length===1&&result.results[0]?.affected===1;
export async function createSession(db,accountId,expectedHash,expectedEmail=null){
 const token=randomToken(),t=Math.floor(Date.now()/1000),expires=t+MEMBER_SESSION_SECONDS;
 const result=await db.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) SELECT ?,id,CASE WHEN role='admin' THEN ? ELSE ? END FROM accounts WHERE id=? AND status='active' AND password_hash=? AND (? IS NULL OR email=?) RETURNING 1 AS affected").bind(await digest(token),t+ADMIN_SESSION_SECONDS,expires,accountId,expectedHash,expectedEmail,expectedEmail).all();
 if(!oneAffected(result))throw new Error("Account unavailable");
 return {token,expires};
}
export async function readSession(db,token){
 if(!/^[a-f0-9]{64}$/.test(token||""))return null;
 return db.prepare("SELECT a.id,a.member_id,a.role FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>? AND a.status='active' AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour'))").bind(await digest(token),Math.floor(Date.now()/1000)).first();
}
async function readMailSession(db,token){
 const session=await readSession(db,token);
 return session?{...session,mailContextHash:await digest(token)}:null;
}
export async function revokeSession(db,token){
 if(/^[a-f0-9]{64}$/.test(token||""))await db.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await digest(token)).run();
}
export function sessionCookie(token,role){return "__Host-poppoo_session="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+sessionLifetime(role);}
export function clearSessionCookie(){return "__Host-poppoo_session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0";}
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"}});}
const now=()=>Math.floor(Date.now()/1000);
const validEmail=e=>typeof e==="string"&&e.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const cookie=request=>(request.headers.get("Cookie")||"").match(/(?:^|;\s*)__Host-poppoo_session=([a-f0-9]{64})(?:;|$)/)?.[1]||"";
async function rateLimitState(db,key,max){
 const hash=await digest(key),t=now();
 const row=await db.prepare("INSERT INTO login_limits(bucket_hash,attempts,window_until) VALUES (?,1,?) ON CONFLICT(bucket_hash) DO UPDATE SET attempts=CASE WHEN window_until<=? THEN 1 ELSE MIN(attempts+1,1000000) END, window_until=CASE WHEN window_until<=? THEN excluded.window_until ELSE window_until END RETURNING attempts,window_until").bind(hash,t+900,t,t).first();
 return {allowed:row.attempts<=max,retryAfter:Math.max(1,Math.min(900,row.window_until-t)),windowUntil:row.window_until};
}
async function limit(db,key,max){return (await rateLimitState(db,key,max)).allowed;}
function administrativeThrottleResponse(state,back){
 const response=page("admin","操作回数の上限に達しました。あと約"+state.retryAfter+"秒後に再度お試しください。",429,'<p>操作は登録されていません。</p><p><a href="'+back+'">管理画面へ戻る</a></p>',"admin");
 response.headers.set("Retry-After",String(state.retryAfter));
 return response;
}
async function administrativeThrottle(db,key,max,back){
 const state=await rateLimitState(db,key,max);
 return state.allowed?null:administrativeThrottleResponse(state,back);
}
async function equalSecret(a,b){
 if(typeof a!=="string"||typeof b!=="string"||b.length<32||a.length>1024)return false;
 const [x,y]=await Promise.all([crypto.subtle.digest("SHA-256",encoder.encode(a)),crypto.subtle.digest("SHA-256",encoder.encode(b))]);
 return crypto.subtle.timingSafeEqual(x,y);
}
const PORTAL_NAV={
 member:[["home","/","HOME","ダッシュボード"],["mxActivity","/member/activity","ACTIVITY HUB","配信活動の入口"],["mxContact","/member/contact","CONTACT HUB","連絡の入口"],["mxProfile","/member/profile","MY PAGE","マイページの入口"],["mxOther","/member/more","MORE","その他の機能"],["profile","/profile","PROFILE","プロフィール"],["avatars","/avatars","AVATAR","画像管理"],["schedule","/schedule","SCHEDULE","配信予定"],["events","/events","EVENTS","参加イベント"],["activity","/activity","ACTIVITY","活動・記念日"],["notices","/notices","NOTICES","お知らせ"],["messages","/messages","MESSAGES","個別メッセージ"],["applications","/applications","REQUESTS","各種申請"],["account","/account","ACCOUNT","アカウント設定"]],
 admin:[["admin","/admin","DASHBOARD","運営ダッシュボード"],["oxAdminReview","/admin/hub/review","REVIEW HUB","審査・承認の入口"],["oxAdminPeople","/admin/hub/people","MEMBER HUB","メンバー管理の入口"],["oxAdminWork","/admin/hub/work","WORK HUB","運営業務の入口"],["oxAdminMore","/admin/hub/more","MORE","その他の管理機能"],["adminAccounts","/admin/accounts","ACCOUNTS","アカウント管理"],["reviews","/admin/reviews","REVIEWS","プロフィール・画像審査"],["operations","/admin/operations","OPERATIONS","運営連絡・申請管理"],["adminEvents","/admin/events","EVENTS","参加イベント管理"],["notificationLog","/admin/notifications","DISCORD","通知履歴"],["adminMessages","/admin/messages","MESSAGES","個別メッセージ"],["activityReport","/admin/activity-report","REPORT","活動状況集計"],["tasks","/admin/tasks","TASKS","運営タスク"],["dossier","/admin/dossier","MEMBERS","メンバーカルテ"],["audit","/admin/audit","AUDIT","監査履歴"],["account","/account","ACCOUNT","アカウント設定"]]
};
const PORTAL_TITLES={mailSetup:"メール受信設定",oxStaffWork:"担当業務",oxStaffContact:"運営連絡・会議",oxStaffPeople:"組織・役職",oxStaffMore:"その他の運営機能",oxStaffNotices:"運営連絡",oxStaffMeetings:"運営会議・議事録",oxStaffRequests:"部署間業務依頼",oxStaffResources:"運営資料",oxStaffSupport:"担当問い合わせ",oxStaffPermissions:"有効権限・付与元診断",oxStaffUpdates:"部署の引継ぎ連絡",oxAdminReview:"審査・承認",oxAdminPeople:"メンバー管理",oxAdminWork:"運営業務",oxAdminMore:"その他の管理機能",mxPortals:"ポータル一覧",mxRequests:"申請状況",mxActivity:"配信活動",mxContact:"連絡",mxProfile:"マイページ",mxOther:"その他の機能",departmentWork:"部署の業務・営業管理",portalCalendar:"配信・参加イベントカレンダー",accountIntegration:"アカウント統合・モード切替",staffHome:"STAFF PORTAL",staffOrganization:"運営組織図",managementContact:"担当者との個別連絡・面談",managerCenter:"MANAGER CENTER",myManagers:"担当マネージャー",managementHistory:"担当変更履歴",events:"参加イベント",adminEvents:"参加イベント管理",accountDelete:"アカウント削除確認",administrators:"運営管理者管理",csrf:"操作画面の再読み込み",setup:"初期管理者登録",login:"ログイン",activate:"初回パスワード設定",home:"ダッシュボード",admin:"運営ダッシュボード",adminAccounts:"アカウント管理",profile:"プロフィール変更申請",avatars:"アバター画像管理",schedule:"配信スケジュール",activity:"活動記録・記念日",notices:"運営からのお知らせ",applications:"各種申請",operations:"運営連絡・申請管理",reviews:"プロフィール・画像審査",account:"アカウント設定",audit:"監査履歴",notificationLog:"Discord通知履歴",messages:"個別メッセージ",adminMessages:"個別メッセージ",activityReport:"活動状況集計",tasks:"運営タスク管理",dossier:"メンバーカルテ"};
const PORTAL_NAV_GROUPS={
 member:[["ホーム",["home"]],["配信活動",["schedule","events","activity","mxActivity"]],["連絡",["notices","messages","mxContact"]],["マイページ",["profile","avatars","mxProfile"]],["その他",["applications","account","mxOther"]]],
 admin:[["ホーム",["admin"]],["審査・承認",["reviews","adminEvents","oxAdminReview"]],["メンバー管理",["adminAccounts","dossier","activityReport","oxAdminPeople"]],["運営業務",["operations","tasks","adminMessages","notificationLog","oxAdminWork"]],["その他・設定",["audit","account","oxAdminMore"]]]
};
const STAFF_NAV=[["staffHome","/staff","DASHBOARD","運営ポータル"],["oxStaffWork","/staff/hub/work","WORK HUB","担当業務"],["oxStaffContact","/staff/hub/contact","CONTACT HUB","連絡・会議"],["oxStaffPeople","/staff/hub/people","ORGANIZATION HUB","組織・役職"],["oxStaffMore","/staff/hub/more","MORE","その他"],["staffOrganization","/staff/organization","ORGANIZATION","運営組織図"],["account","/account","ACCOUNT","アカウント設定"]];
const MANAGER_NAV=[["managerCenter","/manager","DASHBOARD","ダッシュボード"],["oxManagerPeople","/manager#manager-contacts","PEOPLE","担当メンバー"],["managementContact","/manager#ox-manager-inbox","CONTACT","個別連絡"],["oxManagerMeetings","/manager#ox-manager-meetings","MEETING","面談管理"],["oxManagerMore","/manager#ox-manager-more","MORE","その他・支援"],["account","/account","ACCOUNT","アカウント設定"]];
function portalMenuModel(kind,mode,context=""){
 const staff=context==="staff"||mode.startsWith("oxStaff")||["staffHome","staffOrganization","departmentWork"].includes(mode),manager=context==="manager"||mode==="managerCenter";
 if(staff||manager){const home=kind==="admin"?"/admin":"/",items=[...(staff?STAFF_NAV:MANAGER_NAV),["return",home,"RETURN",kind==="admin"?"ADMIN CENTERへ戻る":"MEMBER PORTALへ戻る"]];return {items,groups:[[staff?"運営メンバー":"担当マネージャー",items.slice(0,-1).map(x=>x[0])],["ポータル切替",["return"]]],label:staff?"STAFF MENU":"MANAGER MENU"};}
 return {items:PORTAL_NAV[kind],groups:PORTAL_NAV_GROUPS[kind],label:kind==="admin"?"ADMIN MENU":"MEMBER MENU"};
}
function portalNavGroups(kind,mode,context=""){
 const model=portalMenuModel(kind,mode,context),byId=new Map(model.items.map(item=>[item[0],item]));
 return model.groups.map(([label,ids])=>'<div class="portal-nav-group" role="group" aria-label="'+esc(label)+'"><p class="portal-nav-label">'+esc(label)+'</p><div class="portal-nav-items">'+ids.map(id=>{const [,url,en,ja]=byId.get(id);return '<a href="'+url+'"'+(id===mode?' aria-current="page"':'')+'><small>'+en+'</small><span>'+ja+'</span></a>';}).join("")+'</div></div>').join("");
}
// MX01: authenticated member shell only; no new permissions or endpoints.
const MX_TABS=[
 ["home","/","ホーム","M3 10l9-7 9 7v11h-6v-7H9v7H3z",["home"]],
 ["activity","/member/activity","配信活動","M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4",["mxActivity","schedule","events","activity","portalCalendar"]],
 ["contact","/member/contact","連絡","M3 4h18v13H9l-6 4z M7 9h10 M7 13h7",["mxContact","notices","messages","myManagers","managementContact"]],
 ["profile","/member/profile","マイページ","M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a8 8 0 0 1 16 0v2z",["mxProfile","profile","avatars"]],
 ["other","/member/more","その他","M4 6h16 M4 12h16 M4 18h16",["mxOther","mxRequests","mxPortals","applications","account","accountIntegration"]]
];
// Keep hub URLs for breadcrumbs and old bookmarks, but let daily actions
// land directly on the existing feature page in the mobile navigation.
const REBORN_DIRECT={
 member:{activity:["schedule","配信予定"],contact:["messages","連絡"],profile:["profile","プロフィール"]},
 admin:{review:["reviews","審査"],people:["adminAccounts","メンバー"],work:["operations","運営連絡"]},
 staff:{people:["staffOrganization","組織図"]}
};
function rebornTab(context,id,url,label,current){
 const target=REBORN_DIRECT[context]?.[id];
 if(!target)return [url,label,current];
 const nav=context==="staff"?STAFF_NAV:PORTAL_NAV[context];
 const entry=nav.find(row=>row[0]===target[0]);
 return entry?[entry[1],target[1],entry[0]]:[url,label,current];
}
function mxBottomNav(mode){
 return '<nav class="mx-bottom-nav" aria-label="メンバー主要メニュー">'+MX_TABS.map(([id,url,label,path,modes])=>{
  let current=modes[0];
  [url,label,current]=rebornTab("member",id,url,label,current);
  return '<a data-mx-tab="'+id+'" href="'+url+'"'+(modes.includes(mode)?' class="is-active" aria-current="' + (mode===current?"page":"true") + '"' : '')+'><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg><span>'+label+'</span></a>';
 }).join("")+'</nav>';
}
function mxBreadcrumb(mode,title){
 if(mode==="home")return "";
 const tab=MX_TABS.find(t=>t[4].includes(mode));
 const parent=tab&&tab[0]!=="home"&&!["mxActivity","mxContact","mxProfile","mxOther"].includes(mode)?'<a href="'+tab[1]+'">'+esc(tab[2])+'</a><span aria-hidden="true">›</span>':"";
 return '<nav class="mx-breadcrumb" aria-label="パンくずリスト"><a href="/">ホーム</a><span aria-hidden="true">›</span>'+parent+'<span aria-current="page">'+esc(title)+'</span></nav>';
}
// MX15: browser-local settings, isolated per account; no credential or member profile stored.
const MX_QUICK_SCRIPT=`(()=>{const root=document.querySelector("[data-mx-quick-key]");if(!root)return;const key="poppoo.mx.quick.v1."+root.dataset.mxQuickKey,boxes=Array.from(root.querySelectorAll("input[data-mx-choice]")),cards=Array.from(root.querySelectorAll("[data-mx-quick-id]")),status=root.querySelector("[data-mx-quick-status]");const apply=ids=>{boxes.forEach(b=>b.checked=ids.includes(b.value));cards.forEach(c=>c.hidden=!ids.includes(c.dataset.mxQuickId));};const defaults=()=>boxes.filter(b=>b.dataset.mxDefault==="1").map(b=>b.value);try{const raw=localStorage.getItem(key);if(raw){const saved=JSON.parse(raw);if(Array.isArray(saved)){const ids=saved.filter(id=>boxes.some(b=>b.value===id));if(ids.length)apply(ids);}}}catch{}root.querySelector("[data-mx-quick-save]").addEventListener("click",()=>{const ids=boxes.filter(b=>b.checked).map(b=>b.value);if(!ids.length){status.textContent="1つ以上選択してください。";return;}apply(ids);try{localStorage.setItem(key,JSON.stringify(ids));status.textContent="このブラウザーに保存しました。";}catch{status.textContent="表示を変更しました。ブラウザーに保存できませんでした。";}});root.querySelector("[data-mx-quick-reset]").addEventListener("click",()=>{apply(defaults());try{localStorage.removeItem(key);status.textContent="初期設定に戻しました。";}catch{status.textContent="表示を初期設定に戻しました。保存済み設定は削除できませんでした。";}});root.querySelector("[data-mx-quick-settings]").hidden=false;})();`;
function mxQuickSection(env,accountKey){
 const items=[
 ["schedule","配信予定を登録",publicationReady(env)?"/schedule#mx-schedule-new":"/schedule",publicationReady(env)?"ソロ配信の公開登録":"公開登録停止中・予定確認",true],
 ["events","イベント参加登録","/events","既存イベントを検索・参加",true],
 ["profile","プロフィール編集","/profile#mx-profile-editor","公開情報の変更申請",true],
 ["media","画像を提出",mediaIntakeEnabled(env)?"/media":"/avatars","アイコン・ヘッダー・アバター",true],
 ["activity","活動記録","/activity","活動・記念日の記録",true],
 ["applications","各種申請","/applications#mx-application-new","運営への申請",true],
 ["messages","個別メッセージ","/messages","運営との連絡",false],
 ["notices","お知らせ","/notices","運営からの連絡",false],
 ["requests","申請状況","/member/requests","審査・差し戻しを確認",false]
 ];
 if(calendarEnabled(env))items.push(["calendar","カレンダー","/member/calendar","公開配信・イベント予定",false]);
 if(communicationCenterEnabled(env))items.push(["notifications","通知センター","/communication-center?view=unread","未確認通知",false]);
 if(memberSupportEnabled(env))items.push(["goals","活動目標","/member-support/goals","活動目標と進捗",false]);
 return '<section class="portal-section" aria-labelledby="member-quick-title" data-mx-quick-key="'+esc(accountKey)+'"><h2 id="member-quick-title">よく使う機能</h2><div class="mx-quick-grid">'+items.map(([id,label,url,description,selected])=>'<a data-mx-quick-id="'+id+'" class="portal-tile overview-shortcut" href="'+esc(url)+'"'+(selected?"":" hidden")+'><strong>'+esc(label)+'</strong><p>'+esc(description)+'</p></a>').join("")+'</div><details data-mx-quick-settings hidden><summary>よく使う機能をカスタマイズ</summary><p>このブラウザー・アカウントごとの設定です。他の端末には同期されません。</p><div class="mx-choice-grid">'+items.map(([id,label,,,selected])=>'<label><input type="checkbox" data-mx-choice data-mx-default="'+(selected?"1":"0")+'" value="'+id+'"'+(selected?" checked":"")+'>'+esc(label)+'</label>').join("")+'</div><button type="button" data-mx-quick-save>表示設定を保存</button><button type="button" data-mx-quick-reset>初期設定に戻す</button><p role="status" data-mx-quick-status></p></details></section>';
}
const MX_STYLE=`
.mx-member .portal-header-actions{flex-wrap:wrap;gap:8px}.mx-member .portal-header-actions a{min-height:44px}.mx-member .portal-tile{overflow-wrap:anywhere}.mx-member .mx-quick-grid a:focus-visible,.mx-member .mx-bottom-nav a:focus-visible{outline-offset:-3px}.mx-member .mx-quick-grid a{min-height:64px}.mx-member .mx-choice-grid label{overflow-wrap:anywhere}@media(max-width:900px){html:has(body.mx-member){scroll-padding-bottom:calc(84px + env(safe-area-inset-bottom,0px))}.mx-member input:not([type=checkbox]):not([type=radio]),.mx-member select,.mx-member textarea{font-size:16px}.mx-member .portal-header-actions .portal-mode{display:none}.mx-member .portal-header-actions{justify-content:flex-end}.mx-member .mx-bottom-nav{padding-left:max(4px,env(safe-area-inset-left,0px));padding-right:max(4px,env(safe-area-inset-right,0px))}}@media(max-width:360px){.mx-member .mx-quick-grid,.mx-member .mx-choice-grid{gap:6px}.mx-member .mx-priority-list a{padding:8px;gap:6px}}@media(forced-colors:active){.mx-member .mx-bottom-nav a.is-active{outline:2px solid Highlight;outline-offset:-3px}}
.mx-quick-grid [hidden],.mx-member [data-mx-quick-settings][hidden]{display:none!important}.mx-choice-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.mx-choice-grid label{display:flex;align-items:center;gap:8px;margin:4px 0;min-height:44px}.mx-choice-grid input{flex:none}.mx-portal-link{display:inline-flex;align-items:center;min-height:44px;font-weight:700;text-decoration:none}.mx-quick-grid+details{margin-top:12px}
.mx-breadcrumb{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:.85rem;margin-bottom:10px;color:var(--muted)}.mx-breadcrumb a{display:inline-flex;align-items:center;min-height:44px}.mx-request-status{display:flex;flex-wrap:wrap;gap:8px}.mx-request-status a{padding:8px 10px;border:1px solid var(--line);border-radius:8px;min-height:44px;display:inline-flex;align-items:center}.mx-member article:target{outline:2px solid var(--blue);outline-offset:3px;scroll-margin-top:16px}.mx-member h2[id]{scroll-margin-top:16px}
.mx-next{margin-top:14px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--paper);color:var(--ink)}.mx-next small{display:block;font-weight:650}.mx-next strong{display:block;font-size:1.25rem}.mx-next p{margin:4px 0}.mx-next a{display:inline-flex;align-items:center;min-height:44px;font-weight:650}.mx-priority-list{border:1px solid var(--line);border-radius:12px;overflow:hidden}.mx-priority-list a{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:10px;padding:10px 12px;min-height:48px;text-decoration:none;color:var(--ink)}.mx-priority-list a+a{border-top:1px solid var(--line)}.mx-priority-list strong{color:var(--blue);white-space:nowrap}.mx-quick-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.mx-quick-grid a{min-width:0}.mx-quick-grid p{font-size:.82rem;margin:5px 0;color:var(--muted)}.mx-overview{margin:16px 0}.mx-overview .portal-metrics{margin-top:12px}@media(max-width:600px){.mx-quick-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.mx-hub{scroll-margin-top:16px}.mx-hub-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mx-hub-links a{display:flex;align-items:center;min-height:48px;border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--soft);color:var(--ink);font-weight:650;text-decoration:none;overflow-wrap:anywhere}.mx-hub-links a:hover{border-color:var(--blue)}.mx-bottom-nav{display:none}
@media(max-width:900px){body.mx-member{padding-bottom:calc(76px + env(safe-area-inset-bottom,0px))}body.mx-member .mx-bottom-nav{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));position:fixed;left:0;right:0;bottom:0;z-index:20;background:var(--paper);border-top:1px solid var(--line);padding:5px 4px calc(5px + env(safe-area-inset-bottom,0px));box-shadow:0 -4px 18px #142f5610}.mx-bottom-nav a{display:flex;flex-direction:column;gap:3px;align-items:center;justify-content:center;text-align:center;min-height:52px;min-width:0;border-radius:8px;padding:4px 1px;color:var(--muted);font-size:clamp(10px,2.8vw,12px);line-height:1.2;text-decoration:none}.mx-bottom-nav a.is-active{color:var(--blue);background:var(--soft);font-weight:750}body.mx-member:has(.mx-hub:target) .mx-bottom-nav a[data-mx-tab="home"]{background:transparent;color:var(--muted);font-weight:normal}body.mx-member:has(#mx-activity:target) .mx-bottom-nav a[data-mx-tab="activity"],body.mx-member:has(#mx-contact:target) .mx-bottom-nav a[data-mx-tab="contact"],body.mx-member:has(#mx-profile:target) .mx-bottom-nav a[data-mx-tab="profile"],body.mx-member:has(#mx-other:target) .mx-bottom-nav a[data-mx-tab="other"]{background:var(--soft);color:var(--blue);font-weight:750}body.mx-member .portal-footer{padding-bottom:12px}}
`;
function portalRole(mode,role){
 if(mode.startsWith("oxStaff")||mode==="departmentWork"||mode==="portalCalendar"||mode==="staffHome"||mode==="staffOrganization"||mode==="managementContact"||mode==="managerCenter")return ["admin","member"].includes(role)?role:"";
 if(mode==="myManagers")return "member";
 if(mode==="managementHistory")return "admin";
 if(mode==="mxPortals"||mode==="accountIntegration"||mode==="account")return ["admin","member"].includes(role)?role:"";
 if(["oxAdminReview","oxAdminPeople","oxAdminWork","oxAdminMore","adminEvents","admin","accountDelete","administrators","adminAccounts","reviews","operations","audit","notificationLog","adminMessages","activityReport","tasks","dossier"].includes(mode))return "admin";
 if(["mxRequests","mxActivity","mxContact","mxProfile","mxOther","events","home","profile","avatars","schedule","activity","notices","applications","messages"].includes(mode))return "member";
 return "";
}
const PORTAL_STYLE=/* css */"\
.overview-attention{border-color:#dfad80;background:#fff8ef}.overview-attention strong{color:#9c491d}.overview-link{font-size:.75rem;color:var(--muted)}.overview-status{font-size:.85rem;color:var(--muted)}.overview-breakdown{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.overview-breakdown .portal-metric{padding:10px}.overview-breakdown .overview-link{display:none}.overview-task{border-bottom:1px solid var(--line);padding:10px 0;overflow-wrap:anywhere}.overview-task small{display:block;color:var(--muted)}.overview-shortcuts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.overview-shortcut{text-decoration:none;color:var(--ink)}.overview-shortcut:hover{border-color:var(--blue)}.overview-shortcut small{color:var(--blue)}@media(max-width:900px){.overview-shortcuts{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.overview-shortcuts,.overview-breakdown{grid-template-columns:minmax(0,1fr)}.overview-metrics .overview-link{display:none}}\
.chat-thread{display:flex;flex-direction:column;gap:12px;padding:12px;background:var(--soft);border-radius:12px}.chat-bubble{max-width:88%;margin:0;padding:12px 16px;border-radius:16px;overflow-wrap:anywhere}.chat-bubble pre{white-space:pre-wrap;background:transparent;padding:0;margin:6px 0}.chat-own{align-self:flex-end;background:#dcecff}.chat-incoming{align-self:flex-start;background:#fff}.chat-bubble small{display:block;text-align:right}.chat-bubble button{font-size:.8rem;padding:5px 10px;min-height:32px}.task-meta{display:flex;gap:8px;flex-wrap:wrap}\
:root{color-scheme:light;--ink:#142f56;--muted:#526b85;--blue:#176bb2;--line:#d9e6f2;--soft:#eff6fd;--paper:#fff}\
*{box-sizing:border-box}html{scroll-padding-top:16px}body{margin:0;background:#f2f7fc;color:var(--ink);font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.65}\
a{color:var(--blue);text-underline-offset:3px}a:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #176bb2;outline-offset:3px}\
.portal-skip{position:absolute;left:12px;top:-100px;z-index:10;background:#fff;padding:12px;border-radius:8px}.portal-skip:focus{top:12px}\
.portal-header{background:white;border-bottom:1px solid var(--line);padding:16px clamp(16px,4vw,48px);display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}.portal-brand{display:flex;align-items:center;gap:12px;color:var(--ink);text-decoration:none;font-weight:800;letter-spacing:.02em}.portal-brand-mark{display:grid;place-items:center;background:#176bb2;color:white;width:42px;height:42px;border-radius:12px;font-size:17px;flex:none}.portal-brand small{display:block;font-size:.7rem;letter-spacing:.1em;color:var(--muted);font-weight:600}.portal-mode{font-size:.75rem;background:#edf4fd;border:1px solid var(--line);border-radius:6px;padding:5px 10px;color:#174d80;font-weight:700}.portal-header form{margin:0}.portal-header-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.portal-header-actions button{width:auto;background:white;color:var(--blue);border:1px solid var(--line)}\
.portal-shell{display:grid;grid-template-columns:230px minmax(0,1fr);max-width:1440px;margin:0 auto;gap:24px;padding:24px clamp(12px,3vw,36px);align-items:start}.portal-sidebar{background:white;border:1px solid var(--line);border-radius:16px;padding:14px;min-width:0}.portal-sidebar>small{display:block;padding:5px 10px 12px;font-weight:800;letter-spacing:.12em;color:var(--muted)}.portal-nav{display:grid;gap:5px}.portal-nav a{display:grid;gap:1px;min-height:44px;border-radius:8px;padding:9px 11px;text-decoration:none;color:var(--ink);border:1px solid transparent;overflow-wrap:anywhere}.portal-nav a small{font-size:.65rem;letter-spacing:.08em;font-weight:750}.portal-nav a[aria-current=page]{border-color:#c3dff8;background:#e6f2ff;color:#145b98;font-weight:800}.portal-nav a:hover{background:var(--soft)}.portal-nav-footer{display:block;border-top:1px solid var(--line);padding:12px 10px 3px;margin-top:12px;font-size:.85rem}\
main{min-width:0;background:white;border:1px solid var(--line);border-radius:18px;padding:clamp(16px,3vw,32px);box-shadow:0 12px 38px #142f5608;overflow-wrap:anywhere}.portal-page-heading{border-bottom:1px solid var(--line);padding-bottom:16px;margin-bottom:20px}.portal-page-heading small{font-weight:800;letter-spacing:.13em;color:var(--blue);font-size:.73rem}h1{font-size:clamp(1.35rem,3vw,1.85rem);margin:4px 0 0;line-height:1.4}h2{font-size:1.15rem;margin:26px 0 12px;line-height:1.5}h3{font-size:1.05rem}p{margin:10px 0;line-height:1.75}small{color:var(--muted)}\
.portal-auth{max-width:470px;padding:24px 14px;margin:24px auto}.portal-auth main{padding:clamp(20px,5vw,34px)}.portal-auth-intro{color:var(--muted);font-size:.9rem;margin:0 0 20px}.portal-footer{max-width:1440px;margin:auto;padding:16px 24px 32px;color:var(--muted);font-size:.78rem;text-align:center}\
.portal-status{padding:12px 14px;border:1px solid #c5ddf6;border-left:4px solid var(--blue);border-radius:8px;background:var(--soft);margin:0 0 18px}.portal-status.is-error{background:#fff5f4;border-color:#e7b7b2;color:#862e28}.portal-notice{background:var(--soft);border:1px solid #d9e8f6;border-radius:10px;padding:12px 15px;color:#284e73}\
label{display:grid;gap:6px;margin:16px 0;font-weight:650;min-width:0;overflow-wrap:anywhere}input,select,textarea,button{font:inherit;border:1px solid #b8cde1;border-radius:8px;padding:10px 12px;min-height:44px;width:100%;min-width:0;max-width:100%}input,select,textarea{background:white;color:var(--ink)}input[type=hidden]{display:none}input[type=checkbox]{width:22px;height:22px;min-height:22px;justify-self:start;accent-color:var(--blue)}input[type=file]{font-size:.86rem;padding:8px}textarea{min-height:100px;resize:vertical}button{background:var(--blue);color:white;border-color:var(--blue);font-weight:700;cursor:pointer}button:hover{background:#10578f;color:white}button:disabled{opacity:.55;cursor:not-allowed}form{min-width:0}form[action='/schedule/delete'] button,form[action='/activity/delete'] button,form[action='/admin/suspend'] button,form[action='/admin/reset-account'] button{background:#fff;color:#a53632;border:1px solid #d9a4a0}form[action='/schedule/delete'] button:hover,form[action='/activity/delete'] button:hover,form[action='/admin/suspend'] button:hover,form[action='/admin/reset-account'] button:hover{background:#fff0ef}button[value=return],form[action$='/withdraw'] button{background:white;color:var(--blue);border:1px solid #adcbe6}\
article{border:1px solid var(--line);border-radius:12px;padding:16px;margin:12px 0;overflow-wrap:anywhere;background:white}article form{margin-top:10px}details{border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin:10px 0;background:#f8fbfe}summary{cursor:pointer;font-weight:700;color:#174d80;min-height:32px;line-height:1.8}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-family:inherit;background:#f5f8fc;padding:12px;border-radius:8px}\
.avatar-preview{display:block;width:100%;max-width:240px;aspect-ratio:1;object-fit:contain;background:var(--soft);border:1px solid var(--line);border-radius:12px;margin:10px 0}\
.portal-hero{background:linear-gradient(115deg,#142f56,#1b5689);color:white;padding:clamp(18px,3vw,28px);border-radius:14px;margin:16px 0}.portal-hero h2{font-size:clamp(1.25rem,3vw,1.75rem);margin:8px 0;overflow-wrap:anywhere}.portal-hero small{color:#d7eaff;font-weight:700;letter-spacing:.08em}.portal-hero p{margin:8px 0 0}.portal-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:16px 0}.portal-tile{min-width:0;padding:18px;border:1px solid var(--line);border-radius:12px;overflow-wrap:anywhere;background:white}.portal-tile h2,.portal-tile h3{margin:4px 0 10px;font-size:1.05rem}.portal-tile p{margin:6px 0;color:#3b5671}.portal-tag{display:inline-block;padding:4px 10px;background:#e6f2ff;color:#174d80;border-radius:20px;font-size:.8rem;margin:3px 4px 3px 0}.portal-section{margin:26px 0}.portal-link{display:inline-flex;align-items:center;min-height:44px;padding:8px 0;font-weight:650}.portal-link:hover{text-decoration:underline}\
.activity-trends{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.activity-trends caption{text-align:left;padding:.75em 0}.activity-trends td,.activity-trends th{text-align:right;padding:.5em .2em;border-bottom:1px solid var(--line)}.activity-trends th:first-child{text-align:left;white-space:nowrap}.activity-trends tfoot{font-weight:700}.portal-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:16px 0}.portal-metric{display:grid;gap:6px;border:1px solid var(--line);border-radius:12px;padding:14px;text-decoration:none;background:#f6faff;color:var(--ink)}.portal-metric strong{font-size:1.35rem;color:#145b98;font-variant-numeric:tabular-nums;line-height:1.4}.portal-metric small{font-size:.78rem}.portal-metric:hover{border-color:#176bb2}.portal-card-code{font-size:.72rem;letter-spacing:.1em;font-weight:800;color:#145b98}\
@media(max-width:900px){.portal-shell{grid-template-columns:minmax(0,1fr);gap:12px;padding-top:12px}.portal-sidebar{padding:10px}.portal-sidebar>small{padding:4px 8px 8px}.portal-nav{grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}.portal-nav a{padding:7px;font-size:.82rem;line-height:1.4}.portal-nav-footer{display:none}}\
@media(max-width:600px){.portal-header{padding:12px;gap:10px}.portal-brand{font-size:.86rem;gap:8px}.portal-brand-mark{width:34px;height:34px}.portal-header-actions{gap:6px}.portal-header-actions button{font-size:.8rem;padding:8px;min-height:44px}.portal-mode{font-size:.68rem;padding:4px 6px}.portal-nav{grid-template-columns:repeat(2,minmax(0,1fr))}.portal-grid{grid-template-columns:1fr}.portal-metrics{grid-template-columns:minmax(0,1fr)}.portal-metric{grid-template-columns:minmax(0,1fr) auto;align-items:center}.portal-metric strong{font-size:1.1rem}input,select,textarea{font-size:16px}main{border-radius:12px}.portal-tile,article{padding:12px}}\
.admin-section-nav{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}.admin-section-nav a{display:inline-flex;align-items:center;min-height:44px;padding:8px 14px;border:1px solid var(--line);border-radius:8px;text-decoration:none;background:var(--soft)}.admin-section-nav a:hover{border-color:var(--blue)}.admin-menu-group h3{margin:18px 0 10px}.admin-menu-group+.admin-menu-group{border-top:1px solid var(--line);margin-top:18px;padding-top:4px}.portal-nav-group{min-width:0}.portal-nav-group .portal-nav-label{font-size:.73rem;color:var(--muted);margin:10px 9px 4px;font-weight:750}.portal-nav-items{display:grid;gap:4px}.portal-nav-group+.portal-nav-group{border-top:1px solid var(--line);padding-top:5px}.portal-nav a[aria-current=page]{border-left:4px solid var(--blue)}@media(max-width:900px){.portal-nav{grid-template-columns:1fr}.portal-nav-items{grid-template-columns:repeat(4,minmax(0,1fr))}}@media(max-width:600px){.portal-nav-items{grid-template-columns:repeat(2,minmax(0,1fr))}.portal-nav-group .portal-nav-label{margin-top:6px}}.portal-menu-toggle{display:none}.portal-desktop-menu>small{display:block;padding:5px 10px 12px;font-weight:800;letter-spacing:.12em;color:var(--muted)}.portal-grid>*{min-width:0}.portal-metric{min-width:0}.portal-metric strong{overflow-wrap:anywhere}main img,main video{max-width:100%;height:auto}main pre{max-width:100%;overflow:auto}main table{max-width:100%;border-collapse:collapse}main th,main td{overflow-wrap:anywhere}main td input,main td select{min-width:0}form[action='/admin/account-delete'] button{background:#9d302d;border-color:#9d302d;color:white}form[action='/admin/account-delete'] button:hover{background:#79211e}@media(max-width:900px){.portal-desktop-menu{display:none}.portal-menu-toggle{display:block;margin:0;padding:0;border:0;background:white}.portal-menu-toggle>summary{min-height:44px;display:list-item;padding:9px 10px;border-radius:8px}.portal-menu-toggle[open]>summary{border-bottom:1px solid var(--line);margin-bottom:8px}.portal-menu-toggle .portal-nav-footer{display:block}.portal-shell{gap:10px}.portal-sidebar{padding:6px 10px}.portal-header-actions{max-width:100%}.portal-nav-items{grid-template-columns:repeat(2,minmax(0,1fr))}.portal-tile a:not(.portal-metric),article a:not(.portal-metric){overflow-wrap:anywhere}.portal-grid article{margin:0}main table{display:block;overflow-x:auto;max-width:100%;overscroll-behavior-x:contain}main th,main td{min-width:72px;padding:8px}.admin-section-nav a{flex:1 1 130px;justify-content:center}}@media(max-width:600px){.portal-header-actions{flex-wrap:wrap}.portal-header-actions form{flex:none}.portal-shell{padding-left:10px;padding-right:10px}.portal-metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.portal-metric{grid-template-columns:minmax(0,1fr);padding:12px;align-items:start}.portal-metric strong{font-size:1.2rem}.portal-tile,.portal-grid article{min-width:0}.portal-section{margin:20px 0}.chat-bubble{max-width:96%}summary{min-height:44px;padding:6px 0}input[type=checkbox]{width:24px;height:24px;min-height:24px}.portal-grid,.overview-shortcuts{gap:10px}}@media(max-width:360px){.portal-metrics{grid-template-columns:minmax(0,1fr)}.portal-nav-items{grid-template-columns:minmax(0,1fr)}}:focus-visible{outline:3px solid #176bb2;outline-offset:3px}#portal-main:focus{outline:3px solid #176bb2;outline-offset:3px}.portal-skip{z-index:1000}.portal-nav-label{line-height:1.5}main a:not(.portal-tile):not(.portal-metric):not(.overview-shortcut){text-decoration:underline;text-underline-offset:3px}main a:focus-visible{background:#e6f2ff;color:#142f56}input:invalid:not(:focus):not(:placeholder-shown),select:invalid:not(:focus){border-color:#9d302d}button:disabled{opacity:1;background:#e5e9ee;color:#526171;border-color:#a8b3bf}form[action='/admin/account-delete'] button:disabled{background:#e5e9ee;color:#526171;border-color:#a8b3bf}main th,main td{border-bottom:1px solid var(--line);vertical-align:top}main th{text-align:left}main caption{text-align:left;font-weight:700;padding:8px 0}@media(forced-colors:active){.portal-nav a[aria-current=page]{border:2px solid Highlight}.portal-metric,.portal-tile,.portal-status{border:1px solid CanvasText}:focus-visible{outline:3px solid Highlight}}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}";
// OX common shell: links lead to existing guarded pages or stable dashboard sections.
const OX_TABS={
 admin:[["home","/admin","ホーム",["admin"]],["review","/admin/hub/review","審査",["oxAdminReview","reviews","adminEvents"]],["people","/admin/hub/people","メンバー",["oxAdminPeople","adminAccounts","dossier","activityReport","accountDelete"]],["work","/admin/hub/work","運営",["oxAdminWork","operations","tasks","adminMessages","notificationLog"]],["more","/admin/hub/more","その他",["oxAdminMore","audit","administrators","account","mxPortals","accountIntegration"]]],
 staff:[["home","/staff","ホーム",["staffHome"]],["work","/staff/hub/work","担当業務",["oxStaffWork","departmentWork","oxStaffRequests","oxStaffSupport"]],["contact","/staff/hub/contact","連絡",["oxStaffContact","oxStaffNotices","oxStaffMeetings","oxStaffUpdates"]],["people","/staff/hub/people","組織",["oxStaffPeople","staffOrganization","oxStaffPermissions"]],["more","/staff/hub/more","その他",["oxStaffMore","oxStaffResources","portalCalendar"]]],
 manager:[["home","/manager","ホーム",["managerCenter"]],["people","/manager#manager-contacts","担当",[]],["contact","/manager#ox-manager-inbox","連絡",["managementContact"]],["meeting","/manager#ox-manager-meetings","面談",[]],["more","/manager#ox-manager-more","その他",[]]]
};
const OX_ICONS={home:"M3 10l9-7 9 7v11h-6v-7H9v7H3z",review:"M5 4h14v17H5z M9 3h6v3H9z M8 13l3 3 5-6",people:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a8 8 0 0 1 16 0v2z",work:"M3 7h18v14H3z M8 7V3h8v4 M3 12h18",contact:"M3 4h18v13H9l-6 4z M7 9h10 M7 13h7",meeting:"M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4",more:"M4 6h16 M4 12h16 M4 18h16"};
function oxBottomNav(context,mode){
 const tabs=OX_TABS[context];if(!tabs)return "";
 return '<nav class="ox-bottom-nav" aria-label="運営業務主要メニュー">'+tabs.map(([id,href,label,modes])=>{
  let current=modes[0];
  [href,label,current]=rebornTab(context,id,href,label,current);
  return '<a data-ox-tab="'+id+'" href="'+href+'"'+(modes.includes(mode)?' class="is-active" aria-current="'+(mode===current&&(context!=="manager"||id==="home")?"page":"true")+'"':"")+'><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+OX_ICONS[id]+'"/></svg><span>'+label+'</span></a>';
 }).join("")+'</nav>';
}
function oxBreadcrumb(context,mode,title){
 const home=OX_TABS[context]?.[0];if(!home||home[3].includes(mode))return "";
 const parent=OX_TABS[context].find(t=>t[0]!=="home"&&t[3].includes(mode)),hub=parent&&["admin","staff"].includes(context)&&!["oxAdminReview","oxAdminPeople","oxAdminWork","oxAdminMore","oxStaffWork","oxStaffContact","oxStaffPeople","oxStaffMore"].includes(mode)?'<a href="'+parent[1]+'">'+esc(parent[2])+'</a><span aria-hidden="true">›</span>':"";
 return '<nav class="ox-breadcrumb" aria-label="パンくずリスト"><a href="'+home[1]+'">ホーム</a><span aria-hidden="true">›</span>'+hub+'<span aria-current="page">'+esc(title)+'</span></nav>';
}
const OX_STYLE=`
.ox-quick .mx-quick-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.ox-quick [hidden]{display:none!important}.ox-quick .mx-choice-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.ox-quick .mx-choice-grid label{display:flex;align-items:center;gap:8px;min-height:44px}.ox-quick .mx-choice-grid input{flex:none}.ox-quick details{margin-top:12px}.ox-quick a{min-height:64px}@media(max-width:600px){.ox-quick .mx-quick-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.ox-operations .portal-header-actions{flex-wrap:wrap;gap:8px}.ox-operations .mx-portal-link,.ox-breadcrumb a{display:inline-flex;align-items:center;min-height:44px;font-weight:650}.ox-breadcrumb{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:.85rem;color:var(--muted);margin-bottom:10px}.ox-operations [id^="ox-"],.ox-operations [id^="admin-"],.ox-operations #manager-contacts{scroll-margin-top:16px}.ox-bottom-nav{display:none}
@media(max-width:900px){html:has(body.ox-operations){scroll-padding-bottom:calc(84px + env(safe-area-inset-bottom,0px))}body.ox-operations{padding-bottom:calc(76px + env(safe-area-inset-bottom,0px))}.ox-operations .portal-mode{display:none}.ox-operations .ox-bottom-nav{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));position:fixed;inset:auto 0 0;z-index:20;background:var(--paper);border-top:1px solid var(--line);padding:5px max(4px,env(safe-area-inset-right,0px)) calc(5px + env(safe-area-inset-bottom,0px)) max(4px,env(safe-area-inset-left,0px));box-shadow:0 -4px 18px #142f5610}.ox-bottom-nav a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:52px;min-width:0;border-radius:8px;padding:4px 1px;color:var(--muted);font-size:clamp(10px,2.8vw,12px);line-height:1.2;text-align:center;text-decoration:none}.ox-bottom-nav a.is-active{color:var(--blue);background:var(--soft);font-weight:750}.ox-bottom-nav a:focus-visible{outline-offset:-3px}.ox-operations input:not([type=checkbox]):not([type=radio]),.ox-operations textarea,.ox-operations select{font-size:16px}}
@media(forced-colors:active){.ox-bottom-nav a.is-active{outline:2px solid Highlight;outline-offset:-3px}}`;
// Shared hub cards are rendered in both MEMBER and operations shells.
const PORTAL_HUB_STYLE=`
.mx-quick-grid.portal-hub-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:16px 0;align-items:stretch}
.mx-quick-grid.portal-chooser-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.portal-hub-grid>a.portal-tile{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:6px;min-width:0;min-height:88px;text-decoration:none;overflow-wrap:anywhere}
.portal-hub-grid>a.portal-tile strong{display:block;color:var(--ink);line-height:1.4}
.portal-hub-grid>a.portal-tile p{margin:0;color:var(--muted);line-height:1.5;font-size:.85rem}
.portal-hub-grid>a.portal-tile:hover{border-color:var(--blue)}
@media(max-width:600px){.mx-quick-grid.portal-hub-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mx-quick-grid.portal-chooser-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:360px){.mx-quick-grid.portal-hub-grid{grid-template-columns:minmax(0,1fr)}}
`;
// PORTAL REBORN 2-A. Use the existing role and server-rendered navigation.
// No client-side role selection or new session state.
const REBORN_THEMES={
 member:["#075ed6","#edf5ff"],
 manager:["#006f68","#e5f6f3"],
 staff:["#155c86","#e7f4fb"],
 admin:["#5143b8","#f0eeff"]
};
// The chooser and /portals share one authorization-aware list. Fetch only on
// demand and keep the ordinary HTML link usable with JS disabled or offline.
// Opt in only read-only disclosures. Leave the native summary intact without JS.
const REBORN_PREVIEW_SCRIPT=`(()=>{
 if(!window.HTMLDialogElement||!HTMLDialogElement.prototype.showModal)return;
 for(const box of document.querySelectorAll("main details[data-rb-preview]")){
  const opener=box.querySelector("summary");
  if(!opener||box.querySelector("form,input,select,textarea,button"))continue;
  opener.setAttribute("aria-haspopup","dialog");
  opener.addEventListener("click",event=>{
   if(box.open)return;
   const panel=document.createElement("dialog"),top=document.createElement("header");
   const title=document.createElement("h2"),close=document.createElement("button");
   panel.className="rb-dialog";
   panel.setAttribute("aria-label",opener.textContent);
   title.textContent=opener.textContent;
   close.type="button";close.textContent="閉じる";close.autofocus=true;
   top.append(title,close);panel.append(top);
   document.body.append(panel);
   try{panel.showModal()}catch{panel.remove();return}
   event.preventDefault();
   while(opener.nextSibling)panel.append(opener.nextSibling);
   close.onclick=()=>panel.close();
   panel.onclose=()=>{
    while(top.nextSibling)box.append(top.nextSibling);
    panel.remove();
    opener.focus({preventScroll:true});
   };
  });
 }
})();`;
const REBORN_SWITCH_SCRIPT=`(()=>{
 const root=document.querySelector(".portal-header .rb-switch");
 if(!root)return;
 const toggle=root.querySelector("summary"),list=root.querySelector("[data-rb-links]"),status=root.querySelector("[role=status]");
 const allowed=new Set(["/","/admin","/staff","/manager","/account/integration"]);
 const home=document.querySelector(".portal-brand").getAttribute("href");
 let pending;
 function reset(){
  if(pending)pending.abort();
  pending=null;list.replaceChildren();status.textContent="";
 }
 function close(){root.open=false;reset()}
 root.addEventListener("toggle",async()=>{
  reset();
  if(!root.open)return;
  const task=new AbortController();
  pending=task;
  status.textContent="利用できるポータルを確認中…";
  const timer=setTimeout(()=>task.abort(),8000);
  try{
   const response=await fetch("/portals?view=switcher",{credentials:"same-origin",cache:"no-store",redirect:"error",signal:task.signal});
   if(!response.ok)throw Error();
   const {items}=await response.json();
   if(pending!==task||!root.open)return;
   if(!Array.isArray(items)||items.length<1||items.length>4)throw Error();
   const links=items.map(({label,href})=>{
    if(!allowed.has(href)||typeof label!=="string")throw Error();
    const link=document.createElement("a");
    link.href=href;
    link.textContent=label;
    if(href===home)link.textContent+="（現在）";
    if(href==="/account/integration")link.textContent+="・本人確認へ";
    return link;
   });
   list.replaceChildren(...links);
   status.textContent="";
  }catch{
   if(pending===task&&root.open)status.textContent="取得できませんでした。ポータル一覧からお試しください。";
  }finally{clearTimeout(timer);if(pending===task)pending=null}
 });
 root.addEventListener("keydown",event=>{
  if(root.open&&event.key==="Escape"){event.preventDefault();close();toggle.focus()}
 });
 for(const type of ["pointerdown","focusin"])document.addEventListener(type,event=>{
  if(root.open&&!root.contains(event.target))close();
 });
 window.addEventListener("pagehide",close);
})();`;
const REBORN_SWITCH='<details class="rb-switch"><summary>切り替え</summary>'+
 '<nav aria-label="ポータル切り替え"><div role="status"></div><div data-rb-links></div>'+
 '<a class="mx-portal-link" href="/portals">ポータル一覧</a></nav></details>';
function rebornHeader(context,name,logout,search){
 const home={member:"/",manager:"/manager",staff:"/staff",admin:"/admin"}[context]||"/";
 const actions=context?search+REBORN_SWITCH+logout:'<span class="portal-mode">'+name+'</span>';
 return '<a class="portal-skip" href="#portal-main">本文へ移動</a>'+
  '<header class="portal-header"><a class="portal-brand" href="'+home+'">'+
  '<span class="portal-brand-mark" aria-hidden="true">P</span><span>POPPŌ<small>'+name+'</small></span></a>'+
  '<div class="portal-header-actions">'+actions+'</div></header>';
}
function rebornStyle(context){
 const [accent,tint]=REBORN_THEMES[context];
 return `
/* Reborn 2-C: shared work area, independent of auth pages and navigation */
[data-reborn] main fieldset{min-inline-size:0;border:1px solid var(--line);border-radius:12px;padding:12px;margin:16px 0}
[data-reborn] main legend{font-weight:700;padding:0 6px}
[data-reborn] main :where(input,textarea,select):not([type=hidden]){
 border-color:#8295ab;min-width:0;max-width:100%;font-size:1rem
}
[data-reborn] main :is(input,textarea,select):focus{border-color:var(--blue)}
[data-reborn] main :is(input,textarea,select):disabled{background:#eef2f6;color:#526171;opacity:1}
[data-reborn] main :is(input,textarea,select):is(:user-invalid,[aria-invalid=true]){border:2px solid #a32d29}
[data-reborn] main label:has(>input:is([type=checkbox],[type=radio])){display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer}
[data-reborn] main input:is([type=checkbox],[type=radio]){width:22px;height:22px;min-height:22px;flex:none;accent-color:var(--blue);margin:0;padding:0}
[data-reborn] main button{min-height:46px;line-height:1.45;overflow-wrap:anywhere}
[data-reborn] main button:enabled:active{box-shadow:inset 0 0 0 2px currentColor}
[data-reborn] main button:disabled{background:#e5e9ee;color:#526171;border-color:#a8b3bf;cursor:not-allowed}
[data-reborn] main form[action="/schedule/live/end"] button:enabled{color:#932524;border-color:#bf655e;background:#fff5f4}
[data-reborn] main :is(article,.portal-tile,.portal-metric,details){border-radius:14px;min-width:0;overflow-wrap:anywhere}
[data-reborn] main :is(article,.portal-tile){box-shadow:0 2px 7px #162c4b08}
[data-reborn] main :is(a.portal-tile,a.portal-metric,.overview-shortcut):hover{border-color:var(--blue);background:var(--soft);color:var(--ink)}
[data-reborn] main summary{min-height:44px;padding:8px 2px;line-height:1.6;color:var(--blue)}
[data-reborn] main details[open]{background:var(--paper);border-color:var(--blue)}
[data-reborn] main table{width:100%;font-size:.9375rem;font-variant-numeric:tabular-nums}
[data-reborn] main :is(th,td){padding:12px 10px;text-align:start}
[data-reborn] main thead th{background:var(--soft);color:var(--ink)}
[data-reborn] main tbody tr:nth-child(even){background:#f6f8fb}
[data-reborn] main tbody tr:focus-within{background:var(--soft)}
[data-reborn] main :is(.portal-status,.portal-notice){border-radius:12px;overflow-wrap:anywhere;line-height:1.65;padding:14px 16px}
[data-reborn] #portal-feedback{border-inline-start:5px solid var(--blue)}
[data-reborn] #portal-feedback.is-error{border-inline-start-color:#a32d29}
[data-reborn] .rb-dialog{width:min(620px,94vw);max-height:85vh;max-height:85dvh;overflow:auto;overscroll-behavior:contain;border:none;border-radius:18px;padding:0 20px 20px;color:var(--ink);background:var(--paper);overflow-wrap:anywhere}
.rb-dialog::backdrop{background:#101e39a8}
.rb-dialog header{position:sticky;top:0;background:var(--paper);display:flex;align-items:center;gap:10px;justify-content:space-between;border-bottom:1px solid var(--line);padding:12px 0}
.rb-dialog h2{margin:0;font-size:1.05rem}
.rb-dialog button{width:auto;flex:none}
.rb-dialog img{max-width:100%;height:auto}
html:has(.rb-dialog[open]){overflow:hidden}
body[data-reborn]{
 --blue:${accent};--soft:${tint};--ink:#152c4b;--muted:#526683;--line:#dbe4ef;
 --rb-gap:clamp(12px,2vw,24px);--rb-radius:16px;
 background:#f2f6fb;font-size:16px;
}
[data-reborn] .portal-header{
 padding:12px max(16px,calc((100% - 1368px)/2),env(safe-area-inset-right),env(safe-area-inset-left));
 gap:12px;background:var(--paper);border-top:4px solid var(--blue);
}
[data-reborn] .portal-brand{min-height:44px;font-size:1.15rem;line-height:1.3;gap:10px}
[data-reborn] .portal-brand small{color:var(--blue);margin-top:3px;letter-spacing:.06em}
[data-reborn] .portal-brand-mark{background:var(--blue);border-radius:14px 14px 14px 5px}
[data-reborn] .portal-header-actions{min-width:0;gap:8px}
[data-reborn] .portal-header-actions :is(a,button){
 display:inline-flex;align-items:center;justify-content:center;min-height:44px;
 border:1px solid var(--line);background:var(--paper);color:var(--ink);
 font-size:.875rem;line-height:1.4;padding:8px 14px;border-radius:12px;
 font-weight:650;text-decoration:none;overflow-wrap:anywhere;
}
[data-reborn] .portal-header-actions .mx-portal-link{background:var(--soft);color:var(--blue)}
[data-reborn] .portal-header-actions :is(a,button):hover{color:var(--blue);border-color:currentColor}
[data-reborn] .portal-header{position:relative;z-index:25}
[data-reborn] .rb-switch{padding:0;margin:0;border:0;background:none;min-width:0}
[data-reborn] .rb-switch summary{
 cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;
 min-height:44px;color:var(--blue);font-size:.875rem;font-weight:700;line-height:1.4;
 padding:8px 12px;background:var(--soft);border:1px solid var(--line);border-radius:12px;
}
[data-reborn] .rb-switch summary::-webkit-details-marker{display:none}
[data-reborn] .rb-switch summary::after{content:"";width:6px;height:6px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg) translateY(-2px)}
[data-reborn] .rb-switch[open] summary::after{transform:rotate(225deg)}
[data-reborn] .rb-switch nav{
 position:absolute;top:calc(100% - 4px);right:max(12px,calc((100% - 1368px)/2),env(safe-area-inset-right));
 width:min(320px,calc(100% - 24px));max-height:55vh;max-height:55dvh;overflow:auto;
 background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:10px;
 box-shadow:0 8px 32px #152c4b26;
}
[data-reborn] .rb-switch [role=status]:not(:empty){padding:8px;font-size:.875rem}
[data-reborn] .rb-switch [data-rb-links] a{width:100%;justify-content:flex-start;border-color:transparent}
[data-reborn] .rb-switch .mx-portal-link{width:100%}
@media(max-width:540px){
 [data-reborn] .rb-switch summary{padding:6px 2px;font-size:.8125rem}
}
@media(max-height:480px){
 [data-reborn] .rb-switch nav{max-height:42vh}
}
[data-reborn] .portal-shell{gap:var(--rb-gap);padding-block:var(--rb-gap)}
[data-reborn] :is(.portal-sidebar,main){border-radius:var(--rb-radius);box-shadow:0 4px 16px #142f5606}
[data-reborn] .portal-nav a{font-size:.9375rem;line-height:1.45;align-content:center}
[data-reborn] .portal-nav a small{display:none}
[data-reborn] .portal-nav a[aria-current=page]{background:var(--soft);color:var(--blue);border-color:transparent;border-left-color:currentColor}
[data-reborn] .portal-nav-label{font-size:.75rem}
[data-reborn] .portal-page-heading{display:flex;align-items:center;gap:12px;padding-bottom:14px;margin-bottom:16px}
[data-reborn] .portal-page-heading::before{content:"";background:var(--blue);width:5px;height:1.5rem;flex:none;border-radius:4px}
[data-reborn] .portal-page-heading small{display:none}
[data-reborn] h1{margin:0;font-size:clamp(1.28rem,2.4vw,1.7rem)}
[data-reborn] .portal-hero{background:linear-gradient(112deg,#132e50,var(--blue));border-radius:var(--rb-radius)}
[data-reborn] .portal-hero>small{color:white}
[data-reborn] .portal-hero .mx-next small{color:var(--muted)}
[data-reborn] .portal-hero > p a{color:white}
[data-reborn] .portal-hero a:focus-visible{color:var(--ink);background:white}
[data-reborn] :is(button,input:not([type=checkbox],[type=radio]),select,textarea){border-radius:12px}
[data-reborn] :is(a,button,summary,input,textarea,select):focus-visible{outline:3px solid var(--blue);outline-offset:2px}
[data-reborn] :is(.mx-bottom-nav,.ox-bottom-nav) a:focus-visible{outline-offset:-3px}
[data-reborn] :is(.mx-bottom-nav,.ox-bottom-nav) a{overflow-wrap:anywhere}
@media(min-width:721px){
 body[data-reborn]{padding-bottom:0}
 body[data-reborn] :is(.mx-bottom-nav,.ox-bottom-nav),[data-reborn] .portal-menu-toggle{display:none}
 [data-reborn] .portal-shell{grid-template-columns:clamp(192px,21vw,244px) minmax(0,1fr)}
 [data-reborn] .portal-desktop-menu{display:block}
 [data-reborn] .portal-sidebar{position:sticky;top:12px;max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);overflow:auto;padding:12px}
 [data-reborn] .portal-nav,[data-reborn] .portal-nav-items{grid-template-columns:minmax(0,1fr)}
 [data-reborn] .portal-nav-footer{display:block;min-height:44px}
}
@media(max-width:980px){
 [data-reborn] main :is(.portal-grid,.overview-shortcuts){grid-template-columns:minmax(0,1fr)}
 [data-reborn] main{padding:clamp(14px,2vw,20px)}
 [data-reborn] main table{display:block;overflow-x:auto}
}
@media(max-width:720px){
 body[data-reborn]{padding-bottom:calc(86px + env(safe-area-inset-bottom,0px))}
 html:has(body[data-reborn]){scroll-padding-bottom:calc(92px + env(safe-area-inset-bottom,0px))}
 [data-reborn] .portal-shell{padding-inline:max(10px,env(safe-area-inset-left)) max(10px,env(safe-area-inset-right))}
 [data-reborn] .portal-sidebar{padding:4px 8px}
 [data-reborn] .portal-menu-toggle summary{color:var(--blue);font-weight:700}
 [data-reborn] :is(.mx-bottom-nav,.ox-bottom-nav) a{min-height:56px}
}
@media(max-width:540px){
 [data-reborn] .portal-header{padding-block:8px;gap:6px}
 [data-reborn] .portal-header-actions{width:100%;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:5px}
 [data-reborn] .portal-header-actions :is(a,button){width:100%;font-size:.8125rem;padding:6px 3px}
 [data-reborn] .portal-header-actions form{min-width:0}
 [data-reborn] .portal-brand{font-size:1rem}
}
@media(forced-colors:active){
 [data-reborn] .portal-nav a[aria-current=page]{border:2px solid Highlight}
 [data-reborn] :focus-visible{outline-color:Highlight}
}`;
}
function page(mode,message="",status=200,content="",role="",context="",search=""){
 const nonce=randomToken(),csrf=randomToken(),kind=portalRole(mode,role),title=PORTAL_TITLES[mode]||"ポータル";
 const mediaForm=content.includes('data-media-intake="true"')||/<form\b[^>]*\baction="\/(?:avatars\/upload|events\/save|admin\/events\/(?:add|edit|master-image-save)|admin\/achievements\/image-save|admin\/member-support\/resources\/image-save|admin\/cms-media\/upload|admin\/media\/proxy-upload)"[^>]*>/.test(content);
 const setup=mode==="setup",auth=!kind,quickPrefs=kind&&content.includes('<section class="portal-section ox-quick" data-mx-quick-key=');
 const form=kind||mode==="activate"||mode==="csrf"||mode==="mailSetup"||mode==="mailRecovery"?content:'<p class="portal-auth-intro">'+(setup?"運営管理者の初期設定を行います。":"運営から発行されたアカウントでログインしてください。")+'</p><form method="post" action="'+(setup?"/setup":"/login")+'">'+(setup?'<label>初期設定Secret<input name="secret" type="password" required autocomplete="off" maxlength="1024"></label>':'')+'<label>メールアドレス<input name="email" type="email" required maxlength="254" autocomplete="username"></label><label>パスワード<input name="password" type="password" required '+(setup?'minlength="20" autocomplete="new-password"':'autocomplete="current-password"')+' maxlength="1024"></label><button>'+(setup?"初期管理者を登録":"ログイン")+'</button></form>'+(mode==="login"?content:"");
 const logout=kind?'<form method="post" action="/logout"><button>ログアウト</button></form>':"";
 const nav=kind?'<aside class="portal-sidebar"><details class="portal-menu-toggle"><summary>ポータルメニューを開く</summary><nav class="portal-nav" aria-label="モバイル用ポータルメニュー">'+portalNavGroups(kind,mode,context)+'</nav><a class="portal-nav-footer" href="https://rinseishirasu.github.io/poppoo-official/" target="_blank" rel="noopener noreferrer">公式HPを開く ↗</a></details><div class="portal-desktop-menu"><small>'+portalMenuModel(kind,mode,context).label+'</small><nav class="portal-nav" aria-label="ポータルメニュー">'+portalNavGroups(kind,mode,context)+'</nav><a class="portal-nav-footer" href="https://rinseishirasu.github.io/poppoo-official/" target="_blank" rel="noopener noreferrer">公式HPを開く ↗</a></div></aside>':"";
 const staffMode=context==="staff"||mode.startsWith("oxStaff")||["staffHome","staffOrganization","departmentWork"].includes(mode),managerMode=context==="manager"||mode==="managerCenter",portalName=managerMode?"MANAGER CENTER":staffMode?"STAFF PORTAL":kind==="admin"?"ADMIN CENTER":"MEMBER PORTAL";
 const mxMember=kind==="member"&&!staffMode&&!managerMode,oxContext=kind?(staffMode?"staff":managerMode?"manager":kind==="admin"?"admin":""):"";
 const surface=mxMember?"member":oxContext;
 const header=rebornHeader(surface,portalName,logout,search);
 const heading='<div class="portal-page-heading"><small aria-hidden="true">'+esc(mode.toUpperCase())+'</small><h1 id="portal-page-title">'+esc(title)+'</h1></div>';
 const notice=message?'<p id="portal-feedback" class="portal-status'+(status>=400?' is-error':'')+'" role="'+(status>=400?'alert':'status')+'">'+esc(message)+'</p>':"";
 const body=header+'<div class="'+(auth?'portal-auth':'portal-shell')+'">'+nav+'<main id="portal-main" tabindex="-1" aria-labelledby="portal-page-title"'+(message?' aria-describedby="portal-feedback"':'')+'>'+(mxMember?mxBreadcrumb(mode,title):oxContext?oxBreadcrumb(oxContext,mode,title):'')+heading+notice+form+'</main></div><footer class="portal-footer">架空事務所 ぽっぽー / POPPŌ CREATOR COMMUNITY</footer>'+(mxMember?mxBottomNav(mode):oxContext?oxBottomNav(oxContext,mode):"");
 return new Response('<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1'+((mxMember||oxContext)?',viewport-fit=cover':'')+'"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="'+(surface?REBORN_THEMES[surface][0]:"#142f56")+'"><title>'+esc(title)+' | POPPŌ '+portalName+'</title><style nonce="'+nonce+'">'+PORTAL_STYLE+(mxMember?MX_STYLE:oxContext?OX_STYLE:"")+PORTAL_HUB_STYLE+(surface?rebornStyle(surface):"")+'</style></head><body'+(mxMember?' class="mx-member"':oxContext?' class="ox-operations" data-ox-context="'+oxContext+'"':'')+(surface?' data-reborn="'+surface+'"':'')+'>'+body.replace(/(<form\b[^>]*\bmethod="post"[^>]*>)/g,'$1<input type="hidden" name="csrf" value="'+csrf+'">')+(surface?'<script nonce="'+nonce+'">'+REBORN_SWITCH_SCRIPT+'</script>':"")+(surface&&content.includes("data-rb-preview")?'<script nonce="'+nonce+'">'+REBORN_PREVIEW_SCRIPT+'</script>':"")+((mode==="messages"||mode==="adminMessages")?'<script nonce="'+nonce+'">'+CHAT_SCRIPT+'</script>':"")+(mediaForm?'<script nonce="'+nonce+'" src="/media/compress.js"></script>':"")+((mode==="home"||quickPrefs)?'<script nonce="'+nonce+'">'+MX_QUICK_SCRIPT+'</script>':"")+'</body></html>',{status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","Set-Cookie":"__Host-poppoo_csrf="+csrf+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900","Referrer-Policy":"same-origin","Content-Security-Policy":"default-src 'none'; img-src 'self' https://rinseishirasu.github.io"+(mediaForm?" blob: data:":"")+"; style-src 'nonce-"+nonce+"'; "+((mode==="messages"||mode==="adminMessages"||mode==="home"||quickPrefs||mediaForm||surface)?"script-src 'nonce-"+nonce+"'; connect-src 'self'; ":"")+"form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
}
const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
async function publishedMembers(env){
 if(env&&publicationReady(env)){const {data}=await githubDataset(env,"talents");return data.filter(t=>t?.published===true&&typeof t.id==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(t.id)&&typeof t.name==="string");}
 const response=await fetch("https://rinseishirasu.github.io/poppoo-official/data/talents.json",{headers:{"Accept":"application/json"},cache:"no-store"});
 if(!response.ok)throw Error("Member registry unavailable");
 const data=await response.json();if(!Array.isArray(data))throw Error("Member registry invalid");
 return data.filter(t=>t&&t.published===true&&typeof t.id==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(t.id)&&typeof t.name==="string");
}
// MX02: only published schedules associated with the current member; Japan time.
export function mxNextSchedule(data,member,uniqueName,at=Date.now()){
 if(!Array.isArray(data)||!member)return null;
 let next=null,nextTime=Infinity;
 for(const p of data){
  if(!scheduleRelated(p,member,uniqueName)||typeof p.date!=="string"||typeof p.time!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p.time))continue;
  const local=Date.parse(p.date+"T"+p.time+":00Z");
  if(!Number.isFinite(local)||new Date(local).toISOString().slice(0,16)!==p.date+"T"+p.time)continue;
  const time=local-9*3600000;
  if(time>=at&&time<nextTime){next=p;nextTime=time;}
 }
 return next;
}
async function mxSchedulePreview(env,member,uniqueName,registryError){
 const wrap=body=>'<section class="mx-next" aria-label="次回の配信予定"><small>次回の配信予定（日本時間）</small>'+body+'<a href="/schedule">配信予定を確認・管理</a></section>';
 if(!member)return wrap('<p>'+ (registryError?"公開プロフィールを取得できないため、予定を表示できません。":"公開プロフィール登録後に表示します。")+'</p>');
 try{
  let data;
  if(publicationReady(env))data=(await githubDataset(env,"schedule")).data;
  else{const res=await fetch("https://rinseishirasu.github.io/poppoo-official/data/schedule.json",{headers:{"Accept":"application/json"},cache:"no-store"});if(!res.ok)throw Error();data=await res.json();}
  if(!Array.isArray(data))throw Error();
  const next=mxNextSchedule(data,member,uniqueName);
  return wrap(next?'<strong>'+esc(next.date.replace(/-/g,"/"))+' '+esc(next.time)+'〜</strong><p>'+esc(typeof next.title==="string"?next.title:"配信予定")+(scheduleIsCollab(next)?' <span class="portal-tag">コラボ</span>':"")+'</p>':'<p>開始時刻が登録された今後の公開予定はありません。</p>');
 }catch{return wrap('<p>配信予定を取得できませんでした。</p>');}
}
// MX05–MX07: independent, read-only member destinations; original feature routes own every write.
function mxHubCards(items,chooser=false){
 return '<div class="mx-quick-grid portal-hub-grid'+(chooser?' portal-chooser-grid':'')+'">'+items.map(([label,url,detail])=>'<a class="portal-tile overview-shortcut" href="'+esc(url)+'"><strong>'+esc(label)+'</strong><p>'+esc(detail)+'</p></a>').join("")+'</div>';
}
async function mxMemberHub(env,session,kind){
 const db=env.DB,items=[],add=(label,url,detail)=>items.push([label,url,detail]);
 const hero=(title,description)=>'<div class="portal-hero"><small>MEMBER PORTAL</small><h2>'+esc(title)+'</h2><p>'+esc(description)+'</p></div>';
 const back='<p><a href="/">ホームへ戻る</a></p>';
 let content="",mode="";
 if(kind==="activity"){
  mode="mxActivity";
  content=hero("配信活動","日々の配信からイベント、活動の振り返りまで。");
  add("配信予定","/schedule","予定の登録・変更・確認");
  add("コラボ配信申請","/schedule","コラボ配信を申請");
  add("参加イベント","/events","開催中・開催予定のイベント");
  add("イベント結果","/events?history=1","終了済みイベント・結果登録");
  add("活動記録・記念日","/activity","本人の活動・記念日を管理");
  if(calendarEnabled(env))add("カレンダー","/member/calendar","公開配信・イベント予定");
  if(officialProjectsEnabled(env))add("公式企画","/projects","募集・参加申請");
  if(collabBoardEnabled(env))add("コラボ募集","/collab-board?view=open","募集の確認・作成・参加");
  if(memberSupportEnabled(env)){
   add("活動支援","/member-support","活動実績・目標の集計");
   add("活動目標","/member-support/goals","目標と進捗を管理");
   add(activityAnalyticsEnabled(env)?"活動分析":"月別活動集計","/activity/summary","月ごとの活動を確認");
  }
  if(monthlyPlanEnabled(env))add("月間活動計画","/member-support/plan","月間の活動計画を管理");
  if(reflectionsEnabled(env))add("活動振り返り","/member-support/reflections","月別の振り返り");
 }else if(kind==="contact"){
  mode="mxContact";
  content=hero("連絡","運営との連絡・相談をまとめて確認。");
  let messageCount=null;try{messageCount=await unreadMessages(db,session);}catch{}
  add("個別メッセージ","/messages","未読："+(messageCount===null?"取得不可":messageCount+"件"));
  add("運営からのお知らせ","/notices","重要連絡・お知らせ");
  if(communicationCenterEnabled(env)){let unseen=null;try{unseen=(await communicationEvents(env,session.id)).filter(e=>!e.seen).length;}catch{}add("通知センター","/communication-center?view=unread","未確認："+(unseen===null?"取得不可":unseen+"件"));}
  if(surveyEnabled(env))add("アンケート","/surveys","運営からのアンケート");
  if(managementEnabled(env)&&productionReady(env)){
   add("担当マネージャー","/my-managers","担当者・連絡・面談");
   try{const managers=await managersForMember(db,session.id);
    content+='<section class="portal-tile"><h3>担当マネージャー</h3>'+(managers.map(m=>'<p>'+ (m.slot==="primary"?"主担当":"副担当")+'：'+esc(m.label)+'　<a href="'+esc(managementContactUrl(session.id,m.manager_id,m.slot))+'">連絡を開く（未読 '+esc(m.unread)+'件）</a></p>').join("")||'<p>担当者の設定をお待ちください。</p>')+'</section>';
   }catch{content+='<p class="portal-notice">担当者情報を取得できませんでした。</p>';}
  }
  if(memberSupportEnabled(env))add("相談・支援依頼","/member-support/requests","問い合わせと支援依頼");
  if(memberVoiceEnabled(env))add("意見・改善提案","/member-voice","コミュニティへの提案");
 }else if(kind==="profile"){
  mode="mxProfile";
  content=hero("マイページ","あなたの公開プロフィールと活動実績。");
  try{
   const member=(await publishedMembers(env)).find(m=>m.id===session.member_id);
   content+='<section class="portal-tile"><h3>'+esc(member?.name||"公開プロフィール")+'</h3>'+(member?'<p>'+esc(member.catchphrase||"")+'</p><a href="https://rinseishirasu.github.io/poppoo-official/talent.html?id='+encodeURIComponent(member.id)+'" target="_blank" rel="noopener noreferrer">公式プロフィールを見る</a>':'<p>公開プロフィールが見つかりません。</p>')+'</section>';
  }catch{content+='<p class="portal-notice">公開プロフィールを取得できませんでした。</p>';}
  add("プロフィール編集・申請","/profile","公開情報の変更・審査状況");
  add("画像管理","/avatars","画像・LOOKBOOKの管理");
  if(mediaIntakeEnabled(env)){add("画像を提出","/media","プロフィール画像提出");add("MEDIA CENTER","/media-center","画像の状態・履歴");}
  if(achievementBadgesEnabled(env))add("活動実績・記念バッジ","/achievements","獲得したバッジ");
  if(memberCardsEnabled(env))add("デジタルメンバー証","/account/card","本人のメンバー証");
 }else{
  mode="mxOther";
  content=hero("その他の機能","申請・資料・設定とポータルの切り替え。");
  add("ポータル一覧","/portals","利用可能なポータル・モード切替");
  add("申請状況","/member/requests","種類別の審査・差し戻し・履歴");
  add("各種申請","/applications","新規申請・履歴");
  add("アカウント設定","/account","パスワード・設定");
  if(lifecycleEnabled(env))add("加入・活動手続き","/lifecycle","受入状況・活動手続き");
  if(memberSupportEnabled(env))add("活動支援ライブラリ","/member-support/resources","資料・ナレッジ・公式素材");
  if(personalDiscordConfigured(env))add("Discord通知設定","/account/discord","個人通知の設定");
  if(businessNavigationEnabled(env))add("アクションセンター","/action-center","対応が必要な項目");
  if(unifiedSearchEnabled(env))add("統合検索","/search","ポータル内の検索");
  if(accountLinkAuthEnabled(env)&&productionReady(env))add("アカウント統合・ポータル切替","/account/integration","連携済みアカウント");
  if(staffPortalEnabled(env)&&productionReady(env)&&await staffIdentity(db,session))add("STAFF PORTAL","/staff","運営業務");
  if(managementEnabled(env)&&productionReady(env)&&await db.prepare("SELECT account_id FROM management_active_staff WHERE account_id=?").bind(session.id).first())add("MANAGER CENTER","/manager","担当メンバー管理");
 }
 return page(mode,"",200,back+content+'<h2>機能一覧</h2>'+mxHubCards(items),session.role);
}
async function availablePortalItems(env,session){
 const db=env.DB,items=[];
 const current=session.role==="admin"?"ADMIN CENTER":"MEMBER PORTAL";
 items.push([current,session.role==="admin"?"/admin":"/","現在のアカウントモード"]);
 if(productionReady(env)){
  if(staffPortalEnabled(env)&&await staffIdentity(db,session))items.push(["STAFF PORTAL","/staff","運営業務"]);
  if(managementEnabled(env)&&await db.prepare("SELECT account_id FROM management_active_staff WHERE account_id=?").bind(session.id).first())items.push(["MANAGER CENTER","/manager","担当メンバー管理"]);
  if(accountLinkAuthEnabled(env)){
   const linked=await db.prepare("SELECT id FROM account_links_active WHERE ? IN(admin_id,member_id)").bind(session.id).first();
   if(linked)items.push([session.role==="admin"?"MEMBER PORTALへ切替":"ADMIN CENTERへ切替","/account/integration","統合アカウントのモード切替・必要な本人確認"]);
  }
 }
 return items;
}
async function mxPortalsPage(env,session,switcher=false){
 const items=await availablePortalItems(env,session);
 if(switcher)return json({items:items.map(([label,href])=>({label,href}))});
 const current=items[0][0];
 return page("mxPortals","",200,'<div class="portal-hero"><small>POPPŌ ACCOUNT</small><h2>利用可能なポータル</h2><p>現在のアカウントモード：'+esc(current)+'</p></div>'+mxHubCards(items,true)+'<p>権限のあるポータルのみ表示しています。モード切替には既存の本人確認が必要です。</p>',session.role);
}
async function mxRequestsPage(env,session){
 const db=env.DB,id=session.id;
 const count=(sql)=>overviewCount(db,sql,[id]);
 const groups=[
  ["プロフィール変更","/profile#mx-profile-history",[
   ["審査待ち", "SELECT COUNT(*) AS n FROM profile_requests WHERE account_id=? AND status='pending'"],
   ["差し戻し","SELECT COUNT(*) AS n FROM profile_requests WHERE account_id=? AND status='returned'"],
   ["下書き","SELECT COUNT(*) AS n FROM profile_requests WHERE account_id=? AND status='draft'"]]],
  ["各種申請・コラボ配信","/applications#application-history",[
   ["審査待ち","SELECT COUNT(*) AS n FROM member_applications WHERE account_id=? AND status='pending'"],
   ["差し戻し","SELECT COUNT(*) AS n FROM member_applications WHERE account_id=? AND status='returned'"]]],
  ["参加イベント","/events",[
   ["承認待ち","SELECT COUNT(*) AS n FROM participation_events WHERE account_id=? AND state='pending'"],
   ["差し戻し","SELECT COUNT(*) AS n FROM participation_events WHERE account_id=? AND state='returned'"]]],
  ["旧画像申請","/avatars",[["審査待ち","SELECT COUNT(*) AS n FROM avatar_requests WHERE account_id=?"]]]
 ];
 if(mediaIntakeEnabled(env))groups.push(["画像提出（MEDIA CENTER）","/media-center",[["審査待ち","SELECT COUNT(*) AS n FROM media_requests WHERE owner_id=? AND kind IN ('icon','header','lookbook') AND state='submitted' AND expires_at>unixepoch()"]]]);
 if(officialProjectsEnabled(env))groups.push(["公式企画","/projects",[["参加審査待ち","SELECT COUNT(*) AS n FROM official_project_entries e JOIN official_projects p ON p.id=e.project_id WHERE e.account_id=? AND e.state='pending' AND p.state<>'cancelled'"]]]);
 const cards=await Promise.all(groups.map(async ([label,href,states])=>'<section class="portal-tile"><h3>'+esc(label)+'</h3><div class="mx-request-status">'+(await Promise.all(states.map(async ([name,sql])=>{const n=await count(sql);const dest=label==="各種申請・コラボ配信"&&name==="差し戻し"?"/applications?status=returned#application-history":href;return '<a href="'+esc(dest)+'">'+esc(name)+'：'+esc(n===null?"取得不可":n+"件")+'</a>';}))).join("")+'</div><p><a href="'+esc(href)+'">詳細・申請履歴を開く</a></p></section>'));
 return page("mxRequests","",200,'<div class="portal-hero"><small>REQUEST CENTER</small><h2>申請状況を確認</h2><p>申請種類ごとの状況を確認できます。審査・公開の条件は各機能に従います。</p></div><p><a href="/applications#mx-application-new">新規申請を行う</a></p><div class="portal-grid">'+cards.join("")+'</div>',session.role);
}
async function memberDashboard(env,session){
 const db=env.DB;
 const base="https://rinseishirasu.github.io/poppoo-official/";
 let member=null,uniqueName=false,registryError=false,requests=null,unread=null,applications=null,messageUnread=null;
 try{messageUnread=await unreadMessages(db,session);}catch{}
 try{const members=await publishedMembers(env);member=members.find(m=>m.id===session.member_id)||null;uniqueName=!!member&&members.filter(m=>m.name===member.name).length===1;}catch{registryError=true;}
 try{requests=(await db.prepare("SELECT status,COUNT(*) AS total FROM profile_requests WHERE account_id=? GROUP BY status").bind(session.id).all()).results;}catch{}
 try{unread=(await db.prepare(communicationEnabled(env)?"SELECT COUNT(*) AS total FROM portal_notices n LEFT JOIN notice_metadata m ON m.notice_id=n.id WHERE "+noticeVisibility+" AND NOT EXISTS(SELECT 1 FROM notice_reads r WHERE r.notice_id=n.id AND r.account_id=?)":"SELECT COUNT(*) AS total FROM portal_notices n WHERE n.published=1 AND NOT EXISTS(SELECT 1 FROM notice_reads r WHERE r.notice_id=n.id AND r.account_id=?)").bind(session.id).first())?.total??0;}catch{}
 try{applications=(await db.prepare("SELECT COUNT(*) AS total FROM member_applications WHERE account_id=? AND status='pending'").bind(session.id).first())?.total??0;}catch{}
 if(communicationEnabled(env)&&unread!==null){try{unread+=(await db.prepare("SELECT COUNT(*) AS total FROM targeted_notices n WHERE recipient_id=? AND "+targetedVisibility+" AND NOT EXISTS(SELECT 1 FROM targeted_notice_reads r WHERE r.notice_id=n.id)").bind(session.id).first())?.total??0;}catch{unread=null;}}
 const count=state=>requests===null?"取得できません":String(requests.find(x=>x.status===state)?.total||0)+"件";
 const tags=value=>(Array.isArray(value)?value:typeof value==="string"?[value]:[]).filter(v=>typeof v==="string"&&v.trim()).map(v=>'<span class="portal-tag">'+esc(v)+'</span>').join("");
 const profile=member?'<div>'+tags(member.cohort)+tags(member.roles)+'</div><p>'+esc(member.catchphrase||"")+'</p><a class="portal-link" href="'+base+'talent.html?id='+encodeURIComponent(member.id)+'" target="_blank" rel="noopener noreferrer">公式プロフィールを見る</a>':"<p>"+(registryError?"公開プロフィールを取得できません。":"公開プロフィールが見つかりません。")+"</p>";
 const metrics=[["プロフィール審査待ち",count("pending"),"/profile"],["未読のお知らせ",unread===null?"取得不可":unread+"件","/notices"],["各種申請の審査待ち",applications===null?"取得不可":applications+"件","/applications"],["未読の個別メッセージ",messageUnread===null?"取得不可":messageUnread+"件","/messages"]].map(([label,value,href])=>'<a class="portal-metric" href="'+href+'"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></a>').join("");
 let managerSummary="",managerCenter="";
 if(managementEnabled(env)&&productionReady(env)){
  const managers=await managersForMember(db,session.id);
  const contacts=managers.map(m=>'<p>'+ (m.slot==="primary"?"主担当":"副担当")+'：'+esc(m.label)+'　<a href="'+esc(managementContactUrl(session.id,m.manager_id,m.slot))+'">連絡を開く（未読 '+esc(m.unread)+'件）</a></p>').join("");
  managerSummary='<section class="portal-tile"><h2>担当マネージャー</h2>'+(contacts||'<p>担当者の設定をお待ちください。</p>')+'<a href="/my-managers">担当者・連絡履歴を確認</a></section>';
  if(await db.prepare("SELECT account_id FROM management_active_staff WHERE account_id=?").bind(session.id).first())managerCenter='<article><h2>MANAGER CENTER</h2><a href="/manager">担当メンバーを確認</a></article>';
 }
 const [prioritySummary,nextSchedule]=await Promise.all([memberPrioritySummary(env,session,messageUnread,unread),mxSchedulePreview(env,member,uniqueName,registryError)]);
 const quick=mxQuickSection(env,await digest("mx-quick:"+session.id));
 const profileSummary='<div class="portal-grid"><section class="portal-tile"><h3>公開プロフィール</h3>'+profile+'</section><section class="portal-tile"><h3>プロフィール申請状況</h3><p>審査待ち：'+esc(count("pending"))+'</p><p>差し戻し：'+esc(count("returned"))+'</p><p>下書き：'+esc(count("draft"))+'</p><a href="/profile">申請状況を確認</a><p><small>承認されるまで公式サイトに反映されません。</small></p></section></div>';
 const html='<div class="portal-hero mx-welcome"><small>MEMBER DASHBOARD</small><h2>おかえりなさい'+(member?'、'+esc(member.name)+'さん':'')+'</h2><p>あなたの配信活動を、ひとつの場所から。</p>'+nextSchedule+'</div>'+prioritySummary+quick+managerSummary+businessNavLink(env,"member")+'<details class="mx-overview"><summary>審査・通知の集計を確認</summary><div class="portal-metrics">'+metrics+'</div></details><p class="portal-notice">公開機能の利用は運営の案内に従ってください。</p>';
 let surveyLink="";
 if(surveyEnabled(env)){
  const pending=await db.prepare("SELECT COUNT(*) AS total FROM communication_surveys s WHERE s.state='open' AND (s.deadline IS NULL OR s.deadline>unixepoch()) AND (s.recipient_id IS NULL OR s.recipient_id=?) AND NOT EXISTS(SELECT 1 FROM communication_survey_answers r WHERE r.survey_id=s.id AND r.account_id=?)").bind(session.id,session.id).first();
  surveyLink='<article><h2>アンケート</h2><p>未回答：'+esc(pending?.total??0)+'件</p><a href="/surveys">アンケートを開く</a></article>';
 }
 let centerLink="";
 if(communicationCenterEnabled(env)){const events=await communicationEvents(env,session.id);centerLink='<article><h2>通知センター</h2><p>未確認：'+events.filter(e=>!e.seen).length+'件</p><a href="/communication-center?view=unread">未確認通知を確認</a>　<a href="/communication-center">すべての通知</a></article>';}
 const integrationLink=accountLinkAuthEnabled(env)&&productionReady(env)?'<article><h2>POPPŌ ACCOUNT</h2><a href="/account/integration">アカウント統合・ポータル切替</a></article>':"";
 const staffLink=staffPortalEnabled(env)&&productionReady(env)&&await staffIdentity(db,session)?'<article><h2>STAFF PORTAL</h2><a href="/staff">運営メンバー専用ポータルを開く</a></article>':"";
 const activityServices=(officialProjectsEnabled(env)?'<article><h2>公式企画</h2><a href="/projects">公式企画の募集・参加申請</a></article>':"")+calendarLink(env,"member")+(memberSupportEnabled(env)?'<article><h2>活動支援</h2><a href="/member-support">活動支援ダッシュボードを開く</a><p><a href="/activity/summary">'+(activityAnalyticsEnabled(env)?"ライバー活動分析":"月別の活動集計を見る")+'</a></p>'+(monthlyPlanEnabled(env)?'<p><a href="/member-support/plan">月間活動計画</a></p>':"")+'</article>':"")+(collabBoardEnabled(env)?'<article><h2>コラボ募集</h2><a href="/collab-board?view=open">募集中の企画</a>　<a href="/collab-board?view=mine">自分の募集</a>　<a href="/collab-board?view=joined">参加申請した募集</a></article>':"");
 const services=(lifecycleEnabled(env)?'<article><h2>加入・活動手続き</h2><a href="/lifecycle">受入状況・活動手続きを確認</a></article>':"")+(memberCardsEnabled(env)?'<article><h2>デジタルメンバー証</h2><a href="/account/card">自分のIDカードを確認</a></article>':"")+integrationLink+staffLink+managerCenter;
 
 const hub=(id,title,links,extra="")=>'<section class="portal-section mx-hub" id="'+id+'" aria-labelledby="'+id+'-title"><h2 id="'+id+'-title">'+esc(title)+'</h2><p><a href="/member/'+(id==="mx-other"?"more":id.slice(3))+'">'+esc(title)+'の一覧を開く</a></p><div class="mx-hub-links">'+links.map(([label,url])=>'<a href="'+esc(url)+'">'+esc(label)+'</a>').join("")+'</div>'+(extra?'<div class="portal-grid">'+extra+'</div>':"")+'</section>';
 return page("home","",200,html+hub("mx-activity","配信活動",[["配信予定","/schedule"],["参加イベント","/events"],["活動記録・記念日","/activity"]],activityServices)+hub("mx-contact","連絡",[["運営からのお知らせ","/notices"],["個別メッセージ","/messages"],...(managementEnabled(env)&&productionReady(env)?[["担当マネージャー","/my-managers"]]:[])],centerLink+surveyLink)+hub("mx-profile","マイページ",[["プロフィール編集・申請","/profile"],["画像管理","/avatars"],...(mediaIntakeEnabled(env)?[["MEDIA CENTER","/media-center"]]:[]),...(memberCardsEnabled(env)?[["デジタルメンバー証","/account/card"]]:[])],profileSummary)+hub("mx-other","その他",[["申請状況","/member/requests"],["各種申請・履歴","/applications"],["差し戻し申請","/applications?status=returned"],["アカウント設定","/account"]],services)+'<p><a href="'+base+'" target="_blank" rel="noopener noreferrer">ぽっぽー公式サイト</a></p>',"","",unifiedSearchLink(env,"member"));
}

// Only these text fields may be requested by members. Identity, roles, publication and images are administrator-controlled.
const LEGACY_PROFILE_FIELDS=[["catchphrase","キャッチフレーズ",100],["bio","自己紹介",800],["hobbies","趣味",200],["skills","特技",200],["fanName","ファンネーム",60],["oshiMark","ファンマーク",60],["streamTag","配信タグ",100],["fanArtTag","ファンアートタグ",100],["message","メッセージ",400],["greeting","挨拶",200],["likes","好きなもの",200],["dislikes","苦手なもの",200],["favoriteFood","好きな食べ物",200],["favoriteWorks","好きな作品",300],["activityGoal","活動目標",400],["regularSchedule","定期配信時間",150],["illustrator","イラストレーター",100],["modeler","モデラー",100],["height","身長",40],["bloodType","血液型",40],["affiliationAgency","所属事務所",150]];
const legacyProfileValues=m=>Object.fromEntries(LEGACY_PROFILE_FIELDS.map(([k])=>[k,typeof m[k]==="string"?m[k]:""]));
const profileRevision=async m=>digest(JSON.stringify(legacyProfileValues(m))); // v24 legacy text-only requests
const PROFILE_LINK_LIMIT=10;
const REALITY_MEMBERSHIP_LABEL="REALITYメンバーシップ";
function validRealityMembershipUrl(value){
 if(typeof value!=="string"||value.length>500||!/^https:\/\/reality\.app\/r\/membership\/[^/?#\s\\]+\/?(?:[?#][^\s\\]*)?$/.test(value)||/[\x00-\x1f\x7f]/.test(value))return false;
 try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="reality.app"&&!u.username&&!u.password&&!u.port&&/^\/r\/membership\/[^/]+\/?$/.test(u.pathname);}catch{return false;}
}

const profileLinkBase=m=>m?.links===undefined?[]:m.links;
const profileRevisionV2=async m=>digest(JSON.stringify({version:2,fields:legacyProfileValues(m),links:profileLinkBase(m)}));
const PROFILE_V2_LEGACY_FIELDS=new Set(["hobbies","skills","dislikes","favoriteFood","favoriteWorks","activityGoal","illustrator","modeler","message","greeting","height","bloodType"]);
// Current official-site schema. Operator identity, visibility and media paths remain protected.
const PROFILE_FIELDS=[
 ["nameEn","活動名の英字表記（任意）",120,"text"],
 ["catchphrase","キャッチコピー",100,"text"],["bio","自己紹介",2000,"textarea"],["likes","趣味・好きなもの",1000,"textarea"],
 ["affiliationAgency","所属事務所（任意）",150,"text"],["imageColor","イメージカラー（任意）",7,"color"],
 ["birthday","誕生日（例：1月1日）",60,"text"],["debutDate","REALITYデビュー日",10,"date"],
 ["activityStatus","活動状況",80,"text"],["tags","主な配信ジャンル（カンマ区切り）",500,"tags"],["regularSchedule","定期配信",150,"text"],
 ["fanName","ファンネーム",60,"text"],["oshiMark","ファンマーク",60,"text"],["streamTag","配信タグ",100,"text"],["fanArtTag","ファンアートタグ",100,"text"],
 ["voiceIntroText","自己紹介ボイスの文字起こし（任意）",2000,"textarea"],["voiceGreetingText","挨拶ボイスの文字起こし（任意）",2000,"textarea"]
];
const profileEditableFields=m=>PROFILE_FIELDS.filter(([k])=>k!=="voiceIntroText"&&k!=="voiceGreetingText"||typeof m?.[k==="voiceIntroText"?"voiceIntro":"voiceGreeting"]==="string"&&!!m[k==="voiceIntroText"?"voiceIntro":"voiceGreeting"].trim());
const profileValues=m=>{
 const n=normalizedMemberProfile(m);
 return Object.fromEntries(PROFILE_FIELDS.map(([k])=>[k,k==="tags"?(Array.isArray(n.tags)?n.tags:[]):typeof n[k]==="string"?n[k]:""]));
};
const profileRevisionV3=async m=>digest(JSON.stringify({version:3,fields:Object.fromEntries(Object.entries(profileValues(m)).filter(([key])=>key!=="nameEn")),legacy:legacyProfileValues(m),links:profileLinkBase(m),format:m.profileFormat??null,hidden:m.hiddenSections??[],voiceIntro:m.voiceIntro??null,voiceGreeting:m.voiceGreeting??null}));
const profileRevisionV4=async m=>digest(JSON.stringify({version:4,base:await profileRevisionV3(m),nameEn:profileValues(m).nameEn}));
const profileFieldValue=(k,v)=>k==="tags"?(Array.isArray(v)?v.join(", "):""):typeof v==="string"?v:"";
function profileFieldValid(k,v,max){
 if(k==="tags")return Array.isArray(v)&&v.length<=20&&v.every(x=>typeof x==="string"&&x.length<=50&&x.trim()===x&&x.length>0&&!/[,\r\n\x00-\x1f\x7f]/.test(x))&&new Set(v).size===v.length&&v.join(", ").length<=max;
 if(typeof v!=="string"||v.length>max)return false;
 if(k==="nameEn")return renewalProfileNameValid(v);
 if(k==="imageColor")return v===""||/^#[0-9a-f]{6}$/i.test(v);
 if(k==="debutDate")return v===""||dateValid(v);
 return true;
}
function profileFieldEditor([k,label,max,type],value){
 const v=esc(profileFieldValue(k,value)),head='<label>'+esc(label)+'（'+max+'文字以内）';
 if(type==="textarea"||type==="tags")return head+'<textarea name="'+k+'" maxlength="'+max+'">'+v+'</textarea></label>';
 return head+'<input name="'+k+'" type="'+(type==="date"?"date":"text")+'" maxlength="'+max+'" value="'+v+'"'+(type==="color"?' placeholder="#666666" pattern="#[0-9a-fA-F]{6}"':"")+'></label>';
}
const profileHistoryFields=[...PROFILE_FIELDS,...LEGACY_PROFILE_FIELDS.filter(([k])=>!PROFILE_FIELDS.some(([key])=>key===k))];
const profilePatchText=(k,v)=>profileFieldValue(k,v)||"（空欄）";
function validateProfileLinks(value){
 if(!Array.isArray(value)||value.length>PROFILE_LINK_LIMIT)return false;
 const seen=new Set();let membershipCount=0;
 for(const item of value){
 if(!item||typeof item!=="object"||Array.isArray(item)||Object.keys(item).length!==2||!Object.hasOwn(item,"label")||!Object.hasOwn(item,"url")||typeof item.label!=="string"||typeof item.url!=="string"||!item.label.trim()||item.label!==item.label.trim()||item.label.length>60||/[\x00-\x1f\x7f]/.test(item.label)||item.url.length>500||!/^https?:\/\/[^/\s\\]/i.test(item.url)||/[\s\\\x00-\x1f\x7f]/.test(item.url))return false;
 if(item.label===REALITY_MEMBERSHIP_LABEL&&(!validRealityMembershipUrl(item.url)||++membershipCount>1))return false;
 try{const u=new URL(item.url);if(!["https:","http:"].includes(u.protocol)||u.username||u.password||!u.hostname||seen.has(u.href))return false;seen.add(u.href);}catch{return false;}
 }
 return true;
}
function readProfileLinks(form){
 const rows=[];
 for(let i=0;i<PROFILE_LINK_LIMIT;i++){
 const label=form.get("link_label_"+i),url=form.get("link_url_"+i);
 if(typeof label!=="string"||typeof url!=="string")return null;
 if(label.trim()||url.trim())rows.push({label:label.trim(),url:url.trim()});
 }
 const membership=form.get("reality_membership_url");
 if(membership!==null){if(typeof membership!=="string"||form.getAll("reality_membership_url").length!==1||rows.some(x=>x.label===REALITY_MEMBERSHIP_LABEL))return null;const url=membership.trim();if(url){if(!validRealityMembershipUrl(url))return null;rows.push({label:REALITY_MEMBERSHIP_LABEL,url});}}
 return validateProfileLinks(rows)?rows:null;
}
function profileLinksEditor(base,values){
 if(!validateProfileLinks(base)||!validateProfileLinks(values))return '<h3>公式リンク</h3><p>現在のリンク形式は運営管理が必要です。既存リンクを保持したまま、その他のプロフィールを編集できます。</p>';
 const membership=values.find(x=>x.label===REALITY_MEMBERSHIP_LABEL)?.url||"";values=values.filter(x=>x.label!==REALITY_MEMBERSHIP_LABEL);
 return '<h3>REALITYメンバーシップ</h3><label>メンバーシップURL（任意）<input name="reality_membership_url" type="url" maxlength="500" value="'+esc(membership)+'" placeholder="https://reality.app/r/membership/…"></label><p>本人の加入ページURLを入力してください。未開設・掲載終了の場合は空欄にします。公式リンクの合計10件に含まれます。</p><h3>公式リンク・SNS</h3><p>REALITY、X、YouTubeなどをメンバーシップを含め最大10件登録できます。名称とURLを両方空欄にすると削除します。変更は運営承認後に公開されます。</p><input type="hidden" name="links_edit" value="yes">'+Array.from({length:PROFILE_LINK_LIMIT},(_,i)=>'<details '+(values[i]||i===0?"open":"")+'><summary>リンク '+(i+1)+'</summary><label>表示名<input name="link_label_'+i+'" maxlength="60" value="'+esc(values[i]?.label||"")+'" placeholder="例：X"></label><label>公式URL<input name="link_url_'+i+'" type="url" maxlength="500" value="'+esc(values[i]?.url||"")+'" placeholder="https://"></label></details>').join("");
}
function profileLinksDetail(value){
 if(!Array.isArray(value))return '<pre>リンク形式を確認してください。</pre>';
 return value.length?value.map(v=>'<pre>'+esc(v?.label||"（名称なし）")+'\n'+esc(v?.url||"（URLなし）")+'</pre>').join(""):'<p>（リンクなし）</p>';
}
// LOOKBOOK edits are bound to existing image paths, never to user-supplied URLs.
const LOOKBOOK_TITLE_MAX=100,LOOKBOOK_DESCRIPTION_MAX=500,LOOKBOOK_EDIT_LIMIT=12;
function lookbookBase(member){
 const captions=new Map((Array.isArray(member.lookbook)?member.lookbook:[]).filter(x=>x&&typeof x.src==="string").map(x=>[x.src,x]));
 return normalizedMemberProfile(member).avatarImages.map(src=>{
  const row=captions.get(src);
  return {src,title:typeof row?.title==="string"?row.title:"",description:typeof row?.description==="string"?row.description:""};
 });
}
function lookbookTextValid(title,description){
 return typeof title==="string"&&title.length<=LOOKBOOK_TITLE_MAX&&!/[\x00-\x1f\x7f]/.test(title)&&typeof description==="string"&&description.length<=LOOKBOOK_DESCRIPTION_MAX&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(description);
}
function lookbookEditable(rows){return rows.length>0&&rows.length<=LOOKBOOK_EDIT_LIMIT&&rows.every(x=>lookbookTextValid(x.title,x.description));}
const lookbookRevision=member=>digest(JSON.stringify({version:1,entries:lookbookBase(member)}));
function lookbookCategoryValid(value){
 return typeof value==="string"&&value.length<=40&&value.trim()===value&&!/[\u0000-\u001f\u007f]/.test(value);
}
function lookbookPublishedDateValid(value){
 if(typeof value!=="string")return false;
 if(value==="")return true;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith("0000"))return false;
 const date=new Date(value+"T00:00:00Z");
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
function lookbookBaseV2(member){
 const prior=new Map((Array.isArray(member.lookbook)?member.lookbook:[]).filter(x=>x&&typeof x.src==="string").map(x=>[x.src,x]));
 return lookbookBase(member).map(row=>{const old=prior.get(row.src);return {...row,category:old?.category??"",publishedDate:old?.publishedDate??""}});
}
const lookbookRevisionV2=member=>digest(JSON.stringify({version:2,entries:lookbookBaseV2(member)}));
const lookbookMetadataValid=row=>lookbookCategoryValid(row.category)&&lookbookPublishedDateValid(row.publishedDate);
function lookbookPatchValid(member,value){
 const base=lookbookBase(member);
 const v2=value?.version===2;
 return lookbookEditable(base)&&!!value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===(v2?3:2)&&(v2||!Object.hasOwn(value,"version"))&&typeof value.base==="string"&&/^[a-f0-9]{64}$/.test(value.base)&&Array.isArray(value.entries)&&value.entries.length===base.length&&value.entries.every((x,i)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===(v2?5:3)&&x.src===base[i].src&&lookbookTextValid(x.title,x.description)&&(v2?lookbookMetadataValid(x):!Object.hasOwn(x,"category")&&!Object.hasOwn(x,"publishedDate")));
}
async function lookbookPatchRevisionMatches(member,patch){
 return lookbookPatchValid(member,patch)&&patch.base===(patch.version===2?await lookbookRevisionV2(member):await lookbookRevision(member));
}
async function lookbookEditor(member,patch){
 const base=lookbookBaseV2(member);
 if(!base.length)return '<h3>LOOKBOOK</h3><p>公開アバター画像がありません。画像管理から画像を提出してください。</p>';
 if(!lookbookEditable(base)||!base.every(lookbookMetadataValid))return '<h3>LOOKBOOK</h3><p>現在の登録内容は運営管理画面で編集してください。</p>';
 const revision=await lookbookRevisionV2(member);
 const rows=await lookbookPatchRevisionMatches(member,patch)?base.map((row,i)=>({...row,...patch.entries[i]})):base;
 return '<h3>LOOKBOOK（衣装情報）</h3><p>掲載済み画像の衣装名・説明・カテゴリー・公開日を編集できます。公開日は記録用で、予約公開ではありません。空欄の衣装名はLOOK番号で表示されます。変更は運営承認後に公開されます。</p><input type="hidden" name="lookbook_revision" value="'+esc(revision)+'">'+rows.map((row,i)=>{
  const url=publicAvatar(row.src);
  return '<details open><summary>LOOK '+String(i+1).padStart(2,"0")+'</summary>'+(url?'<img class="avatar-preview" src="'+esc(url)+'" alt="掲載中のアバター画像">':'')+'<label>衣装名・表示名<input name="lookbook_title_'+i+'" maxlength="'+LOOKBOOK_TITLE_MAX+'" value="'+esc(row.title)+'"></label><label>説明文<textarea name="lookbook_description_'+i+'" maxlength="'+LOOKBOOK_DESCRIPTION_MAX+'">'+esc(row.description)+'</textarea></label><label>衣装カテゴリー（任意）<input name="lookbook_category_'+i+'" maxlength="40" value="'+esc(row.category)+'"></label><label>公開日（任意）<input type="date" name="lookbook_date_'+i+'" value="'+esc(row.publishedDate)+'"></label></details>';
 }).join("");
}
function lookbookDetail(rows){
 if(!Array.isArray(rows))return '<p>衣装情報の形式が不正です。</p>';
 return rows.map((x,i)=>'<p><strong>LOOK '+String(i+1).padStart(2,"0")+'</strong></p><pre>'+esc(x?.title||"（自動表示）")+'\n'+esc(x?.description||"（説明なし）")+(Object.hasOwn(x||{},"category")?'\nカテゴリー：'+esc(x.category||"（空欄）"):"")+(Object.hasOwn(x||{},"publishedDate")?'\n公開日：'+esc(x.publishedDate||"（空欄）"):"")+'</pre>').join("");
}
async function readLookbookSubmission(member,form){
 const current=lookbookBaseV2(member),old=lookbookBase(member);
 const submitted=form.get("lookbook_revision");
 if(!lookbookEditable(current)||!current.every(lookbookMetadataValid))return submitted===null?{ok:true}:{ok:false,status:409,error:"LOOKBOOK changed; reopen editor"};
 const v2=submitted===await lookbookRevisionV2(member),looks=v2?current:old;
 const revision=v2?await lookbookRevisionV2(member):await lookbookRevision(member);
 if(submitted!==revision)return {ok:false,status:409,error:"LOOKBOOK changed; reopen editor"};
 const entries=[];
 for(let i=0;i<looks.length;i++){
  const title=form.get("lookbook_title_"+i),description=form.get("lookbook_description_"+i);
  if(!lookbookTextValid(title,description))return {ok:false,status:400,error:"Invalid LOOKBOOK title or description"};
  const entry={src:looks[i].src,title:title.trim(),description:description.replace(/\r\n/g,"\n").trim()};
  if(v2){const category=form.get("lookbook_category_"+i),publishedDate=form.get("lookbook_date_"+i);if(typeof category!=="string"||!lookbookCategoryValid(category.trim())||!lookbookPublishedDateValid(publishedDate))return {ok:false,status:400,error:"Invalid LOOKBOOK category or date"};entry.category=category.trim();entry.publishedDate=publishedDate;}
  else if(form.get("lookbook_category_"+i)!==null||form.get("lookbook_date_"+i)!==null)return {ok:false,status:409,error:"LOOKBOOK changed; reopen editor"};
  entries.push(entry);
 }
 return JSON.stringify(entries)===JSON.stringify(looks)?{ok:true}:{ok:true,patch:{...(v2?{version:2}:{}),base:revision,entries}};
}
// M13 F1: one work operation per profile request, private until operator approval.
function worksEditable(member){
 return member?.published===true&&member.isRetired!==true&&!member.hiddenSections?.includes?.("works")&&!memberWorksError(member.works);
}
const worksBase=member=>member.works??[];
const worksRevision=member=>digest(JSON.stringify({version:1,memberId:member.id,works:worksBase(member)}));
function workPatchValid(member,value){
 if(!worksEditable(member)||!value||typeof value!=="object"||Array.isArray(value)||value.version!==1||typeof value.base!=="string"||!/^[a-f0-9]{64}$/.test(value.base)||!["add","edit","remove"].includes(value.operation)||typeof value.id!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value.id))return false;
 const rows=worksBase(member),exists=rows.some(row=>row.id===value.id);
 if(value.operation==="remove")return exists&&Object.keys(value).length===4;
 if(Object.keys(value).length!==5||value.row?.id!==value.id||value.row.published!==true||Object.hasOwn(value.row,"thumbnailImage")||memberWorkError(value.row))return false;
 return value.operation==="add"?!exists&&rows.length<50:exists;
}
async function workPatchRevisionMatches(member,value){return workPatchValid(member,value)&&value.base===await worksRevision(member);}
function applyWorkPatch(member,value){
 if(!workPatchValid(member,value))throw Error("Invalid work patch");
 const rows=worksBase(member);
 if(value.operation==="remove")return rows.filter(row=>row.id!==value.id);
 const row={id:value.row.id,category:value.row.category,title:value.row.title,description:value.row.description,date:value.row.date,url:value.row.url,published:true};
 return value.operation==="add"?[...rows,row]:rows.map(old=>old.id===value.id?{...row,...(memberWorkThumbnailValid(old.thumbnailImage)?{thumbnailImage:old.thumbnailImage}:{})}:old);
}
function workDetail(row){
 if(!row||memberWorkError(row))return '<p>作品情報の形式が不正です。</p>';
 return '<p><strong>'+esc(row.title)+'</strong> / '+esc(MEMBER_WORK_CATEGORIES[row.category])+' / '+esc(row.date)+'</p><pre>'+esc(row.description)+'</pre><p>'+esc(row.url)+'</p>';
}
function workPatchDetail(member,value,compare=false){
 if(!value||!["add","edit","remove"].includes(value.operation))return '<p>作品申請の形式が不正です。</p>';
 const labels={add:"作品の追加",edit:"作品の変更",remove:"作品の掲載削除"};
 const old=member&&Array.isArray(member.works)?member.works.find(row=>row.id===value.id):null;
 return '<h3>'+labels[value.operation]+'</h3>'+(compare&&old?'<small>現在</small>'+workDetail(old):"")+(value.operation==="remove"?'<p>対象作品ID：'+esc(value.id)+'</p>':'<small>申請内容</small>'+workDetail(value.row));
}
async function worksEditor(member,patch){
 if(!worksEditable(member))return '<h3>作品情報</h3><p>現在は作品申請を利用できません。運営へご相談ください。</p>';
 const rows=worksBase(member),current=await workPatchRevisionMatches(member,patch)?patch:null,row=current?.row||{};
 const options=[["none","作品を変更しない"],...(rows.length<50?[["add","作品を追加する"]]:[]),...(rows.length?[["edit","作品を変更する"],["remove","作品の掲載を削除する"]]:[])];
 const select=(key,items,value)=>'<select name="'+key+'">'+items.map(([id,label])=>'<option value="'+esc(id)+'"'+(id===value?' selected':'')+'>'+esc(label)+'</option>').join("")+'</select>';
 return '<h3>作品情報</h3><p>1回の申請で作品1件を追加・変更・掲載削除できます。申請中の作品はD1に保存し、承認後に公開データへ登録します。承認後は未来日でも公開リポジトリに情報が保存されるため、公開してよい情報のみ入力してください。</p><input type="hidden" name="work_revision" value="'+esc(await worksRevision(member))+'"><details><summary>登録済み作品（'+rows.length+'件）</summary>'+rows.map(workDetail).join("")+'</details><label>操作'+select("work_action",options,current?.operation||"none")+'</label><label>変更・削除する作品'+select("work_id",[["","選択してください"],...rows.map(r=>[r.id,r.title+" / "+r.date])],current?.operation==="add"?"":current?.id||"")+'</label><p>追加・変更の場合は以下の項目をすべて入力してください。削除の場合は不要です。</p><label>作品カテゴリー'+select("work_category",Object.entries(MEMBER_WORK_CATEGORIES),row.category||"video")+'</label><label>作品名<input name="work_title" maxlength="120" value="'+esc(row.title||"")+'"></label><label>作品説明<textarea name="work_description" maxlength="1000">'+esc(row.description||"")+'</textarea></label><label>作品公開日<input name="work_date" type="date" value="'+esc(row.date||"")+'"></label><label>作品URL（HTTPS）<input name="work_url" maxlength="500" type="url" value="'+esc(row.url||"")+'"></label><label><input type="checkbox" name="work_confirm" value="yes"'+(current?' checked':'')+'>公開範囲と作品の掲載権利を確認しました（作品申請時のみ必須）</label>';
}
async function readWorkSubmission(member,form){
 const operation=form.get("work_action");
 if(operation===null||operation==="none")return {ok:true};
 if(!worksEditable(member)||form.get("work_revision")!==await worksRevision(member))return {ok:false,status:409,error:"Works changed; reopen editor"};
 if(!["add","edit","remove"].includes(operation)||form.get("work_confirm")!=="yes")return {ok:false,status:400,error:"Confirm work publication and rights"};
 const id=operation==="add"?crypto.randomUUID():form.get("work_id");
 const value={version:1,base:await worksRevision(member),operation,id};
 if(operation!=="remove"){
  const fields=["category","title","description","date","url"],row={id};
  for(const field of fields){const input=form.get("work_"+field);if(typeof input!=="string")return {ok:false,status:400,error:"Invalid work field"};row[field]=input.replace(/\r\n/g,"\n").trim();}
  value.row={...row,published:true};
 }
 if(!workPatchValid(member,value))return {ok:false,status:400,error:"Invalid work request"};
 if(operation==="edit"&&JSON.stringify(applyWorkPatch(member,value))===JSON.stringify(worksBase(member)))return {ok:true};
 return {ok:true,patch:value};
}

async function profilePatchRevisionMatches(member,patch,revision){
 const current=await profileRevisionV4(member)===revision;
 const oldV3=!Object.hasOwn(patch,"nameEn")&&!Object.hasOwn(patch,"workChange")&&await profileRevisionV3(member)===revision;
 if(Object.hasOwn(patch,"workChange")&&(!current||!await workPatchRevisionMatches(member,patch.workChange)))return false;
 if(Object.hasOwn(patch,"lookbook"))return (current||oldV3&&patch.lookbook?.version!==2)&&await lookbookPatchRevisionMatches(member,patch.lookbook);
 if(current||oldV3)return true;
 // Only old-schema keys can be approved against an old revision.
 if(Object.keys(patch).some(k=>k!=="links"&&!LEGACY_PROFILE_FIELDS.some(([key])=>key===k)))return false;
 if(await profileRevisionV2(member)===revision)return true;
 return !Object.hasOwn(patch,"links")&&await profileRevision(member)===revision;
}
function applyProfilePatch(member,patch,legacy=false){
 const updated={...member};
 // Match the public site's normalization before editing combined legacy text.
 if(!legacy&&member.profileFormat!==2&&(Object.hasOwn(patch,"bio")||Object.hasOwn(patch,"likes"))){
 const n=normalizedMemberProfile(member);updated.bio=n.bio;updated.likes=n.likes;updated.avatarImages=n.avatarImages;updated.profileFormat=2;
 }
 for(const [k,v] of Object.entries(patch)){
 if(k==="workChange"){if(legacy)throw Error("Invalid legacy work patch");updated.works=applyWorkPatch(member,v);continue;}
 if(k==="links"){if(!validateProfileLinks(v))throw Error("Invalid links");updated.links=v;continue;}
 if(k==="lookbook"){if(legacy||!lookbookPatchValid(member,v))throw Error("Invalid LOOKBOOK patch");const prior=new Map((Array.isArray(member.lookbook)?member.lookbook:[]).filter(x=>x&&typeof x.src==="string").map(x=>[x.src,x]));updated.lookbook=v.entries.map(({src,title,description,category,publishedDate})=>{const old=prior.get(src);return {src,title,description,...(v.version===2?{category,publishedDate}:{...(old&&Object.hasOwn(old,"category")?{category:old.category}:{}),...(old&&Object.hasOwn(old,"publishedDate")?{publishedDate:old.publishedDate}:{})})}});continue;}
 const field=profileEditableFields(member).find(([key])=>key===k);
 if(!field||!profileFieldValid(k,v,field[2]))throw Error("Invalid or legacy profile patch field");
 if(legacy){const old=LEGACY_PROFILE_FIELDS.find(([key])=>key===k);if(!old||typeof v!=="string"||v.length>old[2])throw Error("Invalid legacy profile field");}
 updated[k]=v;
 }
 return updated;
}
const profileStatus={draft:"下書き",pending:"審査待ち",approved:"承認済み",returned:"差し戻し",withdrawn:"取り下げ"};
// Authenticated preview: persisted requests only, no public writes or external preview service.
async function profileRequestPreview(env,request,session,url,admin){
 const db=env.DB,id=url.searchParams.get("id");
 if(!session||session.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 if(!safeId(id)||url.searchParams.getAll("id").length!==1)return json({error:"Invalid preview request"},400);
 const query="SELECT p.id,p.account_id,p.base_revision,p.patch_json,p.status,a.member_id FROM profile_requests p JOIN accounts a ON a.id=p.account_id WHERE p.id=? AND a.status='active' AND a.role='member' AND "+(admin?"p.status='pending'":"p.account_id=? AND p.status IN ('draft','pending')");
 const read=()=>db.prepare(query).bind(id,...(admin?[]:[session.id])).first();
 const row=await read();if(!row)return json({error:"Preview not found"},404);
 const back=admin?"/admin/reviews":"/profile",mode=admin?"reviews":"profile";
 const failure=message=>page(mode,message,409,'<p><a href="'+back+'">元の画面へ戻る</a></p>',session.role);
 let member,updated,record,patch;
 try{
  member=(await publishedMembers(env)).find(m=>m.id===row.member_id&&m.published===true&&m.isRetired!==true);
  if(!member)return failure("公開プロフィールが見つかりません。");
  patch=JSON.parse(row.patch_json);
  if(!patch||typeof patch!=="object"||Array.isArray(patch)||!Object.keys(patch).length)throw Error("Invalid patch");
  record=publicationRecordPatch(patch);
  if(record){
   if(await recordRevision(member,record)!==row.base_revision)throw Error("Record changed");
   const {key,rows,removeIndex}=recordPublicationBase(member,record);
   if(record.operation==="remove-badge"){
    if(!badgeRemovalEnabled(env)||!await db.prepare("SELECT c.id FROM achievement_badge_claims c JOIN achievement_badge_master m ON m.id=c.master_id WHERE c.id=? AND c.account_id=? AND c.state='awarded' AND c.awarded_date=? AND '【記念バッジ】'||m.title=?").bind(record.claimId,row.account_id,record.date,record.title).first())throw Error("Badge unavailable");
   }
   updated={...member,[key]:record.operation==="remove-badge"?rows.filter((_,i)=>i!==removeIndex):[...rows,record.kind==="activity"?{date:record.date,title:record.title,description:record.description}:{date:record.date,title:record.title}]};
  }else{
   if(!await profilePatchRevisionMatches(member,patch,row.base_revision))throw Error("Base changed");
   updated=applyProfilePatch(member,patch,await profileRevisionV4(member)!==row.base_revision&&await profileRevisionV3(member)!==row.base_revision);
  }
 }catch{return failure("公開情報が変更されたか、申請内容を検証できません。最新情報を確認してください。");}
 const live=await readSession(db,cookie(request)),latest=await read();
 if(live?.id!==session.id||live.role!==session.role)return json({error:"Forbidden"},403);
 if(!latest||latest.patch_json!==row.patch_json||latest.base_revision!==row.base_revision||latest.status!==row.status)return failure("申請内容が変更されました。再読み込みしてください。");
 const n=normalizedMemberProfile(updated),hidden=new Set(Array.isArray(n.hiddenSections)?n.hiddenSections:[]),values=profileValues(n);
 const field=(key,section,label)=>hidden.has(section)||!profileFieldValue(key,values[key])?"":'<section class="portal-tile"><h3>'+esc(label)+'</h3><pre>'+esc(profileFieldValue(key,values[key]))+'</pre></section>';
 const groups=[["nameEn","nameEn","英字活動名"],["catchphrase","catchphrase","キャッチコピー"],["bio","bio","自己紹介"],["likes","personality","趣味・好きなもの"],["affiliationAgency","facts","所属事務所"],["imageColor","facts","イメージカラー"],["birthday","facts","誕生日"],["debutDate","facts","デビュー日"],["activityStatus","activity","活動状況"],["tags","activity","配信ジャンル"],["regularSchedule","activity","定期配信"],["fanName","fan","ファンネーム"],["oshiMark","fan","ファンマーク"],["streamTag","fan","配信タグ"],["fanArtTag","fan","ファンアートタグ"],["voiceIntroText","voice","自己紹介ボイス文字起こし"],["voiceGreetingText","voice","挨拶ボイス文字起こし"]];
 const links=hidden.has("links")||!validateProfileLinks(profileLinkBase(n))?"":'<section class="portal-tile"><h3>公式リンク</h3>'+profileLinkBase(n).map(x=>'<p>'+esc(x.label)+'：'+esc(x.url)+'</p>').join("")+'</section>';
 const looks=hidden.has("gallery")?"":'<section class="portal-tile"><h3>LOOKBOOK</h3>'+((Array.isArray(n.lookbook)?n.lookbook:[]).map(x=>'<p>'+esc(x?.title||"")+'</p><pre>'+esc(x?.description||"")+'</pre>').join(""))+'</section>';
 const works=hidden.has("works")?"":'<section class="portal-tile"><h3>作品</h3>'+((Array.isArray(n.works)?n.works:[]).filter(x=>x?.published===true&&x.date<=jstDate()).map(workDetail).join(""))+'</section>';
 const records=[["achievements","achievements","活動実績"],["facts","anniversaries","記念日"]].map(([section,key,label])=>hidden.has(section)?"":'<section class="portal-tile"><h3>'+label+'</h3>'+((Array.isArray(n[key])?n[key]:[]).map(x=>'<p>'+esc(x?.date||"")+' / '+esc(x?.title||"")+'</p><pre>'+esc(x?.description||"")+'</pre>').join(""))+'</section>').join("");
 return page(mode,"",200,'<p><a href="'+back+'">元の画面へ戻る</a></p><div class="portal-hero"><small>PRIVATE PROFILE PREVIEW</small><h2>'+esc(n.name)+'</h2><p>保存済み申請 / '+esc(profileStatus[row.status])+'</p></div><p class="portal-notice">非公開プレビューです。公開HPのレイアウト・翻訳・画像・音源・配信予定の完全再現ではありません。表示される情報の参考確認のみで、承認・公開は行いません。</p><div class="portal-grid">'+groups.map(x=>field(...x)).join("")+links+looks+works+records+'</div>',session.role);
}
async function profilePage(env,session,message="",status=200){
 const db=env.DB;
 const member=(await publishedMembers(env)).find(m=>m.id===session.member_id);
 if(!member)return page("profile","公開プロフィールが見つかりません。",404,'<a href="/">ダッシュボードに戻る</a>');
 const base=profileValues(member),revision=await profileRevisionV4(member);
 const rows=(await db.prepare("SELECT id,base_revision,patch_json,status,review_note,updated_at FROM profile_requests WHERE account_id=? ORDER BY created_at DESC,id DESC LIMIT 30").bind(session.id).all()).results;
 const open=await db.prepare("SELECT id,base_revision,patch_json,status FROM profile_requests WHERE account_id=? AND status IN ('draft','pending') ORDER BY created_at DESC,id DESC LIMIT 1").bind(session.id).first();
 const draft=open?.status==="draft"?open:null;
 const patch=draft?JSON.parse(draft.patch_json):{};
 const stale=draft&&(draft.base_revision!==revision||Object.hasOwn(patch,"lookbook")&&!await lookbookPatchRevisionMatches(member,patch.lookbook)||Object.hasOwn(patch,"workChange")&&!await workPatchRevisionMatches(member,patch.workChange));
 const values={...base,...Object.fromEntries(profileEditableFields(member).filter(([k,,max])=>Object.hasOwn(patch,k)&&profileFieldValid(k,patch[k],max)).map(([k])=>[k,patch[k]]))};
 const editor=open?.status==="pending"?'<p class="portal-notice">審査中の申請があります。取り下げるまで新規申請はできません。</p>':stale?'<p class="portal-notice">公開プロフィールが変更されています。下書きを取り下げてから編集し直してください。</p>':'<form method="post" action="/profile/save"><input type="hidden" name="revision" value="'+esc(revision)+'"><input type="hidden" name="request_id" value="'+esc(draft?.id||"")+'"><input type="hidden" name="draft_version" value="'+esc(draft?await digest(draft.patch_json):"")+'">'+profileEditableFields(member).map(field=>profileFieldEditor(field,values[field[0]])).join("")+profileLinksEditor(profileLinkBase(member),Object.hasOwn(patch,"links")?patch.links:profileLinkBase(member))+await lookbookEditor(member,patch.lookbook)+await worksEditor(member,patch.workChange)+'<p>変更内容はD1に保存され、公式サイトには反映されません。</p><button name="action" value="draft">下書き保存</button><p></p><button name="action" value="pending">審査へ提出</button></form>';
 const history=rows.length?rows.map(row=>{
 const patch=JSON.parse(row.patch_json);
 const record=publicationRecordPatch(patch);
 const details=record?recordPatchDetail(record):profileHistoryFields.filter(([k])=>Object.hasOwn(patch,k)).map(([k,label])=>'<p><strong>'+esc(label)+'</strong></p><pre>'+esc(profilePatchText(k,patch[k]))+'</pre>').join("")+(Object.hasOwn(patch,"links")?'<h3>公式リンク</h3>'+profileLinksDetail(patch.links):"")+(Object.hasOwn(patch,"lookbook")?'<h3>LOOKBOOK（衣装情報）</h3>'+lookbookDetail(patch.lookbook?.entries):"")+(Object.hasOwn(patch,"workChange")?workPatchDetail(member,patch.workChange):"");
 return '<article><strong>'+esc(profileStatus[row.status]||row.status)+'</strong> <small>'+esc(displayJst(row.updated_at))+'</small><details data-rb-preview><summary>変更内容を見る</summary>'+details+'</details>'+(['draft','pending'].includes(row.status)?'<p><a href="/profile/preview?id='+encodeURIComponent(row.id)+'">非公開プレビュー</a></p>':"")+(row.review_note?'<p>運営コメント：'+esc(row.review_note)+'</p>':"")+(["draft","pending","returned"].includes(row.status)?'<form method="post" action="/profile/withdraw"><input type="hidden" name="id" value="'+esc(row.id)+'"><button>この申請を取り下げる</button></form>':"")+'</article>';
 }).join(""):"<p>申請履歴はまだありません。</p>";
 return page("profile",message,status,'<p><a href="/">ダッシュボードに戻る</a></p><div class="portal-hero"><small>PROFILE REQUEST</small><h2>'+esc(member.name)+'</h2><p>プロフィールの変更内容を運営へ申請します。</p></div><p class="portal-notice">活動名（日本語等の主表記）・期生・役職・ぽっぽー加入日・公開設定・ボイス音源は運営管理です。英字表記は申請できます。画像は画像管理、活動実績・その他の記念日は活動記録から申請できます。ボイスの文字起こしは音源掲載済みの場合に編集できます。個人情報を入力しないでください。</p><h2 id="mx-profile-editor">プロフィール編集</h2>'+editor+'<h2 id="mx-profile-history">申請履歴（最新30件）</h2>'+history);
}
async function saveProfile(env,session,form){
 const db=env.DB;
 const member=(await publishedMembers(env)).find(m=>m.id===session.member_id);
 if(!member)return json({error:"Profile unavailable"},404);
 const revision=await profileRevisionV4(member),base=profileValues(member),action=form.get("action");
 if(!["draft","pending"].includes(action)||form.get("revision")!==revision)return json({error:"Profile changed; reopen editor"},409);
 const patch={};
 for(const [k,,max] of profileEditableFields(member)){
 const value=form.get(k);if(typeof value!=="string"||value.length>max)return json({error:"Invalid profile field"},400);
 const normalized=k==="tags"?value.split(",").map(x=>x.trim()).filter(Boolean):value.replace(/\r\n/g,"\n").trim();
 if(!profileFieldValid(k,normalized,max))return json({error:"Invalid profile field: "+k},400);
 const previous=k==="tags"?base[k]:base[k].replace(/\r\n/g,"\n").trim();
 if(JSON.stringify(normalized)!==JSON.stringify(previous))patch[k]=normalized;
 }
 if(validateProfileLinks(profileLinkBase(member))){
 if(form.get("links_edit")!=="yes")return json({error:"Link fields missing; reopen editor"},400);
 const links=readProfileLinks(form);if(links===null)return json({error:"Invalid official links; use unique HTTP(S) URLs and labels"},400);
 if(JSON.stringify(links)!==JSON.stringify(profileLinkBase(member).map(v=>({label:v.label,url:v.url}))))patch.links=links;
 }
 const lookbook=await readLookbookSubmission(member,form);
 if(!lookbook.ok)return json({error:lookbook.error},lookbook.status);
 if(lookbook.patch)patch.lookbook=lookbook.patch;
 const work=await readWorkSubmission(member,form);if(!work.ok)return json({error:work.error},work.status);if(work.patch)patch.workChange=work.patch;
 if(!Object.keys(patch).length)return profilePage(env,session,"変更された項目がありません。",400);
 const id=form.get("request_id")||"",payload=JSON.stringify(patch);
 let result;
 if(id){
 const old=await db.prepare("SELECT patch_json FROM profile_requests WHERE id=? AND account_id=? AND status='draft' AND base_revision=?").bind(id,session.id,revision).first();
 if(!old||await digest(old.patch_json)!==form.get("draft_version"))return json({error:"Draft changed; reopen editor"},409);
 result=await db.prepare("UPDATE profile_requests SET patch_json=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND account_id=? AND status='draft' AND base_revision=? AND patch_json=? AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') RETURNING 1 AS affected").bind(payload,action,id,session.id,revision,old.patch_json,session.id).all();
 }else{
 result=await db.prepare("INSERT INTO profile_requests(id,account_id,base_revision,patch_json,status) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM profile_requests WHERE account_id=? AND status IN ('draft','pending')) AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') RETURNING 1 AS affected").bind(crypto.randomUUID(),session.id,revision,payload,action,session.id,session.id).all();
 }
 if(!oneAffected(result))return json({error:"Request changed; reopen editor"},409);
 return redirect(action==="draft"?"/profile#mx-profile-editor":"/profile#mx-profile-history");
}
// Private submissions: fixed per-account slots, never write to public GitHub.
const AVATAR_SLOTS=[["icon","アイコン"],["avatar1","アバター1"],["avatar2","アバター2"],["avatar3","アバター3"]];
const avatarSlot=s=>AVATAR_SLOTS.some(([k])=>k===s);
// Bounded structural validation, not a full image decoder. Reject animation and metadata containers.
function imageMime(b,maxBytes=524288){
 if(!(b instanceof Uint8Array)||b.length<24||b.length>Math.min(maxBytes,5242880))return "";
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),str=(i,n)=>String.fromCharCode(...b.subarray(i,i+n));
 const dimensions=(w,h)=>Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=2048&&h<=2048&&w*h<=4194304;
 if([137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x)){
 let pos=8,seenHeader=false,seenData=false,seenEnd=false;
 const allowed=new Set(["IHDR","PLTE","IDAT","IEND","tRNS","gAMA","cHRM","sRGB","pHYs","sBIT","bKGD"]);
 while(pos+12<=b.length){
 const n=v.getUint32(pos),type=str(pos+4,4),next=pos+12+n;
 if(next>b.length||!allowed.has(type)||seenEnd)return "";
 if(!seenHeader){if(type!=="IHDR"||n!==13||!dimensions(v.getUint32(pos+8),v.getUint32(pos+12)))return "";seenHeader=true;}
 else if(type==="IHDR")return "";
 if(type==="IDAT"){if(!n)return "";seenData=true;}
 if(type==="IEND"){if(n!==0||!seenData||next!==b.length)return "";seenEnd=true;}
 pos=next;
 }
 return seenHeader&&seenData&&seenEnd&&pos===b.length?"image/png":"";
 }
 if(b[0]===255&&b[1]===216){
 let pos=2,frame=false,scan=false,seenScan=false;
 while(pos<b.length){
 if(scan){
 while(pos<b.length&&b[pos]!==255)pos++;
 if(pos>=b.length)return "";
 const markerStart=pos;while(pos<b.length&&b[pos]===255)pos++;
 if(pos>=b.length)return "";
 const marker=b[pos];
 if(marker===0||(marker>=0xd0&&marker<=0xd7)){pos++;continue}
 pos=markerStart;scan=false;
 }
 if(b[pos++]!==255)return "";
 while(pos<b.length&&b[pos]===255)pos++;
 if(pos>=b.length)return "";
 const marker=b[pos++];
 if(marker===0xd9)return frame&&seenScan&&pos===b.length?"image/jpeg":"";
 if(pos+2>b.length)return "";
 const n=v.getUint16(pos),end=pos+n;
 if(n<2||end>b.length)return "";
 if(marker===0xe0){if(seenScan||n!==16||str(pos+2,5)!=="JFIF\0"||b[pos+14]!==0||b[pos+15]!==0)return "";}
 else if(marker===0xee){if(seenScan||n!==14||str(pos+2,5)!=="Adobe")return "";}
 else if((marker>=0xe0&&marker<=0xef)||marker===0xfe)return "";
 else if(marker===0xc0||marker===0xc2){if(frame||n<8||!dimensions(v.getUint16(pos+5),v.getUint16(pos+3)))return "";frame=true;}
 else if(marker===0xda){if(!frame||n<6||end>=b.length-2)return "";scan=true;seenScan=true;}
 else if(![0xdb,0xc4,0xdd].includes(marker))return "";
 pos=end;
 }
 return "";
 }
 if(str(0,4)==="RIFF"&&str(8,4)==="WEBP"&&v.getUint32(4,true)+8===b.length){
 let pos=12,frame=false,extended=false,canvasW=0,canvasH=0;
 const u24=i=>b[i]+(b[i+1]<<8)+(b[i+2]<<16);
 while(pos+8<=b.length){
 const type=str(pos,4),n=v.getUint32(pos+4,true),i=pos+8,end=i+n;
 if(end+(n%2)>b.length)return "";
 if(type==="VP8X"){
 if(pos!==12||extended||n!==10||(b[i]&~0x10)!==0)return "";
 canvasW=u24(i+4)+1;canvasH=u24(i+7)+1;if(!dimensions(canvasW,canvasH))return "";extended=true;
 }else if(type==="VP8 "){
 if(frame||n<10||(b[i]&1)!==0||b[i+3]!==157||b[i+4]!==1||b[i+5]!==42)return "";
 const w=v.getUint16(i+6,true)&16383,h=v.getUint16(i+8,true)&16383;
 if(!dimensions(w,h)||(extended&&(w!==canvasW||h!==canvasH)))return "";frame=true;
 }else if(type==="VP8L"){
 if(frame||n<5||b[i]!==47)return "";
 const bits=v.getUint32(i+1,true),w=(bits&16383)+1,h=((bits>>>14)&16383)+1;
 if((bits>>>29)!==0||!dimensions(w,h)||(extended&&(w!==canvasW||h!==canvasH)))return "";frame=true;
 }else if(type==="ALPH"){if(!extended||frame||!n)return "";}
 else return "";
 pos=end+(n%2);
 }
 return frame&&pos===b.length?"image/webp":"";
 }
 return "";
}
function publicAvatar(path){
 if(typeof path!=="string"||!/^assets\/images\/talents\/[A-Za-z0-9_-]+\.(png|jpe?g|webp|gif)$/i.test(path))return "";
 return "https://rinseishirasu.github.io/poppoo-official/"+path;
}
async function avatarPage(env,session){
 const db=env.DB;
 const member=(await publishedMembers(env)).find(m=>m.id===session.member_id);
 if(!member)return page("avatars","公開プロフィールが見つかりません。",404,'<a href="/">ダッシュボードに戻る</a>');
 let rows;
 try{rows=(await db.prepare("SELECT slot,id,created_at FROM avatar_requests WHERE account_id=?").bind(session.id).all()).results;}
 catch{return page("avatars","画像管理の初期設定が未完了です。",503,'<a href="/">ダッシュボードに戻る</a>');}
 const gallery=(Array.isArray(member.avatarImages)&&member.avatarImages.length?member.avatarImages:[member.avatarImage]).map(publicAvatar).filter(Boolean);
 const current=[["アイコン",publicAvatar(member.iconImage)],...gallery.map((url,i)=>["アバター"+(i+1),url])].filter(([,url])=>url);
 const published=current.length?current.map(([label,url])=>'<div class="portal-tile"><h3>'+esc(label)+'</h3><img class="avatar-preview" src="'+esc(url)+'" alt="'+esc(label)+'" referrerpolicy="no-referrer"></div>').join(""):"<p>公開画像はありません。</p>";
 const cards=AVATAR_SLOTS.map(([slot,label])=>{
 const row=rows.find(x=>x.slot===slot);
 return '<section class="portal-tile"><h3>'+esc(label)+'</h3>'+(row?'<p>審査待ち・非公開</p><img class="avatar-preview" src="/avatars/image?slot='+slot+'&amp;v='+encodeURIComponent(row.id)+'" alt="提出画像"><form method="post" action="/avatars/withdraw"><input type="hidden" name="slot" value="'+slot+'"><input type="hidden" name="id" value="'+esc(row.id)+'"><button>提出を取り下げる</button></form>':'<p>未提出</p>')+(env.PORTAL_MEDIA_INTAKE_ENABLED==="true"?'<p>新規・差替え申請は新画像管理から行ってください。旧申請は取り下げまたは審査終了まで保持します。</p>':'<form method="post" enctype="multipart/form-data" action="/avatars/upload"><input type="hidden" name="slot" value="'+slot+'"><input type="hidden" name="previous" value="'+esc(row?.id||"")+'"><label>画像を選択（512KiB以下・縦横2048px以内）<input type="file" name="image" accept="image/png,image/jpeg,image/webp" required></label><button>'+(row?"画像を差し替える":"画像を提出する")+'</button></form>')+'</section>';
 }).join("");
 const reviewed=(await db.prepare("SELECT request_id,state,note,updated_at FROM publication_jobs WHERE account_id=? AND kind='avatar' AND state IN ('published','returned') ORDER BY updated_at DESC LIMIT 30").bind(session.id).all()).results;
 const history=reviewed.map(j=>'<article><strong>'+(j.state==="published"?"公開済み":"差し戻し")+'</strong><p><small>'+esc(displayJst(j.updated_at))+'</small></p><pre>'+esc(j.note||"")+'</pre></article>').join("")||"<p>審査履歴はありません。</p>";
 return page("avatars","",200,'<p><a href="/">ダッシュボードに戻る</a></p><div class="portal-hero"><small>AVATAR REQUEST</small><h2>'+esc(member.name)+'</h2><p>アイコンとアバターの提出・確認</p></div><p class="portal-notice">旧申請画像はD1に非公開保存されています。運営が内容を確認し承認した画像のみ公開されます。本人が権利を持つ画像のみ提出してください。位置情報などのメタデータを除去し、静止画に書き出してから提出してください。</p><h2>現在の公開画像</h2><p><a href="/profile">LOOKBOOKの衣装名・説明文を編集する</a></p><div class="portal-grid">' +published+'</div>'+(mediaIntakeEnabled(env)?'<p><a href="/media-center">MEDIA CENTER</a> / <a href="/media">プロフィール画像管理（KV）</a></p>':'')+'<h2>新しい画像の提出</h2><div class="portal-grid">'+cards+'</div><h2>画像の審査履歴</h2>'+history);
}
async function uploadAvatar(env,session,form){
 if(env.PORTAL_MEDIA_INTAKE_ENABLED==="true")return json({error:"Legacy upload disabled; use /media"},409);
 const db=env.DB;
 const slot=form.get("slot"),previous=form.get("previous")||"",file=form.get("image");
 if(!avatarSlot(slot)||typeof previous!=="string"||previous.length>36||!file||typeof file.arrayBuffer!=="function"||file.size<12||file.size>524288)return json({error:"Invalid image or size; maximum 512KiB"},400);
 const data=await file.arrayBuffer(),mime=imageMime(new Uint8Array(data));
 if(!mime||file.type!==mime)return json({error:"Unsupported image structure, metadata or dimensions"},400);
 const member=(await publishedMembers(env)).find(m=>m.id===session.member_id);
 if(!member)return json({error:"Profile unavailable"},404);
 const id=crypto.randomUUID();
 const result=previous?await db.prepare("UPDATE avatar_requests SET id=?,mime=?,image_data=?,created_at=CURRENT_TIMESTAMP WHERE account_id=? AND slot=? AND id=? AND NOT EXISTS(SELECT 1 FROM publication_jobs j WHERE j.request_id=avatar_requests.id AND j.state='processing') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') RETURNING 1 AS affected").bind(id,mime,data,session.id,slot,previous,session.id).all():await db.prepare("INSERT INTO avatar_requests(account_id,slot,id,mime,image_data) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') ON CONFLICT(account_id,slot) DO NOTHING RETURNING 1 AS affected").bind(session.id,slot,id,mime,data,session.id).all();
 if(!oneAffected(result))return json({error:"Submission changed; reopen page"},409);
 return redirect("/avatars");
}
async function privateAvatar(db,session,slot,version){
 if(!avatarSlot(slot)||!safeId(version))return json({error:"Not found"},404);
 const row=await db.prepare("SELECT mime,image_data FROM avatar_requests WHERE account_id=? AND slot=? AND id=?").bind(session.id,slot,version).first();
 if(!row)return json({error:"Not found"},404);
 const data=new Uint8Array(row.image_data);
 if(imageMime(data)!==row.mime)return json({error:"Invalid image"},415);
 return new Response(data,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Cross-Origin-Resource-Policy":"same-origin","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"}});
}
// Optional Discord transport; durable enqueue is committed with the submission.
const notificationLabels={header:"ヘッダー画像",event:"参加イベント（ガチ走り）",message:"個別メッセージ",profile:"プロフィール変更",activity:"活動実績掲載",anniversary:"記念日掲載",icon:"アイコン画像",avatar:"アバター画像",collab:"コラボ配信",pause:"活動休止",resume:"活動再開",leave:"退所",other:"その他の申請"};
const discordWebhookValid=v=>typeof v==="string"&&/^https:\/\/discord\.com\/api\/webhooks\/[0-9]{15,25}\/[A-Za-z0-9_-]{20,200}$/.test(v);
const communicationCenterEnabled=env=>communicationEnabled(env)&&env.PORTAL_COMMUNICATION_CENTER_ENABLED==="true";
const extendedRemindersEnabled=env=>productionReady(env)&&communicationCenterEnabled(env)&&env.PORTAL_EXTENDED_REMINDERS_ENABLED==="true";
const extendedReminderFlags=["staff_notice","manager_meeting","staff_deadline"];
const centerLabels={staff_notice:"運営連絡",manager_meeting:"担当面談の予定接近",staff_deadline:"担当業務の期限接近",global:"運営からのお知らせ",target:"個別連絡",survey:"アンケート",reminder:"未回答アンケート",join:"コラボ参加申請",decision:"コラボ参加結果",cancel:"コラボ募集中止",support_reply:"運営からの相談返信",support_state:"相談案件の状態変更",support_deadline:"活動目標の期限接近",support_resource:"活動支援資料の公開"};
async function communicationEvents(env,id){
 const db=env.DB,events=[];
 const add=(rows,kind,category,path)=>{for(const row of rows.results)events.push({key:kind+":"+row.event_id,kind,category,path,title:row.title,created:row.created,seen:!!row.seen,...(row.request_id?{requestId:row.request_id}:{})});};
 const global=await db.prepare("SELECT n.id||':'||COALESCE(m.revision,0) AS event_id,n.title,n.created_at AS created,r.read_at AS seen FROM portal_notices n LEFT JOIN notice_metadata m ON m.notice_id=n.id LEFT JOIN notice_reads r ON r.notice_id=n.id AND r.account_id=? WHERE "+noticeVisibility+" ORDER BY n.created_at DESC LIMIT 100").bind(id).all();
 add(global,"global","notices","/notices");
 const target=await db.prepare("SELECT n.id||':'||n.revision AS event_id,n.title,n.created_at AS created,r.read_at AS seen FROM targeted_notices n LEFT JOIN targeted_notice_reads r ON r.notice_id=n.id WHERE n.recipient_id=? AND "+targetedVisibility+" ORDER BY n.created_at DESC LIMIT 100").bind(id).all();
 add(target,"target","target","/notices");
 if(surveyEnabled(env)){
 const rows=await db.prepare("SELECT s.id AS event_id,s.title,s.created_at AS created,r.updated_at AS seen FROM communication_surveys s LEFT JOIN communication_survey_answers r ON r.survey_id=s.id AND r.account_id=? WHERE (s.recipient_id IS NULL OR s.recipient_id=?) AND s.state='open' AND (s.deadline IS NULL OR s.deadline>unixepoch()) ORDER BY s.created_at DESC LIMIT 100").bind(id,id).all();
 add(rows,"survey","surveys","/surveys");
 const reminders=await db.prepare("SELECT s.id AS event_id,s.title,s.created_at AS created,NULL AS seen FROM communication_surveys s WHERE (s.recipient_id IS NULL OR s.recipient_id=?) AND s.state='open' AND s.deadline>unixepoch() AND s.deadline<=unixepoch()+86400 AND NOT EXISTS(SELECT 1 FROM communication_survey_answers r WHERE r.survey_id=s.id AND r.account_id=?) ORDER BY s.deadline LIMIT 100").bind(id,id).all();
 add(reminders,"reminder","reminder","/surveys");
 }
 if(collabBoardEnabled(env)){
 const joins=await db.prepare("SELECT p.id||':'||e.account_id||':'||e.notification_version AS event_id,p.title,e.created_at AS created,NULL AS seen FROM communication_collab_posts p JOIN communication_collab_entries e ON e.post_id=p.id JOIN accounts a ON a.id=e.account_id WHERE p.owner_id=? AND p.state='open' AND p.deadline>unixepoch() AND e.state='pending' AND a.status='active' ORDER BY e.created_at DESC LIMIT 100").bind(id).all();
 add(joins,"join","collab","/collab-board");
 const decisions=await db.prepare("SELECT p.id||':'||e.notification_version AS event_id,p.title,e.created_at AS created,NULL AS seen FROM communication_collab_posts p JOIN communication_collab_entries e ON e.post_id=p.id WHERE e.account_id=? AND e.state IN ('accepted','declined') AND p.state<>'cancelled' ORDER BY e.created_at DESC LIMIT 100").bind(id).all();
 add(decisions,"decision","decision","/collab-board");
 const cancelled=await db.prepare("SELECT p.id AS event_id,p.title,p.created_at AS created,NULL AS seen FROM communication_collab_posts p JOIN communication_collab_entries e ON e.post_id=p.id WHERE e.account_id=? AND p.state='cancelled' AND e.state IN ('pending','accepted') ORDER BY p.created_at DESC LIMIT 100").bind(id).all();
 add(cancelled,"cancel","cancel","/collab-board");
 }
 if(memberSupportEnabled(env)){
 const replies=await db.prepare("SELECT m.id AS event_id,r.id AS request_id,r.title,m.created_at AS created,NULL AS seen FROM member_support_request_messages m JOIN member_support_requests r ON r.id=m.request_id JOIN accounts a ON a.id=m.sender_id WHERE r.account_id=? AND m.sender_id<>r.account_id AND m.created_at>=datetime('now','-30 days') ORDER BY m.created_at DESC,m.id DESC LIMIT 30").bind(id).all();
 add(replies,"support_reply","support_reply","/member-support/requests");
 const states=await db.prepare("SELECT id||':'||revision AS event_id,title,updated_at AS created,NULL AS seen FROM member_support_requests WHERE account_id=? AND state IN ('waiting_member','resolved') AND updated_at>=datetime('now','-30 days') ORDER BY updated_at DESC LIMIT 30").bind(id).all();
 add(states,"support_state","support_state","/member-support/requests");
 const deadlines=await db.prepare("SELECT id||':'||deadline AS event_id,title,updated_at AS created,NULL AS seen FROM member_support_goals WHERE account_id=? AND state='active' AND current_value<target_value AND deadline>=? AND deadline<=date(?,'+3 days') ORDER BY deadline LIMIT 30").bind(id,jstDate(),jstDate()).all();
 add(deadlines,"support_deadline","support_deadline","/member-support/goals");
 const resources=await db.prepare("SELECT id||':'||revision AS event_id,title,updated_at AS created,NULL AS seen FROM member_support_resources WHERE state='published' AND updated_at>=datetime('now','-7 days') ORDER BY updated_at DESC LIMIT 30").all();
 add(resources,"support_resource","support_resource","/member-support/resources");
 }
 if(extendedRemindersEnabled(env)){
 if(staffNoticesEnabled(env)){
 const notices=await db.prepare("SELECT n.id AS event_id,n.title,n.created_at AS created,x.acknowledged_at AS seen FROM staff_notice_current_access x JOIN staff_notices n ON n.id=x.notice_id WHERE x.account_id=? AND n.created_at>=datetime('now','-30 days') ORDER BY n.created_at DESC,n.id DESC LIMIT 30").bind(id).all();
 add(notices,"staff_notice","staff_notice","/staff/notices");
 }
 if(meetingOutcomesEnabled(env)){
 const meetings=await db.prepare("SELECT r.id AS event_id,'担当面談の予定を確認してください' AS title,r.created_at AS created,NULL AS seen,x.member_id,x.manager_id,x.slot FROM management_active_assignments x JOIN management_contact_records r ON r.member_id=x.member_id AND r.manager_id=x.manager_id AND r.slot=x.slot AND r.assignment_revision=x.revision LEFT JOIN management_meeting_outcomes o ON o.record_id=r.id WHERE ? IN (x.member_id,x.manager_id) AND r.kind='meeting' AND o.record_id IS NULL AND r.meeting_at>? AND r.meeting_at<=? ORDER BY r.meeting_at,r.id LIMIT 30").bind(id,jstMinute(),new Date(Date.now()+33*3600000).toISOString().slice(0,16)).all();
 for(const r of meetings.results)events.push({key:"manager_meeting:"+r.event_id,kind:"manager_meeting",category:"manager_meeting",path:managementContactUrl(r.member_id,r.manager_id,r.slot),title:r.title,created:r.created,seen:false});
 }
 if(workEnabled(env)){
 const work=await db.prepare("SELECT w.id||':'||w.due_date AS event_id,'担当業務の期限を確認してください' AS title,w.updated_at AS created,NULL AS seen,w.department_id,w.kind FROM department_work_items w WHERE w.assignee_id=? AND w.state NOT IN ('done','cancelled','closed','declined') AND w.due_date BETWEEN ? AND date(?,'+3 days') AND EXISTS(SELECT 1 FROM department_work_access x WHERE x.account_id=? AND x.department_id=w.department_id AND x.kind=w.kind) ORDER BY w.due_date,w.id LIMIT 30").bind(id,jstDate(),jstDate(),id).all();
 for(const r of work.results)events.push({key:"staff_deadline:"+r.event_id,kind:"staff_deadline",category:"staff_deadline",path:workPath(r.department_id,r.kind),title:r.title,created:r.created,seen:false});
 }
 }
 const seen=new Set();
 for(let i=0;i<events.length;i+=80){
 const keys=events.slice(i,i+80).map(e=>e.key);
 const rows=await db.prepare("SELECT event_key FROM member_communication_seen WHERE account_id=? AND event_key IN ("+keys.map(()=>"?").join(",")+")").bind(id,...keys).all();
 for(const r of rows.results)seen.add(r.event_key);
 }
 return events.map(e=>({...e,seen:e.seen||seen.has(e.key)})).sort((a,b)=>String(b.created).localeCompare(String(a.created))||a.key.localeCompare(b.key));
}
async function importantNoticeCounts(db,id){
 const global=await overviewCount(db,"SELECT COUNT(*) AS n FROM portal_notices n JOIN notice_metadata m ON m.notice_id=n.id WHERE "+noticeVisibility+" AND m.priority IN ('important','urgent') AND NOT EXISTS(SELECT 1 FROM notice_reads r WHERE r.notice_id=n.id AND r.account_id=?)",[id]);
 const target=await overviewCount(db,"SELECT COUNT(*) AS n FROM targeted_notices n WHERE n.recipient_id=? AND "+targetedVisibility+" AND n.priority IN ('important','urgent') AND NOT EXISTS(SELECT 1 FROM targeted_notice_reads r WHERE r.notice_id=n.id)",[id]);
 return global===null||target===null?null:global+target;
}
async function memberPrioritySummary(env,session,messageUnread=null,unread=null){
 const db=env.DB,tiles=[];
 if(communicationEnabled(env))tiles.push(["重要・緊急の未読連絡",await importantNoticeCounts(db,session.id),"/notices"]);
 tiles.push(["未読の個別メッセージ",messageUnread,"/messages"],["未読のお知らせ",unread,"/notices"]);
 tiles.push(["差し戻された申請",await overviewCount(db,"SELECT COUNT(*) AS n FROM member_applications WHERE account_id=? AND status='returned'",[session.id]),"/applications?status=returned#application-history"]);
 tiles.push(["差し戻されたプロフィール",await overviewCount(db,"SELECT COUNT(*) AS n FROM profile_requests WHERE account_id=? AND status='returned'",[session.id]),"/profile#mx-profile-history"]);
 tiles.push(["差し戻された参加イベント",await overviewCount(db,"SELECT COUNT(*) AS n FROM participation_events WHERE account_id=? AND state='returned'",[session.id]),"/member/requests"]);
 tiles.push(["終了済みイベントの結果登録・確認",await overviewCount(db,"SELECT COUNT(*) AS n FROM participation_events WHERE account_id=? AND state NOT IN ('cancelled','publishing') AND julianday(json_extract(payload,'$.end'))<=julianday('now') AND COALESCE(json_extract(payload,'$.result'),'')=''",[session.id]),"/events?history=1"]);
 if(memberSupportEnabled(env))tiles.push(["3日以内に期限を迎える未達成目標",await overviewCount(db,"SELECT COUNT(*) AS n FROM member_support_goals WHERE account_id=? AND state='active' AND current_value<target_value AND deadline BETWEEN ? AND date(?,'+3 days')",[session.id,jstDate(),jstDate()]),"/member-support/goals"]);
 if(officialProjectsEnabled(env))tiles.push(["参加審査待ちの公式企画",await overviewCount(db,"SELECT COUNT(*) AS n FROM official_project_entries e JOIN official_projects p ON p.id=e.project_id WHERE e.account_id=? AND e.state='pending' AND p.state<>'cancelled'",[session.id]),"/projects"]);
 const visible=tiles.filter(([,n])=>n===null||Number(n)>0);
 return '<section class="portal-section" id="mx-priority"><h2>確認が必要な項目</h2>'+(visible.length?'<div class="mx-priority-list">'+visible.map(([label,n,path])=>'<a href="'+esc(path)+'"><span>'+esc(label)+'</span><strong>'+esc(n===null?"取得不可":n+"件")+'</strong><span aria-hidden="true">›</span></a>').join("")+'</div>':'<p class="portal-notice">現在、確認が必要な項目はありません。</p>')+'</section>';
}
export function mxNotificationDestination(e){
 const id=String(e.key||"").split(":")[1];
 if(e.kind==="support_reply"&&safeId(e.requestId))return "/member-support/requests?id="+encodeURIComponent(e.requestId);
 if(!safeId(id))return e.path;
 switch(e.kind){
 case "global":case "target":return "/notices?focus="+encodeURIComponent(id)+"&kind="+e.kind+"#mx-notice-"+e.kind+"-"+id;
 case "survey":case "reminder":return "/surveys?focus="+id+"#mx-survey-"+id;
 case "join":return "/collab-board?view=mine&focus="+id+"#mx-collab-"+id;
 case "decision":case "cancel":return "/collab-board?view=joined&focus="+id+"#mx-collab-"+id;
 case "support_state":return "/member-support/requests?id="+encodeURIComponent(id);
 case "support_deadline":return "/member-support/goals?focus="+id+"#mx-goal-"+id;
 case "support_resource":return "/member-support/resources?focus="+id+"#mx-resource-"+id;
 default:return e.path;
 }
}
async function communicationCenterPage(env,session,params=new URLSearchParams()){
 const mode=params.get("view")??"all",kind=params.get("kind")??"all",raw=params.get("offset")??"0";
 if(!["all","unread","seen"].includes(mode)||!(kind==="all"||Object.hasOwn(centerLabels,kind))||!/^\d{1,6}$/.test(raw)||Number(raw)>100000||["view","kind","offset"].some(k=>params.getAll(k).length>1))return json({error:"Invalid filter"},400);
 const offset=Number(raw);
 const events=await communicationEvents(env,session.id);
 const filtered=events.filter(e=>(kind==="all"||e.kind===kind)&&(mode==="all"||(mode==="seen"?e.seen:!e.seen)));
 const items=filtered.slice(offset,offset+40).map(e=>'<article><strong>'+esc(centerLabels[e.kind])+'</strong> <span class="portal-tag">'+(e.seen?"確認済み":"未確認")+'</span><p>'+esc(e.title)+'</p><p><a href="'+esc(mxNotificationDestination(e))+'">内容を確認</a></p>'+(!e.seen?'<form method="post" action="/communication-center/read">'+hInput("key",e.key)+'<button>確認済みにする</button></form>':"")+'</article>').join("");
 const critical=await importantNoticeCounts(env.DB,session.id),base="/communication-center?view="+mode+"&kind="+kind;
 const select=(name,labels,value)=>'<select name="'+name+'">'+Object.entries(labels).map(([k,v])=>'<option value="'+esc(k)+'"'+(value===k?" selected":"")+'>'+esc(v)+'</option>').join("")+'</select>';
 const pager=(offset?'<a href="'+esc(base+"&offset="+Math.max(0,offset-40))+'">前の40件</a> ':"")+(filtered.length>offset+40?'<a href="'+esc(base+"&offset="+(offset+40))+'">次の40件</a>':"");
 return page("notices","",200,memberBack+'<div class="portal-hero"><small>COMMUNICATION CENTER</small><h2>通知センター</h2><p>最新の対象通知から集計しています。</p></div><div class="portal-metrics"><a class="portal-metric" href="/communication-center?view=unread"><small>未確認通知</small><strong>'+events.filter(e=>!e.seen).length+'件</strong></a><a class="portal-metric" href="/notices"><small>重要・緊急の未読連絡</small><strong>'+esc(critical===null?"取得不可":critical+"件")+'</strong></a></div><p>通知の確認済み操作と、お知らせ本文の既読操作は別です。重要連絡は本文を開いて既読にしてください。</p><form method="get" action="/communication-center"><label>表示状態'+select("view",{unread:"未確認",seen:"確認済み",all:"すべて"},mode)+'</label><label>通知の種類'+select("kind",{all:"すべて",...centerLabels},kind)+'</label><button>絞り込む</button></form><p><a href="/account/discord">個人Discord通知設定（有効時）</a></p>'+ (items||"<p>該当する通知はありません。</p>")+'<p>'+pager+'</p>');
}
async function markCommunicationSeen(env,session,form){
 const key=form.get("key");
 if(typeof key!=="string"||key.length>200||!(await communicationEvents(env,session.id)).some(e=>e.key===key))return json({error:"Notification unavailable"},409);
 await env.DB.prepare("INSERT OR IGNORE INTO member_communication_seen(account_id,event_key) SELECT ?,? WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active')").bind(session.id,key,session.id).run();
 return redirect("/communication-center");
}
const sharedCommunicationEnabled=env=>communicationEnabled(env)&&env.PORTAL_COMMUNICATION_SHARED_DISCORD_ENABLED==="true"&&notificationEnabled(env);
async function sharedCommunicationEvents(env){
 const db=env.DB,items=[];
 const add=(rows,kind,path)=>{for(const r of rows.results)items.push({key:kind+":"+r.event_id,kind,path});};
 add(await db.prepare("SELECT n.id||':'||m.revision AS event_id FROM portal_notices n JOIN notice_metadata m ON m.notice_id=n.id WHERE "+noticeVisibility+" ORDER BY n.created_at DESC LIMIT 100").all(),"global","/notices");
 if(surveyEnabled(env))add(await db.prepare("SELECT id AS event_id FROM communication_surveys WHERE recipient_id IS NULL AND state='open' AND (deadline IS NULL OR deadline>unixepoch()) ORDER BY created_at DESC LIMIT 100").all(),"survey","/surveys");
 if(collabBoardEnabled(env))add(await db.prepare("SELECT p.id AS event_id FROM communication_collab_posts p JOIN accounts a ON a.id=p.owner_id WHERE p.state='open' AND p.deadline>unixepoch() AND a.role='member' AND a.status='active' ORDER BY p.created_at DESC LIMIT 100").all(),"board","/collab-board");
 return items;
}
async function deliverSharedCommunication(env){
 if(!sharedCommunicationEnabled(env))return;
 const db=env.DB,labels={global:"全体向けのお知らせ",survey:"全員対象のアンケート",board:"コラボ募集"};
 await db.prepare("UPDATE communication_shared_deliveries SET state='uncertain',updated_at=CURRENT_TIMESTAMP WHERE state='sending' AND claimed_at<?").bind(now()-120).run();
 let budget=3;
 for(const e of await sharedCommunicationEvents(env)){
 if(budget<=0)break;
 const claim=await db.prepare("INSERT INTO communication_shared_deliveries(event_key,state,claimed_at) VALUES(?,'sending',?) ON CONFLICT(event_key) DO NOTHING RETURNING 1 AS affected").bind(e.key,now()).all();
 if(!oneAffected(claim))continue;
 budget--;
 let state="uncertain";
 try{
 if(!(await sharedCommunicationEvents(env)).some(x=>x.key===e.key))state="failed";
 else{
 const res=await fetch(env.DISCORD_WEBHOOK_URL+"?wait=true",{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:"POPPŌ MEMBER PORTAL",content:labels[e.kind]+"があります。メンバーポータルでご確認ください。",allowed_mentions:{parse:[]}}),signal:AbortSignal.timeout(8000)});
 state=res.ok?"sent":res.status>=400&&res.status<500?"failed":"uncertain";
 }
 }catch{}
 await db.prepare("UPDATE communication_shared_deliveries SET state=?,updated_at=CURRENT_TIMESTAMP WHERE event_key=? AND state='sending'").bind(state,e.key).run();
 }
}
async function deliverMemberCommunication(env){
 if(!communicationCenterEnabled(env)||!personalDiscordReady(env)||!productionReady(env))return;
 const db=env.DB;
 await db.prepare("UPDATE member_communication_deliveries SET state='uncertain',updated_at=CURRENT_TIMESTAMP WHERE state='sending' AND claimed_at<?").bind(now()-120).run();
 const accounts=(await db.prepare("SELECT p.account_id FROM member_discord_preferences p JOIN accounts a ON a.id=p.account_id WHERE p.enabled=1 AND a.role='member' AND a.status='active' ORDER BY COALESCE((SELECT MAX(d.claimed_at) FROM member_communication_deliveries d WHERE d.account_id=p.account_id),0),p.account_id").all()).results;
 let budget=5;
 for(const a of accounts){
 if(budget<=0)break;
 const row=await db.prepare("SELECT p.* FROM member_discord_preferences p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=? AND p.enabled=1 AND a.role='member' AND a.status='active'").bind(a.account_id).first();
 if(!row)continue;
 const events=(await communicationEvents(env,a.account_id)).filter(e=>!e.seen&&row[e.category]);
 const delivered=new Set();
 for(let i=0;i<events.length;i+=80){
 const keys=events.slice(i,i+80).map(e=>e.key);
 const receipts=await db.prepare("SELECT event_key FROM member_communication_deliveries WHERE account_id=? AND event_key IN ("+keys.map(()=>"?").join(",")+")").bind(a.account_id,...keys).all();
 for(const r of receipts.results)delivered.add(r.event_key);
 }
 for(const e of events){
 if(budget<=0)break;
 if(delivered.has(e.key))continue;
 const claim=await db.prepare("INSERT INTO member_communication_deliveries(account_id,event_key,preference_revision,state,claimed_at) SELECT ?,?,?,'sending',? WHERE EXISTS(SELECT 1 FROM member_discord_preferences p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=? AND p.enabled=1 AND p.revision=? AND p.generation=? AND a.role='member' AND a.status='active') ON CONFLICT(account_id,event_key) DO NOTHING RETURNING 1 AS affected").bind(a.account_id,e.key,row.revision,now(),a.account_id,row.revision,row.generation).all();
 if(!oneAffected(claim))continue;
 budget--;
 let state="uncertain";
 try{
 const current=await db.prepare("SELECT p.* FROM member_discord_preferences p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=? AND p.revision=? AND p.generation=? AND p.enabled=1 AND a.role='member' AND a.status='active'").bind(a.account_id,row.revision,row.generation).first();
 const eligible=current&&current[e.category]&&(await communicationEvents(env,a.account_id)).some(x=>x.key===e.key&&!x.seen);
 if(!eligible)state="failed";
 else{
 const webhook=await decryptMemberWebhook(env,a.account_id,current);
 const res=await fetch(webhook+"?wait=true",{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:"POPPŌ MEMBER PORTAL",content:centerLabels[e.kind]+"があります。メンバーポータルでご確認ください。",allowed_mentions:{parse:[]}}),signal:AbortSignal.timeout(8000)});
 state=res.ok?"sent":res.status>=400&&res.status<500?"failed":"uncertain";
 }
 }catch{}
 await db.prepare("UPDATE member_communication_deliveries SET state=?,updated_at=CURRENT_TIMESTAMP WHERE account_id=? AND event_key=? AND state='sending' AND preference_revision=?").bind(state,a.account_id,e.key,row.revision).run();
 break;
 }
 }
}
const personalDiscordConfigured=env=>communicationEnabled(env)&&env.PORTAL_MEMBER_DISCORD_ENABLED==="true";
const personalDiscordKeyReady=env=>typeof env.MEMBER_DISCORD_ENCRYPTION_KEY==="string"&&/^[a-f0-9]{64}$/i.test(env.MEMBER_DISCORD_ENCRYPTION_KEY);
const personalDiscordReady=env=>personalDiscordConfigured(env)&&personalDiscordKeyReady(env)&&memberModeEnabled(env);
const discordBytes=v=>Uint8Array.from(v.match(/../g)||[],x=>parseInt(x,16));
const discordHex=v=>Array.from(new Uint8Array(v),x=>x.toString(16).padStart(2,"0")).join("");
async function personalDiscordKey(env){return crypto.subtle.importKey("raw",discordBytes(env.MEMBER_DISCORD_ENCRYPTION_KEY),"AES-GCM",false,["encrypt","decrypt"]);}
async function encryptMemberWebhook(env,id,url){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode("member-discord-v1:"+id)},await personalDiscordKey(env),encoder.encode(url));
 return {cipher:discordHex(cipher),iv:discordHex(iv)};
}
async function decryptMemberWebhook(env,id,row){
 const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:discordBytes(row.webhook_iv),additionalData:encoder.encode("member-discord-v1:"+id)},await personalDiscordKey(env),discordBytes(row.webhook_ciphertext));
 const url=new TextDecoder().decode(clear);if(!discordWebhookValid(url))throw Error("Invalid stored webhook");return url;
}
const personalNotificationGroups=[
 {label:"基本設定",items:[["enabled","Discord通知を利用する",0]]},
 {label:"お知らせ・アンケート",items:[["notices","運営からのお知らせ",1],["target","個別連絡",1],["surveys","新着アンケート",1],["reminder","未回答アンケート",1]]},
 {label:"コラボ関連",items:[["collab","コラボ参加申請",1],["decision","コラボ参加結果",1],["cancel","コラボ募集中止",1]]},
 {label:"活動支援通知（任意）",enabled:env=>memberSupportEnabled(env),items:[["support_reply","運営からの返信",0],["support_state","相談案件の状態変更",0],["support_deadline","活動目標の期限接近",0],["support_resource","活動支援資料の公開",0]]},
 {label:"運営・面談通知（任意）",enabled:env=>extendedRemindersEnabled(env),items:[["staff_notice","対象の運営連絡",0],["manager_meeting","24時間以内の担当面談",0],["staff_deadline","3日以内の担当業務期限",0]]}
];
async function memberDiscordPage(env,session,message="",status=200){
 const row=await env.DB.prepare("SELECT notices,surveys,collab,target,reminder,decision,cancel,enabled,revision"+(memberSupportEnabled(env)?",support_reply,support_state,support_deadline,support_resource":"")+(extendedRemindersEnabled(env)?","+extendedReminderFlags.join(","):"")+" FROM member_discord_preferences WHERE account_id=?").bind(session.id).first();
 const check=(name,label,value)=>'<label><input type="checkbox" name="'+name+'" value="1"'+(value?" checked":"")+'>'+label+'</label>';
 const groups=personalNotificationGroups.filter(g=>!g.enabled||g.enabled(env));
 const fields=groups.map(g=>'<fieldset><legend>'+esc(g.label)+'</legend>'+g.items.map(([name,label,fallback])=>check(name,esc(label),row?.[name]??fallback)).join("")+'</fieldset>').join("");
 const deliveryState=!row?"未登録":!row.enabled?"登録済み・停止中":!personalDiscordReady(env)?"登録済み・システム停止中":!communicationCenterEnabled(env)?"登録済み・通知センター停止中":"登録済み・自動通知有効";
 const save='<form method="post" action="/account/discord/save">'+hInput("revision",row?.revision??0)+'<label>Discord Webhook URL<input type="password" name="webhook" autocomplete="off" maxlength="300" '+(!row?"required":"")+'></label><p>'+ (row?"登録済みです。URLを変更しない場合は空欄にしてください。":"ご自身が管理する非公開チャンネルのWebhookを登録してください。")+'</p>'+fields+check("confirm","自分が管理する送信先であることを確認しました",false)+'<button>設定を保存</button></form>';
 const history=communicationCenterEnabled(env)?(await env.DB.prepare("SELECT event_key,state,updated_at FROM member_communication_deliveries WHERE account_id=? ORDER BY updated_at DESC,event_key LIMIT 30").bind(session.id).all()).results:[];
 const states={sending:"送信中",sent:"送信済み",failed:"送信失敗・取り消し",uncertain:"結果不明"};
 const historyHtml=communicationCenterEnabled(env)?'<h2>個人通知履歴（最新30件）</h2>'+history.map(h=>'<p>'+esc(centerLabels[h.event_key.split(":")[0]]||"通知")+' / '+esc(states[h.state]||h.state)+' / '+esc(displayJst(h.updated_at))+'</p>').join(""):"";
 const remove=row?'<form method="post" action="/account/discord/delete">'+hInput("revision",row.revision)+check("confirm","登録解除を確認しました",false)+'<button>登録解除</button></form>':"";
 const test=row&&row.enabled&&productionReady(env)?'<form method="post" action="/account/discord/test">'+hInput("revision",row.revision)+'<button>テスト通知を送信</button></form>':"";
 return page("account",message,status,memberBack+'<h2>個人Discord通知設定</h2><p class="portal-notice">個人通知：'+esc(deliveryState)+'</p><p>ポータル内の通知はDiscord通知の設定と独立しています。Discordを停止しても重要連絡はポータルで確認してください。</p><p>Webhookは秘密情報です。通知には個別連絡や回答の本文を含めません。共有チャンネルへの登録は避けてください。</p>'+(personalDiscordReady(env)?save+test:"<p>現在、通知設定の登録・送信は利用できません。</p>")+remove+historyHtml,"member");
}
async function mutateMemberDiscord(env,session,form,path){
 const db=env.DB,id=session.id,revision=Number(form.get("revision"));
 if(form.getAll("revision").length!==1||!/^\d{1,9}$/.test(form.get("revision")||""))return json({error:"Invalid revision"},400);
 if(!personalDiscordConfigured(env)||!memberModeEnabled(env)||!Number.isSafeInteger(revision)||revision<0)return json({error:"Unavailable"},403);
 const active="EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active')";
 if(path==="/account/discord/delete"){
  if(form.get("confirm")!=="1"||revision<1)return json({error:"Confirmation required"},400);
  const result=await db.prepare("DELETE FROM member_discord_preferences WHERE account_id=? AND revision=? AND "+active+" RETURNING 1 AS affected").bind(id,revision,id).all();
  return oneAffected(result)?redirect("/account/discord"):json({error:"Settings changed"},409);
 }
 if(!personalDiscordReady(env))return json({error:"Unavailable"},503);
 if(path==="/account/discord/test"){
  if(!productionReady(env))return json({error:"Test delivery unavailable"},403);
  if(!await limit(db,"personal-discord-test:"+id,3))return json({error:"Too many attempts"},429);
  const row=await db.prepare("SELECT p.* FROM member_discord_preferences p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=? AND p.revision=? AND p.enabled=1 AND a.role='member' AND a.status='active'").bind(id,revision).first();
  if(!row)return json({error:"Settings unavailable"},409);
  let ok=false;try{const webhook=await decryptMemberWebhook(env,id,row);
   const res=await fetch(webhook+"?wait=true",{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:"POPPŌ MEMBER PORTAL",content:"ぽっぽー個人通知の接続テストです。",allowed_mentions:{parse:[]}}),signal:AbortSignal.timeout(8000)});ok=res.ok;
  }catch{}
  return await memberDiscordPage(env,session,ok?"テスト通知を送信しました。":"テスト通知を確認できませんでした。WebhookとDiscordをご確認ください。",ok?200:502);
 }
 if(path!=="/account/discord/save")return json({error:"Not found"},404);
 const webhook=form.get("webhook"),flags=personalNotificationGroups.filter(g=>!g.enabled||g.enabled(env)).flatMap(g=>g.items.map(x=>x[0]));
 if(["webhook","confirm"].some(k=>form.getAll(k).length!==1)||flags.some(k=>form.getAll(k).length>1))return json({error:"Duplicate settings fields"},400);
 if(typeof webhook!=="string"||webhook.length>300||form.get("confirm")!=="1"||flags.some(k=>![null,"1"].includes(form.get(k)))||(webhook&&!discordWebhookValid(webhook))||(!webhook&&!revision))return json({error:"Invalid settings"},400);
 const values=flags.map(k=>form.get(k)==="1"?1:0),columns=flags.join(","),assignments=flags.map(k=>k+"=?").join(","),placeholders=flags.map(()=>"?").join(",");
 let result;
 if(webhook){
  const enc=await encryptMemberWebhook(env,id,webhook);
  if(!revision)result=await db.prepare("INSERT INTO member_discord_preferences(account_id,webhook_ciphertext,webhook_iv,"+columns+",generation) SELECT ?,?,?,"+placeholders+",? WHERE "+active+" ON CONFLICT(account_id) DO NOTHING RETURNING 1 AS affected").bind(id,enc.cipher,enc.iv,...values,crypto.randomUUID(),id).all();
  else result=await db.prepare("UPDATE member_discord_preferences SET webhook_ciphertext=?,webhook_iv=?,"+assignments+",revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE account_id=? AND revision=? AND "+active+" RETURNING 1 AS affected").bind(enc.cipher,enc.iv,...values,id,revision,id).all();
 }else result=await db.prepare("UPDATE member_discord_preferences SET "+assignments+",revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE account_id=? AND revision=? AND "+active+" RETURNING 1 AS affected").bind(...values,id,revision,id).all();
 if(!oneAffected(result))return json({error:"Settings changed"},409);
 return redirect("/account/discord");
}
const notificationEnabled=env=>env.PORTAL_DISCORD_ENABLED==="true"&&discordWebhookValid(env.DISCORD_WEBHOOK_URL)&&productionReady(env);
const notificationLink=k=>"https://poppoo-member-portal.rinsei-shirasu.workers.dev/admin/"+(k==="event"?"events":k==="message"?"messages":["profile","activity","anniversary","icon","avatar"].includes(k)?"reviews":"operations");
function notificationPayload(row){
 return {username:"ぽっぽー運営システム",allowed_mentions:{parse:[]},embeds:[{title:row.kind==="message"?"新着個別メッセージが届きました":"新しい審査依頼が届きました",color:5793266,fields:[{name:row.kind==="message"?"通知区分":"申請区分",value:notificationLabels[row.kind]||"申請"},{name:"公開メンバーID",value:/^[A-Za-z0-9_-]{1,100}$/.test(row.member_id)?row.member_id:"確認してください"},{name:row.kind==="message"?"受信日時":"申請日時",value:displayJst(row.created_at)}],description:"[運営管理画面で確認する]("+(row.mediaRequest?"https://poppoo-member-portal.rinsei-shirasu.workers.dev/admin/media":notificationLink(row.kind))+")",footer:{text:"POPPŌ MEMBER PORTAL / "+row.id}}]};
}
async function deliverNotifications(env,onlyId="",queue=""){
 if(!notificationEnabled(env))return;
 await Promise.all((queue?[queue]:["review","message"]).map(k=>deliverNotificationQueue(env,onlyId,k)));
}
async function deliverNotificationQueue(env,onlyId,queue){
 const table=queue==="message"?"message_notifications":"review_notifications",kind=queue==="message"?"'message' AS kind":"kind";
 const db=env.DB;
 await db.prepare("UPDATE "+table+" SET state='uncertain',last_result='delivery-unknown',updated_at=CURRENT_TIMESTAMP WHERE state='sending' AND claimed_at<?").bind(now()-120).run();
 const rows=(await db.prepare("SELECT id FROM "+table+" WHERE state='pending' AND (?='' OR id=?) ORDER BY created_at,id LIMIT 3").bind(onlyId,onlyId).all()).results;
 for(const item of rows){
 const claim=crypto.randomUUID();
 const row=await db.prepare("UPDATE "+table+" SET state='sending',claim_id=?,claimed_at=?,attempts=attempts+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='pending' RETURNING id,"+kind+",member_id,created_at").bind(claim,now(),item.id).first();
 if(!row)continue;
 if(queue==="review"&&["icon","avatar"].includes(row.kind)&&env.PORTAL_MEDIA_INTAKE_ENABLED==="true"){try{const media=await db.prepare("SELECT id,kind FROM media_requests WHERE id=? AND kind IN ('icon','header','lookbook')").bind(row.id).first();if(media){row.mediaRequest=true;if(media.kind==="header")row.kind="header";}}catch{}}
 if(queue==="review"&&row.kind==="other"){const linked=await db.prepare("SELECT id FROM event_notification_ids WHERE id=?").bind(row.id).first();if(linked)row.kind="event";}
 let state="uncertain",result="transport";
 try{
 const res=await fetch(env.DISCORD_WEBHOOK_URL+"?wait=true",{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json"},body:JSON.stringify(notificationPayload(row)),signal:AbortSignal.timeout(8000)});
 if(res.ok){state="sent";result="ok";}
 else if(res.status>=400&&res.status<500){state="failed";result="http-"+res.status;}
 else{state="uncertain";result="http-"+res.status;}
 }catch{}
 await db.prepare("UPDATE "+table+" SET state=?,last_result=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='sending' AND claim_id=?").bind(state,result,item.id,claim).run();
 }
}
async function notificationDashboard(db){
 try{
 const counts=await Promise.all([
 db.prepare("SELECT COUNT(*) AS n FROM profile_requests WHERE status='pending'").first(),
 db.prepare("SELECT COUNT(*) AS n FROM avatar_requests").first(),
 db.prepare("SELECT COUNT(*) AS n FROM member_applications WHERE status='pending' AND kind='other' AND (instr(body,'[POPPŌ コラボ配信申請 v1]'||char(10))=1 OR instr(body,'[POPPŌ コラボ配信申請 v2]'||char(10))=1)").first(),
 db.prepare("SELECT COUNT(*) AS n FROM member_applications WHERE status='pending'").first()
 ]);
 const [p,a,c,t]=counts.map(x=>Number(x?.n||0)),labels=["プロフィール・活動記録","画像審査","コラボ配信","その他の申請"];
 return '<h2>未審査・未処理件数</h2><div class="portal-metrics">'+[p,a,c,Math.max(0,t-c)].map((n,i)=>'<a class="portal-tile" href="/admin/'+(i<2?"reviews":"operations")+'"><small>'+labels[i]+'</small><h3>'+n+' 件</h3></a>').join("")+'</div><p><a href="/admin/notifications">Discord通知履歴・再送</a></p>';
 }catch{return '<p>未審査件数を取得できません。</p><p><a href="/admin/notifications">Discord通知履歴</a></p>';}
}
function notificationChannelOverview(env){
 const state=(configured,ready,secret=true)=>!configured?"停止中":!secret?"未設定・設定不備":ready?"有効":"システム停止中";
 const rows=[
 ["運営向けDiscord（審査・連絡）",state(env.PORTAL_DISCORD_ENABLED==="true",notificationEnabled(env),discordWebhookValid(env.DISCORD_WEBHOOK_URL)),"既存の運営通知キュー"],
 ["全体向けDiscord",state(env.PORTAL_COMMUNICATION_SHARED_DISCORD_ENABLED==="true",sharedCommunicationEnabled(env),discordWebhookValid(env.DISCORD_WEBHOOK_URL)),"全員対象のお知らせ・アンケート・コラボ募集"],
 ["ポータル内通知センター",state(env.PORTAL_COMMUNICATION_CENTER_ENABLED==="true",communicationCenterEnabled(env)&&memberModeEnabled(env)),"対象メンバーのポータル内通知"],
 ["個人Discord通知",state(env.PORTAL_MEMBER_DISCORD_ENABLED==="true",personalDiscordReady(env)&&communicationCenterEnabled(env),personalDiscordKeyReady(env)),"本人が登録・選択した通知のみ"]
 ];
 return '<section><h2>通知設定・配信経路</h2><p>設定状況の確認専用です。Webhook URL・暗号化キーは表示しません。運営・全体の通知フラグはWorkers設定、個人の通知項目は本人のアカウント設定で変更します。</p>'+rows.map(([label,status,detail])=>'<article><strong>'+esc(label)+'</strong><p>'+esc(status)+' / '+esc(detail)+'</p></article>').join("")+'</section>';
}
async function notificationPage(env){
 const rows=(await env.DB.prepare("SELECT id,CASE WHEN EXISTS(SELECT 1 FROM event_notification_ids e WHERE e.id=review_notifications.id) THEN 'event' ELSE kind END AS kind,member_id,state,attempts,last_result,created_at,updated_at,claimed_at FROM review_notifications UNION ALL SELECT id,'message' AS kind,member_id,state,attempts,last_result,created_at,updated_at,claimed_at FROM message_notifications ORDER BY created_at DESC,id DESC LIMIT 100").all()).results;
 const labels={pending:"送信待ち",sending:"送信中",sent:"送信済み",failed:"送信失敗",uncertain:"送信結果不明"};
 const active=notificationEnabled(env);
 return page("notificationLog","",200,adminBack+notificationChannelOverview(env)+'<p class="portal-notice">'+(active?"Discord通知：有効":"Discord通知：停止中または未設定")+'</p><p>申請本文・メッセージ本文・画像・メールアドレスは通知しません。送信結果不明の場合は、Discordを確認してから再送してください。</p>'+rows.map(r=>'<article><strong>'+esc(notificationLabels[r.kind]||r.kind)+' / '+esc(labels[r.state]||r.state)+'</strong><p>'+esc(r.member_id)+' / 試行 '+esc(r.attempts)+' 回</p><small>'+esc(displayJst(r.created_at))+' / '+esc(r.last_result)+'</small>'+(active&&(["pending","failed","uncertain"].includes(r.state)||r.state==="sending"&&r.claimed_at<now()-120)?'<form method="post" action="/admin/notification-retry">'+hInput("id",r.id)+hInput("queue",r.kind==="message"?"message":"review")+'<label><input type="checkbox" name="confirm" value="yes" required>Discordの受信状況を確認しました</label><button>送信・再送</button></form>':"")+'</article>').join("")+(rows.length?"":"<p>通知履歴はありません。</p>"));
}
async function retryNotification(env,session,form){
 const id=form.get("id"),queue=form.get("queue")||"review";if(!["review","message"].includes(queue)||!notificationEnabled(env)||!(safeId(id)||queue==="review"&&/^[a-f0-9-]{36}-[1-9][0-9]{0,8}$/.test(id)&&safeId(id.slice(0,36)))||form.get("confirm")!=="yes")return json({error:"Retry unavailable"},403);
 const result=await env.DB.prepare("UPDATE "+(queue==="message"?"message_notifications":"review_notifications")+" SET state='pending',last_result='',claim_id=NULL,claimed_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND (state IN ('pending','failed','uncertain') OR (state='sending' AND claimed_at<?)) AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected").bind(id,now()-120,session.id).all();
 if(!oneAffected(result))return json({error:"Notification unavailable"},409);
 try{await deliverNotifications(env,id,queue)}catch{}
 return redirect("/admin/notifications");
}

// Private D1 inbox; administrator read status is shared across operations.
const messagePath=(role,id="")=>role==="admin"?"/admin/messages"+(id?"?member="+encodeURIComponent(id):""):"/messages";
const messageRecipientRole=role=>role==="admin"?"member":"admin";
const messageBody=form=>{const body=getText(form,"body",2000,true);return body!==null&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(body)?body:null;};
async function unreadMessages(db,session){
 const q=session.role==="admin"?"SELECT COUNT(*) AS n FROM direct_messages WHERE sender_role='member' AND read_at IS NULL":"SELECT COUNT(*) AS n FROM direct_messages WHERE member_account_id=? AND sender_role='admin' AND read_at IS NULL";
 const stmt=db.prepare(q);return Number((await (session.role==="admin"?stmt:stmt.bind(session.id)).first())?.n||0);
}
async function messageVersion(db,id){
 const r=await db.prepare("SELECT COALESCE(MAX(seq),0) AS seq,COALESCE(SUM(CASE WHEN read_at IS NULL THEN 1 ELSE 0 END),0) AS unread FROM direct_messages WHERE member_account_id=?").bind(id).first();
 return String(r?.seq||0)+":"+String(r?.unread||0);
}
async function messageUpdates(env,session,url){
 const id=session.role==="admin"?url.searchParams.get("member"):session.id;
 if(!safeId(id))return json({error:"Not found"},404);
 if(!await env.DB.prepare("SELECT id FROM accounts WHERE id=? AND role='member'").bind(id).first())return json({error:"Not found"},404);
 return json({version:await messageVersion(env.DB,id)});
}
const CHAT_SCRIPT="(()=>{const chat=document.querySelector('[data-chat-refresh]');if(!chat)return;const idle=()=>!document.hidden&&!document.querySelector('textarea[name=body]')?.value&&!['TEXTAREA','INPUT','BUTTON','SELECT'].includes(document.activeElement?.tagName);let busy=false;setInterval(async()=>{if(busy||!idle())return;busy=true;try{const r=await fetch(chat.dataset.chatRefresh,{credentials:'same-origin',cache:'no-store'});if(r.ok){const d=await r.json();if(d.version!==chat.dataset.version&&idle())location.reload();}}catch{}finally{busy=false;}},30000);})();";
// Resolve display names from the official public registry, never from submitted text.
function chatMemberName(members,memberId){
 const matches=members.filter(m=>m.id===memberId);
 return matches.length===1&&typeof matches[0].name==="string"&&matches[0].name.trim()?matches[0].name.trim():memberId||"活動名不明";
}
async function messagesPage(env,session,url){
 const db=env.DB,admin=session.role==="admin",mode=admin?"adminMessages":"messages";
 const id=admin?(url.searchParams.get("member")||""):session.id;
 let registry=[];try{registry=await publishedMembers();}catch{}
 let header="";
 if(admin){
 const list=(await db.prepare("SELECT a.id,a.member_id,a.status,(SELECT COUNT(*) FROM direct_messages m WHERE m.member_account_id=a.id AND m.sender_role='member' AND m.read_at IS NULL) AS unread FROM accounts a WHERE a.role='member' ORDER BY unread DESC,a.member_id LIMIT 500").all()).results;
 header='<p>運営共通の受信箱です。既読は運営全体で共有します。</p><h2>メンバー選択</h2>'+list.map(r=>'<p><a href="'+messagePath("admin",r.id)+'">'+esc(chatMemberName(registry,r.member_id))+(chatMemberName(registry,r.member_id)!==r.member_id?'（'+esc(r.member_id)+'）':"")+' / '+esc(({active:"有効",invited:"初回設定待ち",suspended:"停止中"})[r.status]||r.status)+' / 未読 '+esc(r.unread)+' 件</a></p>').join("");
 if(!id)return page(mode,"",200,header+(list.length?"":"<p>メンバーはまだ登録されていません。</p>"));
 if(!safeId(id))return json({error:"Not found"},404);
 }
 const target=await db.prepare("SELECT id,member_id,status FROM accounts WHERE id=? AND role='member'").bind(id).first();
 if(!target||(!admin&&target.status!=="active"))return json({error:"Not found"},404);
 const cursor=url.searchParams.get("before");
 if(cursor!==null&&(!/^[1-9]\d{0,14}$/.test(cursor)||!Number.isSafeInteger(Number(cursor))))return json({error:"Invalid cursor"},400);
 const version=cursor===null?await messageVersion(db,id):"";
 const rows=(await db.prepare("SELECT seq,id,sender_role,body,created_at,read_at FROM direct_messages WHERE member_account_id=? AND (? IS NULL OR seq<?) ORDER BY seq DESC LIMIT 51").bind(id,cursor===null?null:Number(cursor),cursor===null?null:Number(cursor)).all()).results;
 const shown=rows.slice(0,50),base=messagePath(session.role,id),activityName=chatMemberName(registry,target.member_id);
 const history=shown.slice().reverse().map(r=>'<article class="chat-bubble '+(r.sender_role===session.role?"chat-own":"chat-incoming")+'"><strong>'+esc(r.sender_role==="admin"?"ぽっぽー運営":activityName)+'</strong><pre>'+esc(r.body)+'</pre><small>'+esc(displayJst(r.created_at))+' / '+(r.read_at?"既読":"未読")+'</small>'+(r.sender_role===messageRecipientRole(session.role)&&!r.read_at?'<form method="post" action="'+(admin?"/admin/messages/read":"/messages/read")+'">'+hInput("member",id)+hInput("id",r.id)+'<button>既読にする</button></form>':"")+'</article>').join("");
 const compose=target.status==="active"?'<form method="post" action="'+(admin?"/admin/messages/send":"/messages/send")+'">'+hInput("member",id)+hInput("id",crypto.randomUUID())+textField("body","メッセージ（2000文字以内）",2000)+'<p>パスワード・招待コードなどの機密情報は入力しないでください。</p><button>送信する</button></form>':"<p>停止中・初回設定待ちのアカウントへの送信はできません。</p>";
 return page(mode,"",200,header+'<h2>'+esc(admin?activityName:"ぽっぽー運営")+'とのメッセージ</h2><p class="portal-notice">運営スタッフと対象メンバーのみ閲覧できます。添付・削除は未対応です。メンバーからの新着は運営Discordへ本文なしで通知します。</p>'+(cursor?'<p><a href="'+base+'">最新のメッセージへ</a></p>':"")+(rows.length>50?'<p><a href="'+base+(admin?"&amp;":"?")+'before='+shown[shown.length-1].seq+'">以前のメッセージを表示</a></p>':"")+'<div class="chat-thread"'+(!cursor?' data-chat-refresh="'+esc(admin?"/admin/messages/updates?member="+encodeURIComponent(id):"/messages/updates")+'" data-version="'+esc(version)+'"':"")+'>'+(history||"<p>メッセージはまだありません。</p>")+'</div>'+(shown.length?'<form method="post" action="'+(admin?"/admin/messages/read-all":"/messages/read-all")+'">'+hInput("member",id)+hInput("through",shown[0].seq)+'<button>ここまでの受信メッセージを一括既読</button></form>':"")+'<p><a href="'+base+'">最新に更新</a>（最新画面は入力中を除き30秒ごとに確認）</p>'+compose);
}
async function mutateMessages(env,session,form,path){
 const db=env.DB,admin=session.role==="admin",member=admin?form.get("member"):session.id,id=form.get("id");
 if(!safeId(member)||(!path.endsWith("/read-all")&&!safeId(id)))return json({error:"Invalid message"},400);
 if(!admin&&form.get("member")!==member)return json({error:"Forbidden"},403);
 if(path.endsWith("/read-all")){
 const through=form.get("through");if(typeof through!=="string"||!/^[1-9]\d{0,14}$/.test(through)||!Number.isSafeInteger(Number(through)))return json({error:"Invalid message range"},400);
 await db.prepare("UPDATE direct_messages SET read_at=CURRENT_TIMESTAMP WHERE member_account_id=? AND seq<=? AND sender_role=? AND read_at IS NULL AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role=? AND status='active')").bind(member,Number(through),messageRecipientRole(session.role),session.id,session.role).run();
 }else if(path.endsWith("/read")){
 const result=await db.prepare("UPDATE direct_messages SET read_at=CURRENT_TIMESTAMP WHERE id=? AND member_account_id=? AND sender_role=? AND read_at IS NULL AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role=? AND status='active') RETURNING 1 AS affected").bind(id,member,messageRecipientRole(session.role),session.id,session.role).all();
 if(!oneAffected(result))return json({error:"Message unavailable or already read"},409);
 }else{
 const body=messageBody(form);if(body===null)return json({error:"Invalid message body"},400);
 const result=await db.prepare("INSERT INTO direct_messages(id,member_account_id,sender_id,sender_role,body) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role=? AND status='active') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') AND (SELECT COUNT(*) FROM direct_messages WHERE sender_id=? AND created_at>=datetime('now','-1 minute'))<20 ON CONFLICT(id) DO NOTHING RETURNING 1 AS affected").bind(id,member,session.id,session.role,body,session.id,session.role,member,session.id).all();
 if(!oneAffected(result))return json({error:"Message not sent: already submitted, inactive account or rate limit"},409);
 }
 return redirect(messagePath(session.role,member));
}
function activityMonth(value){
 const m=value||jstDate().slice(0,7);
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)||Number(m.slice(0,4))<2000||Number(m.slice(0,4))>2099)return null;
 const y=Number(m.slice(0,4)),n=Number(m.slice(5));
 return {month:m,start:m+"-01",end:(n===12?String(y+1)+"-01":m.slice(0,5)+String(n+1).padStart(2,"0"))+"-01"};
}
async function activityReport(env,url){
 const range=activityMonth(url.searchParams.get("month"));if(!range)return json({error:"Invalid month"},400);
 const rows=(await env.DB.prepare("SELECT a.member_id,a.status,(SELECT MAX(l.created_at) FROM audit_log l WHERE l.actor_id=a.id AND l.action='login') AS last_login,(SELECT COUNT(*) FROM member_activity r WHERE r.account_id=a.id AND r.kind='activity' AND r.event_date>=? AND r.event_date<?) AS activities,(SELECT COUNT(*) FROM profile_requests p WHERE p.account_id=a.id AND p.status='pending') AS profile_pending,(SELECT COUNT(*) FROM avatar_requests v WHERE v.account_id=a.id) AS image_pending,(SELECT COUNT(*) FROM member_applications p WHERE p.account_id=a.id AND p.status='pending') AS app_pending FROM accounts a WHERE a.role='member' ORDER BY a.member_id").bind(range.start,range.end).all()).results;
 let members=null,schedules=null;
 try{members=await publishedMembers();}catch{}
 try{const res=await fetch("https://rinseishirasu.github.io/poppoo-official/data/schedule.json",{headers:{"Accept":"application/json"},cache:"no-store"});if(!res.ok)throw Error();const data=await res.json();if(!Array.isArray(data))throw Error();schedules=data.filter(x=>x?.published===true&&typeof x.date==="string"&&x.date>=range.start&&x.date<range.end);}catch{}
 const map=new Map(rows.map(r=>[r.member_id,r]));
 if(members)for(const m of members)if(!map.has(m.id))map.set(m.id,{member_id:m.id,status:"unregistered"});
 const count=id=>{
 if(!members||!schedules)return "取得不可";
 const m=members.find(x=>x.id===id);if(!m)return "対象外";
 return String(schedules.filter(x=>scheduleRelated(x,m,members.filter(y=>y.name===m.name).length===1)).length);
 };
 const cards=[["登録済みアカウント",rows.length],["有効",rows.filter(r=>r.status==="active").length],["初回設定待ち",rows.filter(r=>r.status==="invited").length],["利用停止",rows.filter(r=>r.status==="suspended").length],["公開メンバー",members?members.length:"取得不可"],["月内の公開配信予定",schedules?schedules.length:"取得不可"]].map(([l,v])=>'<div class="portal-metric"><small>'+esc(l)+'</small><strong>'+esc(v)+'</strong></div>').join("");
 const detail=[...map.values()].map(r=>'<article><h3>'+esc(members?.find(m=>m.id===r.member_id)?.name||r.member_id)+'</h3><p>メンバーID：'+esc(r.member_id)+' / '+esc(({active:"有効",invited:"初回設定待ち",suspended:"利用停止",unregistered:"未発行"})[r.status]||r.status)+'</p><p>活動状況（公式HP）：'+esc(members?members.find(m=>m.id===r.member_id)?.activityStatus||"未設定・対象外":"取得不可")+'</p><p>月内の公開配信予定：'+esc(count(r.member_id))+' / 活動記録：'+esc(r.activities??"対象外")+'</p><p>現在の審査待ち：プロフィール '+esc(r.profile_pending??"対象外")+' / 画像 '+esc(r.image_pending??"対象外")+' / その他 '+esc(r.app_pending??"対象外")+'</p><small>最終ログイン成功：'+esc(r.last_login?displayJst(r.last_login):"記録なし")+'</small></article>').join("");
 return page("activityReport","",200,adminBack+'<p>ポータル・公式HP内の登録情報を集計します。REALITYの実配信回数・視聴者数・収益は取得しません。</p><form method="get" action="/admin/activity-report"><label>集計月<input type="month" name="month" value="'+esc(range.month)+'" required></label><button>表示</button></form><div class="portal-metrics">'+cards+'</div>'+(!members||!schedules?'<p class="portal-notice">公式HPの一部情報を取得できません。取得できた項目のみ表示します。</p>':"")+'<h2>メンバー別集計</h2><p>配信予定は参加者ごとに集計するため、コラボは複数メンバーに計上されます。活動記録は登録件数のみ、申請は現在の件数です。</p>'+(detail||"<p>集計対象がありません。</p>"));
}

const taskStatuses={open:"未着手",doing:"対応中",done:"完了",cancelled:"取消"};
const taskPriorities={high:"高",normal:"通常",low:"低"};
const accountLabels={active:"有効",invited:"初回設定待ち",suspended:"利用停止"};
const taskOption=(v,label,selected)=>'<option value="'+esc(v)+'"'+(v===selected?" selected":"")+'>'+esc(label)+'</option>';
function taskValues(form){
 const title=getText(form,"title",150,true),body=getText(form,"body",2000),priority=form.get("priority"),status=form.get("status"),due=form.get("due_date"),assignee=form.get("assignee")||"",member=form.get("member")||"";
 if(title===null||body===null||!Object.hasOwn(taskPriorities,priority)||!Object.hasOwn(taskStatuses,status)||typeof due!=="string"||(due!==""&&!dateValid(due))||(assignee&&!safeId(assignee))||(member&&!safeId(member)))return null;
 return {title,body,priority,status,due,assignee:assignee||null,member:member||null};
}
function taskForm(row,admins,members){
 const adminOptions=taskOption("","未割当",row.assignee_id||"")+admins.map(a=>taskOption(a.id,a.email+(a.status!=="active"?"（停止中）":""),row.assignee_id)).join("");
 const memberOptions=taskOption("","指定なし",row.member_account_id||"")+members.map(a=>taskOption(a.id,a.member_id,row.member_account_id)).join("");
 return '<form method="post" action="/admin/tasks/save">'+hInput("id",row.id||"")+hInput("version",row.version||0)+inputField("title","タスク名",150,row.title||"")+textField("body","運営内部メモ",2000,row.body||"")+'<label>優先度<select name="priority">'+Object.entries(taskPriorities).map(([k,v])=>taskOption(k,v,row.priority||"normal")).join("")+'</select></label><label>進捗<select name="status">'+Object.entries(taskStatuses).map(([k,v])=>taskOption(k,v,row.status||"open")).join("")+'</select></label><label>期限（JST）<input type="date" name="due_date" value="'+esc(row.due_date||"")+'"></label><label>担当者<select name="assignee">'+adminOptions+'</select></label><label>関連メンバー<select name="member">'+memberOptions+'</select></label><button>'+(row.id?"変更を保存":"タスクを登録")+'</button></form>';
}
const recurringOperationsEnabled=env=>productionReady(env)&&env.PORTAL_RECURRING_OPERATIONS_ENABLED==="true";
const recurringCadences={daily:"毎日",weekly:"毎週（開始曜日）",monthly:"毎月（開始日・月末補正）"};
function recurringDateEligible(t,day,today=jstDate()){
 if(!dateValid(day)||day<t.anchor_date)return false;
 const offset=(Date.parse(day)-Date.parse(today))/86400000;
 if(Math.abs(offset)>31)return false;
 if(t.cadence==="daily")return true;
 if(t.cadence==="weekly")return new Date(day+"T00:00:00Z").getUTCDay()===new Date(t.anchor_date+"T00:00:00Z").getUTCDay();
 const [y,m,d]=day.split("-").map(Number),last=new Date(Date.UTC(y,m,0)).getUTCDate();
 return t.cadence==="monthly"&&d===Math.min(Number(t.anchor_date.slice(8)),last);
}
async function recurringOperationsPage(env,session){
 if(!recurringOperationsEnabled(env)||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const db=env.DB,base="/admin/recurring",templates=(await db.prepare("SELECT t.*,a.email FROM operations_recurring_templates t LEFT JOIN accounts a ON a.id=t.assignee_id ORDER BY t.enabled DESC,t.created_at DESC,t.id LIMIT 100").all()).results;
 const admins=(await db.prepare("SELECT id,email FROM accounts WHERE role='admin' AND status='active' ORDER BY email LIMIT 501").all()).results;
 if(admins.length>500)return json({error:"Account capacity exceeded"},503);
 const history=(await db.prepare("SELECT o.occurrence_date,t.title,k.status FROM operations_recurring_occurrences o JOIN operations_recurring_templates t ON t.id=o.template_id LEFT JOIN operations_tasks k ON k.id=o.task_id ORDER BY o.occurrence_date DESC,o.created_at DESC LIMIT 100").all()).results;
 const form='<details><summary>定期業務テンプレートを登録</summary><form method="post" action="'+base+'">'+hInput("action","create")+inputField("title","業務名",150)+textField("body","業務内容",2000)+'<label>優先度<select name="priority">'+Object.entries(taskPriorities).map(([k,v])=>taskOption(k,v,"normal")).join("")+'</select></label><label>頻度<select name="cadence">'+Object.entries(recurringCadences).map(([k,v])=>taskOption(k,v,"weekly")).join("")+'</select></label><label>開始日<input type="date" name="anchor_date" value="'+jstDate()+'" required></label><label>担当管理者<select name="assignee"><option value="">未割当</option>'+admins.map(a=>taskOption(a.id,a.email,"")).join("")+'</select></label><button>登録</button></form></details>';
 const cards=templates.map(t=>'<article><h3>'+esc(t.title)+'</h3><p>'+esc(recurringCadences[t.cadence])+' / 開始日 '+esc(t.anchor_date)+' / '+esc(t.email||(t.assignee_id?"担当アカウントなし":"未割当"))+' / '+(t.enabled?"受付中":"停止")+'</p><pre>'+esc(t.body)+'</pre><form method="post" action="'+base+'">'+hInput("action","toggle")+hInput("id",t.id)+hInput("revision",t.revision)+hInput("enabled",t.enabled?0:1)+'<button>'+(t.enabled?"停止":"再開")+'</button></form>'+(t.enabled?'<form method="post" action="'+base+'">'+hInput("action","generate")+hInput("id",t.id)+hInput("revision",t.revision)+'<label>対象日<input type="date" name="day" value="'+jstDate()+'" required></label><button>この日の運営タスクを生成</button></form>':"")+'</article>').join("");
 return page("tasks","",200,adminBack+'<p><a href="/admin/tasks">通常の運営タスク一覧</a></p><h2>定期業務管理</h2><p>対象日は日本時間。本日を中心に前後31日以内で、頻度条件を満たす日のタスクを手動生成します。同じテンプレート・対象日の再生成はできません。自動実行・通知は行いません。</p>'+form+cards+'<h3>生成履歴（最新100件）</h3>'+ (history.map(h=>'<article><strong>'+esc(h.occurrence_date+" / "+h.title)+'</strong><p>'+esc(taskStatuses[h.status]||"タスクなし")+'</p></article>').join("")||"<p>生成履歴はありません。</p>"),session.role);
}
async function saveRecurringOperations(env,session,request,form){
 if(!recurringOperationsEnabled(env)||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const db=env.DB,actor=session.id,action=form.get("action"),guard=projectSessionGuard+" AND "+ADMIN_GUARD,auth=[actor,await digest(cookie(request)),actor];
 let q;
 if(action==="create"){
 const title=getText(form,"title",150,true),body=getText(form,"body",2000),priority=form.get("priority"),cadence=form.get("cadence"),anchor=form.get("anchor_date"),assignee=form.get("assignee")||null;
 if(!title||body===null||!Object.hasOwn(taskPriorities,priority)||!Object.hasOwn(recurringCadences,cadence)||!dateValid(anchor)||(assignee&&!safeId(assignee)))return json({error:"Invalid template"},400);
 q=db.prepare("INSERT INTO operations_recurring_templates(id,title,body,priority,cadence,anchor_date,assignee_id,actor_id) SELECT ?,?,?,?,?,?,?,? WHERE "+guard+" AND (SELECT COUNT(*) FROM operations_recurring_templates)<100 AND (? IS NULL OR EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')) RETURNING 1 AS affected").bind(crypto.randomUUID(),title,body,priority,cadence,anchor,assignee,actor,...auth,assignee,assignee);
 }else{
 const id=form.get("id"),rev=form.get("revision");
 if(!safeId(id)||!/^\d{1,9}$/.test(rev||"")||Number(rev)<1)return json({error:"Invalid template revision"},400);
 if(action==="toggle"){
 const enabled=form.get("enabled");if(!["0","1"].includes(enabled))return json({error:"Invalid state"},400);
 q=db.prepare("UPDATE operations_recurring_templates SET enabled=?,revision=revision+1,actor_id=? WHERE id=? AND revision=? AND enabled<>? AND "+guard+" RETURNING 1 AS affected").bind(Number(enabled),actor,id,Number(rev),Number(enabled),...auth);
 }else if(action==="generate"){
 const day=form.get("day"),t=await db.prepare("SELECT * FROM operations_recurring_templates WHERE id=? AND revision=? AND enabled=1").bind(id,Number(rev)).first();
 if(!t||!recurringDateEligible(t,day))return json({error:"Date or template unavailable"},409);
 q=db.prepare("INSERT INTO operations_recurring_occurrences(template_id,occurrence_date,task_id,actor_id) SELECT id,?,?,? FROM operations_recurring_templates WHERE id=? AND revision=? AND enabled=1 AND "+guard+" AND (assignee_id IS NULL OR EXISTS(SELECT 1 FROM accounts WHERE id=assignee_id AND role='admin' AND status='active')) ON CONFLICT(template_id,occurrence_date) DO NOTHING RETURNING 1 AS affected").bind(day,crypto.randomUUID(),actor,id,Number(rev),...auth);
 }else return json({error:"Invalid action"},400);
 }
 return oneAffected(await q.all())?redirect("/admin/recurring"):json({error:"Template changed, duplicate or unavailable"},409);
}
async function tasksPage(env,url){
 const filter=url.searchParams.get("member")||"",status=url.searchParams.get("status")||"active";
 if((filter&&!safeId(filter))||!["active","all","open","doing","done","cancelled"].includes(status))return json({error:"Invalid filter"},400);
 const db=env.DB,[a,m,r]=await Promise.all([db.prepare("SELECT id,email,status FROM accounts WHERE role='admin' ORDER BY email").all(),db.prepare("SELECT id,member_id,status FROM accounts WHERE role='member' ORDER BY member_id").all(),db.prepare("SELECT t.*,a.email AS assignee_email,m.member_id FROM operations_tasks t LEFT JOIN accounts a ON a.id=t.assignee_id LEFT JOIN accounts m ON m.id=t.member_account_id WHERE (?='' OR t.member_account_id=?) AND (?='all' OR (?='active' AND t.status IN ('open','doing')) OR t.status=?) ORDER BY CASE t.status WHEN 'doing' THEN 0 WHEN 'open' THEN 1 ELSE 2 END,CASE t.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,CASE WHEN t.due_date='' THEN 1 ELSE 0 END,t.due_date,t.updated_at DESC LIMIT 101").bind(filter,filter,status,status,status).all()]);
 const rows=r.results.slice(0,100);
 const list=rows.map(t=>'<article><h3>'+esc(t.title)+'</h3><div class="task-meta"><span class="portal-tag">'+esc(taskStatuses[t.status])+'</span><span class="portal-tag">優先度 '+esc(taskPriorities[t.priority])+'</span>'+((t.status==="open"||t.status==="doing")&&t.due_date&&t.due_date<jstDate()?'<span class="portal-tag">期限超過</span>':"")+'</div><p>担当：'+esc(t.assignee_email||"未割当")+' / 期限：'+esc(t.due_date||"未設定")+' / 関連：'+esc(t.member_id||"なし")+'</p><pre>'+esc(t.body)+'</pre><small>更新：'+esc(displayJst(t.updated_at))+'</small><details><summary>編集</summary>'+taskForm(t,a.results,m.results)+'</details></article>').join("");
 const filters=[["active","未完了"],["all","すべて"],...Object.entries(taskStatuses)].map(([k,v])=>'<a href="/admin/tasks?status='+k+(filter?'&amp;member='+encodeURIComponent(filter):"")+'">'+esc(v)+'</a>').join("　");
 const memberFilters='<a href="/admin/tasks?status='+status+'">全員</a>　'+m.results.map(x=>'<a href="/admin/tasks?status='+status+'&amp;member='+encodeURIComponent(x.id)+'">'+esc(x.member_id)+'</a>').join("　");
 return page("tasks","",200,adminBack+'<p>運営専用。タスクとメモはメンバー・公式HP・Discordに公開されません。</p><details><summary>新規タスクを作成</summary>'+taskForm({member_account_id:filter},a.results,m.results)+'</details><h2>絞り込み</h2><p>進捗：'+filters+'</p><p>関連メンバー：'+memberFilters+'</p><p>表示中：'+esc(status)+" / "+esc(m.results.find(x=>x.id===filter)?.member_id||"全員")+'</p><h2 id="ox-task-list">タスク一覧</h2>'+(r.results.length>100?'<p>先頭100件を表示しています。条件を絞ってください。</p>':"")+(list||"<p>該当タスクはありません。</p>"));
}
async function saveTask(env,session,form){
 const v=taskValues(form),id=form.get("id")||"",version=form.get("version");
 if(!v||(id&&!safeId(id))||typeof version!=="string"||!/^\d{1,9}$/.test(version)||(id?Number(version)<1:Number(version)!==0))return json({error:"Invalid task"},400);
 const db=env.DB,gate="EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') AND (? IS NULL OR EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')) AND (? IS NULL OR EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member'))";
 const fields=[v.title,v.body,v.priority,v.status,v.due,v.member,v.assignee,session.id],checks=[session.id,v.assignee,v.assignee,v.member,v.member];
 const r=id?await db.prepare("UPDATE operations_tasks SET title=?,body=?,priority=?,status=?,due_date=?,member_account_id=?,assignee_id=?,actor_id=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=? AND "+gate+" RETURNING 1 AS affected").bind(...fields,id,Number(version),...checks).all():await db.prepare("INSERT INTO operations_tasks(id,title,body,priority,status,due_date,member_account_id,assignee_id,actor_id) SELECT ?,?,?,?,?,?,?,?,? WHERE "+gate+" RETURNING 1 AS affected").bind(crypto.randomUUID(),...fields,...checks).all();
 if(!oneAffected(r))return json({error:"Task changed or invalid assignee/member; reopen tasks"},409);
 return redirect("/admin/tasks?status=all#ox-task-list");
}
const lifecycleEnabled=env=>productionReady(env)&&env.PORTAL_LIFECYCLE_ENABLED==="true";
const onboardingKinds={guidance:"初期案内",rules:"コミュニティ規約"};
const lifecycleStates={active:"活動中",paused:"休止中",left:"退所"};
const offboardingKinds={handover:"担当者への引継ぎ",public_review:"公開プロフィール・予定の掲載状況確認"};
const applicationStates={pause:"paused",resume:"active",leave:"left"};
const transitionKinds={active:["pause","leave"],paused:["resume","leave"],left:[]};
const lifecycleDetailPath=admin=>(admin?"/admin":"")+"/lifecycle/detail";
const lifecycleMemberQuery="SELECT a.id,a.member_id FROM accounts a WHERE a.id=? AND a.role='member' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id)";
const latestLifecycle="SELECT state FROM member_lifecycle_history WHERE member_id=? ORDER BY revision DESC LIMIT 1";
const currentOnboardingVersion="SELECT COALESCE(MAX(version),0) FROM member_onboarding_items WHERE member_id=? AND kind=?";
// Once a later request has been recorded, an older request cannot undo that decision.
const availableApplication="q.status='accepted' AND q.kind IN ('pause','resume','leave') AND NOT EXISTS(SELECT 1 FROM member_lifecycle_history h JOIN member_applications used ON used.id=h.application_id WHERE h.member_id=q.account_id AND (used.updated_at,used.rowid)>=(q.updated_at,q.rowid))";
function lifecycleForm(admin,member,action,fields,content,button){
 return '<form method="post" action="'+lifecycleDetailPath(admin)+'">'+hInput("member",member)+hInput("action",action)+Object.entries(fields).map(([k,v])=>hInput(k,v)).join("")+content+'<button>'+esc(button)+'</button></form>';
}
async function lifecycleDetail(env,session,url,admin){
 const db=env.DB,params=url.searchParams;
 if(!lifecycleEnabled(env)||!session||(admin?!await systemAdmin(db,session):session.role!=="member"))return json({error:"Forbidden"},403);
 const member=admin?params.get("member"):session.id,raw=params.get("offset")??"0";
 if(!safeId(member)||(!admin&&params.has("member"))||params.getAll("member").length>1||params.getAll("offset").length>1||!/^\d{1,6}$/.test(raw))return json({error:"Invalid selection"},400);
 const memberQuery=db.prepare(lifecycleMemberQuery+(admin?"":" AND a.status='active'")).bind(member);
 const account=await memberQuery.first();
 if(!account)return json({error:"Not found"},404);
 const offset=Number(raw),[items,history,current,checks]=await db.batch([
  db.prepare("SELECT i.kind,i.version,i.body,i.acknowledged_at FROM member_onboarding_items i WHERE i.member_id=? AND i.version=(SELECT MAX(n.version) FROM member_onboarding_items n WHERE n.member_id=i.member_id AND n.kind=i.kind)").bind(member),
  db.prepare("SELECT revision,state,application_id,recorded_at FROM member_lifecycle_history WHERE member_id=? ORDER BY revision DESC LIMIT 21 OFFSET ?").bind(member,offset),
  db.prepare("SELECT revision,state FROM member_lifecycle_history WHERE member_id=? ORDER BY revision DESC LIMIT 1").bind(member),
  db.prepare("SELECT kind,recorded_at FROM member_offboarding_checks WHERE member_id=?").bind(member)
 ]);
 const latest=current.results[0],revision=latest?.revision??0;
 const form=(action,fields,content,button)=>lifecycleForm(admin,member,action,fields,content,button);
 const onboarding=Object.entries(onboardingKinds).map(([kind,label])=>{
  const item=items.results.find(i=>i.kind===kind);
  const status=!item?"未配付":item.acknowledged_at?"本人確認済み（"+displayJst(item.acknowledged_at)+"）":"本人の確認待ち";
  const assignment=admin?'<details><summary>'+label+'を配付する</summary>'+form("assign",{kind,version:item?.version??0},'<label>本人に表示する本文<textarea name="body" maxlength="3000" required></textarea></label>',item?"新版を配付する":"配付する")+'</details>':"";
  const ack=!admin&&item&&!item.acknowledged_at?form("ack",{kind,version:item.version},"","第"+item.version+"版を読み、確認しました"):"";
  return '<article><h3>'+label+'</h3><p>'+esc(status)+'</p>'+(item?'<details open><summary>第'+item.version+'版</summary><pre>'+esc(item.body)+'</pre></details>':"")+assignment+ack+'</article>';
 }).join("");
 let review="";
 if(admin&&!latest){
  review=form("baseline",{revision:0},'<label>本人の現在の活動状況を確認して選択<select name="state" required><option value="">選択してください</option><option value="active">活動中</option><option value="paused">休止中</option></select></label>',"確認した初期状態を記録");
 }else if(admin&&latest.state!=="left"){
  const accepted=await db.prepare("SELECT q.id,q.kind,q.updated_at FROM member_applications q WHERE q.account_id=? AND "+availableApplication+" AND q.kind IN (?,?) ORDER BY q.updated_at DESC,q.rowid DESC LIMIT 50").bind(member,...transitionKinds[latest.state]).all();
  review='<h3>承認済みの申請から活動状態を更新</h3>'+(accepted.results.map(q=>form("transition",{revision,application:q.id},"",displayJst(q.updated_at)+" 承認分を「"+lifecycleStates[applicationStates[q.kind]]+"」として記録")).join("")||"<p>対象の申請はありません。</p>");
 }
 const offboarding=latest?.state==="left"?'<h3>退所手続き</h3>'+Object.entries(offboardingKinds).map(([kind,label])=>{
  const check=checks.results.find(c=>c.kind===kind);
  return '<p>'+label+'：'+(check?"完了（"+esc(displayJst(check.recorded_at))+"）":"未完了")+'</p>'+(admin&&!check?form("offboard",{kind},"",label+"を完了として記録"):"");
 }).join(""):"";
 const urlBase=lifecycleDetailPath(admin)+(admin?"?member="+encodeURIComponent(member)+"&":"?");
 const pager=(offset?'<a href="'+esc(urlBase+"offset="+Math.max(0,offset-20))+'">前の20件</a>　':"")+(history.results.length>20?'<a href="'+esc(urlBase+"offset="+(offset+20))+'">次の20件</a>':"");
 const log=history.results.slice(0,20).map(h=>'<li>'+esc(displayJst(h.recorded_at))+'　'+esc(lifecycleStates[h.state])+'（'+(h.application_id?"承認済み申請を確認":"初期状態を確認")+'）</li>').join("");
 if(!await memberQuery.first()||(admin&&!await systemAdmin(db,session)))return json({error:"Forbidden"},403);
 return page(admin?"admin":"home","",200,'<p><a href="'+(admin?"/admin/lifecycle":"/lifecycle")+'">加入・活動手続きに戻る</a></p><h2>'+esc(account.member_id)+' の手続き</h2>'+onboarding+'<h2>活動状態：'+(latest?esc(lifecycleStates[latest.state]):"未確認")+'</h2>'+review+offboarding+'<h3>活動状態の記録</h3>'+(log?'<ol>'+log+'</ol>':"<p>記録はありません。</p>")+pager,session.role);
}
async function saveLifecycleDetail(env,session,request,form,admin){
 const db=env.DB;
 if(!lifecycleEnabled(env)||!session||(admin?!await systemAdmin(db,session):session.role!=="member"))return json({error:"Forbidden"},403);
 const member=form.get("member"),action=form.get("action"),kind=form.get("kind");
 if(!safeId(member)||(!admin&&member!==session.id))return json({error:"Forbidden"},403);
 const actorGuard=projectSessionGuard+" AND EXISTS("+lifecycleMemberQuery+")"+(admin?" AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=?)":"");
 const auth=[session.id,await digest(cookie(request)),member,...(admin?[session.id]:[])];
 const version=form.get("version"),revision=form.get("revision");
 const revisionGuard="(SELECT COALESCE(MAX(revision),0) FROM member_lifecycle_history WHERE member_id=?)=?";
 let statement;
 if(admin&&action==="assign"&&Object.hasOwn(onboardingKinds,kind)&&/^\d{1,9}$/.test(version)){
  const body=getText(form,"body",3000,true);
  if(!body)return json({error:"Invalid assignment"},400);
  statement=db.prepare("INSERT INTO member_onboarding_items(member_id,kind,version,body,actor_id) SELECT ?,?,?,?,? WHERE ("+currentOnboardingVersion+")=? AND "+actorGuard+" RETURNING 1 AS affected").bind(member,kind,Number(version)+1,body,session.id,member,kind,Number(version),...auth);
 }else if(!admin&&action==="ack"&&Object.hasOwn(onboardingKinds,kind)&&/^[1-9]\d{0,8}$/.test(version)){
  statement=db.prepare("UPDATE member_onboarding_items SET acknowledged_at=CURRENT_TIMESTAMP WHERE member_id=? AND kind=? AND version=? AND version=("+currentOnboardingVersion+") AND acknowledged_at IS NULL AND "+actorGuard+" RETURNING 1 AS affected").bind(member,kind,Number(version),member,kind,...auth);
 }else if(admin&&action==="baseline"&&revision==="0"&&["active","paused"].includes(form.get("state"))){
  statement=db.prepare("INSERT INTO member_lifecycle_history(member_id,revision,state,actor_id) SELECT ?,1,?,? WHERE "+revisionGuard+" AND "+actorGuard+" RETURNING 1 AS affected").bind(member,form.get("state"),session.id,member,0,...auth);
 }else if(admin&&action==="transition"&&safeId(form.get("application"))&&/^[1-9]\d{0,8}$/.test(revision)){
  const mailSchema=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mail_member_routes'").first();
  const mail=mailSchema?await import("./mail-lifecycle.mjs"):null;
  const guard=mail?await mail.mailTransitionGuard(db,"q.account_id"):"";
  const eligible=await db.prepare("SELECT q.kind FROM member_applications q JOIN member_lifecycle_history h ON h.member_id=q.account_id AND h.revision=? WHERE q.id=? AND q.account_id=? AND "+availableApplication+" AND ((h.state='active' AND q.kind IN ('pause','leave')) OR (h.state='paused' AND q.kind IN ('resume','leave'))) AND "+revisionGuard+" AND "+actorGuard).bind(Number(revision),form.get("application"),member,member,Number(revision),...auth).first();
  if(!eligible)return json({error:"Lifecycle transition unavailable"},409);
  if(eligible.kind==="leave"&&mail){try{await mail.stopBeforeAccountTransition(env,member);}catch{return json({error:"Mail stop requires review; lifecycle unchanged"},409);}}
  const mailGuard=guard?" AND (q.kind<>'leave' OR (1=1"+guard+"))":"";
  statement=db.prepare("INSERT INTO member_lifecycle_history(member_id,revision,state,application_id,actor_id) SELECT q.account_id,?,CASE q.kind WHEN 'pause' THEN 'paused' WHEN 'resume' THEN 'active' WHEN 'leave' THEN 'left' END,q.id,? FROM member_applications q JOIN member_lifecycle_history h ON h.member_id=q.account_id AND h.revision=? WHERE q.id=? AND q.account_id=? AND "+availableApplication+" AND ((h.state='active' AND q.kind IN ('pause','leave')) OR (h.state='paused' AND q.kind IN ('resume','leave'))) AND "+revisionGuard+" AND "+actorGuard+mailGuard+" RETURNING 1 AS affected").bind(Number(revision)+1,session.id,Number(revision),form.get("application"),member,member,Number(revision),...auth);
 }else if(admin&&action==="offboard"&&Object.hasOwn(offboardingKinds,kind)){
  statement=db.prepare("INSERT INTO member_offboarding_checks(member_id,kind,actor_id) SELECT ?,?,? WHERE ("+latestLifecycle+")='left' AND "+actorGuard+" ON CONFLICT(member_id,kind) DO NOTHING RETURNING 1 AS affected").bind(member,kind,session.id,member,...auth);
 }else{return json({error:"Invalid action"},400);}
 if(!oneAffected(await statement.all()))return json({error:"手続きの状態が変わりました。画面を開き直してください。"},409);
 return redirect(lifecycleDetailPath(admin)+(admin?"?member="+member:""));
}
async function lifecyclePage(env,session,url,admin){
 if(!lifecycleEnabled(env)||!session||(admin?!await systemAdmin(env.DB,session):session.role!=="member"))return json({error:"Forbidden"},403);
 const db=env.DB,params=url.searchParams,base=admin?"/admin/lifecycle":"/lifecycle",mode=params.get("status")??"all",raw=params.get("offset")??"0";
 if(!["all","active","invited","suspended"].includes(mode)||!/^\d{1,6}$/.test(raw)||Number(raw)>100000||["status","offset"].some(k=>params.getAll(k).length>1)||(!admin&&(mode!=="all"||Number(raw)!==0)))return json({error:"Invalid filter"},400);
 const offset=Number(raw),management=managementEnabled(env),outcomes=meetingOutcomesEnabled(env);
 const query="SELECT a.id,a.member_id,a.status,EXISTS(SELECT 1 FROM profile_requests p WHERE p.account_id=a.id AND p.status='approved') AS approved_profile, (SELECT COUNT(*) FROM profile_requests p WHERE p.account_id=a.id AND p.status='pending') AS pending_profile,(SELECT COUNT(*) FROM member_applications q WHERE q.account_id=a.id AND q.kind IN ('pause','resume','leave') AND q.status='pending') AS pending_lifecycle"+(management?",EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=a.id AND x.slot='primary') AS assigned":",NULL AS assigned")+(outcomes?",EXISTS(SELECT 1 FROM management_contact_records r JOIN management_meeting_outcomes o ON o.record_id=r.id WHERE r.member_id=a.id AND o.state='held') AS held":",NULL AS held")+" FROM accounts a WHERE a.role='member' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id)"+(admin?(mode==="all"?"":" AND a.status=?"):" AND a.id=? AND a.status='active'")+" ORDER BY a.member_id,a.id LIMIT 51 OFFSET ?";
 const rows=(await db.prepare(query).bind(...(admin?(mode==="all"?[]:[mode]):[session.id]),offset).all()).results;
 if(!admin&&!rows.length)return json({error:"Not found"},404);
 const result=(v,yes,no)=>v===null?"対象機能無効":v?yes:no;
 const cards=rows.slice(0,50).map(a=>'<article><h3>'+esc(a.member_id)+'</h3><p>アカウント：'+esc(accountLabels[a.status]||a.status)+'</p><p>初回設定：'+esc(a.status==="active"?"有効":a.status==="invited"?"初回設定待ち":"利用停止")+'</p><p>プロフィール承認記録：'+esc(result(a.approved_profile,"あり","なし"))+' / 審査待ち '+esc(a.pending_profile)+'件</p><p>主担当マネージャー：'+esc(result(a.assigned,"割当済み","未割当"))+'</p><p>面談実施記録：'+esc(result(a.held,"あり","なし"))+'</p><p>休止・再開・退所の審査待ち：'+esc(a.pending_lifecycle)+'件</p><p><a href="'+(admin?"/admin/lifecycle/detail?member="+esc(a.id):"/lifecycle/detail")+'">規約確認・初期案内と活動履歴を開く</a></p>'+(admin?'<p><a href="/admin/dossier?member='+esc(a.id)+'">メンバーカルテ</a>　<a href="/admin/accounts">アカウント管理</a>　<a href="/admin/management">担当者管理</a>　<a href="/admin/operations">申請管理</a></p>':'<p><a href="/profile">プロフィール申請</a>　'+(management?'<a href="/my-managers">担当者確認</a>　':'')+'<a href="/applications">休止・再開・退所申請</a></p>')+'</article>').join("");
 if(admin&&!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const filter=admin?'<form method="get" action="'+base+'"><label>アカウント状態<select name="status">'+Object.entries({all:"すべて",...accountLabels}).map(([k,v])=>'<option value="'+k+'"'+(mode===k?" selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label><button>表示</button></form>':"";
 const link=base+"?status="+mode+"&offset=",pager=(offset?'<a href="'+esc(link+Math.max(0,offset-50))+'">前の50件</a> ':"")+(rows.length>50&&offset<100000?'<a href="'+esc(link+(offset+50))+'">次の50件</a>':"");
 return page(admin?"admin":"home","",200,(admin?adminBack:memberBack)+'<div class="portal-hero"><small>ONBOARDING / MEMBER LIFECYCLE</small><h2>加入・活動手続きの確認</h2><p>既存の登録状況から確認事項を集約します。</p></div><p class="portal-notice">アカウントの有効状態は活動状況そのものではありません。承認記録は現在の公式HP公開を保証せず、申請の受付だけで休止・退所・利用停止にはなりません。規約同意・初期案内は自動で完了扱いしません。</p>'+filter+(cards||"<p>対象アカウントはありません。</p>")+'<p>'+pager+'</p>',session.role);
}
async function memberDossier(env,url){
 const db=env.DB,id=url.searchParams.get("member")||"";
 let publicMembers=null;try{publicMembers=await publishedMembers();}catch{}
 if(!id){
 const accounts=(await db.prepare("SELECT id,member_id,status FROM accounts WHERE role='member' ORDER BY member_id").all()).results;
 const list=accounts.map(a=>'<article><strong>'+esc(publicMembers?.find(m=>m.id===a.member_id)?.name||a.member_id)+'</strong><p>'+esc(a.member_id)+' / '+esc(accountLabels[a.status])+'</p><a href="/admin/dossier?member='+encodeURIComponent(a.id)+'">カルテを表示</a></article>').join("");
 const unregistered=(publicMembers||[]).filter(m=>!accounts.some(a=>a.member_id===m.id)).map(m=>'<p>'+esc(m.name)+' / '+esc(m.id)+' / 未発行　<a href="https://rinseishirasu.github.io/poppoo-official/talent.html?id='+encodeURIComponent(m.id)+'">公開プロフィール</a></p>').join("");
 return page("dossier","",200,adminBack+'<p>運営専用のメンバー情報・申請・連絡・関連タスクの集約画面です。</p>'+(!publicMembers?'<p>公式HP情報は取得できません。</p>':"")+'<h2>登録済みメンバー</h2>'+(list||"<p>登録なし</p>")+'<h2>アカウント未発行の公開メンバー</h2>'+(unregistered||"<p>該当なし・または取得不可</p>"));
 }
 if(!safeId(id))return json({error:"Not found"},404);
 const account=await db.prepare("SELECT id,member_id,status,created_at FROM accounts WHERE id=? AND role='member'").bind(id).first();
 if(!account)return json({error:"Not found"},404);
 const queries=[
 "SELECT id,status,updated_at FROM profile_requests WHERE account_id=? ORDER BY updated_at DESC LIMIT 20",
 "SELECT id,slot,created_at FROM avatar_requests WHERE account_id=? ORDER BY created_at DESC LIMIT 20",
 "SELECT id,kind,body,status,updated_at FROM member_applications WHERE account_id=? ORDER BY updated_at DESC LIMIT 20",
 "SELECT sender_role,created_at,read_at FROM direct_messages WHERE member_account_id=? ORDER BY seq DESC LIMIT 20",
 "SELECT id,title,status,priority,due_date FROM operations_tasks WHERE member_account_id=? ORDER BY updated_at DESC LIMIT 20",
 "SELECT kind,COUNT(*) AS n FROM member_activity WHERE account_id=? GROUP BY kind"
 ];
 const [profiles,images,apps,messages,tasks,activities]=await Promise.all(queries.map(q=>db.prepare(q).bind(id).all().then(r=>r.results)));
 const last=await db.prepare("SELECT MAX(created_at) AS last_login FROM audit_log WHERE actor_id=? AND action='login'").bind(id).first();
 const m=publicMembers?.find(m=>m.id===account.member_id);
 const line=(label,value)=>'<p><strong>'+esc(label)+'：</strong>'+esc(value)+'</p>';
 const history=(title,items)=>'<h2>'+esc(title)+'</h2>'+(items.length?items.join(""):"<p>記録なし</p>");
 const publicList=Array.isArray(m?.achievements)&&!(Array.isArray(m.hiddenSections)&&m.hiddenSections.includes("achievements"))?m.achievements.slice(0,20).map(r=>'<p>'+esc(r?.date||"")+' '+esc(r?.title||"")+'</p>').join(""):"";
 const body='<p><a href="/admin/dossier">メンバー一覧へ</a></p><h2>'+esc(m?.name||account.member_id)+'</h2>'+line("メンバーID",account.member_id)+line("アカウント",accountLabels[account.status])+line("活動状況",publicMembers?(m?.activityStatus||"未設定・対象外"):"取得不可")+line("期生",Array.isArray(m?.cohort)?m.cohort.join("、"):m?.cohort||"未設定")+line("最終ログイン",last?.last_login?displayJst(last.last_login):"記録なし")+'<p><a href="https://rinseishirasu.github.io/poppoo-official/talent.html?id='+encodeURIComponent(account.member_id)+'">公式プロフィール</a>　<a href="/admin/messages?member='+encodeURIComponent(id)+'">個別メッセージを開く</a>　<a href="/admin/tasks?member='+encodeURIComponent(id)+'">関連タスクを開く</a></p><h2>活動記録</h2>'+line("本人登録の活動記録件数",activities.find(x=>x.kind==="activity")?.n||0)+line("本人登録の記念日件数",activities.find(x=>x.kind==="anniversary")?.n||0)+'<p>非公開の活動メモ本文はカルテに表示しません。</p><h3>公式HP掲載の活動実績（最大20件）</h3>'+(publicList||"<p>掲載情報なし・または取得不可</p>")+history("プロフィール申請（最新20件）",profiles.map(r=>line(profileStatus[r.status]||r.status,displayJst(r.updated_at))))+history("画像審査待ち",images.map(r=>line(r.slot,displayJst(r.created_at))))+history("各種申請（最新20件）",apps.map(r=>line(applicationLabel(r),String(applicationStatuses[r.status]||r.status)+" / "+displayJst(r.updated_at))))+'<p><a href="/admin/reviews">審査画面</a>　<a href="/admin/operations">申請管理</a></p>'+history("個別メッセージ履歴（最新20件・本文は会話画面）",messages.map(r=>line(r.sender_role==="admin"?"ぽっぽー運営":chatMemberName(publicMembers||[],account.member_id),displayJst(r.created_at)+" / "+(r.read_at?"既読":"未読"))))+history("関連タスク（最新20件）",tasks.map(r=>line(r.title,taskStatuses[r.status]+" / "+(r.due_date||"期限なし"))));
 return page("dossier","",200,body);
}

// Read-only operational overview. Missing data is never reported as zero.
async function overviewCount(db,query,args=[]){
 try{const r=await db.prepare(query).bind(...args).first();return Number.isSafeInteger(r?.n)&&r.n>=0?r.n:null;}catch{return null;}
}
const businessNavigationEnabled=env=>productionReady(env)&&env.PORTAL_BUSINESS_NAVIGATION_ENABLED==="true";
const businessNavLink=(env,mode)=>businessNavigationEnabled(env)?'<p><a class="portal-link" href="/'+(mode==="member"?"":mode+"/")+'action-center">ACTION CENTER / 対応が必要な項目</a>'+(mode==="admin"||mode==="staff"?'　<a class="portal-link" href="/'+mode+'/approval-center">APPROVAL CENTER / 審査・承認</a>':"")+'</p>':"";
const unifiedSearchEnabled=env=>productionReady(env)&&env.PORTAL_UNIFIED_SEARCH_ENABLED==="true";
const unifiedSearchPath=mode=>"/"+(mode==="member"?"":mode+"/")+"search";
const unifiedSearchLink=(env,mode)=>unifiedSearchEnabled(env)?'<a class="portal-link" href="'+unifiedSearchPath(mode)+'">統合検索</a>':"";
async function unifiedSearchPage(env,request,session,url,mode){
 const db=env.DB,allowed=async live=>!!live&&(mode==="admin"?live.role==="admin":mode==="member"?live.role==="member":mode==="staff"?staffPortalEnabled(env)&&!!await staffIdentity(db,live):managementEnabled(env)&&!!await db.prepare("SELECT 1 FROM management_active_staff WHERE account_id=?").bind(live.id).first());
 if(!unifiedSearchEnabled(env)||!await allowed(session))return json({error:"Forbidden"},403);
 const q=(url.searchParams.get("q")??"").trim();
 if(q.length>80||url.searchParams.getAll("q").length>1||/[\u0000-\u001f\u007f]/.test(q))return json({error:"Invalid search"},400);
 const id=session.id,path=unifiedSearchPath(mode),system=mode==="admin"&&await systemAdmin(db,session),specs=[];
 const contains="instr(lower(title),lower(?))>0";
 const add=(label,sql,args,href)=>specs.push({label,sql,args,href});
 if(mode==="member"){
 add("活動記録・記念日","SELECT title FROM member_activity WHERE account_id=? AND "+contains+" ORDER BY event_date DESC,id LIMIT 21",[id,q],()=>"/activity");
 add("参加イベント","SELECT json_extract(payload,'$.title') AS title FROM participation_events WHERE account_id=? AND state<>'cancelled' AND "+activeEventSql+" AND instr(lower(json_extract(payload,'$.title')),lower(?))>0 ORDER BY updated_at DESC,id LIMIT 21",[id,q],()=>"/events");
 if(memberSupportEnabled(env)){
 add("活動目標","SELECT title FROM member_support_goals WHERE account_id=? AND state<>'archived' AND "+contains+" ORDER BY updated_at DESC,id LIMIT 21",[id,q],()=>"/member-support/goals");
 add("本人の問い合わせ","SELECT id,title FROM member_support_requests WHERE account_id=? AND "+contains+" ORDER BY updated_at DESC,id LIMIT 21",[id,q],r=>"/member-support/requests?id="+encodeURIComponent(r.id));
 add("公開済み活動支援資料","SELECT title FROM member_support_resources WHERE state='published' AND "+contains+" ORDER BY updated_at DESC,id LIMIT 21",[q],()=>"/member-support/resources"+(knowledgeCenterEnabled(env)?"?q="+encodeURIComponent(q):""));
 }
 }else if(mode==="admin"){
 add("運営タスク","SELECT title FROM operations_tasks WHERE "+contains+" ORDER BY updated_at DESC,id LIMIT 21",[q],()=>"/admin/tasks?status=all");
 if(memberSupportEnabled(env))add("問い合わせ","SELECT id,title FROM member_support_requests WHERE "+contains+" ORDER BY updated_at DESC,id LIMIT 21",[q],r=>"/admin/member-support/requests?id="+encodeURIComponent(r.id));
 if(system&&incidentCenterEnabled(env))add("障害記録","SELECT id,title FROM system_incidents WHERE "+contains+" ORDER BY updated_at DESC,id LIMIT 21",[q],r=>"/admin/incidents?id="+encodeURIComponent(r.id));
 if(system&&officialProjectsEnabled(env))add("公式企画","SELECT id,title FROM official_projects WHERE "+contains+" ORDER BY created_at DESC,id LIMIT 21",[q],r=>"/admin/projects?id="+encodeURIComponent(r.id));
 }else if(mode==="staff"){
 if(workEnabled(env))add("部署業務","SELECT w.id,w.title,w.department_id,w.kind FROM department_work_items w WHERE instr(lower(w.title),lower(?))>0 AND EXISTS(SELECT 1 FROM department_work_access x WHERE x.account_id=? AND x.department_id=w.department_id AND x.kind=w.kind) ORDER BY w.updated_at DESC,w.id LIMIT 21",[q,id],r=>workPath(r.department_id,r.kind)+"&item="+encodeURIComponent(r.id));
 if(resourcesEnabled(env))add("運営資料","SELECT r.title,r.department_id FROM staff_resources r WHERE r.enabled=1 AND instr(lower(r.title),lower(?))>0 AND EXISTS(SELECT 1 FROM staff_resource_access x WHERE x.account_id=? AND x.department_id=r.department_id) ORDER BY r.updated_at DESC,r.id LIMIT 21",[q,id],r=>resourcePath(r.department_id)+(knowledgeCenterEnabled(env)?"&q="+encodeURIComponent(q):""));
 if(supportDelegationEnabled(env))add("個別委任された問い合わせ","SELECT r.id,r.title FROM support_desk_delegate_access x JOIN member_support_requests r ON r.id=x.request_id WHERE x.account_id=? AND instr(lower(r.title),lower(?))>0 ORDER BY r.updated_at DESC,r.id LIMIT 21",[id,q],r=>"/staff/support-desk?id="+encodeURIComponent(r.id));
 }else if(memberSupportEnabled(env)){
 add("本人が共有した担当目標","SELECT title,member_id,slot FROM management_shared_goals WHERE manager_id=? AND "+contains+" ORDER BY goal_id LIMIT 21",[id,q],r=>managementDetailUrl(r.member_id,r.slot));
 }
 const results=q?await Promise.all(specs.map(async x=>{try{return {...x,rows:(await db.prepare(x.sql).bind(...x.args).all()).results};}catch{return {...x,rows:null};}})):[];
 const live=await readSession(db,cookie(request));
 if(!await allowed(live)||live.id!==id||(system&&!await systemAdmin(db,live)))return json({error:"Forbidden"},403);
 const cards=results.map(x=>'<section><h3>'+esc(x.label)+'</h3>'+(x.rows===null?'<p>取得不可</p>':x.rows.length?x.rows.slice(0,20).map(r=>'<article><strong>'+esc(r.title||"名称未設定")+'</strong><p><a href="'+esc(x.href(r))+'">元の管理画面を開く</a></p></article>').join("")+(x.rows.length>20?'<p>先頭20件を表示しています。検索語を絞ってください。</p>':""):'<p>一致する項目はありません。</p>')+'</section>').join("");
 return page(mode==="admin"?"admin":mode==="staff"?"staffHome":mode==="manager"?"managerCenter":"home","",200,'<p><a href="'+(mode==="member"?"/":"/"+mode)+'">ダッシュボードへ戻る</a></p><div class="portal-hero"><small>SEARCH CENTER</small><h2>統合検索</h2><p>現在の利用モードで閲覧可能な対象のタイトルを検索します。</p></div><form method="get" action="'+path+'"><label>検索語<input name="q" maxlength="80" required value="'+esc(q)+'"></label><button>検索</button></form><p>各分類20件まで。非公開本文・個別メッセージ・パスワードなどは検索対象外です。</p>'+ (q?(cards||"<p>現在のモードで検索できる分類はありません。</p>"):"<p>検索語を入力してください。</p>"),session.role);
}
async function businessNavigationPage(env,request,session,url,mode,approval){
 const db=env.DB;
 const allowed=async live=>!!live&&(mode==="admin"?live.role==="admin":mode==="member"?live.role==="member":mode==="staff"?staffPortalEnabled(env)&&!!await staffIdentity(db,live):managementEnabled(env)&&!!await db.prepare("SELECT 1 FROM management_active_staff WHERE account_id=?").bind(live.id).first());
 if(!businessNavigationEnabled(env)||!await allowed(session))return json({error:"Forbidden"},403);
 const filter=url.searchParams.get("view")??"attention";
 if(!["all","attention"].includes(filter)||url.searchParams.getAll("view").length>1)return json({error:"Invalid filter"},400);
 const specs=[],id=session.id,today=jstDate(),system=mode==="admin"&&await systemAdmin(db,session);
 const add=(label,path,query,args=[],type="action",systemOnly=false)=>specs.push({label,path,query,args,type,systemOnly});
 if(mode==="admin"){
 add("プロフィール・活動実績の審査","/admin/reviews","SELECT COUNT(*) AS n FROM profile_requests WHERE status='pending'",[],"approval");
 add("画像の審査","/admin/reviews","SELECT COUNT(*) AS n FROM avatar_requests",[],"approval");
 add("各種申請・コラボ配信の審査","/admin/operations","SELECT COUNT(*) AS n FROM member_applications WHERE status='pending'",[],"approval");
 add("参加イベントの審査","/admin/events","SELECT COUNT(*) AS n FROM participation_events WHERE state='pending'",[],"approval");
 add("プロフィール・コラボ公開の照合","/admin/reviews","SELECT (SELECT COUNT(*) FROM publication_jobs WHERE state='processing')+(SELECT COUNT(*) FROM collab_publication_jobs WHERE state='processing') AS n",[],"recovery");
 add("参加イベント公開の照合","/admin/events","SELECT COUNT(*) AS n FROM participation_events WHERE state='publishing'",[],"recovery");
 if(mediaIntakeEnabled(env)){
 add("プロフィール画像（KV）審査","/admin/media","SELECT COUNT(*) AS n FROM media_requests WHERE kind IN ('icon','header','lookbook') AND state='submitted' AND expires_at>unixepoch()",[],"approval");
 add("CMS画像の公開承認","/admin/cms-media","SELECT COUNT(*) AS n FROM media_requests r JOIN cms_media_bindings b ON b.request_id=r.id WHERE r.state='submitted' AND r.expires_at>unixepoch()",[],"approval");
 add("画像公開ジョブの照合・復旧","/admin/media-center","SELECT (SELECT COUNT(*) FROM media_publication_jobs WHERE state IN ('preparing','prepared','pushing'))+(SELECT COUNT(*) FROM cms_media_jobs WHERE state IN ('preparing','prepared','pushing'))+(SELECT COUNT(*) FROM event_master_jobs WHERE state IN ('prepared','ready','applying')) AS n",[],"recovery");
 }
 if(system&&await scheduledNewsSchema(db))add("NEWS公開予約","/admin/news-reservations","SELECT COUNT(*) AS n FROM scheduled_news_publications WHERE state='processing' OR (state='queued' AND due_at<=unixepoch())",[],"recovery",true);
 if(officialProjectsEnabled(env)&&system&&await projectPublicationAvailable(env))add("公式企画の公開照合・復旧","/admin/projects/recovery","SELECT COUNT(*) AS n FROM official_project_publications WHERE state='publishing'",[],"recovery",true);
 if(officialProjectsEnabled(env)&&system)add("公式企画の参加審査","/admin/projects","SELECT COUNT(*) AS n FROM official_project_entries e JOIN official_projects p ON p.id=e.project_id JOIN accounts a ON a.id=e.account_id WHERE e.state='pending' AND p.state<>'cancelled' AND a.status='active'",[],"approval",true);
 if(achievementBadgesEnabled(env))add("記念バッジの審査","/admin/achievements","SELECT COUNT(*) AS n FROM achievement_badge_claims c JOIN accounts a ON a.id=c.account_id WHERE c.state='pending' AND a.status='active'",[],"approval");
 if(memberVoiceEnabled(env))add("改善提案の審議","/admin/member-voice","SELECT COUNT(*) AS n FROM member_voice_proposals WHERE state IN ('submitted','reviewing')",[],"approval");
 add("自分の期限超過タスク","/admin/tasks?status=active","SELECT COUNT(*) AS n FROM operations_tasks WHERE status IN ('open','doing') AND assignee_id=? AND due_date<>'' AND due_date<?",[id,today]);
 add("自分の本日期限タスク","/admin/tasks?status=active","SELECT COUNT(*) AS n FROM operations_tasks WHERE status IN ('open','doing') AND assignee_id=? AND due_date=?",[id,today]);
 add("運営共通の未読メッセージ","/admin/messages","SELECT COUNT(*) AS n FROM direct_messages WHERE sender_role='member' AND read_at IS NULL");
 if(memberSupportEnabled(env))add("新規・対応中の問い合わせ","/admin/member-support/requests","SELECT COUNT(*) AS n FROM member_support_requests WHERE state IN ('open','in_progress')");
 if(incidentCenterEnabled(env)&&system)add("未完了の障害記録","/admin/incidents","SELECT COUNT(*) AS n FROM system_incidents WHERE state<>'closed'",[],"action",true);
 }else if(mode==="member"){
 add("差し戻されたプロフィール申請","/profile","SELECT COUNT(*) AS n FROM profile_requests WHERE account_id=? AND status='returned'",[id]);
 add("差し戻された各種申請","/applications?status=returned","SELECT COUNT(*) AS n FROM member_applications WHERE account_id=? AND status='returned'",[id]);
 add("差し戻された参加イベント","/events","SELECT COUNT(*) AS n FROM participation_events WHERE account_id=? AND state='returned' AND "+activeEventSql,[id]);
 if(memberSupportEnabled(env)){
 add("期限超過の活動目標","/member-support/goals","SELECT COUNT(*) AS n FROM member_support_goals WHERE account_id=? AND state='active' AND current_value<target_value AND deadline<>'' AND deadline<?",[id,today]);
 add("返信待ちの問い合わせ","/member-support/requests","SELECT COUNT(*) AS n FROM member_support_requests WHERE account_id=? AND state='waiting_member'",[id]);
 }
 if(lifecycleEnabled(env))add("未確認の受入・案内項目","/lifecycle","SELECT COUNT(*) AS n FROM member_onboarding_items i WHERE i.member_id=? AND i.acknowledged_at IS NULL AND i.version=(SELECT MAX(n.version) FROM member_onboarding_items n WHERE n.member_id=i.member_id AND n.kind=i.kind)",[id]);
 if(surveyEnabled(env))add("未回答アンケート","/surveys","SELECT COUNT(*) AS n FROM communication_surveys s WHERE s.state='open' AND (s.deadline IS NULL OR s.deadline>unixepoch()) AND (s.recipient_id IS NULL OR s.recipient_id=?) AND NOT EXISTS(SELECT 1 FROM communication_survey_answers r WHERE r.survey_id=s.id AND r.account_id=?)",[id,id]);
 }else if(mode==="staff"){
 if(requestsEnabled(env)&&await db.prepare("SELECT 1 FROM staff_request_access WHERE account_id=? AND kind='decide' LIMIT 1").bind(id).first())add("自分が承認可能な部署間依頼","/staff/requests","SELECT COUNT(*) AS n FROM staff_department_requests r WHERE r.state='pending' AND EXISTS(SELECT 1 FROM staff_request_access x WHERE x.account_id=? AND x.department_id=r.target_id AND x.kind='decide') AND r.requester_id<>? AND NOT EXISTS(SELECT 1 FROM account_links l WHERE (l.admin_id=r.requester_id AND l.member_id=?) OR (l.member_id=r.requester_id AND l.admin_id=?))",[id,id,id,id],"approval");
 if(workEnabled(env)&&await db.prepare("SELECT 1 FROM department_work_access WHERE account_id=? LIMIT 1").bind(id).first())add("閲覧可能な期限超過部署業務","/staff/work","SELECT COUNT(*) AS n FROM department_work_items w WHERE w.state NOT IN ('done','cancelled','closed','declined') AND w.due_date<>'' AND w.due_date<? AND EXISTS(SELECT 1 FROM department_work_access x WHERE x.department_id=w.department_id AND x.kind=w.kind AND x.account_id=?)",[today,id]);
 if(staffNoticesEnabled(env))add("未確認の運営連絡","/staff/notices?view=unread","SELECT COUNT(*) AS n FROM staff_notice_current_access WHERE account_id=? AND acknowledged_at IS NULL",[id]);
 if(supportDelegationEnabled(env))add("返信権限のある担当問い合わせ","/staff/support-desk","SELECT COUNT(*) AS n FROM support_desk_delegate_access x JOIN member_support_requests r ON r.id=x.request_id WHERE x.account_id=? AND x.mode='reply' AND r.state IN ('open','in_progress')",[id]);
 }else{
 const scope=" JOIN management_active_assignments x ON x.member_id=r.member_id AND x.manager_id=r.manager_id AND x.slot=r.slot AND x.revision=r.assignment_revision ";
 add("担当期間の未読連絡","/manager#ox-manager-inbox","SELECT COUNT(*) AS n FROM management_contact_records r"+scope+"WHERE x.manager_id=? AND r.sender_id<>? AND NOT EXISTS(SELECT 1 FROM management_contact_reads z WHERE z.record_id=r.id)",[id,id]);
 if(followupsEnabled(env))add("担当期間の未完了相談","/manager#ox-manager-cases","SELECT COUNT(*) AS n FROM management_cases r"+scope+"WHERE x.manager_id=? AND r.state<>'closed'",[id]);
 if(meetingOutcomesEnabled(env))add("面談結果の未登録","/manager#ox-manager-meetings","SELECT COUNT(*) AS n FROM management_contact_records r"+scope+"WHERE x.manager_id=? AND r.kind='meeting' AND r.meeting_at<=? AND NOT EXISTS(SELECT 1 FROM management_meeting_outcomes o WHERE o.record_id=r.id)",[id,jstMinute()]);
 }
 const chosen=specs.filter(x=>!approval||["approval","recovery"].includes(x.type));
 const results=await Promise.all(chosen.map(async x=>({...x,n:await overviewCount(db,x.query,x.args)})));
 const live=await readSession(db,cookie(request));
 if(!await allowed(live)||live.id!==id||(system&&!await systemAdmin(db,live)))return json({error:"Forbidden"},403);
 const visible=results.filter(x=>filter==="all"||x.n!==0);
 const base="/"+(mode==="member"?"":mode+"/")+(approval?"approval-center":"action-center");
 const home=mode==="member"?"/":"/"+mode;
 const renderCards=items=>items.map(x=>'<a class="portal-metric'+(x.n===null||x.n>0?' overview-attention':'')+'" href="'+x.path+'"><small>'+esc(x.label)+'</small><strong>'+esc(x.n===null?"取得不可":x.n+"件")+'</strong><span class="overview-link">既存の管理画面を開く →</span></a>').join("");
 const cards=approval?'<h3>審査待ち</h3><div class="portal-metrics">'+(renderCards(visible.filter(x=>x.type==="approval"))||"<p>対象はありません。</p>")+'</div><h3>公開処理の照合・復旧</h3><p>通常の承認と区別し、状態を照合してから対応してください。</p><div class="portal-metrics">'+(renderCards(visible.filter(x=>x.type==="recovery"))||"<p>対象はありません。</p>")+"</div>":'<div class="portal-metrics">'+(renderCards(visible)||"<p>表示する項目はありません。</p>")+"</div>";
 return page(mode==="admin"?"admin":mode==="staff"?"staffHome":mode==="manager"?"managerCenter":"home","",200,'<p><a href="'+home+'">ダッシュボードに戻る</a></p><div class="portal-hero"><small>'+(approval?"APPROVAL CENTER":"ACTION CENTER")+'</small><h2>'+(approval?"統合承認センター":"対応が必要な項目")+'</h2><p>'+esc(today)+' JST / 現在の閲覧権限内の集計</p></div><p>集計と案内のみを行います。審査・承認・対応は既存の画面で実施します。取得不可は0件ではありません。</p><p><a href="'+base+'?view=attention">対応あり・取得不可</a>　<a href="'+base+'?view=all">すべて</a></p>'+cards,session.role);
}
async function oxAdminCatalog(env,session){
 const db=env.DB,system=await systemAdmin(db,session);
 const links=[["参加イベント管理","参加申請・マスター・結果の審査","/admin/events"],["プロフィール・画像審査","申請の確認・公開反映","/admin/reviews"],["運営連絡・申請管理","お知らせ・活動休止・コラボ申請","/admin/operations"],["個別メッセージ","運営共通の受信箱","/admin/messages"],["運営タスク管理","担当者・期限・進捗管理","/admin/tasks"],["メンバーカルテ","メンバーごとの情報・連絡履歴","/admin/dossier"],["活動状況集計","月別・メンバー別の活動状況","/admin/activity-report"],["アカウント管理","アカウント発行・再設定・停止","/admin/accounts"],["Discord通知履歴","通知確認・再送","/admin/notifications"],["監査履歴","操作履歴を確認","/admin/audit"]];
 if(businessNavigationEnabled(env))links.push(["APPROVAL CENTER","審査待ち・復旧対象をまとめて確認","/admin/approval-center"],["ACTION CENTER","優先対応と期限を確認","/admin/action-center"]);
 if(officialProjectsEnabled(env)&&system)links.push(["公式企画管理","募集・参加申請・公開承認","/admin/projects"]);
 if(mediaIntakeEnabled(env))links.push(["MEDIA CENTER","画像申請・公開ジョブ・容量管理","/admin/media-center"]);
 if(system){if(env.POPPOO_MAIL_MANAGEMENT_ENABLED==="true")links.push(["MAIL MANAGEMENT","公式メール・転送設定の整合性確認","/admin/mail"]);if(mediaIntakeEnabled(env))links.push(["旧画像移行管理","既存画像棚卸し・段階的KV移行","/admin/media-migration"]);if(inactiveGovernanceEnabled(env))links.push(["退所・利用停止データ管理","活動状態・ログイン状態・履歴保持状況","/admin/inactive-governance"]);if(retentionEnabled(env))links.push(["データ保持方針管理","保存期間・見直し方針・変更履歴","/admin/retention"]);links.push(["運営管理者管理","管理者の招待・権限・停止","/admin/administrators"]);links.push(["データ整合性診断","割当・組織・公開処理の確認","/admin/diagnostics"]);links.push(["SYSTEM MONITOR","システム状態・機能設定の確認","/admin/system-monitor"]);links.push(["RECOVERY CENTER","公開処理の保留状況・復旧手順","/admin/recovery-center"]);if(recurringOperationsEnabled(env))links.push(["定期業務管理","テンプレート・運営タスク生成","/admin/recurring"]);if(incidentCenterEnabled(env))links.push(["INCIDENT CENTER","障害対応・再発防止の記録","/admin/incidents"]);if(lifecycleEnabled(env))links.push(["ONBOARDING / LIFECYCLE","加入・活動手続きの確認","/admin/lifecycle"]);}
 if(managementEnabled(env)&&productionReady(env)&&await managementAssignmentActor(db,session))links.push(["担当マネージャー管理","任命・担当割当・未割当確認","/admin/management"]);
 if(managementEnabled(env)&&productionReady(env)&&await db.prepare("SELECT account_id FROM management_active_staff WHERE account_id=?").bind(session.id).first())links.push(["MANAGER CENTER","担当メンバーを確認","/manager"]);
 if(organizationEnabled(env)&&productionReady(env)&&system)links.push(["ORGANIZATION CENTER","部署・役職・運営メンバー管理","/admin/organization"]);
 if(staffPortalEnabled(env)&&productionReady(env)&&await staffIdentity(db,session))links.push(["STAFF PORTAL","運営専用ポータル","/staff"]);
 if(accountLinkEnabled(env)&&productionReady(env)&&system)links.push(["アカウント統合","統合対象の事前承認","/admin/account-links"]);
 if(accountLinkAuthEnabled(env)&&productionReady(env))links.push(["POPPŌ ACCOUNT","本人確認・ポータル切替","/account/integration"]);
 if(calendarEnabled(env))links.push(["配信・参加イベントカレンダー","全メンバーの公開予定","/admin/calendar"]);
 if(mediaIntakeEnabled(env))links.push(["CMS画像管理","公式サイト用画像の承認・公開","/admin/cms-media"]);
 if(memberSupportEnabled(env))links.push(["問い合わせ管理","メンバーからの相談・問い合わせ","/admin/member-support/requests"],["活動支援資料管理","活動資料・ナレッジ管理","/admin/member-support/resources"]);
 if(surveyEnabled(env))links.push(["アンケート管理","アンケート作成・回答状況","/admin/surveys"]);
 if(collabBoardEnabled(env))links.push(["コラボ募集管理","募集・参加状況","/admin/collab-board"]);
 if(memberVoiceEnabled(env))links.push(["改善提案管理","メンバーからの意見・提案","/admin/member-voice"]);
 if(achievementBadgesEnabled(env))links.push(["記念バッジ管理","活動実績・記念バッジ","/admin/achievements"]);
 if(system&&staffNoticesEnabled(env))links.push(["運営連絡管理","部署・役職別の運営連絡","/admin/staff-notices"]);
 if(system&&await scheduledNewsSchema(db)&&productionReady(env))links.push(["NEWS公開予約","NEWSの公開予約・状態確認","/admin/news-reservations"]);
 links.push(["お知らせ作成","メンバー向けお知らせを作成","/admin/operations#ox-notice-new"],["ポータル一覧","権限のあるポータルを確認","/portals"],["アカウント設定","本人の設定","/account"]);
 const shortcutGroups=[
 ["審査・承認業務",["/admin/approval-center","/admin/reviews","/admin/media-center","/admin/events","/admin/operations","/admin/projects","/admin/achievements","/admin/member-voice"]],
 ["メンバー・活動管理",["/admin/accounts","/admin/dossier","/admin/activity-report","/admin/calendar","/admin/lifecycle"]],
 ["運営業務・コミュニケーション",["/admin/action-center","/admin/tasks","/admin/recurring","/admin/messages","/admin/notifications","/admin/operations#ox-notice-new","/admin/member-support/requests","/admin/member-support/resources","/admin/surveys","/admin/collab-board","/admin/staff-notices"]],
 ["公式サイト・CMS",["/admin/cms-media","/admin/news-reservations","/admin/media-center","/admin/projects"]],
 ["組織・担当者管理",["/admin/management","/admin/organization","/admin/administrators","/admin/account-links"]],
 ["データ・システム管理",["/admin/mail","/admin/media-migration","/admin/inactive-governance","/admin/retention","/admin/audit","/admin/diagnostics","/admin/system-monitor","/admin/recovery-center","/admin/incidents"]],
 ["ポータル切替",["/staff","/manager","/account/integration","/portals","/account"]]
 ];

 return {links,shortcutGroups};
}
const OX_ADMIN_HUBS={review:["oxAdminReview","審査・承認",["審査・承認業務"]],people:["oxAdminPeople","メンバー管理",["メンバー・活動管理","組織・担当者管理"]],work:["oxAdminWork","運営業務",["運営業務・コミュニケーション","公式サイト・CMS"]],more:["oxAdminMore","その他の管理機能",["データ・システム管理","ポータル切替","組織・担当者管理"]]};
function oxAdminCards(links){return '<div class="overview-shortcuts">'+links.map(([title,desc,href])=>'<a class="portal-tile overview-shortcut" href="'+esc(href)+'"><strong>'+esc(title)+'</strong><p>'+esc(desc)+'</p><small>開く →</small></a>').join("")+'</div>';}
async function oxAdminHub(env,session,key){
 const [mode,title,labels]=OX_ADMIN_HUBS[key],{links,shortcutGroups}=await oxAdminCatalog(env,session),map=new Map(links.map(row=>[row[2],row]));
 const sections=shortcutGroups.filter(([label])=>labels.includes(label)).map(([label,paths])=>{const items=paths.map(path=>map.get(path)).filter(Boolean);return items.length?'<section class="portal-section"><h2>'+esc(label)+'</h2>'+oxAdminCards(items)+'</section>':"";}).join("");
 return page(mode,"",200,'<div class="portal-hero"><small>ADMIN CENTER</small><h2>'+esc(title)+'</h2><p>現在の権限と機能設定で利用できる管理機能を表示します。</p></div>'+sections,'admin',"",unifiedSearchLink(env,"admin"));
}
function oxQuickSection(items,accountKey,context){
 return '<section class="portal-section ox-quick" data-mx-quick-key="'+esc(accountKey)+'"><h2>よく使う機能</h2><div class="mx-quick-grid">'+items.map(([id,label,url,description,selected])=>'<a data-mx-quick-id="'+esc(id)+'" class="portal-tile overview-shortcut" href="'+esc(url)+'"'+(selected?"":" hidden")+'><strong>'+esc(label)+'</strong><p>'+esc(description)+'</p></a>').join("")+'</div><details data-mx-quick-settings hidden><summary>よく使う機能をカスタマイズ</summary><p>このブラウザー・アカウント・ポータルごとの設定です。</p><div class="mx-choice-grid">'+items.map(([id,label,,,selected])=>'<label><input type="checkbox" data-mx-choice data-mx-default="'+(selected?"1":"0")+'" value="'+esc(id)+'"'+(selected?" checked":"")+'>'+esc(label)+'</label>').join("")+'</div><button type="button" data-mx-quick-save>表示設定を保存</button><button type="button" data-mx-quick-reset>初期設定に戻す</button><p role="status" data-mx-quick-status></p></details></section>';
}
async function adminOverview(env,session){
 const db=env.DB,today=jstDate();
 const count=(q,...args)=>overviewCount(db,q,args);
 // Related counters share a single scan per table; a failed group remains unknown.
 const group=async(query,args,keys)=>{
  try{
   const row=await db.prepare(query).bind(...args).first();
   return keys.map(key=>Number.isSafeInteger(row?.[key])&&row[key]>=0?row[key]:null);
  }catch{return keys.map(()=>null);}
 };
 const [profile,image,applicationCounts,unread,taskCounts,failedReview,failedMessage,accountCounts]=await Promise.all([
 count("SELECT COUNT(*) AS n FROM profile_requests WHERE status='pending'"),
 count("SELECT COUNT(*) AS n FROM avatar_requests"),
 group("SELECT COUNT(*) AS pending,COUNT(CASE WHEN kind='other' AND (instr(body,'[POPPŌ コラボ配信申請 v1]'||char(10))=1 OR instr(body,'[POPPŌ コラボ配信申請 v2]'||char(10))=1) THEN 1 END) AS collab FROM member_applications WHERE status='pending'",[],["pending","collab"]),
 count("SELECT COUNT(*) AS n FROM direct_messages WHERE sender_role='member' AND read_at IS NULL"),
 group("SELECT COUNT(*) AS open_count,COUNT(CASE WHEN due_date<>'' AND due_date<? THEN 1 END) AS overdue,COUNT(CASE WHEN due_date=? THEN 1 END) AS due_today,COUNT(CASE WHEN assignee_id=? THEN 1 END) AS assigned FROM operations_tasks WHERE status IN ('open','doing')",[today,today,session.id],["open_count","overdue","due_today","assigned"]),
 count("SELECT COUNT(*) AS n FROM review_notifications WHERE state IN ('failed','uncertain') OR (state='sending' AND claimed_at<?)",now()-120),
 count("SELECT COUNT(*) AS n FROM message_notifications WHERE state IN ('failed','uncertain') OR (state='sending' AND claimed_at<?)",now()-120),
 group("SELECT COUNT(CASE WHEN status='active' THEN 1 END) AS active,COUNT(CASE WHEN status='invited' THEN 1 END) AS invited,COUNT(CASE WHEN status='suspended' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=accounts.id) THEN 1 END) AS suspended FROM accounts WHERE role='member'",[],["active","invited","suspended"])
 ]);
 const [applications,collab]=applicationCounts,[open,overdue,dueToday,assigned]=taskCounts,[active,invited,suspended]=accountCounts;
 const sum=(...v)=>v.some(x=>x===null)?null:v.reduce((a,b)=>a+b,0);
 const eventPending=await count("SELECT COUNT(*) AS n FROM participation_events WHERE state='pending'");
 const kvPending=mediaIntakeEnabled(env)?await count("SELECT COUNT(*) AS n FROM media_requests WHERE state='submitted' AND expires_at>unixepoch()"):0;
 const pending=sum(profile,image,applications,eventPending,kvPending),failed=sum(failedReview,failedMessage);
 const metric=(label,value,href,attention=false,unit="件")=>'<a class="portal-metric'+(attention&&value>0?' overview-attention':'')+'" href="'+href+'"><small>'+esc(label)+'</small><strong>'+esc(value===null?"取得不可":value+unit)+'</strong><span class="overview-link">詳細を確認 →</span></a>';
 let urgent=null;
 try{urgent=(await db.prepare("SELECT title,priority,due_date,status,member_account_id FROM operations_tasks WHERE status IN ('open','doing') AND due_date<>'' AND due_date<=? ORDER BY due_date,CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,id LIMIT 8").bind(today).all()).results;}catch{}
 const urgentHtml=urgent===null?"<p>期限のあるタスクを取得できません。</p>":urgent.length?urgent.map(r=>'<div class="overview-task"><strong>'+esc(r.title)+'</strong><small>'+esc(r.due_date)+' / '+esc(taskStatuses[r.status])+' / 優先度 '+esc(taskPriorities[r.priority])+'</small><span class="portal-tag">'+(r.due_date<today?"期限超過":"本日期限")+'</span></div>').join(""):"<p>本日期限・期限超過の未完了タスクはありません。</p>";
 const {links,shortcutGroups}=await oxAdminCatalog(env,session);
 let unassignedMetric="";
 if(managementEnabled(env)&&productionReady(env)&&await managementAssignmentActor(db,session)){
  const unassigned=await count("SELECT COUNT(*) AS n FROM accounts a WHERE a.role='member' AND a.status='active' AND NOT EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=a.id AND x.slot='primary')");
  unassignedMetric=metric("主担当マネージャー未割当",unassigned,"/admin/management#assignments",true,"名");
 }
 const linkMap=new Map(links.map(row=>[row[2],row]));
 const renderShortcut=([title,desc,href])=>'<a class="portal-tile overview-shortcut" href="'+href+'"><strong>'+esc(title)+'</strong><p>'+esc(desc)+'</p><small>開く →</small></a>';
 const grouped=new Set(shortcutGroups.flatMap(([,paths])=>paths));
 const visibleGroups=shortcutGroups.map(([label,paths])=>[label,paths.map(path=>linkMap.get(path)).filter(Boolean)]).filter(([,items])=>items.length);
 const extra=links.filter(row=>!grouped.has(row[2]));if(extra.length)visibleGroups.push(["その他の管理機能",extra]);
 const shortcuts=visibleGroups.map(([label,items])=>'<section class="portal-section admin-menu-group"><h3>'+esc(label)+'</h3><div class="overview-shortcuts">'+items.map(renderShortcut).join("")+'</div></section>').join("");
 const quick='<nav class="admin-section-nav" aria-label="運営ダッシュボード内メニュー"><a href="#admin-attention">対応が必要な項目</a><a href="#admin-review-tasks">審査・期限</a><a href="#admin-member-status">アカウント状況</a><a href="#admin-menu">運営メニュー</a></nav>';
 const defaults=new Set([businessNavigationEnabled(env)?"/admin/approval-center":"/admin/reviews","/admin/accounts","/admin/operations#ox-notice-new","/admin/tasks","/admin/messages","/admin/dossier"]);
 const quickPrefs=oxQuickSection(links.map(([label,desc,href])=>[href,label,href,desc,defaults.has(href)]),await digest("ox-admin-quick:"+session.id),"admin");
 const maintenance=env.PORTAL_MAINTENANCE==="true";
 return page("admin","",200,businessNavLink(env,"admin")+'<div class="portal-hero"><small>OPERATIONS DASHBOARD / '+esc(today)+' JST</small><h2>ぽっぽー運営ダッシュボード</h2><p>審査・連絡・運営タスクを、ひとつの場所から。</p></div>'+(maintenance?'<p class="portal-notice">メンテナンス中です。一部の操作・画面は利用できません。</p>':"")+'<p class="overview-status">ポータル：'+(productionReady(env)?"正式運用":"正式運用停止中")+' / Discord通知設定：'+(notificationEnabled(env)?"有効":"停止中・未設定")+' / 公開連携設定：'+(publicationReady(env)?"有効":"停止中・未設定")+'</p>'+quick+'<h2 id="admin-attention">対応が必要な項目</h2><div class="portal-metrics overview-metrics">'+metric("未審査・未処理（主要申請）",pending,businessNavigationEnabled(env)?"/admin/approval-center":"/admin/reviews",true)+metric("未読メッセージ",unread,"/admin/messages",true)+metric("未完了タスク",open,"/admin/tasks")+metric("期限超過",overdue,"/admin/tasks?status=active",true)+metric("本日期限",dueToday,"/admin/tasks?status=active",true)+metric("自分の担当タスク",assigned,"/admin/tasks")+metric("Discord要確認",failed,"/admin/notifications",true)+unassignedMetric+'</div>'+quickPrefs+'<div class="portal-grid" id="admin-review-tasks"><section class="portal-tile"><h2>審査内訳</h2><div class="overview-breakdown">'+metric("プロフィール・活動記録",profile,"/admin/reviews")+metric("画像審査（旧経路）",image,"/admin/reviews")+metric("参加イベント",eventPending,"/admin/events")+(mediaIntakeEnabled(env)?metric("画像審査（KV）",kvPending,"/admin/media-center"):"")+metric("コラボ配信申請",collab,"/admin/operations")+metric("その他の申請",applications===null||collab===null?null:Math.max(0,applications-collab),"/admin/operations")+'</div><p><a href="/admin/operations">各種申請管理へ</a></p></section><section class="portal-tile"><h2>期限が迫るタスク</h2>'+urgentHtml+'<p><a href="/admin/tasks?status=active">未完了タスク一覧へ</a></p></section></div><h2 id="admin-member-status">メンバーアカウント状況</h2><div class="portal-metrics">'+metric("有効",active,"/admin/accounts",false,"名")+metric("初回設定待ち",invited,"/admin/accounts",false,"名")+metric("利用停止",suspended,"/admin/accounts",false,"名")+'</div><h2 id="admin-menu">運営メニュー</h2>'+shortcuts+'<p class="overview-status">表示時点の集計です。取得不可は0件を意味しません。設定の有効表示は外部サービスへの接続成功を保証するものではありません。</p>',"","",unifiedSearchLink(env,"admin"));
}

// The original admin role is retained for existing operational routes.
// Administrator management requires a separate live system-authority check.
const ADMIN_GUARD="EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=? AND p.level='system' AND a.role='admin' AND a.status='active')";
const adminLevelLabel=level=>level==="system"?"システム管理者":level==="operations"?"運営管理者":"権限未設定";
const adminLevelValid=level=>["system","operations"].includes(level);
async function systemAdmin(db,session){
 return session?.role==="admin"&&!!await db.prepare("SELECT 1 AS allowed WHERE "+ADMIN_GUARD).bind(session.id).first();
}
const adminMutationAudit=(db,operation,actor,action,target)=>db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,?,?,? WHERE changes()=1").bind(operation,actor,action,target);
const auditGuard="EXISTS(SELECT 1 FROM audit_log WHERE id=? AND actor_id=? AND target_id=?)";
const adminTargetGuard="role='admin' AND EXISTS(SELECT 1 FROM administrator_authority WHERE account_id=accounts.id)";
const adminNotPublishing="NOT EXISTS(SELECT 1 FROM publication_jobs WHERE actor_id=accounts.id AND state='processing') AND NOT EXISTS(SELECT 1 FROM collab_publication_jobs WHERE actor_id=accounts.id AND state='processing')";
async function administratorsPage(env,session,issued="",message="",status=200){
 const db=env.DB;
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const rows=(await db.prepare("SELECT a.id,a.email,a.status,p.level,p.display_name FROM accounts a LEFT JOIN administrator_authority p ON p.account_id=a.id WHERE a.role='admin' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id) ORDER BY p.level DESC,a.email").all()).results;
 const password='<label>現在の自分のパスワード<input name="current" type="password" autocomplete="current-password" maxlength="1024" required></label>';
 const levels=selected=>'<label>管理権限<select name="level"><option value="operations"'+(selected==="operations"?" selected":"")+'>運営管理者</option><option value="system"'+(selected==="system"?" selected":"")+'>システム管理者</option></select></label>';
 const form=(a,action,label,extra="")=>'<form method="post" action="/admin/administrators">'+hInput("id",a.id)+hInput("action",action)+extra+password+'<label><input type="checkbox" name="confirm" value="yes" required>対象と操作内容を確認しました</label><button>'+esc(label)+'</button></form>';
 const list=rows.map(a=>'<article><h3>'+esc(a.display_name||"権限未設定")+'</h3><p>'+esc(a.email)+' / '+esc(adminLevelLabel(a.level))+' / '+esc(accountLabels[a.status]||a.status)+'</p>'+(a.id===session.id?'<p>自分のアカウントは変更できません。</p>':!a.level?'<p>権限設定が不足しています。システム担当者に確認してください。</p>':!productionReady(env)?'<p>管理者操作は停止中です。</p>':'<details><summary>管理操作</summary>'+form(a,"invite",a.status==="invited"?"招待コード再発行":"利用再開・パスワード再設定")+(a.status!=="suspended"?form(a,"suspend","利用停止・全セッション失効"):"")+(a.status==="active"?form(a,"level","権限を変更",levels(a.level)):"")+accountDeleteLink(a,true)+'</details>')+'</article>').join("");
 const create=productionReady(env)?'<form method="post" action="/admin/administrators">'+hInput("action","issue")+'<label>運営スタッフ名<input name="display_name" maxlength="80" required></label><label>メールアドレス<input name="email" type="email" maxlength="254" required></label>'+levels("operations")+password+'<label><input type="checkbox" name="confirm" value="yes" required>管理権限を付与する本人であることを確認しました</label><button>管理者を招待</button></form>':"<p>管理者の発行は停止中です。</p>";
 return page("administrators",message,status,adminBack+'<p class="portal-notice">システム管理者専用。管理者はメンバーとは別のメールアドレスで登録します。</p>'+(issued?'<article><h2>招待コード（24時間有効）</h2><p>本人にだけ安全な経路で共有してください。再表示されません。</p><label>招待コード<input readonly value="'+esc(issued)+'"></label><p><a href="/activate">初回設定ページ</a></p></article>':"")+'<h2>管理者の招待</h2>'+create+'<h2>登録済み管理者</h2>'+(list||"<p>管理者情報がありません。</p>"),"admin");
}
async function mutateAdministrators(env,session,form){
 const db=env.DB;
 if(!productionReady(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const action=form.get("action"),id=form.get("id"),level=form.get("level"),current=form.get("current");
 if(!["issue","invite","suspend","level"].includes(action)||form.get("confirm")!=="yes"||typeof current!=="string"||encoder.encode(current).length>1024)return json({error:"Invalid administrator operation"},400);
 if(action!=="issue"&&(!safeId(id)||id===session.id))return json({error:"Self-management is prohibited"},403);
 if(!await limit(db,"admin-management:"+session.id,5))return json({error:"Too many attempts"},429);
 const actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND role='admin' AND status='active' AND "+ADMIN_GUARD).bind(session.id,session.id).first();
 if(!actor||!await verifyPassword(current,actor.password_hash,env))return json({error:"Current password incorrect"},403);
 const actorGuard=ADMIN_GUARD+" AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND password_hash=?)",actorArgs=[session.id,session.id,actor.password_hash];
 const operation=crypto.randomUUID();
 if(action==="issue"){
  const name=getText(form,"display_name",80,true),email=String(form.get("email")||"").trim().toLowerCase();
  if(!name||/[\x00-\x1f\x7f]/.test(name)||!validEmail(email)||!adminLevelValid(level))return json({error:"Invalid administrator fields"},400);
  const target=crypto.randomUUID(),token=randomToken(),hash=await digest(token),legacyGuard=await legacyReservationGuard(db);
  const results=await db.batch([
   db.prepare("INSERT INTO accounts(id,email,role,status) SELECT ?,?,'admin','invited' WHERE "+actorGuard+legacyGuard+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(target,email,...actorArgs,...(legacyGuard?[email]:[])),
   db.prepare("INSERT INTO administrator_authority(account_id,level,display_name) SELECT ?,?,? WHERE changes()=1 AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='invited') RETURNING 1 AS affected").bind(target,level,name,target),
   adminMutationAudit(db,operation,session.id,"administrator.issue",target),
   db.prepare("INSERT INTO activation_tokens(token_hash,account_id,expires_at) SELECT ?,?,? WHERE "+auditGuard+" RETURNING 1 AS affected").bind(hash,target,now()+86400,operation,session.id,target)
  ]);
  if(!oneAffected(results[0])||!oneAffected(results[1])||!oneAffected(results[3]))return json({error:"Administrator issuance unavailable or duplicate email"},409);
  return administratorsPage(env,session,token,"管理者を招待しました。");
 }
 const guard=adminTargetGuard+" AND id<>? AND "+actorGuard, args=[id,session.id,...actorArgs];
 if(action==="level"){
  if(!adminLevelValid(level))return json({error:"Invalid authority"},400);
  const results=await db.batch([
   db.prepare("UPDATE administrator_authority SET level=? WHERE account_id=? AND level<>? AND EXISTS(SELECT 1 FROM accounts WHERE id=administrator_authority.account_id AND status='active' AND "+guard+") RETURNING 1 AS affected").bind(level,id,level,session.id,...actorArgs),
   adminMutationAudit(db,operation,session.id,"administrator.level."+level,id),
   db.prepare("DELETE FROM sessions WHERE account_id=? AND "+auditGuard).bind(id,operation,session.id,id)
  ]);
  if(!oneAffected(results[0]))return json({error:"Authority unchanged or unavailable"},409);
  return redirect("/admin/administrators");
 }
 if(action==="suspend"){
  const results=await db.batch([
   db.prepare("UPDATE accounts SET status='suspended',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status<>'suspended' AND "+adminNotPublishing+" AND "+guard+" RETURNING 1 AS affected").bind(...args),
   adminMutationAudit(db,operation,session.id,"administrator.suspend",id),
   db.prepare("DELETE FROM sessions WHERE account_id=? AND "+auditGuard).bind(id,operation,session.id,id),
   db.prepare("DELETE FROM activation_tokens WHERE account_id=? AND "+auditGuard).bind(id,operation,session.id,id)
  ]);
  if(!oneAffected(results[0]))return json({error:"Administrator unavailable or publication in progress"},409);
  return redirect("/admin/administrators");
 }
 const token=randomToken(),hash=await digest(token);
 const results=await db.batch([
  db.prepare("UPDATE accounts SET status='invited',password_hash=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND "+adminNotPublishing+" AND "+guard+" RETURNING 1 AS affected").bind(...args),
  adminMutationAudit(db,operation,session.id,"administrator.reinvite",id),
  db.prepare("DELETE FROM sessions WHERE account_id=? AND "+auditGuard).bind(id,operation,session.id,id),
  db.prepare("DELETE FROM activation_tokens WHERE account_id=? AND "+auditGuard).bind(id,operation,session.id,id),
  db.prepare("INSERT INTO activation_tokens(token_hash,account_id,expires_at) SELECT ?,?,? WHERE "+auditGuard+" RETURNING 1 AS affected").bind(hash,id,now()+86400,operation,session.id,id)
 ]);
 if(!oneAffected(results[0])||!oneAffected(results[4]))return json({error:"Administrator unavailable or publication in progress"},409);
 return administratorsPage(env,session,token,"再設定用コードを発行しました。");
}

// Member login email is operator-managed; never change account identity or credentials.
function memberEmailEditor(a,enabled){
 if(!enabled||a.role!=="member")return "";
 return '<details><summary>メールアドレス変更</summary><form method="post" action="/admin/member-email">'+hInput("id",a.id)+hInput("expected_email",a.email)+'<p>現在のアドレス：'+esc(a.email)+'</p><label>新しいメールアドレス<input name="new_email" type="email" maxlength="254" required autocomplete="off"></label><label>新しいメールアドレス（確認）<input name="confirm_email" type="email" maxlength="254" required autocomplete="off"></label><label>運営管理者の現在のパスワード<input name="current" type="password" maxlength="1024" autocomplete="current-password" required></label><p>現在のパスワード・プロフィールは維持します。ログイン中の端末と未使用の招待コードは無効になります。初回設定待ちの場合は招待コードを再発行してください。</p><label><input type="checkbox" name="confirm" value="yes" required>本人確認を行い、新しいメールアドレスを確認しました</label><button>メールアドレスを変更</button></form></details>';
}
// The ledger may not exist before the additive DB release. Once installed,
 // enforce its reservations even when the legacy login flag is switched off.
async function legacyReservationGuard(db){
 const row=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mail_login_migrations'").first();
 return row?" AND NOT EXISTS(SELECT 1 FROM mail_login_migrations WHERE legacy_email=? COLLATE NOCASE)":"";
}
const normalizeEmail=value=>typeof value==="string"?value.trim().toLowerCase():"";
async function changeMemberEmail(env,session,form){
 const db=env.DB;
 if(session?.role!=="admin"||!productionReady(env))return json({error:"Forbidden"},403);
 const id=form.get("id"),previous=normalizeEmail(form.get("expected_email")),email=normalizeEmail(form.get("new_email")),confirmation=normalizeEmail(form.get("confirm_email")),current=form.get("current");
 if(!safeId(id)||!validEmail(previous)||!validEmail(email)||email!==confirmation||/[\x00-\x1f\x7f]/.test(email)||form.get("confirm")!=="yes"||typeof current!=="string"||encoder.encode(current).length>1024)return json({error:"Invalid email change fields"},400);
 if(env.POPPOO_MAIL_LOGIN_ENABLED==="true"&&(previous.endsWith("@poppoo.jp")||email.endsWith("@poppoo.jp")))return json({error:"Official mail address requires managed migration"},409);
 if(previous===email)return json({error:"Email unchanged"},409);
 if(!await limit(db,"member-email:"+session.id,5))return json({error:"Too many attempts"},429);
 const actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(session.id).first();
 if(!actor||!await verifyPassword(current,actor.password_hash,env))return json({error:"Current password incorrect"},403);
 const operation=crypto.randomUUID(),legacyGuard=await legacyReservationGuard(db);
 const results=await db.batch([
  db.prepare("UPDATE accounts SET email=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND role='member' AND email=? AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.email=? AND other.id<>accounts.id) AND EXISTS(SELECT 1 FROM accounts actor WHERE actor.id=? AND actor.role='admin' AND actor.status='active' AND actor.password_hash=?)"+legacyGuard+" RETURNING 1 AS affected").bind(email,id,previous,email,session.id,actor.password_hash,...(legacyGuard?[email]:[])),
  adminMutationAudit(db,operation,session.id,"member.email.change",id),
  db.prepare("DELETE FROM sessions WHERE account_id=? AND "+auditGuard).bind(id,operation,session.id,id),
  db.prepare("DELETE FROM activation_tokens WHERE account_id=? AND "+auditGuard).bind(id,operation,session.id,id)
 ]);
 if(!oneAffected(results[0]))return json({error:"Email already registered, member unavailable, or account changed; reopen account list"},409);
 return adminPage(db,"メールアドレスを変更しました。本人へ新しいログイン情報を案内してください。初回設定待ちの場合は招待コードを再発行してください。",200,memberModeEnabled(env),"",false,env.POPPOO_MAIL_LOGIN_ENABLED==="true");
}

// A deletion is one D1 statement. The migration's trigger verifies the live
// authority and eligibility, then purges only unreferenced accounts or archives them.
function accountDeleteLink(a,enabled){
 return enabled&&a.status==="suspended"&&!a.archived?'<p><a href="/admin/account-delete?id='+encodeURIComponent(a.id)+'">アカウント削除の確認 →</a></p>':"";
}
const deletionImpactEnabled=env=>productionReady(env)&&env.PORTAL_DELETION_IMPACT_ENABLED==="true";
const retentionEnabled=env=>productionReady(env)&&env.PORTAL_RETENTION_POLICY_ENABLED==="true";
const retentionCategories={activity:"活動記録・活動目標",plans:"月間活動計画",events:"参加イベント",support:"相談・問い合わせ",messages:"個別メッセージ",applications:"各種申請・審査",audit:"監査ログ",credentials:"認証関連情報"};
async function retentionSchema(db){
 const names=["data_retention_policies","data_retention_policy_history","retention_policy_insert_guard","retention_policy_update_guard","retention_policy_insert_history","retention_policy_update_history","retention_policy_no_delete","retention_history_no_update","retention_history_no_delete"];
 const rows=(await db.prepare("SELECT name,type FROM sqlite_master WHERE name IN ("+names.map(()=>"?").join(",")+")").bind(...names).all()).results;
 return names.every((name,i)=>rows.some(r=>r.name===name&&r.type===(i<2?"table":"trigger")));
}
async function retentionPage(env,session){
 const db=env.DB;
 if(!retentionEnabled(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 if(!await retentionSchema(db))return json({error:"Retention schema unavailable"},503);
 const [current,history]=await Promise.all([db.prepare("SELECT category,policy,review_days,reason,revision,updated_at FROM data_retention_policies ORDER BY category").all(),db.prepare("SELECT category,policy,review_days,reason,revision,created_at FROM data_retention_policy_history ORDER BY created_at DESC,category,revision DESC LIMIT 50").all()]);
 const map=new Map(current.results.map(r=>[r.category,r])),label=r=>r.policy==="review_after_days"?r.review_days+"日経過後に見直す":"運営の見直しまで保持";
 const cards=Object.entries(retentionCategories).map(([key,name])=>{const row=map.get(key);return '<article><h3>'+esc(name)+'</h3><p>現在：'+esc(row?label(row):"未設定")+'</p>'+(row?'<p>理由：'+esc(row.reason)+'</p>':"")+'<form method="post" action="/admin/retention">'+hInput("category",key)+hInput("revision",row?.revision||0)+'<label>保持方針<select name="policy"><option value="retain_until_review"'+(row?.policy==="retain_until_review"?" selected":"")+'>運営の見直しまで保持</option><option value="review_after_days"'+(row?.policy==="review_after_days"?" selected":"")+'>指定日数経過後に見直す</option></select></label><label>見直し日数（1〜3650日、指定日数方式のみ）<input type="number" name="days" min="1" max="3650" value="'+esc(row?.review_days??"")+'"></label>'+textField("reason","設定理由（個人情報・秘密情報を含めない）",500)+'<label><input type="checkbox" name="confirm" value="yes" required>方針を確認しました。自動削除は行いません。</label><button>保持方針を記録</button></form></article>'}).join("");
 const recent=history.results.map(r=>'<article><strong>'+esc(retentionCategories[r.category])+' / Rev '+esc(r.revision)+'</strong><p>'+esc(label(r))+' / '+esc(displayJst(r.created_at))+'</p><p>'+esc(r.reason)+'</p></article>').join("");
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 return page("admin","",200,adminBack+'<h2>データ保持方針管理</h2><p>方針と変更理由の記録専用です。既存の認証期限・削除条件は変わりません。見直し日数の経過による自動処理はありません。</p>'+cards+'<h2>変更履歴（最新50件）</h2>'+(recent||"<p>履歴なし</p>"),session.role);
}
async function saveRetentionPolicy(env,session,request,form){
 const db=env.DB;
 if(!retentionEnabled(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 if(!await retentionSchema(db))return json({error:"Retention schema unavailable"},503);
 const category=form.get("category"),policy=form.get("policy"),revision=form.get("revision"),days=form.get("days"),reason=getText(form,"reason",500,true);
 if(!Object.hasOwn(retentionCategories,category)||!["review_after_days","retain_until_review"].includes(policy)||!/^\d{1,9}$/.test(revision||"")||!reason||form.get("confirm")!=="yes"||(policy==="review_after_days"&&(!/^\d{1,4}$/.test(days||"")||Number(days)<1||Number(days)>3650)))return json({error:"Invalid retention policy"},400);
 const n=policy==="review_after_days"?Number(days):null,auth=[session.id,await digest(cookie(request)),session.id],guard=projectSessionGuard+" AND "+ADMIN_GUARD;
 const q=Number(revision)===0?db.prepare("INSERT INTO data_retention_policies(category,policy,review_days,reason,actor_id) SELECT ?,?,?,?,? WHERE "+guard+" ON CONFLICT(category) DO NOTHING RETURNING 1 AS affected").bind(category,policy,n,reason,session.id,...auth):db.prepare("UPDATE data_retention_policies SET policy=?,review_days=?,reason=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE category=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(policy,n,reason,session.id,category,Number(revision),...auth);
 return oneAffected(await q.all())?redirect("/admin/retention"):json({error:"Retention policy changed"},409);
}
const inactiveGovernanceEnabled=env=>deletionImpactEnabled(env)&&retentionEnabled(env)&&env.PORTAL_INACTIVE_GOVERNANCE_ENABLED==="true";
async function inactiveGovernancePage(env,session,url){
 const db=env.DB;
 if(!inactiveGovernanceEnabled(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const filter=url.searchParams.get("state")??"all",offset=url.searchParams.get("offset")??"0";
 if(!["all","left","suspended","archived"].includes(filter)||!/^\d{1,6}$/.test(offset))return json({error:"Invalid filter"},400);
 if(!await retentionSchema(db))return json({error:"Retention schema unavailable"},503);
 const tables=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map(r=>r.name)),life=tables.has("member_lifecycle_history"),checks=tables.has("member_offboarding_checks");
 const lifecycle=life?"(SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1)":"NULL";
 const where={all:"(status='suspended' OR archived=1 OR lifecycle='left')",left:"lifecycle='left'",suspended:"status='suspended' AND archived=0",archived:"archived=1"}[filter];
 const rows=(await db.prepare("WITH members AS (SELECT a.id,a.member_id,a.status,"+lifecycle+" AS lifecycle,CASE WHEN d.account_id IS NULL THEN 0 ELSE 1 END AS archived,EXISTS(SELECT 1 FROM account_deletion_candidates c WHERE c.id=a.id) AS eligible,"+(checks?"(SELECT COUNT(*) FROM member_offboarding_checks o WHERE o.member_id=a.id)":"NULL")+" AS checks FROM accounts a LEFT JOIN account_deletions d ON d.account_id=a.id WHERE a.role='member') SELECT * FROM members WHERE "+where+" ORDER BY member_id,id LIMIT 51 OFFSET ?").bind(Number(offset)).all()).results;
 const policies=(await db.prepare("SELECT category,policy,review_days FROM data_retention_policies ORDER BY category").all()).results;
 const policyMap=new Map(policies.map(r=>[r.category,r]));
 const policyHtml=Object.entries(retentionCategories).map(([k,label])=>{const p=policyMap.get(k);return '<p>'+esc(label)+'：'+esc(!p?"未設定":p.policy==="review_after_days"?p.review_days+"日経過後に見直す":"運営の見直しまで保持")+'</p>'}).join("");
 const cards=rows.slice(0,50).map(r=>'<article><h3>'+esc(r.member_id||"メンバーIDなし")+'</h3><p>アカウント：'+esc(r.archived?"履歴保持削除済み":r.status==="suspended"?"利用停止":r.status==="active"?"有効":r.status)+'</p><p>活動状態：'+esc(r.lifecycle?lifecycleStates[r.lifecycle]||r.lifecycle:"未確認")+'</p><p>退所確認項目：'+esc(r.checks??"未確認")+'</p>'+(r.archived?"<p>履歴保持済み。削除操作不可。</p>":(lifecycleEnabled(env)&&life?'<p><a href="/admin/lifecycle/detail?member='+encodeURIComponent(r.id)+'">活動手続きの確認</a></p>':"")+(r.eligible?'<p><a href="/admin/account-delete?id='+encodeURIComponent(r.id)+'">削除影響確認</a></p>':"<p>削除対象外</p>"))+'</article>').join("");
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const link=(state,n)=>"/admin/inactive-governance?state="+state+"&amp;offset="+n;
 const filters=[["all","すべて"],["left","退所"],["suspended","利用停止"],["archived","履歴保持済み"]].map(([k,label])=>'<a href="'+link(k,0)+'">'+esc(label)+'</a>').join("　");
 return page("admin","",200,adminBack+'<h2>退所・利用停止データ管理</h2><p>活動状態とログイン状態は別に管理します。退所記録のみではログイン停止や削除は行われません。完全削除済みアカウントは一覧に含まれません。</p><p>'+filters+'</p>'+(!life?"<p>活動状態の履歴は未導入です。</p>":"")+(cards||"<p>対象なし</p>")+'<p>'+(Number(offset)?'<a href="'+link(filter,Math.max(0,Number(offset)-50))+'">前の50件</a>　':"")+(rows.length>50?'<a href="'+link(filter,Number(offset)+50)+'">次の50件</a>':"")+'</p><h2>現在のデータ保持方針</h2>'+policyHtml+'<p>方針は記録専用です。自動削除・期限判定は行いません。</p><p><a href="/admin/retention">保持方針管理</a></p>',session.role);
}
async function accountDeletionImpact(db,id,raw=false){
 // Fixed allowlist only; absent optional modules are explicitly identified.
 const specs=[
 ["認証","セッション","sessions","account_id"],["認証","招待コード","activation_tokens","account_id"],
 ["活動","活動記録","member_activity","account_id"],["活動","活動目標","member_support_goals","account_id"],["活動","月間活動計画","member_monthly_plans","account_id"],["活動","参加イベント","participation_events","account_id"],["活動","記念バッジ","achievement_badge_claims","account_id"],
 ["審査","プロフィール申請","profile_requests","account_id"],["審査","アバター申請","avatar_requests","account_id"],["審査","各種申請","member_applications","account_id"],["審査","公開ジョブ","publication_jobs","account_id"],
 ["運営","個別メッセージ","direct_messages","member_account_id"],["運営","相談・問い合わせ","member_support_requests","account_id"],["運営","監査ログ（操作主体）","audit_log","actor_id"],["運営","監査ログ（対象）","audit_log","target_id"]
 ];
 const available=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map(r=>r.name));
 const present=specs.filter(x=>available.has(x[2]));
 const results=present.length?await db.batch(present.map(x=>db.prepare("SELECT COUNT(*) AS n FROM "+x[2]+" WHERE "+x[3]+"=?").bind(id))):[];
 const counts=new Map(present.map((x,i)=>[x[1],results[i]?.results?.[0]?.n??null]));
 if(raw)return specs.map(([group,label,table,column])=>[table,column,counts.get(label)??null]);
 return '<section><h3>削除前の関連データ確認</h3><p>主要な関連データの現在件数です。全参照・削除予定件数を網羅するものではありません。削除方式は既存のDB判定に従います。</p>'+specs.map(([group,label])=>'<p>'+esc(group)+' / '+esc(label)+'：'+(counts.get(label)==null?"未確認・未導入":esc(counts.get(label))+"件")+'</p>').join("")+'<p>公式HP・Git履歴・外部サービスの情報はこの処理では削除しません。保存期間に基づく自動削除は行いません。</p></section>';
}
const deletionConfirmEnabled=env=>deletionImpactEnabled(env)&&env.PORTAL_DELETION_CONFIRM_ENABLED==="true";
async function deletionProof(request,session,a,expiry,counts){
 const key=await crypto.subtle.importKey("raw",encoder.encode(cookie(request)),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const value=JSON.stringify(["account-delete-v1",session.id,a.id,a.email,a.role,a.mode,expiry,counts]);
 return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(value))),b=>b.toString(16).padStart(2,"0")).join("");
}
async function accountDeletePage(env,session,id,request){
 const db=env.DB;
 if(!productionReady(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 if(!safeId(id)||id===session.id)return json({error:"Invalid account"},400);
 const a=await db.prepare("SELECT id,email,role,member_id,mode FROM account_deletion_candidates WHERE id=?").bind(id).first();
 if(!a)return page("accountDelete","利用停止済みで削除可能なアカウントが見つかりません。",409,adminBack,"admin");
 const mode=a.mode==="purge"?"完全削除（関連履歴なし）":"履歴保持削除（ログイン情報のみ削除）";
 const back=a.role==="admin"?"/admin/administrators":"/admin/accounts";
 let impact="",proof="";if(deletionImpactEnabled(env)){try{impact=await accountDeletionImpact(db,id);}catch{return page("accountDelete","関連データを確認できません。削除操作を中断しました。",503,adminBack,"admin");}if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);}
 if(deletionConfirmEnabled(env)){
 const expiry=Math.floor(Date.now()/1000)+300;
 const counts=await accountDeletionImpact(db,id,true);
 const token=await deletionProof(request,session,a,expiry,counts);
 proof=hInput("impact_expiry",expiry)+hInput("impact_proof",token)+'<p>確認情報の有効期限は5分間です。関連件数が変化した場合は再確認してください。</p><label>削除対象のメールアドレスを入力<input name="impact_email" type="email" required maxlength="254" autocomplete="off"></label>';
 }
 return page("accountDelete","",200,'<p><a href="'+back+'">一覧へ戻る</a></p><article><h2>アカウント削除の確認</h2><p>対象：'+esc(a.email)+' / '+esc(a.role==="admin"?"管理者":a.member_id)+'</p><p>処理方式：'+esc(mode)+'</p><p>削除後は元に戻せません。メールアドレスは再利用できます。公式HPは変更しません。履歴保持削除の場合、メンバーIDは履歴との紐づけのため保持され、同一IDの再発行はできません。</p>'+impact+'<form method="post" action="/admin/account-delete">'+hInput("id",a.id)+hInput("expected_email",a.email)+hInput("expected_role",a.role)+hInput("expected_mode",a.mode)+proof+'<label>現在の自分のパスワード<input name="current" type="password" autocomplete="current-password" maxlength="1024" required></label><label><input type="checkbox" name="confirm" value="yes" required>対象・削除方式を確認し、削除に同意します</label><button>アカウントを削除する</button></form></article>',"admin");
}
async function deleteStoppedAccount(env,session,form,request){
 const db=env.DB;
 if(!productionReady(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const id=form.get("id"),email=form.get("expected_email"),role=form.get("expected_role"),mode=form.get("expected_mode"),current=form.get("current");
 if(!safeId(id)||id===session.id||!validEmail(email)||!["member","admin"].includes(role)||!["purge","archive"].includes(mode)||form.get("confirm")!=="yes"||typeof current!=="string"||encoder.encode(current).length>1024)return json({error:"Invalid deletion confirmation"},400);
 if(deletionConfirmEnabled(env)){
 const expiry=form.get("impact_expiry"),token=form.get("impact_proof"),now=Math.floor(Date.now()/1000);
 if(!/^\d{10}$/.test(expiry||"")||Number(expiry)<now||Number(expiry)>now+300||!/^[a-f0-9]{64}$/.test(token||"")||form.get("impact_email")!==email)return json({error:"Fresh deletion impact confirmation required"},409);
 const target=await db.prepare("SELECT id,email,role,mode FROM account_deletion_candidates WHERE id=? AND email=? AND role=? AND mode=?").bind(id,email,role,mode).first();
 if(!target)return json({error:"Account changed"},409);
 const counts=await accountDeletionImpact(db,id,true);
 if(!await equalSecret(token,await deletionProof(request,session,target,Number(expiry),counts)))return json({error:"Deletion impact changed; reopen confirmation"},409);
 }
 if(!await limit(db,"account-deletion:"+session.id,5))return json({error:"Too many attempts"},429);
 const actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND role='admin' AND status='active' AND "+ADMIN_GUARD).bind(session.id,session.id).first();
 if(!actor||!await verifyPassword(current,actor.password_hash,env))return json({error:"Current password incorrect"},403);
 const result=await db.prepare("INSERT INTO account_deletions(account_id,mode,actor_id) SELECT id,mode,? FROM account_deletion_candidates WHERE id=? AND email=? AND role=? AND mode=? AND id<>? AND "+ADMIN_GUARD+" AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND password_hash=?) RETURNING 1 AS affected").bind(session.id,id,email,role,mode,session.id,session.id,session.id,actor.password_hash).all();
 if(!oneAffected(result))return page("accountDelete","状態または削除方式が変更されました。対象一覧から確認し直してください。",409,adminBack,"admin");
 return redirect(role==="admin"?"/admin/administrators":"/admin/accounts");
}

async function adminPage(db,message="",status=200,testEnabled=false,issued="",canDelete=false,mailLogin=false){
 const rows=(await db.prepare("SELECT a.id,a.email,a.member_id,a.role,a.status,CASE WHEN d.account_id IS NULL THEN 0 ELSE 1 END AS archived FROM accounts a LEFT JOIN account_deletions d ON d.account_id=a.id ORDER BY a.role,a.email").all()).results;
 let members=[],warning="";try{members=await publishedMembers();}catch{warning="<p>公開メンバー情報を取得できません。アカウント発行は停止中です。</p>";}
 let eligible=members.filter(m=>!rows.some(a=>a.member_id===m.id));
 if(mailLogin){const {memberMailAddress}=await import("./mail-routing.mjs");eligible=eligible.flatMap(m=>{try{return [{...m,loginAddress:memberMailAddress(m.id)}]}catch{return []}});}

 const labels={active:"有効",invited:"初回設定待ち",suspended:"利用停止"};
 const list=rows.filter(a=>!a.archived).map(a=>'<article><strong>'+esc(members.find(m=>m.id===a.member_id)?.name||a.member_id||"運営管理者")+'</strong><p>'+esc(a.email)+'<br>'+esc(a.role==="admin"?"管理者":labels[a.status]||a.status)+'</p>'+memberEmailEditor(a,testEnabled&&!(mailLogin&&a.email.toLowerCase().endsWith("@poppoo.jp")))+accountDeleteLink(a,canDelete&&testEnabled&&a.role==="member")+(testEnabled&&a.role==="member"&&a.status==="invited"?'<form method="post" action="/admin/invite"><input type="hidden" name="id" value="'+esc(a.id)+'"><button>招待コードを発行・再発行</button></form>':"")+(testEnabled&&a.role==="member"&&a.status!=="invited"?'<form method="post" action="/admin/reset-account"><input type="hidden" name="id" value="'+esc(a.id)+'"><label><input type="checkbox" name="confirm" value="yes" required>本人確認済み・旧パスワードと全セッションを無効にする</label><button>'+(a.status==="suspended"?"利用再開・再招待":"パスワード再設定・再招待")+'</button></form>':"")+(a.role==="member"&&a.status!=="suspended"?'<form method="post" action="/admin/suspend"><input type="hidden" name="id" value="'+esc(a.id)+'"><label><span>利用停止を実行する場合のみ押してください</span><button>利用停止・セッション失効</button></label></form>':"")+'</article>').join("");
 const form=!testEnabled?"<p>アカウント発行は現在停止しています。</p>":eligible.length?'<form method="post" action="/admin/accounts"><label>公開メンバー<select name="member_id" required><option value="">選択してください</option>'+eligible.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name+(mailLogin?" / "+m.loginAddress:""))+'</option>').join("")+'</select></label>'+(mailLogin?'<p>ログイン用メールアドレスはMEMBER IDから自動設定します。転送先は本人が初回ログイン後に設定します。</p>':'<label>メールアドレス<input name="email" type="email" required maxlength="254"></label>')+'<button>アカウントを仮発行</button></form>':"<p>発行可能な公開メンバーはいません。</p>";
 return page("adminAccounts",message,status,adminBack+"<p>運営専用。"+(testEnabled?"招待機能が利用できます。":"招待機能は停止中です。")+"</p>"+(issued?'<article><h2>招待コード（24時間有効）</h2><label>一度だけ表示します<input readonly value="'+esc(issued)+'"></label><p><a href="/activate">初回設定ページ</a></p></article>':"")+"<h2>アカウント仮発行</h2>"+warning+form+"<h2>登録済みアカウント</h2>"+list+(canDelete?'<h2>削除済み（履歴保持）</h2>'+(rows.filter(a=>a.archived).map(a=>'<p>'+esc(a.role==="admin"?"運営管理者":members.find(m=>m.id===a.member_id)?.name||a.member_id)+' / '+esc(a.id)+'</p>').join("")||"<p>該当なし</p>"):""));
}
function activationPage(message="",status=200){return page("activate",message,status,'<p>運営から受け取った招待コードまたは復旧コードを入力してください。</p><form method="post" action="/activate"><label>招待コード・復旧コード<input name="token" required maxlength="64" autocomplete="off" spellcheck="false"></label><label>新しいパスワード（20文字以上）<input name="password" type="password" required minlength="20" maxlength="1024" autocomplete="new-password"></label><label>パスワード確認<input name="confirm" type="password" required minlength="20" maxlength="1024" autocomplete="new-password"></label><button>初回設定を完了</button></form><p><a href="/">ログインに戻る</a></p>');}
// Publication writes are disabled unless explicitly enabled for a controlled release test.
// Formal operation is explicitly enabled; never combine with test or recovery mode.
const productionReady=env=>env.PORTAL_PRODUCTION_ENABLED==="true"&&env.PORTAL_TEST_MODE!=="true"&&env.PORTAL_MAINTENANCE!=="true"&&env.PORTAL_RECOVERY_ENABLED!=="true"&&pepperReady(env)&&kdfConfigValid(env);
const memberModeEnabled=env=>productionReady(env)||(env.PORTAL_TEST_MODE==="true"&&env.PORTAL_PRODUCTION_ENABLED!=="true"&&env.PORTAL_MAINTENANCE!=="true"&&env.PORTAL_RECOVERY_ENABLED!=="true");
const publicationReady=env=>productionReady(env)&&env.PORTAL_PUBLICATION_ENABLED==="true"&&typeof env.GITHUB_PUBLISH_TOKEN==="string"&&env.GITHUB_PUBLISH_TOKEN.length>0;
const githubDataUrl=kind=>"https://api.github.com/repos/rinseishirasu/poppoo-official/contents/data/"+({schedule:"schedule.json",talents:"talents.json",news:"news.json",events:"events.json",projects:"projects.json"}[kind]);
const githubBaseHeaders=()=>({"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"poppoo-member-portal"});
const githubTokenFormat=env=>typeof env.GITHUB_PUBLISH_TOKEN==="string"&&/^[A-Za-z0-9_-]+$/.test(env.GITHUB_PUBLISH_TOKEN);
const githubHeaders=env=>{
 if(!githubTokenFormat(env))throw new GitHubFailure("authorization","token-format");
 return {...githubBaseHeaders(),"Authorization":"Bearer "+env.GITHUB_PUBLISH_TOKEN};
};
// Safe diagnostics: never expose response bodies, URLs, headers, tokens or raw exception messages.
class GitHubFailure extends Error {
 constructor(operation,reason,status){super("GitHub operation failed");this.operation=operation;this.reason=reason;this.status=status;}
}
async function gitFetchJson(operation,url,options){
 let res;
 try{res=await fetch(url,options)}catch(error){
 const msg=typeof error?.message==="string"?error.message:"";
 const reason=/cache field|unsupported cache mode|cache option/i.test(msg)?"cache-option":/header|ByteString|ISO-8859|invalid character/i.test(msg)?"header-format":/redirect/i.test(msg)?"redirect":/timeout|timed out/i.test(msg)?"timeout":"transport";
 throw new GitHubFailure(operation,reason);
 }
 if(!res.ok)throw new GitHubFailure(operation,res.status>=300&&res.status<400?"redirect":"http",res.status);
 try{return await res.json()}catch{throw new GitHubFailure(operation,"invalid-json")}
}
function safeGitDiagnostic(error){
 if(!(error instanceof GitHubFailure))return {};
 return {githubOperation:error.operation,githubReason:error.reason,...(Number.isInteger(error.status)&&error.status>=100&&error.status<=599?{githubStatus:error.status}:{})};
}
async function githubDataset(env,kind,ref="main"){
 if(!["schedule","talents","news","events","projects"].includes(kind)||!publicationReady(env))throw Error("Publication disabled");
 const operation="dataset-"+kind;
 const f=await gitFetchJson(operation,githubDataUrl(kind)+"?ref="+encodeURIComponent(ref),{headers:githubHeaders(env),redirect:"manual",cache:"no-store"});
 if(!f||f.encoding!=="base64"||typeof f.content!=="string"||f.content.length>1500000||!/^[a-f0-9]{40}$/.test(f.sha||""))throw new GitHubFailure(operation,"invalid-response");
 let data;try{data=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0))))}catch{throw new GitHubFailure(operation,"invalid-dataset")}
 if(!Array.isArray(data)||data.some(x=>!x||typeof x!=="object"||Array.isArray(x)))throw new GitHubFailure(operation,"invalid-dataset");
 return {data,sha:f.sha};
}
// Reserve mail addresses only from the authoritative, saved HP registry.
async function syncRegisteredMemberMail(env){
 if(env.POPPOO_MAIL_RESERVATION_ENABLED!=="true"||!publicationReady(env))return;
 const {data}=await githubDataset(env,"talents");
 const {reserveRegistryMail}=await import("./mail-registry.mjs");
 const result=await reserveRegistryMail(env.DB,data);
 if(result.some(row=>row.state==="blocked"))console.warn("Mail reservation requires review",result.filter(row=>row.state==="blocked").length);
 if(env.POPPOO_MAIL_LIFECYCLE_ENABLED==="true"&&env.POPPOO_MAIL_ROUTING_ENABLED==="true"){
  // Retired recipients are ineligible even if personal provider stop fails.
  try{
   const {syncIneligibleCommonRoutes}=await import("./mail-common-provider.mjs"),commonStatus=await syncIneligibleCommonRoutes(env,undefined,data);
   if(commonStatus.review)console.warn("Common mail lifecycle requires review",commonStatus.review);
  }catch{console.warn("Common mail lifecycle requires review");}
  const {syncMailLifecycle}=await import("./mail-lifecycle.mjs"),status=await syncMailLifecycle(env,data);
  if(status.review)console.warn("Mail lifecycle requires review",status.review);
 }
}
function encodeGitHubJson(data){
 const bytes=encoder.encode(JSON.stringify(data,null,2)+"\n");
 if(bytes.length>900000)throw Error("Dataset too large");
 let binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(binary);
}
// Only explicitly member-created, currently published records can be changed by members.
const scheduleUuid=id=>typeof id==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
// Participation is independent of ownership: collabs are administered centrally.
const scheduleParticipantIds=s=>[...new Set((Array.isArray(s?.memberIds)?s.memberIds:s?.memberId?[s.memberId]:[]).filter(id=>typeof id==="string"&&/^[A-Za-z0-9_-]+$/.test(id)))];
const scheduleIsCollab=s=>s?.format==="collab"||scheduleParticipantIds(s).length+(Array.isArray(s?.guests)?s.guests.filter(g=>typeof g?.name==="string"&&g.name.trim()).length:0)>1;
const scheduleOwned=(s,session)=>s?.scheduleSource==="member"&&s.published===true&&s.memberId===session.member_id&&scheduleUuid(s.id)&&!scheduleIsCollab(s)&&(s.format===undefined||s.format==="solo")&&(s.memberIds===undefined||(Array.isArray(s.memberIds)&&s.memberIds.length===1&&s.memberIds[0]===s.memberId))&&(s.guests===undefined||(Array.isArray(s.guests)&&s.guests.length===0));
const scheduleRelated=(s,member,uniqueName)=>s?.published===true&&(Array.isArray(s.memberIds)||s.memberId?scheduleParticipantIds(s).includes(member.id):uniqueName&&s.talent===member.name);
async function buildScheduleCommit(env,head,data){
 const blob=await gitBlob(env,encodeGitHubJson(data));
 const tree=await gitCall(env,"/git/trees","POST",{base_tree:head.tree,tree:[{path:"data/schedule.json",mode:"100644",type:"blob",sha:blob}]});
 if(!shaValid(tree.sha))throw Error("Invalid schedule tree");
 const commit=await gitCall(env,"/git/commits","POST",{message:"Update member schedule via portal",tree:tree.sha,parents:[head.sha]});
 if(!shaValid(commit.sha))throw Error("Invalid schedule commit");
 return commit.sha;
}
// D1 CURRENT_TIMESTAMP is UTC. Convert only at presentation, not in storage or expiry checks.
function displayJst(value){
 if(typeof value!=="string")return "日時不明";
 const m=value.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d{1,3})?(Z)?$/);
 if(!m)return "日時不明";
 const normalized=m[1]+"T"+m[2]+(m[3]||"")+"Z";
 const d=new Date(normalized);
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,19)!==m[1]+"T"+m[2])return "日時不明";
 const local=new Date(d.getTime()+9*3600000);
 if(!Number.isFinite(local.getTime()))return "日時不明";
 return local.toISOString().slice(0,19).replace("T"," ")+" JST";
}
const jstDate=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
function validScheduleDate(s){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+"T00:00:00Z");
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s&&s>=jstDate();
}
// Phase 4-B: reuse a member's own published solo records as templates.
function scheduleTemplateCandidate(data,session,id){
 if(!scheduleUuid(id))return null;
 const matches=data.filter(s=>s.id===id&&scheduleOwned(s,session));
 if(matches.length!==1)return null;
 const source=matches[0];
 if(typeof source.title!=="string"||typeof source.platform!=="string"||typeof source.time!=="string"||!source.title.trim()||!source.platform.trim()||source.title.length>150||source.platform.length>80||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(source.time))return null;
 return {date:"",time:source.time,title:source.title,platform:source.platform,url:typeof source.url==="string"&&collabUrl(source.url)?source.url:""};
}
function scheduleDuplicate(data,member,uniqueName,values,excludeId){
 return data.some(s=>s.id!==excludeId&&scheduleRelated(s,member,uniqueName)&&s.date===values.date&&s.time===values.time&&String(s.title||"").trim()===values.title&&String(s.platform||"REALITY").trim()===values.platform);
}
function scheduleFields(s={}){
 const fields=[["date","配信日","date",10],["time","開始時刻（日本時間）","time",5],["title","配信タイトル","text",150],["platform","配信プラットフォーム","text",80],["url","配信先URL（任意）","url",500]];
 return fields.map(([k,label,type,max])=>'<label>'+label+'<input name="'+k+'" type="'+type+'" maxlength="'+max+'" value="'+esc(typeof s[k]==="string"?s[k]:k==="platform"?"REALITY":"")+'" '+(k==="url"?"":"required")+(k==="date"?' min="'+jstDate()+'"':"")+'></label>').join("");
}
const COLLAB_PREFIX="[POPPŌ コラボ配信申請 v1]\n";
const COLLAB_V2="[POPPŌ コラボ配信申請 v2]\n";
const isCollabV2=row=>row?.kind==="other"&&typeof row.body==="string"&&row.body.startsWith(COLLAB_V2);
const isCollabApplication=row=>isCollabV2(row)||row?.kind==="other"&&typeof row.body==="string"&&row.body.startsWith(COLLAB_PREFIX);
const applicationLabel=row=>isCollabApplication(row)?"コラボ配信申請":applicationKinds[row.kind]||row.kind;
const applicationBody=row=>{
 if(isCollabV2(row)){try{const p=JSON.parse(row.body.slice(COLLAB_V2.length));return [p.date+" "+p.time+" JST",p.title,p.platform,p.url||"配信先未指定","ぽっぽー参加者: "+p.memberIds.join(" / "),"外部参加者: "+p.guests.map(g=>g.name+(g.url?" ("+g.url+")":"")).join(" / ")].join("\n");}catch{return "申請データを確認してください。";}}
 return isCollabApplication(row)?row.body.slice(COLLAB_PREFIX.length):row.body;
};
function collabUrl(value){
 if(!value)return true;
 if(typeof value!=="string"||value.length>500||!/^https?:\/\/[^/\s\\]/i.test(value)||/[\s\\\x00-\x1f\x7f]/.test(value))return false;
 try{const u=new URL(value);return ["https:","http:"].includes(u.protocol)&&!!u.hostname&&!u.username&&!u.password;}catch{return false;}
}
function collabPayload(form,member,members){
 const fields=["date","time","title","platform","url"],limits={date:10,time:5,title:150,platform:80,url:500},v={};
 for(const k of fields){const x=form.get(k);if(typeof x!=="string"||x.length>limits[k]||/[\x00-\x1f\x7f]/.test(x))return null;v[k]=x.trim();}
 if(!member||typeof member.name!=="string"||!member.name.trim()||!validScheduleDate(v.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)||!v.title||!v.platform||!collabUrl(v.url)||form.get("confirm")!=="yes")return null;
 const ids=[],guests=[];
 for(let i=0;i<5;i++){
 const id=form.get("participant_"+i);if(typeof id!=="string")return null;if(!id)continue;
 if(id===member.id||ids.includes(id)||!members.some(m=>m.id===id&&m.published===true))return null;ids.push(id);
 }
 for(let i=0;i<3;i++){
 const name=form.get("guest_name_"+i),url=form.get("guest_url_"+i);
 if(typeof name!=="string"||typeof url!=="string"||name.length>80||url.length>500||/[\x00-\x1f\x7f]/.test(name)||/[\x00-\x1f\x7f]/.test(url))return null;
 if(!name.trim()&&!url.trim())continue;
 if(!name.trim()||!collabUrl(url.trim())||guests.some(g=>g.name===name.trim()))return null;
 guests.push({name:name.trim(),url:url.trim()});
 }
 if(!ids.length&&!guests.length)return null;
 const body=COLLAB_V2+JSON.stringify({...v,memberIds:[member.id,...ids.sort()],guests:guests.sort((a,b)=>a.name.localeCompare(b.name,"ja"))});
 return body.length<=1000?body:null;
}
function collabForm(member,members){
 const options='<option value="">選択しない</option>'+members.filter(m=>m.published===true&&m.id!==member.id).map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join("");
 return '<section class="portal-section"><h2>コラボ配信申請</h2><p class="portal-notice">申請者は参加者に自動追加されます。参加者全員の同意を得てから申請してください。運営が内容を確認して承認すると公式HPに公開されます。</p><form method="post" action="/schedule/collab">'+scheduleFields()+'<h3>ぽっぽー内の参加メンバー（最大5名追加）</h3>'+Array.from({length:5},(_,i)=>'<label>参加メンバー '+(i+1)+'<select name="participant_'+i+'">'+options+'</select></label>').join("")+'<h3>外部の参加者（最大3名）</h3>'+Array.from({length:3},(_,i)=>'<details '+(i===0?"open":"")+'><summary>外部参加者 '+(i+1)+'</summary><label>活動名<input name="guest_name_'+i+'" maxlength="80"></label><label>公式リンク（任意）<input type="url" name="guest_url_'+i+'" maxlength="500"></label></details>').join("")+'<p>申請全体は1,000文字以内です。長いリンクを複数登録する場合は運営へご相談ください。</p><label><input type="checkbox" name="confirm" value="yes" required>参加者全員の同意と公開予定の内容を確認しました</label><button>コラボ配信を申請</button></form></section>';
}
async function submitCollab(env,session,form){
 const members=await publishedMembers(env),member=members.find(m=>m.id===session.member_id),body=collabPayload(form,member,members);
 if(body===null)return json({error:"Invalid collaboration request; verify date, participants, URLs, consent and total length"},400);
 const result=await env.DB.prepare("INSERT INTO member_applications(id,account_id,kind,body) SELECT ?,?,'other',? WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND member_id=? AND role='member' AND status='active') AND (SELECT COUNT(*) FROM member_applications WHERE account_id=? AND status='pending')<10 AND NOT EXISTS(SELECT 1 FROM member_applications WHERE account_id=? AND kind='other' AND body=? AND status IN ('pending','accepted')) RETURNING 1 AS affected").bind(crypto.randomUUID(),session.id,body,session.id,session.member_id,session.id,session.id,body).all();
 if(!oneAffected(result))return json({error:"Request unavailable, already submitted, or pending limit reached"},409);
 return redirect("/applications");
}
const recurringScheduleEnabled=env=>env.PORTAL_STREAMING_RECURRING_ENABLED==="true"&&publicationReady(env);
async function recurringScheduleAccess(env,session){
 if(!recurringScheduleEnabled(env)||session?.role!=="member"||!memberModeEnabled(env))return false;
 const active=await env.DB.prepare("SELECT id FROM accounts a WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND COALESCE((SELECT state FROM member_lifecycle_history WHERE member_id=a.id ORDER BY revision DESC LIMIT 1),'active')='active'").bind(session.id,session.member_id).first();
 if(!active)return false;
 const {data}=await githubDataset(env,"talents"),matches=data.filter(x=>x?.id===session.member_id);
 return matches.length===1&&matches[0].published===true&&matches[0].isRetired!==true&&typeof matches[0].name==="string"&&!!matches[0].name.trim();
}
// Cron publication is a separate explicit opt-in. Keep it OFF until
// lifecycle cleanup and the final release are validated.
const recurringAutoPublicationEnabled=env=>recurringScheduleEnabled(env)&&env.POPPOO_STREAMING_AUTO_PUBLICATION_ENABLED==="true";
async function recurringPublicationSnapshot(env){
 const store=await import("./streaming-recurring-store.mjs"),exceptions=await import("./streaming-recurring-exceptions.mjs");
 if(!await store.recurringRulesSchemaReady(env.DB)||!await exceptions.recurringExceptionsSchemaReady(env.DB))throw Error("Recurring schema unavailable");
 const head=await gitHead(env),[s,t]=await Promise.all([githubDataset(env,"schedule",head.sha),githubDataset(env,"talents",head.sha)]);
 const {readRecurringEligibleOwners,readInactiveRecurringRules,readRecurringEpochs}=await import("./streaming-recurring-publication.mjs");
 const active=await readRecurringEligibleOwners(env.DB),inactiveRules=await readInactiveRecurringRules(env.DB,t.data),epochs=await readRecurringEpochs(env.DB);
 const owners=[];
 for(const session of active){
  const matches=t.data.filter(x=>x?.id===session.member_id);
  if(matches.length!==1||matches[0].published!==true||matches[0].isRetired===true)continue;
  const rules=await store.listRecurringRules(env.DB,session);
  const dates=await exceptions.listRecurringExceptions(env.DB,session,jstDate());
  owners.push({memberId:session.member_id,eligible:true,rules,exceptions:dates.filter(e=>e.skipped).map(e=>({ruleId:e.ruleId,date:e.date}))});
 }
 return {head,registry:t.data,schedules:s.data,owners,inactiveRules,epochs};
}
async function runRecurringSchedulePublication(env){
 if(!recurringAutoPublicationEnabled(env))return;
 const {publishRecurringBatch}=await import("./streaming-recurring-publication.mjs");
 const result=await publishRecurringBatch({
  enabled:()=>recurringAutoPublicationEnabled(env),
  readSnapshot:()=>recurringPublicationSnapshot(env),
  prepare:(head,rows)=>buildScheduleCommit(env,head,rows),
  clock:()=>Date.now(),
  publish:async(candidate,expectedHead)=>{
   if(!recurringAutoPublicationEnabled(env)||(await gitHead(env)).sha!==expectedHead)return false;
   const result=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:candidate,force:false});
   return result.object?.sha===candidate;
  }
 });
 if(result.status==="uncertain")console.warn("Recurring schedule publication requires verification");
}
async function mutateStreamingSession(env,session,form,path){
 if(env.POPPOO_STREAMING_SESSION_ENABLED!=="true")return json({error:"Not found"},404);
 if(!await recurringScheduleAccess(env,session))return json({error:"Forbidden"},403);
 if(path==="/schedule/live/url")return mutateStreamingUrl(env,session,form);
 const {validateStreamingCommandForm}=await import("./streaming-session-command.mjs");
 if(!validateStreamingCommandForm(form,path))return json({error:"Invalid command or missing confirmation"},400);
 const store=await import("./streaming-session-store.mjs");
 if(path==="/schedule/live/adhoc"){
  if(form.getAll("requestId").length!==1)return json({error:"Invalid command"},400);
  try{await store.startAdHocStreaming(env.DB,session,form.get("requestId"));return redirect("/schedule#live-control");}
  catch{return page("schedule","配信を開始できませんでした。現在の状態を確認してください。",409,'<p><a href="/schedule#live-control">配信管理へ戻る</a></p>');}
 }
 const fields=["id","requestId","expectedRevision","revision"];
 if(path==="/schedule/live/extend")fields.push("minutes");
 if(fields.some(k=>form.getAll(k).length!==1||typeof form.get(k)!=="string")||!/^(0|[1-9][0-9]{0,15})$/.test(form.get("expectedRevision")))return json({error:"Invalid command"},400);
 const id=form.get("id");
 if(/^adhoc-[a-f0-9-]{36}$/.test(id)){
  if(path==="/schedule/live/start")return json({error:"Invalid command"},400);
  try{
   const active=await store.readActiveStreamingSession(env.DB,session);
   if(!active||active.scheduleId!==id)return json({error:"Session unavailable"},409);
   await store.changeStreamingSession(env.DB,session,{id,memberId:session.member_id,published:true},{state:path.endsWith("/end")?"ended":"extend",requestId:form.get("requestId"),expectedRevision:Number(form.get("expectedRevision")),minutes:Number(form.get("minutes"))});
   return redirect("/schedule#live-control");
  }catch{return page("schedule","配信状態を更新できませんでした。",409,'<p><a href="/schedule#live-control">配信管理へ戻る</a></p>');}
 }
 const head=await gitHead(env),[s,t]=await Promise.all([githubDataset(env,"schedule",head.sha),githubDataset(env,"talents",head.sha)]);
 const members=t.data.filter(m=>m.id===session.member_id),matches=s.data.filter(x=>x.id===form.get("id"));
 if(members.length!==1||members[0].published!==true||members[0].isRetired===true||matches.length!==1||matches[0].memberId!==session.member_id||matches[0].published!==true||matches[0].recurrenceCancelled===true||matches[0].cancelled===true||form.get("revision")!==s.sha)return json({error:"Schedule changed or unavailable"},409);
 const schedule=matches[0],now=Date.now();
 if(schedule.scheduleSource==="recurring"){
  const {readRecurringEpochs,recurringOccurrenceAuthorityCurrent}=await import("./streaming-recurring-publication.mjs");
  if(!recurringOccurrenceAuthorityCurrent(schedule,await readRecurringEpochs(env.DB)))return json({error:"Recurring authority changed"},409);
 }
 const {estimateStreamingStatus}=await import("./streaming-status.mjs");
 // Only occurrences with a known interval may be started or ended here.
 // Allow starting up to 60 minutes before the scheduled start.
 const start=Date.parse(schedule.date+"T"+schedule.time+":00+09:00");
 if(path!=="/schedule/live/extend"&&path!=="/schedule/live/end"&&(!["scheduled","estimated"].includes(estimateStreamingStatus(schedule,now))||now<start-3600000))return json({error:"Outside start window"},409);
 if(!await recurringScheduleAccess(env,session)||(await gitHead(env)).sha!==head.sha)return json({error:"Schedule changed"},409);
 const {changeStreamingSession}=await import("./streaming-session-store.mjs");
 try{
 const result=await changeStreamingSession(env.DB,session,schedule,{state:path.endsWith("/start")?"started":path.endsWith("/end")?"ended":"extend",requestId:form.get("requestId"),expectedRevision:Number(form.get("expectedRevision")),minutes:path.endsWith("/extend")?Number(form.get("minutes")):undefined},now);
 return form.get("returnTo")==="schedule"?redirect("/schedule#live-control"):json({ok:true,...result});
 }catch{return json({error:"Streaming command unavailable or conflicting"},409);}
}
async function mutateStreamingUrl(env,session,form){
 const fields=["id","requestId","sessionRevision","urlRevision","url"];
 if(fields.some(k=>form.getAll(k).length!==1||typeof form.get(k)!=="string"))return json({error:"Invalid URL command"},400);
 const number=k=>/^(0|[1-9][0-9]{0,15})$/.test(form.get(k))&&Number.isSafeInteger(Number(form.get(k)));
 if(!number("sessionRevision")||!number("urlRevision")||Number(form.get("sessionRevision"))<1||form.get("url").length>500)return json({error:"Invalid URL command"},400);
 const {normalizeRealityStreamUrl}=await import("./reality-stream-url.mjs");
 if(form.get("url").trim()&&!normalizeRealityStreamUrl(form.get("url")))return page("schedule","REALITYの配信共有URLを確認してください。",400,'<p><a href="/schedule#live-control">配信管理へ戻る</a></p>');
 try{
  const state=await import("./streaming-session-store.mjs"),urls=await import("./streaming-session-url-store.mjs");
  const active=await state.readActiveStreamingSession(env.DB,session);
  if(!active||active.scheduleId!==form.get("id")||active.revision!==Number(form.get("sessionRevision")))return json({error:"Session changed or unavailable"},409);
  if(!active.scheduleId.startsWith("adhoc-")){
   const {data}=await githubDataset(env,"schedule");
   const matches=data.filter(s=>s.id===active.scheduleId);
   if(matches.length!==1||matches[0].memberId!==session.member_id||matches[0].published!==true||matches[0].cancelled===true||matches[0].recurrenceCancelled===true)return json({error:"Schedule unavailable"},409);
   if(matches[0].scheduleSource==="recurring"){
    const {readRecurringEpochs,recurringOccurrenceAuthorityCurrent}=await import("./streaming-recurring-publication.mjs");
    if(!recurringOccurrenceAuthorityCurrent(matches[0],await readRecurringEpochs(env.DB)))return json({error:"Recurring authority changed"},409);
   }
  }
  if(!await recurringScheduleAccess(env,session))return json({error:"Forbidden"},403);
  await urls.changeStreamingUrl(env.DB,session,{scheduleId:active.scheduleId,requestId:form.get("requestId"),sessionRevision:active.revision,expectedRevision:Number(form.get("urlRevision")),url:form.get("url")});
  return redirect("/schedule#live-control");
 }catch{return page("schedule","視聴URLを更新できませんでした。最新の配信状態を確認してください。",409,'<p><a href="/schedule#live-control">配信管理へ戻る</a></p>');}
}
async function mutateRecurringOccurrence(env,session,form){
 if(!await recurringScheduleAccess(env,session))return json({error:"Forbidden"},403);
 const store=await import("./streaming-recurring-store.mjs"),occurrence=await import("./streaming-recurring-occurrence.mjs");
 if(!await store.recurringRulesSchemaReady(env.DB))return json({error:"Recurring schema unavailable"},503);
 const head=await gitHead(env),[s,t]=await Promise.all([githubDataset(env,"schedule",head.sha),githubDataset(env,"talents",head.sha)]);
 const matches=t.data.filter(m=>m.id===session.member_id);
 if(matches.length!==1||matches[0].published!==true||matches[0].isRetired===true||form.get("revision")!==s.sha)return json({error:"Schedule changed or unavailable"},409);
 const fields=["id","action","confirm","revision"];
 if(fields.some(k=>form.getAll(k).length!==1||typeof form.get(k)!=="string")||form.get("confirm")!=="yes")return json({error:"Invalid occurrence request"},400);
 const rules=await store.listRecurringRules(env.DB,session),action=form.get("action");
 if(action==="edit"&&["date","time","duration","title"].some(k=>form.getAll(k).length!==1||typeof form.get(k)!=="string"))return json({error:"Invalid occurrence fields"},400);
 let next;
 try{next=occurrence.changeRecurringOccurrence({data:s.data,member:matches[0],rules,id:form.get("id"),action,values:{date:form.get("date"),time:form.get("time"),durationMinutes:Number(form.get("duration")),title:form.get("title")},now:Date.now()});}
 catch{return json({error:"Occurrence unavailable or conflicting"},409);}
 const commit=await buildScheduleCommit(env,head,next);
 if(!await recurringScheduleAccess(env,session)||(await gitHead(env)).sha!==head.sha||JSON.stringify(await store.listRecurringRules(env.DB,session))!==JSON.stringify(rules))return json({error:"Publication conflict; reload schedule"},409);
 try{const result=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:commit,force:false});if(result.object?.sha!==commit)throw Error("Unconfirmed ref");}
 catch{return page("schedule","公開結果を確認できませんでした。最新の配信予定を確認してください。",409,'<p><a href="/schedule">配信予定を再読み込み</a></p>');}
 return redirect("/schedule");
}
async function recurringSchedulePage(env,session,form=null,saved=false,exception=false){
 if(!await recurringScheduleAccess(env,session))return json({error:"Forbidden"},403);
 const store=await import("./streaming-recurring-store.mjs");
 if(!await store.recurringRulesSchemaReady(env.DB))return page("schedule","定時配信管理は準備中です。",503,'<p><a href="/schedule">配信予定へ戻る</a></p>');
 const ui=await import("./streaming-recurring-ui.mjs"),exceptions=await import("./streaming-recurring-exceptions.mjs");
 const exceptionReady=await exceptions.recurringExceptionsSchemaReady(env.DB);
 if(form&&exception){
  if(!exceptionReady)return page("schedule","例外日管理は準備中です。",503,'<p><a href="/schedule/recurring">設定画面へ戻る</a></p>');
  let input;try{input=ui.recurringExceptionFormInput(form);}catch{return page("schedule","設定内容を確認してください。",400,'<p><a href="/schedule/recurring">設定画面へ戻る</a></p>');}
  try{await exceptions.saveRecurringException(env.DB,session,input);}catch{return page("schedule","保存できませんでした。最新の設定を確認してください。",409,'<p><a href="/schedule/recurring">設定画面へ戻る</a></p>');}
  return redirect("/schedule/recurring?saved=1");
 }
 if(form){
  let parsed;
  try{parsed=ui.recurringRuleFormInput(form,session.member_id);}catch{return page("schedule","設定内容を確認してください。",400,'<p><a href="/schedule/recurring">設定画面へ戻る</a></p>');}
  try{await store.saveRecurringRule(env.DB,session,parsed.input,parsed.expectedRevision);}catch{return page("schedule","保存できませんでした。最新の設定を確認してください。",409,'<p><a href="/schedule/recurring">設定画面へ戻る</a></p>');}
  return redirect("/schedule/recurring?saved=1");
 }
 const rules=await store.listRecurringRules(env.DB,session);
 return page("schedule",saved?"定時配信設定を保存しました。":"",200,ui.recurringRulePageContent(rules,jstDate(),exceptionReady?await exceptions.listRecurringExceptions(env.DB,session,jstDate()):null));
}
async function schedulePage(env,session,success=false,params=new URLSearchParams()){
 let data,sha="",member,members=[],legacyCount=0,enabled=publicationReady(env);
 if(enabled){
 const head=await gitHead(env);
 const [s,t]=await Promise.all([githubDataset(env,"schedule",head.sha),githubDataset(env,"talents",head.sha)]);
 data=s.data;sha=s.sha;members=t.data.filter(m=>m?.published===true);member=members.find(m=>m.id===session.member_id);
 legacyCount=t.data.filter(m=>m.published===true&&m.name===member?.name).length;
 }else{
 const [s,t]=await Promise.all([fetch("https://rinseishirasu.github.io/poppoo-official/data/schedule.json",{cache:"no-store"}),publishedMembers()]);
 if(!s.ok)throw Error("Schedule unavailable");data=await s.json();if(!Array.isArray(data))throw Error("Invalid schedule");
 members=t;member=t.find(m=>m.id===session.member_id);legacyCount=t.filter(m=>m.name===member?.name).length;
 }
 if(!member)return page("schedule","公開プロフィールが見つかりません。",404,'<a href="/">ダッシュボードに戻る</a>');
 const owned=data.filter(s=>scheduleOwned(s,session));
 const legacy=data.filter(s=>scheduleRelated(s,member,legacyCount===1)&&!scheduleOwned(s,session));
 const revision='<input type="hidden" name="revision" value="'+esc(sha)+'">';
 const templateId=params.get("template")||"",candidate=enabled&&templateId?scheduleTemplateCandidate(data,session,templateId):null;
 const templates=owned.filter(s=>scheduleTemplateCandidate(data,session,s.id)).sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.time).localeCompare(String(a.time))).slice(0,30);
 const templatePicker=enabled&&templates.length?'<details'+(templateId?' open':'')+'><summary>登録済みの配信予定をテンプレートとして利用</summary><p>本人のソロ配信から入力候補を作成します。日付を選び、内容を確認するまで公開されません。</p><form method="get" action="/schedule"><label>元の配信予定<select name="template" required><option value="">選択してください</option>'+templates.map(s=>'<option value="'+esc(s.id)+'"'+(s.id===templateId?' selected':'')+'>'+esc(s.date+" "+s.time+" "+s.title)+'</option>').join("")+'</select></label><button>入力候補を作成</button></form></details>':"";
 const templateNotice=templateId?(candidate?'<p class="portal-notice">テンプレートから作成した入力候補です。配信日を指定し、必要に応じて各項目を変更してください。</p>':'<p class="portal-notice" role="status">テンプレートを取得できませんでした。新規登録フォームをご利用ください。</p>'):"";
 const form=enabled?(recurringScheduleEnabled(env)?'<p><a href="/schedule/recurring">定時配信管理を開く</a></p>':"")+templatePicker+templateNotice+'<form method="post" action="/schedule/save">'+revision+scheduleFields(candidate||{})+(candidate?'<input type="hidden" name="templateId" value="'+esc(templateId)+'"><label><input type="checkbox" name="templateConfirm" value="yes" required>候補内容と配信日を確認しました</label>':"")+'<button>配信予定を公開登録</button></form>':'<p class="portal-notice">公開登録・更新は現在停止しています。</p>';
 const rows=owned.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.time).localeCompare(String(b.time))).map(s=>'<article><strong>'+esc(s.date)+' '+esc(s.time)+' '+esc(s.title)+'</strong><p>'+esc(s.platform||"")+'</p>'+(enabled?'<details><summary>編集する</summary><form method="post" action="/schedule/save">'+revision+'<input type="hidden" name="id" value="'+esc(s.id)+'">'+scheduleFields(s)+'<button>変更を公開</button></form></details><form method="post" action="/schedule/delete">'+revision+'<input type="hidden" name="id" value="'+esc(s.id)+'"><label><input type="checkbox" name="confirm" value="yes" required>この配信予定を削除する</label><button>公開予定を削除</button></form>':"")+'</article>').join("");
 let recurringRows="";
 if(enabled&&recurringScheduleEnabled(env)&&await recurringScheduleAccess(env,session)){
  const store=await import("./streaming-recurring-store.mjs"),occurrence=await import("./streaming-recurring-occurrence.mjs"),ui=await import("./streaming-recurring-ui.mjs");
  if(await store.recurringRulesSchemaReady(env.DB)){
   const rules=await store.listRecurringRules(env.DB,session);
   recurringRows=ui.recurringOccurrencePageContent(data.filter(s=>occurrence.ownRecurringOccurrence(s,session.member_id,rules)&&Date.parse(s.date+"T"+s.time+":00+09:00")>Date.now()),sha);
  }
 }
 let liveControl="";
 if(enabled&&env.POPPOO_STREAMING_SESSION_ENABLED==="true"&&await recurringScheduleAccess(env,session)){
  try{
   const store=await import("./streaming-session-store.mjs"),status=await import("./streaming-status.mjs"),ui=await import("./streaming-session-ui.mjs");
   const now=Date.now(),active=await store.readActiveStreamingSession(env.DB,session,now);
   const candidates=owned.filter(s=>s.memberId===session.member_id&&typeof s.id==="string"&&!s.id.startsWith("adhoc-")&&["scheduled","estimated"].includes(status.estimateStreamingStatus(s,now))&&Date.parse(s.date+"T"+s.time+":00+09:00")<=now+3600000);
   let viewing=null;
   if(active)try{const urls=await import("./streaming-session-url-store.mjs");viewing=await urls.readStreamingUrl(env.DB,session,active.scheduleId,now);}catch{}
   liveControl=ui.streamingControlContent({active,candidates,revision:sha,now,viewing,requestId:()=>crypto.randomUUID()});
  }catch{liveControl='<section id="live-control"><h2>配信コントロールセンター</h2><p>現在、配信状態を取得できません。</p></section>';}
 }
 const old=legacy.map(s=>'<article>'+esc(s.date)+' '+esc(s.time)+' '+esc(s.title)+'<p>'+(scheduleIsCollab(s)?"コラボ配信 / ":"")+'運営登録・閲覧のみ</p></article>').join("");
 return page("schedule",success?"GitHubへの更新が完了しました。公式サイトへの配信には反映時間がかかる場合があります。":"",200,'<p><a href="/">ダッシュボードに戻る</a></p><div class="portal-hero"><small>SCHEDULE</small><h2>'+esc(member.name)+'</h2><p>本人の配信予定を管理します。</p></div>'+liveControl+'<h2 id="mx-schedule-new">ソロ配信の新規登録</h2>'+form+collabForm(member,members)+'<p><a href="/applications">コラボ配信の申請状況・取り下げ</a></p><h2 id="mx-schedule-list">本人の登録済み予定</h2>'+(rows||"<p>登録はありません。</p>")+recurringRows+'<h2>既存の公開予定（運営管理）</h2>'+(old||"<p>該当する予定はありません。</p>"));
}
async function mutateSchedule(env,session,form,path){
 if(!publicationReady(env))return json({error:"Publication disabled"},403);
 const head=await gitHead(env);
 const [s,t]=await Promise.all([githubDataset(env,"schedule",head.sha),githubDataset(env,"talents",head.sha)]);
 const member=t.data.find(m=>m.id===session.member_id&&m.published===true);
 if(!member||typeof member.name!=="string"||!member.name.trim())return json({error:"Profile unavailable"},404);
 if(form.get("revision")!==s.sha)return json({error:"Schedule changed; reopen editor"},409);
 const id=form.get("id")||"",matches=id?s.data.filter(x=>x.id===id):[];
 if(id&&(matches.length!==1||!scheduleOwned(matches[0],session)))return json({error:"Schedule unavailable"},404);
 let next;
 if(path==="/schedule/delete"){
 if(!id||form.get("confirm")!=="yes")return json({error:"Confirmation required"},400);
 next=s.data.filter(x=>x.id!==id);
 }else{
 const fields=["date","time","title","platform","url"];if(fields.some(k=>typeof form.get(k)!=="string"))return json({error:"Invalid schedule fields"},400);
 const values=Object.fromEntries(fields.map(k=>[k,form.get(k).trim()]));
 if(!validScheduleDate(values.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(values.time)||!values.title||values.title.length>150||!values.platform||values.platform.length>80||values.url.length>500)return json({error:"Invalid schedule"},400);
 if(values.url){try{const u=new URL(values.url);if(!["https:","http:"].includes(u.protocol)||u.username||u.password)throw Error();}catch{return json({error:"Invalid URL"},400);}}
 const templateId=form.get("templateId");
 if(templateId!==null&&(id||form.get("templateConfirm")!=="yes"||!scheduleTemplateCandidate(s.data,session,templateId)))return json({error:"Invalid or unconfirmed template"},400);
 const uniqueName=t.data.filter(m=>m.published===true&&m.name===member.name).length===1;
 if(scheduleDuplicate(s.data,member,uniqueName,values,id))return json({error:"A matching schedule already exists; reload before registering"},409);
 const item={...(matches[0]||{}),...values,id:id||crypto.randomUUID(),memberId:session.member_id,talent:member.name,published:true,scheduleSource:"member"};
 next=id?s.data.map(x=>x.id===id?item:x):[...s.data,item];
 }
 const active=await env.DB.prepare("SELECT id FROM accounts WHERE id=? AND member_id=? AND role='member' AND status='active'").bind(session.id,session.member_id).first();
 if(!active)return json({error:"Forbidden"},403);
 let commit;
 try{commit=await buildScheduleCommit(env,head,next);const current=await gitHead(env);if(current.sha!==head.sha)return json({error:"Publication conflict; reload schedule"},409);
 const stillActive=await env.DB.prepare("SELECT id FROM accounts WHERE id=? AND member_id=? AND role='member' AND status='active'").bind(session.id,session.member_id).first();
 if(!stillActive)return json({error:"Forbidden"},403);
 }catch(error){return json({error:"Publication stopped; reload schedule before retry",...safeGitDiagnostic(error)},409);}
 // After the ref request, transport failure can be ambiguous. Recheck before any retry.
 try{const result=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:commit,force:false});if(result.object?.sha!==commit)throw Error("Unconfirmed ref");}
 catch{return page("schedule","公開結果を確認できませんでした。再登録せず、最新の配信予定を確認してください。",409,'<p><a href="/schedule">配信予定を再読み込み</a></p>');}
 return page("schedule","GitHubへの更新が完了しました。公式サイトへの反映には時間がかかる場合があります。",200,'<p><a href="/schedule#mx-schedule-list">登録済み予定を確認</a></p><p><a href="/schedule#mx-schedule-new">続けて配信予定を登録</a></p><p><a href="/member/activity">配信活動へ戻る</a></p>');
}
// Member-only records and operations. No public GitHub writes from these routes.
const applicationKinds={pause:"活動休止",resume:"活動再開",leave:"退所",other:"その他"};
const applicationStatuses={pending:"審査待ち",accepted:"受付済み",returned:"差し戻し",withdrawn:"取り下げ"};
const dateValid=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;};
const memberBack='<p><a href="/">ダッシュボードに戻る</a></p>';
const adminBack='<p><a href="/admin">運営ダッシュボードに戻る</a></p>';
const hInput=(name,value)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
const textField=(name,label,max,value="")=>'<label>'+esc(label)+'<textarea name="'+esc(name)+'" maxlength="'+max+'">'+esc(value)+'</textarea></label>';
const inputField=(name,label,max,value="")=>'<label>'+esc(label)+'<input name="'+esc(name)+'" maxlength="'+max+'" value="'+esc(value)+'" required></label>';
const confirmDelete='<label><input type="checkbox" name="confirm" value="yes" required>取り消しできないことを確認しました</label>';
const safeId=s=>typeof s==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
const getText=(form,k,max,required=false)=>{const v=form.get(k);if(typeof v!=="string")return null;const s=v.trim();return s.length>max||(required&&!s)?null:s;};
function activityFields(row={}){
 return '<label>分類<select name="kind"><option value="activity"'+(row.kind!=="anniversary"?" selected":"")+'>活動記録</option><option value="anniversary"'+(row.kind==="anniversary"?" selected":"")+'>記念日</option></select></label><label>日付<input type="date" name="event_date" value="'+esc(row.event_date||"")+'" required></label>'+inputField("title","タイトル",150,row.title||"")+textField("description","詳細",1000,row.description||"");
}
// Record publication uses the existing profile approval queue and Git publication job.
function recordPublication(row){
 if(!row||!["activity","anniversary"].includes(row.kind)||typeof row.event_date!=="string"||!dateValid(row.event_date)||typeof row.title!=="string"||!row.title.trim()||row.title.length>150)throw Error("Invalid activity");
 const record={kind:row.kind,date:row.event_date,title:row.title.trim()};
 if(row.kind==="activity"){if(typeof row.description!=="string"||row.description.length>1000)throw Error("Invalid description");record.description=row.description.trim()}
 return record;
}
function publicationRecordPatch(patch){
 if(!patch||typeof patch!=="object"||Array.isArray(patch)||!Object.hasOwn(patch,"recordPublication"))return null;
 const r=patch.recordPublication;
 if(r?.operation==="remove-badge"){
 const normalized=recordPublication({kind:r.kind,event_date:r.date,title:r.title,description:r.description});
 if(normalized.kind!=="activity"||!normalized.title.startsWith("【記念バッジ】")||normalized.description!==""||!safeId(r.claimId)||Object.keys(patch).length!==1||JSON.stringify({...normalized,operation:"remove-badge",claimId:r.claimId})!==JSON.stringify(r))throw Error("Invalid badge removal");
 return r;
 }
 if(Object.keys(patch).length!==1||!r||typeof r!=="object"||Array.isArray(r))throw Error("Invalid record patch");
 const normalized=recordPublication({kind:r.kind,event_date:r.date,title:r.title,description:r.description});
 if(JSON.stringify(normalized)!==JSON.stringify(r))throw Error("Invalid record fields");
 return normalized;
}
function annualDateKey(v){
 const m=String(v||"").match(/^(?:(\d{4})(?:年|[-/]))?(\d{1,2})(?:月|[-/])(\d{1,2})日?$/);
 return m?Number(m[2])+"-"+Number(m[3]):"";
}
function recordPublicationBase(member,record){
 if(record.operation==="remove-badge"){
 const rows=member.achievements;
 if(!Array.isArray(rows)||rows.length>500)throw Error("Invalid published achievements");
 const indexes=rows.map((x,i)=>x&&x.date===record.date&&x.title===record.title?i:-1).filter(i=>i>=0);
 if(indexes.length!==1)throw Error("Badge missing or ambiguous");
 const item=rows[indexes[0]];
 if(item.description!==""||Object.keys(item).some(k=>!["date","title","description"].includes(k)))throw Error("Badge record modified");
 return {key:"achievements",rows,removeIndex:indexes[0]};
 }
 const hidden=Array.isArray(member.hiddenSections)?member.hiddenSections:[];
 if(hidden.includes(record.kind==="activity"?"achievements":"facts"))throw Error("Section hidden");
 const key=record.kind==="activity"?"achievements":"anniversaries";
 let rows=member[key];
 if(rows!==undefined&&rows!==null&&!Array.isArray(rows))throw Error("Invalid published records");
 rows=Array.isArray(rows)?rows:[];
 if(key==="anniversaries"&&!rows.length&&typeof member.anniversary==="string"&&member.anniversary.trim())rows=[{date:member.anniversary,title:"活動記念日"}];
 if(rows.length>=500)throw Error("Published record limit");
 if(rows.some(x=>x&&x.title===record.title&&(record.kind==="activity"?x.date===record.date:annualDateKey(x.date)===annualDateKey(record.date))))throw Error("Already published");
 return {key,rows};
}
async function recordRevision(member,record){
 const {key,rows}=recordPublicationBase(member,record);
 return digest(JSON.stringify([member.id,key,rows]));
}
function recordPatchDetail(record){
 return '<p><strong>'+esc(record.operation==="remove-badge"?"記念バッジの掲載削除":record.kind==="activity"?"活動実績の追加":"その他の記念日の追加")+'</strong></p><p>'+esc(record.date)+' / '+esc(record.title)+'</p>'+(record.kind==="activity"?'<pre>'+esc(record.description)+'</pre>':'<p>毎年の記念日として日付と名称を掲載します。非公開メモは掲載しません。</p>');
}
async function submitActivityPublication(env,session,form){
 const id=form.get("id"),version=form.get("version");
 if(!safeId(id)||typeof version!=="string"||!/^[a-f0-9]{64}$/.test(version)||form.get("confirm")!=="yes")return json({error:"Invalid publication request"},400);
 const db=env.DB,row=await db.prepare("SELECT id,kind,event_date,title,description FROM member_activity WHERE id=? AND account_id=?").bind(id,session.id).first();
 if(!row||await digest(JSON.stringify([row.kind,row.event_date,row.title,row.description]))!==version)return json({error:"Record changed; reopen activity"},409);
 const member=(await publishedMembers(env)).find(m=>m.id===session.member_id);
 if(!member)return json({error:"Profile unavailable"},404);
 let record,revision;
 try{record=recordPublication(row);revision=await recordRevision(member,record)}catch{return page("activity","公開済み・非表示設定・日付などを確認してください。",409,memberBack+'<p><a href="/activity">活動記録へ戻る</a></p>')}
 const payload=JSON.stringify({recordPublication:record});
 const result=await db.prepare("INSERT INTO profile_requests(id,account_id,base_revision,patch_json,status) SELECT ?,?,?,?,'pending' WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') AND EXISTS(SELECT 1 FROM member_activity WHERE id=? AND account_id=? AND kind=? AND event_date=? AND title=? AND description=?) AND NOT EXISTS(SELECT 1 FROM profile_requests WHERE account_id=? AND status IN ('draft','pending')) RETURNING 1 AS affected").bind(crypto.randomUUID(),session.id,revision,payload,session.id,id,session.id,row.kind,row.event_date,row.title,row.description,session.id).all();
 if(!oneAffected(result))return page("activity","記録が変更されたか、審査中・下書きのプロフィール申請があります。先に申請状況を確認してください。",409,memberBack+'<p><a href="/profile">申請状況を確認</a>　<a href="/activity">活動記録へ戻る</a></p>');
 return redirect("/profile");
}
const reflectionsEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_MEMBER_REFLECTIONS_ENABLED==="true";
const memberCardsEnabled=env=>productionReady(env)&&env.PORTAL_MEMBER_CARDS_ENABLED==="true";
const validReflectionMonth=m=>typeof m==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m)&&m>="1900-01"&&m<=jstDate().slice(0,7);
const monthlyPlanEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_MONTHLY_PLAN_ENABLED==="true";
function planMonthValid(month){return typeof month==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(month)&&month>="1900-01"&&month<="9998-12";}
function planUrl(month){return "/member-support/plan?month="+encodeURIComponent(month);}
async function monthlyPlanPage(env,session,url,manager=false){
 if(!monthlyPlanEnabled(env)||!session||(!manager&&session.role!=="member")||(manager&&!managementEnabled(env)))return json({error:"Forbidden"},403);
 const db=env.DB,month=url.searchParams.get("month")??jstDate().slice(0,7);
 if(!planMonthValid(month)||url.searchParams.getAll("month").length>1)return json({error:"Invalid month"},400);
 if(manager){
 const member=url.searchParams.get("member"),slot=url.searchParams.get("slot");
 if(!safeId(member)||!["primary","deputy"].includes(slot)||["member","slot"].some(k=>url.searchParams.getAll(k).length!==1))return json({error:"Invalid scope"},400);
 const scope=await managementContactScope(db,session,member,session.id,slot);if(!scope)return json({error:"Not found"},404);
 const row=await db.prepare("SELECT body,target_days,plan_revision FROM member_plan_current_shares WHERE account_id=? AND month=? AND manager_id=? AND slot=? AND assignment_revision=?").bind(member,month,session.id,slot,scope.revision).first();
 return page("managerCenter","",200,'<p><a href="/manager">担当一覧へ戻る</a></p><h2>本人が共有した月間活動計画</h2><form method="get" action="/manager/plan">'+hInput("member",member)+hInput("slot",slot)+'<label>対象月<input type="month" name="month" value="'+esc(month)+'" required></label><button>表示</button></form>'+(row?'<p>活動日数目標：'+esc(row.target_days)+'日</p><pre>'+esc(row.body)+'</pre>':"<p>共有された計画はありません。</p>"),session.role);
 }
 const [row,totals,goals,assignments]=await Promise.all([
 db.prepare("SELECT * FROM member_monthly_plans WHERE account_id=? AND month=?").bind(session.id,month).first(),
 db.prepare("SELECT COUNT(DISTINCT event_date) AS days,COUNT(*) AS entries FROM member_activity WHERE account_id=? AND kind='activity' AND substr(event_date,1,7)=? AND event_date<=?").bind(session.id,month,jstDate()).first(),
 db.prepare("SELECT COUNT(*) AS n,SUM(CASE WHEN state='completed' THEN 1 ELSE 0 END) AS completed FROM member_support_goals WHERE account_id=? AND substr(deadline,1,7)=? AND state<>'archived'").bind(session.id,month).first(),
 managementEnabled(env)?db.prepare("SELECT x.manager_id,x.slot,x.revision AS assignment_revision,COALESCE(s.revision,0) AS share_revision,CASE WHEN s.enabled=1 AND s.assignment_revision=x.revision AND s.plan_revision=p.revision THEN 1 ELSE 0 END AS shared,COALESCE(a.member_id,h.display_name,'担当者') AS label FROM management_active_assignments x JOIN accounts a ON a.id=x.manager_id LEFT JOIN administrator_authority h ON h.account_id=a.id LEFT JOIN member_monthly_plans p ON p.account_id=x.member_id AND p.month=? LEFT JOIN member_plan_shares s ON s.account_id=x.member_id AND s.month=? AND s.manager_id=x.manager_id AND s.slot=x.slot WHERE x.member_id=?").bind(month,month,session.id).all():Promise.resolve({results:[]})
 ]);
 const previous=new Date(month+"-01T00:00:00Z");previous.setUTCMonth(previous.getUTCMonth()-1);const prev=previous.toISOString().slice(0,7);
 const links='<p><a href="/member-support/goals">活動目標</a>　<a href="/activity/summary">活動集計</a>'+(calendarEnabled(env)?'　<a href="/member/calendar?month='+month+'">公開予定</a>':"")+(reflectionsEnabled(env)&&validReflectionMonth(prev)?'　<a href="/member-support/reflections?month='+prev+'">前月の振り返り</a>':"")+'</p>';
 const share=row?assignments.results.map(x=>'<form method="post" action="/member-support/plan">'+hInput("action","share")+hInput("month",month)+hInput("revision",row.revision)+hInput("manager",x.manager_id)+hInput("slot",x.slot)+hInput("assignment_revision",x.assignment_revision)+hInput("share_revision",x.share_revision)+hInput("enabled",x.shared?0:1)+'<p>'+esc(x.label)+' / '+esc(x.slot==="primary"?"主担当":"副担当")+'</p>'+(x.shared?"":'<label><input type="checkbox" name="confirm" value="yes" required>計画本文と活動日数目標を共有する</label>')+'<button>'+(x.shared?"共有解除":"共有する")+'</button></form>').join(""):"";
 return page("activity","",200,memberBack+(extendedExportEnabled(env)?'<p><a href="/member-support/plan/export">月間活動計画をCSVで保存</a>（対象月・目標日数のみ）</p>':"")+'<h2>月間活動計画</h2><p>本人専用。共有する場合は担当者ごとに明示的に同意してください。計画を編集すると既存の共有は停止します。</p><form method="get" action="/member-support/plan"><label>対象月<input type="month" name="month" value="'+month+'" required></label><button>表示</button></form><div class="portal-metrics"><div class="portal-metric"><small>活動記録日数 / 目標</small><strong>'+esc(totals.days)+' / '+esc(row?.target_days??"未設定")+'日</strong></div><div class="portal-metric"><small>月内期限の活動目標（達成 / 全体）</small><strong>'+esc(goals.completed||0)+' / '+esc(goals.n)+'</strong></div></div><form method="post" action="/member-support/plan">'+hInput("action","save")+hInput("month",month)+hInput("revision",row?.revision||0)+textField("body","活動方針・予定・取り組み",2000,row?.body||"")+'<label>目標活動日数<input type="number" min="0" max="31" name="target_days" value="'+esc(row?.target_days||0)+'" required></label><button>保存（共有は解除）</button></form>'+links+'<h3>担当マネージャーへの共有</h3><p>活動実績・目標の詳細・振り返りはここでは共有しません。</p>'+ (share||"<p>計画を保存すると共有設定を利用できます（担当者設定が必要）。</p>"),session.role);
}
async function saveMonthlyPlan(env,session,request,form){
 if(!monthlyPlanEnabled(env)||session?.role!=="member")return json({error:"Forbidden"},403);
 const db=env.DB,id=session.id,month=form.get("month"),rev=form.get("revision"),action=form.get("action"),auth=[id,await digest(cookie(request))];
 if(!planMonthValid(month)||!/^\d{1,9}$/.test(rev||""))return json({error:"Invalid plan"},400);
 let q;
 if(action==="save"){
 const body=getText(form,"body",2000),days=form.get("target_days"),last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
 if(body===null||!/^\d{1,2}$/.test(days||"")||Number(days)>last)return json({error:"Invalid activity days"},400);
 q=Number(rev)===0?db.prepare("INSERT INTO member_monthly_plans(account_id,month,body,target_days) SELECT ?,?,?,? WHERE "+projectSessionGuard+" AND (SELECT COUNT(*) FROM member_monthly_plans WHERE account_id=?)<240 ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,month,body,Number(days),...auth,id):db.prepare("UPDATE member_monthly_plans SET body=?,target_days=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE account_id=? AND month=? AND revision=? AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(body,Number(days),id,month,Number(rev),...auth);
 }else if(action==="share"){
 if(!managementEnabled(env))return json({error:"Forbidden"},403);
 const manager=form.get("manager"),slot=form.get("slot"),ar=form.get("assignment_revision"),sr=form.get("share_revision"),on=form.get("enabled");
 if(!safeId(manager)||!["primary","deputy"].includes(slot)||!/^\d{1,9}$/.test(ar||"")||!/^\d{1,9}$/.test(sr||"")||!["0","1"].includes(on)||(on==="1"&&form.get("confirm")!=="yes")||(on==="0"&&sr==="0"))return json({error:"Invalid share"},400);
 const check=projectSessionGuard+" AND EXISTS(SELECT 1 FROM member_monthly_plans WHERE account_id=? AND month=? AND revision=?) AND EXISTS(SELECT 1 FROM management_active_assignments WHERE member_id=? AND manager_id=? AND slot=? AND revision=?)",args=[...auth,id,month,Number(rev),id,manager,slot,Number(ar)];
 q=Number(sr)===0?db.prepare("INSERT INTO member_plan_shares(account_id,month,manager_id,slot,assignment_revision,plan_revision,enabled) SELECT ?,?,?,?,?,?,1 WHERE "+check+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,month,manager,slot,Number(ar),Number(rev),...args):db.prepare("UPDATE member_plan_shares SET assignment_revision=?,plan_revision=?,enabled=?,revision=revision+1 WHERE account_id=? AND month=? AND manager_id=? AND slot=? AND revision=? AND "+check+" RETURNING 1 AS affected").bind(Number(ar),Number(rev),Number(on),id,month,manager,slot,Number(sr),...args);
 }else return json({error:"Invalid action"},400);
 return oneAffected(await q.all())?redirect(planUrl(month)):json({error:"Plan changed or unavailable"},409);
}
async function memberReflectionPage(env,session,url){
 if(!reflectionsEnabled(env)||session?.role!=="member")return json({error:"Forbidden"},403);
 const month=url.searchParams.get("month")??jstDate().slice(0,7);
 if(!validReflectionMonth(month)||url.searchParams.getAll("month").length>1)return json({error:"Invalid month"},400);
 const db=env.DB;
 const r=await db.prepare("SELECT achievements,improvements,next_steps,revision,updated_at FROM member_monthly_reflections WHERE account_id=? AND month=?").bind(session.id,month).first();
 const totals=await db.prepare("SELECT COUNT(*) AS entries,COUNT(DISTINCT event_date) AS days FROM member_activity WHERE account_id=? AND kind='activity' AND substr(event_date,1,7)=? AND event_date<=?").bind(session.id,month,jstDate()).first();
 const recent=(await db.prepare("SELECT month FROM member_monthly_reflections WHERE account_id=? ORDER BY month DESC LIMIT 24").bind(session.id).all()).results;
 return page("activity","",200,memberBack+'<p><a href="/member-support">活動支援へ戻る</a></p><div class="portal-hero"><small>MONTHLY REVIEW</small><h2>月別活動振り返り</h2><p>本人専用の記録です。運営や担当者への自動共有・公式HP掲載はありません。</p></div><form method="get" action="/member-support/reflections"><label>対象月<input type="month" name="month" min="1900-01" max="'+jstDate().slice(0,7)+'" value="'+esc(month)+'" required></label><button>表示</button></form><div class="portal-metrics"><div class="portal-metric"><small>活動記録</small><strong>'+esc(totals.entries)+'件</strong></div><div class="portal-metric"><small>活動日数</small><strong>'+esc(totals.days)+'日</strong></div></div><form method="post" action="/member-support/reflections">'+hInput("month",month)+hInput("revision",r?.revision||0)+textField("achievements","今月できたこと",2000,r?.achievements||"")+textField("improvements","次に改善したいこと",2000,r?.improvements||"")+textField("next_steps","次の活動・目標",2000,r?.next_steps||"")+'<p>本文をすべて空欄にして保存すると、記入内容を消去できます。機微な個人情報は記入しないでください。</p><button>振り返りを保存</button></form>'+(r?'<p>更新：'+esc(displayJst(r.updated_at))+'</p>':"")+'<h3>最近の振り返り</h3><p>'+recent.map(x=>'<a href="/member-support/reflections?month='+esc(x.month)+'">'+esc(x.month)+'</a>').join("　")+'</p><p><a href="/activity/summary">活動集計</a>　<a href="/member-support/goals">活動目標</a></p>',session.role);
}
async function saveMemberReflection(env,session,request,form){
 if(!reflectionsEnabled(env)||session?.role!=="member")return json({error:"Forbidden"},403);
 const month=form.get("month"),rev=form.get("revision"),values=["achievements","improvements","next_steps"].map(k=>getText(form,k,2000));
 if(!validReflectionMonth(month)||!/^[0-9]{1,9}$/.test(rev||"")||values.some(v=>v===null))return json({error:"Invalid reflection"},400);
 const db=env.DB,guard="EXISTS(SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.account_id=? AND s.token_hash=? AND s.expires_at>unixepoch() AND a.role='member' AND a.status='active')",auth=[session.id,await digest(cookie(request))];
 const q=Number(rev)===0?db.prepare("INSERT INTO member_monthly_reflections(account_id,month,achievements,improvements,next_steps) SELECT ?,?,?,?,? WHERE "+guard+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(session.id,month,...values,...auth):db.prepare("UPDATE member_monthly_reflections SET achievements=?,improvements=?,next_steps=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE account_id=? AND month=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(...values,session.id,month,Number(rev),...auth);
 if(!oneAffected(await q.all()))return json({error:"Reflection changed"},409);
 return redirect("/member-support/reflections?month="+month);
}
async function memberCardPage(env,session){
 if(!memberCardsEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,linked=accountLinkAuthEnabled(env),org=organizationEnabled(env);
 // All identity and qualification data comes from a single statement snapshot.
 const scope="WITH own AS (SELECT id FROM accounts WHERE id=? AND role=? AND status='active'), ids AS (SELECT id FROM own"+(linked?" UNION SELECT CASE WHEN l.admin_id=o.id THEN l.member_id ELSE l.admin_id END FROM own o JOIN account_links_active l ON o.id IN(l.admin_id,l.member_id)":"")+") ";
 const accounts=(await db.prepare(scope+"SELECT a.id,a.role,a.member_id,p.display_name"+(org?",s.account_id AS staff_id,v.department_name,v.title":",NULL AS staff_id,NULL AS department_name,NULL AS title")+" FROM ids JOIN accounts a ON a.id=ids.id LEFT JOIN administrator_authority p ON p.account_id=a.id"+(org?" LEFT JOIN organization_active_staff s ON s.account_id=a.id LEFT JOIN organization_active_appointments v ON v.account_id=s.account_id":"")+" WHERE a.status='active' ORDER BY a.id,department_name,title LIMIT 203").bind(session.id,session.role).all()).results;
 if(accounts.length>202)return json({error:"Organization capacity exceeded"},503);
 const member=accounts.find(x=>x.role==="member"&&x.member_id),staff=accounts.filter(x=>x.staff_id);
 if(!member&&!staff.length)return json({error:"Forbidden"},403);
 const roles=[...new Map(staff.filter(x=>x.title).map(x=>[JSON.stringify([x.department_name,x.title]),x])).values()];
 if(roles.length>200)return json({error:"Organization capacity exceeded"},503);
 const staffAccount=staff[0];
 const name=member?.member_id||staffAccount?.display_name||staffAccount?.member_id||"運営メンバー";
 const category=member&&staff.length?"運営メンバー兼所属ライバー":staff.length?"運営メンバー":"所属ライバー";
 const roleText=roles.map(r=>'<p>'+esc(r.department_name)+' / '+esc(r.title)+'</p>').join("")||(staff.length?"<p>役職未設定</p>":"");
 return page("account","",200,(session.role==="admin"?adminBack:memberBack)+'<div class="portal-hero"><small>POPPŌ / DIGITAL ID</small><h2>デジタルIDカード</h2><p>現在のアカウント・運営資格を表示しています。</p></div><section class="portal-tile"><div class="portal-hero"><small>POPPŌ CREATOR COMMUNITY / '+(staff.length?"STAFF ID":"MEMBER ID")+'</small><h2>'+esc(name)+'</h2></div><p class="portal-tag">'+esc(category)+'</p>'+(member?'<p>登録メンバーID：'+esc(member.member_id)+'</p>':"")+roleText+'<p>確認日時：'+esc(jstMinute().replace("T"," "))+' JST</p></section><p class="portal-notice">内部確認用の表示です。画像やスクリーンショットは資格の有効性を証明しません。確認する際は本人がログインした最新画面を参照してください。公的身分証・外部認証・入退室権限として使用できません。</p>',session.role);
}
const activityAnalyticsEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_ACTIVITY_ANALYTICS_ENABLED==="true";
async function memberActivitySummary(env,session,url){
 if(!memberSupportEnabled(env)||!memberModeEnabled(env)||session?.role!=="member")return json({error:"Forbidden"},403);
 const today=jstDate(),currentMonth=today.slice(0,7),analytics=activityAnalyticsEnabled(env);
 const endMonth=analytics?(url.searchParams.get("month")??currentMonth):currentMonth;
 if(analytics&&(!validReflectionMonth(endMonth)||url.searchParams.getAll("month").length>1))return json({error:"Invalid month"},400);
 const cursor=new Date(endMonth+"-01T00:00:00Z"),months=[];
 const monthEnd=new Date(Date.UTC(cursor.getUTCFullYear(),cursor.getUTCMonth()+1,0)).toISOString().slice(0,10);
 const through=monthEnd<today?monthEnd:today;
 for(let i=0;i<6;i++){
  months.push(cursor.toISOString().slice(0,7));
  cursor.setUTCMonth(cursor.getUTCMonth()-1);
 }
 const range=[session.id,months[5]+"-01",through];
 const logsQuery=env.DB.prepare(`SELECT substr(event_date,1,7) AS month,count(*) AS entries,count(DISTINCT event_date) AS days
  FROM member_activity WHERE account_id=? AND kind='activity' AND event_date BETWEEN ? AND ? GROUP BY month`).bind(...range);
 if(!analytics){
  const logs=(await logsQuery.all()).results;
  const body=months.map(month=>{
   const row=logs.find(r=>r.month===month);
   return '<tr><th scope="row">'+month+'</th><td>'+(row?.entries??0)+'件</td><td>'+(row?.days??0)+'日</td></tr>';
  }).join("");
  return page("activity","",200,memberBack+'<h2>月別の活動集計</h2><p>'+today+'（日本時間）までに活動日を迎えた本人の活動記録を集計しています。同じ日の記録は活動日数では1日と数えます。</p><table><thead><tr><th>月</th><th>活動記録</th><th>活動日数</th></tr></thead><tbody>'+body+'</tbody></table><p><a href="/activity">活動記録へ戻る</a></p>');
 }
 const goalsQuery=env.DB.prepare(`SELECT substr(day,1,7) AS month,count(*) AS goals FROM
  (SELECT date(created_at,'+9 hours') AS day FROM member_support_goals WHERE account_id=?)
  WHERE day BETWEEN ? AND ? GROUP BY month`).bind(...range);
 const eventsQuery=env.DB.prepare(`SELECT json_extract(payload,'$.start') AS start FROM participation_events
  WHERE account_id=? AND state<>'cancelled'`).bind(session.id);
 const [logs,goals,events]=await env.DB.batch([logsQuery,goalsQuery,eventsQuery]);
 const eventCounts=new Map();
 for(const event of events.results){
  const day=calendarEventDate(event.start);
  if(day<range[1]||day>through)continue;
  const month=day.slice(0,7);
  eventCounts.set(month,(eventCounts.get(month)??0)+1);
 }
 const rows=months.map(month=>{
  const log=logs.results.find(row=>row.month===month);
  return {month,entries:log?.entries??0,days:log?.days??0,goals:goals.results.find(row=>row.month===month)?.goals??0,events:eventCounts.get(month)??0};
 });
 const cells=row=>'<td>'+row.entries+'件</td><td>'+row.days+'日</td><td>'+row.goals+'件</td><td>'+row.events+'件</td>';
 const totals={entries:0,days:0,goals:0,events:0};
 for(const row of rows)for(const key of Object.keys(totals))totals[key]+=row[key];
 const filter='<form method="get" action="/activity/summary"><label>集計の終了月<input type="month" name="month" value="'+endMonth+'" min="1900-01" max="'+currentMonth+'" required></label><button>6か月を表示</button></form>';
 const table='<table class="activity-trends"><caption>'+months[5]+' ～ '+endMonth+'（'+through+'まで）</caption><thead><tr><th scope="col">月</th><th scope="col">活動記録</th><th scope="col">活動日数</th><th scope="col">新規目標</th><th scope="col">イベント</th></tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+r.month+'</th>'+cells(r)+'</tr>').join("")+'</tbody><tfoot><tr><th scope="row">合計</th>'+cells(totals)+'</tr></tfoot></table>';
 const links=['<a href="/activity">活動記録</a>','<a href="/member-support/goals">活動目標</a>','<a href="/events">参加イベント</a>'];
 if(reflectionsEnabled(env))links.push('<a href="/member-support/reflections?month='+endMonth+'">この月の振り返り</a>');
 return page("activity","",200,memberBack+'<h2>ライバー活動分析</h2><p>自分がポータルに登録した活動を月ごとに振り返れます。</p>'+filter+table+'<p>活動日数は、活動記録がある日を1日ずつ数えます。新規目標は作成月、参加イベントは開催開始月に集計します。取り消したイベントは集計から除きます。日付は日本時間です。</p><p>'+links.join("　")+'</p>',session.role);
}

const activityExportEnabled=env=>productionReady(env)&&memberModeEnabled(env)&&env.PORTAL_ACTIVITY_EXPORT_ENABLED==="true";
const extendedExportEnabled=env=>activityExportEnabled(env)&&env.PORTAL_EXTENDED_EXPORT_ENABLED==="true";
function memberCsvResponse(filename,rows){
 return new Response("\uFEFF"+rows.map(row=>row.map(surveyCsvCell).join(",")).join("\r\n")+"\r\n",{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="'+filename+'"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
}
async function exportMemberRecords(env,session,kind){
 if(!extendedExportEnabled(env)||session?.role!=="member")return json({error:"Forbidden"},403);
 const owner=" WHERE m.account_id=? AND EXISTS(SELECT 1 FROM accounts a WHERE a.id=m.account_id AND a.role='member' AND a.status='active')";
 let query,header,format,limit;
 if(kind==="goals"&&memberSupportEnabled(env)){
 query="SELECT m.title,m.category,m.unit,m.target_value,m.current_value,m.deadline,m.state FROM member_support_goals m"+owner+" ORDER BY m.updated_at DESC,m.id LIMIT 101";limit=100;header=["目標名","カテゴリ","単位","目標値","現在値","期限","状態"];format=r=>[r.title,goalCategories[r.category]||r.category,r.unit,r.target_value,r.current_value,r.deadline,goalStates[r.state]||r.state];
 }else if(kind==="plans"&&monthlyPlanEnabled(env)){
 query="SELECT m.month,m.target_days FROM member_monthly_plans m"+owner+" ORDER BY m.month DESC LIMIT 241";limit=240;header=["対象月","目標活動日数"];format=r=>[r.month,r.target_days];
 }else if(kind==="events"){
 query="SELECT json_extract(m.payload,'$.title') AS title,json_extract(m.payload,'$.kind') AS kind,json_extract(m.payload,'$.start') AS start,json_extract(m.payload,'$.end') AS end,m.state FROM participation_events m"+owner+" ORDER BY m.updated_at DESC,m.id LIMIT 501";limit=500;header=["イベント名","種別","開始日時","終了日時","状態"];format=r=>[r.title,eventKinds[r.kind]||r.kind,r.start,r.end,eventStates[r.state]||r.state];
 }else return json({error:"Forbidden"},403);
 const rows=(await env.DB.prepare(query).bind(session.id).all()).results;
 if(rows.length>limit)return json({error:"Export limit exceeded; contact support"},409);
 return memberCsvResponse("poppoo-"+kind+".csv",[header,...rows.map(format)]);
}
async function exportMemberActivity(env,session){
 if(!activityExportEnabled(env)||session?.role!=="member")return json({error:"Forbidden"},403);
 const rows=(await env.DB.prepare("SELECT m.kind,m.event_date,m.title FROM member_activity m JOIN accounts a ON a.id=m.account_id WHERE m.account_id=? AND a.status='active' AND a.role='member' ORDER BY m.event_date DESC,m.id LIMIT 501").bind(session.id).all()).results;
 if(rows.length>500)return json({error:"Export limit exceeded; contact support"},409);
 const csv=[["種類","日付","タイトル"],...rows.map(r=>[r.kind==="anniversary"?"記念日":"活動記録",r.event_date,r.title])].map(row=>row.map(surveyCsvCell).join(",")).join("\r\n");
 return new Response("\uFEFF"+csv+"\r\n",{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="poppoo-activity.csv"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
}
async function activityPage(env,session){
 const db=env.DB;
 const rows=(await db.prepare("SELECT id,kind,event_date,title,description FROM member_activity WHERE account_id=? ORDER BY event_date DESC,id LIMIT 100").bind(session.id).all()).results;
 const member=(await publishedMembers(env)).find(m=>m.id===session.member_id);
 const dates=member?[["誕生日",member.birthday],["REALITYデビュー日",member.debutDate],["ぽっぽー加入日",member.joinDate],...(Array.isArray(member.anniversaries)?member.anniversaries.filter(x=>x&&typeof x==="object").map(x=>[x.title,x.date]):[["活動記念日",member.anniversary]])].filter(([,date])=>typeof date==="string"&&date):[];
 const official=dates.map(([label,date])=>'<p>'+esc(label||"記念日")+'：'+esc(date)+'</p>').join("")||"<p>公開記念日は未登録です。</p>";
 const list=(await Promise.all(rows.map(async row=>'<article><strong>'+esc(row.event_date)+' '+esc(row.title)+'</strong><p>'+ (row.kind==="anniversary"?"記念日":"活動記録")+'</p><pre>'+esc(row.description)+'</pre><details><summary>編集する</summary><form method="post" action="/activity/save">'+hInput("id",row.id)+activityFields(row)+'<button>更新</button></form></details><form method="post" action="/activity/delete">'+hInput("id",row.id)+confirmDelete+'<button>削除</button></form>'+(member?'<form method="post" action="/activity/publish">'+hInput("id",row.id)+hInput("version",await digest(JSON.stringify([row.kind,row.event_date,row.title,row.description])))+'<p>'+(row.kind==="activity"?"日付・タイトル・詳細を公開申請します。":"日付・タイトルのみ公開申請します。詳細メモは非公開のままです。")+'</p><label><input type="checkbox" name="confirm" value="yes" required>公開内容を確認しました</label><button>公式サイトへの掲載を申請</button></form>':"")+'</article>'))).join("");
 return page("activity","",200,memberBack+(activityExportEnabled(env)?'<p><a href="/activity/export">自分の活動記録をCSVで保存</a>（種類・日付・タイトルのみ、最大500件。詳細メモは含まれません。）</p>':"")+(memberSupportEnabled(env)?'<p><a href="/activity/summary">'+(activityAnalyticsEnabled(env)?"ライバー活動分析":"月別の活動集計を見る")+'</a></p>':"")+'<p class="portal-notice">個人用の記録です。掲載を申請した項目だけ運営が審査します。記録の編集・削除は申請済みの内容や公開情報には影響しません。申請状況はプロフィール変更申請で確認できます。</p><h2>公式プロフィールの記念日</h2>'+official+'<h2>新規登録</h2><form method="post" action="/activity/save">'+activityFields()+'<button>保存</button></form><h2>登録済み記録（最大100件表示）</h2>'+(list||"<p>記録はありません。</p>"));
}
async function mutateActivity(db,session,form,path){
 const id=form.get("id")||"";
 if(id&&!safeId(id))return json({error:"Invalid record"},400);
 let result;
 if(path==="/activity/delete"){
 if(!id||form.get("confirm")!=="yes")return json({error:"Confirmation required"},400);
 result=await db.prepare("DELETE FROM member_activity WHERE id=? AND account_id=? AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='active' AND role='member') RETURNING 1 AS affected").bind(id,session.id,session.id).all();
 }else{
 const kind=form.get("kind"),date=form.get("event_date"),title=getText(form,"title",150,true),body=getText(form,"description",1000);
 if(!["activity","anniversary"].includes(kind)||!dateValid(date)||title===null||body===null)return json({error:"Invalid record"},400);
 if(id)result=await db.prepare("UPDATE member_activity SET kind=?,event_date=?,title=?,description=? WHERE id=? AND account_id=? AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='active' AND role='member') RETURNING 1 AS affected").bind(kind,date,title,body,id,session.id,session.id).all();
 else result=await db.prepare("INSERT INTO member_activity(id,account_id,kind,event_date,title,description) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='active' AND role='member') AND (SELECT COUNT(*) FROM member_activity WHERE account_id=?)<500 RETURNING 1 AS affected").bind(crypto.randomUUID(),session.id,kind,date,title,body,session.id,session.id).all();
 }
 if(!oneAffected(result))return json({error:"Record unavailable or limit reached"},409);
 return redirect("/activity");
}
const memberSupportEnabled=env=>env.PORTAL_MEMBER_SUPPORT_ENABLED==="true";
const goalCategories={stream:"配信",event:"イベント",creative:"制作",learning:"学習",other:"その他"};
const goalStates={active:"進行中",completed:"達成済み",archived:"保管済み"};
function goalFields(g={}){
 const field=(name,label,value,max)=>'<label>'+label+'<input name="'+name+'" maxlength="'+max+'" required value="'+esc(value||"")+'"></label>';
 const number=(name,label,value,min)=>'<label>'+label+'<input type="number" name="'+name+'" min="'+min+'" max="1000000000" required value="'+esc(value)+'"></label>';
 return field("title","目標名",g.title,150)+'<label>カテゴリ<select name="category">'+Object.entries(goalCategories).map(([k,v])=>'<option value="'+k+'"'+(k===(g.category||"stream")?" selected":"")+'>'+v+'</option>').join("")+'</select></label><label>詳細・メモ<textarea name="description" maxlength="2000">'+esc(g.description||"")+'</textarea></label>'+field("unit","単位",g.unit,30)+number("target_value","目標値",g.target_value??1,1)+number("current_value","現在値",g.current_value??0,0)+'<label>期限（任意）<input type="date" name="deadline" value="'+esc(g.deadline||"")+'"></label>';
}
async function memberGoalsPage(env,session,params=new URLSearchParams()){
 const focus=params.get("focus");
 if(focus!==null&&(!safeId(focus)||params.getAll("focus").length!==1))return json({error:"Invalid goal"},400);
 const rows=(await env.DB.prepare("SELECT * FROM member_support_goals WHERE account_id=?"+(focus?" AND id=?":"")+" ORDER BY (state='active') DESC,updated_at DESC,id LIMIT 100").bind(session.id,...(focus?[focus]:[])).all()).results;
 if(focus&&!rows.length)return page("activity","この活動目標は現在閲覧できません。",404,'<p><a href="/member-support/goals">活動目標一覧へ戻る</a></p>');
 const eventOptions=(await env.DB.prepare("SELECT id,json_extract(payload,'$.title') AS title,state FROM participation_events WHERE account_id=? AND state<>'cancelled' AND "+activeEventSql+" ORDER BY updated_at DESC,id LIMIT 100").bind(session.id).all()).results;
 const links=new Map((await env.DB.prepare("SELECT l.goal_id,l.event_id,e.state,json_extract(e.payload,'$.title') AS title FROM member_support_event_links l JOIN member_support_goals g ON g.id=l.goal_id JOIN participation_events e ON e.id=l.event_id AND e.account_id=g.account_id WHERE g.account_id=?").bind(session.id).all()).results.map(x=>[x.goal_id,x]));
 const cards=rows.map(g=>{
 const h=hInput("id",g.id)+hInput("revision",g.revision);
 const linked=links.get(g.id);
 const options=linked&&!eventOptions.some(e=>e.id===linked.event_id)?[...eventOptions,{id:linked.event_id,title:"過去の紐付け済みイベント",state:linked.state}]:eventOptions;
 const linkForm=g.category==="event"&&g.state==="active"?'<form method="post" action="/member-support/goals/event">'+h+'<label>参加イベント<select name="event_id"><option value="">紐付けなし</option>'+options.map(e=>'<option value="'+esc(e.id)+'"'+(e.id===linked?.event_id?" selected":"")+(e.state==="cancelled"?" disabled":"")+'>'+esc(e.title||"イベント")+'</option>').join("")+'</select></label><button>紐付けを保存</button></form>':"";
 const linkInfo=linked?'<p>参加イベント：'+esc(linked.title||"イベント")+(linked.state==="cancelled"?"（取り下げ済み）":"")+'</p>':"";
 const progress=Math.floor(g.current_value/g.target_value*100);
 const edit=g.state==="active"?'<details><summary>目標・進捗を編集</summary><form method="post" action="/member-support/goals/save">'+h+goalFields(g)+'<button>保存</button></form></details>':"";
 const action=(state,label)=>'<form method="post" action="/member-support/goals/state">'+h+hInput("state",state)+'<button>'+label+'</button></form>';
 return '<article id="mx-goal-'+esc(g.id)+'"><strong>'+esc(g.title)+'</strong><p>'+esc(goalCategories[g.category])+' / '+esc(goalStates[g.state])+' / 期限：'+esc(g.deadline||"なし")+'</p><pre>'+esc(g.description)+'</pre><p>'+esc(g.current_value)+' / '+esc(g.target_value)+' '+esc(g.unit)+' ('+progress+'%)</p><progress max="100" value="'+Math.min(progress,100)+'"></progress>'+linkInfo+linkForm+edit+(g.state==="active"&&g.current_value>=g.target_value?action("completed","達成済みにする"):"")+(g.state!=="archived"?action("archived","保管する"):action("active","進行中に戻す"))+(g.state==="completed"?action("active","進行中に戻す"):"")+'</article>';
 }).join("");
 return page("activity","",200,memberBack+(focus?'<p><a href="/member-support/goals">すべての活動目標へ戻る</a></p>':"")+(extendedExportEnabled(env)?'<p><a href="/member-support/goals/export">活動目標をCSVで保存</a>（詳細メモを除く）</p>':"")+'<p><a href="/member-support">活動支援へ戻る</a></p><h2>活動目標</h2><p>本人だけが閲覧・編集できます。公式HPには公開されません。</p><details><summary>新しい活動目標を登録</summary><form method="post" action="/member-support/goals/save">'+goalFields()+'<button>登録</button></form></details>'+ (cards||"<p>目標はありません。</p>"));
}
async function mutateGoalEvent(env,session,form){
 const db=env.DB,id=form.get("id"),eventId=form.get("event_id"),revision=Number(form.get("revision")),owner=session.id;
 if(!safeId(id)||typeof eventId!=="string"||(eventId&&!safeId(eventId))||!Number.isSafeInteger(revision)||revision<1)return json({error:"Invalid event link"},400);
 const guard="id=? AND account_id=? AND revision=? AND category='event' AND state='active' AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active')";
 const eventGuard=eventId?" AND EXISTS(SELECT 1 FROM participation_events WHERE id=? AND account_id=? AND state<>'cancelled')":"";
 const params=[id,owner,revision,owner,...(eventId?[eventId,owner]:[])];
 const gate=await db.prepare("SELECT id FROM member_support_goals WHERE "+guard+eventGuard).bind(...params).first();
 if(!gate)return json({error:"Goal or event unavailable"},409);
 // A unique operation marker is used in the atomic batch to prevent a stale revision from changing a link.
 const marker=crypto.randomUUID();
 const statements=[db.prepare("UPDATE member_support_goals SET revision=revision+1,updated_at=? WHERE "+guard+eventGuard+" RETURNING 1 AS affected").bind(marker,...params)];
 const batchGuard="EXISTS(SELECT 1 FROM member_support_goals WHERE id=? AND account_id=? AND revision=? AND updated_at=?)";
 if(eventId)statements.push(db.prepare("INSERT INTO member_support_event_links(goal_id,event_id) SELECT ?,? WHERE "+batchGuard+" ON CONFLICT(goal_id) DO UPDATE SET event_id=excluded.event_id,linked_at=CURRENT_TIMESTAMP").bind(id,eventId,id,owner,revision+1,marker));
 else statements.push(db.prepare("DELETE FROM member_support_event_links WHERE goal_id=? AND "+batchGuard).bind(id,id,owner,revision+1,marker));
 // Keep the timestamp valid without a second goal update, using the guard's next revision.
 statements.push(db.prepare("UPDATE member_support_goals SET updated_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=? AND account_id=? AND revision=? AND updated_at=?").bind(id,owner,revision+1,marker));
 const result=await db.batch(statements);
 return oneAffected(result[0])?redirect("/member-support/goals"):json({error:"Goal changed"},409);
}
async function mutateMemberGoal(env,session,form,path){
 const db=env.DB,id=form.get("id")||"",revision=Number(form.get("revision")||0),owner=session.id;
 if(id&&(!safeId(id)||!Number.isSafeInteger(revision)||revision<1))return json({error:"Invalid goal"},400);
 const active="EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active')";
 let result;
 if(path==="/member-support/goals/state"){
 const state=form.get("state");
 if(!id||!["active","completed","archived"].includes(state))return json({error:"Invalid state"},400);
 result=await db.prepare("UPDATE member_support_goals SET state=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND account_id=? AND revision=? AND state<>? AND (?<>'completed' OR (state='active' AND current_value>=target_value)) AND "+active+" RETURNING 1 AS affected").bind(state,id,owner,revision,state,state,owner).all();
 }else{
 const title=getText(form,"title",150,true),description=getText(form,"description",2000),unit=getText(form,"unit",30,true),category=form.get("category"),deadline=form.get("deadline")||null;
 const rawTarget=form.get("target_value"),rawCurrent=form.get("current_value"),target=Number(rawTarget),current=Number(rawCurrent);
 if(!title||description===null||!unit||!Object.hasOwn(goalCategories,category)||typeof rawTarget!=="string"||typeof rawCurrent!=="string"||!/^\d+$/.test(rawTarget)||!/^\d+$/.test(rawCurrent)||!Number.isSafeInteger(target)||target<1||target>1000000000||!Number.isSafeInteger(current)||current<0||current>1000000000||(deadline&&!dateValid(deadline)))return json({error:"Invalid goal"},400);
 if(id)result=await db.prepare("UPDATE member_support_goals SET title=?,description=?,category=?,unit=?,target_value=?,current_value=?,deadline=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND account_id=? AND revision=? AND state='active' AND "+active+" RETURNING 1 AS affected").bind(title,description,category,unit,target,current,deadline,id,owner,revision,owner).all();
 else result=await db.prepare("INSERT INTO member_support_goals(id,account_id,title,description,category,unit,target_value,current_value,deadline) SELECT ?,?,?,?,?,?,?,?,? WHERE "+active+" AND (SELECT COUNT(*) FROM member_support_goals WHERE account_id=?)<100 RETURNING 1 AS affected").bind(crypto.randomUUID(),owner,title,description,category,unit,target,current,deadline,owner,owner).all();
 }
 if(!oneAffected(result))return json({error:"Goal unavailable or changed"},409);
 return redirect("/member-support/goals");
}
const supportDeskEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_SUPPORT_DESK_ENABLED==="true";
const supportDelegationEnabled=env=>supportDeskEnabled(env)&&staffPortalEnabled(env)&&env.PORTAL_SUPPORT_DELEGATION_ENABLED==="true";
const achievementBadgesEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_ACHIEVEMENT_BADGES_ENABLED==="true";
const badgeEvidenceKinds={activity:"活動記録",anniversary:"記念日",goal:"達成済み目標"};
const badgeStates={pending:"審査待ち",awarded:"獲得",declined:"見送り",withdrawn:"取下げ",revoked:"付与取り消し"};
const badgeRemovalEnabled=env=>achievementBadgesEnabled(env)&&env.PORTAL_BADGE_REMOVAL_ENABLED==="true";
const badgeRevocationEnabled=env=>achievementBadgesEnabled(env)&&env.PORTAL_BADGE_REVOCATION_ENABLED==="true";
async function badgeRevocationSchema(db){const rows=(await db.prepare("SELECT name,type FROM sqlite_master WHERE name IN ('achievement_badge_revocations','achievement_badge_effective','achievement_revocation_insert','achievement_revocation_immutable','achievement_revocation_audit')").all()).results;return [["achievement_badge_revocations","table"],["achievement_badge_effective","view"],["achievement_revocation_insert","trigger"],["achievement_revocation_immutable","trigger"],["achievement_revocation_audit","trigger"]].every(([name,type])=>rows.some(r=>r.name===name&&r.type===type));}
// RC4: built-in decorative marks, never external images or member-uploaded URLs.
function badgeVisual(kind){return ({activity:"★",anniversary:"✿",goal:"◆"})[kind]||"◇"}
function badgeVisualHtml(kind){return '<span class="achievement-badge-mark" aria-hidden="true">'+badgeVisual(kind)+'</span> '}

const badgeImagesEnabled=env=>achievementBadgesEnabled(env)&&env.PORTAL_BADGE_IMAGES_ENABLED==="true";
async function badgeImageSchema(db){
 const rows=(await db.prepare("SELECT name,type FROM sqlite_master WHERE name IN ('achievement_badge_images','achievement_image_insert','achievement_image_update','achievement_image_added','achievement_image_changed')").all()).results;
 return [["achievement_badge_images","table"],...["achievement_image_insert","achievement_image_update","achievement_image_added","achievement_image_changed"].map(n=>[n,"trigger"])].every(([name,type])=>rows.some(r=>r.name===name&&r.type===type));
}
function badgeImageMarkup(id,info,admin){return info?.mime?'<img width="72" height="72" style="object-fit:contain" alt="" loading="lazy" src="'+(admin?"/admin":"")+'/achievements/image?id='+encodeURIComponent(id)+'&amp;v='+encodeURIComponent(info.revision)+'"> ':""}
function badgeImageForm(m,info){return '<form method="post" enctype="multipart/form-data" action="/admin/achievements/image-save">'+hInput("id",m.id)+hInput("revision",info?.revision||0)+'<label>バッジ画像（PNG・JPEG・WebP、128KiB以下）<input type="file" name="image" accept="image/png,image/jpeg,image/webp"></label><label><input type="checkbox" name="remove" value="yes">画像を削除する</label><label><input type="checkbox" name="confirm" value="yes" required>画像の利用許諾を確認しました</label><button>画像を保存</button></form>'}
async function saveBadgeImage(env,session,request,form){
 if(!badgeImagesEnabled(env)||session?.role!=="admin")return json({error:"Forbidden"},403);
 const db=env.DB,id=form.get("id"),rev=form.get("revision"),file=form.get("image"),remove=form.get("remove")==="yes";
 if(!safeId(id)||!/^\d{1,9}$/.test(rev||"")||form.get("confirm")!=="yes"||(file&&typeof file.arrayBuffer!=="function")||(remove?(Number(rev)===0||file?.size):(!file?.size||file.size>131072)))return json({error:"Invalid image request"},400);
 if(!await badgeImageSchema(db))return json({error:"Badge image schema unavailable"},503);
 let bytes=new Uint8Array(),mime="";
 if(!remove){bytes=new Uint8Array(await file.arrayBuffer());mime=imageMime(bytes);if(!mime||mime!==file.type||bytes.length>131072)return json({error:"Invalid image"},400);}
 const auth=[session.id,await digest(cookie(request))];
 if(!remove&&env.PORTAL_MEDIA_INTAKE_ENABLED==="true"){
  if(!mediaIntakeEnabled(env))return json({error:"Media storage unavailable; no legacy fallback"},503);
  if(!await db.prepare("SELECT id FROM achievement_badge_master WHERE id=? AND "+projectSessionGuard).bind(id,...auth).first())return json({error:"Forbidden"},403);
  try{const mod=await import("./badge-media.mjs");bytes=await mod.prepareBadgeMedia({db,kv:env.MEDIA_KV,actor:session.id,id,revision:Number(rev),bytes,mime,imageMime});}catch{return json({error:"Badge image unavailable or storage limit reached"},409);}
 }else if(!remove&&await db.prepare("SELECT master_id FROM achievement_badge_images WHERE master_id=? AND substr(image_data,1,3)=X'6b763a'").bind(id).first())return json({error:"KV image replacement requires media storage enabled"},409);
 const result=Number(rev)===0?await db.prepare("INSERT INTO achievement_badge_images(master_id,mime,image_data,actor_id) SELECT id,?,?,? FROM achievement_badge_master WHERE id=? AND "+projectSessionGuard+" ON CONFLICT(master_id) DO NOTHING RETURNING 1 AS affected").bind(mime,bytes,session.id,id,...auth).all():await db.prepare("UPDATE achievement_badge_images SET mime=?,image_data=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE master_id=? AND revision=? AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(mime,bytes,session.id,id,Number(rev),...auth).all();
 return oneAffected(result)?redirect("/admin/achievements"):json({error:"Badge image changed"},409);
}
async function readBadgeImage(env,session,url,admin){
 if(!badgeImagesEnabled(env)||session?.role!==(admin?"admin":"member"))return json({error:"Forbidden"},403);
 const id=url.searchParams.get("id");if(!safeId(id))return json({error:"Not found"},404);
 const query="SELECT i.mime,i.image_data,i.revision FROM achievement_badge_images i JOIN achievement_badge_master m ON m.id=i.master_id WHERE i.master_id=? AND i.mime<>''"+(admin?"":" AND (m.enabled=1 OR EXISTS(SELECT 1 FROM achievement_badge_claims c WHERE c.master_id=m.id AND c.account_id=?))"),args=admin?[id]:[id,session.id];
 const row=await env.DB.prepare(query).bind(...args).first();
 if(!row)return json({error:"Not found"},404);
 let bytes=new Uint8Array(row.image_data);
 if(bytes[0]===107&&bytes[1]===118&&bytes[2]===58){
  try{bytes=await (await import("./badge-media.mjs")).readBadgeMedia(env.DB,env.MEDIA_KV,id,row);}catch{return json({error:"Image unavailable"},409);}
  if(!bytes)return json({error:"Not found"},404);
  const current=await env.DB.prepare(query).bind(...args).first();
  if(!current||current.revision!==row.revision||!await env.DB.prepare("SELECT id FROM accounts WHERE id=? AND role=? AND status='active'").bind(session.id,admin?"admin":"member").first())return json({error:"Forbidden"},403);
 }
 if(imageMime(bytes)!==row.mime||bytes.length>131072)return json({error:"Invalid image"},415);
 return new Response(bytes,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Cross-Origin-Resource-Policy":"same-origin"}});
}
async function achievementBadgesPage(env,session,url,admin){
 if(!achievementBadgesEnabled(env)||session?.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 const db=env.DB,base=admin?"/admin/achievements":"/achievements",offset=url.searchParams.get("offset")??"0";
 if(!/^\d{1,6}$/.test(offset))return json({error:"Invalid offset"},400);
 const masters=(await db.prepare("SELECT * FROM achievement_badge_master "+(admin?"":"WHERE enabled=1 ")+"ORDER BY title,id LIMIT 100").all()).results;
 const imagesEnabled=badgeImagesEnabled(env);
 if(imagesEnabled&&!await badgeImageSchema(db))return json({error:"Badge image schema unavailable"},503);
 const imageInfo=new Map(imagesEnabled?(await db.prepare("SELECT master_id,mime,revision FROM achievement_badge_images LIMIT 100").all()).results.map(x=>[x.master_id,x]):[]);
 const revocationReady=await badgeRevocationSchema(db);
 if(badgeRevocationEnabled(env)&&!revocationReady)return json({error:"Badge revocation schema unavailable"},503);
 const claims=(await db.prepare("SELECT c.*,m.title,m.criteria,m.evidence_kind,a.member_id"+(revocationReady?",r.reason AS revocation_reason,r.created_at AS revoked_at":"")+" FROM achievement_badge_claims c JOIN achievement_badge_master m ON m.id=c.master_id JOIN accounts a ON a.id=c.account_id "+(revocationReady?"LEFT JOIN achievement_badge_revocations r ON r.claim_id=c.id ":"")+(admin?"":"WHERE c.account_id=? ")+"ORDER BY (c.state='pending') DESC,c.created_at DESC,c.id LIMIT 26 OFFSET ?").bind(...(admin?[]:[session.id]),Number(offset)).all()).results;
 const evidence=admin?[]:(await db.prepare("SELECT id,kind,title FROM achievement_badge_evidence WHERE account_id=? ORDER BY title,id LIMIT 600").bind(session.id).all()).results;
 const claimForm=m=>'<form method="post" action="'+base+'">'+hInput("action","claim")+hInput("master",m.id)+'<label>根拠として共有する記録<select name="source">'+evidence.filter(x=>x.kind===m.evidence_kind).map(x=>taskOption(x.id,x.title,"")).join("")+'</select></label><label><input type="checkbox" name="confirm" value="yes" required>選択した記録の名称を運営の審査に共有します</label><button>獲得申請</button></form>';
 const catalog=masters.map(m=>'<article><h3>'+(badgeImageMarkup(m.id,imageInfo.get(m.id),admin)||badgeVisualHtml(m.evidence_kind))+esc(m.title)+'</h3><p>'+esc(m.criteria)+' / '+esc(badgeEvidenceKinds[m.evidence_kind])+'</p>'+(admin?'<form method="post" action="'+base+'">'+hInput("action","master-state")+hInput("id",m.id)+hInput("revision",m.revision)+hInput("enabled",m.enabled?0:1)+'<button>'+(m.enabled?"新規受付停止":"新規受付再開")+'</button></form>':evidence.some(x=>x.kind===m.evidence_kind)?claimForm(m):"<p>対象となる記録がありません。</p>")+(admin&&imagesEnabled?badgeImageForm(m,imageInfo.get(m.id)):"")+'</article>').join("");
 const cards=claims.slice(0,25).map(c=>{
 const fields=hInput("id",c.id)+hInput("revision",c.revision);
 const revoked=!!c.revoked_at;
 const revokeForm=admin&&badgeRevocationEnabled(env)&&c.state==="awarded"&&!revoked?'<form method="post" action="'+base+'">'+fields+hInput("action","revoke")+textField("reason","取り消し理由（本人に表示）",500)+'<label><input type="checkbox" name="confirm" value="yes" required>獲得資格を取り消すことを確認しました。公開済み掲載は別途対応します。</label><button>付与取り消し</button></form>':"";
 const removeForm=!admin&&badgeRemovalEnabled(env)&&c.state==="awarded"?'<form method="post" action="'+base+'">'+fields+hInput("action","remove-publication")+'<label><input type="checkbox" name="confirm" value="yes" required>公式プロフィールから掲載を削除します（獲得履歴は保持）</label><button>掲載削除を申請</button></form>':"";
 const action=revoked?"":c.state==="pending"?(admin?'<form method="post" action="'+base+'">'+fields+hInput("action","decide")+'<label>審査結果<select name="state"><option value="awarded">付与</option><option value="declined">見送り</option></select></label>'+textField("decision","本人に伝える審査結果",500)+'<button>審査確定</button></form>':'<form method="post" action="'+base+'">'+fields+hInput("action","withdraw")+'<button>申請取下げ</button></form>'):(!admin&&c.state==="awarded"?'<form method="post" action="'+base+'">'+fields+hInput("action","publish")+'<p>公開申請内容：'+esc(c.awarded_date+" / 【記念バッジ】"+c.title)+'</p><label><input type="checkbox" name="confirm" value="yes" required>公式プロフィールへの掲載を希望します</label><button>公開審査を申請</button></form>':"");
 return '<article><h3>'+(badgeImageMarkup(c.master_id,imageInfo.get(c.master_id),admin)||badgeVisualHtml(c.evidence_kind))+esc(c.title)+'</h3><p>'+esc(badgeStates[revoked?"revoked":c.state])+(admin?' / '+esc(c.member_id):"")+'</p><p>根拠：'+esc(c.source_title)+'</p><p>'+esc(c.decision)+'</p>'+(revoked?'<p>取り消し理由：'+esc(c.revocation_reason)+'</p><p>取り消し日時：'+esc(c.revoked_at)+' UTC</p>':"")+action+revokeForm+removeForm+'</article>';
 }).join("");
 const newForm=admin?'<details><summary>バッジマスター登録</summary><form method="post" action="'+base+'">'+hInput("action","master-create")+inputField("title","バッジ名",100)+textField("criteria","獲得条件",500)+'<label>根拠の種類<select name="kind">'+Object.entries(badgeEvidenceKinds).map(([k,v])=>taskOption(k,v,"")).join("")+'</select></label><button>登録</button></form></details>':"";
 const nav=n=>base+"?offset="+n;
 return page(admin?"operations":"activity","",200,(admin?adminBack:memberBack)+'<h2>活動実績・記念バッジ</h2><p>運営の審査により付与します。バッジは初期状態では非公開です。</p><p>記号は獲得条件の種類を示します。公式プロフィールへの公開は別途審査が必要です。掲載済みバッジの削除や付与内容の訂正は運営へご相談ください。</p>'+newForm+'<h3>バッジ一覧</h3>'+catalog+'<h3>申請・獲得状況</h3>'+(cards||"<p>該当する記録はありません。</p>")+'<p>'+(Number(offset)?'<a href="'+nav(Math.max(0,Number(offset)-25))+'">前の25件</a>　':"")+(claims.length>25?'<a href="'+nav(Number(offset)+25)+'">次の25件</a>':"")+'</p>');
}
async function saveAchievementBadge(env,session,request,form,admin){
 if(!achievementBadgesEnabled(env)||session?.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 const db=env.DB,base=admin?"/admin/achievements":"/achievements",action=form.get("action"),actor=session.id,id=form.get("id"),rev=form.get("revision");
 const guard=projectSessionGuard,auth=[actor,await digest(cookie(request))];
 let q;
 if(action==="master-create"&&admin){
 const title=getText(form,"title",100,true),criteria=getText(form,"criteria",500,true),kind=form.get("kind");
 if(!title||!criteria||!Object.hasOwn(badgeEvidenceKinds,kind))return json({error:"Invalid badge master"},400);
 q=db.prepare("INSERT INTO achievement_badge_master(id,title,criteria,evidence_kind,actor_id) SELECT ?,?,?,?,? WHERE "+guard+" AND (SELECT COUNT(*) FROM achievement_badge_master)<100 ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(crypto.randomUUID(),title,criteria,kind,actor,...auth);
 }else if(action==="claim"&&!admin){
 const master=form.get("master"),source=form.get("source");
 if(!safeId(master)||!safeId(source)||form.get("confirm")!=="yes")return json({error:"Invalid claim or confirmation"},400);
 q=db.prepare("INSERT INTO achievement_badge_claims(id,master_id,account_id,source_id,source_title,state,actor_id) SELECT ?,m.id,e.account_id,e.id,e.title,'pending',? FROM achievement_badge_master m JOIN achievement_badge_evidence e ON e.kind=m.evidence_kind WHERE m.id=? AND m.enabled=1 AND e.id=? AND e.account_id=? AND "+guard+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(crypto.randomUUID(),actor,master,source,actor,...auth);
 }else{
 if(!safeId(id)||!/^\d{1,9}$/.test(rev||"")||Number(rev)<1)return json({error:"Invalid badge record"},400);
 if(action==="master-state"&&admin){
 const enabled=form.get("enabled");if(!["0","1"].includes(enabled))return json({error:"Invalid state"},400);
 q=db.prepare("UPDATE achievement_badge_master SET enabled=?,revision=revision+1,actor_id=? WHERE id=? AND revision=? AND enabled<>? AND "+guard+" RETURNING 1 AS affected").bind(Number(enabled),actor,id,Number(rev),Number(enabled),...auth);
 }else if(action==="decide"&&admin){
 const state=form.get("state"),decision=getText(form,"decision",500,true);
 if(!["awarded","declined"].includes(state)||!decision)return json({error:"Invalid decision"},400);
 q=db.prepare("UPDATE achievement_badge_claims SET state=?,decision=?,awarded_date=?,revision=revision+1,actor_id=? WHERE id=? AND revision=? AND state='pending' AND (?<>'awarded' OR EXISTS(SELECT 1 FROM accounts WHERE id=achievement_badge_claims.account_id AND role='member' AND status='active')) AND "+guard+" RETURNING 1 AS affected").bind(state,decision,state==="awarded"?jstDate():"",actor,id,Number(rev),state,...auth);
 }else if(action==="withdraw"&&!admin){
 q=db.prepare("UPDATE achievement_badge_claims SET state='withdrawn',revision=revision+1,actor_id=? WHERE id=? AND revision=? AND account_id=? AND state='pending' AND "+guard+" RETURNING 1 AS affected").bind(actor,id,Number(rev),actor,...auth);
 }else if(action==="revoke"&&admin){
 if(!badgeRevocationEnabled(env))return json({error:"Forbidden"},403);
 const reason=getText(form,"reason",500,true);if(!reason||form.get("confirm")!=="yes")return json({error:"Reason and confirmation required"},400);
 if(!await badgeRevocationSchema(db))return json({error:"Badge revocation schema unavailable"},503);
 try{q=db.prepare("INSERT INTO achievement_badge_revocations(claim_id,claim_revision,reason,actor_id) SELECT c.id,c.revision,?,? FROM achievement_badge_claims c WHERE c.id=? AND c.revision=? AND c.state='awarded' AND "+guard+" AND NOT EXISTS(SELECT 1 FROM achievement_badge_revocations WHERE claim_id=c.id) AND NOT EXISTS(SELECT 1 FROM profile_requests WHERE account_id=c.account_id AND status IN ('draft','pending')) AND NOT EXISTS(SELECT 1 FROM publication_jobs WHERE account_id=c.account_id AND state='processing') RETURNING 1 AS affected").bind(reason,actor,id,Number(rev),...auth);return oneAffected(await q.all())?redirect(base):json({error:"Badge changed or publication pending"},409);}catch{return json({error:"Badge revocation unavailable"},409);}
 }else if(action==="remove-publication"&&!admin){
 if(!badgeRemovalEnabled(env))return json({error:"Forbidden"},403);
 if(form.get("confirm")!=="yes")return json({error:"Confirmation required"},400);
 const claim=await db.prepare("SELECT c.awarded_date,m.title FROM achievement_badge_claims c JOIN achievement_badge_master m ON m.id=c.master_id WHERE c.id=? AND c.revision=? AND c.account_id=? AND c.state='awarded'").bind(id,Number(rev),actor).first();
 if(!claim)return json({error:"Badge unavailable"},409);
 const member=(await publishedMembers(env)).find(x=>x.id===session.member_id);
 if(!member)return json({error:"Profile unavailable"},404);
 let record,revision;
 try{record={...recordPublication({kind:"activity",event_date:claim.awarded_date,title:"【記念バッジ】"+claim.title,description:""}),operation:"remove-badge",claimId:id};revision=await recordRevision(member,record);}catch{return json({error:"Published badge unavailable or ambiguous"},409);}
 q=db.prepare("INSERT INTO profile_requests(id,account_id,base_revision,patch_json,status) SELECT ?,?,?,?,'pending' WHERE "+guard+" AND EXISTS(SELECT 1 FROM achievement_badge_claims WHERE id=? AND revision=? AND account_id=? AND state='awarded') AND NOT EXISTS(SELECT 1 FROM profile_requests WHERE account_id=? AND status IN ('draft','pending')) RETURNING 1 AS affected").bind(crypto.randomUUID(),actor,revision,JSON.stringify({recordPublication:record}),...auth,id,Number(rev),actor,actor);
 if(!oneAffected(await q.all()))return json({error:"Badge changed or profile request already pending"},409);
 return redirect("/profile");
 }else if(action==="publish"&&!admin){
 if(form.get("confirm")!=="yes")return json({error:"Confirmation required"},400);
 const revocationReady=await badgeRevocationSchema(db);if(badgeRevocationEnabled(env)&&!revocationReady)return json({error:"Badge revocation schema unavailable"},503);
 const claim=await db.prepare("SELECT c.awarded_date,m.title FROM achievement_badge_claims c JOIN achievement_badge_master m ON m.id=c.master_id WHERE c.id=? AND c.revision=? AND c.account_id=? AND c.state='awarded'"+(revocationReady?" AND NOT EXISTS(SELECT 1 FROM achievement_badge_revocations r WHERE r.claim_id=c.id)":"")).bind(id,Number(rev),actor).first();
 if(!claim)return json({error:"Badge unavailable"},409);
 const member=(await publishedMembers(env)).find(x=>x.id===session.member_id);
 if(!member)return json({error:"Profile unavailable"},404);
 let record,revision;
 try{record=recordPublication({kind:"activity",event_date:claim.awarded_date,title:"【記念バッジ】"+claim.title,description:""});revision=await recordRevision(member,record);}catch{return json({error:"Already published or section unavailable"},409);}
 q=db.prepare("INSERT INTO profile_requests(id,account_id,base_revision,patch_json,status) SELECT ?,?,?,?,'pending' WHERE "+guard+" AND EXISTS(SELECT 1 FROM achievement_badge_claims WHERE id=? AND revision=? AND account_id=? AND state='awarded'"+(revocationReady?" AND NOT EXISTS(SELECT 1 FROM achievement_badge_revocations r WHERE r.claim_id=achievement_badge_claims.id)":"")+") AND NOT EXISTS(SELECT 1 FROM profile_requests WHERE account_id=? AND status IN ('draft','pending')) RETURNING 1 AS affected").bind(crypto.randomUUID(),actor,revision,JSON.stringify({recordPublication:record}),...auth,id,Number(rev),actor,actor);
 if(!oneAffected(await q.all()))return json({error:"Badge changed or profile request already pending"},409);
 return redirect("/profile");
 }else return json({error:"Forbidden"},403);
 }
 return oneAffected(await q.all())?redirect(base):json({error:"Badge record changed, unavailable or duplicate"},409);
}
const memberVoiceEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_MEMBER_VOICE_ENABLED==="true";
const voiceStates={submitted:"提出済み",reviewing:"審議中",accepted:"採用",declined:"見送り",implementing:"実施中",completed:"実施完了",withdrawn:"取下げ"};
const voiceTransitions={submitted:["reviewing","declined"],reviewing:["accepted","declined"],accepted:["implementing"],implementing:["completed"]};
async function voicePanel(env,session,row,admin){
 if(!memberVoiceEnabled(env)||row.category!=="feedback")return "";
 const db=env.DB,base=admin?"/admin/member-voice":"/member-voice",proposal=await db.prepare("SELECT * FROM member_voice_proposals WHERE request_id=?").bind(row.id).first();
 const fields=hInput("id",row.id)+hInput("revision",proposal?.revision||0);
 if(!proposal)return !admin&&supportOpen(row.state)?'<h3>改善提案として提出する</h3><p>本人と運営の間で審議・採否・実施状況を管理します。全員への公開や投票は行いません。</p><form method="post" action="'+base+'">'+fields+hInput("state","submitted")+'<label><input type="checkbox" name="confirm" value="yes" required>改善提案として審議を希望します</label><button>提出</button></form>':"";
 const history=(await db.prepare("SELECT revision,state,note,created_at FROM member_voice_history WHERE request_id=? ORDER BY revision DESC LIMIT 50").bind(row.id).all()).results;
 const options=admin?(voiceTransitions[proposal.state]||[]):["submitted","reviewing"].includes(proposal.state)?["withdrawn"]:[];
 return '<h3>改善提案の進捗：'+esc(voiceStates[proposal.state])+'</h3>'+history.map(x=>'<article><strong>'+esc(voiceStates[x.state])+'</strong><small> '+esc(displayJst(x.created_at))+'</small><pre>'+esc(x.note)+'</pre></article>').join("")+(options.length?'<form method="post" action="'+base+'">'+fields+'<label>次の状態<select name="state">'+options.map(x=>taskOption(x,voiceStates[x],"")).join("")+'</select></label>'+(admin?textField("note","本人に表示する審議結果・進捗",1000):"")+'<button>更新</button></form>':"");
}
async function memberVoicePage(env,session,url,admin){
 if(!memberVoiceEnabled(env)||session?.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 const db=env.DB,base=admin?"/admin/member-voice":"/member-voice",state=url.searchParams.get("state")??"all",off=url.searchParams.get("offset")??"0";
 if(!["all",...Object.keys(voiceStates)].includes(state)||!/^\d{1,6}$/.test(off))return json({error:"Invalid filter"},400);
 const offset=Number(off),rows=(await db.prepare("SELECT p.state,p.updated_at,r.id,r.title FROM member_voice_proposals p JOIN member_support_requests r ON r.id=p.request_id WHERE (?='all' OR p.state=?)"+(admin?"":" AND r.account_id=?")+" ORDER BY p.updated_at DESC,r.id LIMIT 26 OFFSET ?").bind(state,state,...(admin?[]:[session.id]),offset).all()).results;
 const detail=admin?"/admin/member-support/requests":"/member-support/requests";
 const filter='<form method="get" action="'+base+'"><label>状態<select name="state">'+[["all","すべて"],...Object.entries(voiceStates)].map(([k,v])=>taskOption(k,v,state)).join("")+'</select></label><button>表示</button></form>';
 const nav=n=>base+"?state="+encodeURIComponent(state)+"&amp;offset="+n;
 return page(admin?"operations":"activity","",200,(admin?adminBack:memberBack)+'<h2>メンバー意見・改善提案</h2><p>改善提案は本人と運営の間で管理します。</p>'+(admin?"":'<p><a href="'+detail+'">問い合わせ窓口で要望を登録し、改善提案として提出する</a></p>')+filter+(rows.slice(0,25).map(x=>'<article><a href="'+detail+'?id='+encodeURIComponent(x.id)+'">'+esc(x.title)+'</a><p>'+esc(voiceStates[x.state])+' / '+esc(displayJst(x.updated_at))+'</p></article>').join("")||"<p>該当する提案はありません。</p>")+'<p>'+(offset?'<a href="'+nav(Math.max(0,offset-25))+'">前の25件</a>　':"")+(rows.length>25?'<a href="'+nav(offset+25)+'">次の25件</a>':"")+'</p>');
}
async function saveMemberVoice(env,session,request,form,admin){
 if(!memberVoiceEnabled(env)||session?.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 const db=env.DB,id=form.get("id"),rev=form.get("revision"),state=form.get("state"),note=admin?getText(form,"note",1000,true):"";
 if(!safeId(id)||!/^\d{1,9}$/.test(rev||"")||!Object.hasOwn(voiceStates,state)||note===null)return json({error:"Invalid proposal"},400);
 const guard=projectSessionGuard,args=[session.id,await digest(cookie(request))];
 let q;
 if(Number(rev)===0){
 if(admin||state!=="submitted"||form.get("confirm")!=="yes")return json({error:"Confirmation required"},400);
 q=db.prepare("INSERT INTO member_voice_proposals(request_id,state,note,actor_id) SELECT id,'submitted','',? FROM member_support_requests WHERE id=? AND account_id=? AND category='feedback' AND state IN ('open','in_progress','waiting_member') AND "+guard+" ON CONFLICT(request_id) DO NOTHING RETURNING 1 AS affected").bind(session.id,id,session.id,...args);
 }else{
 const current=await db.prepare("SELECT p.state FROM member_voice_proposals p JOIN member_support_requests r ON r.id=p.request_id WHERE p.request_id=? AND p.revision=?"+(admin?"":" AND r.account_id=?")).bind(id,Number(rev),...(admin?[]:[session.id])).first();
 if(!current||!(admin?(voiceTransitions[current.state]||[]).includes(state):["submitted","reviewing"].includes(current.state)&&state==="withdrawn"))return json({error:"Proposal changed or unavailable"},409);
 q=db.prepare("UPDATE member_voice_proposals SET state=?,note=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE request_id=? AND revision=? AND state=? AND "+guard+(admin?"":" AND EXISTS(SELECT 1 FROM member_support_requests WHERE id=? AND account_id=?)")+" RETURNING 1 AS affected").bind(state,note,session.id,id,Number(rev),current.state,...args,...(admin?[]:[id,session.id]));
 }
 return oneAffected(await q.all())?redirect((admin?"/admin/member-support/requests":"/member-support/requests")+"?id="+id):json({error:"Proposal changed or unavailable"},409);
}
const supportRoutes={activity:"活動支援",technical:"技術・システム",operations:"コミュニティ運営"};
function supportRouteSelect(current="activity"){return '<label>問い合わせ区分<select name="route">'+Object.entries(supportRoutes).map(([k,v])=>'<option value="'+k+'"'+(current===k?" selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label>';}
function supportTicketLine(r){return '<p><small>受付番号：'+esc("POP-TKT-"+r.id)+' / '+esc(supportRoutes[r.route]||"未分類（既存案件）")+'</small></p>';}
const supportCategories={stream:"配信活動",event:"イベント",creative:"制作",direction:"活動方針",feedback:"要望",other:"その他"};
const supportStates={open:"受付中",in_progress:"対応中",waiting_member:"メンバー回答待ち",resolved:"解決済み",closed:"終了"};
const supportOpen=s=>["open","in_progress","waiting_member"].includes(s);
const supportPriorities={low:"低",normal:"通常",high:"高"};
async function supportCenterPage(env,session,url){
 const db=env.DB,base="/admin/member-support/requests",member=url.searchParams.get("member")||"",state=url.searchParams.get("state")||"active",assignee=url.searchParams.get("assignee")||"all";
 if((member&&!safeId(member))||!["active","all",...Object.keys(supportStates)].includes(state)||!["all","mine","unassigned"].includes(assignee))return json({error:"Invalid filter"},400);
 const desk=supportDeskEnabled(env),route=desk?(url.searchParams.get("route")??"all"):"all";
 if(desk&&(!["all","unclassified",...Object.keys(supportRoutes)].includes(route)||url.searchParams.getAll("route").length>1))return json({error:"Invalid route"},400);
 const routeFilter=desk?" AND (?='all' OR COALESCE(z.route,'unclassified')=?)":"",routeArgs=desk?[route,route]:[];
 const counts=(await db.prepare("SELECT r.state,COUNT(*) AS n FROM member_support_requests r "+(desk?"LEFT JOIN support_desk_routes z ON z.request_id=r.id ":"")+"WHERE (?='' OR r.account_id=?)"+routeFilter+" GROUP BY r.state").bind(member,member,...routeArgs).all()).results;
 const rows=(await db.prepare("SELECT r.id,r.account_id,r.title,r.state,r.updated_at,m.member_id,COALESCE(x.priority,'normal') AS priority,x.assignee_id,a.email AS assignee_email,a.status AS assignee_status"+(desk?",z.route":"")+" FROM member_support_requests r JOIN accounts m ON m.id=r.account_id LEFT JOIN member_support_assignments x ON x.request_id=r.id LEFT JOIN accounts a ON a.id=x.assignee_id "+(desk?"LEFT JOIN support_desk_routes z ON z.request_id=r.id ":"")+"WHERE (?='' OR r.account_id=?) AND (?='all' OR (?='active' AND r.state IN ('open','in_progress','waiting_member')) OR r.state=?) AND (?='all' OR (?='mine' AND x.assignee_id=?) OR (?='unassigned' AND (x.assignee_id IS NULL OR a.status<>'active')))"+routeFilter+" ORDER BY (r.state IN ('resolved','closed')),CASE x.priority WHEN 'high' THEN 0 WHEN 'low' THEN 2 ELSE 1 END,r.updated_at DESC,r.id LIMIT 100").bind(member,member,state,state,state,assignee,assignee,session.id,assignee,...routeArgs).all()).results;
 const link=(st,who,rt=route)=>base+"?state="+encodeURIComponent(st)+"&amp;assignee="+encodeURIComponent(who)+(member?"&amp;member="+encodeURIComponent(member):"")+(desk?"&amp;route="+encodeURIComponent(rt):"");
 const routeLinks=desk?'<p>'+[["all","全区分"],["unclassified","未分類"],...Object.entries(supportRoutes)].map(([k,v])=>'<a href="'+link(state,assignee,k)+'">'+esc(v)+'</a>').join("　")+'</p>':"";
 const metrics=Object.entries(supportStates).map(([k,v])=>'<a class="portal-metric" href="'+link(k,assignee)+'"><small>'+esc(v)+'</small><strong>'+esc(counts.find(x=>x.state===k)?.n||0)+'件</strong></a>').join("");
 const filters=[["active","対応中の案件"],["all","全状態"]].concat(Object.entries(supportStates)).map(([k,v])=>'<a href="'+link(k,assignee)+'">'+esc(v)+'</a>').join("　");
 const owners=[["all","全担当者"],["mine","自分の担当"],["unassigned","未割当・無効な担当者"]].map(([k,v])=>'<a href="'+link(state,k)+'">'+esc(v)+'</a>').join("　");
 const cards=rows.map(r=>'<article><a href="'+base+'?id='+encodeURIComponent(r.id)+'"><strong>'+esc(r.title)+'</strong></a>'+(desk?supportTicketLine(r):"")+'<p>'+esc(supportStates[r.state])+' / 優先度 '+esc(supportPriorities[r.priority])+' / 担当 '+esc(r.assignee_email?(r.assignee_email+(r.assignee_status!=="active"?"（無効）":"")):"未割当")+'</p><p>'+esc(r.member_id)+' / '+esc(displayJst(r.updated_at))+'</p><a href="/admin/dossier?member='+encodeURIComponent(r.account_id)+'">メンバーカルテ</a>　<a href="'+base+'?member='+encodeURIComponent(r.account_id)+'&amp;state=all">支援履歴</a></article>').join("");
 return page("operations","",200,adminBack+'<div class="portal-hero"><small>MEMBER SUPPORT CENTER</small><h2>'+(desk?"総合問い合わせ管理":"メンバー活動支援管理")+'</h2></div><p>運営専用。本人限定の活動目標や活動メモ本文は表示しません。</p><div class="portal-metrics">'+metrics+'</div><p>'+filters+'</p><p>'+owners+'</p>'+routeLinks+(member?'<p><a href="'+base+'">全メンバーへ戻る</a></p>':"")+'<p><a href="/admin/member-support/resources">活動支援資料管理</a>　<a href="/admin/dossier">メンバーカルテ</a></p><h2>案件一覧（最大100件）</h2>'+(cards||"<p>該当案件なし</p>"));
}
async function supportAssignmentPanel(db,row){
 const assignment=await db.prepare("SELECT x.*,a.email,a.status FROM member_support_assignments x LEFT JOIN accounts a ON a.id=x.assignee_id WHERE x.request_id=?").bind(row.id).first();
 const admins=(await db.prepare("SELECT id,email FROM accounts WHERE role='admin' AND status='active' ORDER BY email").all()).results;
 const info='<p>優先度：'+esc(supportPriorities[assignment?.priority||"normal"])+' / 担当：'+esc(assignment?.email?(assignment.email+(assignment.status!=="active"?"（無効）":"")):"未割当")+'</p>';
 if(!supportOpen(row.state))return info;
 return info+'<form method="post" action="/admin/member-support/assign">'+hInput("id",row.id)+hInput("revision",assignment?.revision||0)+hInput("request_revision",row.revision)+'<label>担当者<select name="assignee_id"><option value="">未割当</option>'+admins.map(a=>'<option value="'+esc(a.id)+'"'+(a.id===assignment?.assignee_id?" selected":"")+'>'+esc(a.email)+'</option>').join("")+'</select></label><label>優先度<select name="priority">'+Object.entries(supportPriorities).map(([k,v])=>'<option value="'+k+'"'+(k===(assignment?.priority||"normal")?" selected":"")+'>'+v+'</option>').join("")+'</select></label><button>担当・優先度を保存</button></form>';
}
async function mutateSupportAssignment(env,session,form){
 const db=env.DB,id=form.get("id"),assignee=form.get("assignee_id"),priority=form.get("priority"),revision=Number(form.get("revision")),requestRevision=Number(form.get("request_revision")),actor=session.id;
 if(!safeId(id)||typeof assignee!=="string"||(assignee&&!safeId(assignee))||!Object.hasOwn(supportPriorities,priority)||!Number.isSafeInteger(revision)||revision<0||!Number.isSafeInteger(requestRevision)||requestRevision<1)return json({error:"Invalid assignment"},400);
 const guard="EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') AND (?='' OR EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')) AND EXISTS(SELECT 1 FROM member_support_requests WHERE id=? AND revision=? AND state IN ('open','in_progress','waiting_member'))";
 const params=[actor,assignee,assignee,id,requestRevision];
 const result=revision===0?await db.prepare("INSERT INTO member_support_assignments(request_id,assignee_id,priority,updated_by) SELECT ?,?,?,? WHERE "+guard+" ON CONFLICT(request_id) DO NOTHING RETURNING 1 AS affected").bind(id,assignee||null,priority,actor,...params).all():await db.prepare("UPDATE member_support_assignments SET assignee_id=?,priority=?,updated_by=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE request_id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(assignee||null,priority,actor,id,revision,...params).all();
 return oneAffected(result)?redirect("/admin/member-support/requests?id="+id):json({error:"Assignment changed or unavailable"},409);
}
async function supportDelegationPanel(db,row){
 const grant=await db.prepare("SELECT * FROM support_desk_delegations WHERE request_id=?").bind(row.id).first();
 const candidates=(await db.prepare("SELECT e.*,a.member_id FROM support_desk_eligible e JOIN accounts a ON a.id=e.account_id WHERE e.request_id=? ORDER BY e.department_name,e.title,a.member_id LIMIT 501").bind(row.id).all()).results;
 if(candidates.length>500)return "<p>委任候補が上限を超えています。</p>";
 const active=grant&&await db.prepare("SELECT department_name FROM support_desk_delegate_access WHERE request_id=?").bind(row.id).first();
 const timed=delegationExpiryEnabled(env),expiry=grant?.expires_at;
 const history=timed?(await db.prepare("SELECT revision,mode,expires_at,created_at FROM support_desk_delegation_history WHERE request_id=? ORDER BY revision DESC LIMIT 50").bind(row.id).all()).results:[];
 const expiryText=timed&&grant?'<p>委任期限：'+esc(expiry?displayJst(new Date(expiry*1000).toISOString().replace("T"," ").slice(0,19)):"期限なし（従来設定）")+'</p>':"";
 const h=hInput("id",row.id)+hInput("revision",grant?.revision||0)+hInput("request_revision",row.revision);
 const info='<h3>部署担当者への個別委任</h3><p>現在：'+esc(active?active.department_name+" / "+grant.mode:"委任なし・失効")+'</p><p>指定した担当者だけに相談本文を共有します。区分や所属部署だけでは閲覧権限は付与されません。</p>';
 const form=candidates.length?'<form method="post" action="/admin/member-support/delegate">'+h+'<label>担当者・役職<select name="target">'+candidates.map(e=>'<option value="'+esc(e.account_id+"|"+e.position_id+"|"+e.appointment_revision+"|"+e.route_revision)+'">'+esc(e.department_name+" / "+e.title+" / "+e.member_id)+'</option>').join("")+'</select></label><label>権限<select name="mode"><option value="read">閲覧のみ</option><option value="reply">閲覧・返信</option></select></label>'+(timed?'<label>委任期間<select name="duration"><option value="1">1日</option><option value="3">3日</option><option value="7">7日</option><option value="14">14日</option><option value="30">30日</option></select></label>':"")+'<button>委任を保存</button></form>':"";
 const revoke=grant&&grant.mode!=="off"?'<form method="post" action="/admin/member-support/delegate">'+h+hInput("mode","off")+'<button>委任解除</button></form>':"";
 return info+expiryText+form+revoke+(timed?'<details data-rb-preview><summary>委任変更履歴（最新50件）</summary>'+history.map(h=>'<p>Rev '+esc(h.revision)+' / '+esc(h.mode)+' / '+esc(h.expires_at?displayJst(new Date(h.expires_at*1000).toISOString().replace("T"," ").slice(0,19)):"期限なし")+' / '+esc(displayJst(h.created_at))+'</p>').join("")+'</details>':"");
}
const delegationExpiryEnabled=env=>supportDelegationEnabled(env)&&env.PORTAL_DELEGATION_EXPIRY_ENABLED==="true";
async function saveSupportDelegation(env,session,request,form){
 if(!supportDelegationEnabled(env)||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const db=env.DB,id=form.get("id"),rev=form.get("revision"),rr=form.get("request_revision"),mode=form.get("mode");
 if(!safeId(id)||!/^\d{1,9}$/.test(rev||"")||!/^\d{1,9}$/.test(rr||"")||!["read","reply","off"].includes(mode))return json({error:"Invalid delegation"},400);
 const guard=projectSessionGuard+" AND "+ADMIN_GUARD+" AND EXISTS(SELECT 1 FROM member_support_requests WHERE id=? AND revision=?)",args=[session.id,await digest(cookie(request)),session.id,id,Number(rr)];
 let q;
 if(mode==="off")q=db.prepare("UPDATE support_desk_delegations SET mode='off',revision=revision+1,actor_id=? WHERE request_id=? AND revision=? AND mode<>'off' AND "+guard+" RETURNING 1 AS affected").bind(session.id,id,Number(rev),...args);
 else{
 const [account,position,ar,zr,extra]=String(form.get("target")||"").split("|");
 if(extra!==undefined||!safeId(account)||!safeId(position)||!/^\d{1,9}$/.test(ar||"")||!/^\d{1,9}$/.test(zr||""))return json({error:"Invalid target"},400);
 const eligible="EXISTS(SELECT 1 FROM support_desk_eligible WHERE request_id=? AND account_id=? AND position_id=? AND appointment_revision=? AND route_revision=?)",ea=[id,account,position,Number(ar),Number(zr)];
 const timed=delegationExpiryEnabled(env),duration=form.get("duration");
 if(timed&&!["1","3","7","14","30"].includes(duration))return json({error:"Invalid delegation duration"},400);
 if(timed){
 q=Number(rev)===0?db.prepare("INSERT INTO support_desk_delegations(request_id,account_id,position_id,appointment_revision,route_revision,mode,actor_id,expires_at) SELECT ?,?,?,?,?,?,?,unixepoch()+? WHERE "+guard+" AND "+eligible+" ON CONFLICT(request_id) DO NOTHING RETURNING 1 AS affected").bind(...ea,mode,session.id,Number(duration)*86400,...args,...ea):db.prepare("UPDATE support_desk_delegations SET account_id=?,position_id=?,appointment_revision=?,route_revision=?,mode=?,actor_id=?,revision=revision+1,expires_at=unixepoch()+? WHERE request_id=? AND revision=? AND "+guard+" AND "+eligible+" RETURNING 1 AS affected").bind(account,position,Number(ar),Number(zr),mode,session.id,Number(duration)*86400,id,Number(rev),...args,...ea);
 }else q=Number(rev)===0?db.prepare("INSERT INTO support_desk_delegations(request_id,account_id,position_id,appointment_revision,route_revision,mode,actor_id) SELECT ?,?,?,?,?,?,? WHERE "+guard+" AND "+eligible+" ON CONFLICT(request_id) DO NOTHING RETURNING 1 AS affected").bind(...ea,mode,session.id,...args,...ea):db.prepare("UPDATE support_desk_delegations SET account_id=?,position_id=?,appointment_revision=?,route_revision=?,mode=?,actor_id=?,revision=revision+1 WHERE request_id=? AND revision=? AND "+guard+" AND "+eligible+" RETURNING 1 AS affected").bind(account,position,Number(ar),Number(zr),mode,session.id,id,Number(rev),...args,...ea);
 }
 return oneAffected(await q.all())?redirect("/admin/member-support/requests?id="+id):json({error:"Delegation changed or unavailable"},409);
}
async function staffSupportDesk(env,session,url){
 if(!supportDelegationEnabled(env)||!session||!await staffIdentity(env.DB,session))return json({error:"Forbidden"},403);
 const db=env.DB,id=url.searchParams.get("id"),base="/staff/support-desk";
 if(id!==null&&!safeId(id))return json({error:"Invalid ticket"},400);
 const rows=(await db.prepare("SELECT r.id,r.title,r.state,r.revision,x.mode,x.revision AS grant_revision,x.department_name FROM support_desk_delegate_access x JOIN member_support_requests r ON r.id=x.request_id WHERE x.account_id=? AND (? IS NULL OR r.id=?) ORDER BY r.updated_at DESC,r.id LIMIT 100").bind(session.id,id,id).all()).results;
 const back='<p><a href="/staff">STAFF PORTALへ戻る</a>　<a href="'+base+'">担当問い合わせ一覧</a></p>';
 if(id===null)return page("oxStaffSupport","",200,back+'<h2>担当問い合わせ</h2>'+ (rows.map(r=>'<article><a href="'+base+'?id='+encodeURIComponent(r.id)+'">'+esc(r.title)+'</a><p>'+esc(r.department_name)+' / '+esc(supportStates[r.state])+'</p></article>').join("")||"<p>担当案件はありません。</p>"),session.role);
 const row=rows[0];if(!row)return json({error:"Not found"},404);
 const messages=(await db.prepare("SELECT m.body,m.created_at,CASE WHEN m.sender_id=r.account_id THEN 'メンバー' ELSE '運営' END AS label FROM member_support_request_messages m JOIN member_support_requests r ON r.id=m.request_id WHERE m.request_id=? AND EXISTS(SELECT 1 FROM support_desk_delegate_access x WHERE x.request_id=r.id AND x.account_id=? AND x.revision=?) ORDER BY m.created_at DESC,m.id DESC LIMIT 200").bind(id,session.id,row.grant_revision).all()).results.reverse();
 if(!await db.prepare("SELECT 1 FROM support_desk_delegate_access WHERE request_id=? AND account_id=? AND revision=?").bind(id,session.id,row.grant_revision).first())return json({error:"Not found"},404);
 const reply=row.mode==="reply"?'<form method="post" action="'+base+'">'+hInput("id",id)+hInput("revision",row.revision)+hInput("grant_revision",row.grant_revision)+textField("body","返信",4000)+'<button>返信する</button></form>':"<p>閲覧のみ</p>";
 return page("oxStaffSupport","",200,back+'<h2>'+esc(row.title)+'</h2><p>'+esc(row.department_name)+' / '+esc(supportStates[row.state])+'</p>'+messages.map(x=>'<article><strong>'+esc(x.label)+'</strong><small>'+esc(displayJst(x.created_at))+'</small><pre>'+esc(x.body)+'</pre></article>').join("")+reply,session.role);
}
async function replyStaffSupport(env,session,request,form){
 if(!supportDelegationEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,id=form.get("id"),rev=form.get("revision"),gr=form.get("grant_revision"),body=getText(form,"body",4000,true);
 if(!safeId(id)||!/^\d{1,9}$/.test(rev||"")||!/^\d{1,9}$/.test(gr||"")||!body)return json({error:"Invalid reply"},400);
 const guard=projectSessionGuard+" AND EXISTS(SELECT 1 FROM support_desk_delegate_access WHERE request_id=? AND account_id=? AND revision=? AND mode='reply')",args=[session.id,await digest(cookie(request)),id,session.id,Number(gr)];
 if(!await db.prepare("SELECT 1 WHERE "+guard).bind(...args).first())return json({error:"Forbidden"},403);
 const marker=crypto.randomUUID(),revision=Number(rev);
 const result=await db.batch([db.prepare("UPDATE member_support_requests SET state=CASE WHEN state='open' THEN 'in_progress' ELSE state END,revision=revision+1,updated_at=? WHERE id=? AND revision=? AND "+guard+" AND (SELECT COUNT(*) FROM member_support_request_messages WHERE request_id=?)<500 RETURNING 1 AS affected").bind(marker,id,revision,...args,id),db.prepare("INSERT INTO member_support_request_messages(id,request_id,sender_id,body) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM member_support_requests WHERE id=? AND revision=? AND updated_at=?)").bind(crypto.randomUUID(),id,session.id,body,id,revision+1,marker),db.prepare("UPDATE member_support_requests SET revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND updated_at=?").bind(id,revision+1,marker)]);
 return oneAffected(result[0])?redirect("/staff/support-desk?id="+id):json({error:"Ticket changed or message limit"},409);
}
async function supportRequestsPage(env,session,url,admin){
 const db=env.DB,base=admin?"/admin/member-support/requests":"/member-support/requests",id=url.searchParams.get("id")||"";
 if(id&&!safeId(id))return json({error:"Invalid request"},400);
 const back=admin?adminBack:memberBack,desk=supportDeskEnabled(env);
 if(admin&&!id)return await supportCenterPage(env,session,url);
 if(id){
 const row=await db.prepare("SELECT r.*,a.member_id"+(desk?",z.route,z.revision AS route_revision":"")+" FROM member_support_requests r JOIN accounts a ON a.id=r.account_id "+(desk?"LEFT JOIN support_desk_routes z ON z.request_id=r.id ":"")+"WHERE r.id=?"+(admin?"":" AND r.account_id=?")).bind(...(admin?[id]:[id,session.id])).first();
 if(!row)return json({error:"Not found"},404);
 const messages=(await db.prepare("SELECT m.body,m.created_at,CASE WHEN m.sender_id=r.account_id THEN 'member' ELSE 'admin' END AS role FROM member_support_request_messages m JOIN member_support_requests r ON r.id=m.request_id WHERE m.request_id=? ORDER BY m.created_at DESC,m.id DESC LIMIT 200").bind(id).all()).results.reverse();
 const h=hInput("id",id)+hInput("revision",row.revision);
 const routePanel=desk?supportTicketLine(row)+(admin&&supportOpen(row.state)?'<form method="post" action="'+base+'/route">'+h+hInput("route_revision",row.route_revision||0)+supportRouteSelect(row.route)+'<button>区分変更</button></form>':""):"";
 const thread=messages.map(m=>'<article><strong>'+ (m.role==="admin"?"運営":"メンバー")+'</strong><small> '+esc(displayJst(m.created_at))+'</small><pre>'+esc(m.body)+'</pre></article>').join("");
 const reply=supportOpen(row.state)?'<form method="post" action="'+base+'/reply">'+h+textField("body","返信",4000)+'<button>送信</button></form>':"";
 const transitions=admin?({open:["in_progress","waiting_member","resolved","closed"],in_progress:["waiting_member","resolved","closed"],waiting_member:["in_progress","resolved","closed"],resolved:["in_progress","closed"],closed:[]}[row.state]||[]):(row.state==="resolved"?["open","closed"]:supportOpen(row.state)?["closed"]:[]);
 const actions=transitions.map(state=>'<form method="post" action="'+base+'/state">'+h+hInput("state",state)+'<button>'+esc(supportStates[state])+'に変更</button></form>').join("");
 return page(admin?"operations":"activity","",200,back+'<p><a href="'+base+'">相談一覧へ戻る</a></p><h2>'+esc(row.title)+'</h2>'+routePanel+'<p>'+esc(supportCategories[row.category])+' / '+esc(supportStates[row.state])+(admin?' / '+esc(row.member_id||""):"")+'</p>'+(admin?await supportAssignmentPanel(db,row):'')+(admin&&supportDelegationEnabled(env)&&await systemAdmin(db,session)?await supportDelegationPanel(db,row):"")+await voicePanel(env,session,row,admin)+'<p>相談内容は本人と運営のみ閲覧できます。</p><h3>対応履歴（最新200件）</h3>'+thread+reply+actions);
 }
 const rows=(await db.prepare("SELECT r.*,a.member_id"+(desk?",z.route":"")+" FROM member_support_requests r JOIN accounts a ON a.id=r.account_id "+(desk?"LEFT JOIN support_desk_routes z ON z.request_id=r.id ":"")+(admin?"":"WHERE r.account_id=? ")+"ORDER BY (r.state IN ('resolved','closed')),r.updated_at DESC,r.id LIMIT 100").bind(...(admin?[]:[session.id])).all()).results;
 const cards=rows.map(r=>'<article><a href="'+base+'?id='+encodeURIComponent(r.id)+'"><strong>'+esc(r.title)+'</strong></a>'+(desk?supportTicketLine(r):"")+'<p>'+esc(supportCategories[r.category])+' / '+esc(supportStates[r.state])+(admin?' / '+esc(r.member_id||""):"")+'</p><small>'+esc(displayJst(r.updated_at))+'</small></article>').join("");
 const create=admin?"":'<details><summary>新しい相談を登録</summary><form method="post" action="'+base+'/create">'+inputField("title","件名",150)+(desk?supportRouteSelect():"")+'<label>カテゴリ<select name="category">'+Object.entries(supportCategories).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join("")+'</select></label>'+textField("body","相談内容",4000)+'<button>相談を送信</button></form></details>';
 return page(admin?"operations":"activity","",200,back+'<h2>'+(desk?"総合問い合わせ窓口":"活動支援・相談窓口")+'</h2><p>本人と運営の間だけで共有されます。公式HPには公開されません。</p>'+create+(cards||"<p>相談はありません。</p>"));
}
async function mutateSupportRequest(env,session,form,path,admin){
 const db=env.DB,base=admin?"/admin/member-support/requests":"/member-support/requests",owner=session.id;
 const role=admin?"admin":"member",active="EXISTS(SELECT 1 FROM accounts WHERE id=? AND role=? AND status='active')",desk=supportDeskEnabled(env);
 if(path.endsWith("/create")){
 if(admin)return json({error:"Forbidden"},403);
 const title=getText(form,"title",150,true),body=getText(form,"body",4000,true),category=form.get("category");
 if(!title||!body||!Object.hasOwn(supportCategories,category))return json({error:"Invalid request"},400);
 const route=desk?(form.get("route")??"activity"):"activity";
 if(desk&&!Object.hasOwn(supportRoutes,route))return json({error:"Invalid route"},400);
 const id=crypto.randomUUID(),message=crypto.randomUUID();
 const result=await db.batch([db.prepare("INSERT INTO member_support_requests(id,account_id,category,title) SELECT ?,?,?,? WHERE "+active+" AND (SELECT COUNT(*) FROM member_support_requests WHERE account_id=?)<100 RETURNING 1 AS affected").bind(id,owner,category,title,owner,role,owner),db.prepare("INSERT INTO member_support_request_messages(id,request_id,sender_id,body) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM member_support_requests WHERE id=? AND account_id=?)").bind(message,id,owner,body,id,owner),...(desk?[db.prepare("INSERT INTO support_desk_routes(request_id,route,actor_id) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM member_support_requests WHERE id=? AND account_id=?)").bind(id,route,owner,id,owner)]:[])]);
 return oneAffected(result[0])?redirect(base+"?id="+id):json({error:"Request limit or account unavailable"},409);
 }
 const id=form.get("id"),revision=Number(form.get("revision"));
 if(!safeId(id)||!Number.isSafeInteger(revision)||revision<1)return json({error:"Invalid request"},400);
 const row=await db.prepare("SELECT * FROM member_support_requests WHERE id=?"+(admin?"":" AND account_id=?")).bind(...(admin?[id]:[id,owner])).first();
 if(!row||row.revision!==revision)return json({error:"Request unavailable or changed"},409);
 const guard="id=? AND revision=? AND "+active+(admin?"":" AND account_id=?"),args=[id,revision,owner,role,...(admin?[]:[owner])];
 if(path.endsWith("/route")){
 if(!desk||!admin)return json({error:"Forbidden"},403);
 const route=form.get("route"),rr=form.get("route_revision");
 if(!Object.hasOwn(supportRoutes,route)||typeof rr!=="string"||!/^[0-9]{1,9}$/.test(rr))return json({error:"Invalid route"},400);
 const check="EXISTS(SELECT 1 FROM member_support_requests WHERE id=? AND revision=? AND state IN ('open','in_progress','waiting_member')) AND "+active,args=[id,revision,owner,role];
 const q=Number(rr)===0?db.prepare("INSERT INTO support_desk_routes(request_id,route,actor_id) SELECT ?,?,? WHERE "+check+" ON CONFLICT(request_id) DO NOTHING RETURNING 1 AS affected").bind(id,route,owner,...args):db.prepare("UPDATE support_desk_routes SET route=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE request_id=? AND revision=? AND route<>? AND "+check+" RETURNING 1 AS affected").bind(route,owner,id,Number(rr),route,...args);
 return oneAffected(await q.all())?redirect(base+"?id="+id):json({error:"Route changed or unavailable"},409);
 }
 if(path.endsWith("/state")){
 const state=form.get("state"),allowed=admin?({open:["in_progress","waiting_member","resolved","closed"],in_progress:["waiting_member","resolved","closed"],waiting_member:["in_progress","resolved","closed"],resolved:["in_progress","closed"],closed:[]}[row.state]||[]):(row.state==="resolved"?["open","closed"]:supportOpen(row.state)?["closed"]:[]);
 if(!allowed.includes(state))return json({error:"Invalid state transition"},409);
 const result=await db.prepare("UPDATE member_support_requests SET state=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE "+guard+" RETURNING 1 AS affected").bind(state,...args).all();
 return oneAffected(result)?redirect(base+"?id="+id):json({error:"Request changed"},409);
 }
 const body=getText(form,"body",4000,true);
 if(!body)return json({error:"Invalid reply"},400);
 if(!supportOpen(row.state))return json({error:"Request closed"},409);
 const next=admin?(row.state==="open"?"in_progress":row.state):(row.state==="waiting_member"?"in_progress":row.state);
 const marker=crypto.randomUUID();
 const result=await db.batch([db.prepare("UPDATE member_support_requests SET state=?,revision=revision+1,updated_at=? WHERE "+guard+" AND (SELECT COUNT(*) FROM member_support_request_messages WHERE request_id=?)<500 RETURNING 1 AS affected").bind(next,marker,...args,id),db.prepare("INSERT INTO member_support_request_messages(id,request_id,sender_id,body) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM member_support_requests WHERE id=? AND revision=? AND updated_at=?)").bind(crypto.randomUUID(),id,owner,body,id,revision+1,marker),db.prepare("UPDATE member_support_requests SET revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND updated_at=?").bind(id,revision+1,marker)]);
 return oneAffected(result[0])?redirect(base+"?id="+id):json({error:"Request changed or message limit"},409);
}
const knowledgeCenterEnabled=env=>productionReady(env)&&env.PORTAL_KNOWLEDGE_CENTER_ENABLED==="true";
function knowledgeQuery(env,url){
 if(!knowledgeCenterEnabled(env))return {q:""};
 const q=url.searchParams.get("q")??"";
 if(url.searchParams.getAll("q").length>1||q.length>100||/[\u0000-\u001f\u007f]/.test(q))return null;
 return {q:q.trim()};
}
function knowledgeSearchField(q){return '<label>キーワード<input name="q" maxlength="100" value="'+esc(q)+'"></label>';}
const creativeAssetsEnabled=env=>productionReady(env)&&memberSupportEnabled(env)&&env.PORTAL_CREATIVE_ASSETS_ENABLED==="true";
function creativeAssetUrl(value){
 const safe=supportResourceUrl(value);if(!safe)return null;
 const u=new URL(safe);
 // No query parameters, fragments, credentials or signed links. Path tokens still require human review.
 return u.search||u.hash||safe.includes("?")||safe.includes("#")?null:safe;
}
const resourceCategories={guide:"ガイド",template:"テンプレート",asset:"素材",event:"イベント",other:"その他"};
const resourceStates={draft:"下書き",published:"公開中",archived:"保管済み"};
function supportResourceUrl(value){
 if(typeof value!=="string"||value.length>1000||/[\\\s\u0000-\u001f\u007f]/.test(value))return null;
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||!u.hostname.includes(".")||u.hostname.endsWith(".local")||u.hostname.endsWith(".localhost")||/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)||u.hostname.startsWith("["))return null;return u.href.length<=1000?u.href:null;}catch{return null;}
}
const RESOURCE_IMAGE_ONLY="https://poppoo.invalid/kv-resource";
function supportResourceFields(r={},assets=false){
 return inputField("title","資料名",150,r.title||"")+'<label>カテゴリ<select name="category">'+Object.entries(resourceCategories).map(([k,v])=>'<option value="'+k+'"'+(k===(r.category||"guide")?" selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label>'+textField("description","説明",2000,r.description||"")+(r.url===RESOURCE_IMAGE_ONLY?hInput("url",RESOURCE_IMAGE_ONLY)+'<p>画像ファイル登録型の素材</p>':inputField("url","資料URL（HTTPS）",1000,r.url||""))+(assets?'<p>公式素材のURLは公開用の固定HTTPSリンクとし、認証情報、署名付きURL、非公開共有トークンを含めないでください。利用条件は説明欄に記載してください。</p>':"");
}
async function supportResourcesPage(env,url,admin){
 const db=env.DB,base=admin?"/admin/member-support/resources":"/member-support/resources",category=url.searchParams.get("category")||"all";
 if(category!=="all"&&!Object.hasOwn(resourceCategories,category))return json({error:"Invalid category"},400);
 const assets=creativeAssetsEnabled(env),history=url.searchParams.get("history");
 if(history!==null){
 if(!assets||!admin)return json({error:"Forbidden"},403);
 if(!safeId(history)||url.searchParams.getAll("history").length!==1)return json({error:"Invalid resource"},400);
 const row=await db.prepare("SELECT id,title,category FROM member_support_resources WHERE id=? AND category='asset'").bind(history).first();
 if(!row)return json({error:"Not found"},404);
 const versions=(await db.prepare("SELECT revision,title,published_at FROM creative_asset_versions WHERE resource_id=? ORDER BY revision DESC LIMIT 100").bind(history).all()).results;
 return page("operations","",200,adminBack+'<p><a href="'+base+'?category=asset">公式素材管理へ戻る</a></p><h2>'+esc(row.title)+' / 公開版履歴</h2><p>導入後に公開承認された版の記録です。旧版のファイル本体・URLは保持しません。</p>'+(versions.map(v=>'<article><strong>Rev '+esc(v.revision)+' / '+esc(v.title)+'</strong><p>'+esc(displayJst(v.published_at))+'</p></article>').join("")||"<p>公開版履歴はありません。</p>"));
 }
 const query=knowledgeQuery(env,url);if(!query)return json({error:"Invalid search"},400);
 const q=query.q,search=knowledgeCenterEnabled(env),focus=url.searchParams.get("focus");
 if(focus!==null&&(!safeId(focus)||url.searchParams.getAll("focus").length!==1))return json({error:"Invalid resource"},400);
 const rows=(await db.prepare("SELECT * FROM member_support_resources WHERE (?='all' OR category=?)"+(admin?"":" AND state='published'")+(search?" AND (?='' OR instr(lower(title),lower(?))>0 OR instr(lower(description),lower(?))>0)":"")+(focus?" AND id=?":"")+" ORDER BY updated_at DESC,id LIMIT 200").bind(category,category,...(search?[q,q,q]:[]),...(focus?[focus]:[])).all()).results;
 if(focus&&!rows.length)return page(admin?"operations":"activity","この資料は現在閲覧できません。",404,'<p><a href="'+base+'">資料一覧へ戻る</a></p>');
 const filters=[["all","すべて"],...Object.entries(resourceCategories)].map(([k,v])=>'<a href="'+base+'?category='+k+(search&&q?'&amp;q='+encodeURIComponent(q):"")+'">'+esc(v)+'</a>').join("　");
 const searchForm=search?'<form method="get" action="'+base+'">'+hInput("category",category)+knowledgeSearchField(q)+'<button>検索</button></form>':"";
 const cards=rows.map(r=>{
 const isAsset=assets&&r.category==="asset",safe=r.url===RESOURCE_IMAGE_ONLY?null:isAsset?creativeAssetUrl(r.url):supportResourceUrl(r.url),h=hInput("id",r.id)+hInput("revision",r.revision);
 const imageLink=r.image_ref?'<p><a href="'+base+'/image?id='+encodeURIComponent(r.id)+'&amp;v='+r.revision+'" target="_blank" rel="noopener">登録画像を開く</a></p>':"";
 const imageForm=admin&&isAsset&&mediaIntakeEnabled(env)?'<details><summary>画像素材を登録・差替え</summary><form method="post" enctype="multipart/form-data" action="'+base+'/image-save">'+h+'<label>画像（PNG・JPEG・WebP、5MiB以下）<input type="file" name="image" accept="image/png,image/jpeg,image/webp" required></label><label><input type="checkbox" name="confirm" value="yes" required>利用許諾を確認しました</label><button>下書き保存</button></form></details>':"";
 const actions=admin?'<details><summary>編集</summary><form method="post" action="'+base+'/save">'+h+supportResourceFields(r,assets)+'<button>保存</button></form></details>'+Object.entries(resourceStates).filter(([k])=>k!==r.state).map(([k,v])=>'<form method="post" action="'+base+'/state">'+h+hInput("state",k)+'<button>'+esc(v)+'に変更</button></form>').join(""):"";
 return '<article id="mx-resource-'+esc(r.id)+'"><h3>'+esc(r.title)+'</h3><p>'+esc(resourceCategories[r.category])+(admin?" / "+esc(resourceStates[r.state]):"")+'</p>'+(isAsset?'<p>Rev '+esc(r.revision)+(admin?'　<a href="'+base+'?history='+encodeURIComponent(r.id)+'">公開版履歴</a>':"")+'</p>':"")+'<pre>'+esc(r.description)+'</pre>'+(safe?'<a href="'+esc(safe)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">資料を開く（外部リンク）</a>':r.url===RESOURCE_IMAGE_ONLY?"":"<p>無効な資料URL</p>")+imageLink+actions+imageForm+'</article>';
 }).join("");
 return page(admin?"operations":"activity","",200,(admin?adminBack:memberBack)+'<h2>'+(assets&&category==="asset"?(admin?"公式素材管理":"公式素材ライブラリ"):search?"ナレッジセンター":"活動支援ライブラリ")+'</h2><p>外部資料のアクセス権限はリンク先で管理されます。</p><nav>'+filters+'</nav>'+searchForm+(admin?'<details><summary>資料を新規登録</summary><form method="post" action="'+base+'/save">'+supportResourceFields(assets&&category==="asset"?{category:"asset"}:{},assets)+'<button>下書き登録</button></form></details>':"")+(admin&&assets&&mediaIntakeEnabled(env)?'<details><summary>画像素材を新規登録</summary><form method="post" enctype="multipart/form-data" action="'+base+'/image-save">'+inputField("title","素材名",150)+textField("description","説明・利用条件",2000)+'<label>画像（PNG・JPEG・WebP、5MiB以下）<input type="file" name="image" accept="image/png,image/jpeg,image/webp" required></label><label><input type="checkbox" name="confirm" value="yes" required>利用許諾を確認しました</label><button>下書き登録</button></form></details>':"")+(cards||"<p>資料はありません。</p>"));
}
async function mutateSupportResource(env,session,form,path){
 const db=env.DB,actor=session.id,id=form.get("id")||"",revision=Number(form.get("revision")||0),base="/admin/member-support/resources";
 const guard="EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')";
 if(id&&(!safeId(id)||!Number.isSafeInteger(revision)||revision<1))return json({error:"Invalid resource"},400);
 let result;
 if(path.endsWith("/state")){
 const state=form.get("state");if(!id||!Object.hasOwn(resourceStates,state))return json({error:"Invalid state"},400);
 if(state==="published"){const r=await db.prepare("SELECT * FROM member_support_resources WHERE id=? AND revision=?").bind(id,revision).first();if(!r||!(r.url===RESOURCE_IMAGE_ONLY?(r.category==="asset"&&r.image_ref&&creativeAssetsEnabled(env)&&mediaIntakeEnabled(env)):(creativeAssetsEnabled(env)&&r.category==="asset"?creativeAssetUrl(r.url):supportResourceUrl(r.url))))return json({error:"Resource unavailable"},409);if(r.image_ref){try{const mod=await import("./resource-media.mjs");if(!await mod.readResourceMedia(db,env.MEDIA_KV,r))return json({error:"Resource image unavailable"},409);}catch{return json({error:"Resource image unavailable"},409);}}}
 result=await db.prepare("UPDATE member_support_resources SET state=?,updated_by=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND state<>? AND "+guard+" RETURNING 1 AS affected").bind(state,actor,id,revision,state,actor).all();
 }else{
 const title=getText(form,"title",150,true),description=getText(form,"description",2000),category=form.get("category"),url=supportResourceUrl(form.get("url"));
 if(!title||description===null||!Object.hasOwn(resourceCategories,category)||!url||(creativeAssetsEnabled(env)&&category==="asset"&&!creativeAssetUrl(url)))return json({error:"Invalid resource"},400);
 if(url===RESOURCE_IMAGE_ONLY&&(!id||category!=="asset"||!await db.prepare("SELECT id FROM member_support_resources WHERE id=? AND url=?").bind(id,RESOURCE_IMAGE_ONLY).first()))return json({error:"Invalid image-only resource"},400);
 if(id){const old=await db.prepare("SELECT * FROM member_support_resources WHERE id=?").bind(id).first();if(old?.image_ref&&category!=="asset")return json({error:"Image resource category must remain asset"},409);}
 if(id)result=await db.prepare("UPDATE member_support_resources SET title=?,description=?,category=?,url=?,state='draft',updated_by=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(title,description,category,url,actor,id,revision,actor).all();
 else result=await db.prepare("INSERT INTO member_support_resources(id,title,description,category,url,created_by,updated_by) SELECT ?,?,?,?,?,?,? WHERE "+guard+" AND (SELECT COUNT(*) FROM member_support_resources)<500 RETURNING 1 AS affected").bind(crypto.randomUUID(),title,description,category,url,actor,actor,actor).all();
 }
 return oneAffected(result)?redirect(base):json({error:"Resource changed or limit reached"},409);
}
async function saveResourceImage(env,session,request,form){
 if(!memberSupportEnabled(env)||!creativeAssetsEnabled(env)||!mediaIntakeEnabled(env)||session?.role!=="admin"||form.get("confirm")!=="yes")return json({error:"Forbidden"},403);
 const db=env.DB,oldId=form.get("id")||"",id=oldId||crypto.randomUUID(),rev=Number(form.get("revision")||0),file=form.get("image"),auth=[session.id,await digest(cookie(request))];
 if(!safeId(id)||!Number.isSafeInteger(rev)||rev<0||!file?.size||file.size>5242880||typeof file.arrayBuffer!=="function")return json({error:"Invalid image"},400);
 const title=oldId?"":getText(form,"title",150,true),description=oldId?"":getText(form,"description",2000);
 if(!oldId&&(!title||description===null))return json({error:"Invalid resource"},400);
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=imageMime(bytes,5242880);
 if(!mime||mime!==file.type)return json({error:"Invalid image"},400);
 if(!await db.prepare("SELECT 1 AS ok WHERE "+projectSessionGuard).bind(...auth).first())return json({error:"Forbidden"},403);
 try{
  const mod=await import("./resource-media.mjs"),objectId=await mod.prepareResourceMedia({db,kv:env.MEDIA_KV,actor:session.id,id,revision:rev,bytes,mime,imageMime});
  const result=oldId?await db.prepare("UPDATE member_support_resources SET image_ref=?,state='draft',revision=revision+1,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND category='asset' AND revision=? AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(objectId,session.id,id,rev,...auth).all():await db.prepare("INSERT INTO member_support_resources(id,title,description,category,url,created_by,updated_by,image_ref) SELECT ?,?,?,'asset',?,?,?,? WHERE "+projectSessionGuard+" AND (SELECT COUNT(*) FROM member_support_resources)<500 RETURNING 1 AS affected").bind(id,title,description,RESOURCE_IMAGE_ONLY,session.id,session.id,objectId,...auth).all();
  return oneAffected(result)?redirect("/admin/member-support/resources?category=asset"):json({error:"Resource changed"},409);
 }catch{return json({error:"Image storage unavailable or conflict"},409);}
}
async function readResourceImage(env,session,url,admin){
 if(!memberSupportEnabled(env)||!creativeAssetsEnabled(env)||session?.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 const db=env.DB,id=url.searchParams.get("id"),rev=url.searchParams.get("v");
 if(!safeId(id)||!/^\d{1,9}$/.test(rev||""))return json({error:"Not found"},404);
 const query="SELECT * FROM member_support_resources WHERE id=? AND revision=? AND category='asset' AND image_ref IS NOT NULL"+(admin?"":" AND state='published'");
 const row=await db.prepare(query).bind(id,Number(rev)).first();if(!row)return json({error:"Not found"},404);
 try{const mod=await import("./resource-media.mjs"),image=await mod.readResourceMedia(db,env.MEDIA_KV,row);
 if(!image||imageMime(image.bytes,5242880)!==image.mime)return json({error:"Not found"},404);
 if(!await db.prepare(query).bind(id,Number(rev)).first()||!await db.prepare("SELECT id FROM accounts WHERE id=? AND role=? AND status='active'").bind(session.id,admin?"admin":"member").first())return json({error:"Forbidden"},403);
 return new Response(image.bytes,{headers:{"Content-Type":image.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Cross-Origin-Resource-Policy":"same-origin"}});
 }catch{return json({error:"Image unavailable"},409);}
}
async function memberSupportPage(env,session){
 const db=env.DB,id=session.id;
 const activity=await db.prepare("SELECT kind,COUNT(*) AS total FROM member_activity WHERE account_id=? GROUP BY kind").bind(id).all();
 const events=await db.prepare("SELECT state,COUNT(*) AS total FROM participation_events WHERE account_id=? GROUP BY state").bind(id).all();
 const goals=await db.prepare("SELECT SUM(CASE WHEN state=\'active\' THEN 1 ELSE 0 END) active_n,SUM(CASE WHEN state=\'completed\' THEN 1 ELSE 0 END) completed_n,SUM(CASE WHEN state=\'active\' AND deadline IS NOT NULL AND deadline<? AND current_value<target_value THEN 1 ELSE 0 END) overdue_n FROM member_support_goals WHERE account_id=?").bind(jstDate(),id).first();
 const recent=(await db.prepare("SELECT event_date,title FROM member_activity WHERE account_id=? AND kind='activity' ORDER BY event_date DESC,id LIMIT 5").bind(id).all()).results;
 const sum=(rows,key,value)=>Number(rows.results.find(x=>x[key]===value)?.total||0);
 const tiles=[["進行中の活動目標",goals?.active_n||0,"/member-support/goals"],["達成済み目標",goals?.completed_n||0,"/member-support/goals"],["期限超過・未達成",goals?.overdue_n||0,"/member-support/goals"],["活動記録",sum(activity,"kind","activity"),"/activity"],["記念日",sum(activity,"kind","anniversary"),"/activity"],["参加イベント登録",events.results.reduce((n,x)=>n+Number(x.total),0),"/events"],["公開審査待ち",sum(events,"state","pending"),"/events"],["未読の個別メッセージ",await unreadMessages(db,session),"/messages"]];
 const metrics=tiles.map(([label,n,path])=>'<a class="portal-metric" href="'+path+'"><small>'+esc(label)+'</small><strong>'+esc(n)+'件</strong></a>').join("");
 const list=recent.map(r=>'<article><small>'+esc(r.event_date)+'</small><p>'+esc(r.title)+'</p></article>').join("");
 return page("activity","",200,memberBack+'<div class="portal-hero"><small>MEMBER SUPPORT</small><h2>活動支援ダッシュボード</h2><p>配信活動を振り返り、次の活動につなげましょう。</p></div><p class="portal-notice">本人専用の画面です。ここから公式HPへ自動公開されません。</p><div class="portal-metrics">'+metrics+'</div><h2>最近の活動記録</h2>'+(list||"<p>活動記録はありません。</p>")+'<h2>活動支援メニュー</h2><div class="portal-grid"><a class="portal-tile" href="/schedule">配信予定を管理</a><a class="portal-tile" href="/events">参加イベントを管理</a><a class="portal-tile" href="/activity">活動記録・記念日</a><a class="portal-tile" href="/messages">運営への個別連絡</a></div><p><a href="/member-support/goals">活動目標・進捗管理</a></p>'+(monthlyPlanEnabled(env)?'<p><a href="/member-support/plan">月間活動計画</a></p>':"")+(reflectionsEnabled(env)?'<p><a href="/member-support/reflections">月別活動振り返り</a></p>':"")+(memberVoiceEnabled(env)?'<p><a href="/member-voice">メンバー意見・改善提案</a></p>':"")+(achievementBadgesEnabled(env)?'<p><a href="/achievements">活動実績・記念バッジ</a></p>':"")+'<p><a href="/member-support/requests">運営への相談・支援依頼</a></p><p><a href="/member-support/resources">活動支援ライブラリ</a></p>');
}
const communicationEnabled=env=>env.PORTAL_COMMUNICATION_ENABLED==="true";
const surveyEnabled=env=>communicationEnabled(env)&&env.PORTAL_SURVEYS_ENABLED==="true";
const collabBoardEnabled=env=>communicationEnabled(env)&&env.PORTAL_COLLAB_BOARD_ENABLED==="true";
const officialProjectsEnabled=env=>productionReady(env)&&env.PORTAL_OFFICIAL_PROJECTS_ENABLED==="true";
const projectEntryLabels={pending:"審査待ち",accepted:"参加承認",declined:"不承認",withdrawn:"取下げ"};
const projectSessionGuard="EXISTS(SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.account_id=? AND s.token_hash=? AND s.expires_at>unixepoch() AND a.status='active' AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')))";
const projectOperationsEnabled=env=>officialProjectsEnabled(env)&&env.PORTAL_PROJECT_OPERATIONS_ENABLED==="true";
const projectSections={preparation:"準備項目",timetable:"当日タイムテーブル",review:"振り返り"};
function projectItemForm(project,kind,item){
 const hidden=hInput("action","save-item")+hInput("id",project)+hInput("item",item?.id??crypto.randomUUID())+hInput("kind",kind)+hInput("revision",item?.revision??0);
 const timeField=(name,label)=>'<label>'+label+'（日本時間）<input type="datetime-local" name="'+name+'" value="'+esc(noticeDateInput(item?.[name]))+'" required></label>';
 const times=kind==="timetable"?timeField("starts_at","開始")+timeField("ends_at","終了"):"";
 const progress=kind==="preparation"?'<label>進捗<select name="done"><option value="0">未完了</option><option value="1"'+(item?.done?' selected':'')+'>完了</option></select></label>':"";
 const bodyLabel=kind==="review"?"結果・次回に活かすこと":kind==="timetable"?"参加者への案内":"作業内容";
 return '<form method="post" action="/admin/projects">'+hidden+inputField("title","項目名",150,item?.title)+times+textField("body",bodyLabel,2000,item?.body)+progress+'<button>保存</button></form>';
}
async function projectOperationsPanel(db,project,session,admin,kind,offset){
 if(!admin&&(project.entry_state!=="accepted"||project.state==="cancelled"))return "";
 const base=(admin?"/admin/projects":"/projects")+"?id="+project.id;
 const nav=admin?'<nav aria-label="企画の運営項目">'+Object.entries(projectSections).map(([key,label])=>'<a href="'+esc(base+"&section="+key)+'"'+(key===kind?' aria-current="page"':'')+'>'+label+'</a>').join("　")+'</nav>':"";
 const editable=admin&&(project.state!=="cancelled"||kind==="review");
 const access="EXISTS(SELECT 1 FROM official_project_entries e JOIN official_projects p ON p.id=e.project_id JOIN accounts a ON a.id=e.account_id WHERE e.project_id=i.project_id AND e.account_id=? AND e.state='accepted' AND p.state<>'cancelled' AND a.status='active' AND a.role='member')";
 const sort=kind==="timetable"?"i.starts_at,i.id":"i.rowid";
 const rows=(await db.prepare("SELECT i.id,i.title,i.body,i.starts_at,i.ends_at,i.done,i.revision FROM official_project_items i WHERE i.project_id=? AND i.kind=? AND i.removed=0"+(admin?"":" AND i.kind='timetable' AND "+access)+" ORDER BY "+sort+" LIMIT 21 OFFSET ?").bind(project.id,kind,...(admin?[]:[session.id]),offset).all()).results;
 const description=admin&&kind==="timetable"?"参加承認済みのメンバーに表示されます。":admin?"システム管理者のみ閲覧できます。":"時刻は日本時間です。";
 const cards=rows.slice(0,20).map(row=>{
  const meta=kind==="timetable"?noticeDateInput(row.starts_at).replace("T"," ")+" ～ "+noticeDateInput(row.ends_at).replace("T"," ")+" JST":kind==="preparation"?(row.done?"完了":"未完了"):"";
  const edit=editable?'<details><summary>編集</summary>'+projectItemForm(project.id,kind,row)+'</details><details><summary>取り消し</summary>'+boardAction("/admin/projects",project.id,"この項目を取り消す",{action:"remove-item",item:row.id,kind,revision:row.revision})+'</details>':"";
  return '<article><h4>'+esc(row.title)+'</h4>'+(meta?'<p>'+esc(meta)+'</p>':"")+(row.body?'<pre>'+esc(row.body)+'</pre>':"")+edit+'</article>';
 }).join("");
 const pageLink=(start,label)=>'<a href="'+esc(base+"&section="+kind+"&itemOffset="+start)+'">'+label+'</a>';
 const pager=(offset?pageLink(Math.max(0,offset-20),"前の20件")+"　":"")+(rows.length>20?pageLink(offset+20,"次の20件"):"");
 return nav+'<h3>'+projectSections[kind]+'</h3><p>'+description+'</p>'+(editable?'<details><summary>項目を追加</summary>'+projectItemForm(project.id,kind)+'</details>':"")+(cards||'<p>登録された項目はありません。</p>')+pager;
}
async function saveProjectItem(env,session,form,auth){
 const project=form.get("id"),item=form.get("item"),kind=form.get("kind"),raw=form.get("revision"),remove=form.get("action")==="remove-item";
 if(!projectOperationsEnabled(env))return json({error:"Forbidden"},403);
 if(!safeId(project)||!safeId(item)||!Object.hasOwn(projectSections,kind)||!/^\d{1,9}$/.test(raw)||(remove&&Number(raw)===0))return json({error:"Invalid project item"},400);
 const gate=projectSessionGuard+" AND "+ADMIN_GUARD+" AND EXISTS(SELECT 1 FROM official_projects WHERE id=? AND (state<>'cancelled' OR ?='review'))";
 const checks=[...auth,session.id,project,kind],db=env.DB,version=Number(raw);
 let statement;
 if(remove){
  statement=db.prepare("UPDATE official_project_items SET removed=1,revision=revision+1,actor_id=? WHERE id=? AND project_id=? AND kind=? AND revision=? AND removed=0 AND "+gate+" RETURNING 1 AS affected").bind(session.id,item,project,kind,version,...checks);
 }else{
  const title=getText(form,"title",150,true),body=getText(form,"body",2000);
  const starts=kind==="timetable"?noticeDate(form.get("starts_at")):null,ends=kind==="timetable"?noticeDate(form.get("ends_at")):null;
  const done=kind==="preparation"?form.get("done"):"0";
  if(!title||body===null||!["0","1"].includes(done)||(kind==="timetable"&&(!Number.isFinite(starts)||!Number.isFinite(ends)||ends<=starts)))return json({error:"Invalid project item fields"},400);
  const values=[title,body,starts,ends,Number(done),session.id];
  statement=version===0?
   db.prepare("INSERT INTO official_project_items(id,project_id,kind,title,body,starts_at,ends_at,done,actor_id) SELECT ?,?,?,?,?,?,?,?,? WHERE "+gate+" ON CONFLICT(id) DO NOTHING RETURNING 1 AS affected").bind(item,project,kind,...values,...checks):
   db.prepare("UPDATE official_project_items SET title=?,body=?,starts_at=?,ends_at=?,done=?,actor_id=?,revision=revision+1 WHERE id=? AND project_id=? AND kind=? AND revision=? AND removed=0 AND "+gate+" RETURNING 1 AS affected").bind(...values,item,project,kind,version,...checks);
 }
 if(!oneAffected(await statement.all()))return json({error:"企画または項目の状態が変わりました。詳細画面を開き直してください。"},409);
 return redirect("/admin/projects?id="+project+"&section="+kind);
}
// Official project publication: only independently approved public title/summary; never private project body or entry data.
async function projectPublicationAvailable(env){
 if(!publicationReady(env))return false;
 try{return !!await env.DB.prepare("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='official_project_publications' AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='official_project_publication_guard')").first();}catch{return false;}
}
function validPublicProjectRecord(row){
 return !!row&&Object.keys(row).sort().join(",")==="date,id,published,summary,title"&&safeId(row.id)&&row.published===true&&typeof row.title==="string"&&!!row.title.trim()&&row.title.length<=150&&typeof row.summary==="string"&&!!row.summary.trim()&&row.summary.length<=1500&&typeof row.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(row.date)&&Number.isFinite(Date.parse(row.date))&&new Date(row.date).toISOString().slice(0,10)===row.date;
}
const projectPublicationRow=(db,id)=>db.prepare("SELECT * FROM official_project_publications WHERE project_id=?").bind(id).first();
const scheduledProjectReasons={stale:"元の企画または公開情報が変更されました",authority:"予約者のシステム管理権限が無効です",conflict:"別の公開処理と競合しました",prepare_failed:"公開候補の確定前に停止しました",verified_not_published:"Git履歴照合により未反映を確認しました"};
async function scheduledProjectRecoverySummary(env){
 const db=env.DB;if(!await scheduledProjectSchema(db))return "";
 const rows=(await db.prepare("SELECT r.project_id,r.state,r.due_at,r.reason,r.candidate_sha,p.state AS lock_state,p.commit_sha AS lock_sha FROM scheduled_project_publications r LEFT JOIN official_project_publications p ON p.project_id=r.project_id WHERE r.state IN ('processing','blocked') OR (r.state='queued' AND r.due_at<=unixepoch()) ORDER BY CASE r.state WHEN 'processing' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END,r.updated_at DESC,r.id LIMIT 101").all()).results;
 return '<section><h3>公開予約・要確認一覧</h3><p>期限到来後の予約、処理中、停止済みの履歴を表示します。停止済みは内容と許諾を再確認して新規予約してください。</p>'+rows.slice(0,100).map(r=>'<article><strong>'+esc(r.state==="queued"?"予定時刻超過・実行待ち":scheduledProjectLabels[r.state])+'</strong><p>企画ID：'+esc(r.project_id)+' / '+esc(noticeDateInput(r.due_at).replace("T"," "))+' JST</p>'+(r.reason?'<p>停止理由：'+esc(scheduledProjectReasons[r.reason]||"要確認")+'</p>':"")+(r.state==="processing"?'<p>候補SHA：'+esc(r.candidate_sha||"未記録")+'</p><p>'+esc(r.lock_state==="publishing"&&r.lock_sha===r.candidate_sha?"既存公開ロックと一致。下の復旧処理を使用してください。":"台帳不一致：手動で調査し、再実行しないでください。")+'</p>':"")+'<p><a href="/admin/projects?id='+encodeURIComponent(r.project_id)+'">企画の予約履歴を確認</a></p></article>').join("")+(rows.length>100?"<p>表示上限100件。残りは各企画で確認してください。</p>":"")+(rows.length?"":"<p>要確認の予約はありません。</p>")+'</section>';
}
async function projectRecoveryPage(env,session){
 const db=env.DB;if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 let rows=[];try{rows=(await db.prepare("SELECT project_id,revision,commit_sha,updated_at FROM official_project_publications WHERE state='publishing' ORDER BY updated_at LIMIT 100").all()).results;}catch{return json({error:"Project publication schema unavailable"},503);}
 const enabled=reconciliationReady(env),reservationSummary=await scheduledProjectRecoverySummary(env);
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 return page("admin","",200,adminBack+reservationSummary+'<h2>公式企画公開ジョブ復旧</h2><p>保守・公開停止・復旧モードが必要です。15分以上経過し、Git履歴から安全性を確認できる場合のみ確定または解除します。</p><p>復旧モード：'+(enabled?"有効":"無効")+'</p>'+rows.map(j=>'<article><p>企画ID：'+esc(j.project_id)+' / 更新：'+esc(j.updated_at)+'</p><p>候補：'+esc(j.commit_sha||"未記録")+'</p>'+(enabled?'<form method="post" action="/admin/projects/recovery">'+hInput("id",j.project_id)+hInput("revision",j.revision)+'<label><input type="checkbox" name="confirm" value="yes" required> 中断処理の終了を確認し、安全な場合のみ復旧する</label><button>照合・復旧</button></form>':"")+'</article>').join("")+(rows.length?"":"<p>保留ジョブはありません。</p>"),session.role);
}
async function recoverProjectPublication(env,session,request,f){
 const db=env.DB,id=f.get("id"),rev=f.get("revision"),back="/admin/projects/recovery";
 if(!reconciliationReady(env)||!await systemAdmin(db,session)||f.get("confirm")!=="yes")return json({error:"Recovery mode and system administrator confirmation required"},403);
 if(!safeId(id)||!/^[1-9]\d{0,8}$/.test(rev||""))return json({error:"Invalid recovery request"},400);
 const j=await db.prepare("SELECT * FROM official_project_publications WHERE project_id=? AND revision=? AND state='publishing' AND updated_at<=datetime('now','-15 minutes')").bind(id,Number(rev)).first();
 if(!j)return json({error:"Job unavailable or not stale"},409);
 const auth=[session.id,await digest(cookie(request))],liveGuard=projectSessionGuard+" AND "+ADMIN_GUARD;
 if(["id","revision","confirm"].some(k=>f.getAll(k).length!==1))return json({error:"Invalid recovery fields"},400);
 let decision=j.commit_sha===null?"cancel-prepared":"stop";
 if(shaValid(j.commit_sha)){
  let head=await recoveryGitHead(env);const candidate=await recoveryGitRead(env,"/git/commits/"+j.commit_sha);
  if(candidate.sha!==j.commit_sha||candidate.parents?.length!==1||!shaValid(candidate.parents[0].sha))return json({error:"Cannot verify candidate"},409);
  const parent=candidate.parents[0].sha,job={state:"ready",commit_sha:j.commit_sha};
  let comparison=await recoveryGitRead(env,"/compare/"+j.commit_sha+"..."+head.sha);
  decision=masterRecoveryDecision(job,comparison,head.sha,parent);
  if(decision==="retry"){
   if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
   head=await fenceMasterCandidate(env,id,head,"official project");
   comparison=await recoveryGitRead(env,"/compare/"+j.commit_sha+"..."+head.sha);
   decision=masterRecoveryDecision(job,comparison,head.sha,parent);
  }
  if(decision==="cancel-diverged"){
   const ancestry=await recoveryGitRead(env,"/compare/"+parent+"..."+head.sha);
   if(ancestry.behind_by!==0||!["ahead","identical"].includes(ancestry.status)||ancestry.merge_base_commit?.sha!==parent||(await recoveryGitHead(env)).sha!==head.sha)decision="stop";
  }
  if(decision==="finish"){
   if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
   const done=await db.prepare("UPDATE official_project_publications SET published=pending_public,state='idle',pending_public=NULL,commit_sha=NULL,last_commit_sha=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND revision=? AND state='publishing' AND commit_sha=? AND "+liveGuard+" RETURNING 1 AS affected").bind(j.commit_sha,id,j.revision,j.commit_sha,...auth,session.id).all();
   return oneAffected(done)?redirect(back):json({error:"Job or authority changed; keep locked"},409);
  }
 }
 if(!["cancel-prepared","cancel-diverged"].includes(decision))return json({error:"Cannot prove safe cancellation; keep locked"},409);
 const changed=await db.prepare("UPDATE official_project_publications SET state='idle',pending_public=NULL,commit_sha=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND revision=? AND state='publishing' AND commit_sha IS ? AND "+liveGuard+" RETURNING 1 AS affected").bind(id,j.revision,j.commit_sha,...auth,session.id).all();
 return oneAffected(changed)?redirect(back):json({error:"Job changed; keep locked"},409);
}
// A11b: reservations are private D1 snapshots, never Git writes.
async function scheduledProjectSchema(db){
 try{return !!await db.prepare("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='scheduled_project_publications' AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='scheduled_project_transition_guard')").first();}catch{return false;}
}
async function scheduledProjectExecutionReady(env){
 if(env.PORTAL_SCHEDULED_PUBLICATION_ENABLED!=="true"||!officialProjectsEnabled(env)||!await projectPublicationAvailable(env)||!await scheduledProjectSchema(env.DB))return false;
 try{return (await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='trigger' AND name IN ('scheduled_project_claim_lock','scheduled_project_capture_candidate','scheduled_project_finish_lock')").first())?.n===3;}catch{return false;}
}
// One due job per invocation; no blind ref retry. Uncertain candidates remain locked for reconciliation.
export async function runScheduledProjectPublications(env){
 if(!await scheduledProjectExecutionReady(env))return;
 const db=env.DB;
 const row=await db.prepare("SELECT * FROM scheduled_project_publications WHERE state='queued' AND due_at<=unixepoch() ORDER BY due_at,id LIMIT 1").first();
 if(!row)return;
 const {id,project_id:project,actor_id:actor}=row;
 const current=await db.prepare("SELECT EXISTS(SELECT 1 FROM management_system_actors WHERE id=?) AS authority,EXISTS(SELECT 1 FROM official_projects WHERE id=? AND revision=? AND state<>'cancelled') AS project_ok,COALESCE((SELECT revision FROM official_project_publications WHERE project_id=?),0) AS publication_revision,EXISTS(SELECT 1 FROM official_project_publications WHERE project_id=? AND state='publishing') AS locked").bind(actor,project,row.project_revision,project,project).first();
 const reason=!current?.authority?"authority":!current.project_ok||current.publication_revision!==row.publication_revision?"stale":current.locked?"conflict":null;
 if(reason){await db.prepare("UPDATE scheduled_project_publications SET state='blocked',reason=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state='queued'").bind(reason,id,row.revision).run();return;}
 const claim=await db.prepare("UPDATE scheduled_project_publications SET state='processing',revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state='queued' AND due_at<=unixepoch() AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=?) AND EXISTS(SELECT 1 FROM official_projects WHERE id=? AND revision=? AND state<>'cancelled') AND COALESCE((SELECT revision FROM official_project_publications WHERE project_id=?),0)=? AND NOT EXISTS(SELECT 1 FROM official_project_publications WHERE project_id=? AND state='publishing') RETURNING 1 AS affected").bind(id,row.revision,actor,project,row.project_revision,project,row.publication_revision,project).all();
 if(!oneAffected(claim))return;
 const revision=row.publication_revision+1;
 try{
  const item={id:project,published:true,title:row.title,summary:row.summary,date:jstDate()};
  if(!validPublicProjectRecord(item))throw Error("Invalid reserved snapshot");
  const head=await gitHead(env),dataset=await githubDataset(env,"projects",head.sha);
  if(!dataset.data.every(validPublicProjectRecord)||new Set(dataset.data.map(x=>x.id)).size!==dataset.data.length)throw Error("Invalid project dataset");
  const next=dataset.data.filter(x=>x.id!==project);next.push(item);
  const blob=await gitBlob(env,encodeGitHubJson(next)),tree=await gitCall(env,"/git/trees","POST",{base_tree:head.tree,tree:[{path:"data/projects.json",mode:"100644",type:"blob",sha:blob}]});
  if(!shaValid(tree.sha))throw Error("Invalid tree");
  const commit=await gitCall(env,"/git/commits","POST",{message:"Publish scheduled official project",tree:tree.sha,parents:[head.sha]});
  if(!shaValid(commit.sha))throw Error("Invalid commit");
  const saved=await db.prepare("UPDATE official_project_publications SET commit_sha=?,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND revision=? AND state='publishing' AND commit_sha IS NULL AND actor_id=? AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=?) AND EXISTS(SELECT 1 FROM scheduled_project_publications WHERE id=? AND state='processing' AND candidate_sha IS NULL) RETURNING 1 AS affected").bind(commit.sha,project,revision,actor,actor,id).all();
  if(!oneAffected(saved))throw Error("Reservation changed");
  if((await gitHead(env)).sha!==head.sha)throw Error("Git head changed");
  if(!await db.prepare("SELECT 1 AS ready FROM scheduled_project_publications r JOIN official_project_publications p ON p.project_id=r.project_id WHERE r.id=? AND r.state='processing' AND r.candidate_sha=? AND p.state='publishing' AND p.revision=? AND p.commit_sha=r.candidate_sha AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=r.actor_id)").bind(id,commit.sha,revision).first())throw Error("Reservation authority or lock changed");
  const result=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:commit.sha,force:false});
  if(result.object?.sha!==commit.sha)throw Error("Unconfirmed ref");
  await finishProjectPublic(db,project,revision,commit.sha);
 }catch{
  // Only abandon an unsent candidate. A stored SHA may have reached GitHub: leave it locked.
  await db.prepare("UPDATE official_project_publications SET state='idle',pending_public=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND revision=? AND state='publishing' AND actor_id=? AND commit_sha IS NULL AND EXISTS(SELECT 1 FROM scheduled_project_publications WHERE id=? AND state='processing' AND candidate_sha IS NULL)").bind(project,revision,actor,id).run();
 }
}
async function scheduledProjectOwnsLock(db,id,revision){
 if(!await scheduledProjectSchema(db))return false;
 return !!await db.prepare("SELECT 1 FROM scheduled_project_publications WHERE project_id=? AND publication_revision+1=? AND state='processing'").bind(id,revision).first();
}
const scheduledProjectLabels={queued:"公開予約済み",processing:"公開処理中・照合待ち",published:"公開済み",cancelled:"予約取消済み",blocked:"公開停止・要確認"};
async function scheduledNewsSchema(db){
 try{return (await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE (type='table' AND name='scheduled_news_publications') OR (type='trigger' AND name IN ('scheduled_news_insert_guard','scheduled_news_transition_guard'))").first())?.n===3;}catch{return false;}
}
async function scheduledNewsReady(env){return env.PORTAL_SCHEDULED_PUBLICATION_ENABLED==="true"&&publicationReady(env)&&await scheduledNewsSchema(env.DB);}
const newsReservationPath="/admin/news-reservations";
async function scheduledNewsPage(env,session){
 const db=env.DB;if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 if(!await scheduledNewsSchema(db))return json({error:"Reservation schema unavailable"},503);
 const rows=(await db.prepare("SELECT * FROM scheduled_news_publications ORDER BY CASE state WHEN 'processing' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END,updated_at DESC,id LIMIT 100").all()).results;
 const confirm='<label><input type="checkbox" name="confirm" value="yes" required> 内容・掲載許諾を確認しました</label>';
 const create=publicationReady(env)?'<form method="post" action="'+newsReservationPath+'">'+hInput("action","reserve")+inputField("title","公開タイトル",150)+textField("summary","概要（任意）",500)+textField("body","本文",3000)+'<label>公開予定日時（日本時間）<input type="datetime-local" name="dueAt" required></label>'+confirm+'<button>NEWS公開を予約</button></form>':"";
 const cards=rows.map(r=>'<article><strong>'+esc(scheduledProjectLabels[r.state])+'</strong><p>'+esc(noticeDateInput(r.due_at).replace("T"," "))+' JST</p><h3>'+esc(r.title)+'</h3><pre>'+esc(r.body)+'</pre><p>'+esc(r.summary)+'</p>'+(r.reason?'<p>停止理由：'+esc(scheduledProjectReasons[r.reason]||"要確認")+'</p>':"")+(r.state==="processing"?'<p>候補SHA：'+esc(r.candidate_sha||"未記録")+'</p><p>復旧は保守・公開停止・復旧モードで15分経過後に実施してください。</p>':"")+((r.state==="queued"&&productionReady(env)||r.state==="processing"&&reconciliationReady(env))?'<form method="post" action="'+newsReservationPath+'">'+hInput("action",r.state==="queued"?"cancel":"recover")+hInput("id",r.id)+hInput("revision",r.revision)+confirm+'<button>'+(r.state==="queued"?"予約取消":"照合・復旧")+'</button></form>':"")+'</article>').join("");
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 return page("admin","",200,adminBack+'<h2>NEWS公開予約管理</h2><p>新規テキスト記事のみ。画像・関連メンバー・既存記事更新は対象外。公開前の内容はD1に保持します。'+(await scheduledNewsReady(env)?"自動公開有効（定期実行とサイト反映には遅延があります）。":"自動公開停止中。")+'</p>'+create+cards,session.role);
}
async function mutateScheduledNews(env,session,request,form){
 const db=env.DB;if(!await systemAdmin(db,session)||!await scheduledNewsSchema(db))return json({error:"Forbidden"},403);
 const action=form.get("action"),auth=[session.id,await digest(cookie(request)),session.id],guard=projectSessionGuard+" AND "+ADMIN_GUARD;
 if(form.get("confirm")!=="yes"||["action","confirm"].some(k=>form.getAll(k).length!==1))return json({error:"Invalid confirmation"},400);
 if(action==="reserve"){
  if(!publicationReady(env))return json({error:"Publication unavailable"},403);
  if(["title","summary","body","dueAt"].some(k=>form.getAll(k).length!==1))return json({error:"Invalid fields"},400);
  const title=getText(form,"title",150,true),summary=getText(form,"summary",500),body=getText(form,"body",3000,true),due=noticeDate(form.get("dueAt")||"");
  if(!title||summary===null||!body||!Number.isInteger(due)||due<=now()||due>now()+366*86400||[title,summary,body].some(x=>x.includes("【要入力：")))return json({error:"Invalid news reservation"},400);
  const result=await db.prepare("INSERT INTO scheduled_news_publications(id,actor_id,title,summary,body,due_at) SELECT ?,?,?,?,?,? WHERE "+guard+" AND (SELECT COUNT(*) FROM scheduled_news_publications WHERE state IN ('queued','processing'))<100 RETURNING 1 AS affected").bind("scheduled-news-"+crypto.randomUUID(),session.id,title,summary,body,due,...auth).all();
  return oneAffected(result)?redirect(newsReservationPath):json({error:"Reservation unavailable or capacity reached"},409);
 }
 const id=form.get("id"),revision=form.get("revision");
 if(typeof id!=="string"||!id.startsWith("scheduled-news-")||!safeId(id.slice(15))||!/^[1-9]\d{0,8}$/.test(revision||"")||["id","revision"].some(k=>form.getAll(k).length!==1))return json({error:"Invalid reservation"},400);
 if(action==="cancel"){
  if(!productionReady(env))return json({error:"Unavailable"},403);
  const result=await db.prepare("UPDATE scheduled_news_publications SET state='cancelled',revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state='queued' AND "+guard+" RETURNING 1 AS affected").bind(id,Number(revision),...auth).all();
  return oneAffected(result)?redirect(newsReservationPath):json({error:"Reservation changed"},409);
 }
 if(action!=="recover"||!reconciliationReady(env))return json({error:"Recovery unavailable"},403);
 const row=await db.prepare("SELECT * FROM scheduled_news_publications WHERE id=? AND revision=? AND state='processing' AND updated_at<=unixepoch()-900").bind(id,Number(revision)).first();
 if(!row)return json({error:"Job unavailable or not stale"},409);
 let state="blocked",reason="prepare_failed";
 if(row.candidate_sha){
  let head=await recoveryGitHead(env);const candidate=await recoveryGitRead(env,"/git/commits/"+row.candidate_sha);
  if(candidate.sha!==row.candidate_sha||candidate.parents?.length!==1||!shaValid(candidate.parents[0].sha))return json({error:"Cannot verify candidate"},409);
  const parent=candidate.parents[0].sha;
  let comparison=await recoveryGitRead(env,"/compare/"+row.candidate_sha+"..."+head.sha),decision=masterRecoveryDecision({state:"ready",commit_sha:row.candidate_sha},comparison,head.sha,parent);
  if(decision==="retry"){
   if(!await db.prepare("SELECT 1 WHERE "+guard).bind(...auth).first())return json({error:"Forbidden"},403);
   head=await fenceMasterCandidate(env,id.slice(15),head,"scheduled news");
   comparison=await recoveryGitRead(env,"/compare/"+row.candidate_sha+"..."+head.sha);
   decision=masterRecoveryDecision({state:"ready",commit_sha:row.candidate_sha},comparison,head.sha,parent);
  }
  if(decision==="finish"){state="published";reason=null;}
  else if(decision==="cancel-diverged"){
   const ancestry=await recoveryGitRead(env,"/compare/"+parent+"..."+head.sha);
   if(ancestry.behind_by!==0||!["ahead","identical"].includes(ancestry.status)||ancestry.merge_base_commit?.sha!==parent||(await recoveryGitHead(env)).sha!==head.sha)return json({error:"Cannot prove cancellation"},409);
   reason="verified_not_published";
  }else return json({error:"Uncertain publication; keep locked"},409);
 }
 const done=await db.prepare("UPDATE scheduled_news_publications SET state=?,reason=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state='processing' AND candidate_sha IS ? AND "+guard+" RETURNING 1 AS affected").bind(state,reason,id,row.revision,row.candidate_sha,...auth).all();
 return oneAffected(done)?redirect(newsReservationPath):json({error:"Job or authority changed"},409);
}
export async function runScheduledNewsPublications(env){
 if(!await scheduledNewsReady(env))return;
 const db=env.DB,row=await db.prepare("SELECT * FROM scheduled_news_publications WHERE state='queued' AND due_at<=unixepoch() AND NOT EXISTS(SELECT 1 FROM scheduled_news_publications WHERE state='processing') ORDER BY due_at,id LIMIT 1").first();
 if(!row)return;
 const {id,actor_id:actor}=row;
 if(!await db.prepare("SELECT 1 FROM management_system_actors WHERE id=?").bind(actor).first()){
  await db.prepare("UPDATE scheduled_news_publications SET state='blocked',reason='authority',revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state='queued'").bind(id,row.revision).run();return;
 }
 const claim=await db.prepare("UPDATE scheduled_news_publications SET state='processing',revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state='queued' AND due_at<=unixepoch() AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=?) AND NOT EXISTS(SELECT 1 FROM scheduled_news_publications WHERE state='processing') RETURNING 1 AS affected").bind(id,row.revision,actor).all();
 if(!oneAffected(claim))return;
 const rev=row.revision+1;
 try{
  const head=await gitHead(env),news=await githubDataset(env,"news",head.sha),talents=await githubDataset(env,"talents",head.sha);
  if(news.data.some(n=>n.id===id)||new Set(news.data.map(n=>n.id)).size!==news.data.length)throw Error("News identifier conflict");
  const article={id,title:row.title,date:jstDate(),category:"お知らせ",body:row.body,summary:row.summary,memberIds:[],thumbnailImage:"",published:true};
  const next=[...news.data,article],share=sharePageHtml("news",article);if(!share)throw Error("Invalid share metadata");
  const entries=[{path:"data/news.json",mode:"100644",type:"blob",sha:await gitBlob(env,encodeGitHubJson(next))},{path:share.path,mode:"100644",type:"blob",sha:await gitBlob(env,bytesBase64(encoder.encode(share.content)))},{path:"sitemap.xml",mode:"100644",type:"blob",sha:await gitBlob(env,bytesBase64(encoder.encode(sitemapXml(talents.data,next))))}];
  const tree=await gitCall(env,"/git/trees","POST",{base_tree:head.tree,tree:entries});if(!shaValid(tree.sha))throw Error("Invalid tree");
  const commit=await gitCall(env,"/git/commits","POST",{message:"Publish approved scheduled NEWS",tree:tree.sha,parents:[head.sha]});if(!shaValid(commit.sha))throw Error("Invalid commit");
  const save=await db.prepare("UPDATE scheduled_news_publications SET candidate_sha=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state='processing' AND candidate_sha IS NULL AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=?) RETURNING 1 AS affected").bind(commit.sha,id,rev,actor).all();
  if(!oneAffected(save)||(await gitHead(env)).sha!==head.sha||!await db.prepare("SELECT 1 FROM scheduled_news_publications WHERE id=? AND revision=? AND candidate_sha=? AND state='processing' AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=?)").bind(id,rev+1,commit.sha,actor).first())throw Error("Reservation changed");
  const result=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:commit.sha,force:false});if(result.object?.sha!==commit.sha)throw Error("Unconfirmed ref");
  await db.prepare("UPDATE scheduled_news_publications SET state='published',revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state='processing' AND candidate_sha=?").bind(id,rev+1,commit.sha).run();
 }catch{
  await db.prepare("UPDATE scheduled_news_publications SET state='blocked',reason='prepare_failed',revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state='processing' AND candidate_sha IS NULL").bind(id,rev).run();
 }
}
async function scheduledProjectPanel(env,p){
 const db=env.DB;if(!await scheduledProjectSchema(db))return "";
 const rows=(await db.prepare("SELECT id,title,summary,due_at,state,revision,project_revision,publication_revision,reason FROM scheduled_project_publications WHERE project_id=? ORDER BY CASE WHEN state IN ('queued','processing') THEN 0 ELSE 1 END,updated_at DESC,id LIMIT 20").bind(p.id).all()).results;
 const active=rows.some(r=>["queued","processing"].includes(r.state)),pr=await projectPublicationRow(db,p.id);
 const consent='<label><input type="checkbox" name="confirm" value="yes" required> 公開内容・権利・掲載許諾を確認しました</label>';
 const history=rows.map(r=>'<article><strong>'+esc(scheduledProjectLabels[r.state])+'</strong><p>公開予定：'+esc(noticeDateInput(r.due_at).replace("T"," "))+' JST</p><p>'+esc(r.title)+'</p><pre>'+esc(r.summary)+'</pre>'+(r.reason?'<p>停止理由：'+esc(scheduledProjectReasons[r.reason]||"要確認")+'</p>':"")+(r.state==="processing"?'<p><a href="/admin/projects/recovery">公開予約・復旧センター</a></p>':"")+((r.state==="queued"&&(r.project_revision!==p.revision||r.publication_revision!==(pr?.revision??0)))?'<p class="portal-notice">元の企画・公開情報が変更されています。予約を取り消して確認し直してください。</p>':"")+(r.state==="queued"?'<form method="post" action="/admin/projects">'+hInput("id",p.id)+hInput("action","public-reservation-cancel")+hInput("reservationId",r.id)+hInput("reservationRevision",r.revision)+'<label><input type="checkbox" name="confirm" value="yes" required> この予約を取り消す</label><button>予約取消</button></form>':"")+'</article>').join("");
 const create=!active&&p.state!=="cancelled"&&pr?.state!=="publishing"&&await projectPublicationAvailable(env)?'<form method="post" action="/admin/projects">'+hInput("id",p.id)+hInput("revision",p.revision)+hInput("publicationRevision",pr?.revision??0)+hInput("action","public-reserve")+inputField("publicTitle","公開用タイトル",150,p.title)+textField("publicSummary","公開用概要",1500)+'<label>公開予定日時（日本時間）<input type="datetime-local" name="dueAt" required></label>'+consent+'<button>公開を予約</button></form>':"";
 return '<section><h3>公開予約管理</h3><p>公開前の内容はD1に保持し、GitHubには送信しません。'+(await scheduledProjectExecutionReady(env)?'自動公開が有効です（定期実行・サイト反映には遅延が生じます）。':'自動公開は停止中です。')+'予約の変更は取消後に再登録してください。</p><p><a href="/admin/projects/recovery">公開予約・復旧センター</a></p><p>即時公開や企画変更があった場合、予約時の改訂と一致しなくなります。</p>'+create+(history||"<p>予約履歴はありません。</p>")+'</section>';
}
async function mutateScheduledProject(env,session,form,auth){
 const db=env.DB,id=form.get("id"),action=form.get("action");
 if(!await systemAdmin(db,session)||!await scheduledProjectSchema(db))return json({error:"Reservation unavailable"},403);
 if(!safeId(id)||form.get("confirm")!=="yes"||["id","action","confirm"].some(k=>form.getAll(k).length!==1))return json({error:"Invalid or unconfirmed reservation"},400);
 const back="/admin/projects?id="+encodeURIComponent(id),guard=projectSessionGuard+" AND "+ADMIN_GUARD;
 if(action==="public-reservation-cancel"){
  const rid=form.get("reservationId"),rev=form.get("reservationRevision");
  if(!safeId(rid)||!/^[1-9]\d{0,8}$/.test(rev||"")||["reservationId","reservationRevision"].some(k=>form.getAll(k).length!==1))return json({error:"Invalid reservation"},400);
  const changed=await db.prepare("UPDATE scheduled_project_publications SET state='cancelled',revision=revision+1,updated_at=unixepoch() WHERE id=? AND project_id=? AND revision=? AND state='queued' AND "+guard+" RETURNING 1 AS affected").bind(rid,id,Number(rev),...auth,session.id).all();
  return oneAffected(changed)?redirect(back):json({error:"Reservation changed or no longer cancellable"},409);
 }
 if(action!=="public-reserve"||!await projectPublicationAvailable(env))return json({error:"Publication unavailable"},403);
 if(["revision","publicationRevision","publicTitle","publicSummary","dueAt"].some(k=>form.getAll(k).length!==1))return json({error:"Invalid reservation fields"},400);
 const rev=form.get("revision"),pr=form.get("publicationRevision"),title=getText(form,"publicTitle",150,true),summary=getText(form,"publicSummary",1500,true),due=noticeDate(form.get("dueAt")||"");
 if(!/^[1-9]\d{0,8}$/.test(rev||"")||!/^\d{1,9}$/.test(pr||"")||!title||!summary||!Number.isInteger(due)||due<=now()||due>now()+366*86400)return json({error:"Invalid reservation content or time"},400);
 try{
  const changed=await db.prepare("INSERT INTO scheduled_project_publications(id,project_id,project_revision,publication_revision,actor_id,title,summary,due_at) SELECT ?,?,?,?,?,?,?,? WHERE "+guard+" AND (SELECT COUNT(*) FROM scheduled_project_publications WHERE state IN ('queued','processing'))<100 ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(crypto.randomUUID(),id,Number(rev),Number(pr),session.id,title,summary,due,...auth,session.id).all();
  return oneAffected(changed)?redirect(back):json({error:"Reservation conflict or capacity limit"},409);
 }catch{return json({error:"Reservation conflict or source changed"},409);}
}
async function projectPublicPanel(env,p){
 if(!await projectPublicationAvailable(env))return '<p class="portal-notice">公式HP掲載機能は現在利用できません。</p>';
 const row=await projectPublicationRow(env.DB,p.id),scheduledLock=row?.state==="publishing"&&await scheduledProjectOwnsLock(env.DB,p.id,row.revision),h=hInput("id",p.id)+hInput("revision",p.revision)+hInput("publicationRevision",row?.revision??0),consent='<label><input type="checkbox" name="confirm" value="yes" required> 公開内容・権利・掲載許諾を確認しました</label>';
 if(scheduledLock&&!row.commit_sha)return '<section><h3>予約公開処理中</h3><p>未送信候補の解除は保守・復旧モードでのみ可能です。</p><p><a href="/admin/projects/recovery">公開予約・復旧センター</a></p></section>';
 if(row?.state==="publishing")return '<section><h3>公式HP掲載処理中</h3><p>照合が終わるまで再公開・企画状態変更はできません。</p><p><a href="/admin/projects/recovery">中断ジョブの復旧画面</a></p><form method="post" action="/admin/projects">'+h+hInput("action",row.commit_sha?"public-reconcile":"public-recover")+consent+'<button>'+(row.commit_sha?"公開結果を照合":"未送信ジョブを取り消す")+'</button></form></section>';
 if(p.state==="cancelled"&&!row?.published)return "";
 return '<section><h3>公式HP掲載管理</h3><p>'+(row?.published?"掲載中（更新または取り下げ可能）":"未掲載")+'。公開用タイトル・概要だけが公開されます。内部本文・応募者・運営項目は公開されません。</p>'+(p.state==="cancelled"?"":'<form method="post" action="/admin/projects">'+h+hInput("action","public-publish")+inputField("publicTitle","公開用タイトル",150,p.title)+textField("publicSummary","公開用概要",1500)+consent+'<button>確認済み企画を公開</button></form>')+(row?.published?'<form method="post" action="/admin/projects">'+h+hInput("action","public-unpublish")+consent+'<button>公式HPから掲載を取り下げる</button></form><p>企画を中止する場合は先に掲載を取り下げてください。</p>':"")+'</section>';
}
async function finishProjectPublic(db,id,revision,sha){
 const done=await db.prepare("UPDATE official_project_publications SET published=pending_public,state='idle',pending_public=NULL,commit_sha=NULL,last_commit_sha=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND revision=? AND state='publishing' AND commit_sha=? RETURNING 1 AS affected").bind(sha,id,revision,sha).all();
 if(!oneAffected(done))throw Error("Project publication state changed");
}
async function mutateProjectPublic(env,session,form,auth){
 if(!await projectPublicationAvailable(env)||!await systemAdmin(env.DB,session))return json({error:"Project publication unavailable"},403);
 const db=env.DB,id=form.get("id"),rev=form.get("revision"),pr=form.get("publicationRevision"),action=form.get("action");
 if(!safeId(id)||!/^[1-9]\d{0,8}$/.test(rev||"")||!/^\d{1,9}$/.test(pr||"")||form.get("confirm")!=="yes")return json({error:"Invalid or unconfirmed project publication"},400);
 const p=await db.prepare("SELECT id,state,revision FROM official_projects WHERE id=?").bind(id).first(),row=await projectPublicationRow(db,id);
 if(!p||p.revision!==Number(rev)||(row?.revision??0)!==Number(pr))return json({error:"Project changed"},409);
 const back="/admin/projects?id="+encodeURIComponent(id);
 if(action==="public-reconcile"){
  if(row?.state!=="publishing"||!shaValid(row.commit_sha))return json({error:"No reconcilable project job"},409);
  const c=await gitCall(env,"/compare/"+row.commit_sha+"...main");
  if(c.behind_by!==0||!["ahead","identical"].includes(c.status)||c.merge_base_commit?.sha!==row.commit_sha)return json({error:"Publication unconfirmed; job remains locked"},409);
  const done=await db.prepare("UPDATE official_project_publications SET published=pending_public,state='idle',pending_public=NULL,commit_sha=NULL,last_commit_sha=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND revision=? AND state='publishing' AND commit_sha=? AND "+projectSessionGuard+" AND "+ADMIN_GUARD+" RETURNING 1 AS affected").bind(row.commit_sha,id,row.revision,row.commit_sha,...auth,session.id).all();
  return oneAffected(done)?redirect(back):json({error:"Job or authority changed; keep locked"},409);
 }
 if(action==="public-recover"){
  if(await scheduledProjectOwnsLock(db,id,Number(pr)))return json({error:"Scheduled reservation requires maintenance recovery"},409);
  const stopped=await db.prepare("UPDATE official_project_publications SET state='idle',pending_public=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND revision=? AND state='publishing' AND commit_sha IS NULL AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(id,Number(pr),...auth).all();
  return oneAffected(stopped)?redirect(back):json({error:"Job changed; keep locked"},409);
 }
 const publish=action==="public-publish",title=publish?getText(form,"publicTitle",150,true):"",summary=publish?getText(form,"publicSummary",1500,true):"";
 if(!["public-publish","public-unpublish"].includes(action)||publish&&(!title||!summary||p.state==="cancelled")||!publish&&!row?.published||row?.state==="publishing")return json({error:"Invalid project publication"},409);
 await db.prepare("INSERT INTO official_project_publications(project_id,actor_id) SELECT ?,? WHERE "+projectSessionGuard+" ON CONFLICT DO NOTHING").bind(id,session.id,...auth).run();
 const revision=Number(pr)+1,lock=await db.prepare("UPDATE official_project_publications SET state='publishing',pending_public=?,project_revision=?,actor_id=?,revision=revision+1,commit_sha=NULL,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND state='idle' AND revision=? AND EXISTS(SELECT 1 FROM official_projects p WHERE p.id=project_id AND p.revision=? AND (?=0 OR p.state<>'cancelled')) AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(Number(publish),Number(rev),session.id,id,Number(pr),Number(rev),Number(publish),...auth).all();
 if(!oneAffected(lock))return json({error:"Project publication conflict"},409);
 let attempted=false;
 try{
  const head=await gitHead(env),dataset=await githubDataset(env,"projects",head.sha);
  if(!dataset.data.every(validPublicProjectRecord)||new Set(dataset.data.map(x=>x.id)).size!==dataset.data.length)throw Error("Invalid public project dataset");
  const next=dataset.data.filter(x=>x.id!==id);
  if(publish){const item={id,published:true,title,summary,date:jstDate()};if(!validPublicProjectRecord(item))throw Error("Invalid project snapshot");next.push(item);}
  const blob=await gitBlob(env,encodeGitHubJson(next)),tree=await gitCall(env,"/git/trees","POST",{base_tree:head.tree,tree:[{path:"data/projects.json",mode:"100644",type:"blob",sha:blob}]});
  if(!shaValid(tree.sha))throw Error("Invalid tree");
  const commit=await gitCall(env,"/git/commits","POST",{message:"Publish approved official project",tree:tree.sha,parents:[head.sha]});
  if(!shaValid(commit.sha))throw Error("Invalid commit");
  const saved=await db.prepare("UPDATE official_project_publications SET commit_sha=?,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND revision=? AND state='publishing' AND commit_sha IS NULL AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(commit.sha,id,revision,...auth).all();
  if(!oneAffected(saved)||(await gitHead(env)).sha!==head.sha||!await systemAdmin(db,session))throw Error("Publication changed");
  attempted=true;
  const result=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:commit.sha,force:false});if(result.object?.sha!==commit.sha)throw Error("Unconfirmed ref");
  await finishProjectPublic(db,id,revision,commit.sha);return redirect(back);
 }catch(error){
  if(!attempted)await db.prepare("UPDATE official_project_publications SET state='idle',pending_public=NULL,commit_sha=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND revision=? AND state='publishing'").bind(id,revision).run();
  return json({error:attempted?"Project publication uncertain; reconcile before retry":"Project publication stopped; reopen editor"},409);
 }
}
async function officialProjectsPage(env,session,url,admin){
 if(!officialProjectsEnabled(env)||!session||(admin?!await systemAdmin(env.DB,session):session.role!=="member"))return json({error:"Forbidden"},403);
 const db=env.DB,raw=url.searchParams.get("offset")??"0",selected=url.searchParams.get("id")??"",base=admin?"/admin/projects":"/projects";
 if(!/^[0-9]{1,6}$/.test(raw)||Number(raw)>100000||(selected&&!safeId(selected))||["offset","id"].some(k=>url.searchParams.getAll(k).length>1))return json({error:"Invalid filter"},400);
 const section=url.searchParams.get("section")??(admin?"preparation":"timetable"),itemOffset=url.searchParams.get("itemOffset")??"0";
 if(!Object.hasOwn(projectSections,section)||(!admin&&section!=="timetable")||!/^\d{1,6}$/.test(itemOffset)||["section","itemOffset"].some(k=>url.searchParams.getAll(k).length>1||(!selected&&url.searchParams.has(k))))return json({error:"Invalid section"},400);
 const offset=Number(raw),action=(fields,label)=>'<form method="post" action="'+base+'">'+Object.entries(fields).map(([k,v])=>hInput(k,v)).join("")+'<button>'+esc(label)+'</button></form>';
 const create=admin?'<details><summary>新規公式企画を募集する</summary><form method="post" action="'+base+'">'+hInput("action","create")+hInput("id",crypto.randomUUID())+inputField("title","企画名",150)+textField("body","企画内容・参加条件",3000)+'<label>募集期限（JST）<input type="datetime-local" name="deadline" required></label><button>募集を開始</button></form></details>':"";
 const rows=(await db.prepare("SELECT p.*"+(admin?"":",e.state AS entry_state,e.revision AS entry_revision")+" FROM official_projects p"+(admin?"":" LEFT JOIN official_project_entries e ON e.project_id=p.id AND e.account_id=?")+" WHERE "+(admin?"1=1":"((p.state='open' AND p.deadline>unixepoch()) OR e.account_id IS NOT NULL)")+(selected?" AND p.id=?":"")+" ORDER BY p.created_at DESC,p.id DESC LIMIT 21 OFFSET ?").bind(...(admin?[]:[session.id]),...(selected?[selected]:[]),offset).all()).results;
 if(selected&&!rows.length&&!offset)return json({error:"Not found"},404);
 let cards="";
 for(const p of rows.slice(0,20)){
 const live=p.state==="open"&&p.deadline>now(),label=p.state==="cancelled"?"企画中止":live?"募集中":"受付終了";
 let actions="";
 if(admin){
 actions+=(p.state==="open"?action({action:"close",id:p.id,revision:p.revision},"受付終了"):"")+(p.state!=="cancelled"?action({action:"cancel",id:p.id,revision:p.revision},"企画中止"):"");
 if(selected){
 actions+=await projectPublicPanel(env,p)+await scheduledProjectPanel(env,p);
 const entries=(await db.prepare("SELECT e.account_id,e.state,e.revision,a.member_id,a.status FROM official_project_entries e JOIN accounts a ON a.id=e.account_id WHERE e.project_id=? ORDER BY e.created_at,e.account_id LIMIT 501").bind(p.id).all()).results;
 if(entries.length>500)return json({error:"Project capacity exceeded"},503);
 actions+="<h3>参加申請一覧</h3>"+(entries.map(e=>'<article><strong>'+esc(e.member_id)+'</strong><p>'+esc(projectEntryLabels[e.state])+'</p>'+(e.state==="pending"&&p.state!=="cancelled"&&e.status==="active"?action({action:"accept",id:p.id,account:e.account_id,revision:e.revision},"参加承認")+action({action:"decline",id:p.id,account:e.account_id,revision:e.revision},"不承認"):"")+'</article>').join("")||"<p>申請はありません。</p>");
 }else actions+='<p><a href="'+base+'?id='+esc(p.id)+'">'+(projectOperationsEnabled(env)?"企画詳細・参加申請を管理":"参加申請を管理")+'</a></p>';
 }else{
 if(p.entry_state)actions+='<p>あなたの申請：'+esc(projectEntryLabels[p.entry_state])+'</p>';
 if(!p.entry_state&&live)actions+=action({action:"join",id:p.id},"参加を申請");
 if(["pending","accepted"].includes(p.entry_state)&&p.state!=="cancelled")actions+=action({action:"withdraw",id:p.id,revision:p.entry_revision},"参加申請を取り下げる");
 }
 if(projectOperationsEnabled(env)){
  if(selected)actions+=await projectOperationsPanel(db,p,session,admin,section,Number(itemOffset));
  else if(!admin&&p.entry_state==="accepted"&&p.state!=="cancelled")actions+='<p><a href="'+base+'?id='+esc(p.id)+'">当日タイムテーブルを確認</a></p>';
 }
 cards+='<article><strong>'+esc(p.title)+'</strong><p>'+esc(label)+' / 募集期限 '+esc(noticeDateInput(p.deadline).replace("T"," "))+' JST</p><pre>'+esc(p.body)+'</pre>'+actions+'</article>';
 }
 if(admin&&!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const link=base+(selected?"?id="+encodeURIComponent(selected)+"&amp;offset=":"?offset="),pager=(offset?'<a href="'+link+Math.max(0,offset-20)+'">前の20件</a> ':"")+(rows.length>20&&offset<100000?'<a href="'+link+(offset+20)+'">次の20件</a>':"");
 return page(admin?"operations":"applications","",200,(admin?adminBack:memberBack)+'<div class="portal-hero"><small>OFFICIAL PROJECTS</small><h2>公式企画・参加申請</h2><p>参加は任意です。公式HPへの自動掲載は行いません。</p></div>'+create+(selected?'<p><a href="'+base+'">企画一覧へ戻る</a></p>':"")+(cards||"<p>企画はありません。</p>")+'<p>'+pager+'</p>');
}
async function saveOfficialProject(env,session,request,form,admin){
 if(!officialProjectsEnabled(env)||!session||(admin?!await systemAdmin(env.DB,session):session.role!=="member"))return json({error:"Forbidden"},403);
 const db=env.DB,id=form.get("id"),action=form.get("action"),rev=form.get("revision"),auth=[session.id,await digest(cookie(request))];
 if(["public-reserve","public-reservation-cancel"].includes(action)){if(!admin)return json({error:"Forbidden"},403);return await mutateScheduledProject(env,session,form,auth);}
 if(["public-publish","public-unpublish","public-reconcile","public-recover"].includes(action)){if(!admin)return json({error:"Forbidden"},403);return await mutateProjectPublic(env,session,form,auth);}
 if(["save-item","remove-item"].includes(action)){
  if(!admin)return json({error:"Forbidden"},403);
  return await saveProjectItem(env,session,form,auth);
 }
 if(!safeId(id)||!(admin?["create","close","cancel","accept","decline"]:["join","withdraw"]).includes(action))return json({error:"Invalid action"},400);
 if(!["create","join"].includes(action)&&!/^[1-9][0-9]{0,8}$/.test(rev||""))return json({error:"Invalid revision"},400);
 let q;
 if(action==="create"){
 const title=getText(form,"title",150,true),body=getText(form,"body",3000,true),deadline=noticeDate(form.get("deadline")||"");
 if(!title||!body||!Number.isFinite(deadline)||deadline<=now())return json({error:"Invalid project"},400);
 q=db.prepare("INSERT INTO official_projects(id,title,body,deadline,actor_id) SELECT ?,?,?,?,? WHERE "+projectSessionGuard+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,title,body,deadline,session.id,...auth);
 }else if(action==="close"||action==="cancel"){
 q=db.prepare("UPDATE official_projects SET state=?,actor_id=?,revision=revision+1 WHERE id=? AND revision=? AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(action==="close"?"closed":"cancelled",session.id,id,Number(rev),...auth);
 }else if(action==="join"){
 q=db.prepare("INSERT INTO official_project_entries(project_id,account_id,actor_id) SELECT ?,?,? WHERE "+projectSessionGuard+" AND (SELECT COUNT(*) FROM official_project_entries WHERE project_id=?)<500 ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,session.id,session.id,...auth,id);
 }else{
 const account=admin?form.get("account"):session.id;if(!safeId(account))return json({error:"Invalid account"},400);
 q=db.prepare("UPDATE official_project_entries SET state=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE project_id=? AND account_id=? AND revision=? AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(action==="accept"?"accepted":action==="decline"?"declined":"withdrawn",session.id,id,account,Number(rev),...auth);
 }
 try{if(!oneAffected(await q.all()))return json({error:"Project changed or unavailable"},409);}catch(error){if(!/constraint|project .*unavailable|project unavailable/i.test(String(error)+" "+String(error.cause)))throw error;return json({error:"Project rejected"},409);}
 return redirect(admin?"/admin/projects?id="+id:"/projects");
}
const boardStates={open:"募集中",closed:"募集終了",cancelled:"中止"};
const entryStates={pending:"申請中",accepted:"参加承認",declined:"不承認",withdrawn:"取り消し"};
function boardAction(path,id,label,extra={}){
 return '<form method="post" action="'+path+'">'+hInput("id",id)+Object.entries(extra).map(([k,v])=>hInput(k,v)).join("")+'<button>'+esc(label)+'</button></form>';
}
async function collabBoardPage(env,session,admin,params=new URLSearchParams()){
 const db=env.DB,mode=params.get("view")??"all",raw=params.get("offset")??"0",focus=params.get("focus");
 if(focus!==null&&(!safeId(focus)||params.getAll("focus").length!==1||raw!=="0"))return json({error:"Invalid recruitment"},400);
 const modes=admin?{all:"すべて",open:"募集中"}:{all:"閲覧可能な募集",open:"募集中",mine:"自分の募集",joined:"参加申請した募集"};
 if(!Object.hasOwn(modes,mode)||!/^[0-9]{1,6}$/.test(raw)||Number(raw)>100000||["view","offset"].some(k=>params.getAll(k).length>1))return json({error:"Invalid filter"},400);
 const offset=Number(raw),where=[],args=[];
 if(!admin){where.push("(a.status='active' AND p.state='open' AND p.deadline>unixepoch() OR p.owner_id=? OR EXISTS(SELECT 1 FROM communication_collab_entries e WHERE e.post_id=p.id AND e.account_id=?))");args.push(session.id,session.id);}
 if(mode==="open")where.push("a.status='active' AND p.state='open' AND p.deadline>unixepoch()");
 if(mode==="mine"){where.push("p.owner_id=?");args.push(session.id);}
 if(mode==="joined"){where.push("EXISTS(SELECT 1 FROM communication_collab_entries e WHERE e.post_id=p.id AND e.account_id=?)");args.push(session.id);}
 if(focus){where.push("p.id=?");args.push(focus);}
 const posts=(await db.prepare("SELECT p.*,a.member_id AS owner_name,a.status AS owner_status,(SELECT COUNT(*) FROM communication_collab_entries e WHERE e.post_id=p.id AND e.state='accepted') AS accepted FROM communication_collab_posts p JOIN accounts a ON a.id=p.owner_id WHERE "+(where.join(" AND ")||"1=1")+" ORDER BY p.created_at DESC,p.id DESC LIMIT 21 OFFSET ?").bind(...args,offset).all()).results;
 const base=admin?"/admin/collab-board":"/collab-board";
 if(focus&&!posts.length)return page(admin?"operations":"notices","この募集は現在閲覧できません。",404,'<p><a href="'+base+'">募集一覧へ戻る</a></p>');
 const filters='<form method="get" action="'+base+'"><label>表示対象<select name="view">'+Object.entries(modes).map(([k,v])=>'<option value="'+k+'"'+(mode===k?" selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label><button>表示</button></form>';
 const pager=(offset?'<a href="'+base+'?view='+mode+'&amp;offset='+Math.max(0,offset-20)+'">前の20件</a>　':"")+(posts.length>20&&offset<100000?'<a href="'+base+'?view='+mode+'&amp;offset='+(offset+20)+'">次の20件</a>':"");
 const form=admin?"":'<h2>新しいコラボ募集</h2><form method="post" action="/collab-board/create">'+inputField("title","募集タイトル",150)+textField("body","募集内容・希望日時など",2000)+'<label>募集人数（募集者を除く）<input type="number" name="capacity" min="1" max="30" required></label><label>募集期限（日本時間）<input type="datetime-local" name="deadline" required></label><button>募集を開始</button></form>';
 let list="";
 for(const p of posts.slice(0,20)){
  const owner=p.owner_id===session.id,live=p.state==="open"&&p.deadline>now()&&p.owner_status==="active";
  const entries=(await db.prepare("SELECT e.*,a.member_id,a.status AS account_status FROM communication_collab_entries e JOIN accounts a ON a.id=e.account_id WHERE e.post_id=?"+(admin||owner?"":" AND e.account_id=?")+" ORDER BY e.created_at,e.account_id").bind(...(admin||owner?[p.id]:[p.id,session.id])).all()).results;
  const mine=entries.find(e=>e.account_id===session.id);
  let actions="";
  if(admin||owner){
   if(owner&&!admin&&live&&!entries.some(e=>["pending","accepted"].includes(e.state)))actions+='<details><summary>募集内容を編集</summary><form method="post" action="/collab-board/edit">'+hInput("id",p.id)+hInput("revision",p.revision)+inputField("title","募集タイトル",150,p.title)+textField("body","募集内容",2000,p.body)+'<label>募集人数<input type="number" name="capacity" min="1" max="30" required value="'+esc(p.capacity)+'"></label><label>募集期限（日本時間）<input type="datetime-local" name="deadline" required value="'+esc(noticeDateInput(p.deadline))+'"></label><button>変更を保存</button></form></details>';
   if(p.state==="open")actions+=boardAction(admin?"/admin/collab-board/state":"/collab-board/state",p.id,admin?"募集を停止":"募集を終了",{state:admin?"cancelled":"closed"});
   if(owner&&p.state!=="cancelled")actions+=boardAction("/collab-board/state",p.id,"募集を中止",{state:"cancelled"});
   actions+='<details><summary>参加申請一覧</summary>'+entries.map(e=>'<article><strong>'+esc(e.member_id)+'</strong><p>'+esc(entryStates[e.state])+'</p>'+(owner&&!admin&&live&&e.state==="pending"&&e.account_status==="active"?boardAction("/collab-board/review",p.id,"参加を承認",{account:e.account_id,decision:"accepted"})+boardAction("/collab-board/review",p.id,"不承認",{account:e.account_id,decision:"declined"}):"")+'</article>').join("")+'</details>';
  }else{
   if(mine)actions+='<p>あなたの申請：'+esc(entryStates[mine.state])+'</p>';
   if(!mine&&live&&p.accepted<p.capacity)actions+=boardAction("/collab-board/join",p.id,"参加を申請");
   if(mine&&["pending","accepted"].includes(mine.state)&&p.state!=="cancelled")actions+=boardAction("/collab-board/withdraw",p.id,"参加を取り消す");
  }
  list+='<article id="mx-collab-'+esc(p.id)+'"><strong>'+esc(p.title)+'</strong><p>募集者：'+esc(p.owner_name)+' / '+esc(live?boardStates[p.state]:p.state==="open"?"期限終了・受付停止":boardStates[p.state])+'</p><pre>'+esc(p.body)+'</pre><p>承認済み '+esc(p.accepted)+' / '+esc(p.capacity)+'名　期限：'+esc(noticeDateInput(p.deadline).replace("T"," "))+' JST</p>'+actions+'</article>';
 }
 return page(admin?"operations":"notices","",200,(admin?adminBack:memberBack)+(focus?'<p><a href="'+base+'?view='+mode+'">募集一覧へ戻る</a></p>':"")+'<h2>コラボ募集掲示板</h2><p>メンバー間の募集です。公式HPや配信予定には自動公開されません。</p>'+form+filters+(list||"<p>該当する募集はありません。</p>")+'<p>'+pager+'</p>');
}
async function mutateCollabBoard(env,session,form,path){
 const db=env.DB;
 if(!collabBoardEnabled(env))return json({error:"Collab board disabled"},403);
 const active="EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active')";
 const adminActive="EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')";
 let result;
 if(path==="/collab-board/create"){
  const title=getText(form,"title",150,true),body=getText(form,"body",2000,true),capacity=Number(form.get("capacity")),deadline=noticeDate(form.get("deadline")||"");
  if(!title||!body||!Number.isInteger(capacity)||capacity<1||capacity>30||!Number.isFinite(deadline)||deadline<=now())return json({error:"Invalid recruitment"},400);
  result=await db.prepare("INSERT INTO communication_collab_posts(id,owner_id,title,body,capacity,deadline) SELECT ?,?,?,?,?,? WHERE "+active+" AND (SELECT COUNT(*) FROM communication_collab_posts WHERE owner_id=? AND state='open' AND deadline>unixepoch())<10 RETURNING 1 AS affected").bind(crypto.randomUUID(),session.id,title,body,capacity,deadline,session.id,session.id).all();
 }else{
  const id=form.get("id");if(!safeId(id))return json({error:"Invalid recruitment"},400);
  if(path==="/collab-board/edit"){
   const title=getText(form,"title",150,true),body=getText(form,"body",2000,true),capacity=Number(form.get("capacity")),deadline=noticeDate(form.get("deadline")||""),revision=Number(form.get("revision"));
   if(!title||!body||!Number.isInteger(capacity)||capacity<1||capacity>30||!Number.isFinite(deadline)||deadline<=now()||!Number.isSafeInteger(revision)||revision<1)return json({error:"Invalid recruitment"},400);
   result=await db.prepare("UPDATE communication_collab_posts SET title=?,body=?,capacity=?,deadline=?,revision=revision+1 WHERE id=? AND owner_id=? AND revision=? AND state='open' AND deadline>unixepoch() AND NOT EXISTS(SELECT 1 FROM communication_collab_entries WHERE post_id=communication_collab_posts.id AND state IN ('pending','accepted')) AND "+active+" RETURNING 1 AS affected").bind(title,body,capacity,deadline,id,session.id,revision,session.id).all();
  }else if(path==="/collab-board/join"){
   result=await db.prepare("INSERT INTO communication_collab_entries(post_id,account_id) SELECT p.id,? FROM communication_collab_posts p JOIN accounts o ON o.id=p.owner_id WHERE p.id=? AND p.owner_id<>? AND p.state='open' AND p.deadline>unixepoch() AND o.role='member' AND o.status='active' AND "+active+" AND (SELECT COUNT(*) FROM communication_collab_entries e WHERE e.post_id=p.id AND e.state='accepted')<p.capacity ON CONFLICT(post_id,account_id) DO NOTHING RETURNING 1 AS affected").bind(session.id,id,session.id,session.id).all();
  }else if(path==="/collab-board/withdraw"){
   result=await db.prepare("UPDATE communication_collab_entries SET state='withdrawn' WHERE post_id=? AND account_id=? AND state IN ('pending','accepted') AND "+active+" AND EXISTS(SELECT 1 FROM communication_collab_posts p WHERE p.id=post_id AND p.state<>'cancelled') RETURNING 1 AS affected").bind(id,session.id,session.id).all();
  }else if(path==="/collab-board/review"){
   const account=form.get("account"),decision=form.get("decision");
   if(!safeId(account)||!["accepted","declined"].includes(decision))return json({error:"Invalid review"},400);
   result=await db.prepare("UPDATE communication_collab_entries SET state=? WHERE post_id=? AND account_id=? AND state='pending' AND "+active+" AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') AND EXISTS(SELECT 1 FROM communication_collab_posts p WHERE p.id=post_id AND p.owner_id=? AND p.state='open' AND p.deadline>unixepoch() AND (?='declined' OR (SELECT COUNT(*) FROM communication_collab_entries e WHERE e.post_id=p.id AND e.state='accepted')<p.capacity)) RETURNING 1 AS affected").bind(decision,id,account,session.id,account,session.id,decision).all();
  }else if(path==="/collab-board/state"||path==="/admin/collab-board/state"){
   const admin=path.startsWith("/admin/"),state=form.get("state");
   if(!(admin?state==="cancelled":["closed","cancelled"].includes(state)))return json({error:"Invalid state"},400);
   const guard=admin?adminActive:"owner_id=? AND "+active;
   result=await db.prepare("UPDATE communication_collab_posts SET state=? WHERE id=? AND state<>'cancelled' AND (?='cancelled' OR state='open') AND "+guard+" RETURNING 1 AS affected").bind(state,id,state,...(admin?[session.id]:[session.id,session.id])).all();
   if(oneAffected(result))await audit(db,session.id,admin?"collab.board.moderate":"collab.board.state",id);
  }else return json({error:"Not found"},404);
 }
 if(!oneAffected(result))return json({error:"Recruitment unavailable, full or already processed"},409);
 return redirect(path.startsWith("/admin/")?"/admin/collab-board":"/collab-board");
}
const surveyKinds={single:"単一選択",multiple:"複数選択",text:"自由記述"};
const surveyVisible="(s.recipient_id IS NULL OR s.recipient_id=?) AND s.state IN ('open','closed')";
function surveySummary(s,answers){
 const options=JSON.parse(s.options_json),counts=options.map(o=>({label:o,count:0}));
 for(const a of answers){if(s.kind!=="text"){const values=JSON.parse(a.answer_json);for(const i of values)if(counts[i])counts[i].count++;}}
 return '<p>回答数：'+answers.length+'件</p>'+counts.map(x=>'<p>'+esc(x.label)+'：'+x.count+'件</p>').join("");
}
function surveyCsvCell(value){
 const raw=String(value??""),probe=raw.normalize("NFKC").replace(/^[\s\p{Cc}\p{Cf}]+/u,""),safe=/^[=+\-@]/.test(probe)||/^[\s\p{Cf}]*[\t\r\n]/u.test(raw)?"'"+raw:raw;
 return '"'+safe.replace(/"/g,'""')+'"';
}
async function surveyCsv(db,id){
 if(!safeId(id))return json({error:"Invalid survey"},400);
 const s=await db.prepare("SELECT * FROM communication_surveys WHERE id=?").bind(id).first();
 if(!s)return json({error:"Not found"},404);
 const answers=(await db.prepare("SELECT r.answer_json,a.member_id FROM communication_survey_answers r JOIN accounts a ON a.id=r.account_id WHERE r.survey_id=? ORDER BY a.member_id").bind(id).all()).results;
 const options=JSON.parse(s.options_json);
 const rows=[s.anonymous?["回答"]:["メンバーID","回答"],...answers.map(r=>{const v=JSON.parse(r.answer_json),answer=s.kind==="text"?v:v.map(i=>options[i]).join("、");return s.anonymous?[answer]:[r.member_id,answer];})];
 if(s.anonymous)rows.splice(1,rows.length-1,...rows.slice(1).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
 return new Response("\uFEFF"+rows.map(row=>row.map(surveyCsvCell).join(",")).join("\r\n"),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="survey-'+id+'.csv"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
async function surveyPage(env,session,admin,params=new URLSearchParams()){
 const db=env.DB,focus=params.get("focus");
 if(focus!==null&&(!safeId(focus)||params.getAll("focus").length!==1))return json({error:"Invalid survey"},400);
 if(admin){
  const [members,surveys]=await Promise.all([db.prepare("SELECT id,member_id FROM accounts WHERE role='member' AND status='active' ORDER BY member_id").all(),db.prepare("SELECT s.* FROM communication_surveys s ORDER BY created_at DESC,id DESC LIMIT 100").all()]);
  const form='<form method="post" action="/admin/surveys/create">'+inputField("title","件名",150)+textField("question","質問",2000)+'<label>回答形式<select name="kind">'+Object.entries(surveyKinds).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join("")+'</select></label>'+textField("options","選択肢（1行に1項目、自由記述では空欄）",2000)+'<label>配信対象<select name="recipient"><option value="">全員</option>'+members.results.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.member_id)+'</option>').join("")+'</select></label><label>回答期限（日本時間）<input type="datetime-local" name="deadline"></label><label>運営画面で回答者を非表示<input type="checkbox" name="anonymous" value="1"></label><label>回答変更を許可<input type="checkbox" name="allow_change" value="1"></label><label>終了後に選択肢の集計を共有<input type="checkbox" name="share_results" value="1"></label><p>回答者非表示でも、重複回答防止のためDBにはアカウントIDを保存します。</p><button>下書きを作成</button></form>';
  let list="";
  for(const v of surveys.results){
   const answers=(await db.prepare("SELECT r.answer_json,a.member_id FROM communication_survey_answers r JOIN accounts a ON a.id=r.account_id WHERE r.survey_id=? ORDER BY r.updated_at").bind(v.id).all()).results;
   const eligible=members.results.filter(m=>!v.recipient_id||v.recipient_id===m.id),eligibleIds=new Set(eligible.map(m=>m.member_id)),activeAnswers=answers.filter(r=>eligibleIds.has(r.member_id)).length;
   const displayAnswers=v.anonymous?[...answers].sort((a,b)=>a.answer_json.localeCompare(b.answer_json)):answers;
   const details=displayAnswers.map(r=>'<p>'+(!v.anonymous?esc(r.member_id)+'：':'')+esc(v.kind==="text"?JSON.parse(r.answer_json):JSON.parse(r.answer_json).map(i=>JSON.parse(v.options_json)[i]).join("、"))+'</p>').join("");
   const action=v.state==="draft"?"open":v.state==="open"?"closed":"";
   list+='<article><strong>'+esc(v.title)+'</strong><p>'+esc(v.state)+' / '+esc(surveyKinds[v.kind])+'</p><pre>'+esc(v.question)+'</pre>'+surveySummary(v,answers)+'<p>有効メンバーの回答率：'+activeAnswers+' / '+eligible.length+'（'+(eligible.length?Math.round(activeAnswers*100/eligible.length):0)+'%）</p><p><a href="/admin/surveys/csv?id='+encodeURIComponent(v.id)+'">CSV出力</a></p>'+(v.state==='draft'?'<form method="post" action="/admin/surveys/edit">'+hInput('id',v.id)+inputField('title','件名',150,v.title)+textField('question','質問',2000,v.question)+'<button>下書きの件名・質問を保存</button></form><form method="post" action="/admin/surveys/delete">'+hInput('id',v.id)+'<label>削除確認<input type="checkbox" name="confirm" value="yes" required></label><button>下書きを削除</button></form>':'')+'<details><summary>回答内容</summary>'+details+'</details>'+(action?'<form method="post" action="/admin/surveys/state">'+hInput("id",v.id)+hInput("state",action)+'<button>'+(action==="open"?"公開する":"受付を終了する")+'</button></form>':'')+'</article>';
  }
  return page("operations","",200,adminBack+'<h2>アンケート管理</h2>'+form+list);
 }
 const rows=(await db.prepare("SELECT s.*,r.answer_json FROM communication_surveys s LEFT JOIN communication_survey_answers r ON r.survey_id=s.id AND r.account_id=? WHERE "+surveyVisible+(focus?" AND s.id=?":"")+" ORDER BY s.created_at DESC,s.id DESC LIMIT 100").bind(session.id,session.id,...(focus?[focus]:[])).all()).results;
 if(focus&&!rows.length)return page("notices","このアンケートは現在閲覧できません。",404,'<p><a href="/surveys">アンケート一覧へ戻る</a></p>');
 let list="";
 for(const v of rows){
  const closed=v.state==="closed"||(v.deadline!=null&&v.deadline<=now()),saved=v.answer_json?JSON.parse(v.answer_json):null,options=JSON.parse(v.options_json);
  let result="";
  if(closed&&v.share_results&&v.kind!=="text"&&!v.recipient_id&&!v.anonymous){const answers=(await db.prepare("SELECT answer_json FROM communication_survey_answers WHERE survey_id=?").bind(v.id).all()).results;if(answers.length>=3)result=surveySummary(v,answers);}
  const fields=v.kind==="text"?textField("answer","回答",2000,saved||""):options.map((o,i)=>'<label><input type="'+(v.kind==="single"?"radio":"checkbox")+'" name="answer" value="'+i+'"'+(Array.isArray(saved)&&saved.includes(i)?" checked":"")+'>'+esc(o)+'</label>').join("");
  list+='<article id="mx-survey-'+esc(v.id)+'"><strong>'+esc(v.title)+'</strong><pre>'+esc(v.question)+'</pre><p>'+ (closed?"受付終了":saved!==null?"回答済み":"回答受付中")+'</p>'+(v.deadline?'<p>期限：'+esc(noticeDateInput(v.deadline).replace("T"," "))+' JST</p>':'')+(v.anonymous?'<p>運営画面では回答者を非表示（DBには識別子を保存）</p>':'')+(!closed&&(saved===null||v.allow_change)?'<form method="post" action="/surveys/answer">'+hInput("id",v.id)+fields+'<button>回答を保存</button></form>':'')+result+'</article>';
 }
 return page("notices","",200,memberBack+(focus?'<p><a href="/surveys">すべてのアンケートへ戻る</a></p>':"")+'<h2>アンケート</h2>'+(list||"<p>アンケートはありません。</p>"));
}
async function mutateSurvey(env,session,form,path){
 const db=env.DB;
 if(!surveyEnabled(env))return json({error:"Survey disabled"},403);
 if(path==="/admin/surveys/create"){
  const title=getText(form,"title",150,true),question=getText(form,"question",2000,true),kind=form.get("kind"),raw=getText(form,"options",2000),recipient=form.get("recipient")||null,deadline=noticeDate(form.get("deadline")||"");
  const flags=["anonymous","allow_change","share_results"];
  if(!title||!question||!Object.hasOwn(surveyKinds,kind)||raw===null||Number.isNaN(deadline)||(deadline!==null&&deadline<=now())||(recipient!==null&&!safeId(recipient))||flags.some(k=>![null,"1"].includes(form.get(k))))return json({error:"Invalid survey"},400);
  const options=kind==="text"?[]:raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(kind!=="text"&&(options.length<2||options.length>20||new Set(options).size!==options.length||options.some(x=>x.length>150)))return json({error:"Invalid options"},400);
  const id=crypto.randomUUID(),result=await db.prepare("INSERT INTO communication_surveys(id,author_id,title,question,kind,options_json,recipient_id,anonymous,allow_change,share_results,deadline) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') AND (? IS NULL OR EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active')) RETURNING 1 AS affected").bind(id,session.id,title,question,kind,JSON.stringify(options),recipient,...flags.map(k=>form.get(k)==="1"?1:0),deadline,session.id,recipient,recipient).all();
  if(!oneAffected(result))return json({error:"Survey unavailable"},409);
  return redirect("/admin/surveys");
 }
 const id=form.get("id");if(!safeId(id))return json({error:"Invalid survey"},400);
 if(path==="/admin/surveys/edit"||path==="/admin/surveys/delete"){
  const guard=" WHERE id=? AND state='draft' AND NOT EXISTS(SELECT 1 FROM communication_survey_answers WHERE survey_id=communication_surveys.id) AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')";
  let result;
  if(path.endsWith("/edit")){
   const title=getText(form,"title",150,true),question=getText(form,"question",2000,true);
   if(!title||!question)return json({error:"Invalid survey"},400);
   result=await db.prepare("UPDATE communication_surveys SET title=?,question=?"+guard+" RETURNING 1 AS affected").bind(title,question,id,session.id).all();
  }else{
   if(form.get("confirm")!=="yes")return json({error:"Confirmation required"},400);
   result=await db.prepare("DELETE FROM communication_surveys"+guard+" RETURNING 1 AS affected").bind(id,session.id).all();
  }
  if(!oneAffected(result))return json({error:"Draft unavailable"},409);
  await audit(db,session.id,path.endsWith("/edit")?"survey.edit":"survey.delete",id);
  return redirect("/admin/surveys");
 }
 if(path==="/admin/surveys/state"){
  const state=form.get("state"),expected=state==="open"?"draft":state==="closed"?"open":null;
  if(!expected)return json({error:"Invalid state"},400);
  const result=await db.prepare("UPDATE communication_surveys SET state=? WHERE id=? AND state=? AND (?='closed' OR deadline IS NULL OR deadline>unixepoch()) AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected").bind(state,id,expected,state,session.id).all();
  if(!oneAffected(result))return json({error:"Survey unavailable"},409);
  return redirect("/admin/surveys");
 }
 const v=await db.prepare("SELECT s.* FROM communication_surveys s WHERE s.id=? AND "+surveyVisible+" AND s.state='open' AND (s.deadline IS NULL OR s.deadline>unixepoch())").bind(id,session.id).first();
 if(!v)return json({error:"Survey unavailable"},409);
 const raw=form.getAll("answer");let answer;
 if(v.kind==="text"){if(raw.length!==1||typeof raw[0]!=="string"||!raw[0].trim()||raw[0].trim().length>2000)return json({error:"Invalid answer"},400);answer=raw[0].trim();}
 else{const count=JSON.parse(v.options_json).length;if(!raw.length||(v.kind==="single"&&raw.length!==1)||new Set(raw).size!==raw.length||raw.some(x=>typeof x!=="string"||!/^\d+$/.test(x)||Number(x)>=count||String(Number(x))!==x))return json({error:"Invalid answer"},400);answer=raw.map(Number).sort((a,b)=>a-b);}
 const result=await db.prepare("INSERT INTO communication_survey_answers(survey_id,account_id,answer_json) SELECT s.id,?,? FROM communication_surveys s WHERE s.id=? AND s.state='open' AND (s.deadline IS NULL OR s.deadline>unixepoch()) AND (s.recipient_id IS NULL OR s.recipient_id=?) AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') ON CONFLICT(survey_id,account_id) DO UPDATE SET answer_json=excluded.answer_json,updated_at=CURRENT_TIMESTAMP WHERE EXISTS(SELECT 1 FROM communication_surveys WHERE id=excluded.survey_id AND allow_change=1) RETURNING 1 AS affected").bind(session.id,JSON.stringify(answer),id,session.id,session.id).all();
 if(!oneAffected(result))return json({error:"Answer unavailable or already submitted"},409);
 return redirect("/surveys");
}
const noticePriorityLabels={normal:"通常",important:"重要",urgent:"緊急"};
const noticeVisibility="COALESCE(m.window_published,n.published)=1 AND (m.starts_at IS NULL OR m.starts_at<=unixepoch()) AND (m.ends_at IS NULL OR m.ends_at>unixepoch())";
function noticeDate(value){
 if(value==="")return null;
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return NaN;
 const t=Date.parse(value+":00+09:00");
 return Number.isFinite(t)&&new Date(t+32400000).toISOString().slice(0,16)===value?Math.floor(t/1000):NaN;
}
function noticeDateInput(value){return value==null?"":new Date(value*1000+32400000).toISOString().slice(0,16);}
function noticeFields(row={}){
 return '<label>重要度<select name="priority">'+Object.entries(noticePriorityLabels).map(([k,v])=>'<option value="'+k+'"'+((row.priority||"normal")===k?' selected':'')+'>'+v+'</option>').join("")+'</select></label><label>固定表示<input type="checkbox" name="pinned" value="1"'+(row.pinned?' checked':'')+'></label><label>掲載開始（日本時間）<input type="datetime-local" name="starts_at" value="'+esc(noticeDateInput(row.starts_at))+'"></label><label>掲載終了（日本時間）<input type="datetime-local" name="ends_at" value="'+esc(noticeDateInput(row.ends_at))+'"></label>';
}
const targetedVisibility="published=1 AND (starts_at IS NULL OR starts_at<=unixepoch()) AND (ends_at IS NULL OR ends_at>unixepoch())";
async function targetedMemberRows(db,session,focus=null){
 return (await db.prepare("SELECT n.*,r.read_at FROM targeted_notices n LEFT JOIN targeted_notice_reads r ON r.notice_id=n.id WHERE n.recipient_id=? AND "+targetedVisibility+(focus?" AND n.id=?":"")+" ORDER BY n.pinned DESC,n.created_at DESC LIMIT 100").bind(session.id,...(focus?[focus]:[])).all()).results;
}
function noticeDeleteForm(kind,row){
 return row.published?'':'<form method="post" action="/admin/notice-delete">'+hInput("kind",kind)+hInput("id",row.id)+hInput("revision",row.revision)+'<label>削除を確認する<input type="checkbox" name="confirm" value="yes" required></label><button>非掲載のお知らせを削除</button></form>';
}
async function targetedAdminPanel(db){
 const [members,notices]=await Promise.all([db.prepare("SELECT id,member_id FROM accounts WHERE role='member' AND status='active' ORDER BY member_id").all(),db.prepare("SELECT n.*,a.member_id,(SELECT read_at FROM targeted_notice_reads WHERE notice_id=n.id) AS read_at FROM targeted_notices n JOIN accounts a ON a.id=n.recipient_id ORDER BY n.created_at DESC LIMIT 100").all()]);
 const options=members.results.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.member_id)+'</option>').join("");
 const editor=(n)=>inputField("title","件名",150,n.title||"")+textField("body","本文",2000,n.body||"")+noticeFields(n)+'<label>掲載する<input type="checkbox" name="published" value="1"'+(n.published?' checked':'')+'></label>';
 return '<h2>個別連絡（指定メンバーのみ）</h2><form method="post" action="/admin/notice-target-save"><label>宛先<select name="recipient" required><option value="">選択してください</option>'+options+'</select></label>'+editor({})+'<button>個別連絡を作成</button></form>'+notices.results.map(n=>'<article><strong>'+esc(n.member_id)+'</strong><p>'+ (n.read_at?'既読：'+esc(displayJst(n.read_at)):'未読')+'</p><form method="post" action="/admin/notice-target-save">'+hInput("id",n.id)+hInput("revision",n.revision)+editor(n)+'<button>変更を保存</button></form>'+noticeDeleteForm('targeted',n)+'</article>').join("");
}
async function noticesPage(db,session,enabled=false,params=new URLSearchParams()){
 const focus=params.get("focus"),focusKind=params.get("kind");
 if(focus!==null&&(!safeId(focus)||!["global","target"].includes(focusKind)||params.getAll("focus").length!==1||params.getAll("kind").length!==1))return json({error:"Invalid notice"},400);
 const rows=focus&&focusKind==="target"?[]:(await db.prepare(enabled?"SELECT n.id,n.title,n.body,n.created_at,r.read_at,m.priority,m.pinned FROM portal_notices n LEFT JOIN notice_metadata m ON m.notice_id=n.id LEFT JOIN notice_reads r ON r.notice_id=n.id AND r.account_id=? WHERE "+noticeVisibility+(focus?" AND n.id=?":"")+" ORDER BY COALESCE(m.pinned,0) DESC,CASE m.priority WHEN 'urgent' THEN 2 WHEN 'important' THEN 1 ELSE 0 END DESC,n.created_at DESC,n.id DESC LIMIT 100":"SELECT n.id,n.title,n.body,n.created_at,r.read_at FROM portal_notices n LEFT JOIN notice_reads r ON r.notice_id=n.id AND r.account_id=? WHERE n.published=1"+(focus?" AND n.id=?":"")+" ORDER BY n.created_at DESC,n.id DESC LIMIT 100").bind(session.id,...(focus?[focus]:[])).all()).results;
 const list=rows.map(n=>'<article id="mx-notice-global-'+esc(n.id)+'"><strong>'+esc(n.title)+'</strong> '+(enabled?'<span class="portal-tag">'+(n.pinned?'固定 / ':'')+esc(noticePriorityLabels[n.priority]||'通常')+'</span>':'')+' <span class="portal-tag">'+(n.read_at?"既読":"未読")+'</span><p><small>'+esc(displayJst(n.created_at))+'</small></p><pre>'+esc(n.body)+'</pre>'+(n.read_at?"":'<form method="post" action="/notices/read">'+hInput("id",n.id)+'<button>既読にする</button></form>')+'</article>').join("");
 const targeted=enabled&&(!focus||focusKind==="target")?(await targetedMemberRows(db,session,focus)).map(n=>'<article id="mx-notice-target-'+esc(n.id)+'"><strong>'+esc(n.title)+'</strong> <span class="portal-tag">個別 / '+(n.pinned?'固定 / ':'')+esc(noticePriorityLabels[n.priority])+' / '+(n.read_at?'既読':'未読')+'</span><pre>'+esc(n.body)+'</pre>'+(n.read_at?'':'<form method="post" action="/notices/target-read">'+hInput("id",n.id)+'<button>既読にする</button></form>')+'</article>').join(""):"";
 if(focus)return page("notices",list||targeted?"":"このお知らせは現在閲覧できません。",list||targeted?200:404,'<p><a href="/notices">すべてのお知らせへ戻る</a></p>'+list+targeted);
 return page("notices","",200,memberBack+(focus?'<p><a href="/notices">すべてのお知らせへ戻る</a></p><p>指定のお知らせが掲載終了または一覧外の場合は表示されません。</p>':"")+(enabled?'<p><a href="/surveys">アンケートを開く（有効時）</a></p>':"")+(enabled?'<h2>あなたへの個別連絡</h2>'+(targeted||'<p>個別連絡はありません。</p>')+'<h2>全体連絡</h2>':'')+'<p>運営からメンバーへの非公開のお知らせです。</p>'+(list||"<p>現在、お知らせはありません。</p>"));
}
async function applicationsPage(db,session,params=new URLSearchParams()){
 const status=params.get("status")??"all",kind=params.get("kind")??"all",raw=params.get("offset")??"0";
 const kinds={all:"すべて",...applicationKinds,other:"その他（コラボ以外）",collab:"コラボ配信申請"};
 if(!["all",...Object.keys(applicationStatuses)].includes(status)||!Object.hasOwn(kinds,kind)||!/^[0-9]{1,6}$/.test(raw)||Number(raw)>100000||["status","kind","offset"].some(k=>params.getAll(k).length>1))return json({error:"Invalid filter"},400);
 const offset=Number(raw),conditions=["a.account_id=?"],args=[session.id],collab="(a.kind='other' AND (instr(a.body,?)=1 OR instr(a.body,?)=1))";
 if(status!=="all"){conditions.push("a.status=?");args.push(status);}
 if(kind==="collab"){conditions.push(collab);args.push(COLLAB_PREFIX,COLLAB_V2);}
 else if(kind==="other"){conditions.push("a.kind='other' AND NOT "+collab);args.push(COLLAB_PREFIX,COLLAB_V2);}
 else if(kind!=="all"){conditions.push("a.kind=?");args.push(kind);}
 const counts=(await db.prepare("SELECT status,COUNT(*) AS n FROM member_applications WHERE account_id=? GROUP BY status").bind(session.id).all()).results;
 const rows=(await db.prepare("SELECT a.id,a.kind,a.body,a.status,a.review_note,a.created_at,a.updated_at,j.state AS job_state FROM member_applications a LEFT JOIN collab_publication_jobs j ON j.request_id=a.id WHERE "+conditions.join(" AND ")+" ORDER BY a.created_at DESC,a.id DESC LIMIT 51 OFFSET ?").bind(...args,offset).all()).results;
 const base="/applications?status="+status+"&kind="+kind;
 const metrics=Object.entries(applicationStatuses).map(([key,label])=>'<a class="portal-metric" href="/applications?status='+key+'#application-history"><small>'+esc(label)+'</small><strong>'+esc(counts.find(c=>c.status===key)?.n||0)+'件</strong></a>').join("");
 const options=(labels,selected)=>Object.entries(labels).map(([k,v])=>'<option value="'+esc(k)+'"'+(selected===k?" selected":"")+'>'+esc(v)+'</option>').join("");
 const filters='<form method="get" action="/applications"><label>状態<select name="status">'+options({all:"すべて",...applicationStatuses},status)+'</select></label><label>申請種別<select name="kind">'+options(kinds,kind)+'</select></label><button>絞り込む</button> <a href="/applications">条件をクリア</a></form>';
 const list=rows.slice(0,50).map(a=>'<article><strong>'+esc(applicationLabel(a))+'</strong> <span class="portal-tag">'+esc(collabStatus(a))+'</span><p><small>申請：'+esc(displayJst(a.created_at))+' / 更新：'+esc(displayJst(a.updated_at))+'</small></p><pre>'+esc(applicationBody(a))+'</pre>'+(a.review_note?'<p>運営コメント：'+esc(a.review_note)+'</p>':"")+(a.status==="pending"&&a.job_state!=="processing"?'<form method="post" action="/applications/withdraw">'+hInput("id",a.id)+'<button>申請を取り下げる</button></form>':"")+'</article>').join("");
 const pager=(offset?'<a href="'+esc(base+"&offset="+Math.max(0,offset-50))+'#application-history">前の50件</a>　':"")+(rows.length>50&&offset<100000?'<a href="'+esc(base+"&offset="+(offset+50))+'#application-history">次の50件</a>':"");
 return page("applications","",200,memberBack+'<div class="portal-hero"><small>REQUESTS</small><h2>各種申請・進捗確認</h2></div><div class="portal-metrics">'+metrics+'</div><p class="portal-notice">申請は運営への連絡です。受付だけでアカウントや公開設定が変更されることはありません。</p><p><a href="/schedule">コラボ配信・配信予定</a>　<a href="/events">参加イベント</a>　<a href="/profile">プロフィール変更</a></p><h2 id="mx-application-new">新規申請</h2><form method="post" action="/applications/submit"><label>申請種別<select name="kind">'+options(applicationKinds,"")+'</select></label>'+textField("body","申請内容（必要な事項のみ）",1000)+'<button>申請する</button></form><h2 id="application-history">申請履歴</h2>'+filters+(list||"<p>該当する申請履歴はありません。</p>")+'<p>'+pager+'</p>');
}

async function operationsPage(env){
 const db=env.DB;
 const [n,a]=await Promise.all([db.prepare(communicationEnabled(env)?"SELECT n.id,n.title,n.body,n.created_at,COALESCE(m.window_published,n.published) AS published,m.priority,m.pinned,m.starts_at,m.ends_at,COALESCE(m.revision,0) AS revision,(SELECT COUNT(*) FROM accounts WHERE role=\'member\' AND status=\'active\') AS recipient_count,(SELECT COUNT(*) FROM notice_reads r JOIN accounts a ON a.id=r.account_id WHERE r.notice_id=n.id AND a.role=\'member\' AND a.status=\'active\') AS read_count FROM portal_notices n LEFT JOIN notice_metadata m ON m.notice_id=n.id ORDER BY n.created_at DESC,n.id DESC LIMIT 100":"SELECT id,title,body,published,created_at FROM portal_notices ORDER BY created_at DESC,id DESC LIMIT 100").all(),db.prepare("SELECT a.id,a.kind,a.body,a.status,a.review_note,a.created_at,m.member_id,j.state AS job_state,j.commit_sha FROM member_applications a JOIN accounts m ON m.id=a.account_id LEFT JOIN collab_publication_jobs j ON j.request_id=a.id ORDER BY (a.status='pending') DESC,a.created_at DESC,a.id DESC LIMIT 100").all()]);
 const readDetails=communicationEnabled(env)?(await db.prepare("SELECT n.id AS notice_id,a.member_id,r.read_at FROM (SELECT id FROM portal_notices ORDER BY created_at DESC,id DESC LIMIT 100) n CROSS JOIN accounts a LEFT JOIN notice_reads r ON r.notice_id=n.id AND r.account_id=a.id WHERE a.role='member' AND a.status='active' ORDER BY a.member_id").all()).results:[];
 const notices=n.results.map(row=>'<article><strong>'+esc(row.title)+'</strong><p>'+(row.published?"掲載中":"非掲載")+'</p><pre>'+esc(row.body)+'</pre>'+(communicationEnabled(env)?'<form method="post" action="/admin/notice-metadata">'+hInput('id',row.id)+hInput('revision',row.revision)+inputField('title','件名',150,row.title)+textField('body','本文',2000,row.body)+noticeFields(row)+'<label>掲載する<input type="checkbox" name="published" value="1"'+(row.published?' checked':'')+'></label><button>内容・掲載設定を保存</button></form><p>既読 '+esc(row.read_count)+' / '+esc(row.recipient_count)+'（現在の有効メンバー）</p><details data-rb-preview><summary>メンバー別既読状況</summary>'+readDetails.filter(x=>x.notice_id===row.id).map(x=>'<p>'+esc(x.member_id)+'：'+(x.read_at?'既読 '+esc(displayJst(x.read_at)):'未読')+'</p>').join("")+'</details>'+noticeDeleteForm('global',row):'')+(communicationEnabled(env)?'':'<form method="post" action="/admin/notice-toggle">'+hInput("id",row.id)+hInput("expected",row.published)+'<button>'+(row.published?"掲載を停止":"再掲載")+'</button></form>')+'</article>').join("");
 const requests=a.results.map(row=>'<article><strong>'+esc(row.member_id)+' / '+esc(applicationLabel(row))+'</strong><p>'+esc(collabStatus(row))+'</p><pre>'+esc(applicationBody(row))+'</pre>'+(row.review_note?'<p>運営コメント：'+esc(row.review_note)+'</p>':"")+collabReviewActions(env,row)+'</article>').join("");
 return page("operations","",200,adminBack+(staffNoticesEnabled(env)?'<p><a href="/admin/staff-notices">部署・役職別運営連絡（システム管理者）</a></p>':"")+(officialProjectsEnabled(env)?'<p><a href="/admin/projects">公式企画管理（システム管理者）</a></p>':"")+(memberVoiceEnabled(env)?'<p><a href="/admin/member-voice">メンバー意見・改善提案管理</a></p>':"")+(achievementBadgesEnabled(env)?'<p><a href="/admin/achievements">活動実績・記念バッジ管理</a></p>':"")+(memberSupportEnabled(env)?'<p><a href="/admin/member-support/requests">活動支援・相談管理</a></p><p><a href="/admin/member-support/resources">活動支援資料管理</a></p>':"")+(collabBoardEnabled(env)?'<p><a href="/admin/collab-board">コラボ募集管理</a></p>':"")+(surveyEnabled(env)?'<p><a href="/admin/surveys">アンケート管理</a></p>':"")+(communicationEnabled(env)?await targetedAdminPanel(db):"")+'<h2 id="ox-notice-new">メンバー向けお知らせ</h2><form method="post" action="/admin/notice-create">'+inputField("title","件名",150)+textField("body","本文",2000)+(communicationEnabled(env)?noticeFields()+'<label>直ちに掲載する<input type="checkbox" name="published" value="1"></label>':'')+'<button>'+(communicationEnabled(env)?'お知らせを登録':'メンバー向けに掲載')+'</button></form><h2>お知らせ一覧</h2>'+(notices||"<p>ありません。</p>")+'<h2 id="ox-applications">メンバーからの申請</h2>'+(requests||"<p>ありません。</p>"));
}

function collabStatus(row){
 return row.job_state==="processing"?"公開処理中・結果確認待ち":row.job_state==="published"?"公開登録済み":row.job_state==="failed"&&row.status==="pending"?"公開失敗・再審査待ち":applicationStatuses[row.status]||row.status;
}
function collabReviewActions(env,row){
 if(row.job_state==="processing")return row.commit_sha&&(publicationReady(env)||reconciliationReady(env))?'<form method="post" action="/admin/collab-reconcile">'+hInput("id",row.id)+'<button>GitHub反映結果を確認</button></form>':'<p>公開処理中です。再登録しないでください。</p>';
 if(row.status!=="pending"||env.PORTAL_MAINTENANCE==="true")return "";
 const review='<form method="post" action="/admin/application-review">'+hInput("id",row.id)+textField("note","運営コメント",1000)+(isCollabV2(row)?"":'<button name="decision" value="accepted">受付済みにする</button><p></p>')+'<button name="decision" value="returned">差し戻す</button></form>';
 if(!isCollabV2(row))return (isCollabApplication(row)?'<p>旧形式の申請です。CMSで手動登録してください。</p>':"")+review;
 return (publicationReady(env)?'<form method="post" action="/admin/collab-publish">'+hInput("id",row.id)+textField("note","運営コメント（任意）",1000)+'<label><input type="checkbox" name="confirm" value="yes" required>参加者・公開内容・重複予定を確認しました</label><button>承認して公式サイトに公開</button></form>':'<p>公開連携は停止中です。</p>')+review;
}
function collabPublicRecord(row,members){
 if(!isCollabV2(row)||!safeId(row.id))return null;
 let p;try{p=JSON.parse(row.body.slice(COLLAB_V2.length));}catch{return null;}
 if(!p||!Array.isArray(p.memberIds)||!Array.isArray(p.guests)||p.memberIds[0]!==row.member_id||p.memberIds.length>6||p.guests.length>3)return null;
 const member=members.find(m=>m.id===row.member_id&&m.published===true);
 const f={date:p.date,time:p.time,title:p.title,platform:p.platform,url:p.url,confirm:"yes"};
 for(let i=0;i<5;i++)f["participant_"+i]=p.memberIds[i+1]??"";
 for(let i=0;i<3;i++){f["guest_name_"+i]=p.guests[i]?.name??"";f["guest_url_"+i]=p.guests[i]?.url??"";}
 const checked=collabPayload({get:k=>f[k]??null},member,members);
 if(checked!==row.body)return null;
 return {id:row.id,date:p.date,time:p.time,title:p.title,platform:p.platform,url:p.url,memberId:row.member_id,talent:member.name,memberIds:p.memberIds,guests:p.guests,format:"collab",published:true,scheduleSource:"admin"};
}
function collabDuplicate(data,item){
 return data.some(s=>s.id===item.id||s.published===true&&s.date===item.date&&s.time===item.time&&s.title===item.title&&scheduleParticipantIds(s).some(id=>item.memberIds.includes(id)));
}
async function finishCollab(db,job){
 if(!shaValid(job.commit_sha))throw Error("Invalid collab commit");
 const result=await db.prepare("UPDATE collab_publication_jobs SET state='published',updated_at=CURRENT_TIMESTAMP WHERE request_id=? AND state='processing' AND commit_sha=? AND EXISTS(SELECT 1 FROM member_applications a WHERE a.id=collab_publication_jobs.request_id AND a.account_id=collab_publication_jobs.account_id AND a.status='pending') RETURNING 1 AS affected").bind(job.request_id,job.commit_sha).all();
 if(!oneAffected(result))throw Error("Collab job changed");
}
async function publishCollab(env,session,form){
 const db=env.DB,id=form.get("id"),note=getText(form,"note",1000);
 if(!publicationReady(env)||!safeId(id)||note===null||form.get("confirm")!=="yes")return json({error:"Publication unavailable"},403);
 const row=await db.prepare("SELECT a.*,m.member_id FROM member_applications a JOIN accounts m ON m.id=a.account_id WHERE a.id=? AND a.status='pending' AND m.status='active' AND m.role='member'").bind(id).first();
 if(!isCollabV2(row))return json({error:"Request unavailable"},404);
 const lock=await db.prepare("INSERT INTO collab_publication_jobs(request_id,account_id,actor_id,state,note) SELECT ?,?,?,'processing',? WHERE EXISTS(SELECT 1 FROM member_applications a JOIN accounts m ON m.id=a.account_id WHERE a.id=? AND a.account_id=? AND a.status='pending' AND a.body=? AND m.status='active' AND m.role='member') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') ON CONFLICT(request_id) DO UPDATE SET state='processing',actor_id=excluded.actor_id,note=excluded.note,commit_sha=NULL,updated_at=CURRENT_TIMESTAMP WHERE collab_publication_jobs.state='failed' RETURNING 1 AS affected").bind(id,row.account_id,session.id,note,id,row.account_id,row.body,session.id).all();
 if(!oneAffected(lock))return json({error:"Request locked or changed"},409);
 let sha="",attempted=false;
 try{
 const head=await gitHead(env),[schedule,talents]=await Promise.all([githubDataset(env,"schedule",head.sha),githubDataset(env,"talents",head.sha)]);
 const item=collabPublicRecord(row,talents.data);
 if(!item||collabDuplicate(schedule.data,item))throw Error("Invalid or duplicate schedule");
 sha=await buildScheduleCommit(env,head,[...schedule.data,item]);
 const saved=await db.prepare("UPDATE collab_publication_jobs SET commit_sha=?,updated_at=CURRENT_TIMESTAMP WHERE request_id=? AND state='processing' AND commit_sha IS NULL RETURNING 1 AS affected").bind(sha,id).all();
 if(!oneAffected(saved))throw Error("Job changed");
 if((await gitHead(env)).sha!==head.sha)throw Error("Branch changed");
 const active=await db.prepare("SELECT id FROM accounts WHERE id=? AND member_id=? AND role='member' AND status='active'").bind(row.account_id,row.member_id).first();
 const actor=await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(session.id).first();
 if(!active||!actor)throw Error("Account inactive");
 attempted=true;
 const ref=await gitCall(env,"/git/refs/heads/main","PATCH",{sha,force:false});if(ref.object?.sha!==sha)throw Error("Unconfirmed ref");
 await finishCollab(db,{request_id:id,commit_sha:sha});return redirect("/admin/operations");
 }catch{
 if(!attempted)await db.prepare("UPDATE collab_publication_jobs SET state='failed',commit_sha=NULL,updated_at=CURRENT_TIMESTAMP WHERE request_id=? AND state='processing'").bind(id).run();
 return json({error:attempted?"Publication result unconfirmed; reconcile before retry":"Publication stopped before ref update; check request and schedule"},409);
 }
}
async function reconcileCollab(env,form){
 if((!publicationReady(env)&&!reconciliationReady(env))||!safeId(form.get("id")))return json({error:"Reconciliation unavailable"},403);
 const job=await env.DB.prepare("SELECT * FROM collab_publication_jobs WHERE request_id=? AND state='processing'").bind(form.get("id")).first();
 if(!job||!shaValid(job.commit_sha))return json({error:"No reconcilable commit"},409);
 const comparison=await gitCall(env,"/compare/"+job.commit_sha+"...main");
 if(comparison.behind_by!==0||!["ahead","identical"].includes(comparison.status)||comparison.merge_base_commit?.sha!==job.commit_sha)return json({error:"Commit not confirmed; keep locked"},409);
 await finishCollab(env.DB,job);return redirect("/admin/operations");
}

async function mutateOperations(db,session,form,path,enabled=false){
 if(path==="/admin/notice-delete"){
  if(!enabled)return json({error:"Communication disabled"},403);
  const id=form.get("id"),kind=form.get("kind"),revision=Number(form.get("revision"));
  if(!safeId(id)||!["global","targeted"].includes(kind)||!Number.isSafeInteger(revision)||revision<0||form.get("confirm")!=="yes")return json({error:"Invalid deletion"},400);
  const where=kind==="global"?"EXISTS(SELECT 1 FROM portal_notices n LEFT JOIN notice_metadata m ON m.notice_id=n.id WHERE n.id=? AND COALESCE(m.revision,0)=? AND n.published=0 AND COALESCE(m.window_published,0)=0)":"EXISTS(SELECT 1 FROM targeted_notices WHERE id=? AND revision=? AND published=0)";
  const result=await db.prepare("INSERT INTO notice_deletion_requests(id,notice_id,kind,actor_id,revision) SELECT ?,?,?,?,? WHERE "+where+" AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected").bind(crypto.randomUUID(),id,kind,session.id,revision,id,revision,session.id).all();
  if(!oneAffected(result))return json({error:"Notice unavailable or published"},409);
  return redirect("/admin/operations");
 }

 if(path==="/admin/notice-target-save"){
  if(!enabled)return json({error:"Communication disabled"},403);
  const id=form.get("id"),recipient=form.get("recipient"),title=getText(form,"title",150,true),body=getText(form,"body",2000,true),priority=form.get("priority"),pinned=form.get("pinned"),published=form.get("published"),start=noticeDate(form.get("starts_at")||""),end=noticeDate(form.get("ends_at")||"");
  if(!title||!body||!Object.hasOwn(noticePriorityLabels,priority)||![null,"1"].includes(pinned)||![null,"1"].includes(published)||Number.isNaN(start)||Number.isNaN(end)||(start!==null&&end!==null&&start>=end))return json({error:"Invalid targeted notice"},400);
  let result;
  const values=[title,body,priority,pinned==="1"?1:0,published==="1"?1:0,start,end];
  if(id){
   const revision=Number(form.get("revision"));
   if(!safeId(id)||!Number.isSafeInteger(revision)||revision<1)return json({error:"Invalid revision"},400);
   result=await db.prepare("UPDATE targeted_notices SET title=?,body=?,priority=?,pinned=?,published=?,starts_at=?,ends_at=?,editor_id=?,revision=revision+1 WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected").bind(...values,session.id,id,revision,session.id).all();
  }else{
   if(!safeId(recipient))return json({error:"Invalid recipient"},400);
   result=await db.prepare("INSERT INTO targeted_notices(id,author_id,recipient_id,title,body,priority,pinned,published,starts_at,ends_at) SELECT ?,?,?, ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') RETURNING 1 AS affected").bind(crypto.randomUUID(),session.id,recipient,...values,session.id,recipient).all();
  }
  if(!oneAffected(result))return json({error:"Notice unavailable or changed"},409);
  return redirect("/admin/operations");
 }

 if(path==="/admin/notice-metadata"||(enabled&&path==="/admin/notice-create")){
  if(!enabled)return json({error:"Communication disabled"},403);
  const create=path==="/admin/notice-create",id=create?crypto.randomUUID():form.get("id"),revision=create?0:Number(form.get("revision")),title=getText(form,"title",150,true),body=getText(form,"body",2000,true),priority=form.get("priority"),pinned=form.get("pinned"),published=form.get("published"),start=noticeDate(form.get("starts_at")||""),end=noticeDate(form.get("ends_at")||"");
  if(!safeId(id)||!Number.isSafeInteger(revision)||revision<0||!title||!body||!Object.hasOwn(noticePriorityLabels,priority)||![null,"1"].includes(pinned)||![null,"1"].includes(published)||Number.isNaN(start)||Number.isNaN(end)||(start!==null&&end!==null&&start>=end))return json({error:"Invalid notice"},400);
  const guard="EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')";
  const live=published==="1"?1:0;
  const write=create?db.prepare("INSERT INTO portal_notices(id,author_id,title,body,published) SELECT ?,?,?,?,? WHERE "+guard+" RETURNING 1 AS affected").bind(id,session.id,title,body,0,session.id):db.prepare("UPDATE portal_notices SET title=?,body=?,published=? WHERE id=? AND COALESCE((SELECT revision FROM notice_metadata WHERE notice_id=?),0)=? AND "+guard+" RETURNING 1 AS affected").bind(title,body,0,id,id,revision,session.id);
  const meta=db.prepare("INSERT INTO notice_metadata(notice_id,priority,pinned,starts_at,ends_at,editor_id,revision,window_published) SELECT id,?,?,?,?,?,?,? FROM portal_notices WHERE id=? AND COALESCE((SELECT revision FROM notice_metadata WHERE notice_id=?),0)=? AND "+guard+" ON CONFLICT(notice_id) DO UPDATE SET priority=excluded.priority,pinned=excluded.pinned,starts_at=excluded.starts_at,ends_at=excluded.ends_at,editor_id=excluded.editor_id,revision=excluded.revision,window_published=excluded.window_published,updated_at=CURRENT_TIMESTAMP RETURNING 1 AS affected").bind(priority,pinned==="1"?1:0,start,end,session.id,revision+1,live,id,id,revision,session.id);
  const results=await db.batch([write,meta]);
  if(!results.every(oneAffected))return json({error:"Notice unavailable or changed"},409);
  return redirect("/admin/operations");
 }

 const id=form.get("id")||"";let result;
 if(path==="/admin/notice-create"){
 const title=getText(form,"title",150,true),body=getText(form,"body",2000,true);if(title===null||body===null)return json({error:"Invalid notice"},400);
 result=await db.prepare("INSERT INTO portal_notices(id,author_id,title,body) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected").bind(crypto.randomUUID(),session.id,title,body,session.id).all();
 }else if(path==="/admin/notice-toggle"){
 if(enabled)return json({error:"Use notice editor"},403);
 const expected=form.get("expected");if(!safeId(id)||!["0","1"].includes(expected))return json({error:"Invalid notice"},400);
 result=await db.prepare("UPDATE portal_notices SET published=1-published WHERE id=? AND published=? AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected").bind(id,Number(expected),session.id).all();
 }else{
 const decision=form.get("decision"),note=getText(form,"note",1000);if(!safeId(id)||!["accepted","returned"].includes(decision)||note===null||(decision==="returned"&&!note))return json({error:"Invalid review"},400);
 result=await db.prepare("UPDATE member_applications SET status=?,review_note=?,reviewed_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending' AND NOT EXISTS(SELECT 1 FROM collab_publication_jobs j WHERE j.request_id=member_applications.id AND j.state='processing') AND (?='returned' OR substr(body,1,?)<>?) AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected").bind(decision,note,session.id,id,decision,COLLAB_V2.length,COLLAB_V2,session.id).all();
 }
 if(!oneAffected(result))return json({error:"Record changed; reopen page"},409);
 return redirect("/admin/operations");
}
// Approvals publish one Git commit against a verified branch head.
// The durable lock survives a timeout. Never mark a request approved before confirmed ref update.
const gitRoot="https://api.github.com/repos/rinseishirasu/poppoo-official";
const shaValid=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const reconciliationReady=env=>env.PORTAL_MAINTENANCE==="true"&&env.PORTAL_RECOVERY_ENABLED==="true"&&env.PORTAL_PUBLICATION_ENABLED!=="true"&&typeof env.GITHUB_PUBLISH_TOKEN==="string"&&env.GITHUB_PUBLISH_TOKEN.length>0;
async function gitCall(env,path,method="GET",body){
 if(!publicationReady(env)&&!(reconciliationReady(env)&&method==="GET"&&/^\/compare\/[a-f0-9]{40}\.\.\.main$/.test(path)))throw Error("Publication disabled");
 const operation=path==="/git/ref/heads/main"?"head-ref":path.startsWith("/git/commits/")?"head-commit":path==="/git/commits"?"create-commit":path==="/git/blobs"?"create-blob":path==="/git/trees"?"create-tree":path==="/git/refs/heads/main"?"update-ref":path.startsWith("/compare/")?"compare":"git-request";
 return gitFetchJson(operation,gitRoot+path,{method,redirect:"manual",headers:{...githubHeaders(env),"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
}
async function gitHead(env){
 const ref=await gitCall(env,"/git/ref/heads/main");if(!shaValid(ref?.object?.sha))throw new GitHubFailure("head-ref","invalid-response");
 const commit=await gitCall(env,"/git/commits/"+ref.object.sha);
 if(!shaValid(commit?.tree?.sha))throw new GitHubFailure("head-commit","invalid-response");
 return {sha:ref.object.sha,tree:commit.tree.sha};
}
function bytesBase64(bytes){let s="";for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
async function gitBlob(env,content){
 const b=await gitCall(env,"/git/blobs","POST",{content,encoding:"base64"});if(!shaValid(b.sha))throw Error("Invalid blob");return b.sha;
}
// Inlined static metadata generator, kept identical to main assets/js/site.js for paste-ready Worker deployment.
const SHARE_BASE="https://rinseishirasu.github.io/poppoo-official/";
// A summary is optional: derive excerpts for listings/SEO, not extra text for the article.
function newsCategory(value){
 const s=typeof value==="string"?value.trim():"";
 return !s||/^(information|news|お知らせ)$/i.test(s)?"お知らせ":s;
}
function newsExcerpt(item,max=100){
 const text=String(item?.summary||"").trim()||String(item?.body||"").trim();
 const compact=text.replace(/\s+/g," ").trim(),chars=Array.from(compact);
 return chars.length>max?chars.slice(0,max-1).join("")+"…":compact;
}
function newsLead(item){
 const summary=String(item?.summary||"").trim(),body=String(item?.body||"").trim();
 const normalize=s=>s.replace(/\s+/g,"").trim();
 return summary&&!normalize(body).startsWith(normalize(summary))?summary:"";
}

/* Phase 3-A: optional profile extension contract v1. */
const RENEWAL_PROFILE_FIELDS=Object.freeze(["nameEn","headerImage"]);
function renewalProfileNameValid(value){
 return typeof value==="string"&&(value===""||value.length<=120&&value.trim()===value&&/\p{Script=Latin}/u.test(value)&&/^[\p{Script=Latin}\p{M}0-9 ._'’\-]+$/u.test(value));
}
function renewalProfileHeaderValid(id,path){
 if(typeof id!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(id)||typeof path!=="string")return false;
 if(path==="")return true;
 const prefix="assets/images/talents/"+id+"-header-";
 return path.startsWith(prefix)&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(png|jpg|webp)$/.test(path.slice(prefix.length));
}
function renewalProfileError(member){
 if(!member||typeof member!=="object"||Array.isArray(member))return "プロフィール形式が不正です。";
 if(Object.hasOwn(member,"nameEn")&&!renewalProfileNameValid(member.nameEn))return "活動名の英字表記は120文字以内の英字表記で入力してください。";
 if(Object.hasOwn(member,"headerImage")&&!renewalProfileHeaderValid(member.id,member.headerImage))return "ヘッダー画像の保存先が不正です。";
 return "";
}
function publicRenewalProfile(member){
 const empty={nameEn:"",headerImage:""};
 if(!member||member.published!==true||member.isRetired===true||typeof member.id!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(member.id)||typeof member.name!=="string"||!member.name.trim())return empty;
 const hidden=Array.isArray(member.hiddenSections)?member.hiddenSections:[];
 return {nameEn:!hidden.includes("nameEn")&&renewalProfileNameValid(member.nameEn)?member.nameEn:"",headerImage:!hidden.includes("header")&&renewalProfileHeaderValid(member.id,member.headerImage)?member.headerImage:""};
}
function preserveRenewalProfileFields(next,previous){
 const result={...next};
 for(const key of RENEWAL_PROFILE_FIELDS)if(!Object.hasOwn(result,key)&&previous&&Object.hasOwn(previous,key))result[key]=previous[key];
 if(previous&&Array.isArray(previous.hiddenSections)&&Array.isArray(result.hiddenSections))result.hiddenSections=[...new Set([...result.hiddenSections,...previous.hiddenSections.filter(k=>k==="nameEn"||k==="header")])];
 return result;
}
/* End Phase 3-A profile extension contract. */
/* M13/P03 shared work metadata contract v1. */
const MEMBER_WORK_CATEGORIES=Object.freeze({video:"動画",music:"歌・音楽",voice:"ボイス",art:"イラスト",other:"その他"});
function memberWorkThumbnailValid(path){
 return typeof path==="string"&&/^assets\/images\/common\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(png|jpg|webp)$/.test(path);
}
function memberWorkError(row){
 if(!row||typeof row!=="object"||Array.isArray(row)||Object.keys(row).length!==(Object.hasOwn(row,"thumbnailImage")?8:7)||!["id","category","title","description","date","url","published"].every(k=>Object.hasOwn(row,k))||Object.hasOwn(row,"thumbnailImage")&&!memberWorkThumbnailValid(row.thumbnailImage))return "作品データの形式が不正です。";
 if(typeof row.id!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(row.id)||typeof row.published!=="boolean"||!Object.hasOwn(MEMBER_WORK_CATEGORIES,row.category))return "作品ID・カテゴリー・公開設定が不正です。";
 if(typeof row.title!=="string"||!row.title.trim()||row.title!==row.title.trim()||row.title.length>120||/[\x00-\x1f\x7f]/.test(row.title)||typeof row.description!=="string"||row.description.length>1000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(row.description))return "作品名・説明文が不正です。";
 if(typeof row.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||row.date.startsWith("0000"))return "作品公開日が不正です。";
 const date=new Date(row.date+"T00:00:00Z");if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==row.date)return "作品公開日が不正です。";
 if(typeof row.url!=="string"||row.url.length>500||!/^https:\/\/[^/\s\\]/i.test(row.url)||/[\s\\\x00-\x1f\x7f]/.test(row.url))return "作品URLはHTTPSで指定してください。";
 try{const u=new URL(row.url);if(u.protocol!=="https:"||!u.hostname||u.username||u.password)return "作品URLが不正です。";}catch{return "作品URLが不正です。";}
 return "";
}
function memberWorksError(rows){
 if(rows===undefined)return "";
 if(!Array.isArray(rows)||rows.length>50)return "作品はメンバーごとに50件まで登録できます。";
 const ids=new Set();
 for(const row of rows){const error=memberWorkError(row);if(error)return error;if(ids.has(row.id))return "作品IDが重複しています。";ids.add(row.id);}
 return "";
}
/* End M13/P03 shared work metadata contract. */


function normalizedMemberProfile(t){
 if(!t||typeof t!=="object")return t;
 const hidden=new Set(Array.isArray(t.hiddenSections)?t.hiddenSections:[]);
 const value=v=>typeof v==="string"?v.trim():"";
 const combine=items=>{const seen=new Set();return items.filter(([v])=>{const s=value(v);if(!s||seen.has(s))return false;seen.add(s);return true}).map(([v,label])=>label?label+"："+value(v):value(v)).join("\n\n")};
 const images=(Array.isArray(t.avatarImages)?t.avatarImages:[t.avatarImages]).filter(v=>typeof v==="string"&&v.trim());
 const avatarImages=[...new Set(images.length||t.profileFormat===2?images:[value(t.avatarImage)].filter(Boolean))];
 if(t.profileFormat===2)return {...t,avatarImages};
 const bio=combine([[t.bio,""],[t.greeting,"配信の挨拶"],[hidden.has("message")?"":t.message,""],[hidden.has("activity")?"":t.activityGoal,"活動目標"],[hidden.has("personality")?"":t.skills,"特技"],[hidden.has("credit")?"":t.illustrator,"キャラクターデザイン"],[hidden.has("credit")?"":t.modeler,"Live2Dモデラー"]]);
 const likes=combine([[t.likes,""],[t.hobbies,"趣味"],[t.favoriteFood,"好きな食べ物"],[t.favoriteWorks,"好きな作品"]]);
 return {...t,bio,likes,avatarImages};
}

// Static search metadata. Only published detail pages enter the sitemap.
const SEO_PUBLIC_PAGES=["","about.html","talents.html","schedule.html","anniversary.html","activity.html","contents.html","events.html","projects.html","news.html","audition.html","contact.html","policy.html"];
function sitemapXml(talents,news){
 const paths=new Set(SEO_PUBLIC_PAGES);
 for(const [kind,items] of [["talents",talents],["news",news]])for(const item of Array.isArray(items)?items:[]){
 if(item?.published!==true||typeof (kind==="talents"?item.name:item.title)!=="string"||!(kind==="talents"?item.name:item.title).trim())continue;
 const path=shareDetailPath(kind,item.id);if(path)paths.add(path);
 }
 return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[...paths].map(p=>"<url><loc>"+SHARE_BASE+p+"</loc></url>").join("\n")+"\n</urlset>\n";
}
function jsonLd(value){return JSON.stringify(value).replace(/</g,"\\u003c").replace(/>/g,"\\u003e").replace(/&/g,"\\u0026")}
function organizationSchema(){return {"@type":"Organization","@id":SHARE_BASE+"#community",name:"架空事務所 ぽっぽー",url:SHARE_BASE,logo:SHARE_BASE+"assets/image/poppoo-icon.png",description:"REALITYを中心に活動する配信者コミュニティ"}}
function shareDetailPath(kind,id){
 if(!["talents","news"].includes(kind)||typeof id!=="string"||!/^[A-Za-z0-9_-]+$/.test(id))return "";
 return "share-"+(kind==="talents"?"member":"news")+"-"+id+".html";
}
function sharePageHtml(kind,item){
 const path=shareDetailPath(kind,item?.id);
 if(!path||item.published!==true)return null;
 const member=kind==="talents",name=String(member?item.name:item.title||"").trim();
 if(!name)return null;
 const title=name+" | 架空事務所 ぽっぽー",description=member?item.catchphrase:newsExcerpt(item,180),defaultDesc=member?"架空事務所 ぽっぽーの参加メンバー、"+name+"のプロフィールです。":"架空事務所 ぽっぽーからのお知らせです。",desc=(typeof description==="string"&&description.trim()?description:defaultDesc).replace(/\s+/g," ").trim().slice(0,180);
 const hidden=Array.isArray(item.hiddenSections)&&item.hiddenSections.includes("gallery");
 const avatars=member?normalizedMemberProfile(item).avatarImages:[];
 const candidates=member?[item.iconImage]:[item.thumbnailImage];
 const imagePath=candidates.find(x=>typeof x==="string"&&/^assets\/(?:image|images)\/[A-Za-z0-9_./-]+\.(png|jpe?g|webp|gif)$/i.test(x)&&!x.split("/").includes(".."))||"assets/image/poppoo-icon.png";
 const url=SHARE_BASE+path,image=SHARE_BASE+imagePath;
 const e=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 const meta=(key,value,property=false)=>'<meta '+(property?"property":"name")+'="'+key+'" content="'+e(value)+'">';
 const heading=member?"MEMBERS":"NEWS",list=member?"talents.html":"news.html",detail=member?"talent-profile":"news-detail",klass=member?"pop-profile":"pop-info pop-news-detail";
 const person={"@type":"Person",name,identifier:item.id,url,...(imagePath!=="assets/image/poppoo-icon.png"?{image}:{}),...(item.catchphrase?{description:String(item.catchphrase)}:{})};
 const schema=member?{"@context":"https://schema.org","@type":"ProfilePage",url,mainEntity:person,inLanguage:"ja"}:{"@context":"https://schema.org","@type":"Article",headline:name,description:desc,url,mainEntityOfPage:url,publisher:organizationSchema(),...(imagePath!=="assets/image/poppoo-icon.png"?{image}:{}),...(typeof item.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(item.date)&&Number.isFinite(Date.parse(item.date))&&new Date(item.date).toISOString().slice(0,10)===item.date?{datePublished:item.date}:{}),inLanguage:"ja"};
 const structured='<script type="application/ld+json">'+jsonLd(schema)+'</script>';
 const tags=[meta("description",desc),meta("og:title",title,true),meta("og:description",desc,true),meta("og:type",member?"website":"article",true),meta("og:url",url,true),meta("og:image",image,true),meta("og:image:alt",imagePath==="assets/image/poppoo-icon.png"?"ぽっぽー公式アイコン":name+"の掲載画像",true),meta("og:site_name","架空事務所 ぽっぽー",true),meta("og:locale","ja_JP",true),meta("twitter:card",member||imagePath==="assets/image/poppoo-icon.png"?"summary":"summary_large_image"),meta("twitter:title",title),meta("twitter:description",desc),meta("twitter:image",image),meta("twitter:image:alt",imagePath==="assets/image/poppoo-icon.png"?"ぽっぽー公式アイコン":name+"の掲載画像")].join("\n");
 return {path,content:'<!doctype html>\n<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f6f6f6"><title>'+e(title)+'</title>\n'+tags+'\n'+structured+'\n<link rel="canonical" href="'+e(url)+'"><link rel="icon" href="assets/image/poppoo-icon.png"><link rel="stylesheet" href="assets/css/style.css"><link rel="stylesheet" href="assets/css/renewal.css"></head><body><header id="site-header"></header><main class="'+klass+'"><section class="page-hero detail-breadcrumb"><div class="container"><div class="breadcrumbs"><a href="index.html">TOP</a> / <a href="'+list+'">'+heading+'</a></div></div></section><section class="content"><div class="container"><div id="'+detail+'"><article class="detail-article"><h1>'+e(name)+'</h1><p>'+e(desc)+'</p><p class="small">詳細情報を読み込み中...</p><noscript><p>詳しい情報を表示するにはJavaScriptを有効にしてください。</p></noscript></article></div></div></section></main><footer id="site-footer" class="site-footer"></footer><script src="assets/js/site.js"></script><script src="assets/js/pages.js"></script></body></html>\n'};
}

async function buildPublicationCommit(env,head,data,image,updatedMember){
 const page=sharePageHtml("talents",updatedMember);
 if(!page)throw Error("Member share metadata invalid");
 const news=await githubDataset(env,"news",head.sha);
 const entries=[{path:"data/talents.json",mode:"100644",type:"blob",sha:await gitBlob(env,encodeGitHubJson(data))},{path:page.path,mode:"100644",type:"blob",sha:await gitBlob(env,bytesBase64(encoder.encode(page.content)))},{path:"sitemap.xml",mode:"100644",type:"blob",sha:await gitBlob(env,bytesBase64(encoder.encode(sitemapXml(data,news.data))))}];
 if(image)entries.push({path:image.path,mode:"100644",type:"blob",sha:await gitBlob(env,bytesBase64(image.bytes))});
 const tree=await gitCall(env,"/git/trees","POST",{base_tree:head.tree,tree:entries});
 if(!shaValid(tree.sha))throw Error("Invalid tree");
 const commit=await gitCall(env,"/git/commits","POST",{message:"Approve member profile submission",tree:tree.sha,parents:[head.sha]});
 if(!shaValid(commit.sha))throw Error("Invalid commit");return commit.sha;
}
async function finishPublication(db,job){
 if(!["profile","avatar"].includes(job.kind)||!shaValid(job.commit_sha))throw Error("Invalid job");
 const source=job.kind==="profile"?"profile_requests p WHERE p.id=publication_jobs.request_id AND p.account_id=publication_jobs.account_id AND p.status='pending'":"avatar_requests p WHERE p.id=publication_jobs.request_id AND p.account_id=publication_jobs.account_id";
 const guard=" AND EXISTS(SELECT 1 FROM publication_jobs WHERE request_id=? AND account_id=? AND state='published' AND commit_sha=?)";
 const sql=job.kind==="profile"?"UPDATE profile_requests SET status='approved',review_note=?,reviewed_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND account_id=? AND status='pending'":"DELETE FROM avatar_requests WHERE id=? AND account_id=?";
 const stmt=job.kind==="profile"?db.prepare(sql+guard+" RETURNING 1 AS affected").bind(job.note,job.actor_id,job.request_id,job.account_id,job.request_id,job.account_id,job.commit_sha):db.prepare(sql+guard+" RETURNING 1 AS affected").bind(job.request_id,job.account_id,job.request_id,job.account_id,job.commit_sha);
 const result=await db.batch([db.prepare("UPDATE publication_jobs SET state='published',updated_at=CURRENT_TIMESTAMP WHERE request_id=? AND account_id=? AND kind=? AND state='processing' AND commit_sha=? AND EXISTS(SELECT 1 FROM "+source+") RETURNING 1 AS affected").bind(job.request_id,job.account_id,job.kind,job.commit_sha),stmt]);
 if(!oneAffected(result[0])||!oneAffected(result[1]))throw Error("Job or source changed");
}
// Administrator-only fixed-destination, read-only probes. Never disclose credentials or response data.
async function githubConnectionDiagnostic(env){
 const url=githubDataUrl("talents")+"?ref=main";
 const probe=async(operation,headers,cache)=>{
  try{await gitFetchJson(operation,url,{method:"GET",headers,redirect:"manual",...(cache?{cache:"no-store"}:{})});return {ok:true};}
  catch(error){return {ok:false,...safeGitDiagnostic(error)};}
 };
 const configured=typeof env.GITHUB_PUBLISH_TOKEN==="string"&&env.GITHUB_PUBLISH_TOKEN.length>0;
 const format=githubTokenFormat(env);
 const anonymous=await probe("anonymous-read",githubBaseHeaders(),false);
 const authenticated=format?await probe("authenticated-read",githubHeaders(env),false):{ok:false,githubReason:configured?"token-format":"token-missing"};
 const noStore=authenticated.ok?await probe("authenticated-no-store",githubHeaders(env),true):{ok:false,githubReason:"skipped"};
 return json({revision:PORTAL_REVISION,tokenConfigured:configured,tokenFormatValid:format,anonymous,authenticated,noStore});
}
async function reviewRegistry(env){
 const configured=publicationReady(env);
 if(configured){
  try{return {...await githubDataset(env,"talents"),available:true,enabled:true,warning:""};}
  catch(error){
   const d=safeGitDiagnostic(error);
   const code=[d.githubOperation,d.githubReason,d.githubStatus].filter(Boolean).join(" / ")||"取得エラー";
   try{return {data:await publishedMembers(),sha:"",available:true,enabled:false,warning:"GitHub連携の最新情報を取得できません（"+code+"）。公式HPの表示情報を参考として使用しています。承認・公開は停止しています。"};}
   catch{return {data:[],sha:"",available:false,enabled:false,warning:"GitHub連携と公式HPの情報を取得できません（"+code+"）。申請内容のみ表示します。承認・公開は停止しています。"};}
  }
 }
 try{return {data:await publishedMembers(),sha:"",available:true,enabled:false,warning:""};}
 catch{return {data:[],sha:"",available:false,enabled:false,warning:"公式HPの情報を取得できません。申請内容のみ表示します。"};}
}
const reviewSnapshot=row=>digest(JSON.stringify([row.id,row.account_id,row.base_revision,row.patch_json]));
async function bulkProfileReview(env,request,session,form){
 const db=env.DB,decision=form.get("decision"),note=getText(form,"note",1000),revision=form.get("revision"),selected=form.getAll("selection");
 if(session?.role!=="admin"||env.PORTAL_MAINTENANCE==="true")return json({error:"Forbidden"},403);
 if(!["approve","return"].includes(decision)||note===null||decision==="return"&&!note||form.get("confirm")!=="yes"||selected.length<1||selected.length>(decision==="approve"?2:5)||new Set(selected).size!==selected.length)return json({error:"Invalid batch selection or confirmation"},400);
 const rows=[];
 for(const item of selected){
  const [id,snapshot,...extra]=String(item).split("|");
  if(extra.length||!safeId(id)||!/^[a-f0-9]{64}$/.test(snapshot)||rows.some(x=>x.id===id))return json({error:"Invalid selection"},400);
  const row=await db.prepare("SELECT p.id,p.account_id,p.base_revision,p.patch_json,a.member_id,a.status AS account_status FROM profile_requests p JOIN accounts a ON a.id=p.account_id WHERE p.id=? AND p.status='pending' AND NOT EXISTS(SELECT 1 FROM publication_jobs j WHERE j.request_id=p.id AND j.state='processing')").bind(id).first();
  if(!row||await reviewSnapshot(row)!==snapshot)return json({error:"Selection changed; reload review page"},409);
  if(decision==="approve"&&(row.account_status!=="active"||rows.some(x=>x.member_id===row.member_id)))return json({error:"Approve at most one request per member in a batch"},409);
  rows.push({...row,snapshot});
 }
 let expectedHead="",expectedRevision=revision;
 if(decision==="approve"){
  if(!publicationReady(env)||!shaValid(revision))return json({error:"Publication disabled"},403);
  const head=await gitHead(env),dataset=await githubDataset(env,"talents",head.sha);
  if(dataset.sha!==revision)return json({error:"Public profile changed; reload"},409);
  for(const row of rows){
   const matches=dataset.data.filter(m=>m.id===row.member_id&&m.published===true&&m.isRetired!==true);
   if(matches.length!==1)return json({error:"Member unavailable"},409);
   try{
    const member=matches[0],patch=JSON.parse(row.patch_json),record=publicationRecordPatch(patch);
    if(record){if(await recordRevision(member,record)!==row.base_revision||record.operation==="remove-badge"&&!badgeRemovalEnabled(env))throw Error("Stale record");}
    else{if(!await profilePatchRevisionMatches(member,patch,row.base_revision))throw Error("Stale profile");applyProfilePatch(member,patch,await profileRevisionV4(member)!==row.base_revision&&await profileRevisionV3(member)!==row.base_revision);}
   }catch{return json({error:"Batch contains unavailable or stale review"},409);}
  }
  expectedHead=head.sha;
 }
 const results=[];let stop=false;
 for(const row of rows){
  if(stop){results.push([row.id,"未処理（再確認が必要）"]);continue;}
  try{
   const live=await readSession(db,cookie(request));
   if(live?.id!==session.id||live.role!=="admin"){results.push([row.id,"権限変更により停止"]);stop=true;continue;}
   const f=new URLSearchParams({id:row.id,kind:"profile",decision,note,confirm:"yes",revision:expectedRevision||""});
   const result=await reviewSubmission(env,live,f,{snapshot:row.snapshot,expectedHead});
   if(result.status!==303){results.push([row.id,"処理停止・審査画面で状態確認（"+result.status+"）"]);stop=true;continue;}
   results.push([row.id,decision==="approve"?"承認・公開済み":"差し戻し済み"]);
   if(decision==="approve"){
    const job=await db.prepare("SELECT state,commit_sha FROM publication_jobs WHERE request_id=?").bind(row.id).first();
    if(job?.state!=="published"||!shaValid(job.commit_sha)||(await gitHead(env)).sha!==job.commit_sha){stop=true;continue;}
    expectedHead=job.commit_sha;expectedRevision=(await githubDataset(env,"talents",expectedHead)).sha;
   }
  }catch{if(!results.some(x=>x[0]===row.id))results.push([row.id,"結果未確認・再実行前に照合"]);stop=true;}
 }
 return page("reviews","",200,adminBack+'<h2>一括審査結果</h2><p>申請ごとに確定します。途中停止時に既に完了した操作は取り消されません。再実行前に審査・公開履歴を確認してください。</p>'+results.map(([id,status])=>'<article><p>申請ID：'+esc(id)+'</p><strong>'+esc(status)+'</strong></article>').join("")+'<p><a href="/admin/reviews">審査一覧へ戻る</a></p>',session.role);
}
async function reviewPage(env){
 const db=env.DB;
 const [profiles,avatars,jobs,members]=await Promise.all([
 db.prepare("SELECT p.id,p.account_id,p.base_revision,p.patch_json,p.updated_at,a.member_id,a.status AS account_status,(SELECT j.state FROM publication_jobs j WHERE j.request_id=p.id) AS publication_state FROM profile_requests p JOIN accounts a ON a.id=p.account_id WHERE p.status='pending' ORDER BY p.created_at LIMIT 100").all(),
 db.prepare("SELECT p.id,p.slot,p.account_id,p.created_at,a.member_id,a.status AS account_status,(SELECT j.state FROM publication_jobs j WHERE j.request_id=p.id) AS publication_state FROM avatar_requests p JOIN accounts a ON a.id=p.account_id ORDER BY p.created_at LIMIT 100").all(),
 db.prepare("SELECT request_id,kind,account_id,state,commit_sha,note,updated_at FROM publication_jobs ORDER BY (state='processing') DESC,updated_at DESC LIMIT 100").all(),
 reviewRegistry(env)
 ]);
 const enabled=members.enabled;
 const member=id=>members.data.find(m=>m.id===id&&m.published===true);
 const registryNotice=members.warning?'<p class="portal-status is-error" role="alert">'+esc(members.warning)+'</p><p><a href="/admin/github-diagnostic">GitHub接続診断（読み取り専用）</a></p>':"";
 const form=(row,kind,revisionMatches=true)=>{
 if(env.PORTAL_MAINTENANCE==="true")return '<p>保守モード中は承認・差し戻しを停止しています。</p>';
 const busy=row.publication_state==="processing";
 if(busy)return '<p>公開処理中または結果確認待ちです。</p>';
 return '<form method="post" action="/admin/review">'+hInput("id",row.id)+hInput("kind",kind)+hInput("revision",members.sha)+textField("note","運営コメント（差し戻し時は必須）",1000)+(enabled&&revisionMatches&&row.account_status==="active"&&member(row.member_id)?'<label><input type="checkbox" name="confirm" value="yes">内容・権利・公開範囲を確認しました</label><button name="decision" value="approve">承認して公式サイトに公開</button><p></p>':"")+'<button name="decision" value="return">差し戻す</button></form>';
 };
 let batchEligible=0,batchApprovable=0;
 const p=(await Promise.all(profiles.results.map(async row=>{
 const m=member(row.member_id),patch=JSON.parse(row.patch_json);
 const record=publicationRecordPatch(patch);
 const changes=record?recordPatchDetail(record):profileHistoryFields.filter(([k])=>Object.hasOwn(patch,k)).map(([k,label])=>'<p><strong>'+esc(label)+'</strong></p><small>現在</small><pre>'+esc(m?profilePatchText(k,Object.hasOwn(profileValues(m),k)?profileValues(m)[k]:m[k]):"（現在の情報を取得できません）")+'</pre><small>申請内容</small><pre>'+esc(profilePatchText(k,patch[k]))+'</pre>').join("")+(Object.hasOwn(patch,"links")?'<h3>公式リンク</h3><small>現在</small>'+(m?profileLinksDetail(profileLinkBase(m)):'<p>現在の情報を取得できません。</p>')+'<small>申請内容</small>'+profileLinksDetail(patch.links):"")+(Object.hasOwn(patch,"lookbook")?'<h3>LOOKBOOK（衣装情報）</h3><small>現在</small>'+(m?lookbookDetail(lookbookBaseV2(m)):'<p>現在の情報を取得できません。</p>')+'<small>申請内容</small>'+lookbookDetail(patch.lookbook?.entries):"")+(Object.hasOwn(patch,"workChange")?workPatchDetail(m,patch.workChange,true):"");
 let revisionMatches=false;
 try{revisionMatches=m?(record?await recordRevision(m,record)===row.base_revision:await profilePatchRevisionMatches(m,patch,row.base_revision)):false;}catch{}
 if(record?.operation==="remove-badge"&&!badgeRemovalEnabled(env))revisionMatches=false;
 if(row.publication_state!=="processing"){batchEligible++;if(enabled&&revisionMatches&&row.account_status==="active"&&m)batchApprovable++;}
 const batchChoice=env.PORTAL_MAINTENANCE!=="true"&&row.publication_state!=="processing"?'<label><input type="checkbox" name="selection" form="bulk-profile-review" value="'+esc(row.id+"|"+await reviewSnapshot(row))+'">一括審査対象に選択</label>':"";
 return '<article><h3>'+esc(m?.name||row.member_id)+'</h3>'+batchChoice+'<details open><summary>変更差分</summary>'+changes+'</details><p><a href="/admin/review-preview?id='+encodeURIComponent(row.id)+'">非公開プレビュー</a></p>'+(!revisionMatches?'<p role="status">申請時の公開内容との整合性を確認できません。承認前に再申請または最新情報の確認が必要です。</p>':"")+form(row,"profile",revisionMatches)+'</article>';
 }))).join("");
 const a=avatars.results.map(row=>'<article><h3>'+esc(member(row.member_id)?.name||row.member_id)+' / '+esc(AVATAR_SLOTS.find(([k])=>k===row.slot)?.[1]||row.slot)+'</h3><img class="avatar-preview" src="/admin/review-image?id='+encodeURIComponent(row.id)+'" alt="審査対象画像">'+form(row,"avatar")+'</article>').join("");
 const history=jobs.results.map(j=>'<article><strong>'+esc(j.kind)+' / '+esc(j.state)+'</strong><p>'+esc(j.request_id)+'</p><small>'+esc(displayJst(j.updated_at))+'</small>'+(j.commit_sha?'<p>Git commit: '+esc(j.commit_sha)+'</p>':"")+(j.note?'<pre>'+esc(j.note)+'</pre>':"")+(j.state==="processing"&&j.commit_sha&&(enabled||reconciliationReady(env))?'<form method="post" action="/admin/reconcile">'+hInput("id",j.request_id)+'<button>GitHubの反映結果を確認</button></form>':"")+'</article>').join("");
 const bulk=env.PORTAL_MAINTENANCE==="true"||!batchEligible?"":'<details><summary>プロフィール一括審査</summary><p>各申請の変更差分・権利を個別確認し、対象を選択してください。1回の承認は異なるメンバーの2件まで、差し戻しは5件まで。画像・他の申請種別は個別処理です。</p><form id="bulk-profile-review" method="post" action="/admin/review-bulk">'+hInput("revision",members.sha)+textField("note","共通運営コメント（差し戻し必須）",1000)+'<label><input type="checkbox" name="confirm" value="yes" required> 選択した全申請の内容・権利・公開範囲を確認しました</label>'+(batchApprovable?'<button name="decision" value="approve">選択分を順次承認・公開</button>':"")+'<button name="decision" value="return">選択分を差し戻す</button></form></details>';
 return page("reviews","",200,adminBack+registryNotice+bulk+'<p class="portal-notice">'+(enabled?"承認すると公開GitHubへ反映します。":env.PORTAL_MAINTENANCE==="true"?"保守モード：新規公開・差し戻しは停止中です。照合のみ実施できます。":"公開処理は停止中です。差し戻しのみ可能です。")+'</p><h2>プロフィール変更申請</h2>'+(p||"<p>審査待ちはありません。</p>")+'<h2>画像提出</h2>'+(a||"<p>審査待ちはありません。</p>")+(mediaIntakeEnabled(env)?'<p><a href="/admin/media-center">MEDIA CENTER</a> / <a href="/admin/media">プロフィール画像審査</a> / <a href="/admin/cms-media">CMS画像管理</a></p>':'')+'<h2 id="ox-review-history">公開・審査履歴（最新100件）</h2>'+(history||"<p>履歴はありません。</p>"));
}
async function adminReviewImage(db,id){
 if(!safeId(id))return json({error:"Not found"},404);
 const row=await db.prepare("SELECT mime,image_data FROM avatar_requests WHERE id=?").bind(id).first();
 if(!row)return json({error:"Not found"},404);
 const data=new Uint8Array(row.image_data);
 if(imageMime(data)!==row.mime)return json({error:"Invalid image"},415);
 return new Response(data,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Cross-Origin-Resource-Policy":"same-origin","Referrer-Policy":"no-referrer"}});
}
async function reviewSubmission(env,session,form,batch=null){
 const db=env.DB,id=form.get("id"),kind=form.get("kind"),decision=form.get("decision"),note=getText(form,"note",1000);
 if(!safeId(id)||!["profile","avatar"].includes(kind)||!["approve","return"].includes(decision)||note===null||(decision==="return"&&!note))return json({error:"Invalid review"},400);
 const select=kind==="profile"?"SELECT p.*,a.member_id,a.status AS account_status FROM profile_requests p JOIN accounts a ON a.id=p.account_id WHERE p.id=? AND p.status='pending'":"SELECT p.*,a.member_id,a.status AS account_status FROM avatar_requests p JOIN accounts a ON a.id=p.account_id WHERE p.id=?";
 const row=await db.prepare(select).bind(id).first();if(!row)return json({error:"Submission unavailable"},404);
 if(batch&&(kind!=="profile"||await reviewSnapshot(row)!==batch.snapshot))return json({error:"Selected request changed"},409);
 // Lock acquisition and source existence are a single SQLite statement.
 const source=kind==="profile"?"profile_requests p WHERE p.id=? AND p.account_id=? AND p.status='pending'":"avatar_requests p WHERE p.id=? AND p.account_id=?";
 if(decision==="approve"&&(!publicationReady(env)||!shaValid(form.get("revision"))||form.get("confirm")!=="yes"||row.account_status!=="active"))return json({error:"Publication disabled or confirmation required"},403);
 const lock=await db.prepare("INSERT INTO publication_jobs(request_id,kind,account_id,actor_id,state,note) SELECT ?,?,?,?,'processing',? WHERE EXISTS(SELECT 1 FROM "+source+(batch?" AND p.base_revision=? AND p.patch_json=?":"")+") AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='active' AND role='admin') ON CONFLICT(request_id) DO UPDATE SET state='processing',actor_id=excluded.actor_id,note=excluded.note,commit_sha=NULL,updated_at=CURRENT_TIMESTAMP WHERE publication_jobs.state='failed' RETURNING 1 AS affected").bind(id,kind,row.account_id,session.id,note,id,row.account_id,...(batch?[row.base_revision,row.patch_json]:[]),session.id).all();
 if(!oneAffected(lock))return json({error:"Review already in progress"},409);
 if(decision==="return"){
 const stmt=kind==="profile"?db.prepare("UPDATE profile_requests SET status='returned',review_note=?,reviewed_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND account_id=? AND status='pending'").bind(note,session.id,id,row.account_id):db.prepare("DELETE FROM avatar_requests WHERE id=? AND account_id=?").bind(id,row.account_id);
 await db.batch([stmt,db.prepare("UPDATE publication_jobs SET state='returned',updated_at=CURRENT_TIMESTAMP WHERE request_id=? AND state='processing'").bind(id)]);
 return redirect("/admin/reviews");
 }
 let commitSha="",refAttempted=false;
 try{
 const head=await gitHead(env),dataset=await githubDataset(env,"talents",head.sha);
 if(dataset.sha!==form.get("revision")||batch&&head.sha!==batch.expectedHead)throw Error("Public profile changed");
 const matches=dataset.data.filter(m=>m.id===row.member_id&&m.published===true);
 if(matches.length!==1)throw Error("Member unavailable");
 const member=matches[0];let updated={...member},image=null;
 if(kind==="profile"){
 const patch=JSON.parse(row.patch_json);
 if(!patch||typeof patch!=="object"||Array.isArray(patch)||!Object.keys(patch).length)throw Error("Invalid patch");
 const record=publicationRecordPatch(patch);
 if(record){
 if(await recordRevision(member,record)!==row.base_revision)throw Error("Published records changed");
 const {key,rows,removeIndex}=recordPublicationBase(member,record);
 if(record.operation==="remove-badge"){
 if(!badgeRemovalEnabled(env))throw Error("Badge removal disabled");
 const claim=await db.prepare("SELECT c.id FROM achievement_badge_claims c JOIN achievement_badge_master m ON m.id=c.master_id WHERE c.id=? AND c.account_id=? AND c.state='awarded' AND c.awarded_date=? AND '【記念バッジ】'||m.title=?").bind(record.claimId,row.account_id,record.date,record.title).first();
 if(!claim)throw Error("Badge ownership changed");
 updated[key]=rows.filter((_,i)=>i!==removeIndex);
 }else updated[key]=[...rows,record.kind==="activity"?{date:record.date,title:record.title,description:record.description}:{date:record.date,title:record.title}];
 }else{
 if(!await profilePatchRevisionMatches(member,patch,row.base_revision))throw Error("Profile base changed");
 updated=applyProfilePatch(member,patch,await profileRevisionV4(member)!==row.base_revision&&await profileRevisionV3(member)!==row.base_revision);
 }
 }else{
 const bytes=new Uint8Array(row.image_data),mime=imageMime(bytes),ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[mime];
 if(!ext||mime!==row.mime||bytes.length>524288||!avatarSlot(row.slot)||!/^[A-Za-z0-9_-]{1,100}$/.test(row.member_id))throw Error("Invalid image");
 const path="assets/images/talents/"+row.member_id+"-portal-"+id+"."+ext;
 image={path,bytes};
 if(row.slot==="icon")updated.iconImage=path;
 else{
 const index=Number(row.slot.slice(-1))-1;
 const gallery=Array.isArray(member.avatarImages)&&member.avatarImages.length?[...member.avatarImages]:member.avatarImage?[member.avatarImage]:[];
 if(index>gallery.length)throw Error("Publish earlier avatar slots first");
 gallery[index]=path;updated.avatarImages=gallery;updated.avatarImage=gallery[0]||"";
 }
 }
 const data=dataset.data.map(m=>m===member?updated:m);
 const active=await db.prepare("SELECT id FROM accounts WHERE id=? AND status='active' AND role='member'").bind(row.account_id).first();
 if(!active)throw Error("Member inactive");
 const sha=await buildPublicationCommit(env,head,data,image,updated);
 const saved=await db.prepare("UPDATE publication_jobs SET commit_sha=?,updated_at=CURRENT_TIMESTAMP WHERE request_id=? AND state='processing' AND commit_sha IS NULL RETURNING 1 AS affected").bind(sha,id).all();
 if(!oneAffected(saved))throw Error("Job changed");
 commitSha=sha;
 // Non-forced update rejects concurrent changes to main.
 const current=await gitHead(env);if(current.sha!==head.sha)throw Error("Branch head changed before publish");
 const stillActive=await db.prepare("SELECT id FROM accounts WHERE id=? AND status='active' AND role='member'").bind(row.account_id).first();
 const actor=await db.prepare("SELECT id FROM accounts WHERE id=? AND status='active' AND role='admin'").bind(session.id).first();
 if(!stillActive||!actor)throw Error("Account inactive before publish");
 refAttempted=true;
 const ref=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:commitSha,force:false});
 if(ref.object?.sha!==commitSha)throw Error("Unconfirmed ref update");
 await finishPublication(db,{kind,request_id:id,account_id:row.account_id,actor_id:session.id,note,commit_sha:commitSha});
 return redirect("/admin/reviews");
 }catch(error){
 if(!refAttempted)await db.prepare("UPDATE publication_jobs SET state='failed',commit_sha=NULL,updated_at=CURRENT_TIMESTAMP WHERE request_id=? AND state='processing' AND (commit_sha IS NULL OR commit_sha=?)").bind(id,commitSha).run();
 return json({error:refAttempted?"Publication result unconfirmed; reconcile in review console":"Publication stopped before ref update; review current data before retry"},409);
 }
}
async function reconcilePublication(env,form){
 if((!publicationReady(env)&&!reconciliationReady(env))||!safeId(form.get("id")))return json({error:"Invalid reconciliation"},400);
 const job=await env.DB.prepare("SELECT * FROM publication_jobs WHERE request_id=? AND state='processing'").bind(form.get("id")).first();
 if(!job||!shaValid(job.commit_sha))return json({error:"No reconcilable commit"},409);
 const comparison=await gitCall(env,"/compare/"+job.commit_sha+"...main");
 if(comparison.behind_by!==0||!["ahead","identical"].includes(comparison.status)||comparison.merge_base_commit?.sha!==job.commit_sha)return json({error:"Commit not confirmed on main; keep locked for investigation"},409);
 await finishPublication(env.DB,job);return redirect("/admin/reviews");
}
async function accountPage(env,session,message="",status=200){
 const a=await env.DB.prepare("SELECT email,password_hash FROM accounts WHERE id=? AND status='active'").bind(session.id).first();
 if(!a)return redirect("/");
 const mailLink=((mailSetupEnabled(env)&&session.role==="member"&&a.email.toLowerCase().endsWith("@poppoo.jp"))||await mailScopedSession(env,session))?'<p><a href="/account/mail">POPPŌ MAIL 転送先設定</a></p>':"";
 const integration=accountLinkAuthEnabled(env)&&productionReady(env)?'<p><a href="/account/integration">アカウント統合・モード切替</a></p>':"";
 const secondary=a.password_hash==="linked-secondary-disabled-v1";
 const legacy=String(a.password_hash).startsWith("pbkdf2-sha256$")||String(a.password_hash).startsWith("pbkdf2-sha256-hmac-v1$100000$")&&configuredIterations(env)===STRONG_ITERATIONS;
 return page("account",message,status,(session.role==="admin"?adminBack:memberBack)+'<p>登録メールアドレス：'+esc(a.email)+'</p>'+integration+mailLink+(session.role==='member'&&personalDiscordConfigured(env)?'<p><a href="/account/discord">個人Discord通知設定</a></p>':'')+(legacy?'<p class="portal-notice">旧方式のパスワードです。新方式へ変更してください。</p>':"")+(secondary?'<p>統合ログインのパスワード変更は管理者モードで行ってください。</p>':!pepperReady(env)?'<p>新方式の設定が完了していません。</p>':'<form method="post" action="/account/password"><label>現在のパスワード<input type="password" name="current" autocomplete="current-password" required maxlength="1024"></label><label>新しいパスワード（20文字以上、長いランダムな文字列を推奨）<input type="password" name="password" autocomplete="new-password" required minlength="20" maxlength="1024"></label><label>再入力<input type="password" name="confirm" autocomplete="new-password" required minlength="20" maxlength="1024"></label><button>変更して全端末からログアウト</button></form>'),session.role);
}
async function changePassword(env,session,form){
 const db=env.DB,old=form.get("current"),password=form.get("password");
 if(await db.prepare("SELECT 1 FROM accounts WHERE id=? AND password_hash=\'linked-secondary-disabled-v1\'").bind(session.id).first())return json({error:"Use canonical account settings"},403);
 if(!pepperReady(env)||!kdfConfigValid(env))return json({error:"Password setup unavailable"},503);
 if(!passwordValid(password)||password!==form.get("confirm")||password===old||typeof old!=="string"||encoder.encode(old).length>1024)return accountPage(env,session,"入力内容を確認してください。",400);
 if(!await limit(db,"password-change:"+session.id,5))return json({error:"Too many attempts"},429);
 const a=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND status='active'").bind(session.id).first();
 if(!a||!await verifyPassword(old,a.password_hash,env))return accountPage(env,session,"現在のパスワードを確認してください。",401);
 const hash=await hashPassword(password,env);
 const results=await db.batch([db.prepare("UPDATE accounts SET password_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active' AND password_hash=? RETURNING 1 AS affected").bind(hash,session.id,a.password_hash),db.prepare("DELETE FROM sessions WHERE account_id=? AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND password_hash=?)").bind(session.id,session.id,hash)]);
 if(!oneAffected(results[0]))return json({error:"Account changed; sign in again"},409);
 return redirect("/",clearSessionCookie());
}
async function resetMemberAccount(env,session,form){
 if(!memberModeEnabled(env)||!pepperReady(env)||!kdfConfigValid(env)||form.get("confirm")!=="yes"||!safeId(form.get("id")))return json({error:"Reset unavailable"},403);
 const db=env.DB,id=form.get("id"),token=randomToken(),hash=await digest(token);
 const mailSchema=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mail_member_routes'").first();
 const mail=mailSchema?await import("./mail-lifecycle.mjs"):null;
 const mailGuard=mail?await mail.mailTransitionGuard(db,"accounts.member_id"):"";
 if(!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='member' AND status IN ('active','suspended') AND NOT EXISTS(SELECT 1 FROM publication_jobs WHERE account_id=accounts.id AND state='processing') AND NOT EXISTS(SELECT 1 FROM collab_publication_jobs WHERE account_id=accounts.id AND state='processing') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')").bind(id,session.id).first())return json({error:"Reset unavailable"},409);
 try{if(mail)await mail.stopBeforeAccountTransition(env,id);}catch{return json({error:"Mail stop requires review; account status unchanged"},409);}
 // Insert a fresh unique token only if the reset is eligible, then use it as the batch guard.
 const result=await db.batch([
 db.prepare("INSERT INTO activation_tokens(token_hash,account_id,expires_at) SELECT ?,id,? FROM accounts WHERE id=? AND role='member' AND status IN ('active','suspended') AND NOT EXISTS(SELECT 1 FROM publication_jobs WHERE account_id=accounts.id AND state='processing') AND NOT EXISTS(SELECT 1 FROM collab_publication_jobs WHERE account_id=accounts.id AND state='processing') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')"+mailGuard+" RETURNING 1 AS affected").bind(hash,now()+86400,id,session.id),
 db.prepare("UPDATE accounts SET status='invited',password_hash=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND role='member' AND status IN ('active','suspended') AND EXISTS(SELECT 1 FROM activation_tokens WHERE token_hash=? AND account_id=accounts.id) RETURNING 1 AS affected").bind(id,hash),
 db.prepare("DELETE FROM sessions WHERE account_id=? AND EXISTS(SELECT 1 FROM activation_tokens WHERE token_hash=? AND account_id=?)").bind(id,hash,id),
 db.prepare("DELETE FROM activation_tokens WHERE account_id=? AND token_hash<>? AND EXISTS(SELECT 1 FROM activation_tokens WHERE token_hash=? AND account_id=?)").bind(id,hash,hash,id)
 ]);
 if(!oneAffected(result[0])||!oneAffected(result[1]))return json({error:"Reset unavailable; refresh account list"},409);
 return adminPage(db,"再設定用コードを発行しました。本人にのみ安全に渡してください。",200,true,token,false,env.POPPOO_MAIL_LOGIN_ENABLED==="true");
}
async function portalHealth(env){
 const db=env.DB;
 const tables=["accounts","sessions","activation_tokens","profile_requests","audit_log","login_limits","avatar_requests","member_activity","portal_notices","notice_reads","member_applications","publication_jobs","collab_publication_jobs","review_notifications","direct_messages","message_notifications","operations_tasks","administrator_authority","account_deletions","participation_events","event_notification_ids","event_masters","event_master_jobs","event_master_images","cms_event_sessions"];
 const triggers=["audit_account_create","audit_account_status","audit_password_change","audit_profile_submit","audit_profile_status","audit_notice_create","audit_notice_status","audit_application_create","audit_application_status","audit_publication_start","audit_publication_status","audit_collab_start","audit_collab_status","collab_finish_application","notify_profile_insert","notify_profile_submit","notify_avatar_insert","notify_avatar_replace","notify_application_insert","audit_direct_message","notify_direct_message","audit_task_create","audit_task_update","admin_authority_bootstrap","admin_last_system_status","admin_last_system_level","admin_last_system_delete","account_delete_execute","account_delete_audit","account_archive_no_update","account_archive_no_delete","account_deleted_no_reinsert","account_deletion_no_update","account_deletion_no_delete","audit_event_insert","audit_event_update","notify_event_insert","notify_event_update","guard_event_account_status","guard_event_account_delete","audit_event_master_insert","guard_event_master_update","guard_event_master_delete","audit_event_master_update","guard_event_participant_insert","sync_event_master_participants","guard_event_unlinked_insert","guard_event_unlinked_update","guard_master_job_insert","guard_master_job_update","guard_master_job_delete","finish_master_job","lock_master_job_participant_insert","lock_master_job_participant_update","lock_master_job_account","lock_master_job_new_key","guard_master_image_insert","guard_master_image_update","guard_master_image_delete","audit_master_image_insert","audit_master_image_update"];
 const found=(await db.prepare("SELECT name,type FROM sqlite_master WHERE type IN ('table','trigger','view')").all()).results;
 const managementSchemaReady=["management_staff","management_assignments","management_history","management_contact_records","management_contact_reads","management_goal_shares","management_supervisors"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&["management_active_staff","management_active_assignments","management_system_actors","management_shared_goals","management_assignment_actors"].every(n=>found.some(x=>x.name===n&&x.type==="view"))&&["management_staff_insert_guard","management_staff_update_guard","management_assignment_insert_guard","management_assignment_update_guard","management_account_inactive","management_staff_no_delete","management_staff_history_insert","management_staff_history_update","management_assignment_no_delete","management_assignment_history_insert","management_assignment_history_update","management_history_no_update","management_history_no_delete","management_contact_insert_guard","management_contact_no_update","management_contact_no_delete","management_contact_read_guard","management_contact_read_no_update","management_contact_read_no_delete","management_goal_share_insert_guard","management_goal_share_update_guard","management_goal_archive_unshare","management_supervisor_insert_guard","management_supervisor_update_guard","management_supervisor_no_delete","management_supervisor_history_insert","management_supervisor_history_update","management_supervisor_level_change","management_supervisor_authority_removed"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const organizationSchemaReady=["organization_departments","organization_positions","organization_staff","organization_appointments","organization_history"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&["organization_active_staff","organization_active_appointments"].every(n=>found.some(x=>x.name===n&&x.type==="view"))&&["organization_departments_insert_guard","organization_departments_update_guard","organization_departments_no_delete","organization_departments_history_insert","organization_departments_history_update","organization_positions_insert_guard","organization_positions_update_guard","organization_positions_no_delete","organization_positions_history_insert","organization_positions_history_update","organization_staff_insert_guard","organization_staff_update_guard","organization_staff_no_delete","organization_staff_history_insert","organization_staff_history_update","organization_appointments_insert_guard","organization_appointments_update_guard","organization_appointments_no_delete","organization_appointments_history_insert","organization_appointments_history_update","organization_history_no_update","organization_history_no_delete"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const accountLinkAuthSchemaReady=["account_links","account_link_lifecycle","account_link_session_grants"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&found.some(x=>x.name==="account_links_active"&&x.type==="view")&&["account_links_insert_guard","account_links_activate","account_links_block","account_link_secondary_credential_guard","account_link_secondary_invite_guard","account_link_session_insert_guard","account_link_security_change","account_link_grant_insert_guard","account_link_archive_guard","account_link_account_delete_guard","account_link_no_self_assignment_insert","account_link_no_self_assignment_update","account_link_staff_insert_guard","account_link_staff_update_guard","account_link_duplicate_request_guard"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const accountLinkSchemaReady=["account_link_requests","account_link_history"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&found.some(x=>x.name==="account_link_pending"&&x.type==="view")&&["account_link_request_insert_guard","account_link_request_update_guard","account_link_request_no_delete","account_link_request_history_insert","account_link_request_history_update","account_link_history_no_update","account_link_history_no_delete","account_link_account_change","account_link_account_removed","account_link_authority_change","account_link_authority_removed"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const recoveryTables=["account_link_recovery_issues","account_link_releases"];
 const recoveryTriggers=["account_links_no_delete","account_link_recovery_issue_guard","account_link_recovery_issue","account_link_recovery_issue_update","account_link_recovery_issue_no_delete","account_link_recovery_account_change","account_link_recovery_authority_change","account_link_recovery_authority_removed","account_link_release_guard","account_link_release","account_link_release_no_update","account_link_release_no_delete"];
 const recoverySchemaReady=recoveryTables.every(name=>found.some(x=>x.name===name&&x.type==="table"))&&recoveryTriggers.every(name=>found.some(x=>x.name===name&&x.type==="trigger"))&&found.some(x=>x.name==="account_link_redeemable_codes"&&x.type==="view");
 const workSchemaReady=["department_work_permissions","department_work_items","department_work_notes"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&found.some(x=>x.name==="department_work_access"&&x.type==="view")&&["department_permission_create","department_permission_update","department_permission_no_delete","department_permission_audit_create","department_permission_audit_update","department_work_create","department_work_update","department_work_no_delete","department_work_audit_create","department_work_audit_update","department_work_note_create","department_work_note_no_update","department_work_note_no_delete"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const meetingSchemaReady=["staff_meeting_permissions","staff_meeting_records"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&found.some(x=>x.name==="staff_meeting_access"&&x.type==="view")&&["staff_meeting_permission_create","staff_meeting_permission_update","staff_meeting_permission_no_delete","staff_meeting_permission_audit_create","staff_meeting_permission_audit_update","staff_meeting_record_create","staff_meeting_record_no_update","staff_meeting_record_no_delete","staff_meeting_record_audit"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const requestSchemaReady=["staff_request_permissions","staff_department_requests","account_links"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&found.some(x=>x.name==="staff_request_access"&&x.type==="view")&&["staff_request_permission_create","staff_request_permission_update","staff_request_permission_no_delete","staff_request_permission_audit_create","staff_request_permission_audit_update","staff_request_create","staff_request_update","staff_request_no_delete","staff_request_audit_create","staff_request_audit_update"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const staffResourceSchemaReady=["staff_resource_permissions","staff_resources"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&found.some(x=>x.name==="staff_resource_access"&&x.type==="view")&&["staff_resource_permission_create","staff_resource_permission_update","staff_resource_permission_no_delete","staff_resource_permission_audit_create","staff_resource_permission_audit_update","staff_resource_create","staff_resource_update","staff_resource_no_delete","staff_resource_audit_create","staff_resource_audit_update"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const meetingOutcomeSchemaReady=found.some(x=>x.name==="management_meeting_outcomes"&&x.type==="table")&&["management_meeting_outcome_create","management_meeting_outcome_no_update","management_meeting_outcome_no_delete","management_meeting_outcome_audit"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const followupSchemaReady=["management_review_cycles","management_cases"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&["management_cycle_create","management_cycle_update","management_cycle_no_delete","management_case_create","management_case_update","management_case_no_delete","management_case_audit_create","management_case_audit_update"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const scheduledProjectSchemaReady=await scheduledProjectSchema(db),scheduledNewsSchemaReady=await scheduledNewsSchema(db);
 const auditDiffSchemaReady=found.filter(x=>x.type==="trigger"&&/^audit_diff_(account_status|admin_level|profile_state|application_state|project_state|project_visibility|project_reservation|news_reservation|personal_notifications)$/.test(x.name)).length===9;
 const officialProjectPublicationSchemaReady=found.some(x=>x.name==="official_project_publications"&&x.type==="table")&&found.some(x=>x.name==="official_project_publication_guard"&&x.type==="trigger");
 const officialProjectSchemaReady=["official_projects","official_project_entries"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&["official_project_create","official_project_update","official_project_no_delete","official_project_entry_create","official_project_entry_update","official_project_entry_no_delete","official_project_audit_create","official_project_audit_update","official_project_entry_audit_create","official_project_entry_audit_update"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const reflectionSchemaReady=found.some(x=>x.name==="member_monthly_reflections"&&x.type==="table")&&["member_reflection_create","member_reflection_update"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const staffNoticeSchemaReady=["staff_notices","staff_notice_recipients"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&found.some(x=>x.name==="staff_notice_current_access"&&x.type==="view")&&["staff_notice_create","staff_notice_snapshot","staff_notice_update","staff_notice_audit_update","staff_notice_no_delete","staff_notice_recipient_create","staff_notice_recipient_ack","staff_notice_recipient_no_delete"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const extendedReminderSchemaReady=found.some(x=>x.name==="member_discord_preferences"&&x.type==="table")&&await db.prepare("PRAGMA table_info(member_discord_preferences)").all().then(r=>extendedReminderFlags.every(k=>r.results.some(c=>c.name===k))).catch(()=>false);
 const lifecycleSchemaReady=["member_onboarding_items","member_lifecycle_history","member_offboarding_checks"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&["member_onboarding_assigned","member_onboarding_acknowledged","member_lifecycle_recorded","member_offboarding_checked"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const projectOperationsSchemaReady=found.some(x=>x.name==="official_project_items"&&x.type==="table")&&["official_project_item_added","official_project_item_changed"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const supportDeskSchemaReady=found.some(x=>x.name==="support_desk_routes"&&x.type==="table")&&["support_desk_route_insert","support_desk_route_update","support_desk_route_added","support_desk_route_changed"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const supportDelegationSchemaReady=found.some(x=>x.name==="support_desk_delegations"&&x.type==="table")&&["support_desk_eligible","support_desk_delegate_access"].every(n=>found.some(x=>x.name===n&&x.type==="view"))&&["support_desk_delegate_insert","support_desk_delegate_update","support_desk_delegate_added","support_desk_delegate_changed","support_desk_delegate_reply_audit"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const partnershipSchemaReady=["partnership_directory","partnership_case_links"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&["partnership_directory_insert","partnership_directory_update","partnership_directory_added","partnership_directory_changed","partnership_link_insert","partnership_link_update","partnership_link_added","partnership_link_changed"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const creativeAssetsSchemaReady=found.some(x=>x.name==="creative_asset_versions"&&x.type==="table")&&found.some(x=>x.name==="creative_asset_version_published"&&x.type==="trigger");
 const memberVoiceSchemaReady=["member_voice_proposals","member_voice_history"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&["member_voice_create","member_voice_change","member_voice_added","member_voice_changed","member_voice_history_immutable"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const achievementBadgeSchemaReady=["achievement_badge_master","achievement_badge_claims"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&found.some(x=>x.name==="achievement_badge_evidence"&&x.type==="view")&&["achievement_master_insert","achievement_master_update","achievement_claim_insert","achievement_claim_update","achievement_master_added","achievement_master_changed","achievement_claim_added","achievement_claim_changed"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const incidentSchemaReady=["system_incidents","system_incident_history"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&["system_incident_insert","system_incident_update","system_incident_added","system_incident_changed","system_incident_no_delete","system_incident_history_no_update","system_incident_history_no_delete"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const configHistorySchemaReady=found.some(x=>x.name==="system_config_snapshots"&&x.type==="table")&&["system_config_snapshot_insert","system_config_snapshot_added","system_config_snapshot_no_update","system_config_snapshot_no_delete"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const handoverSchemaReady=found.some(x=>x.name==="management_handover_items"&&x.type==="table")&&["management_handover_create","management_handover_update","management_handover_added","management_handover_changed"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const recurringSchemaReady=["operations_recurring_templates","operations_recurring_occurrences"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&["operations_recurring_template_insert","operations_recurring_template_update","operations_recurring_template_added","operations_recurring_template_changed","operations_recurring_occurrence_insert","operations_recurring_occurrence_added","operations_recurring_occurrence_no_update","operations_recurring_occurrence_no_delete"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const hierarchySchemaReady=["organization_department_hierarchy","organization_hierarchy_history"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&["organization_hierarchy_insert","organization_hierarchy_update","organization_hierarchy_added","organization_hierarchy_changed","organization_hierarchy_no_delete"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const delegationExpirySchemaReady=found.some(x=>x.name==="support_desk_delegation_history"&&x.type==="table")&&["support_desk_expiry_insert","support_desk_expiry_update","support_desk_expiry_added","support_desk_expiry_changed"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const monthlyPlanSchemaReady=["member_monthly_plans","member_plan_shares"].every(n=>found.some(x=>x.name===n&&x.type==="table"))&&found.some(x=>x.name==="member_plan_current_shares"&&x.type==="view")&&["member_plan_insert","member_plan_update","member_plan_share_insert","member_plan_share_update"].every(n=>found.some(x=>x.name===n&&x.type==="trigger"));
 const revocationSchemaReady=!badgeRevocationEnabled(env)||await badgeRevocationSchema(db);
 const schemaReady=(!retentionEnabled(env)||await retentionSchema(db))&&(!badgeImagesEnabled(env)||await badgeImageSchema(db))&&revocationSchemaReady&&(!monthlyPlanEnabled(env)||monthlyPlanSchemaReady)&&(!delegationExpiryEnabled(env)||delegationExpirySchemaReady)&&(!organizationAdvanceEnabled(env)||hierarchySchemaReady)&&(!recurringOperationsEnabled(env)||recurringSchemaReady)&&(!handoverEnabled(env)||handoverSchemaReady)&&(!configHistoryEnabled(env)||configHistorySchemaReady)&&(!incidentCenterEnabled(env)||incidentSchemaReady)&&(!achievementBadgesEnabled(env)||achievementBadgeSchemaReady)&&(!memberVoiceEnabled(env)||memberVoiceSchemaReady)&&(!creativeAssetsEnabled(env)||creativeAssetsSchemaReady)&&(!partnershipCenterEnabled(env)||partnershipSchemaReady)&&(!supportDelegationEnabled(env)||supportDelegationSchemaReady)&&(!supportDeskEnabled(env)||supportDeskSchemaReady)&&(!projectOperationsEnabled(env)||projectOperationsSchemaReady)&&(!lifecycleEnabled(env)||lifecycleSchemaReady)&&(!extendedRemindersEnabled(env)||extendedReminderSchemaReady)&&(!staffNoticesEnabled(env)||staffNoticeSchemaReady)&&(!reflectionsEnabled(env)||reflectionSchemaReady)&&(!officialProjectsEnabled(env)||officialProjectSchemaReady)&&(!followupsEnabled(env)||followupSchemaReady)&&(!meetingOutcomesEnabled(env)||meetingOutcomeSchemaReady)&&(!resourcesEnabled(env)||staffResourceSchemaReady)&&(!requestsEnabled(env)||requestSchemaReady)&&(!meetingsEnabled(env)||meetingSchemaReady)&&(!workEnabled(env)||workSchemaReady)&&(!accountRecoveryEnabled(env)||recoverySchemaReady)&&(!accountLinkAuthEnabled(env)||accountLinkAuthSchemaReady)&&(!accountLinkEnabled(env)||accountLinkSchemaReady)&&(!organizationEnabled(env)||organizationSchemaReady)&&(!managementEnabled(env)||managementSchemaReady)&&(!memberSupportEnabled(env)||(["member_support_goals","member_support_event_links","member_support_requests","member_support_request_messages","member_support_resources","member_support_assignments"].every(t=>found.some(x=>x.name===t&&x.type==="table"))&&["member_support_goal_insert_guard","member_support_goal_update_guard","member_support_event_link_insert_guard","member_support_event_link_update_guard","member_support_event_link_category_guard","member_support_request_insert_guard","member_support_request_update_guard","member_support_message_insert_guard","member_support_message_no_update","member_support_resource_insert_guard","member_support_resource_update_guard","member_support_resource_audit_insert","member_support_resource_audit_update","member_support_assignment_insert_guard","member_support_assignment_update_guard","member_support_assignment_audit_insert","member_support_assignment_audit_update"].every(t=>found.some(x=>x.name===t&&x.type==="trigger"))))&&(!(communicationEnabled(env)&&env.PORTAL_COMMUNICATION_SHARED_DISCORD_ENABLED==="true")||found.some(x=>x.name==="communication_shared_deliveries"&&x.type==="table"))&&(!communicationCenterEnabled(env)||(["member_communication_deliveries","member_communication_seen"].every(t=>found.some(x=>x.name===t&&x.type==="table"))&&found.some(x=>x.name==="collab_entry_notification_version"&&x.type==="trigger")))&&(!personalDiscordConfigured(env)||(found.some(x=>x.name==="member_discord_preferences"&&x.type==="table")&&["communication_disable_discord_on_inactive","communication_erase_discord_on_delete"].every(t=>found.some(x=>x.name===t&&x.type==="trigger"))))&&(!collabBoardEnabled(env)||(["communication_collab_posts","communication_collab_entries"].every(t=>found.some(x=>x.name===t&&x.type==="table"))&&["collab_board_entry_guard","collab_board_capacity_guard","collab_board_edit_guard"].every(t=>found.some(x=>x.name===t&&x.type==="trigger"))))&&(!surveyEnabled(env)||(["communication_surveys","communication_survey_answers"].every(t=>found.some(x=>x.name===t&&x.type==="table"))&&["survey_answer_insert_guard","survey_answer_update_guard","survey_create_audit"].every(t=>found.some(x=>x.name===t&&x.type==="trigger"))))&&(!communicationEnabled(env)||(["notice_metadata","targeted_notices","targeted_notice_reads","notice_deletion_requests"].every(t=>found.some(x=>x.name===t&&x.type==="table"))&&["audit_notice_metadata_insert","audit_notice_metadata_update","audit_targeted_notice_update","guard_scheduled_notice_legacy_publish","guard_notice_deletion","execute_notice_deletion","reset_global_notice_reads","reset_targeted_notice_reads"].every(t=>found.some(x=>x.name===t&&x.type==="trigger"))))&&found.some(x=>x.name==="account_deletion_candidates"&&x.type==="view")&&tables.every(t=>found.some(x=>x.name===t&&x.type==="table"))&&triggers.every(t=>found.some(x=>x.name===t&&x.type==="trigger"));
 const tracking=await dbReleaseTrackingStatus(env);
 return {ok:schemaReady,hotfixRevision:"renewal-hotfix23",mxRevision:"member-experience-update-rc1",oxRevision:"operations-experience-update-rc1",dbReleaseGateVersion:1,dbReleaseGateActive:dbReleaseGateActive(env),dbReleaseTrackingVersion:1,dbReleaseTrackingReady:tracking.ready,dbReleaseTrackingClosed:tracking.closed,featureConfigurationValid:true,featureConfigurationMode:env.PORTAL_FEATURE_FLAGS===undefined?"legacy":"grouped",stage:productionReady(env)?"production":"release-validation",authenticationEnabled:true,revision:PORTAL_REVISION,schemaReady,passwordPepperConfigured:pepperReady(env),passwordKdfIterations:configuredIterations(env),passwordKdfConfigValid:kdfConfigValid(env),passwordKdfProductionReady:false,csrfPolicy:"stable-browser-token-v1",adminSessionMaxSeconds:ADMIN_SESSION_SECONDS,memberSessionMaxSeconds:MEMBER_SESSION_SECONDS,authIpLimitPer15Minutes:AUTH_IP_LIMIT,authEmailLimitPer15Minutes:AUTH_EMAIL_LIMIT,productionEnabled:schemaReady&&productionReady(env),memberModeEnabled:schemaReady&&memberModeEnabled(env),testModeEnabled:env.PORTAL_TEST_MODE==="true",maintenanceEnabled:env.PORTAL_MAINTENANCE==="true",reconciliationEnabled:reconciliationReady(env),publicationEnabled:publicationReady(env),discordEnabled:notificationEnabled(env),discordWebhookConfigured:discordWebhookValid(env.DISCORD_WEBHOOK_URL),directMessagesEnabled:schemaReady&&memberModeEnabled(env),activityReportEnabled:schemaReady,messageDiscordEnabled:schemaReady&&notificationEnabled(env),operationsTasksEnabled:schemaReady,memberDossierEnabled:schemaReady,adminDashboardEnabled:schemaReady,administratorManagementEnabled:schemaReady,memberEmailChangeEnabled:schemaReady&&productionReady(env),accountDeletionEnabled:schemaReady&&productionReady(env),communicationEnabled:schemaReady&&communicationEnabled(env),surveyEnabled:schemaReady&&surveyEnabled(env),collabBoardEnabled:schemaReady&&collabBoardEnabled(env),memberSupportEnabled:schemaReady&&memberSupportEnabled(env),communicationSharedDiscordEnabled:schemaReady&&sharedCommunicationEnabled(env),communicationCenterEnabled:schemaReady&&communicationCenterEnabled(env),memberDiscordConfigured:personalDiscordConfigured(env),memberDiscordKeyReady:personalDiscordKeyReady(env),memberDiscordSettingsEnabled:schemaReady&&personalDiscordReady(env),cmsEventsEnabled:schemaReady&&cmsEventsEnabled(env),managementSchemaReady,managementEnabled:schemaReady&&managementEnabled(env),extendedReminderSchemaReady,extendedRemindersEnabled:schemaReady&&extendedRemindersEnabled(env),staffNoticeSchemaReady,staffNoticesEnabled:schemaReady&&staffNoticesEnabled(env),reflectionSchemaReady,memberReflectionsEnabled:schemaReady&&reflectionsEnabled(env),activityAnalyticsEnabled:schemaReady&&activityAnalyticsEnabled(env),knowledgeCenterEnabled:schemaReady&&knowledgeCenterEnabled(env),supportDeskSchemaReady,supportDeskEnabled:schemaReady&&supportDeskEnabled(env),supportDelegationSchemaReady,supportDelegationEnabled:schemaReady&&supportDelegationEnabled(env),partnershipSchemaReady,partnershipCenterEnabled:schemaReady&&partnershipCenterEnabled(env),creativeAssetsSchemaReady,creativeAssetsEnabled:schemaReady&&creativeAssetsEnabled(env),memberVoiceSchemaReady,memberVoiceEnabled:schemaReady&&memberVoiceEnabled(env),achievementBadgeSchemaReady,achievementBadgesEnabled:schemaReady&&achievementBadgesEnabled(env),incidentSchemaReady,incidentCenterEnabled:schemaReady&&incidentCenterEnabled(env),configHistorySchemaReady,configHistoryEnabled:schemaReady&&configHistoryEnabled(env),businessNavigationEnabled:schemaReady&&businessNavigationEnabled(env),handoverSchemaReady,handoverEnabled:schemaReady&&handoverEnabled(env),recurringSchemaReady,recurringOperationsEnabled:schemaReady&&recurringOperationsEnabled(env),hierarchySchemaReady,organizationAdvanceEnabled:schemaReady&&organizationAdvanceEnabled(env),delegationExpirySchemaReady,delegationExpiryEnabled:schemaReady&&delegationExpiryEnabled(env),monthlyPlanSchemaReady,monthlyPlanEnabled:schemaReady&&monthlyPlanEnabled(env),unifiedSearchEnabled:schemaReady&&unifiedSearchEnabled(env),memberCardsEnabled:schemaReady&&memberCardsEnabled(env),lifecycleSchemaReady,lifecycleEnabled:schemaReady&&lifecycleEnabled(env),projectOperationsSchemaReady,projectOperationsEnabled:schemaReady&&projectOperationsEnabled(env),officialProjectSchemaReady,officialProjectPublicationSchemaReady,scheduledProjectSchemaReady,scheduledNewsSchemaReady,auditDiffSchemaReady,scheduledProjectPublicationEnabled:await scheduledProjectExecutionReady(env),scheduledNewsPublicationEnabled:await scheduledNewsReady(env),scheduledPublicationEnabled:await scheduledProjectExecutionReady(env)&&await scheduledNewsReady(env),officialProjectsEnabled:schemaReady&&officialProjectsEnabled(env),followupSchemaReady,managementFollowupsEnabled:schemaReady&&followupsEnabled(env),meetingOutcomeSchemaReady,managementMeetingOutcomesEnabled:schemaReady&&meetingOutcomesEnabled(env),staffResourceSchemaReady,staffResourcesEnabled:schemaReady&&resourcesEnabled(env),requestSchemaReady,staffRequestsEnabled:schemaReady&&requestsEnabled(env),meetingSchemaReady,staffMeetingsEnabled:schemaReady&&meetingsEnabled(env),workSchemaReady,departmentWorkEnabled:schemaReady&&workEnabled(env),calendarEnabled:schemaReady&&calendarEnabled(env),calendarIcsEnabled:schemaReady&&calendarIcsEnabled(env),recoverySchemaReady,accountRecoveryEnabled:schemaReady&&accountRecoveryEnabled(env),accountLinkAuthSchemaReady,accountLinkAuthEnabled:schemaReady&&accountLinkAuthEnabled(env),accountLinkSchemaReady,accountLinkEnabled:schemaReady&&accountLinkEnabled(env),organizationSchemaReady,organizationEnabled:schemaReady&&organizationEnabled(env),staffPortalEnabled:schemaReady&&staffPortalEnabled(env)};
}
// Incident tracking is available during maintenance, but never invokes recovery or deployment.
const incidentCenterEnabled=env=>env.PORTAL_INCIDENT_CENTER_ENABLED==="true"&&env.PORTAL_PRODUCTION_ENABLED==="true"&&env.PORTAL_TEST_MODE!=="true"&&pepperReady(env)&&kdfConfigValid(env);
const incidentServices={website:"公式HP",portal:"ポータル",database:"データベース",notification:"通知",other:"その他"};
const incidentSeverities={minor:"軽微",major:"重大",critical:"最重要"};
const incidentStates={open:"受付",investigating:"調査・対応中",mitigated:"暫定復旧",resolved:"復旧済み",closed:"対応完了"};
const incidentTransitions={open:["investigating"],investigating:["mitigated","resolved"],mitigated:["investigating","resolved"],resolved:["investigating","closed"],closed:[]};
async function incidentCenterPage(env,session,url){
 if(!incidentCenterEnabled(env)||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const db=env.DB,base="/admin/incidents",id=url.searchParams.get("id"),state=url.searchParams.get("state")??"active",off=url.searchParams.get("offset")??"0";
 if((id!==null&&!safeId(id))||!["all","active",...Object.keys(incidentStates)].includes(state)||!/^\d{1,6}$/.test(off))return json({error:"Invalid incident filter"},400);
 const opts=(map,selected)=>Object.entries(map).map(([k,v])=>taskOption(k,v,selected)).join("");
 const head=adminBack+'<h2>INCIDENT CENTER / 障害・トラブル対応管理</h2><p>運営内部の記録専用です。パスワード・トークン・個人情報を記載しないでください。復旧操作や外部通知は自動実行されません。</p><p><a href="/admin/system-monitor">システム監視</a>　<a href="/admin/recovery-center">復旧手順</a></p>';
 if(id){
 const row=await db.prepare("SELECT * FROM system_incidents WHERE id=?").bind(id).first();if(!row)return json({error:"Not found"},404);
 const history=(await db.prepare("SELECT * FROM system_incident_history WHERE incident_id=? ORDER BY revision DESC LIMIT 50 OFFSET ?").bind(id,Number(off)).all()).results;
 const update=row.state==="closed"?"":'<form method="post" action="'+base+'">'+hInput("id",id)+hInput("revision",row.revision)+'<label>重要度<select name="severity">'+opts(incidentSeverities,row.severity)+'</select></label><label>状態<select name="state">'+[row.state,...incidentTransitions[row.state]].map(k=>taskOption(k,incidentStates[k],row.state)).join("")+'</select></label>'+textField("note","今回の対応・調査記録",2000)+textField("followup","再発防止策・残課題（完了時必須）",2000,row.followup)+'<button>記録を追加</button></form>';
 return page("admin","",200,head+'<p><a href="'+base+'">一覧へ戻る</a></p><h3>'+esc(row.title)+'</h3><p>'+esc(incidentServices[row.service]+" / "+incidentSeverities[row.severity]+" / "+incidentStates[row.state])+'</p>'+update+'<h3>対応履歴</h3>'+history.map(h=>'<article><strong>Rev '+h.revision+' / '+esc(incidentStates[h.state])+' / '+esc(incidentSeverities[h.severity])+'</strong><p>'+esc(displayJst(h.created_at))+'</p><pre>'+esc(h.note)+'</pre><p>再発防止・残課題：</p><pre>'+esc(h.followup)+'</pre></article>').join("")+(Number(off)?'<p><a href="?id='+id+'&amp;offset='+Math.max(0,Number(off)-50)+'">新しい履歴</a></p>':"")+(history.length===50?'<p><a href="?id='+id+'&amp;offset='+(Number(off)+50)+'">以前の履歴</a></p>':""),session.role);
 }
 const rows=(await db.prepare("SELECT id,title,service,severity,state,updated_at FROM system_incidents WHERE (?='all' OR (?='active' AND state<>'closed') OR state=?) ORDER BY (state='closed'),CASE severity WHEN 'critical' THEN 0 WHEN 'major' THEN 1 ELSE 2 END,updated_at DESC,id LIMIT 26 OFFSET ?").bind(state,state,state,Number(off)).all()).results;
 const create='<details><summary>障害を登録</summary><form method="post" action="'+base+'">'+hInput("revision","0")+inputField("title","障害名",150)+'<label>対象<select name="service">'+opts(incidentServices,"portal")+'</select></label><label>重要度<select name="severity">'+opts(incidentSeverities,"major")+'</select></label>'+textField("note","発生状況・影響範囲",2000)+'<button>登録</button></form></details>';
 const nav=n=>base+"?state="+encodeURIComponent(state)+"&amp;offset="+n;
 return page("admin","",200,head+create+'<form method="get" action="'+base+'"><label>状態<select name="state">'+opts({active:"未完了",all:"すべて",...incidentStates},state)+'</select></label><button>表示</button></form>'+(rows.slice(0,25).map(r=>'<article><a href="'+base+'?id='+r.id+'">'+esc(r.title)+'</a><p>'+esc(incidentServices[r.service]+" / "+incidentSeverities[r.severity]+" / "+incidentStates[r.state])+'</p><small>'+esc(displayJst(r.updated_at))+'</small></article>').join("")||"<p>該当する障害はありません。</p>")+'<p>'+(Number(off)?'<a href="'+nav(Math.max(0,Number(off)-25))+'">前の25件</a>　':"")+(rows.length>25?'<a href="'+nav(Number(off)+25)+'">次の25件</a>':"")+'</p>',session.role);
}
async function saveIncident(env,session,request,form){
 if(!incidentCenterEnabled(env)||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const db=env.DB,actor=session.id,rev=form.get("revision"),severity=form.get("severity"),note=getText(form,"note",2000,true),id=form.get("id");
 if(!/^\d{1,9}$/.test(rev||"")||!Object.hasOwn(incidentSeverities,severity)||!note)return json({error:"Invalid incident"},400);
 const guard=projectSessionGuard+" AND "+ADMIN_GUARD,auth=[actor,await digest(cookie(request)),actor];
 let q,target;
 if(Number(rev)===0){
 const title=getText(form,"title",150,true),service=form.get("service");
 if(!title||!Object.hasOwn(incidentServices,service))return json({error:"Invalid incident"},400);
 target=crypto.randomUUID();
 q=db.prepare("INSERT INTO system_incidents(id,title,service,severity,state,note,actor_id) SELECT ?,?,?,?,'open',?,? WHERE "+guard+" RETURNING 1 AS affected").bind(target,title,service,severity,note,actor,...auth);
 }else{
 const state=form.get("state"),followup=getText(form,"followup",2000);
 if(!safeId(id)||!Object.hasOwn(incidentStates,state)||followup===null||(state==="closed"&&!followup))return json({error:"Invalid incident update"},400);
 const row=await db.prepare("SELECT state FROM system_incidents WHERE id=? AND revision=?").bind(id,Number(rev)).first();
 if(!row||row.state==="closed"||!(state===row.state||incidentTransitions[row.state].includes(state)))return json({error:"Incident changed or invalid transition"},409);
 target=id;
 q=db.prepare("UPDATE system_incidents SET severity=?,state=?,note=?,followup=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(severity,state,note,followup,actor,id,Number(rev),...auth);
 }
 return oneAffected(await q.all())?redirect("/admin/incidents?id="+target):json({error:"Incident changed or unavailable"},409);
}
const systemFeatureSpecs=[
 ["正式運用","PORTAL_PRODUCTION_ENABLED","productionEnabled"],
 ["公式HP公開連携","PORTAL_PUBLICATION_ENABLED","publicationEnabled"],
 ["運営Discord通知","PORTAL_DISCORD_ENABLED","discordEnabled"],
 ["メンバー通知センター","PORTAL_COMMUNICATION_CENTER_ENABLED","communicationCenterEnabled"],
 ["個人Discord設定","PORTAL_MEMBER_DISCORD_ENABLED","memberDiscordSettingsEnabled"],
 ["拡張期限通知","PORTAL_EXTENDED_REMINDERS_ENABLED","extendedRemindersEnabled"],
 ["公開予約自動実行","PORTAL_SCHEDULED_PUBLICATION_ENABLED","scheduledPublicationEnabled"],
 ["マネージャー管理","PORTAL_MANAGEMENT_ENABLED","managementEnabled"],
 ["運営組織管理","PORTAL_ORGANIZATION_ENABLED","organizationEnabled"],
 ["運営ポータル","PORTAL_STAFF_ENABLED","staffPortalEnabled"],
 ["部署業務","PORTAL_DEPARTMENT_WORK_ENABLED","departmentWorkEnabled"],
 ["運営会議","PORTAL_STAFF_MEETINGS_ENABLED","staffMeetingsEnabled"],
 ["部署間依頼","PORTAL_STAFF_REQUESTS_ENABLED","staffRequestsEnabled"],
 ["運営資料","PORTAL_STAFF_RESOURCES_ENABLED","staffResourcesEnabled"],
 ["運営連絡","PORTAL_STAFF_NOTICES_ENABLED","staffNoticesEnabled"],
 ["面談結果","PORTAL_MANAGEMENT_MEETING_OUTCOMES_ENABLED","managementMeetingOutcomesEnabled"],
 ["相談案件・定期面談","PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED","managementFollowupsEnabled"],
 ["公式企画","PORTAL_OFFICIAL_PROJECTS_ENABLED","officialProjectsEnabled"],
 ["公式企画の進行管理","PORTAL_PROJECT_OPERATIONS_ENABLED","projectOperationsEnabled"],
 ["ライバー活動分析","PORTAL_ACTIVITY_ANALYTICS_ENABLED","activityAnalyticsEnabled"],
 ["ナレッジ検索","PORTAL_KNOWLEDGE_CENTER_ENABLED","knowledgeCenterEnabled"],
 ["総合問い合わせ","PORTAL_SUPPORT_DESK_ENABLED","supportDeskEnabled"],
 ["提携先管理","PORTAL_PARTNERSHIP_CENTER_ENABLED","partnershipCenterEnabled"],
 ["公式素材管理","PORTAL_CREATIVE_ASSETS_ENABLED","creativeAssetsEnabled"],
 ["改善提案","PORTAL_MEMBER_VOICE_ENABLED","memberVoiceEnabled"],
 ["記念バッジ","PORTAL_ACHIEVEMENT_BADGES_ENABLED","achievementBadgesEnabled"],
 ["障害管理","PORTAL_INCIDENT_CENTER_ENABLED","incidentCenterEnabled"],
 ["問い合わせ個別委任","PORTAL_SUPPORT_DELEGATION_ENABLED","supportDelegationEnabled"],
 ["活動振り返り","PORTAL_MEMBER_REFLECTIONS_ENABLED","memberReflectionsEnabled"],
 ["デジタルID","PORTAL_MEMBER_CARDS_ENABLED","memberCardsEnabled"],
 ["加入・活動手続き","PORTAL_LIFECYCLE_ENABLED","lifecycleEnabled"],
 ["アカウント統合","PORTAL_ACCOUNT_LINK_ENABLED","accountLinkEnabled"],
 ["統合ログイン","PORTAL_ACCOUNT_LINK_AUTH_ENABLED","accountLinkAuthEnabled"],
 ["統合アカウント復旧","PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED","accountRecoveryEnabled"],
 ["カレンダー","PORTAL_CALENDAR_ENABLED","calendarEnabled"],
 ["カレンダーICS出力","PORTAL_CALENDAR_ICS_ENABLED","calendarIcsEnabled"],
 ["統合対応・承認センター","PORTAL_BUSINESS_NAVIGATION_ENABLED","businessNavigationEnabled"],
 ["引継ぎ事項","PORTAL_HANDOVER_ENABLED","handoverEnabled"],
 ["定期業務","PORTAL_RECURRING_OPERATIONS_ENABLED","recurringOperationsEnabled"],
 ["部署階層","PORTAL_ORGANIZATION_ADVANCE_ENABLED","organizationAdvanceEnabled"],
 ["期間限定委任","PORTAL_DELEGATION_EXPIRY_ENABLED","delegationExpiryEnabled"],
 ["月間活動計画","PORTAL_MONTHLY_PLAN_ENABLED","monthlyPlanEnabled"],
 ["統合検索","PORTAL_UNIFIED_SEARCH_ENABLED","unifiedSearchEnabled"],
 ["活動支援","PORTAL_MEMBER_SUPPORT_ENABLED","memberSupportEnabled"],
 ["コミュニケーション","PORTAL_COMMUNICATION_ENABLED","communicationEnabled"],
 ["コラボ募集","PORTAL_COLLAB_BOARD_ENABLED","collabBoardEnabled"],
 ["アンケート","PORTAL_SURVEYS_ENABLED","surveyEnabled"]
];
const configHistoryEnabled=env=>incidentCenterEnabled(env)&&env.PORTAL_CONFIG_HISTORY_ENABLED==="true";
const configFlags=env=>Object.fromEntries([...systemFeatureSpecs.map(x=>x[1]),"PORTAL_MAINTENANCE","PORTAL_RECOVERY_ENABLED","PORTAL_TEST_MODE","PORTAL_CONFIG_HISTORY_ENABLED"].map(key=>[key,env[key]==="true"]));
async function configHistoryPage(env,session){
 if(!configHistoryEnabled(env)||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const rows=(await env.DB.prepare("SELECT id,release_revision,flags_json,note,created_at FROM system_config_snapshots ORDER BY created_at DESC,rowid DESC LIMIT 51").all()).results;
 const current=configFlags(env);
 const cards=rows.slice(0,50).map((r,i)=>{
 const flags=JSON.parse(r.flags_json),prior=i===rows.length-1?null:JSON.parse(rows[i+1].flags_json);
 const differences=prior?Object.keys(flags).filter(key=>flags[key]!==prior[key]):[];
 return '<article><h3>'+esc(r.release_revision)+' / '+esc(displayJst(r.created_at))+'</h3><pre>'+esc(r.note)+'</pre><p>前回記録との差分：'+(prior?(differences.map(key=>esc(key)+" "+(flags[key]?"ON":"OFF")).join("、")||"なし"):"比較対象なし")+'</p><details data-rb-preview><summary>記録時の機能フラグ</summary>'+Object.entries(flags).map(([key,value])=>'<p>'+esc(key)+'：'+(value?"ON":"OFF")+'</p>').join("")+'</details></article>';
 }).join("");
 const changed=rows.length?Object.entries(current).filter(([key,value])=>JSON.parse(rows[0].flags_json)[key]!==value).map(([key,value])=>esc(key)+" "+(value?"ON":"OFF")).join("、"):"未記録";
 return page("admin","",200,adminBack+'<p><a href="/admin/system-monitor">システム監視へ戻る</a></p><h2>システム設定変更履歴</h2><p>管理者による確認時点の記録です。自動監査ではありません。秘密情報や環境変数の生値は保存しません。</p><p>現在と直近記録の差分：'+(changed||"なし")+'</p><form method="post" action="/admin/config-history">'+textField("note","記録理由・変更内容（秘密情報を記載しない）",500)+'<button>現在の設定を記録</button></form><h3>最新50件</h3>'+cards,session.role);
}
async function saveConfigHistory(env,session,request,form){
 if(!configHistoryEnabled(env)||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const note=getText(form,"note",500,true);if(!note)return json({error:"Note required"},400);
 const q=await env.DB.prepare("INSERT INTO system_config_snapshots(id,release_revision,flags_json,note,actor_id) SELECT ?,?,?,?,? WHERE "+projectSessionGuard+" AND "+ADMIN_GUARD+" RETURNING 1 AS affected").bind(crypto.randomUUID(),PORTAL_REVISION,JSON.stringify(configFlags(env)),note,session.id,session.id,await digest(cookie(request)),session.id).all();
 return oneAffected(q)?redirect("/admin/config-history"):json({error:"Snapshot unavailable"},409);
}
async function adminSystemMonitor(env,session){
 const db=env.DB;
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 let h=null;
 try{h=await portalHealth(env);}catch{}
 const status=(value,on="利用可能",off="停止・未準備")=>value===true?on:value===false?off:"取得不可";
 const specs=systemFeatureSpecs;
 const rows=specs.map(([label,key,field])=>'<tr><th scope="row">'+esc(label)+'</th><td>'+esc(key)+'</td><td>'+ (env[key]==="true"?"ON":"OFF")+'</td><td>'+esc(status(h?.[field]))+'</td></tr>').join("");
 const metrics=[["DBスキーマ",status(h?.schemaReady,"必要構成あり","要確認")],["正式運用",status(h?.productionEnabled)],["メンテナンス",env.PORTAL_MAINTENANCE==="true"?"実施中":"未実施"],["復旧モード",env.PORTAL_RECOVERY_ENABLED==="true"?"設定ON":"設定OFF"],["パスワード設定",status(h?.passwordKdfConfigValid,"設定値有効","設定値不正")],["KDF本番準備判定",status(h?.passwordKdfProductionReady,"準備済み","要確認")]];
 const metricHtml=metrics.map(([label,value])=>'<div class="portal-metric"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>').join("");
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 return page("admin","",200,adminBack+'<div class="portal-hero"><small>SYSTEM MONITOR / FEATURE CONTROL</small><h2>システム監視・機能設定</h2><p>Revision: '+esc(PORTAL_REVISION)+' / '+esc(displayJst(new Date().toISOString()))+' JST</p></div><div class="portal-metrics">'+metricHtml+'</div><p>読み取り専用の現在状態です。実際の操作・外部通信・定期処理の成功は保証しません。利用可能判定には有効化条件を含みます。</p><h2>機能設定一覧</h2><table><thead><tr><th>機能</th><th>環境変数名</th><th>設定</th><th>起動条件判定</th></tr></thead><tbody>'+rows+'</tbody></table>'+(configHistoryEnabled(env)?'<p><a href="/admin/config-history">システム設定変更履歴・記録</a></p>':"")+'<h2>保守・復旧</h2><p>機能設定はCloudflareの既存デプロイ手順で変更してください。公開処理の不明状態を再実行せず、バックアップを確保してから既存の照合・復旧手順を使います。この画面では設定変更やデータ修復を行いません。</p><p><a href="/admin/diagnostics">DB整合性診断</a>　<a href="/admin/recovery-center">RECOVERY CENTER</a>　<a href="/admin/reviews">プロフィール・画像審査</a>　<a href="/admin/events">イベント管理</a>　<a href="/admin/operations">申請管理</a></p><p><a href="/admin/system-monitor">再確認する</a></p>',session.role);
}
async function adminRecoveryCenter(env,session){
 const db=env.DB;
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const groups=[
 ["プロフィール・画像","publication_jobs","state='processing'","/admin/reviews"],
 ["コラボ配信","collab_publication_jobs","state='processing'","/admin/operations"],
 ["参加イベント","participation_events","state='publishing'","/admin/events"],
 ["イベントマスター","event_master_jobs","state IN ('prepared','ready','applying')","/admin/events"],
 ["公式企画","official_project_publications","state='publishing'","/admin/projects/recovery"]
 ];
 const results=await Promise.all(groups.map(async ([label,table,where,href])=>{
 let data=null;
 try{data=await db.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN length(commit_sha)=40 AND lower(commit_sha) NOT GLOB '*[^0-9a-f]*' THEN 1 ELSE 0 END),0) AS candidates,COALESCE(SUM(CASE WHEN commit_sha IS NULL OR commit_sha='' THEN 1 ELSE 0 END),0) AS missing FROM "+table+" WHERE "+where).first();}catch{}
 return {label,href,data};
 }));
 const available=reconciliationReady(env);
 const checkText=(value)=>value===null?"取得不可":value+"件";
 const cards=results.map(({label,href,data})=>'<article><h3>'+esc(label)+'</h3><p>未完了：'+esc(checkText(data?.total??null))+' / コミット記録あり（形式のみ確認）：'+esc(checkText(data?.candidates??null))+' / 未記録：'+esc(checkText(data?.missing??null))+' / 形式不正：'+esc(checkText(data?data.total-data.candidates-data.missing:null))+'</p><a href="'+href+'">既存の管理・照合画面へ</a></article>').join("");
 const stale=await overviewCount(db,"SELECT COUNT(*) AS n FROM event_master_jobs WHERE state IN ('prepared','ready') AND created_at<=datetime('now','-15 minutes')");
 const applying=await overviewCount(db,"SELECT COUNT(*) AS n FROM event_master_jobs WHERE state='applying'");
 const authCount=await overviewCount(db,"SELECT COUNT(*) AS n FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.level='system' AND a.role='admin' AND a.status='active'");
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 return page("admin","",200,adminBack+'<div class="portal-hero"><small>RECOVERY CENTER</small><h2>障害時復旧支援</h2><p>読み取り専用・実行前確認</p></div><p class="portal-notice">この画面は復旧の実行やバックアップ取得を行いません。コミット形式が正しくても公式HPへの反映は未確認です。</p><h2>復旧モードの起動条件</h2><p>メンテナンス：'+(env.PORTAL_MAINTENANCE==="true"?"ON":"OFF")+' / 公開連携設定：'+(env.PORTAL_PUBLICATION_ENABLED==="true"?"ON":"OFF")+' / 復旧設定：'+(env.PORTAL_RECOVERY_ENABLED==="true"?"ON":"OFF")+' / 照合起動条件：'+(available?"充足":"未充足")+'</p><h2>公開処理の保留状況</h2>'+cards+'<p>イベントマスターの15分以上経過した準備・反映待ち：'+esc(checkText(stale))+' / 適用中：'+esc(checkText(applying))+'</p><h2>アカウント復旧の前提</h2><p>有効なシステム管理者：'+esc(checkText(authCount))+'。統合アカウントの復旧は既存の独立管理者による承認手順を使用します。人数だけでは独立性を保証しません。</p><p><a href="/admin/administrators">管理者管理</a></p><h2>復旧手順</h2><ol><li>公開処理を追加実行せず、障害時点のWorker revision・設定・D1復元点を記録する。</li><li>保守モードを設定し、公開連携を停止する。進行中リクエストの終了を確認する。</li><li>既存の照合手順で対象コミットとmainの関係を確認する。未確認・未記録のジョブはロックを保持する。</li><li>イベントマスターの復旧操作は既存の復旧条件・明示確認に従う。適用中のジョブを手動取消ししない。</li><li>診断結果・復元点・公開データを確認してから、承認済み設定で再開する。</li></ol><p>データベースだけを過去に戻すとGitHub公開内容との不整合が生じる場合があります。自動復元・再試行は行いません。</p><p><a href="/admin/system-monitor">SYSTEM MONITOR</a>　<a href="/admin/diagnostics">DB整合性診断</a></p>',session.role);
}
async function adminDiagnosticsPage(env,session){
 const db=env.DB;
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const checks=[
 ["プロフィール・画像の処理中ジョブ","SELECT COUNT(*) AS n FROM publication_jobs WHERE state='processing'","/admin/reviews",true],
 ["コラボ公開の処理中ジョブ","SELECT COUNT(*) AS n FROM collab_publication_jobs WHERE state='processing'","/admin/operations",true],
 ["参加イベントの公開処理中","SELECT COUNT(*) AS n FROM participation_events WHERE state='publishing'","/admin/events",true],
 ["イベントマスターの適用中ジョブ","SELECT COUNT(*) AS n FROM event_master_jobs WHERE state='applying'","/admin/events",true],
 ["イベントマスターの準備・反映待ち","SELECT COUNT(*) AS n FROM event_master_jobs WHERE state IN ('prepared','ready')","/admin/events",true],
 ["有効な管理者の権限情報未登録","SELECT COUNT(*) AS n FROM accounts a WHERE a.role='admin' AND a.status='active' AND NOT EXISTS(SELECT 1 FROM administrator_authority p WHERE p.account_id=a.id)","/admin/administrators",true],
 ["プロフィール公開ジョブの申請参照不一致","SELECT COUNT(*) AS n FROM publication_jobs j WHERE j.state='processing' AND NOT EXISTS(SELECT 1 FROM profile_requests p WHERE p.id=j.request_id) AND NOT EXISTS(SELECT 1 FROM avatar_requests v WHERE v.id=j.request_id)","/admin/reviews",true],
 ["コラボ公開ジョブの申請参照不一致","SELECT COUNT(*) AS n FROM collab_publication_jobs j WHERE j.state='processing' AND NOT EXISTS(SELECT 1 FROM member_applications a WHERE a.id=j.request_id)","/admin/operations",true],
 ["未確定の個人Discord送信","SELECT COUNT(*) AS n FROM member_communication_deliveries WHERE state IN ('failed','uncertain') OR (state='sending' AND claimed_at<unixepoch()-120)","/admin/system-monitor",communicationCenterEnabled(env)],
 ["担当資格を失った未完了部署業務","SELECT COUNT(*) AS n FROM department_work_items w WHERE w.state NOT IN ('done','cancelled','closed','declined') AND w.assignee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM department_work_access x WHERE x.account_id=w.assignee_id AND x.department_id=w.department_id AND x.kind=w.kind)","/admin/organization",env.PORTAL_DEPARTMENT_WORK_ENABLED==="true"&&organizationEnabled(env)],
 ["主担当マネージャー未割当","SELECT COUNT(*) AS n FROM accounts a WHERE a.role='member' AND a.status='active' AND NOT EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=a.id AND x.slot='primary')","/admin/management#assignments",managementEnabled(env)],
 ["役職未設定の有効運営メンバー","SELECT COUNT(*) AS n FROM organization_active_staff s WHERE NOT EXISTS(SELECT 1 FROM organization_active_appointments a WHERE a.account_id=s.account_id)","/admin/organization?staff=unassigned",organizationEnabled(env)],
 ["運営資格未設定の有効マネージャー","SELECT COUNT(*) AS n FROM management_active_staff s WHERE NOT EXISTS(SELECT 1 FROM organization_active_staff o WHERE o.account_id=s.account_id)","/admin/organization?staff=pending",organizationEnabled(env)]
 ];
 const values=await Promise.all(checks.map(x=>x[3]?overviewCount(db,x[1]):Promise.resolve(null)));
 if(!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const cards=checks.map(([label,query,href,enabled],i)=>{
 const n=values[i],status=!enabled?"対象機能無効":n===null?"取得不可":n===0?"0 件":n+" 件（要確認）";
 return '<article><h3>'+esc(label)+'</h3><strong>'+esc(status)+'</strong>'+(enabled?'<p><a href="'+href+'">管理画面を開く →</a></p>':"")+'</article>';
 }).join("");
 return page("admin","",200,adminBack+'<div class="portal-hero"><small>SYSTEM DIAGNOSTICS</small><h2>データ整合性診断</h2><p>確認日時（JST）：'+esc(displayJst(new Date().toISOString()))+'</p></div><p>読み取り専用の件数診断です。処理中・未割当は直ちに障害を意味しません。取得不可は正常と判定しません。外部公開情報との照合やDB全体の整合性検査は対象外です。</p>'+cards+'<p><a href="/admin/diagnostics">再確認する</a>　<a href="/admin/system-monitor">システム監視・機能設定</a>　<a href="/admin/recovery-center">障害時復旧支援</a></p>');
}
const auditDiffLabels={"account.status":"アカウント状態","administrator.level":"管理権限","profile.state":"プロフィール審査状態","application.state":"申請状態","project.state":"公式企画状態","project.visibility":"公式企画の公開状態","project.reservation.state":"企画公開予約状態","news.reservation.state":"NEWS公開予約状態","notification.enabled":"個人通知の有効状態"};
const auditDiffValues={
 "account.status":{active:"有効",invited:"初回設定待ち",suspended:"利用停止"},
 "administrator.level":{system:"システム管理者",operations:"運営管理者"},
 "profile.state":{pending:"審査待ち",approved:"承認",returned:"差し戻し",withdrawn:"取り下げ"},
 "application.state":{pending:"審査待ち",accepted:"承認",returned:"差し戻し",withdrawn:"取り下げ"},
 "project.state":{open:"受付中",closed:"受付終了",cancelled:"中止"},
 "project.visibility":{"0":"非公開","1":"公開"},
 "project.reservation.state":scheduledProjectLabels,"news.reservation.state":scheduledProjectLabels,
 "notification.enabled":{"0":"停止","1":"有効"}
};
async function auditPage(db,params,session){
 const system=await systemAdmin(db,session),fields=[["action","操作名","action"],["actor","実行者ID","actor_id"],["target","対象ID","target_id"]],clauses=[],values=[];
 let diffReady=false;
 if(system){try{await db.prepare("SELECT change_field,before_state,after_state FROM audit_log LIMIT 0").all();diffReady=true;}catch{}}
 const mode=params.get("view")||"all";
 const form='<form method="get" action="/admin/audit">'+fields.map(([key,label])=>'<label>'+label+'（完全一致）<input name="'+key+'" maxlength="100" value="'+esc((params.get(key)||"").slice(0,100))+'"></label>').join("")+(diffReady?'<label>記録の種類<select name="view"><option value="all"'+(mode==="all"?" selected":"")+'>すべて</option><option value="changes"'+(mode==="changes"?" selected":"")+'>変更前後がある記録</option></select></label>':"")+'<button>検索</button> <a href="/admin/audit">条件をクリア</a></form>';
 if(params.getAll("view").length>1||!["all","changes"].includes(mode)||mode==="changes"&&!diffReady)return page("audit","検索条件が不正です。",400,adminBack+form);
 for(const [key,label,column] of fields){const value=(params.get(key)||"").trim();if(value.length>100||params.getAll(key).length>1)return page("audit","検索条件が不正です。",400,adminBack+form);if(value){clauses.push(column+"=?");values.push(value);}}
 if(!system)clauses.push("action NOT LIKE 'diff.%'");
 if(mode==="changes")clauses.push("change_field IS NOT NULL");
 const query="SELECT actor_id,action,target_id,created_at"+(diffReady?",change_field,before_state,after_state":"")+" FROM audit_log"+(clauses.length?" WHERE "+clauses.join(" AND "):"")+" ORDER BY created_at DESC,id DESC LIMIT 201";
 const rows=(await (values.length?db.prepare(query).bind(...values):db.prepare(query)).all()).results;
 const diff=a=>{
  if(!diffReady||!Object.hasOwn(auditDiffLabels,a.change_field))return "";
  const labels=auditDiffValues[a.change_field],label=v=>Object.hasOwn(labels,v)?labels[v]:"記録値は表示対象外";
  return '<p><strong>'+esc(auditDiffLabels[a.change_field])+'</strong>：'+esc(label(a.before_state))+' → '+esc(label(a.after_state))+'</p>';
 };
 const list=rows.slice(0,200).map(a=>'<article><strong>'+esc(a.action)+'</strong><p>実行者：'+esc(a.actor_id||"システム・実行者未記録")+' / 対象：'+esc(a.target_id||"")+'</p>'+diff(a)+'<small>'+esc(displayJst(a.created_at))+'</small></article>').join("");
 if(system&&!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 return page("audit","",200,adminBack+'<p>重要操作の記録。パスワードや招待コードは検索条件に入力しないでください。</p>'+(diffReady?'<p>変更前後は対応する状態・権限のみ記録します。本文・認証情報・Webhookは対象外。導入前の操作は従来の履歴のみです。</p>':"")+form+'<p>表示：'+Math.min(rows.length,200)+'件'+(rows.length>200?'（最新200件まで。条件を絞り込んでください）':'')+'</p>'+(list||"<p>記録はありません。</p>"));
}
async function audit(db,actor,action,target){
 await db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) VALUES (?,?,?,?)").bind(crypto.randomUUID(),actor,action,target).run();
}
function redirect(path,setCookie){const headers=new Headers({"Location":path,"Cache-Control":"no-store"});if(setCookie)headers.set("Set-Cookie",setCookie);return new Response(null,{status:303,headers});}
// Request-local CSRF stabilization; no shared mutable Worker state.
const csrfCookieName="__Host-poppoo_csrf";
const csrfCookieValue=request=>{
 const values=(request.headers.get("Cookie")||"").split(";").map(v=>v.trim()).filter(v=>v.startsWith(csrfCookieName+"="));
 if(values.length!==1)return "";
 const value=values[0].slice(csrfCookieName.length+1);
 return /^[a-f0-9]{64}$/.test(value)?value:"";
};
const csrfCookieHeader=(token,age=900)=>csrfCookieName+"="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age;
async function preserveCsrf(request,response){
 const issued=response.headers.get("Set-Cookie")||"";
 // Rotate on authentication state changes, including password changes.
 if(response.status===303&&issued.startsWith("__Host-poppoo_session=")){
  const headers=new Headers(response.headers);headers.append("Set-Cookie",csrfCookieHeader("",0));
  return new Response(response.body,{status:response.status,headers});
 }
 const match=issued.match(/^__Host-poppoo_csrf=([a-f0-9]{64});/),existing=csrfCookieValue(request);
 if(!match||!existing||!(response.headers.get("Content-Type")||"").startsWith("text/html"))return response;
 // Reuse a valid browser token even after a failed POST. Generated tokens remain
 // random on the initial page. A valid token is still required for every POST.
 const html=await response.text();
 const from='name="csrf" value="'+match[1]+'"',to='name="csrf" value="'+existing+'"';
 const headers=new Headers(response.headers);headers.set("Set-Cookie",csrfCookieHeader(existing));
 return new Response(html.replaceAll(from,to),{status:response.status,headers});
}

const eventStyles={serious:"ガチ走り",normal:"通常参加",casual:"ゆる参加"};
const eventKinds={app:"アプリ内イベント",agency:"外部所属事務所イベント",other:"その他"};
const eventStates={private:"運営のみ",pending:"承認待ち",returned:"差し戻し",published:"掲載済み",publishing:"公開処理中・要確認",cancelled:"辞退・掲載終了"};
const eventTime=s=>{if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s))return null;const d=new Date(s+"+09:00");return Number.isFinite(+d)&&new Date(+d+32400000).toISOString().slice(0,16)===s?d.toISOString():null;};
const eventLocal=s=>new Date(Date.parse(s)+32400000).toISOString().slice(0,16);
const eventOrganizerValid=v=>typeof v==="string"&&v.trim().length>0&&v.length<=150&&!/[\x00-\x1f\x7f]/.test(v);
const eventExternalReady=e=>e.kind!=="agency"||(eventOrganizerValid(e.organizer)&&e.externalPermission===true);
const eventOrganizerText=e=>e.organizer?"\n主催："+e.organizer+(e.kind==="agency"?"（外部事務所主催）":""):"";
const eventExternalNotice=e=>e.kind==="agency"?"\n\n本イベントは外部事務所の主催です。架空事務所 ぽっぽーはメンバーの参加情報をご案内しています。":"";

function eventResultOptions(e,f,now=Date.now()){
 const ended=typeof e?.result==="string"&&!!e.result.trim()&&Number.isFinite(Date.parse(e.end))&&Date.parse(e.end)<=now;
 if(!ended)return {news:false,activity:false};
 return f.get("resultOptions")==="1"?{news:f.get("resultNews")==="yes",activity:f.get("resultActivity")==="yes"}:{news:e.style==="serious",activity:false};
}
function eventResultOptionsForm(e){
 if(!e?.result||!Number.isFinite(Date.parse(e.end))||Date.parse(e.end)>Date.now())return "";
 return hInput("resultOptions","1")+'<fieldset><legend>イベント結果の掲載先（任意）</legend><label><input type="checkbox" name="resultNews" value="yes"'+(e.style==="serious"?' checked':'')+'> NEWSへ結果のお知らせを掲載</label><label><input type="checkbox" name="resultActivity" value="yes"> メンバーの活動実績に掲載</label><p>承認後に選択した掲載先へ反映します。</p></fieldset>';
}
function eventPayload(f){
 const title=getText(f,"title",150,true),goal=getText(f,"goal",200),message=getText(f,"message",1000),result=getText(f,"result",300),url=getText(f,"url",500);
 const start=eventTime(f.get("start")),end=eventTime(f.get("end")),style=f.get("style"),kind=f.get("kind");
 if([title,goal,message,result,url,start,end].includes(null)||start>=end||!Object.hasOwn(eventStyles,style)||!Object.hasOwn(eventKinds,kind)||result&&Date.parse(end)>Date.now())return null;
 if(url){try{const u=new URL(url);if(u.protocol!=="https:"||u.username||u.password)return null;}catch{return null;}}
 const rawOrganizer=f.get("organizer"),organizer=rawOrganizer===null?"":getText(f,"organizer",150);
 if(organizer===null||(organizer&&!eventOrganizerValid(organizer))||(kind==="agency"&&!eventOrganizerValid(organizer)))return null;
 const externalPermission=kind==="agency"&&f.get("externalPermission")==="yes";
 return {title,goal,message,result,url,start,end,style,kind,organizer,externalPermission};
}

const eventNormalize=v=>String(v||"").normalize("NFKC").trim().toLowerCase().replace(/\s+/gu,"");
const eventMasterKey=e=>JSON.stringify([eventNormalize(e.title),e.kind,eventNormalize(e.organizer||(e.kind==="app"?"REALITY":"")),e.start,e.end]);
const eventCommon=e=>({title:e.title,kind:e.kind,organizer:e.organizer||"",start:e.start,end:e.end,url:e.url||""});
const masterFields=m=>({title:m.title,kind:m.kind,organizer:m.organizer,start:m.starts_at,end:m.ends_at,url:m.url});
const masterForm=(e={})=>'<form method="post" action="/admin/events/master-create">'+inputField("title","イベント名",150,e.title||"")+'<label>イベント種別<select name="kind">'+Object.entries(eventKinds).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join("")+'</select></label>'+'<label>主催者・事務所名（外部事務所は必須）<input name="organizer" maxlength="150" value="'+esc(e.organizer||"")+'"></label>'+'<label>開始日時（JST）<input type="datetime-local" name="start" required></label><label>終了日時（JST）<input type="datetime-local" name="end" required></label><label>イベント公式URL（HTTPS・任意）<input name="url" maxlength="500"></label><label><input type="checkbox" name="confirm" value="yes" required> 共通情報を全メンバーに提示できることを確認した</label><label><input type="checkbox" name="distinctConfirm" value="yes"> 類似候補を確認し、別イベントであると判断した（該当時のみ）</label><button>イベントマスタを登録</button></form>';
function masterFromForm(f){
 const p=eventPayload({get:k=>({goal:"",message:"",result:"",style:"normal"}[k]??f.get(k))});return p?eventCommon(p):null;
}
const masterLookup=(db,id)=>db.prepare("SELECT * FROM event_masters WHERE id=? AND merged_into IS NULL").bind(id).first();
// Retain merged names as aliases; catalog contains only active master rows.
const eventKeyLookup=(db,key)=>db.prepare("SELECT target.* FROM event_masters source JOIN event_masters target ON target.id=COALESCE(source.merged_into,source.id) WHERE source.event_key=? AND target.merged_into IS NULL").bind(key).first();
const eventSimilarity=(a,b)=>{const x=eventNormalize(a),y=eventNormalize(b);if(!x||!y)return 0;if(x===y)return 1;if(x.includes(y)||y.includes(x))return Math.min(x.length,y.length)/Math.max(x.length,y.length);const grams=v=>new Set(Array.from(v).slice(0,-1).map((c,i)=>c+Array.from(v)[i+1]));const p=grams(x),q=grams(y);return p.size+q.size?2*[...p].filter(g=>q.has(g)).length/(p.size+q.size):0;};
function similarEventRows(rows,e){return rows.filter(m=>m.kind===e.kind&&eventNormalize(m.organizer||(m.kind==="app"?"REALITY":""))===eventNormalize(e.organizer||(e.kind==="app"?"REALITY":""))&&Date.parse(m.starts_at)<Date.parse(e.end)&&Date.parse(m.ends_at)>Date.parse(e.start)).map(m=>({m,score:eventSimilarity(m.title,e.title)})).filter(x=>x.score>=.6).sort((a,b)=>b.score-a.score).slice(0,5).map(x=>x.m);}
async function similarEventCandidates(db,e){const rows=(await db.prepare("SELECT * FROM event_masters WHERE merged_into IS NULL AND kind=? AND starts_at<? AND ends_at>? ORDER BY starts_at DESC LIMIT 200").bind(e.kind,e.end,e.start).all()).results;return similarEventRows(rows,e);}
function eventCandidatePage(admin,rows){const path=admin?"/admin/events":"/events";return page(admin?"adminEvents":"events","",409,(admin?adminBack:memberBack)+'<h2>類似するイベントが登録されています</h2><p>二重登録を防ぐため、登録内容は保存していません。該当するイベントを選択してください。別イベントの場合は運営へ確認してください。</p>'+rows.map(m=>'<p><a href="'+path+'?master='+encodeURIComponent(m.id)+'">'+esc(m.title)+' / '+esc(m.organizer)+' / '+esc(eventLocal(m.starts_at))+'</a></p>').join("")+'<p><a href="'+path+'">イベント管理に戻る</a></p>');}
const activeEventEnd=(value,at=Date.now())=>typeof value==="string"&&Number.isFinite(Date.parse(value))&&Date.parse(value)>at;
const activeEventSql="julianday(json_extract(payload,'$.end'))>julianday('now')";
async function eventCatalog(db,url,admin){
 const q=String(url.searchParams.get("q")||"").trim().slice(0,150),normalized=eventNormalize(q);
 const rows=(await db.prepare("SELECT * FROM event_masters WHERE merged_into IS NULL "+(admin?"":"AND julianday(ends_at)>julianday('now') ")+"AND (?='' OR instr(json_extract(event_key,'$[0]'),?)>0 OR instr(json_extract(event_key,'$[2]'),?)>0) ORDER BY (ends_at<=?) ASC,starts_at DESC LIMIT 100").bind(normalized,normalized,normalized,new Date().toISOString()).all()).results;
 const path=admin?"/admin/events":"/events";
 return '<h2>登録済みイベントから探す</h2><form method="get" action="'+path+'"><label>イベント名・主催者名<input name="q" maxlength="150" value="'+esc(q)+'"></label><button>検索</button></form>'+rows.map(m=>'<article><h3>'+esc(m.title)+'</h3><p>'+esc(eventKinds[m.kind])+' / '+esc(m.organizer)+'</p><p>'+esc(eventLocal(m.starts_at))+' ～ '+esc(eventLocal(m.ends_at))+' JST</p><a href="'+path+'?master='+encodeURIComponent(m.id)+'">'+(admin?"参加メンバーを追加":"このイベントに参加する")+'</a></article>').join("")+(rows.length?"":"<p>該当するイベントはありません。</p>");
}
async function createEventMaster(env,session,f,link){
 const db=env.DB;if(!productionReady(env)||f.get("confirm")!=="yes")return json({error:"Master registration unavailable"},403);
 let e,row=null;
 if(link){const id=f.get("id"),revision=f.get("revision");if(!safeId(id)||!/^\d+$/.test(revision||""))return json({error:"Invalid event"},400);
 row=await db.prepare("SELECT * FROM participation_events WHERE id=? AND revision=? AND master_id IS NULL AND state IN ('pending','published','returned') AND remove_requested=0").bind(id,Number(revision)).first();
 if(!row)return json({error:"Event changed or unavailable"},409);
 const p=JSON.parse(row.payload);if(!eventExternalReady(p))return json({error:"External permission required"},400);e=eventCommon(p);
 }else e=masterFromForm(f);
 if(!e)return json({error:"Invalid common event fields"},400);
 const key=eventMasterKey(e),id=crypto.randomUUID(),actor=session.id;
 const existingMaster=await eventKeyLookup(db,key);
 if(!row&&existingMaster)return eventCandidatePage(true,[existingMaster]);
 if(!row){const similar=await similarEventCandidates(db,e);if(similar.length&&f.get("distinctConfirm")!=="yes")return eventCandidatePage(true,similar);}
 // Admin confirmation makes only the shared metadata available in the catalog.
 const args=[id,key,e.title,e.kind,e.organizer,e.start,e.end,e.url,actor];
 const insert=db.prepare("INSERT INTO event_masters(id,event_key,title,kind,organizer,starts_at,ends_at,url,actor_id) SELECT ?,?,?,?,?,?,?,?,id FROM accounts WHERE id=? AND role='admin' AND status='active'"+(row?" AND EXISTS(SELECT 1 FROM participation_events WHERE id=? AND revision=? AND master_id IS NULL AND state IN ('pending','published','returned') AND remove_requested=0)":"")+" ON CONFLICT(event_key) DO NOTHING RETURNING 1 AS affected").bind(...args,...(row?[row.id,row.revision]:[]));
 if(row){
 if(existingMaster&&existingMaster.event_key!==key)return eventCandidatePage(true,[existingMaster]);
 const attach=db.prepare("UPDATE participation_events SET master_id=(SELECT id FROM event_masters WHERE event_key=? AND merged_into IS NULL),payload=json_set(payload,'$.eventKey',?),revision=revision+1,actor_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND master_id IS NULL AND state IN ('pending','published','returned') AND remove_requested=0 AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') AND EXISTS(SELECT 1 FROM event_masters WHERE event_key=? AND merged_into IS NULL) RETURNING 1 AS affected").bind(key,key,actor,row.id,row.revision,actor,key);
 try{const results=await db.batch([insert,attach]);if(!oneAffected(results[1]))return json({error:"Event changed or duplicate participant; review before retry"},409);}catch{return json({error:"Duplicate participant or master registration conflict"},409);}
 }else{const created=await insert.all();if(!oneAffected(created))return json({error:"Event master already exists or administrator inactive"},409);}
 return redirect("/admin/events");
}


const bulkIds=f=>{const ids=f.getAll("accountIds");return ids.length>=1&&ids.length<=30&&ids.every(safeId)&&new Set(ids).size===ids.length?ids:null;};
function bulkEventForm(master,accounts){
 return '<details><summary>参加メンバーを一括追加（最大30名）</summary><form method="post" action="/admin/events/bulk-add">'+hInput("masterId",master.id)+hInput("masterRevision",master.revision)+accounts.map(a=>'<label><input type="checkbox" name="accountIds" value="'+esc(a.id)+'"> '+esc(a.name)+'</label>').join("")+'<label>参加スタイル<select name="style">'+Object.entries(eventStyles).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join("")+'</select></label><label>公開設定<select name="visibility"><option value="private">運営のみ</option><option value="public">公式HP掲載を申請</option></select></label><label><input type="checkbox" name="adminConfirm" value="yes" required> 選択した全員の参加意思と掲載許諾を確認した</label><label><input type="checkbox" name="externalPermission" value="yes"> 外部事務所イベントの公開許諾を全員分確認した</label><button>一括登録</button></form><p>個別の目標・画像・結果は登録後に編集してください。1件でも競合した場合は全件中止します。</p></details>';
}
async function bulkEventAdd(env,session,f){
 if(!productionReady(env)||f.get("adminConfirm")!=="yes")return json({error:"Bulk registration unavailable"},403);
 const db=env.DB,ids=bulkIds(f),masterId=f.get("masterId"),revision=f.get("masterRevision"),visibility=f.get("visibility"),style=f.get("style");
 if(!ids||!safeId(masterId)||!/^\d+$/.test(revision||"")||!Object.hasOwn(eventStyles,style)||!["private","public"].includes(visibility))return json({error:"Invalid batch"},400);
 const master=await masterLookup(db,masterId);if(!master||master.revision!==Number(revision))return json({error:"Master changed"},409);
 const e={...masterFields(master),style,goal:"",message:"",result:"",externalPermission:master.kind==="agency"&&f.get("externalPermission")==="yes",eventKey:master.event_key};
 if(visibility==="public"&&!eventExternalReady(e))return json({error:"External permission required"},400);
 const registry=new Set((await publishedMembers(env)).map(m=>m.id));
 const selected=(await db.prepare("SELECT id,member_id FROM accounts WHERE role='member' AND status='active' AND id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all()).results;
 if(selected.length!==ids.length||selected.some(a=>!registry.has(a.member_id))||new Set(selected.map(a=>a.member_id)).size!==ids.length)return json({error:"Member unavailable"},409);
 const existing=(await db.prepare("SELECT member_id,json_remove(payload,'$.imageData') AS payload FROM participation_events WHERE state<>'cancelled' AND member_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(selected.map(a=>a.member_id))).all()).results;
 if(existing.some(r=>eventMasterKey(JSON.parse(r.payload))===e.eventKey))return json({error:"Existing participant; batch cancelled"},409);
 const batch=selected.map(a=>({id:crypto.randomUUID(),accountId:a.id,memberId:a.member_id}));
 // A single SQL statement plus aborting guards prevents partial batches, even if accounts change.
 const q=db.prepare("INSERT INTO participation_events(id,account_id,member_id,payload,state,actor_id,master_id) SELECT json_extract(x.value,'$.id'),json_extract(x.value,'$.accountId'),json_extract(x.value,'$.memberId'),?,?,?,? FROM json_each(?) x WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') AND EXISTS(SELECT 1 FROM event_masters WHERE id=? AND revision=? AND merged_into IS NULL) RETURNING id").bind(JSON.stringify(e),visibility==="public"?"pending":"private",session.id,masterId,JSON.stringify(batch),session.id,masterId,Number(revision));
 try{const result=await q.all();if(!result.success||result.results.length!==batch.length)return json({error:"Batch stopped"},409);}catch{return json({error:"Duplicate or invalid participant; entire batch cancelled"},409);}
 return redirect("/admin/events?master="+masterId);
}


const masterRecoveryDecision=(j,comparison,head,parent)=>{if(j.state==="prepared"&&!j.commit_sha)return "cancel-prepared";if(j.state!=="ready"||!shaValid(j.commit_sha)||!shaValid(head)||!shaValid(parent))return "stop";if(comparison.behind_by===0&&["ahead","identical"].includes(comparison.status)&&comparison.merge_base_commit?.sha===j.commit_sha)return "finish";if(head===parent&&comparison.status==="behind"&&comparison.merge_base_commit?.sha===parent)return "retry";if(comparison.status==="diverged"&&comparison.behind_by>0&&comparison.ahead_by>0)return "cancel-diverged";return "stop";};

async function recoveryGitRead(env,path){
 if(!reconciliationReady(env)||!/^\/(?:git\/ref\/heads\/main|git\/commits\/[a-f0-9]{40}|compare\/[a-f0-9]{40}\.\.\.[a-f0-9]{40})$/.test(path))throw Error("Recovery read unavailable");
 return gitFetchJson("event-recovery-read",gitRoot+path,{method:"GET",redirect:"manual",headers:githubHeaders(env)});
}
async function recoveryGitHead(env){
 const ref=await recoveryGitRead(env,"/git/ref/heads/main");
 if(!shaValid(ref?.object?.sha))throw Error("Invalid recovery head");
 const c=await recoveryGitRead(env,"/git/commits/"+ref.object.sha);
 if(c.sha!==ref.object.sha||!shaValid(c.tree?.sha))throw Error("Invalid recovery commit");
 return {sha:c.sha,tree:c.tree.sha};
}
async function fenceMasterCandidate(env,id,head,kind="event master"){
 if(!reconciliationReady(env)||!["event master","official project","scheduled news"].includes(kind)||!safeId(id)||!shaValid(head.sha)||!shaValid(head.tree))throw Error("Recovery fence unavailable");
 const latest=await recoveryGitHead(env);
 if(latest.sha!==head.sha||latest.tree!==head.tree)throw Error("Recovery head changed");
 const post=(path,method,body)=>gitFetchJson("event-recovery-fence",gitRoot+path,{method,redirect:"manual",headers:{...githubHeaders(env),"Content-Type":"application/json"},body:JSON.stringify(body)});
 const fence=await post("/git/commits","POST",{message:"Fence interrupted "+kind+" job "+id,tree:head.tree,parents:[head.sha]});
 if(!shaValid(fence.sha))throw Error("Invalid recovery fence");
 const verified=await recoveryGitRead(env,"/git/commits/"+fence.sha);
 if(verified.sha!==fence.sha||verified.tree?.sha!==head.tree||verified.parents?.length!==1||verified.parents[0].sha!==head.sha)throw Error("Fence tree or parent mismatch");
 try{await post("/git/refs/heads/main","PATCH",{sha:fence.sha,force:false});}catch{/* A lost response requires comparison of the actual head. */}
 return await recoveryGitHead(env);
}

async function recoverMasterJob(env,session,f){
 const db=env.DB,id=f.get("jobId");
 if(!reconciliationReady(env)||f.get("confirm")!=="yes"||!safeId(id))return json({error:"Recovery mode and explicit confirmation required"},403);
 const j=await db.prepare("SELECT * FROM event_master_jobs WHERE id=? AND state IN ('prepared','ready') AND created_at<=datetime('now','-15 minutes')").bind(id).first();
 if(!j)return json({error:"Job unavailable or not stale"},409);
 let decision="stop";
 if(j.state==="prepared"&&!j.commit_sha)decision="cancel-prepared";
 else if(shaValid(j.commit_sha)){
 let head=await recoveryGitHead(env);const candidate=await recoveryGitRead(env,"/git/commits/"+j.commit_sha);
 if(candidate.sha!==j.commit_sha||candidate.parents?.length!==1||!shaValid(candidate.parents[0].sha))return json({error:"Cannot verify candidate"},409);
 const parent=candidate.parents[0].sha;let comparison=await recoveryGitRead(env,"/compare/"+j.commit_sha+"..."+head.sha);
 decision=masterRecoveryDecision(j,comparison,head.sha,parent);
 if(decision==="retry"){
 // A same-tree sibling commit fences off the original candidate without changing public files.
 // Only explicit maintenance/recovery mode, after the stale-job interval, may do this.
 head=await fenceMasterCandidate(env,id,head);comparison=await recoveryGitRead(env,"/compare/"+j.commit_sha+"..."+head.sha);
 decision=masterRecoveryDecision(j,comparison,head.sha,parent);
 }
 if(decision==="cancel-diverged"){
 const ancestry=await recoveryGitRead(env,"/compare/"+parent+"..."+head.sha);
 if(ancestry.behind_by!==0||!["ahead","identical"].includes(ancestry.status)||ancestry.merge_base_commit?.sha!==parent)decision="stop";
 }
 if(decision==="finish"){await finishMasterJob(db,id,j.commit_sha);return redirect("/admin/events");}
 if(decision==="retry")return json({error:"Recovery fence unconfirmed; keep locked"},409);
 if(decision==="cancel-diverged"&&(await recoveryGitHead(env)).sha!==head.sha)return json({error:"Head changed during recovery"},409);
 }
 if(!["cancel-prepared","cancel-diverged"].includes(decision))return json({error:"Cannot prove safe cancellation; keep locked"},409);
 const changed=await db.prepare("UPDATE event_master_jobs SET state='cancelled' WHERE id=? AND state=? AND commit_sha IS ? AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected").bind(id,j.state,j.commit_sha,session.id).all();
 return oneAffected(changed)?redirect("/admin/events"):json({error:"Job changed"},409);
}

const masterJobCommon=j=>JSON.parse(j.proposal);
const masterJobStatus=j=>'<article><p>共通情報公開ジョブ：'+esc(j.id)+' / '+esc(j.state)+'</p>'+(j.commit_sha?'<p>Git commit：'+esc(j.commit_sha)+'</p><form method="post" action="/admin/events/master-reconcile">'+hInput("jobId",j.id)+'<button>公開結果を照合して確定</button></form>':"")+'<form method="post" action="/admin/events/master-recover">'+hInput("jobId",j.id)+'<label><input type="checkbox" name="confirm" value="yes" required> 復旧モードで中断ジョブを照合し、安全に取り消せる場合のみ解除する</label><button>中断ジョブの復旧</button></form></article>';
function correctedPublicData(events,news,talents,participants,master,common,targetId,imageOnly=false){
 const ids=new Set(participants.map(r=>r.id));
 const sourceKey=master.event_key;
 const orphans=events.filter(x=>x.published===true&&!ids.has(x.id)&&(x.masterId===master.id||eventMasterKey(x)===sourceKey));
 if(orphans.length)throw Error("Unlinked public participants");
 const replacements=new Map(),newsReplacements=new Map();
 for(const r of participants){
 const old=events.filter(x=>x.id===r.id);
 if(old.length!==1||old[0].published!==true||old[0].memberId!==r.member_id||eventMasterKey(old[0])!==sourceKey)throw Error("Public participation mismatch");
 const e={...old[0],...(imageOnly?{}:common),masterId:targetId||master.id};
 if(events.some(x=>x.published===true&&!ids.has(x.id)&&x.memberId===r.member_id&&eventMasterKey(x)===eventMasterKey(common)))throw Error("Overlapping public participant");
 if(e.result&&Date.parse(e.end)>Date.now())throw Error("Result date conflict");
 const member=talents.find(x=>x.id===r.member_id&&x.published===true);
 if(!member)throw Error("Member not public");
 replacements.set(r.id,e);
 if(imageOnly)continue;
 const nId="event-"+r.id,resultId="event-result-"+r.id;
 const prior=news.filter(n=>n.id===nId),result=news.filter(n=>n.id===resultId);
 if(prior.length>1||result.length>1)throw Error("Duplicate linked news");
 if(e.style==="serious"){
 if(prior.length!==1||prior[0].published!==true||e.newsId!==nId)throw Error("Missing participation news");
 const period=eventLocal(e.start).replace("T"," ")+" ～ "+eventLocal(e.end).replace("T"," ")+" JST";
 const body="架空事務所 ぽっぽーのメンバーである"+member.name+"が「"+e.title+"」に参加します。\n\n開催期間："+period+eventOrganizerText(e)+(e.goal?"\n目標："+e.goal:"")+(e.message?"\n\n本人からのメッセージ\n"+e.message:"")+eventExternalNotice(e)+"\n\n皆さまの温かい応援をよろしくお願いいたします。";
 newsReplacements.set(nId,{...prior[0],summary:e.title,body});
 }else if(prior.length||e.newsId)throw Error("Unexpected linked participation news");
 if(e.result&&(e.resultNewsApproved===true||e.resultNewsApproved===undefined&&e.style==="serious")){
 if(result.length!==1||result[0].published!==true||e.resultNewsId!==resultId)throw Error("Missing result news");
 newsReplacements.set(resultId,{...result[0],summary:e.title+" / "+e.result,body:member.name+"が参加した「"+e.title+"」の結果をお知らせします。"+eventOrganizerText(e)+"\n\n結果："+e.result+eventExternalNotice(e)+"\n\n応援いただいた皆さま、ありがとうございました。"});
 }else if(result.length||e.resultNewsId)throw Error("Unexpected result news");
 }
 return {events:events.map(x=>replacements.get(x.id)||x),news:news.map(x=>newsReplacements.get(x.id)||x)};
}
async function finishMasterJob(db,id,sha){
 const result=await db.prepare("UPDATE event_master_jobs SET state='applying' WHERE id=? AND state='ready' AND commit_sha=? RETURNING 1 AS affected").bind(id,sha).all();
 if(!oneAffected(result))throw Error("Master job not confirmed");
}
async function reconcileMasterJob(env,session,f){
 const id=f.get("jobId"),db=env.DB;
 if(!safeId(id)||(!publicationReady(env)&&!reconciliationReady(env)))return json({error:"Reconciliation unavailable"},403);
 const j=await db.prepare("SELECT * FROM event_master_jobs WHERE id=? AND state='ready'").bind(id).first();
 if(!j||!shaValid(j.commit_sha))return json({error:"No reconcilable job"},409);
 const c=await gitCall(env,"/compare/"+j.commit_sha+"...main");
 if(c.behind_by!==0||!["ahead","identical"].includes(c.status)||c.merge_base_commit?.sha!==j.commit_sha)return json({error:"Commit unconfirmed; keep locked"},409);
 await finishMasterJob(db,id,j.commit_sha);return redirect("/admin/events");
}
async function publishMasterCorrection(env,session,f,master,path,imageChange=null){
 const db=env.DB,merge=path.endsWith("master-merge"),targetId=merge?f.get("targetId"):null;
 if(!publicationReady(env)||f.get(imageChange?"confirm":"publicConfirm")!=="yes")return json({error:"Public correction requires explicit confirmation and publication enabled"},403);
 const target=merge&&safeId(targetId)&&targetId!==master.id?await masterLookup(db,targetId):null;
 if(merge&&!target)return json({error:"Invalid merge target"},400);
 const e=merge?masterFields(target):imageChange?masterFields(master):masterFromForm(f);
 if(!e)return json({error:"Invalid common event fields"},400);
 const common=eventCommon(e),key=eventMasterKey(common),jobId=crypto.randomUUID();
 const otherRows=(await db.prepare("SELECT a.member_id,json_remove(b.payload,'$.imageData') AS payload FROM participation_events a JOIN participation_events b ON a.member_id=b.member_id AND a.id<>b.id WHERE a.master_id=? AND b.state<>'cancelled' AND (b.master_id IS NULL OR b.master_id<>?)").bind(master.id,master.id).all()).results;
 if(otherRows.some(r=>eventMasterKey(JSON.parse(r.payload))===key))return json({error:"Overlapping participant; review legacy registrations"},409);
 // The insert trigger validates and locks the source and target before any external write.
 try{await db.prepare("INSERT INTO event_master_jobs(id,master_id,master_revision,target_id,target_revision,proposal,event_key,actor_id) VALUES(?,?,?,?,?,?,?,?)").bind(jobId,master.id,master.revision,target?.id||null,target?.revision||null,JSON.stringify(imageChange?{...common,imageChange}:common),key,session.id).run();}catch{return json({error:"Master busy, overlapping participants, or unsupported publication history"},409);}
 let attempted=false;
 try{
 const rows=(await db.prepare("SELECT id,member_id FROM participation_events WHERE master_id=? AND state='published' AND was_public=1").bind(master.id).all()).results;
 if(!rows.length)throw Error("No published participant");
 const head=await gitHead(env),[events,news,talents]=await Promise.all(["events","news","talents"].map(k=>githubDataset(env,k,head.sha)));
 const updated=correctedPublicData(events.data,news.data,talents.data,rows,master,common,target?.id,!!imageChange);
 const commonImage=await stageMasterImage(env,target?.id||master.id,imageChange,jobId);
 const changedIds=new Set(rows.map(r=>r.id));
 for(const item of updated.events)if(changedIds.has(item.id)){delete item.masterImage;if(commonImage)item.masterImage=commonImage.path;}
 const imageEntries=masterImageTreeChanges(events.data,updated.events,changedIds,master.id,commonImage);
 const blobs=await Promise.all([updated.events,updated.news].map(v=>gitBlob(env,encodeGitHubJson(v))));
 const tree=await gitCall(env,"/git/trees","POST",{base_tree:head.tree,tree:[...["events","news"].map((k,i)=>({path:"data/"+k+".json",mode:"100644",type:"blob",sha:blobs[i]})),...imageEntries]});
 if(!shaValid(tree.sha))throw Error("Invalid tree");
 const commit=await gitCall(env,"/git/commits","POST",{message:"Correct approved shared event and linked news",tree:tree.sha,parents:[head.sha]});
 if(!shaValid(commit.sha))throw Error("Invalid commit");
 const saved=await db.prepare("UPDATE event_master_jobs SET state='ready',commit_sha=? WHERE id=? AND state='prepared' RETURNING 1 AS affected").bind(commit.sha,jobId).all();
 if(!oneAffected(saved)||(await gitHead(env)).sha!==head.sha)throw Error("Publication changed");
 attempted=true;
 const result=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:commit.sha,force:false});
 if(result.object?.sha!==commit.sha)throw Error("Unconfirmed ref");
 await finishMasterJob(db,jobId,commit.sha);return redirect("/admin/events");
 }catch{
 if(!attempted)await db.prepare("UPDATE event_master_jobs SET state='cancelled' WHERE id=? AND state IN ('prepared','ready')").bind(jobId).run();
 return json({error:attempted?"Master publication unconfirmed; reconcile before retry":"Master correction stopped before branch update"},409);
 }
}


const masterImagePath=(id,mime)=>{const ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[mime];return safeId(id)&&ext?"assets/images/event-masters/"+id+"."+ext:"";};
const masterImageRow=(db,id)=>db.prepare("SELECT mime,data,revision FROM event_master_images WHERE master_id=? AND removed=0").bind(id).first();
const masterImageRevision=(db,id)=>db.prepare("SELECT revision,removed FROM event_master_images WHERE master_id=?").bind(id).first();
function masterImageTreeChanges(before,after,changedIds,masterId,next){
 const entries=next?[next]:[],remaining=new Set(after.flatMap(x=>[x.masterImage,x.image]).filter(Boolean));
 const paths=new Set(before.filter(x=>changedIds.has(x.id)).map(x=>x.masterImage).filter(p=>["image/png","image/jpeg","image/webp"].some(m=>p===masterImagePath(masterId,m))));
 for(const path of paths)if(!remaining.has(path))entries.push({path,mode:"100644",type:"blob",sha:null});
 return entries;
}
function masterImageForm(master,imageInfo){const hasImage=imageInfo&&imageInfo.removed===0;return '<details><summary>共通イベント告知画像</summary>'+(hasImage?'<p><img width="320" alt="共通告知画像" src="/admin/events/master-image?id='+esc(master.id)+'"></p>':"<p>共通画像は未登録です。</p>")+'<form method="post" enctype="multipart/form-data" action="/admin/events/master-image-save">'+hInput("masterId",master.id)+hInput("masterRevision",master.revision)+hInput("imageRevision",imageInfo?.revision||0)+'<label>共通告知画像（PNG・JPEG・WebP、512KiB以下）<input type="file" name="image" accept="image/png,image/jpeg,image/webp"></label><label><input type="checkbox" name="removeImage" value="yes"> 共通画像を削除する</label><label><input type="checkbox" name="confirm" value="yes" required> 主催者等の掲載許諾を確認した</label><button>画像を保存</button></form><p>公開前は承認時に掲載します。公開後は公開ジョブで参加情報と画像を同時更新します。現在の公開画像は置換・削除されますが、過去のGit履歴には残ります。</p></details>';}
async function saveMasterImage(env,session,f){
 const db=env.DB,id=f.get("masterId"),revision=f.get("masterRevision"),imageRevision=f.get("imageRevision");
 if(!productionReady(env)||f.get("confirm")!=="yes"||!safeId(id)||!/^\d+$/.test(revision||"")||!/^\d+$/.test(imageRevision||""))return json({error:"Master image unavailable"},403);
 const master=await masterLookup(db,id),info=await masterImageRevision(db,id);
 if(!master||master.revision!==Number(revision)||(info?.revision||0)!==Number(imageRevision))return json({error:"Master image changed"},409);
 const file=f.get("image"),remove=f.get("removeImage")==="yes";if(file&&typeof file.arrayBuffer!=="function")return json({error:"Invalid image"},400);
 if(remove&&file?.size||!remove&&(!file?.size||file.size>524288))return json({error:"Invalid image or size"},400);
 let mime="",data="";
 if(!remove){
 const bytes=new Uint8Array(await file.arrayBuffer());mime=imageMime(bytes);if(!mime||mime!==file.type)return json({error:"Unsupported image"},400);
 if(env.PORTAL_MEDIA_INTAKE_ENABLED==="true"){
  if(!mediaIntakeEnabled(env))return json({error:"Media storage unavailable; no legacy fallback"},503);
  try{const media=await import("./master-media.mjs");data=await media.prepareMasterMedia({db,kv:env.MEDIA_KV,actor:session.id,masterId:id,masterRevision:Number(revision),imageRevision:Number(imageRevision),bytes,mime,imageMime});}catch{return json({error:"Master image unavailable or storage limit reached"},409);}
 }else{
  const previous=await masterImageRow(db,id);
  if(previous?.data?.startsWith("kv:"))return json({error:"KV image replacement requires media storage enabled"},409);
  data=bytesBase64(bytes);
 }
 }
 const published=await db.prepare("SELECT 1 FROM participation_events WHERE master_id=? AND was_public=1 LIMIT 1").bind(id).first();
 if(published)return await publishMasterCorrection(env,session,f,master,"/admin/events/master-image-save",{mime,data,removed:Number(remove),revision:Number(imageRevision)});
 try{const result=await db.prepare("INSERT INTO event_master_images(master_id,mime,data,removed,actor_id,master_revision) SELECT ?,?,?,?,?,? FROM event_masters WHERE id=? AND revision=? AND merged_into IS NULL AND COALESCE((SELECT revision FROM event_master_images WHERE master_id=?),0)=? ON CONFLICT(master_id) DO UPDATE SET mime=excluded.mime,data=excluded.data,removed=excluded.removed,actor_id=excluded.actor_id,master_revision=excluded.master_revision,revision=event_master_images.revision+1 RETURNING 1 AS affected").bind(id,mime,data,Number(remove),session.id,Number(revision),id,Number(revision),id,Number(imageRevision)).all();if(!oneAffected(result))return json({error:"Master changed"},409);}catch{return json({error:"Published or busy master; image change blocked"},409);}
 return redirect("/admin/events?master="+id);
}
async function previewMasterImage(env,session,url){
 const db=env.DB;
 const id=url.searchParams.get("id");if(!safeId(id)||!await masterLookup(db,id))return json({error:"Not found"},404);
 const row=await masterImageRow(db,id);if(!row)return json({error:"Not found"},404);
 let bytes;
 try{bytes=row.data.startsWith("kv:")?await (await import("./master-media.mjs")).readMasterMedia(db,env.MEDIA_KV,id,row):Uint8Array.from(atob(row.data),c=>c.charCodeAt(0));}catch{return json({error:"Image unavailable"},409);}
 if(!bytes||imageMime(bytes)!==row.mime)return json({error:"Not found"},404);
 if(!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(session.id).first()||!await masterLookup(db,id))return json({error:"Forbidden"},403);
 return new Response(bytes,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'","Cross-Origin-Resource-Policy":"same-origin"}});
}
async function stageMasterImage(env,id,change=null,jobId=null){
 const row=change||await masterImageRow(env.DB,id);if(!row||row.removed===1)return null;
 const isKV=row.data.startsWith("kv:"),path=masterImagePath(id,row.mime);
 const bytes=isKV?await (await import("./master-media.mjs")).readMasterMedia(env.DB,env.MEDIA_KV,id,row,change?jobId:null):Uint8Array.from(atob(row.data),c=>c.charCodeAt(0));
 if(!path||!bytes||imageMime(bytes)!==row.mime)throw Error("Invalid or unavailable master image");
 return {path,mode:"100644",type:"blob",sha:await gitBlob(env,isKV?bytesBase64(bytes):row.data)};
}

function masterManagementForm(m,masters){
 const f=masterFields(m),field=(k,label,v,max)=>'<label>'+esc(label)+'<input name="'+k+'" maxlength="'+max+'" value="'+esc(v)+'"></label>';
 const hidden=hInput("masterId",m.id)+hInput("masterRevision",m.revision),confirm='<label><input type="checkbox" name="confirm" value="yes" required> 共通情報の変更内容を確認した</label><label><input type="checkbox" name="publicConfirm" value="yes"> 公開済みの場合、全員の参加意思・掲載許諾・関連NEWSの変更を確認した</label>';
 return '<details><summary>イベントマスタの編集・統合</summary><p>未公開の参加情報は一括更新、公開済みの参加情報は関連NEWSと同時に更新します。公開処理中・辞退履歴・公開済みの再審査中は停止します。公開済みの変更は全員の掲載許諾を運営が再確認してください。</p><form method="post" action="/admin/events/master-edit">'+hidden+inputField("title","イベント名",150,f.title)+'<label>種別<select name="kind">'+Object.entries(eventKinds).map(([k,v])=>'<option value="'+k+'"'+(f.kind===k?" selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label>'+field("organizer","主催者",f.organizer,150)+'<label>開始日時（JST）<input type="datetime-local" name="start" value="'+esc(eventLocal(f.start))+'" required></label><label>終了日時（JST）<input type="datetime-local" name="end" value="'+esc(eventLocal(f.end))+'" required></label>'+field("url","公式URL",f.url,500)+confirm+'<button>共通情報を変更</button></form><form method="post" action="/admin/events/master-merge">'+hidden+'<label>統合先<select name="targetId" required><option value="">選択してください</option>'+masters.filter(x=>x.id!==m.id).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.title+" / "+x.organizer+" / "+eventLocal(x.starts_at))+'</option>').join("")+'</select></label>'+confirm+'<button>イベントを統合</button></form></details>';
}
async function mutateEventMaster(env,session,f,path){
 const db=env.DB,id=f.get("masterId"),rev=f.get("masterRevision");
 if(!productionReady(env)||f.get("confirm")!=="yes"||!safeId(id)||!/^\d+$/.test(rev||""))return json({error:"Master mutation unavailable"},403);
 const master=await masterLookup(db,id);if(!master||master.revision!==Number(rev))return json({error:"Master changed"},409);
 const published=await db.prepare("SELECT 1 FROM participation_events WHERE master_id=? AND was_public=1 LIMIT 1").bind(id).first();
 if(published)return await publishMasterCorrection(env,session,f,master,path);
 const guard=" WHERE id=? AND revision=? AND merged_into IS NULL AND NOT EXISTS(SELECT 1 FROM participation_events WHERE master_id=event_masters.id AND (state NOT IN ('private','pending','returned') OR was_public<>0 OR commit_sha IS NOT NULL OR remove_requested<>0)) AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected";
 let q;
 if(path.endsWith("master-edit")){const e=masterFromForm(f);if(!e)return json({error:"Invalid master fields"},400);q=db.prepare("UPDATE event_masters SET title=?,kind=?,organizer=?,starts_at=?,ends_at=?,url=?,event_key=?,actor_id=?,revision=revision+1"+guard).bind(e.title,e.kind,e.organizer,e.start,e.end,e.url,eventMasterKey(e),session.id,id,Number(rev),session.id);}
 else{const target=f.get("targetId");if(!safeId(target)||target===id||!await masterLookup(db,target))return json({error:"Invalid merge target"},400);q=db.prepare("UPDATE event_masters SET merged_into=?,actor_id=?,revision=revision+1"+guard).bind(target,session.id,id,Number(rev),session.id);}
 try{if(!oneAffected(await q.all()))return json({error:"Master has publication history, changed, or unavailable"},409);}catch{return json({error:"Master conflict or overlapping participant; no changes applied"},409);}
 return redirect("/admin/events");
}

function eventForm(row,affiliation="",master=null,adminAccounts=null){
 const e={...(row?JSON.parse(row.payload):{}),...(master?masterFields(master):{})},opts=(name,map)=>'<label>'+esc(name==="style"?"参加スタイル":"イベント種別")+'<select name="'+name+'">'+Object.entries(map).map(([k,v])=>'<option value="'+k+'"'+(e[name]===k?' selected':'')+'>'+esc(v)+'</option>').join("")+'</select></label>';
 const field=(name,label,max)=>'<label>'+esc(label)+'<input name="'+name+'" maxlength="'+max+'" value="'+esc(e[name]||"")+'"></label>';
 const common=master?'<p><strong>'+esc(master.title)+'</strong> / '+esc(eventKinds[master.kind])+' / '+esc(master.organizer)+'</p><p>'+esc(eventLocal(master.starts_at))+' ～ '+esc(eventLocal(master.ends_at))+' JST</p>'+hInput("masterId",master.id)+hInput("masterRevision",master.revision||1):inputField("title","イベント名",150,e.title||"")+opts("kind",eventKinds)+field("organizer","イベント主催者・事務所名（外部事務所イベントは必須）",150);
 const accountSelect=adminAccounts?(row?hInput("accountId",row.account_id):'<label>参加メンバー<select name="accountId" required><option value="">選択してください</option>'+adminAccounts.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join("")+'</select></label>')+'<label><input type="checkbox" name="adminConfirm" value="yes" required> 本人の参加意思と掲載許諾を確認した</label>':"";
 return '<form method="post" action="'+(adminAccounts?(row?"/admin/events/edit":"/admin/events/add"):"/events/save")+'" enctype="multipart/form-data">'+(row?hInput("id",row.id)+hInput("revision",row.revision):"")+accountSelect+common+(affiliation?'<p>プロフィールの所属事務所：'+esc(affiliation)+'（主催者と一致する場合のみ入力してください）</p>':"")+'<p>外部所属事務所のイベントも登録できます。主催者名は正式名称を入力してください。</p><label><input type="checkbox" name="externalPermission" value="yes"'+(e.externalPermission===true?" checked":"")+'> 外部事務所イベントの公開情報・告知画像は、所属先・主催者の規定に従い掲載可能であることを確認しました（公式HPへの掲載申請時は必須）</label>'+opts("style",eventStyles)+(master?"":["start","end"].map(k=>'<label>'+(k==="start"?"開始日時":"終了日時")+'（日本時間）<input type="datetime-local" name="'+k+'" value="'+(e[k]?esc(eventLocal(e[k])):"")+'" required></label>').join(""))+field("goal","目標",200)+(master?"":field("url","イベント詳細URL（HTTPS）",500))+textField("message","意気込み",1000,e.message||"")+field("result","結果（終了後のみ）",300)+'<label>告知画像（任意、PNG・JPEG・WebP、512KiB以下）<input type="file" name="image" accept="image/png,image/jpeg,image/webp"></label>'+(e.imageMime?'<label><input type="checkbox" name="removeImage" value="yes">登録画像を削除する</label>':"")+'<p>掲載許諾を得た画像のみ登録してください。画像は承認まで非公開です。</p>'+'<label>公開設定<select name="visibility"><option value="public"'+(row?.state!=="private"?' selected':'')+'>公式HP掲載を申請</option><option value="private"'+(row?.state==="private"?' selected':'')+'>運営のみ</option></select></label><p>公開申請には運営承認が必要です。公開済みイベントの編集は、承認まで以前の内容が表示されます。</p><button>登録・保存</button></form>';
}
function eventSummary(row,admin){
 const e=JSON.parse(row.payload);
 return '<h3>'+esc(e.title)+'</h3><p>'+esc(eventStyles[e.style])+' / '+esc(eventKinds[e.kind])+' / '+esc(eventStates[row.state])+'</p>'+(e.organizer?'<p>主催：'+esc(e.organizer)+'</p>':"")+(e.kind==="agency"?'<p>外部事務所イベント掲載確認：'+(e.externalPermission===true?"確認済み":"未確認")+'</p>':"")+'<p>'+esc(eventLocal(e.start))+' ～ '+esc(eventLocal(e.end))+' JST</p><p>目標：'+esc(e.goal)+'</p><p>'+esc(e.message)+'</p>'+(e.url?'<p>URL：'+esc(e.url)+'</p>':"")+(e.result?'<p>結果：'+esc(e.result)+'</p>':"")+(row.note?'<p>運営コメント：'+esc(row.note)+'</p>':"")+(e.imageMime?'<p><img alt="登録された告知画像" width="320" src="'+(admin?'/admin':'')+'/events/image?id='+esc(row.id)+'&amp;revision='+esc(row.revision)+'"></p>':"");
}
async function eventImage(env,session,admin,url){
 const db=env.DB;
 const id=url.searchParams.get("id"),revision=url.searchParams.get("revision");
 if(!safeId(id)||!/^\d+$/.test(revision||""))return json({error:"Not found"},404);
 const stmt=db.prepare("SELECT id,account_id,revision,payload FROM participation_events WHERE id=? AND revision=?"+(admin?"":" AND account_id=?"));
 const row=await (admin?stmt.bind(id,Number(revision)):stmt.bind(id,Number(revision),session.id)).first();
 if(!row)return json({error:"Not found"},404);
 const e=JSON.parse(row.payload);
 let bytes;
 if(e.imageRef){
 const media=await import("./event-media.mjs"),image=await media.readBoundEventImage(db,env.MEDIA_KV,row,media.readEventPublicImage);
 if(!image)return json({error:"Image unavailable or expired"},404);bytes=image.bytes;
 }else{
 if(!e.imageData||!["image/png","image/jpeg","image/webp"].includes(e.imageMime))return json({error:"Not found"},404);
 bytes=Uint8Array.from(atob(e.imageData),c=>c.charCodeAt(0));
 }
 if(imageMime(bytes,5242880)!==e.imageMime)return json({error:"Not found"},404);
 if(!await db.prepare("SELECT id FROM accounts WHERE id=? AND role=? AND status='active'").bind(session.id,admin?"admin":"member").first())return json({error:"Forbidden"},403);
 return new Response(bytes,{headers:{"Content-Type":e.imageMime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'","Cross-Origin-Resource-Policy":"same-origin"}});
}
async function eventsPage(env,session,admin,url){
 const db=env.DB;
 let affiliation="";
 if(!admin){try{const member=(await publishedMembers(env)).find(m=>m.id===session.member_id);if(typeof member?.affiliationAgency==="string")affiliation=member.affiliationAgency;}catch{}}
 const counts=admin?(await db.prepare("SELECT state,COUNT(*) AS total FROM participation_events GROUP BY state").all()).results:[];
 const masterJobs=admin?(await db.prepare("SELECT id,state,commit_sha FROM event_master_jobs WHERE state IN ('prepared','ready','applying') ORDER BY created_at DESC LIMIT 100").all()).results.map(masterJobStatus).join(""):"";
 const catalog=await eventCatalog(db,url,admin),selectedId=url.searchParams.get("master"),candidate=safeId(selectedId)?await masterLookup(db,selectedId):null,selected=candidate&&(admin||activeEventEnd(candidate.ends_at))?candidate:null;
 let adminAccounts=null;
 if(admin&&selected){const accounts=(await db.prepare("SELECT id,member_id FROM accounts WHERE role='member' AND status='active' ORDER BY member_id").all()).results;const registry=new Map((await publishedMembers(env)).map(m=>[m.id,m.name]));adminAccounts=accounts.filter(a=>registry.has(a.member_id)).map(a=>({id:a.id,name:registry.get(a.member_id)}));}
 const allMasters=new Map((await db.prepare("SELECT * FROM event_masters WHERE merged_into IS NULL").all()).results.map(m=>[m.id,m]));
 const hasMasterImage=admin&&selected?await masterImageRevision(db,selected.id):null;
 const eventHistory=!admin&&url.searchParams.get("history")==="1";
 const rows=(await (admin?db.prepare("SELECT id,account_id,member_id,master_id,json_remove(payload,'$.imageData') AS payload,state,note,revision,was_public,remove_requested,commit_sha FROM participation_events ORDER BY (state='pending') DESC,updated_at DESC LIMIT 200"):db.prepare("SELECT id,account_id,member_id,master_id,json_remove(payload,'$.imageData') AS payload,state,note,revision,was_public,remove_requested,commit_sha FROM participation_events WHERE account_id=? AND state<>'cancelled' AND "+(eventHistory?"julianday(json_extract(payload,'$.end'))<=julianday('now')":activeEventSql)+" ORDER BY updated_at DESC LIMIT 100").bind(session.id)).all()).results;
 const cards=rows.map(row=>{
 const h=hInput("id",row.id)+hInput("revision",row.revision);
 const locked=["publishing","cancelled"].includes(row.state);
 let actions="";
 if(admin){
 if(!row.master_id&&["pending","published","returned"].includes(row.state)&&!row.remove_requested)actions='<form method="post" action="/admin/events/master-link">'+h+'<label><input type="checkbox" name="confirm" value="yes" required> 共通イベント情報を全メンバーに提示できることを確認した</label><button>イベントマスタへ登録・紐付け</button></form>';
 if(row.state==="pending"&&(row.master_id||row.remove_requested))actions+='<form method="post" action="/admin/events/publish">'+h+textField("note","運営コメント（任意）",500)+eventResultOptionsForm(JSON.parse(row.payload))+'<label><input type="checkbox" name="confirm" value="yes" required> 公開内容・主催者名・所属先の掲載規定・掲載許諾を確認した</label><button>承認・公開</button></form>';
 if(row.state==="pending")actions+='<form method="post" action="/admin/events/return">'+h+textField("note","差し戻し理由",500)+'<button>差し戻す</button></form>';
 if(row.state==="publishing"&&row.commit_sha)actions='<form method="post" action="/admin/events/reconcile">'+h+'<button>公開結果を照合</button></form>';
 if(!locked&&row.master_id)actions+='<details><summary>参加情報を運営が編集</summary>'+eventForm(row,"",allMasters.get(row.master_id),[])+'</details>';
 if(!locked&&row.was_public)actions+='<form method="post" action="/admin/events/remove">'+h+'<label><input type="checkbox" name="confirm" value="yes" required> 公開イベント・関連NEWSを取り下げる</label><button>掲載取り消し</button></form>';
 }else if(!locked){const exactMaster=allMasters.get(row.master_id)||[...allMasters.values()].find(m=>m.event_key===eventMasterKey(JSON.parse(row.payload)))||null;actions='<details><summary>登録内容を編集</summary>'+(!row.master_id&&exactMaster?'<p>既存の共通イベントに紐付けて保存できます。</p>':"")+eventForm(row,affiliation,exactMaster)+'</details><form method="post" action="/events/withdraw">'+h+'<button>'+(row.was_public?"辞退・掲載取り消し申請":"登録を取り下げる")+'</button></form>';}
 return '<article>'+(admin?'<p>メンバーID：'+esc(row.member_id)+'</p>':"")+eventSummary(row,admin)+(row.remove_requested?'<p>掲載取り消し希望</p>':"")+actions+'</article>';
 }).join("");
 return page(admin?"adminEvents":"events","",200,(admin?adminBack:memberBack)+(!admin&&extendedExportEnabled(env)?'<p><a href="/events/export">参加イベントをCSVで保存</a>（詳細・画像・運営コメントを除く）</p>':"")+(admin?'<p>承認された公開申請のみ公式HPへ反映します。ガチ走りの参加告知と選択した結果NEWSは同一コミットで作成します。</p><p>'+counts.map(c=>esc(eventStates[c.state])+'：'+esc(c.total)+'件').join(' / ')+'</p>'+masterJobs+(mediaIntakeEnabled(env)?'<details><summary>不要イベント画像の容量回収</summary><p>参照のない永続画像・不要な一時画像を1件ずつ処理します。公開証跡付き画像は復元を確認します。未確定アップロードは対象外です。</p><form method="post" action="/admin/events/media-cleanup"><label><input type="checkbox" name="confirm" value="yes" required> 容量回収を実行する</label><button name="storage" value="private">永続KVを1件処理</button><button name="storage" value="temporary">一時KVを1件処理</button></form></details>':"")+'<details><summary>新規イベントマスタ登録</summary>'+masterForm()+'</details>'+catalog+(selected?'<h2>参加メンバー追加</h2>'+eventForm(null,"",selected,adminAccounts)+bulkEventForm(selected,adminAccounts)+masterManagementForm(selected,[...allMasters.values()])+masterImageForm(selected,hasMasterImage):""):catalog+(selected?'<h2>既存イベントへの参加登録</h2>'+eventForm(null,affiliation,selected):"")+'<details><summary>該当イベントがない場合：新規イベント登録申請</summary>'+eventForm(null,affiliation)+'</details>')+(!admin?'<p><a href="/events'+(eventHistory?'':'?history=1')+'">'+(eventHistory?'開催中・開催予定へ戻る':'終了済みイベント・結果登録')+'</a></p>':"")+'<h2>'+(admin?'参加イベント一覧':eventHistory?'終了済みイベント・結果登録':'開催中・開催予定の参加イベント')+'</h2>'+(cards||(admin||eventHistory?'<p>登録はありません。</p>':'<p>開催中・開催予定の参加イベントはありません。</p>')));
}
async function saveEvent(env,session,f,path,admin=false){
 const db=env.DB,id=f.get("id")||"",revision=f.get("revision")||"";
 const accountId=admin?f.get("accountId"):session.id,eventId=id||crypto.randomUUID();
 if(admin&&(!productionReady(env)||!["/admin/events/add","/admin/events/edit"].includes(path)||(path.endsWith("/edit")?!id:!!id)||!safeId(accountId)||f.get("adminConfirm")!=="yes"))return json({error:"Admin participant registration unavailable"},403);
 if(id&&(!safeId(id)||!/^\d+$/.test(revision)))return json({error:"Invalid event"},400);
 let q;
 if(path==="/events/withdraw"){
 if(!id)return json({error:"Invalid event"},400);
 q=db.prepare("UPDATE participation_events SET state=CASE WHEN was_public=1 THEN 'pending' ELSE 'cancelled' END,remove_requested=was_public,revision=revision+1,actor_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND account_id=? AND revision=? AND state NOT IN ('publishing','cancelled') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') RETURNING 1 AS affected").bind(session.id,id,session.id,Number(revision),session.id);
 }else{
 const old=id?await db.prepare("SELECT * FROM participation_events WHERE id=? AND account_id=? AND revision=?").bind(id,accountId,Number(revision)).first():null;
 if(id&&(!old||["publishing","cancelled"].includes(old.state)))return json({error:"Event changed"},409);
 const requested=f.get("masterId")||"",masterId=old?.master_id||requested;
 if(requested&&(!safeId(requested)||old?.master_id&&old.master_id!==requested)||admin&&!masterId)return json({error:"Invalid event master"},400);
 const master=masterId?await masterLookup(db,masterId):null;if(masterId&&(!master||String(master.revision)!==f.get("masterRevision")))return json({error:"Event master unavailable or changed"},409);
 const common=master?{...masterFields(master),start:eventLocal(master.starts_at),end:eventLocal(master.ends_at)}:{};
 const e=eventPayload({get:k=>Object.hasOwn(common,k)?common[k]:f.get(k)}),visibility=f.get("visibility");if(!e||!["public","private"].includes(visibility))return json({error:"Invalid event fields"},400);
 if(old&&!old.master_id&&master&&eventMasterKey(JSON.parse(old.payload))!==eventMasterKey(e))return json({error:"Existing participation cannot switch to another event"},409);
 e.eventKey=eventMasterKey(e);
 if(!master&&!old){const match=await eventKeyLookup(db,e.eventKey);if(match)return eventCandidatePage(admin,[match]);const similar=await similarEventCandidates(db,e);if(similar.length)return eventCandidatePage(admin,similar);}
 if(!master&&visibility==="public"&&!old?.was_public){
 const existing=await db.prepare("SELECT id FROM participation_events WHERE master_id IS NULL AND state='pending' AND was_public=0 AND json_extract(payload,'$.eventKey')=? AND id<>? LIMIT 1").bind(e.eventKey,id).first();
 if(existing)return page("events","",409,memberBack+'<p>同じイベントの登録申請が審査中です。運営の確認後、登録済みイベントから参加登録してください。</p><p><a href="/events">戻る</a></p>');
 }
 const account=await db.prepare("SELECT id,member_id FROM accounts WHERE id=? AND role='member' AND status='active'").bind(accountId).first();
 if(!account)return json({error:"Member inactive"},403);
 if(admin&&!(await publishedMembers(env)).some(m=>m.id===account.member_id))return json({error:"Member not public"},409);
 const prior=(await db.prepare("SELECT id,json_remove(payload,'$.imageData') AS payload FROM participation_events WHERE member_id=? AND state<>'cancelled'").bind(account.member_id).all()).results;
 if(prior.some(r=>r.id!==id&&eventMasterKey(JSON.parse(r.payload))===e.eventKey))return json({error:"Already registered for this event"},409);
 if(visibility==="public"&&!eventExternalReady(e))return json({error:"External agency event publication permission required"},400);
 const state=visibility==="public"?"pending":"private";
 const file=f.get("image"),removeImage=f.get("removeImage")==="yes";
 if(file&&typeof file.arrayBuffer!=="function")return json({error:"Invalid image"},400);
 const previous=old?JSON.parse(old.payload):{};
 if(env.PORTAL_MEDIA_INTAKE_ENABLED==="true"||previous.imageRef){
  const enabled=mediaIntakeEnabled(env);
  if(env.PORTAL_MEDIA_INTAKE_ENABLED==="true"&&!enabled&&file?.size)return json({error:"Media storage unavailable; no legacy fallback"},503);
  try{
   const mod=await import("./event-media.mjs");
   Object.assign(e,await mod.eventImageForSave({db,kv:env.MEDIA_KV,actor:session.id,accountId,eventId,visibility,old,file,removeImage,enabled,imageMime,bytesBase64}));
  }catch{return json({error:"Image unavailable, invalid, expired or storage limit reached; select another image or explicitly remove it"},409);}
 }else{
 if(file?.size){
 if(removeImage||file.size>524288)return json({error:"Invalid image or size"},400);
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=imageMime(bytes);
 if(!mime||mime!==file.type)return json({error:"Unsupported image structure, metadata or dimensions"},400);
 e.imageData=bytesBase64(bytes);e.imageMime=mime;
 }else if(id&&!removeImage){
 const previous=JSON.parse(old.payload);
 if(previous.imageMime&&previous.imageData){e.imageMime=previous.imageMime;e.imageData=previous.imageData;}
 }
 }
 if(id)q=db.prepare("UPDATE participation_events SET payload=?,master_id=?,state=CASE WHEN was_public=1 THEN 'pending' ELSE ? END,remove_requested=CASE WHEN was_public=1 AND ?='private' THEN 1 ELSE 0 END,revision=revision+1,note='',actor_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND account_id=? AND revision=? AND state NOT IN ('publishing','cancelled') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role=? AND status='active') AND (? IS NULL OR EXISTS(SELECT 1 FROM event_masters WHERE id=? AND revision=? AND merged_into IS NULL)) RETURNING 1 AS affected").bind(JSON.stringify(e),masterId||null,state,state,session.id,id,accountId,Number(revision),accountId,session.id,admin?"admin":"member",masterId||null,masterId||null,master?.revision||0);
 else q=db.prepare("INSERT INTO participation_events(id,account_id,member_id,payload,state,actor_id,master_id) SELECT ?,id,member_id,?,?,?,? FROM accounts WHERE id=? AND role='member' AND status='active' AND (SELECT COUNT(*) FROM participation_events WHERE account_id=? AND state<>'cancelled')<100 AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role=? AND status='active') AND (? IS NULL OR EXISTS(SELECT 1 FROM event_masters WHERE id=? AND revision=? AND merged_into IS NULL)) RETURNING 1 AS affected").bind(eventId,JSON.stringify(e),state,session.id,masterId||null,accountId,accountId,session.id,admin?"admin":"member",masterId||null,masterId||null,master?.revision||0);
 }
 try{if(!oneAffected(await q.all()))return json({error:"Event changed or unavailable"},409);}catch{return json({error:"Duplicate event or conflicting registration"},409);}
 return redirect(admin?"/admin/events":"/events");
}
async function eventPublish(env,session,f,path){
 const db=env.DB,id=f.get("id"),revision=f.get("revision"),note=path==="/admin/events/remove"?"":getText(f,"note",500);
 if(!safeId(id)||!/^\d+$/.test(revision))return json({error:"Invalid event"},400);
 if(path==="/admin/events/return"){
 if(!note)return json({error:"Review reason required"},400);
 const changed=await db.prepare("UPDATE participation_events SET state='returned',note=?,revision=revision+1,actor_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND state='pending' AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected").bind(note,session.id,id,Number(revision),session.id).all();
 return oneAffected(changed)?redirect("/admin/events"):json({error:"Event changed"},409);
 }
 if(path==="/admin/events/reconcile"){
 const row=await db.prepare("SELECT * FROM participation_events WHERE id=? AND revision=? AND state='publishing'").bind(id,Number(revision)).first();
 if(!row||!shaValid(row.commit_sha)||(!publicationReady(env)&&!reconciliationReady(env)))return json({error:"No reconcilable publication"},409);
 const c=await gitCall(env,"/compare/"+row.commit_sha+"...main");
 if(c.behind_by!==0||!["ahead","identical"].includes(c.status)||c.merge_base_commit?.sha!==row.commit_sha)return json({error:"Commit unconfirmed; keep locked"},409);
 await finishEvent(db,row);return redirect("/admin/events");
 }
 if(!publicationReady(env)||f.get("confirm")!=="yes"||note===null)return json({error:"Publication unavailable"},403);
 const row=await db.prepare("SELECT * FROM participation_events WHERE id=? AND revision=? AND state NOT IN ('publishing','cancelled')").bind(id,Number(revision)).first();
 if(!row||!(path==="/admin/events/remove"?row.was_public:row.state==="pending"))return json({error:"Event unavailable"},409);
 const remove=path==="/admin/events/remove"||row.remove_requested===1;
 if(!remove&&!row.master_id)return json({error:"Register or link the common event master before publication"},409);
 const lock=await db.prepare("UPDATE participation_events SET state='publishing',previous_state=state,remove_requested=?,note=?,actor_id=?,commit_sha=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND state=? AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active') RETURNING 1 AS affected").bind(Number(remove),note,session.id,id,Number(revision),row.state,session.id).all();
 if(!oneAffected(lock))return json({error:"Event changed"},409);
 let attempted=false;
 try{
 const head=await gitHead(env),[events,news,talents]=await Promise.all(["events","news","talents"].map(k=>githubDataset(env,k,head.sha)));
 const e=JSON.parse(row.payload),member=talents.data.find(t=>t.id===row.member_id&&t.published===true);
 if(!remove){const master=await masterLookup(db,row.master_id);if(!master||eventMasterKey(e)!==master.event_key)throw Error("Event master mismatch");Object.assign(e,masterFields(master));}
 if(!remove&&!member)throw Error("Member not public");
 if(!remove&&!eventExternalReady(e))throw Error("External agency event needs updated permission and organizer");
 const active=await db.prepare("SELECT id FROM accounts WHERE id=? AND role='member' AND status='active' AND member_id=?").bind(row.account_id,row.member_id).first();
 if(!remove&&!active)throw Error("Member inactive");
 const newsId="event-"+id,resultId="event-result-"+id,oldNews=news.data.find(n=>n.id===newsId),oldResult=news.data.find(n=>n.id===resultId),oldEvent=events.data.find(x=>x.id===id),nextEvents=events.data.filter(x=>x.id!==id),nextNews=news.data.filter(n=>n.id!==newsId&&n.id!==resultId),imageEntries=[];
 const oldPath=oldEvent?.image;
 const allowedPath=p=>typeof p==="string"&&["png","jpg","webp"].some(ext=>p==="assets/images/events/"+id+"."+ext);
 let imagePath="";
 if(!remove){
 const {imageData,imageMime:storedMime}=e;
 const item={id,memberId:row.member_id,published:true,masterId:row.master_id,title:e.title,goal:e.goal,message:e.message,result:e.result,url:e.url,start:e.start,end:e.end,style:e.style,kind:e.kind,organizer:e.organizer||""};
 const commonImage=await stageMasterImage(env,row.master_id);if(commonImage){item.masterImage=commonImage.path;imageEntries.push(commonImage);}
 if(imageData||e.imageRef){
 let bytes,encoded=imageData;
 if(e.imageRef){
 const media=await import("./event-media.mjs"),image=await media.readBoundEventImage(db,env.MEDIA_KV,{...row,revision:Number(revision)+1},media.readEventPublicImage);
 if(!image)throw Error("Event image unavailable or expired");bytes=image.bytes;encoded=bytesBase64(bytes);
 }else bytes=Uint8Array.from(atob(imageData),c=>c.charCodeAt(0));
 const mime=imageMime(bytes,5242880),ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[mime];
 if(!ext||mime!==storedMime)throw Error("Invalid event image");
 imagePath="assets/images/events/"+id+"."+ext;item.image=imagePath;
 imageEntries.push({path:imagePath,mode:"100644",type:"blob",sha:await gitBlob(env,encoded)});
 }
 if(e.style==="serious"){
 item.newsId=newsId;const period=eventLocal(e.start).replace("T"," ")+" ～ "+eventLocal(e.end).replace("T"," ")+" JST";
 const body="架空事務所 ぽっぽーのメンバーである"+member.name+"が「"+e.title+"」に参加します。\n\n開催期間："+period+eventOrganizerText(e)+(e.goal?"\n目標："+e.goal:"")+(e.message?"\n\n本人からのメッセージ\n"+e.message:"")+eventExternalNotice(e)+"\n\n皆さまの温かい応援をよろしくお願いいたします。";
 nextNews.push({id:newsId,published:true,date:oldNews?.date||jstDate(),category:"イベント参加",memberIds:[row.member_id],title:member.name+" イベント参加のお知らせ",summary:e.title,body});
 }
 const resultOptions=eventResultOptions(e,f);
 if(e.result){item.resultNewsApproved=resultOptions.news;item.resultActivityApproved=resultOptions.activity;}
 if(resultOptions.news){
 item.resultNewsId=resultId;
 nextNews.push({id:resultId,published:true,date:oldResult?.date||jstDate(),category:"イベント結果",memberIds:[row.member_id],title:member.name+" イベント結果のお知らせ",summary:e.title+" / "+e.result,body:member.name+"が参加した「"+e.title+"」の結果をお知らせします。"+eventOrganizerText(e)+"\n\n結果："+e.result+eventExternalNotice(e)+"\n\n応援いただいた皆さま、ありがとうございました。"});
 }
 nextEvents.push(item);}
 if(allowedPath(oldPath)&&oldPath!==imagePath)imageEntries.push({path:oldPath,mode:"100644",type:"blob",sha:null});
 const blobs=await Promise.all([nextEvents,nextNews].map(v=>gitBlob(env,encodeGitHubJson(v))));
 const tree=await gitCall(env,"/git/trees","POST",{base_tree:head.tree,tree:[...["events","news"].map((k,i)=>({path:"data/"+k+".json",mode:"100644",type:"blob",sha:blobs[i]})),...imageEntries]});
 if(!shaValid(tree.sha))throw Error("Invalid tree");
 const commit=await gitCall(env,"/git/commits","POST",{message:"Publish approved participation event",tree:tree.sha,parents:[head.sha]});
 if(!shaValid(commit.sha))throw Error("Invalid commit");
 const saved=await db.prepare("UPDATE participation_events SET commit_sha=? WHERE id=? AND revision=? AND state='publishing' AND commit_sha IS NULL RETURNING 1 AS affected").bind(commit.sha,id,Number(revision)+1).all();
 if(!oneAffected(saved)||(await gitHead(env)).sha!==head.sha)throw Error("Publication changed");
 const actor=await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(session.id).first();
 if(!actor||(!remove&&!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='member' AND status='active' AND member_id=?").bind(row.account_id,row.member_id).first()))throw Error("Account inactive");
 attempted=true;const result=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:commit.sha,force:false});
 if(result.object?.sha!==commit.sha)throw Error("Unconfirmed ref");
 await finishEvent(db,{id,revision:Number(revision)+1,commit_sha:commit.sha,remove_requested:Number(remove)});return redirect("/admin/events");
 }catch{
 if(!attempted)await db.prepare("UPDATE participation_events SET state=previous_state,commit_sha=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='publishing' AND revision=?").bind(id,Number(revision)+1).run();
 return json({error:attempted?"Publication unconfirmed; reconcile before retry":"Publication stopped before branch update"},409);
 }
}
async function finishEvent(db,row){
 const done=await db.prepare("UPDATE participation_events SET state=?,was_public=?,remove_requested=0,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND state='publishing' AND commit_sha=? RETURNING 1 AS affected").bind(row.remove_requested?"cancelled":"published",row.remove_requested?0:1,row.id,row.revision,row.commit_sha).all();
 if(!oneAffected(done))throw Error("Event state unconfirmed");
}


const CMS_EVENT_ORIGIN="https://rinseishirasu.github.io";
// Explicit single-origin cutover; never broaden the CMS authorization boundary.
export function cmsEventOrigin(env){
 const value=env.PORTAL_CMS_PUBLIC_ORIGIN;
 return value===undefined||value===""||value===CMS_EVENT_ORIGIN?CMS_EVENT_ORIGIN:value==="https://poppoo.jp"?value:null;
}
const cmsEventsEnabled=env=>productionReady(env)&&env.PORTAL_CMS_EVENTS_ENABLED==="true"&&cmsEventOrigin(env)!==null;
const cmsChallenge=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const CMS_EVENT_ACTIONS=Object.freeze({"master-create":"/admin/events/master-create","master-link":"/admin/events/master-link","master-edit":"/admin/events/master-edit","master-merge":"/admin/events/master-merge","master-image-save":"/admin/events/master-image-save","bulk-add":"/admin/events/bulk-add","add":"/admin/events/add","edit":"/admin/events/edit","publish":"/admin/events/publish","return":"/admin/events/return","remove":"/admin/events/remove"});
function cmsEventCors(response,origin){
 const h=new Headers(response.headers);h.set("Access-Control-Allow-Origin",origin);h.set("Access-Control-Allow-Methods","GET, POST, OPTIONS");h.set("Access-Control-Allow-Headers","Authorization, Content-Type");h.set("Vary","Origin");h.set("Cache-Control","no-store");return new Response(response.body,{status:response.status,headers:h});
}
async function cmsConnectPage(request,env,url){
 const challenge=url.searchParams.get("challenge");
 if(!cmsEventsEnabled(env)||!cmsChallenge(challenge))return json({error:"CMS event management unavailable"},403);
 const session=await readSession(env.DB,cookie(request));
 if(session?.role==="admin")return page("adminEvents","",200,'<h2>公式HP Adminとの接続</h2><p>公式HP Adminのイベント管理に限り、最大10分間の操作権限を付与します。GitHubへのログイン権限やポータルの全機能を共有するものではありません。</p><form method="post" action="/admin/events/connect">'+hInput("challenge",challenge)+'<label><input type="checkbox" name="confirm" value="yes" required> 公式HPのイベント管理画面へ接続する</label><button>接続を許可</button></form>');
 if(session)return json({error:"Administrator account required; sign out of the member portal first"},403);
 const p=page("login","公式HP Adminとの接続にはポータル管理者認証が必要です。"),html=await p.text();
 return new Response(html.replace('action="/login"','action="/login?cms='+challenge+'"').replace('</main>','<p><a href="/admin/events/connect?challenge='+challenge+'">既存のポータルログインを確認する</a></p></main>'),{status:p.status,headers:p.headers});
}
async function grantCmsEventSession(env,session,request,f){
 const challenge=f.get("challenge"),db=env.DB;
 if(!cmsEventsEnabled(env)||session?.role!=="admin"||!cmsChallenge(challenge)||f.get("confirm")!=="yes")return json({error:"CMS connection unavailable"},403);
 const parent=await digest(cookie(request)),token=randomToken(),hash=await digest(token),expires=now()+600;
 const inserted=await db.prepare("INSERT INTO cms_event_sessions(token_hash,parent_hash,expires_at) SELECT ?,s.token_hash,MIN(?,s.expires_at) FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>? AND s.created_at>datetime('now','-1 hour') AND a.id=? AND a.role='admin' AND a.status='active' ON CONFLICT(parent_hash) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at RETURNING 1 AS affected").bind(hash,expires,parent,now(),session.id).all();
 if(!oneAffected(inserted))return json({error:"Session expired"},403);
 try{await audit(db,session.id,"event.cms.connect",session.id);}catch{}
 const nonce=randomToken(),payload=JSON.stringify({type:"POPPOO_EVENT_AUTH",challenge,token,expires}).replace(/</g,"\\u003c");
 return new Response('<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>イベント管理への接続</title><p>接続を許可しました。公式HP Adminへ戻ってください。</p><script nonce="'+nonce+'">if(window.opener){window.opener.postMessage('+payload+',"'+cmsEventOrigin(env)+'");window.close();}</script></html>',{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'nonce-"+nonce+"'; frame-ancestors 'none'; base-uri 'none'","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex,nofollow"}});
}
async function cmsEventSession(db,request){
 const token=(request.headers.get("Authorization")||"").match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!token)return null;const hash=await digest(token),t=now();
 const row=await db.prepare("SELECT a.id,a.member_id,a.role,c.token_hash AS cms_hash FROM cms_event_sessions c JOIN sessions s ON s.token_hash=c.parent_hash JOIN accounts a ON a.id=s.account_id WHERE c.token_hash=? AND c.expires_at>? AND s.expires_at>? AND s.created_at>datetime('now','-1 hour') AND a.role='admin' AND a.status='active'").bind(hash,t,t).first();
 return row||null;
}
async function cmsEventList(env,url){
 const db=env.DB,q=eventNormalize(String(url.searchParams.get("q")||"").slice(0,150)),id=url.searchParams.get("master"),selected=safeId(id)?id:"";
 const masters=(await db.prepare("SELECT m.id,m.title,m.kind,m.organizer,m.starts_at,m.ends_at,m.url,m.revision,COALESCE(i.revision,0) AS image_revision,CASE WHEN i.removed=0 THEN 1 ELSE 0 END AS has_image FROM event_masters m LEFT JOIN event_master_images i ON i.master_id=m.id WHERE m.merged_into IS NULL AND (m.id=? OR ?='' OR instr(json_extract(m.event_key,'$[0]'),?)>0 OR instr(json_extract(m.event_key,'$[2]'),?)>0) ORDER BY (m.id=?) DESC,m.starts_at DESC LIMIT 100").bind(selected,q,q,q,selected).all()).results;
 const rows=(await db.prepare("SELECT id,account_id,member_id,master_id,revision,state,was_public,remove_requested,note,json_remove(payload,'$.imageData') AS payload FROM participation_events WHERE "+(selected?"master_id=?":"master_id IS NULL")+" ORDER BY (state='pending') DESC,updated_at DESC LIMIT 200").bind(...(selected?[selected]:[])).all()).results;
 const registry=new Map((await publishedMembers(env)).map(m=>[m.id,m.name])),accounts=(await db.prepare("SELECT id,member_id FROM accounts WHERE role='member' AND status='active' ORDER BY member_id").all()).results;
 const members=accounts.filter(a=>registry.has(a.member_id)).map(a=>({id:a.id,member_id:a.member_id,name:registry.get(a.member_id)}));
 return json({masters,members,participants:rows.map(r=>{const p=JSON.parse(r.payload);return {id:r.id,account_id:r.account_id,member_id:r.member_id,memberName:registry.get(r.member_id)||r.member_id,master_id:r.master_id,revision:r.revision,state:r.state,was_public:r.was_public,remove_requested:r.remove_requested,note:r.note,title:p.title,kind:p.kind,organizer:p.organizer,start:p.start,end:p.end,url:p.url,style:p.style,goal:p.goal,message:p.message,result:p.result,externalPermission:p.externalPermission===true,hasImage:!!p.imageMime};}),publicationEnabled:publicationReady(env)});
}
async function cmsEventAPI(request,env,url){
 const origin=cmsEventOrigin(env);
 if(!origin||request.headers.get("Origin")!==origin)return json({error:"Origin rejected"},403);
 const wrap=response=>cmsEventCors(response,origin);
 if(request.method==="OPTIONS")return wrap(new Response(null,{status:204}));
 try{
 if(!cmsEventsEnabled(env))return wrap(json({error:"CMS event management disabled"},503));
 const session=await cmsEventSession(env.DB,request);if(!session)return wrap(json({error:"CMS session expired"},401));
 if(!await limit(env.DB,"cms-event:"+session.id,120))return wrap(json({error:"Too many requests"},429));
 if(request.method==="GET"&&url.pathname==="/cms/events")return wrap(await cmsEventList(env,url));
 if(request.method!=="POST")return wrap(json({error:"Not found"},404));
 const op=url.pathname.slice("/cms/events/".length);
 if(op==="disconnect"){await env.DB.prepare("DELETE FROM cms_event_sessions WHERE token_hash=?").bind(session.cms_hash).run();return wrap(json({ok:true}));}
 if(!Object.hasOwn(CMS_EVENT_ACTIONS,op))return wrap(json({error:"Operation unavailable"},404));
 const type=request.headers.get("Content-Type")||"",multipart=type.startsWith("multipart/form-data;");
 if(!multipart&&!type.startsWith("application/x-www-form-urlencoded"))return wrap(json({error:"Invalid content type"},400));
 const reader=request.body?.getReader(),chunks=[];let size=0;
 if(reader)while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>(multipart?540672:32768)){await reader.cancel();return wrap(json({error:"Request too large"},413));}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 const f=multipart?await new Request(request.url,{method:"POST",headers:{"Content-Type":type},body:bytes}).formData():new URLSearchParams(new TextDecoder().decode(bytes));
 const path=CMS_EVENT_ACTIONS[op];let response;
 if(op==="master-create"||op==="master-link")response=await createEventMaster(env,session,f,op==="master-link");
 else if(op==="master-edit"||op==="master-merge")response=await mutateEventMaster(env,session,f,path);
 else if(op==="master-image-save")response=await saveMasterImage(env,session,f);
 else if(op==="bulk-add")response=await bulkEventAdd(env,session,f);
 else if(op==="add"||op==="edit")response=await saveEvent(env,session,f,path,true);
 else response=await eventPublish(env,session,f,path);
 if(response.status===303)return wrap(json({ok:true}));
 if((response.headers.get("Content-Type")||"").startsWith("application/json"))return wrap(response);
 return wrap(json({error:"Registration stopped; check existing events and review details in ADMIN CENTER."},response.status>=400?response.status:409));
 }catch{return wrap(json({error:"Event operation unavailable"},503));}
}


const managementEnabled=env=>env.PORTAL_MANAGEMENT_ENABLED==="true";
const managementAssignmentActor=async(db,session)=>session?.role==="admin"&&!!await db.prepare("SELECT 1 FROM management_assignment_actors WHERE id=?").bind(session.id).first();



async function managementArchivePage(env,session,url){
 if(!managementEnabled(env)||!productionReady(env)||session?.role!=="member")return json({error:"Forbidden"},403);
 const db=env.DB,raw=url.searchParams.get("offset")??"0",tab=url.searchParams.get("tab")??"contact";
 if(!/^[0-9]{1,6}$/.test(raw)||Number(raw)>100000||!["contact","cases"].includes(tab)||["offset","tab"].some(k=>url.searchParams.getAll(k).length>1))return json({error:"Invalid page"},400);
 if(tab==="cases"&&!followupsEnabled(env))return json({error:"Forbidden"},403);
 const offset=Number(raw),base="/management/archive?tab="+tab,caseMode=tab==="cases",withOutcome=meetingOutcomesEnabled(env);
 const current=await managersForMember(db,session.id);
 const handover=current.map(x=>'<a href="'+esc(managementContactUrl(session.id,x.manager_id,x.slot)+"#member-handover")+'">'+esc(x.slot==="primary"?"主担当":"副担当")+'へ引継ぎ事項を送る</a>').join("　");
 const tabs=followupsEnabled(env)?'<p><a href="/management/archive?tab=contact">連絡・面談履歴</a>　<a href="/management/archive?tab=cases">相談案件履歴</a></p>':"";
 let rows,cards;
 if(caseMode){
 rows=(await db.prepare("SELECT c.slot,c.assignment_revision,c.title,c.body,c.state,c.note,c.updated_at FROM management_cases c JOIN accounts a ON a.id=c.member_id AND a.status='active' AND a.role='member' WHERE c.member_id=? ORDER BY c.updated_at DESC,c.id DESC LIMIT 101 OFFSET ?").bind(session.id,offset).all()).results;
 cards=rows.slice(0,100).map(c=>'<article><strong>'+esc(c.title)+'</strong><p>'+esc(c.slot==="primary"?"主担当":"副担当")+' / 担当期間 '+esc(c.assignment_revision)+' / '+esc(managementCaseStates[c.state])+'</p><pre>'+esc(c.body)+'</pre>'+(c.note?'<p>最終対応メモ：'+esc(c.note)+'</p>':"")+'<small>'+esc(displayJst(c.updated_at))+'</small></article>').join("");
 }else{
 rows=(await db.prepare("SELECT r.sender_id,r.manager_id,r.slot,r.assignment_revision,r.kind,r.body,r.meeting_at,r.created_at"+(withOutcome?",o.state AS outcome_state,o.note AS outcome_note":"")+" FROM management_contact_records r JOIN accounts a ON a.id=r.member_id AND a.status='active' AND a.role='member'"+(withOutcome?" LEFT JOIN management_meeting_outcomes o ON o.record_id=r.id":"")+" WHERE r.member_id=? ORDER BY r.created_at DESC,r.id DESC LIMIT 101 OFFSET ?").bind(session.id,offset).all()).results;
 cards=rows.slice(0,100).map(x=>'<article><strong>'+esc({message:"メッセージ",meeting:"面談予定",meeting_record:"共有面談記録"}[x.kind])+' / '+(x.sender_id===session.id?"自分":"当時の担当者")+'</strong><p>'+esc(x.slot==="primary"?"主担当":"副担当")+' / 担当期間 '+esc(x.assignment_revision)+'</p>'+(x.meeting_at?'<p>'+esc(x.meeting_at)+' JST</p>':"")+'<pre>'+esc(x.body)+'</pre>'+(x.outcome_state?'<p>'+esc(managementMeetingLabels[x.outcome_state])+'：'+esc(x.outcome_note)+'</p>':"")+'<small>'+esc(displayJst(x.created_at))+'</small></article>').join("");
 }
 const pager=(offset?'<a href="'+esc(base+"&offset="+Math.max(0,offset-100))+'">前のページ</a> ':"")+(rows.length>100&&offset<100000?'<a href="'+esc(base+"&offset="+(offset+100))+'">次のページ</a>':"");
 return page("myManagers","",200,'<p><a href="/my-managers">担当者一覧へ戻る</a></p><h2>'+ (caseMode?"自分の相談案件履歴":"自分の連絡・面談履歴")+'</h2><p>担当終了後も本人のみ確認できます。新担当者に自動共有されません。</p>'+tabs+'<section><h3>引継ぎ事項</h3><p>必要な内容だけを自分で選び、現在の担当者へ送信できます。過去の記録は自動転送されません。</p><p>'+(handover||"現在の担当者が未設定です。")+'</p></section>'+ (cards||"<p>記録はありません。</p>")+pager,"member");
}

async function managementContactScope(db,session,member,manager,slot){
 if(!session||!safeId(member)||!safeId(manager)||!["primary","deputy"].includes(slot)||![member,manager].includes(session.id))return null;
 return db.prepare("SELECT member_id,manager_id,slot,revision FROM management_active_assignments WHERE member_id=? AND manager_id=? AND slot=?").bind(member,manager,slot).first();
}
const handoverEnabled=env=>productionReady(env)&&managementEnabled(env)&&env.PORTAL_HANDOVER_ENABLED==="true";
const handoverStates={pending:"確認待ち",acknowledged:"確認済み・対応中",completed:"対応完了",withdrawn:"共有取下げ"};
const handoverUrl=(member,manager,slot)=>"/management/handover?member="+encodeURIComponent(member)+"&manager="+encodeURIComponent(manager)+"&slot="+encodeURIComponent(slot);
async function handoverPage(env,session,url){
 if(!handoverEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,member=url.searchParams.get("member"),manager=url.searchParams.get("manager"),slot=url.searchParams.get("slot");
 if(!safeId(member)||!safeId(manager)||!["primary","deputy"].includes(slot)||["member","manager","slot"].some(k=>url.searchParams.getAll(k).length!==1))return json({error:"Invalid scope"},400);
 const owner=session.role==="member"&&session.id===member,scope=await managementContactScope(db,session,member,manager,slot);
 if(!owner&&!scope)return json({error:"Not found"},404);
 const base=handoverUrl(member,manager,slot),fields=hInput("member",member)+hInput("manager",manager)+hInput("slot",slot);
 const rows=(await db.prepare("SELECT h.* FROM management_handover_items h WHERE h.member_id=? AND h.manager_id=? AND h.slot=?"+(owner?"":" AND h.state<>'withdrawn' AND EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=h.member_id AND x.manager_id=h.manager_id AND x.slot=h.slot AND x.revision=h.assignment_revision)")+" ORDER BY h.created_at DESC,h.id DESC LIMIT 100").bind(member,manager,slot).all()).results;
 const create=owner&&scope?'<form method="post" action="/management/handover">'+fields+hInput("assignment_revision",scope.revision)+hInput("action","create")+inputField("title","引継ぎ事項",150)+textField("body","現在の担当者に共有する内容",2000)+'<label><input type="checkbox" name="confirm" value="yes" required>選択した担当者にこの内容を共有します</label><button>引継ぎ事項を登録</button></form>':"";
 const cards=rows.map(h=>{const action=owner?(h.state!=="withdrawn"?"withdraw":""):h.state==="pending"?"acknowledge":h.state==="acknowledged"?"complete":"";
 return '<article><h3>'+esc(h.title)+'</h3><p>'+esc(handoverStates[h.state])+(owner&&h.assignment_revision!==scope?.revision?' / 過去の担当期間（担当者には非表示）':"")+'</p><pre>'+esc(h.body)+'</pre><small>'+esc(displayJst(h.updated_at))+'</small>'+(action?'<form method="post" action="/management/handover">'+fields+hInput("id",h.id)+hInput("revision",h.revision)+hInput("action",action)+'<button>'+({withdraw:"共有を取り下げる",acknowledge:"確認しました",complete:"対応完了"})[action]+'</button></form>':"")+'</article>';}).join("");
 if(!owner&&(await managementContactScope(db,session,member,manager,slot))?.revision!==scope.revision)return json({error:"Not found"},404);
 return page(owner?"myManagers":"managerCenter","",200,'<p><a href="'+(owner?"/my-managers":"/manager")+'">担当者一覧へ戻る</a></p><h2>引継ぎ事項・確認管理</h2><p>本人が選択した内容のみ共有します。過去の連絡・面談・相談は自動転送しません。担当変更や共有取下げ後は担当者から閲覧できなくなります。</p>'+create+'<h3>引継ぎ履歴（最新100件）</h3>'+(cards||"<p>引継ぎ事項はありません。</p>"),session.role);
}
async function saveHandover(env,session,request,form){
 if(!handoverEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,member=form.get("member"),manager=form.get("manager"),slot=form.get("slot"),action=form.get("action"),owner=session.role==="member"&&session.id===member;
 if(!safeId(member)||!safeId(manager)||!["primary","deputy"].includes(slot)||!["create","withdraw","acknowledge","complete"].includes(action))return json({error:"Invalid handover"},400);
 const scope=await managementContactScope(db,session,member,manager,slot);
 if(!owner&&!scope)return json({error:"Not found"},404);
 const auth=[session.id,await digest(cookie(request))],guard=projectSessionGuard;
 const active="EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=? AND x.manager_id=? AND x.slot=? AND x.revision=?)";
 let q;
 if(action==="create"){
 if(!owner||!scope||form.get("confirm")!=="yes")return json({error:"Confirmation and current assignment required"},403);
 const title=getText(form,"title",150,true),body=getText(form,"body",2000,true);
 if(!title||!body)return json({error:"Invalid handover"},400);
 if(form.get("assignment_revision")!==String(scope.revision))return json({error:"Assignment changed"},409);
 q=db.prepare("INSERT INTO management_handover_items(id,member_id,manager_id,slot,assignment_revision,title,body,state,actor_id) SELECT ?,?,?,?,?,?,?,'pending',? WHERE "+guard+" AND "+active+" AND (SELECT COUNT(*) FROM management_handover_items WHERE member_id=?)<500 RETURNING 1 AS affected").bind(crypto.randomUUID(),member,manager,slot,scope.revision,title,body,session.id,...auth,member,manager,slot,scope.revision,member);
 }else{
 const id=form.get("id"),rev=form.get("revision");
 if(!safeId(id)||!/^\d{1,9}$/.test(rev||"")||Number(rev)<1)return json({error:"Invalid handover revision"},400);
 if(action==="withdraw"?!owner:owner||session.id!==manager||!scope)return json({error:"Forbidden"},403);
 const state=action==="withdraw"?"withdrawn":action==="acknowledge"?"acknowledged":"completed";
 const where=action==="withdraw"?"state<>'withdrawn'":"state='"+(action==="acknowledge"?"pending":"acknowledged")+"' AND assignment_revision=? AND "+active;
 q=db.prepare("UPDATE management_handover_items SET state=?,revision=revision+1,actor_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND member_id=? AND manager_id=? AND slot=? AND revision=? AND "+guard+" AND "+where+" RETURNING 1 AS affected").bind(state,session.id,id,member,manager,slot,Number(rev),...auth,...(action==="withdraw"?[]:[scope.revision,member,manager,slot,scope.revision]));
 }
 return oneAffected(await q.all())?redirect(handoverUrl(member,manager,slot)):json({error:"Handover changed or unavailable"},409);
}
const meetingOutcomesEnabled=env=>productionReady(env)&&managementEnabled(env)&&env.PORTAL_MANAGEMENT_MEETING_OUTCOMES_ENABLED==="true";
const jstMinute=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,16);
const managementMeetingLabels={held:"実施済み",cancelled:"中止"};
async function saveManagementMeetingOutcome(env,session,request,form){
 if(!meetingOutcomesEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,id=form.get("record"),state=form.get("state"),note=getText(form,"note",1000,true);
 if(!safeId(id)||!Object.hasOwn(managementMeetingLabels,state)||!note)return json({error:"Invalid meeting outcome"},400);
 const scope=await managementContactScope(db,session,form.get("member"),session.id,form.get("slot"));
 if(!scope)return json({error:"Not found"},404);
 if(String(scope.revision)!==form.get("revision"))return json({error:"Assignment changed"},409);
 const q=db.prepare("INSERT INTO management_meeting_outcomes(record_id,actor_id,state,note) SELECT r.id,?,?,? FROM management_contact_records r JOIN management_active_assignments x ON x.member_id=r.member_id AND x.manager_id=r.manager_id AND x.slot=r.slot AND x.revision=r.assignment_revision JOIN sessions s ON s.account_id=x.manager_id JOIN accounts a ON a.id=x.manager_id WHERE r.id=? AND r.kind='meeting' AND r.member_id=? AND r.manager_id=? AND r.slot=? AND r.assignment_revision=? AND s.token_hash=? AND s.expires_at>unixepoch() AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')) AND (?='cancelled' OR r.meeting_at<=?) ON CONFLICT(record_id) DO NOTHING RETURNING 1 AS affected").bind(session.id,state,note,id,scope.member_id,session.id,scope.slot,scope.revision,await digest(cookie(request)),state,jstMinute());
 try{if(!oneAffected(await q.all()))return json({error:"Meeting unavailable or already closed"},409);}catch(error){if(!/constraint|meeting outcome unavailable/i.test(String(error)+" "+String(error.cause)))throw error;return json({error:"Meeting outcome rejected"},409);}
 return redirect(managementContactUrl(scope.member_id,session.id,scope.slot));
}
const followupsEnabled=env=>productionReady(env)&&managementEnabled(env)&&env.PORTAL_MANAGEMENT_FOLLOWUPS_ENABLED==="true";
const followupIntervals=[0,7,14,30,60,90],managementCaseStates={open:"受付",doing:"対応中",closed:"対応完了"};
const followupUrl=(member,manager,slot)=>"/management/followups?member="+encodeURIComponent(member)+"&manager="+encodeURIComponent(manager)+"&slot="+encodeURIComponent(slot);
const followupGuard=`EXISTS(SELECT 1 FROM management_active_assignments x JOIN sessions s ON s.account_id=? JOIN accounts a ON a.id=s.account_id WHERE x.member_id=? AND x.manager_id=? AND x.slot=? AND x.revision=? AND s.account_id IN(x.member_id,x.manager_id) AND s.token_hash=? AND s.expires_at>unixepoch() AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')))`;
async function managementFollowupsPage(env,session,url){
 if(!followupsEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,scope=await managementContactScope(db,session,url.searchParams.get("member"),url.searchParams.get("manager"),url.searchParams.get("slot"));
 if(!scope)return json({error:"Not found"},404);
 const manager=session.id===scope.manager_id,args=[scope.member_id,scope.manager_id,scope.slot,scope.revision],base=followupUrl(...args.slice(0,3));
 const raw=url.searchParams.get("offset")??"0";if(!/^[0-9]{1,6}$/.test(raw))return json({error:"Invalid page"},400);const offset=Number(raw);
 const cycle=await db.prepare("SELECT c.interval_days,c.anchor_date,c.revision,date(c.anchor_date,'+'||c.interval_days||' days') AS target FROM management_review_cycles c JOIN management_active_assignments x ON x.member_id=c.member_id AND x.manager_id=c.manager_id AND x.slot=c.slot AND x.revision=c.assignment_revision WHERE c.member_id=? AND c.manager_id=? AND c.slot=? AND c.assignment_revision=?").bind(...args).first();
 const rows=(await db.prepare("SELECT c.id,c.title,c.body,c.state,c.note,c.revision,c.updated_at FROM management_cases c JOIN management_active_assignments x ON x.member_id=c.member_id AND x.manager_id=c.manager_id AND x.slot=c.slot AND x.revision=c.assignment_revision WHERE c.member_id=? AND c.manager_id=? AND c.slot=? AND c.assignment_revision=? ORDER BY (c.state='closed'),c.updated_at DESC,c.id DESC LIMIT 51 OFFSET ?").bind(...args,offset).all()).results;
 if(!await db.prepare("SELECT 1 FROM management_active_assignments WHERE member_id=? AND manager_id=? AND slot=? AND revision=?").bind(...args).first())return json({error:"Not found"},404);
 const fields=hInput("member",scope.member_id)+hInput("manager",scope.manager_id)+hInput("slot",scope.slot)+hInput("assignment_revision",scope.revision);
 const cycleForm=manager?'<form method="post" action="/management/followups">'+fields+hInput("action","cycle")+hInput("revision",cycle?.revision||0)+'<label>面談間隔<select name="interval">'+followupIntervals.map(n=>'<option value="'+n+'"'+(n===(cycle?.interval_days||0)?" selected":"")+'>'+(n?n+"日ごと":"設定なし")+'</option>').join("")+'</select></label><label>基準日（JST）<input type="date" name="anchor" value="'+esc(cycle?.anchor_date||jstDate())+'" required></label><button>面談間隔を保存</button></form>':"";
 const create='<form method="post" action="/management/followups">'+fields+hInput("action","create")+hInput("id",crypto.randomUUID())+inputField("title","相談件名",150,"")+textField("body","本人と担当者で共有する相談内容",2000,"")+'<button>相談を登録</button></form>';
 const cards=rows.slice(0,50).map(c=>'<article><small>'+esc(managementCaseStates[c.state])+'</small><h3>'+esc(c.title)+'</h3><pre>'+esc(c.body)+'</pre>'+(c.note?'<p>最新の対応メモ：'+esc(c.note)+'</p>':"")+'<small>'+esc(displayJst(c.updated_at))+'</small>'+(manager&&c.state!=="closed"?'<form method="post" action="/management/followups">'+fields+hInput("action","state")+hInput("id",c.id)+hInput("revision",c.revision)+textField("note","共有する対応メモ",1000,"")+(c.state==="open"?'<button name="state" value="doing">対応開始</button> ':"")+'<button name="state" value="closed">対応完了</button></form>':"")+'</article>').join("");
 const pager=(offset?'<a href="'+esc(base+"&offset="+Math.max(0,offset-50))+'">前の50件</a>　':"")+(rows.length>50&&offset<=999949?'<a href="'+esc(base+"&offset="+(offset+50))+'">次の50件</a>':"");
 return page("managementContact","",200,'<p><a href="'+esc(managementContactUrl(scope.member_id,scope.manager_id,scope.slot))+'">個別連絡・面談へ戻る</a></p><h2>定期面談・相談案件</h2><p>現在の担当期間のみ共有します。過去の内容は新担当者へ自動転送されません。機微な個人情報は記載しないでください。</p><h3>定期面談の目安</h3><p>'+esc(cycle?.interval_days?cycle.interval_days+"日間隔 / 次回目安 "+cycle.target:"未設定")+'</p><p>日程を自動確定しません。面談後は基準日を更新してください。</p>'+cycleForm+'<h3>相談案件</h3>'+create+(cards||"<p>相談はありません。</p>")+'<p>'+pager+'</p>',session.role,manager?"manager":"member");
}
async function saveManagementFollowup(env,session,request,form){
 if(!followupsEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,scope=await managementContactScope(db,session,form.get("member"),form.get("manager"),form.get("slot"));
 if(!scope)return json({error:"Not found"},404);
 if(String(scope.revision)!==form.get("assignment_revision"))return json({error:"Assignment changed"},409);
 const args=[scope.member_id,scope.manager_id,scope.slot,scope.revision],guardArgs=[session.id,...args,await digest(cookie(request))],manager=session.id===scope.manager_id,action=form.get("action");
 if(!["cycle","create","state"].includes(action))return json({error:"Invalid action"},400);
 if(action!=="create"&&!manager)return json({error:"Forbidden"},403);
 let q;
 if(action==="cycle"){
 const raw=form.get("interval"),rev=form.get("revision"),anchor=form.get("anchor");
 if(!followupIntervals.map(String).includes(raw)||!/^[0-9]{1,9}$/.test(rev||"")||typeof anchor!=="string"||!dateValid(anchor)||anchor>"9999-09-30")return json({error:"Invalid cycle"},400);
 q=Number(rev)===0?db.prepare("INSERT INTO management_review_cycles(member_id,manager_id,slot,assignment_revision,interval_days,anchor_date,revision) SELECT ?,?,?,?,?,?,1 WHERE "+followupGuard+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(...args,Number(raw),anchor,...guardArgs):db.prepare("UPDATE management_review_cycles SET interval_days=?,anchor_date=?,revision=revision+1 WHERE member_id=? AND manager_id=? AND slot=? AND assignment_revision=? AND revision=? AND "+followupGuard+" RETURNING 1 AS affected").bind(Number(raw),anchor,...args,Number(rev),...guardArgs);
 }else if(action==="create"){
 const id=form.get("id"),title=getText(form,"title",150,true),body=getText(form,"body",2000,true);if(!safeId(id)||!title||!body)return json({error:"Invalid case"},400);
 q=db.prepare("INSERT INTO management_cases(id,member_id,manager_id,slot,assignment_revision,creator_id,title,body,actor_id) SELECT ?,?,?,?,?,?,?,?,? WHERE "+followupGuard+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,...args,session.id,title,body,session.id,...guardArgs);
 }else{
 const id=form.get("id"),rev=form.get("revision"),state=form.get("state"),note=getText(form,"note",1000,true);if(!safeId(id)||!/^[1-9][0-9]{0,8}$/.test(rev||"")||!["doing","closed"].includes(state)||!note)return json({error:"Invalid case state"},400);
 q=db.prepare("UPDATE management_cases SET state=?,note=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND member_id=? AND manager_id=? AND slot=? AND assignment_revision=? AND revision=? AND state<>'closed' AND state<>? AND "+followupGuard+" RETURNING 1 AS affected").bind(state,note,session.id,id,...args,Number(rev),state,...guardArgs);
 }
 try{if(!oneAffected(await q.all()))return json({error:"Record changed or duplicate"},409);}catch(error){if(!/constraint|cycle unavailable|case unavailable/i.test(String(error)+" "+String(error.cause)))throw error;return json({error:"Followup rejected"},409);}
 return redirect(followupUrl(...args.slice(0,3)));
}
const managementContactUrl=(member,manager,slot)=>"/management/contact?member="+encodeURIComponent(member)+"&manager="+encodeURIComponent(manager)+"&slot="+encodeURIComponent(slot);
async function managementContactPage(env,session,url){
 if(!managementEnabled(env)||!productionReady(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,scope=await managementContactScope(db,session,url.searchParams.get("member"),url.searchParams.get("manager"),url.searchParams.get("slot"));
 if(!scope)return json({error:"Not found"},404);
 const manager=session.id===scope.manager_id,offset=Number(url.searchParams.get("offset")||"0");
 if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return json({error:"Invalid page"},400);
 const withOutcomes=meetingOutcomesEnabled(env);
 const resultRows=(await db.prepare("SELECT r.id,r.sender_id,r.kind,r.body,r.meeting_at,r.created_at,EXISTS(SELECT 1 FROM management_contact_reads z WHERE z.record_id=r.id) AS seen"+(withOutcomes?",o.state AS outcome_state,o.note AS outcome_note":"")+" FROM management_contact_records r"+(withOutcomes?" LEFT JOIN management_meeting_outcomes o ON o.record_id=r.id":"")+" JOIN management_active_assignments x ON x.member_id=r.member_id AND x.manager_id=r.manager_id AND x.slot=r.slot AND x.revision=r.assignment_revision WHERE r.member_id=? AND r.manager_id=? AND r.slot=? AND r.assignment_revision=? AND ? IN (x.member_id,x.manager_id) ORDER BY r.created_at DESC,r.id DESC LIMIT 101 OFFSET ?").bind(scope.member_id,scope.manager_id,scope.slot,scope.revision,session.id,offset).all()).results;
 const rows=resultRows.slice(0,100).reverse(),baseUrl=managementContactUrl(scope.member_id,scope.manager_id,scope.slot);
 const pagination=(offset?'<a href="'+esc(baseUrl+"&offset="+Math.max(0,offset-100))+'">新しい記録へ</a> ':"")+(resultRows.length>100?'<a href="'+esc(baseUrl+"&offset="+(offset+100))+'">古い記録へ</a>':"");
 const fields=hInput("member",scope.member_id)+hInput("manager",scope.manager_id)+hInput("slot",scope.slot)+hInput("revision",scope.revision);
 const labels={message:"メッセージ",meeting:"面談予定（日本時間）",meeting_record:"共有面談記録"};
 const unread=rows.filter(x=>x.sender_id!==session.id&&!x.seen);
 const readForm=unread.length?'<form method="post" action="/management/contact">'+fields+hInput("kind","read")+unread.map(x=>hInput("record",x.id)).join("")+'<button>表示中の未読 '+unread.length+' 件を確認済みにする</button></form>':"";
 if(!await db.prepare("SELECT 1 FROM management_active_assignments WHERE member_id=? AND manager_id=? AND slot=? AND revision=?").bind(scope.member_id,scope.manager_id,scope.slot,scope.revision).first())return json({error:"Not found"},404);
 const outcomeHtml=x=>{if(!meetingOutcomesEnabled(env)||x.kind!=="meeting")return "";if(x.outcome_state)return '<p><strong>'+esc(managementMeetingLabels[x.outcome_state])+'</strong>：'+esc(x.outcome_note)+'</p>';const status=x.meeting_at<=jstMinute()?"結果未登録":"予定";return '<p>面談状態：'+status+'</p>'+(manager?'<form method="post" action="/management/meeting-outcome">'+fields+hInput("record",x.id)+textField("note","共有結果・中止理由",1000,"")+(x.meeting_at<=jstMinute()?'<button name="state" value="held">実施済みにする</button> ':"")+'<button name="state" value="cancelled">中止する</button></form>':"");};
 const followupLink=followupsEnabled(env)?'<p><a href="'+esc(followupUrl(scope.member_id,scope.manager_id,scope.slot))+'">定期面談・相談案件</a></p>':"";
 const thread=rows.map(x=>'<article class="chat-bubble '+(x.sender_id===session.id?"chat-own":"chat-incoming")+'"><strong>'+esc(labels[x.kind])+' / '+(x.sender_id===session.id?"自分":"相手")+'</strong>'+(x.meeting_at?'<p>'+esc(x.meeting_at.replace("T"," "))+' JST</p>':"")+'<pre>'+esc(x.body)+'</pre><small>'+esc(displayJst(x.created_at))+'</small>'+outcomeHtml(x)+'</article>').join("");
 const form=(kind,label,extra="")=>'<form method="post" action="/management/contact">'+fields+hInput("kind",kind)+extra+textField("body",label,4000)+'<button>登録</button></form>';
 return page("managementContact","",200,'<p><a href="'+(manager?"/manager":"/my-managers")+'">担当一覧へ戻る</a></p><h2>担当者との個別連絡</h2><p>現在の担当期間の共有記録です。新担当者には自動共有されません。機微な個人情報は記載しないでください。</p><div class="chat-thread">'+(thread||"<p>まだ記録がありません。</p>")+'</div><p>'+pagination+'</p>'+followupLink+readForm+form("message","メッセージ")+(manager?"":'<details id="member-handover" open><summary>引継ぎ事項を共有する</summary><p>過去の記録は自動転送されません。現在の担当者に伝えたい内容だけを記入してください。</p>'+form("message","引継ぎ事項（本人が共有を希望する内容）")+"</details>")+(manager?'<details><summary>面談予定を登録</summary>'+form("meeting","面談の目的",'<label>日時（日本時間）<input type="datetime-local" name="meeting_at" required></label>')+'</details><details><summary>共有面談記録を登録</summary>'+form("meeting_record","メンバーと共有する面談記録")+'</details>':""),session.role,manager?"manager":"member");
}
async function mutateManagementContact(env,session,request,form){
 if(!managementEnabled(env)||!productionReady(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,scope=await managementContactScope(db,session,form.get("member"),form.get("manager"),form.get("slot"));
 if(!scope)return json({error:"Not found"},404);
 if(String(scope.revision)!==form.get("revision"))return json({error:"Assignment changed"},409);
 const kind=form.get("kind"),auth=[session.id,await digest(cookie(request))];
 if(kind==="read"){
  const ids=[...new Set(form.getAll("record"))];
  if(!ids.length||ids.length>100||!ids.every(safeId))return json({error:"Invalid read receipt"},400);
  if(!await limit(db,"management-contact:"+session.id,30))return json({error:"Too many attempts"},429);
  try{const statements=[];for(let i=0;i<ids.length;i+=50){const chunk=ids.slice(i,i+50);statements.push(db.prepare("INSERT INTO management_contact_reads(record_id,reader_id) SELECT r.id,? FROM management_contact_records r JOIN management_active_assignments x ON x.member_id=r.member_id AND x.manager_id=r.manager_id AND x.slot=r.slot AND x.revision=r.assignment_revision WHERE r.id IN ("+chunk.map(()=>"?").join(",")+") AND r.member_id=? AND r.manager_id=? AND r.slot=? AND r.assignment_revision=? AND r.sender_id<>? AND ? IN (x.member_id,x.manager_id) AND "+projectSessionGuard+" ON CONFLICT DO NOTHING").bind(session.id,...chunk,scope.member_id,scope.manager_id,scope.slot,scope.revision,session.id,session.id,...auth));}await db.batch(statements);}catch{return json({error:"Read receipt rejected"},409);}
  return redirect(managementContactUrl(scope.member_id,scope.manager_id,scope.slot));
 }
 const body=getText(form,"body",4000,true),meetingAt=kind==="meeting"?form.get("meeting_at"):null;
 if(!body||!["message","meeting","meeting_record"].includes(kind)||(kind!=="message"&&session.id!==scope.manager_id))return json({error:"Invalid contact record"},400);
 if(kind==="meeting"&&(typeof meetingAt!=="string"||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(meetingAt)||!dateValid(meetingAt.slice(0,10))))return json({error:"Invalid meeting date"},400);
 if(!await limit(db,"management-contact:"+session.id,30))return json({error:"Too many attempts"},429);
 try{
 const result=await db.prepare("INSERT INTO management_contact_records(id,member_id,manager_id,slot,assignment_revision,sender_id,kind,body,meeting_at) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=? AND x.manager_id=? AND x.slot=? AND x.revision=? AND ? IN (x.member_id,x.manager_id)) AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(crypto.randomUUID(),scope.member_id,scope.manager_id,scope.slot,scope.revision,session.id,kind,body,meetingAt,scope.member_id,scope.manager_id,scope.slot,scope.revision,session.id,...auth).all();
 if(!oneAffected(result))return json({error:"Assignment changed"},409);
 }catch{return json({error:"Contact record rejected"},409);}
 return redirect(managementContactUrl(scope.member_id,scope.manager_id,scope.slot));
}


const managementGoalsUrl=(manager,slot)=>"/management/goals?manager="+encodeURIComponent(manager)+"&slot="+encodeURIComponent(slot);
const managementDetailUrl=(member,slot)=>"/manager/detail?member="+encodeURIComponent(member)+"&slot="+encodeURIComponent(slot);
async function managementGoalsPage(env,session,url){
 if(!managementEnabled(env)||!productionReady(env)||!memberSupportEnabled(env)||session?.role!=="member")return json({error:"Forbidden"},403);
 const db=env.DB,scope=await managementContactScope(db,session,session.id,url.searchParams.get("manager"),url.searchParams.get("slot"));
 if(!scope)return json({error:"Not found"},404);
 const rows=(await db.prepare("SELECT g.id,g.title,g.unit,g.target_value,g.current_value,COALESCE(s.enabled,0) AS enabled,COALESCE(s.revision,0) AS revision FROM member_support_goals g LEFT JOIN management_goal_shares s ON s.goal_id=g.id AND s.member_id=g.account_id AND s.manager_id=? AND s.slot=? AND s.assignment_revision=? WHERE g.account_id=? AND g.state<>'archived' ORDER BY g.updated_at DESC,g.id LIMIT 200").bind(scope.manager_id,scope.slot,scope.revision,session.id).all()).results;
 const cards=rows.map(g=>'<article><h3>'+esc(g.title)+'</h3><p>'+esc(g.current_value)+' / '+esc(g.target_value)+' '+esc(g.unit)+'</p><form method="post" action="/management/goals">'+hInput("goal",g.id)+hInput("manager",scope.manager_id)+hInput("slot",scope.slot)+hInput("assignment_revision",scope.revision)+hInput("revision",g.revision)+hInput("enabled",g.enabled?"0":"1")+'<button>'+(g.enabled?"共有解除":"この担当者に共有する")+'</button></form></article>').join("");
 return page("myManagers","",200,'<p><a href="/my-managers">担当者一覧へ戻る</a></p><h2>活動目標の共有設定</h2><p>選択した目標のタイトル・分類・数値・期限・状態を現在の担当者に共有します。詳細説明は共有されません。共有解除・担当変更により以後の閲覧が停止されます。</p>'+ (cards||"<p>共有可能な活動目標はありません。</p>"),"member");
}
async function mutateManagementGoals(env,session,form){
 if(!managementEnabled(env)||!productionReady(env)||!memberSupportEnabled(env)||session?.role!=="member")return json({error:"Forbidden"},403);
 const db=env.DB,scope=await managementContactScope(db,session,session.id,form.get("manager"),form.get("slot"));
 if(!scope)return json({error:"Not found"},404);
 const goal=form.get("goal"),rev=form.get("revision"),enabled=form.get("enabled");
 if(String(scope.revision)!==form.get("assignment_revision"))return json({error:"Assignment changed"},409);
 if(!safeId(goal)||!/^\d{1,9}$/.test(rev||"")||!["0","1"].includes(enabled)||(rev==="0"&&enabled==="0"))return json({error:"Invalid share"},400);
 const args=[goal,session.id,scope.manager_id,scope.slot,scope.revision];
 const q=rev==="0"?db.prepare("INSERT INTO management_goal_shares(goal_id,member_id,manager_id,slot,assignment_revision,enabled) VALUES(?,?,?,?,?,1) ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(...args):db.prepare("UPDATE management_goal_shares SET enabled=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE goal_id=? AND member_id=? AND manager_id=? AND slot=? AND assignment_revision=? AND revision=? RETURNING 1 AS affected").bind(Number(enabled),...args,Number(rev));
 try{const result=await q.all();if(!oneAffected(result))return json({error:"Share changed"},409);}catch{return json({error:"Share unavailable"},409);}
 return redirect(managementGoalsUrl(scope.manager_id,scope.slot));
}
const calendarEnabled=env=>productionReady(env)&&env.PORTAL_CALENDAR_ENABLED==="true";
const calendarIcsEnabled=env=>calendarEnabled(env)&&env.PORTAL_CALENDAR_ICS_ENABLED==="true";
function icsText(value){return String(value??"").replace(/\u0000|[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");}
function icsFold(line){
 const parts=[];let part="",bytes=0;
 for(const ch of line){const n=encoder.encode(ch).length;if(bytes+n>75){parts.push(part);part=" ";bytes=1;}part+=ch;bytes+=n;}
 parts.push(part);return parts.join("\r\n");
}
function icsDate(day){return day.replaceAll("-","");}
function icsNextDay(day){const d=new Date(day+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+1);return d.getUTCFullYear()<=9999?icsDate(d.toISOString().slice(0,10)):"";}
async function calendarIcs(rows,month){
 if(rows.length>1000)return json({error:"Calendar export exceeds 1000 events"},409);
 const stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//POPPOO//Portal Calendar//JA","CALSCALE:GREGORIAN","METHOD:PUBLISH","X-WR-CALNAME:POPPOO "+month];
 const seen=new Set();
 for(const row of rows){
  const uid=await digest(JSON.stringify([row.kind,row.key,row.startDay,row.endDay,row.title,row.when&&row.kind==="配信"?row.when:""]));
  if(seen.has(uid))continue;seen.add(uid);
  lines.push("BEGIN:VEVENT","UID:"+uid+"@poppoo-calendar","DTSTAMP:"+stamp,"SUMMARY:"+icsText(row.title),"DESCRIPTION:"+icsText(row.kind+" / "+row.people.join("、")));
  if(row.kind==="配信"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(row.when)){
   const instant=new Date(row.startDay+"T"+row.when+":00+09:00").toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
   lines.push("DTSTART:"+instant);
  }else{
   const end=icsNextDay(row.endDay);
   lines.push("DTSTART;VALUE=DATE:"+icsDate(row.startDay));
   if(end)lines.push("DTEND;VALUE=DATE:"+end);
  }
  lines.push("END:VEVENT");
 }
 lines.push("END:VCALENDAR");
 return new Response(lines.map(icsFold).join("\r\n")+"\r\n",{headers:{"Content-Type":"text/calendar; charset=utf-8","Content-Disposition":'attachment; filename="poppoo-'+month+'.ics"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"}});
}
const calendarHomes={admin:"/admin",staff:"/staff",manager:"/manager",member:"/"};
function calendarLink(env,mode){
 return calendarEnabled(env)?'<p><a href="/'+mode+'/calendar">配信・参加イベントカレンダー</a></p>':"";
}

async function publicPortalDataset(name){
 const response=await fetch("https://rinseishirasu.github.io/poppoo-official/data/"+name+".json",{cache:"no-store"});
 if(!response.ok)throw Error("Public dataset unavailable");
 const data=await response.json();
 if(!Array.isArray(data))throw Error("Invalid public dataset");
 return data;
}

function calendarEventDate(value){
 if(typeof value!=="string")return "";
 if(dateValid(value))return value;
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)||!dateValid(value.slice(0,10)))return "";
 const instant=Date.parse(value);
 return Number.isFinite(instant)?new Date(instant+9*3600000).toISOString().slice(0,10):"";
}

function calendarRows(talents,plans,events,scope,month,allowLegacy){
 const names=new Map(talents.filter(t=>t?.published===true&&typeof t.name==="string"&&typeof t.id==="string"&&(!scope||scope.has(t.id))).map(t=>[t.id,t.name]));
 const legacyNames=new Map();
 if(allowLegacy){
  for(const t of talents){
   if(t?.published===true&&typeof t.name==="string"&&t.name)legacyNames.set(t.name,legacyNames.has(t.name)?null:t.id);
  }
 }
 const rows=[];
 for(const plan of plans){
  if(plan?.published!==true||typeof plan.date!=="string"||!dateValid(plan.date)||!plan.date.startsWith(month+"-"))continue;
  const ids=scheduleParticipantIds(plan);
  if(!Array.isArray(plan.memberIds)&&!plan.memberId&&legacyNames.get(plan.talent))ids.push(legacyNames.get(plan.talent));
  const participants=ids.filter(id=>names.has(id));
  if(participants.length)rows.push({day:plan.date,startDay:plan.date,endDay:plan.date,key:plan.id||JSON.stringify(ids.slice().sort()),when:typeof plan.time==="string"&&plan.time?plan.time:"時刻未定",title:plan.title,kind:"配信",people:participants.map(id=>names.get(id))});
 }
 const grouped=new Map();
 for(const event of events){
  if(event?.published!==true||!names.has(event.memberId))continue;
  const start=calendarEventDate(event.start),end=calendarEventDate(event.end);
  if(!start||!end||start>end||end.slice(0,7)<month||start.slice(0,7)>month)continue;
  const key=JSON.stringify([event.masterId||event.id||event.memberId,start,end,event.title]);
  if(!grouped.has(key))grouped.set(key,{day:start.slice(0,7)<month?month+"-01":start,startDay:start,endDay:end,key,when:start===end?start:start+" ～ "+end,title:event.title,kind:"参加イベント",ids:new Set()});
  grouped.get(key).ids.add(event.memberId);
 }
 for(const e of grouped.values())rows.push({...e,people:Array.from(e.ids,id=>names.get(id))});
 return rows.sort((a,b)=>a.day.localeCompare(b.day)||a.when.localeCompare(b.when)||String(a.title).localeCompare(String(b.title),"ja"));
}

async function portalCalendar(env,request,url,mode){
 if(!calendarEnabled(env))return json({error:"Forbidden"},403);
 const db=env.DB,token=cookie(request);
 const allowed=async session=>{
  if(!session)return false;
  if(mode==="member"||mode==="admin")return session.role===mode;
  if(mode==="staff")return staffPortalEnabled(env)&&!!await staffIdentity(db,session);
  return managementEnabled(env)&&!!await db.prepare("SELECT 1 FROM management_active_staff WHERE account_id=?").bind(session.id).first();
 };
 const session=await readSession(db,token);
 if(!await allowed(session))return json({error:"Forbidden"},403);
 const month=url.searchParams.get("month")??jstDate().slice(0,7),format=url.searchParams.get("format")??"html";
 if(!/^(19|[2-9]\d)\d{2}-(0[1-9]|1[0-2])$/.test(month)||!["html","ics"].includes(format)||url.searchParams.getAll("month").length>1||url.searchParams.getAll("format").length>1)return json({error:"Invalid calendar filter"},400);
 if(format==="ics"&&!calendarIcsEnabled(env))return json({error:"Forbidden"},403);
 const move=offset=>{const d=new Date(month+"-01T00:00:00Z");d.setUTCMonth(d.getUTCMonth()+offset);return d.getUTCFullYear()>=1900&&d.getUTCFullYear()<=9999?d.toISOString().slice(0,7):"";};
 const monthLink=(m,label)=>m?'<a href="?month='+m+'">'+label+'</a>':"";
 const nav='<p><a href="'+calendarHomes[mode]+'">ポータルへ戻る</a></p><nav aria-label="表示月">'+monthLink(move(-1),"前月")+'　'+monthLink(jstDate().slice(0,7),"今月")+'　'+monthLink(move(1),"翌月")+'</nav>';
 let datasets;
 try{datasets=await Promise.all(["talents","schedule","events"].map(publicPortalDataset));}
 catch{return page("portalCalendar","公開予定を取得できません。時間をおいて再度お試しください。",503,nav,session.role,mode);}
 const live=await readSession(db,token);
 if(!await allowed(live)||live.id!==session.id)return json({error:"Forbidden"},403);
 let scope=null;
 if(mode==="member")scope=new Set([live.member_id]);
 if(mode==="manager"){
  const assignments=await db.prepare("SELECT DISTINCT a.member_id FROM management_active_assignments x JOIN accounts a ON a.id=x.member_id WHERE x.manager_id=?").bind(live.id).all();
  scope=new Set(assignments.results.map(row=>row.member_id));
 }
 if(mode==="member")datasets[2]=datasets[2].filter(e=>!e?.cancelled&&activeEventEnd(e?.end));
 const rows=calendarRows(...datasets,scope,month,mode!=="manager");
 if(format==="ics")return await calendarIcs(rows,month);
 let previous="",list="";
 for(const row of rows){
  if(row.day!==previous){list+='<h3>'+esc(row.day)+'</h3>';previous=row.day;}
  list+='<article><small>'+row.kind+'　'+esc(row.when)+'</small><h4>'+esc(row.title)+'</h4><p>'+row.people.map(esc).join("、")+'</p></article>';
 }
 const label=mode==="manager"?"担当メンバー":mode==="member"?"自分":"全メンバー";
 return page("portalCalendar","",200,nav+'<h2>'+month.replace("-","年")+"月"+'</h2><p>'+label+'の公開予定（日本時間）</p>'+(calendarIcsEnabled(env)?'<p><a href="?month='+month+'&amp;format=ics">この月のICSをダウンロード</a>（公開予定のみ。自動同期ではありません。時刻未定・参加イベントは終日扱い）</p>':"")+(list||"<p>今月の公開予定はありません。</p>"),live.role,mode);
}

async function managementDetailPage(env,session,url){
 if(!managementEnabled(env)||!productionReady(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,scope=await managementContactScope(db,session,url.searchParams.get("member"),session.id,url.searchParams.get("slot"));
 if(!scope)return json({error:"Not found"},404);
 const identity=await db.prepare("SELECT a.member_id AS public_id FROM management_active_assignments x JOIN accounts a ON a.id=x.member_id WHERE x.member_id=? AND x.manager_id=? AND x.slot=? AND x.revision=?").bind(scope.member_id,session.id,scope.slot,scope.revision).first();
 if(!identity)return json({error:"Not found"},404);
 let name=identity.public_id,schedule="<p>取得できません。</p>",events=schedule;
 try{
 const [talents,plans,participations]=await Promise.all(["talents","schedule","events"].map(publicPortalDataset));
 const m=talents.find(t=>t?.published===true&&t.id===identity.public_id);
 if(m){
 name=typeof m.name==="string"?m.name:name;
 const upcoming=plans.filter(p=>scheduleRelated(p,m,false)&&typeof p.date==="string"&&p.date>=jstDate()).sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.time).localeCompare(String(b.time))).slice(0,30);
 schedule=upcoming.map(p=>'<article><strong>'+esc(p.date)+' '+esc(p.time||"")+'</strong><p>'+esc(p.title||"")+'</p></article>').join("")||"<p>公開予定はありません。</p>";
 events=participations.filter(e=>e?.published===true&&e.memberId===m.id).slice(0,30).map(e=>'<article><strong>'+esc(e.title||"")+'</strong><p>'+esc(e.start||"")+' ～ '+esc(e.end||"")+'</p></article>').join("")||"<p>公開参加イベントはありません。</p>";
 }
 }catch{}
 const goals=memberSupportEnabled(env)?(await db.prepare("SELECT title,unit,current_value,target_value,deadline,state FROM management_shared_goals WHERE member_id=? AND manager_id=? AND slot=? AND assignment_revision=? ORDER BY goal_id LIMIT 200").bind(scope.member_id,session.id,scope.slot,scope.revision).all()).results:[];
 if(!await db.prepare("SELECT 1 FROM management_active_assignments WHERE member_id=? AND manager_id=? AND slot=? AND revision=?").bind(scope.member_id,session.id,scope.slot,scope.revision).first())return json({error:"Not found"},404);
 const goalCards=goals.map(g=>'<article><strong>'+esc(g.title)+'</strong><p>'+esc(g.current_value)+' / '+esc(g.target_value)+' '+esc(g.unit)+'</p><progress max="'+esc(g.target_value)+'" value="'+esc(Math.min(g.current_value,g.target_value))+'"></progress><p>'+esc(g.deadline||"期限未設定")+'</p></article>').join("");
 const sharedSummary=activityAnalyticsEnabled(env)?'<p>共有中の目標 '+goals.length+'件（進行中 '+goals.filter(g=>g.state==="active").length+'件・達成済み '+goals.filter(g=>g.state==="completed").length+'件）</p>':"";
 return page("managerCenter","",200,'<p><a href="/manager">担当一覧へ戻る</a></p><h2>'+esc(name)+'</h2><p><a href="'+esc(managementContactUrl(scope.member_id,session.id,scope.slot))+'">個別連絡・面談</a></p>'+(monthlyPlanEnabled(env)?'<p><a href="/manager/plan?member='+encodeURIComponent(scope.member_id)+'&amp;slot='+encodeURIComponent(scope.slot)+'">共有された月間活動計画</a></p>':"")+'<h2>本人が共有した活動目標</h2>'+sharedSummary+(goalCards||"<p>共有目標はありません。</p>")+'<h2>公開配信予定</h2>'+schedule+'<h2>公開参加イベント</h2>'+events,session.role);
}

async function managerCenterPage(env,session){
 const db=env.DB;
 if(!managementEnabled(env)||!productionReady(env)||!session)return json({error:"Forbidden"},403);
 const staff=await db.prepare("SELECT account_id FROM management_active_staff WHERE account_id=?").bind(session.id).first();
 if(!staff)return json({error:"Forbidden"},403);
 const rows=(await db.prepare("SELECT a.member_id AS public_id,x.member_id,x.manager_id,x.slot,x.revision,(SELECT COUNT(*) FROM management_contact_records r WHERE r.member_id=x.member_id AND r.manager_id=x.manager_id AND r.slot=x.slot AND r.assignment_revision=x.revision AND r.sender_id<>? AND NOT EXISTS(SELECT 1 FROM management_contact_reads z WHERE z.record_id=r.id)) AS unread FROM management_active_assignments x JOIN accounts a ON a.id=x.member_id WHERE x.manager_id=? ORDER BY unread DESC,a.member_id,x.slot LIMIT 501").bind(session.id,session.id).all()).results;
 if(rows.length>500)return json({error:"Management capacity exceeded"},503);
 const reviewRows=meetingOutcomesEnabled(env)?(await db.prepare("SELECT x.member_id,x.slot,SUM(CASE WHEN r.kind='meeting' AND o.record_id IS NULL AND r.meeting_at>? THEN 1 ELSE 0 END) AS upcoming,SUM(CASE WHEN r.kind='meeting' AND o.record_id IS NULL AND r.meeting_at<=? THEN 1 ELSE 0 END) AS overdue,MIN(CASE WHEN r.kind='meeting' AND o.record_id IS NULL AND r.meeting_at>? THEN r.meeting_at END) AS next_at,MAX(CASE WHEN r.kind='meeting' AND o.state='held' THEN r.meeting_at END) AS last_held FROM management_active_assignments x LEFT JOIN management_contact_records r ON r.member_id=x.member_id AND r.manager_id=x.manager_id AND r.slot=x.slot AND r.assignment_revision=x.revision LEFT JOIN management_meeting_outcomes o ON o.record_id=r.id WHERE x.manager_id=? GROUP BY x.member_id,x.slot").bind(jstMinute(),jstMinute(),jstMinute(),session.id).all()).results:[];
 const reviews=new Map(reviewRows.map(x=>[x.member_id+"|"+x.slot,x]));
 const meetingSummary=x=>{const m=reviews.get(x.member_id+"|"+x.slot);return m?'<p>次回面談：'+esc(m.next_at?m.next_at.replace("T"," ")+" JST":"未設定")+' / 前回実施：'+esc(m.last_held?m.last_held.replace("T"," ")+" JST":"記録なし")+'</p><p>面談予定 '+esc(m.upcoming)+'件 ／ 結果未登録 '+esc(m.overdue)+'件</p>':"";};
 const reviewTotal=meetingOutcomesEnabled(env)?'<h2>面談管理</h2><div class="portal-metrics"><div class="portal-metric"><small>今後の面談予定</small><strong>'+reviewRows.reduce((n,x)=>n+x.upcoming,0)+'件</strong></div><div class="portal-metric"><small>結果未登録の面談</small><strong>'+reviewRows.reduce((n,x)=>n+x.overdue,0)+'件</strong></div></div><p>現在の担当期間の面談を集計します。面談結果は本人と担当者にのみ共有されます。</p>':"";
 const followupCounts=followupsEnabled(env)?(await db.prepare("SELECT x.member_id,x.slot,(SELECT COUNT(*) FROM management_cases c WHERE c.member_id=x.member_id AND c.manager_id=x.manager_id AND c.slot=x.slot AND c.assignment_revision=x.revision AND c.state<>'closed') AS n,(SELECT date(c.anchor_date,'+'||c.interval_days||' days') FROM management_review_cycles c WHERE c.member_id=x.member_id AND c.manager_id=x.manager_id AND c.slot=x.slot AND c.assignment_revision=x.revision AND c.interval_days>0) AS target FROM management_active_assignments x WHERE x.manager_id=?").bind(session.id).all()).results:[];
 const followupMap=new Map(followupCounts.map(x=>[x.member_id+"|"+x.slot,x]));
 const followupSummary=x=>{const c=followupMap.get(x.member_id+"|"+x.slot);return c?'<p>未完了相談 '+esc(c.n)+'件 / 定期面談目安 '+esc(c.target||"未設定")+'</p><a href="'+esc(followupUrl(x.member_id,x.manager_id,x.slot))+'">定期面談・相談案件</a>':"";};
 const rosterNames=new Map();
 try{for(const v of await publicPortalDataset("talents"))if(v?.published===true&&typeof v.id==="string"&&typeof v.name==="string")rosterNames.set(v.id,v.name);}catch{}
 const memberLabel=x=>rosterNames.get(x.public_id)||x.public_id;
 const contactHref=x=>managementContactUrl(x.member_id,x.manager_id,x.slot);
 const detailHref=x=>managementDetailUrl(x.member_id,x.slot);
 const contactCard=(x,description,href,label)=>'<article><h3>'+esc(memberLabel(x))+'</h3><p>'+esc(x.public_id)+' ／ '+(x.slot==="primary"?"主担当":"副担当")+'</p><p>'+esc(description)+'</p><p><a class="portal-tile" href="'+esc(href)+'">'+esc(label)+'</a></p></article>';
 const compact=(items,build,empty)=>items.length?'<div class="portal-grid">'+items.map(build).join("")+'</div>':'<p>'+esc(empty)+'</p>';
 const card=x=>'<article><h3>'+esc(memberLabel(x))+'</h3><small>'+esc(x.public_id)+'</small><p><span class="portal-tag">'+(x.slot==="primary"?"主担当":"副担当")+'</span> 未読：'+esc(x.unread)+'件</p><p><a href="'+esc(managementDetailUrl(x.member_id,x.slot))+'">担当メンバー詳細</a>　<a href="'+esc(managementContactUrl(x.member_id,x.manager_id,x.slot))+'">個別連絡・面談</a></p>'+meetingSummary(x)+followupSummary(x)+(handoverEnabled(env)?'<p><a href="'+esc(handoverUrl(x.member_id,x.manager_id,x.slot))+'">引継ぎ事項を確認</a></p>':"")+'</article>';
 const section=(label,items)=>items.length?'<section class="portal-section"><h3>'+label+'（'+items.length+'件）</h3><div class="portal-grid">'+items.map(card).join("")+'</div></section>':"";
 const attention=rows.filter(x=>x.unread>0),normal=rows.filter(x=>x.unread===0);
 const cards=section("未読連絡あり",attention)+section("主担当",normal.filter(x=>x.slot==="primary"))+section("副担当",normal.filter(x=>x.slot!=="primary"));
 const metric=(label,value,anchor)=>'<a class="portal-metric" href="/manager#'+anchor+'"><small>'+label+'</small><strong>'+esc(value)+'</strong></a>';
 const metrics=metric("担当中（担当枠）",rows.length+"件","manager-contacts")+metric("主担当",rows.filter(x=>x.slot==="primary").length+"件","manager-contacts")+metric("未読連絡",rows.reduce((n,x)=>n+x.unread,0)+"件","ox-manager-inbox")+(followupsEnabled(env)?metric("未完了相談",followupCounts.reduce((n,x)=>n+Number(x.n||0),0)+"件","ox-manager-cases"):"");
 const inbox='<section class="portal-section" id="ox-manager-inbox"><h2>連絡・未読確認</h2>'+compact(attention,x=>contactCard(x,"未読 "+x.unread+"件",contactHref(x),"連絡を確認"),"未読連絡はありません。")+'<p><a href="/manager#manager-contacts">すべての担当者へ連絡する</a></p></section>';
 const meetingRows=rows.filter(x=>{const r=reviews.get(x.member_id+"|"+x.slot);return r&&(Number(r.upcoming)>0||Number(r.overdue)>0);}).sort((a,b)=>{const ar=reviews.get(a.member_id+"|"+a.slot),br=reviews.get(b.member_id+"|"+b.slot);return Number(br.overdue)-Number(ar.overdue)||String(ar.next_at||"9999").localeCompare(String(br.next_at||"9999"));});
 const meetingLinks=meetingOutcomesEnabled(env)?compact(meetingRows,x=>{const r=reviews.get(x.member_id+"|"+x.slot);return contactCard(x,"予定 "+r.upcoming+"件 ／ 結果未登録 "+r.overdue+"件",contactHref(x),"面談・結果を確認");},"対応が必要な面談はありません。"):"";
 const cases=followupsEnabled(env)?'<section class="portal-section" id="ox-manager-cases"><h2>相談案件・定期面談</h2>'+compact(rows.filter(x=>Number(followupMap.get(x.member_id+"|"+x.slot)?.n)>0),x=>contactCard(x,"未完了相談 "+followupMap.get(x.member_id+"|"+x.slot).n+"件",followupUrl(x.member_id,x.manager_id,x.slot),"相談案件を確認"),"未完了相談はありません。")+'<p><a href="/manager#manager-contacts">担当別の相談・定期面談を開く</a></p></section>':"";
 const support=memberSupportEnabled(env)||monthlyPlanEnabled(env)?'<section class="portal-section" id="ox-manager-goals"><h2>活動目標・支援</h2><p>本人が共有した目標・計画のみを既存の担当詳細画面で確認します。</p>'+compact(rows,x=>contactCard(x,"共有された活動情報",detailHref(x),"活動目標・担当詳細"),"担当メンバーはいません。")+'</section>':"";
 const handovers=handoverEnabled(env)?'<section class="portal-section" id="ox-manager-handover"><h2>引継ぎ事項</h2>'+compact(rows,x=>contactCard(x,"本人が選択して共有した記録",handoverUrl(x.member_id,x.manager_id,x.slot),"引継ぎ事項を確認"),"担当メンバーはいません。")+'</section>':"";
 const quickItems=[["people","担当一覧","/manager#manager-contacts","主担当・副担当",true],["contact","連絡","/manager#ox-manager-inbox","未読・個別連絡",true],["meeting","面談","/manager#ox-manager-meetings","予定・結果",true],...(cases?[["cases","相談案件","/manager#ox-manager-cases","定期面談・フォローアップ",true]]:[]),...(support?[["goals","活動目標・支援","/manager#ox-manager-goals","本人の共有情報",false]]:[]),...(handovers?[["handover","引継ぎ事項","/manager#ox-manager-handover","共有された記録",false]]:[]),["portals","ポータル一覧","/portals","ポータル切替",false],["account","アカウント","/account","設定",false]];
 const quick=oxQuickSection(quickItems,await digest("ox-manager-quick:"+session.id),"manager");
 if(!await db.prepare("SELECT account_id FROM management_active_staff WHERE account_id=?").bind(session.id).first())return json({error:"Forbidden"},403);
 const live=(await db.prepare("SELECT member_id,slot,revision FROM management_active_assignments WHERE manager_id=? ORDER BY member_id,slot LIMIT 501").bind(session.id).all()).results;
 const rosterKey=xs=>JSON.stringify(xs.map(x=>x.member_id+"|"+x.slot+"|"+x.revision).sort());
 if(rosterKey(live)!==rosterKey(rows))return json({error:"Assignment changed; reload"},409);
 return page("managerCenter","",200,'<div class="portal-hero"><small>MANAGER CENTER</small><h2>担当メンバー</h2><p>担当中 '+rows.length+' 名 ／ 主担当 '+rows.filter(x=>x.slot==="primary").length+' 名 ／ 未読連絡 '+rows.reduce((total,x)=>total+x.unread,0)+' 件</p></div><div class="portal-metrics">'+metrics+'</div>'+businessNavLink(env,"manager")+calendarLink(env,"manager")+quick+inbox+'<section class="portal-section" id="ox-manager-meetings">'+(reviewTotal||'<h2>面談管理</h2><p>面談の登録・確認は担当別の連絡画面から行えます。</p>')+meetingLinks+'<p><a href="/manager#manager-contacts">担当別の面談を登録する</a></p></section><h2 id="manager-contacts">担当別の連絡・メンバー管理</h2>'+ (cards||'<p>担当メンバーはまだ設定されていません。</p>')+'<section class="portal-section" id="ox-manager-more"><h2>その他・メンバー支援</h2><div class="admin-section-nav">'+(cases?'<a href="/manager#ox-manager-cases">相談案件・定期面談</a>':"")+(support?'<a href="/manager#ox-manager-goals">活動目標・支援</a>':"")+(handovers?'<a href="/manager#ox-manager-handover">引継ぎ事項</a>':"")+'<a href="/portals">ポータル一覧</a><a href="/account">アカウント設定</a></div></section>'+cases+support+handovers+'<p><a href="'+(session.role==="admin"?"/admin":"/")+'">元のポータルへ戻る</a></p>',session.role,"manager",unifiedSearchLink(env,"manager"));
}
async function managersForMember(db,memberId){
 return (await db.prepare("SELECT x.member_id,x.manager_id,x.slot,COALESCE(p.display_name,a.member_id,'運営マネージャー') AS label,(SELECT COUNT(*) FROM management_contact_records r WHERE r.member_id=x.member_id AND r.manager_id=x.manager_id AND r.slot=x.slot AND r.assignment_revision=x.revision AND r.sender_id<>? AND NOT EXISTS(SELECT 1 FROM management_contact_reads z WHERE z.record_id=r.id)) AS unread FROM management_active_assignments x JOIN accounts a ON a.id=x.manager_id LEFT JOIN administrator_authority p ON p.account_id=a.id WHERE x.member_id=? ORDER BY CASE x.slot WHEN 'primary' THEN 0 ELSE 1 END").bind(memberId,memberId).all()).results;
}
async function myManagersPage(env,session){
 if(!managementEnabled(env)||!productionReady(env)||session?.role!=="member")return json({error:"Forbidden"},403);
 const rows=await managersForMember(env.DB,session.id);
 const cards=rows.map(x=>'<article><h3>'+ (x.slot==="primary"?"主担当":"副担当")+'</h3><p>'+esc(x.label)+'</p>'+(memberSupportEnabled(env)?'<p><a href="'+esc(managementGoalsUrl(x.manager_id,x.slot))+'">活動目標の共有設定</a></p>':"")+'<a href="'+esc(managementContactUrl(x.member_id,x.manager_id,x.slot))+'">個別連絡・面談</a><p>未読：'+esc(x.unread)+'件</p>'+(followupsEnabled(env)?'<p><a href="'+esc(followupUrl(x.member_id,x.manager_id,x.slot))+'">定期面談・相談案件</a></p>':"")+(handoverEnabled(env)?'<p><a href="'+esc(handoverUrl(x.member_id,x.manager_id,x.slot))+'">引継ぎ事項を共有・確認</a></p>':"")+'</article>').join("");
 return page("myManagers","",200,memberBack+'<p><a href="/management/archive">過去の連絡・面談履歴</a></p>'+(followupsEnabled(env)?'<p><a href="/management/archive?tab=cases">自分の相談案件履歴</a></p>':"")+'<h2>あなたの担当マネージャー</h2>'+ (cards||'<p>担当者の設定をお待ちください。通常のポータル機能は引き続き利用できます。</p>'),"member");
}
async function managementHistoryPage(env,session){
 if(!managementEnabled(env)||!productionReady(env)||!await managementAssignmentActor(env.DB,session))return json({error:"Forbidden"},403);
 const rows=(await env.DB.prepare("SELECT kind,target_id,slot,old_value,new_value,actor_id,revision,created_at FROM management_history ORDER BY id DESC LIMIT 200").all()).results;
 return page("managementHistory","",200,'<p><a href="/admin/management">担当管理に戻る</a></p><h2>変更履歴（最新200件）</h2>'+rows.map(x=>'<article><strong>'+esc(x.kind)+' / '+esc(x.target_id)+'</strong><p>'+esc(x.slot||"資格")+'：'+esc(x.old_value??"未設定")+' → '+esc(x.new_value??"解除")+'</p><small>'+esc(x.actor_id||"自動処理")+' / Rev '+esc(x.revision)+' / '+esc(x.created_at)+'</small></article>').join(""));
}

async function managementAdminPage(env,session){
 const db=env.DB;
 if(!managementEnabled(env)||!productionReady(env)||!await managementAssignmentActor(db,session))return json({error:"Forbidden"},403);
 const system=await systemAdmin(db,session);
 const staff=(await db.prepare("SELECT a.id,a.role,a.email,a.member_id,p.display_name,p.level,COALESCE(s.enabled,0) enabled,COALESCE(s.revision,0) revision,COALESCE(v.enabled,0) supervisor,COALESCE(v.revision,0) supervisor_revision FROM accounts a LEFT JOIN management_staff s ON s.account_id=a.id LEFT JOIN administrator_authority p ON p.account_id=a.id LEFT JOIN management_supervisors v ON v.account_id=a.id WHERE a.status='active' ORDER BY a.role,a.email LIMIT 501").all()).results;
 if(staff.length>500)return json({error:"Management capacity exceeded"},503);
 const assignments=(await db.prepare("SELECT member_id,slot,manager_id,revision FROM management_assignments WHERE member_id IN (SELECT id FROM accounts WHERE status='active' AND role='member')").all()).results;
 const active=staff.filter(x=>x.enabled===1),members=staff.filter(x=>x.role==="member");
 const label=x=>x.display_name||x.member_id||"運営スタッフ";
 const form=(action,id,revision,fields,button)=>'<form method="post" action="/admin/management">'+hInput("action",action)+hInput("id",id)+hInput("revision",revision)+fields+'<label>現在のパスワード<input type="password" name="current" autocomplete="current-password" maxlength="1024" required></label><button>'+esc(button)+'</button></form>';
 const row=(m,slot)=>{const old=assignments.find(x=>x.member_id===m.id&&x.slot===slot);return form("assign",m.id,old?.revision||0,hInput("slot",slot)+'<label>'+ (slot==="primary"?"主担当":"副担当")+'<select name="manager"><option value="">未割当</option>'+active.filter(x=>x.id!==m.id&&(system||x.id!==session.id||old?.manager_id===x.id)).map(x=>'<option value="'+esc(x.id)+'"'+(old?.manager_id===x.id?' selected':'')+'>'+esc(label(x))+'</option>').join("")+'</select></label>',"保存");};
 const primaryMembers=new Set(assignments.filter(x=>x.slot==="primary"&&active.some(y=>y.id===x.manager_id)).map(x=>x.member_id));
 const covered=members.filter(m=>primaryMembers.has(m.id)).length;
 members.sort((a,b)=>Number(primaryMembers.has(a.id))-Number(primaryMembers.has(b.id)));
 const roster=system?staff.map(x=>'<article><strong>'+esc(label(x))+'</strong><p>'+esc(x.email)+' / '+(x.enabled?"任命済":"未任命")+'</p>'+(x.id===session.id?'<p>自身の資格は変更できません。</p>':form("staff",x.id,x.revision,hInput("enabled",x.enabled?"0":"1"),x.enabled?"資格解除":"任命"))+'</article>').join(""):"";
 const supervisors=system?staff.filter(x=>x.role==="admin"&&x.level==="operations").map(x=>'<article><strong>'+esc(label(x))+'</strong><p>'+(x.supervisor?"統括責任者":"未任命")+'</p>'+form("supervisor",x.id,x.supervisor_revision,hInput("enabled",x.supervisor?"0":"1"),x.supervisor?"統括権限解除":"統括責任者に任命")+'</article>').join(""):"";
 const workloadRows=(await db.prepare("SELECT x.manager_id,SUM(CASE WHEN x.slot='primary' THEN 1 ELSE 0 END) AS primary_n,SUM(CASE WHEN x.slot='deputy' THEN 1 ELSE 0 END) AS deputy_n FROM management_active_assignments x GROUP BY x.manager_id").all()).results;
 const workMap=new Map(workloadRows.map(x=>[x.manager_id,x]));
 const caseMap=new Map(followupsEnabled(env)?(await db.prepare("SELECT x.manager_id,COUNT(*) AS n FROM management_active_assignments x JOIN management_cases c ON c.member_id=x.member_id AND c.manager_id=x.manager_id AND c.slot=x.slot AND c.assignment_revision=x.revision WHERE c.state<>'closed' GROUP BY x.manager_id").all()).results.map(x=>[x.manager_id,x.n]):[]);
 const meetingMap=new Map(meetingOutcomesEnabled(env)?(await db.prepare("SELECT x.manager_id,SUM(CASE WHEN r.meeting_at>? THEN 1 ELSE 0 END) AS upcoming,SUM(CASE WHEN r.meeting_at<=? THEN 1 ELSE 0 END) AS overdue FROM management_active_assignments x JOIN management_contact_records r ON r.member_id=x.member_id AND r.manager_id=x.manager_id AND r.slot=x.slot AND r.assignment_revision=x.revision LEFT JOIN management_meeting_outcomes o ON o.record_id=r.id WHERE r.kind='meeting' AND o.record_id IS NULL GROUP BY x.manager_id").bind(jstMinute(),jstMinute()).all()).results.map(x=>[x.manager_id,x]):[]);
 const workload=active.map(x=>{const w=workMap.get(x.id),m=meetingMap.get(x.id);return '<li>'+esc(label(x))+'：主担当 '+(w?.primary_n||0)+'名 / 副担当 '+(w?.deputy_n||0)+'名'+(followupsEnabled(env)?' / 未完了相談 '+(caseMap.get(x.id)||0)+'件':"")+(meetingOutcomesEnabled(env)?' / 面談予定 '+(m?.upcoming||0)+'件 / 結果未登録 '+(m?.overdue||0)+'件':"")+'</li>';}).join("");
 if(!await managementAssignmentActor(db,session))return json({error:"Forbidden"},403);
 const batchAssign=members.length&&active.length?'<details><summary>担当マネージャー一括割当</summary><p>最大5名、1名につき主担当または副担当の1枠。共通の変更先を指定してください。</p><form method="post" action="/admin/management">'+hInput("action","bulkAssign")+'<label>変更先<select name="manager"><option value="">未割当へ変更</option>'+active.filter(x=>system||x.id!==session.id).map(x=>'<option value="'+esc(x.id)+'">'+esc(label(x))+'</option>').join("")+'</select></label>'+members.map(m=>["primary","deputy"].map(slot=>{const old=assignments.find(x=>x.member_id===m.id&&x.slot===slot),who=staff.find(x=>x.id===old?.manager_id);return '<label><input type="checkbox" name="selection" value="'+esc(m.id+"|"+slot+"|"+(old?.revision||0))+'">'+esc(label(m))+" / "+(slot==="primary"?"主担当":"副担当")+"：現在 "+esc(who?label(who):old?.manager_id||"未割当")+'</label>';}).join("")).join("")+batchPasswordFields+'<button>選択枠を順次変更</button></form></details>':"";
 const cards=members.map(m=>'<article><h3>'+esc(label(m))+'</h3>'+row(m,"primary")+row(m,"deputy")+'</article>').join("");
 return page("admin","",200,adminBack+'<p><a href="/admin/management/history">担当変更履歴</a></p><h2>担当マネージャー管理</h2><p>主担当割当 '+covered+' / '+members.length+' 名 / 未割当 '+(members.length-covered)+' 名</p>'+(system?'<details><summary>運営スタッフ任命</summary>'+roster+'</details><details><summary>統括責任者管理</summary>'+supervisors+'</details>':'<p>統括責任者：担当割当のみ操作可能</p>')+'<h2>担当負荷</h2><p>現在の担当期間の件数のみ。相談内容・面談結果は表示しません。件数は負担の目安であり、評価ではありません。</p><ul>'+workload+'</ul><h2 id="assignments">担当割当</h2>'+batchAssign+cards);
}

function permissionBatchSpecs(env){
 return [
 ...(workEnabled(env)?[{kind:"workPermission",field:"work_kind",table:"department_work_permissions",labels:workKinds}]:[]),
 ...(meetingsEnabled(env)?[{kind:"meetingPermission",field:"",table:"staff_meeting_permissions",labels:{meeting:"会議記録の閲覧・登録"}}]:[]),
 ...(requestsEnabled(env)?[{kind:"requestPermission",field:"request_kind",table:"staff_request_permissions",labels:staffRequestKinds}]:[]),
 ...(resourcesEnabled(env)?[{kind:"resourcePermission",field:"resource_kind",table:"staff_resource_permissions",labels:staffResourceKinds}]:[])
 ];
}
const batchPasswordFields='<label>現在のパスワード<input type="password" name="current" autocomplete="current-password" maxlength="1024" required></label><label><input type="checkbox" name="confirm" value="yes" required> 対象と変更前後を確認しました</label>';
async function runScopedAdminBatch(env,session,form,request,area){
 const db=env.DB,org=area==="organization",selected=form.getAll("selection"),current=form.get("current"),rows=[];
 if(!selected.length||selected.length>5||new Set(selected).size!==selected.length||typeof current!=="string"||!current||encoder.encode(current).length>1024||form.get("confirm")!=="yes")return json({error:"Invalid batch or confirmation"},400);
 const manager=form.get("manager"),id=form.get("id"),positionRevision=form.get("positionRevision"),system=await systemAdmin(db,session),specs=org?permissionBatchSpecs(env):[];
 if(org){
  if(!system||!safeId(id)||!/^[1-9]\d{0,8}$/.test(positionRevision||""))return json({error:"Invalid permission batch"},400);
  const pos=await db.prepare("SELECT p.revision FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.id=? AND p.enabled=1 AND d.enabled=1").bind(id).first();
  if(!pos||pos.revision!==Number(positionRevision))return json({error:"Position changed"},409);
 }else{
  if(typeof manager!=="string"||manager!==""&&!safeId(manager)||!system&&manager===session.id)return json({error:"Invalid manager"},400);
  if(manager&&!await db.prepare("SELECT 1 FROM management_active_staff WHERE account_id=?").bind(manager).first())return json({error:"Manager unavailable"},409);
 }
 const identities=new Set();
 for(const selection of selected){
  const parts=String(selection).split("|");
  if(org){
   const [kind,key,rev,enabled]=parts,spec=specs.find(x=>x.kind===kind),identity=kind+"|"+key;
   if(parts.length!==4||!spec||!Object.hasOwn(spec.labels,key)||!/^\d{1,9}$/.test(rev||"")||!["0","1"].includes(enabled)||identities.has(identity))return json({error:"Invalid permission selection"},400);
   const old=await db.prepare("SELECT enabled,revision FROM "+spec.table+" WHERE position_id=?"+(spec.field?" AND kind=?":"")).bind(id,...(spec.field?[key]:[])).first();
   if((old?.revision||0)!==Number(rev)||(old?.enabled||0)===Number(enabled))return json({error:"Permission changed; reload"},409);
   const f=new URLSearchParams({kind,id,revision:rev,enabled,current});if(spec.field)f.set(spec.field,key);
   identities.add(identity);rows.push({f,label:spec.labels[key]+" / "+(enabled==="1"?"付与":"解除")});
  }else{
   const [member,slot,rev]=parts;
   if(parts.length!==3||!safeId(member)||!["primary","deputy"].includes(slot)||!/^\d{1,9}$/.test(rev||"")||manager===member||identities.has(member)||!manager&&Number(rev)===0)return json({error:"Invalid assignment selection"},400);
   const old=await db.prepare("SELECT COALESCE(x.revision,0) AS revision,x.manager_id FROM accounts a LEFT JOIN management_assignments x ON x.member_id=a.id AND x.slot=? WHERE a.id=? AND a.role='member' AND a.status='active'").bind(slot,member).first();
   if(!old||old.revision!==Number(rev)||(old.manager_id||"")===manager)return json({error:"Assignment changed; reload"},409);
   identities.add(member);rows.push({f:new URLSearchParams({action:"assign",id:member,slot,revision:rev,manager,current}),label:member+" / "+(slot==="primary"?"主担当":"副担当")});
  }
 }
 const authority=org?"management_system_actors":"management_assignment_actors",back="/admin/"+area;
 const limited=await administrativeThrottle(db,area+"-admin:"+session.id,org?150:100,back);if(limited)return limited;
 const actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND EXISTS(SELECT 1 FROM "+authority+" WHERE id=?)").bind(session.id,session.id).first();
 if(!actor||!await verifyPassword(current,actor.password_hash,env))return json({error:"Current password incorrect"},403);
 const proof={id:session.id,passwordHash:actor.password_hash,sessionHash:await digest(cookie(request)),authority,...(org?{positionId:id,positionRevision:Number(positionRevision)}:{})};
 const results=[];let stopped=false;
 for(const row of rows){
  if(stopped){results.push([row.label,"未処理"]);continue;}
  try{
   const response=await (org?mutateOrganization(env,session,row.f,request,proof):mutateManagement(env,session,row.f,request,proof));
   stopped=response.status!==303;results.push([row.label,stopped?"処理停止（"+response.status+"）":"変更済み"]);
  }catch{results.push([row.label,"結果未確認"]);stopped=true;}
 }
 return page("admin","",200,adminBack+'<h2>'+ (org?"一括権限変更結果":"一括担当割当結果")+'</h2><p>各操作を個別に確定します。途中停止時は完了済みの変更を取り消しません。再実行前に最新状態を確認してください。</p>'+results.map(([label,status])=>'<article><p>'+esc(label)+'</p><strong>'+esc(status)+'</strong></article>').join("")+'<p><a href="'+back+'">管理画面へ戻る</a></p>',session.role);
}
async function mutateManagement(env,session,form,request,proof=null){
 const db=env.DB;
 if(!managementEnabled(env)||!productionReady(env)||!await managementAssignmentActor(db,session))return json({error:"Forbidden"},403);
 if(!proof&&form.get("action")==="bulkAssign")return await runScopedAdminBatch(env,session,form,request,"management");
 const id=form.get("id"),action=form.get("action"),raw=form.get("revision"),current=form.get("current");
 if(!safeId(id)||!["staff","assign","supervisor"].includes(action)||!/^\d{1,9}$/.test(raw||"")||typeof current!=="string"||encoder.encode(current).length>1024)return json({error:"Invalid management operation"},400);
 const rev=Number(raw),system=await systemAdmin(db,session);
 if(action!=="assign"&&!system)return json({error:"Forbidden"},403);
 const authority=action==="assign"?"management_assignment_actors":"management_system_actors";
 const throttled=await administrativeThrottle(db,"management-admin:"+session.id,100,"/admin/management");if(throttled)return throttled;
 const actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND EXISTS(SELECT 1 FROM "+authority+" WHERE id=?)").bind(session.id,session.id).first();
 if(!actor||(proof?proof.id!==session.id||proof.passwordHash!==actor.password_hash||proof.authority!==authority||proof.sessionHash!==await digest(cookie(request)):!await verifyPassword(current,actor.password_hash,env)))return json({error:"Current password incorrect"},403);
 const guard="EXISTS(SELECT 1 FROM "+authority+" v JOIN accounts a ON a.id=v.id JOIN sessions s ON s.account_id=v.id WHERE v.id=? AND a.password_hash=? AND s.token_hash=? AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour'))";
 const args=[session.id,actor.password_hash,await digest(cookie(request))];
 let statement;
 if(action==="staff"||action==="supervisor"){
  const table=action==="staff"?"management_staff":"management_supervisors";
  const enabled=form.get("enabled");if(id===session.id||!["0","1"].includes(enabled)||(rev===0&&enabled!=="1"))return json({error:"Invalid staff operation"},400);
  statement=rev===0?db.prepare("INSERT INTO "+table+"(account_id,enabled,actor_id) SELECT ?,1,? WHERE "+guard+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,session.id,...args):db.prepare("UPDATE "+table+" SET enabled=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE account_id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(Number(enabled),session.id,id,rev,...args);
 }else{
  const slot=form.get("slot"),manager=form.get("manager");if(!["primary","deputy"].includes(slot)||typeof manager!=="string"||(manager!==""&&!safeId(manager))||manager===id||(!system&&manager===session.id)||(rev===0&&!manager))return json({error:"Invalid assignment"},400);
  statement=rev===0?db.prepare("INSERT INTO management_assignments(member_id,slot,manager_id,actor_id) SELECT ?,?,?,? WHERE "+guard+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,slot,manager,session.id,...args):db.prepare("UPDATE management_assignments SET manager_id=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE member_id=? AND slot=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(manager||null,session.id,id,slot,rev,...args);
 }
 try{const result=await statement.all();if(!oneAffected(result))return json({error:"Management operation stale or unavailable"},409);}catch{return json({error:"Management operation rejected"},409);}
 return redirect("/admin/management");
}


const organizationEnabled=env=>managementEnabled(env)&&env.PORTAL_ORGANIZATION_ENABLED==="true";

const staffPortalEnabled=env=>organizationEnabled(env)&&env.PORTAL_STAFF_ENABLED==="true";
const staffIdentity=async(db,session)=>session?db.prepare("SELECT s.account_id,s.revision,a.member_id,a.role,COALESCE(p.display_name,a.member_id,'運営メンバー') AS name FROM organization_active_staff s JOIN accounts a ON a.id=s.account_id LEFT JOIN administrator_authority p ON p.account_id=a.id WHERE s.account_id=?").bind(session.id).first():null;
const staffNoticesEnabled=env=>productionReady(env)&&staffPortalEnabled(env)&&env.PORTAL_STAFF_NOTICES_ENABLED==="true";
async function staffNoticePage(env,session,url,admin){
 if(!staffNoticesEnabled(env)||!session||(admin?!await systemAdmin(env.DB,session):!await staffIdentity(env.DB,session)))return json({error:"Forbidden"},403);
 const db=env.DB,base=admin?"/admin/staff-notices":"/staff/notices",id=url.searchParams.get("id")??"",mode=url.searchParams.get("view")??"all",raw=url.searchParams.get("offset")??"0",priority=url.searchParams.get("priority")??"all";
 if((id&&!safeId(id))||!["all","unread","seen"].includes(mode)||(admin&&mode!=="all")||!/^\d{1,6}$/.test(raw)||Number(raw)>100000||!["all",...Object.keys(noticePriorityLabels)].includes(priority)||["id","view","offset","priority"].some(k=>url.searchParams.getAll(k).length>1))return json({error:"Invalid filter"},400);
 const offset=Number(raw),action=(fields,label)=>'<form method="post" action="'+base+'">'+Object.entries(fields).map(([k,v])=>hInput(k,v)).join("")+'<button>'+esc(label)+'</button></form>';
 let create="";
 if(admin){
 const departments=(await db.prepare("SELECT id,name FROM organization_departments WHERE enabled=1 ORDER BY sort_order,name LIMIT 501").all()).results;
 const positions=(await db.prepare("SELECT p.id,p.title,d.name FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.enabled=1 AND d.enabled=1 ORDER BY d.sort_order,p.sort_order,p.title LIMIT 501").all()).results;
 if(departments.length>500||positions.length>500)return json({error:"Organization capacity exceeded"},503);
 const options=departments.map(x=>'<option value="department:'+esc(x.id)+'">部署：'+esc(x.name)+'</option>').join("")+positions.map(x=>'<option value="position:'+esc(x.id)+'">役職：'+esc(x.name)+' / '+esc(x.title)+'</option>').join("");
 create='<details><summary>運営連絡を配信する</summary><form method="post" action="'+base+'">'+hInput("action","publish")+hInput("id",crypto.randomUUID())+'<label>配信対象<select name="scope" required>'+options+'</select></label>'+inputField("title","件名",150)+textField("body","本文",3000)+'<label>重要度<select name="priority">'+Object.entries(noticePriorityLabels).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join("")+'</select></label><p>配信時点の有効な任命者が対象です。送信後は内容編集不可。取り下げて再配信できます。</p><button>配信する</button></form></details>';
 }
 const rows=(await db.prepare("SELECT n.*"+(admin?"":",x.acknowledged_at")+" FROM staff_notices n"+(admin?"":" JOIN staff_notice_current_access x ON x.notice_id=n.id AND x.account_id=?")+" WHERE 1=1 AND (?='all' OR n.priority=?)"+(id?" AND n.id=?":"")+(!admin&&mode!=="all"?(mode==="seen"?" AND x.acknowledged_at IS NOT NULL":" AND x.acknowledged_at IS NULL"):"")+" ORDER BY "+(admin?"":"(x.acknowledged_at IS NOT NULL),")+"CASE n.priority WHEN 'urgent' THEN 2 WHEN 'important' THEN 1 ELSE 0 END DESC,n.created_at DESC,n.id DESC LIMIT 21 OFFSET ?").bind(...(admin?[]:[session.id]),priority,priority,...(id?[id]:[]),offset).all()).results;
 if(id&&!rows.length&&!offset)return json({error:"Not found"},404);
 let cards="";
 for(const n of rows.slice(0,20)){
 let extra="";
 if(admin){
 const totals=await db.prepare("SELECT COUNT(*) AS total,SUM(CASE WHEN r.acknowledged_at IS NOT NULL THEN 1 ELSE 0 END) AS ack,SUM(CASE WHEN x.account_id IS NOT NULL AND r.acknowledged_at IS NULL THEN 1 ELSE 0 END) AS pending,SUM(CASE WHEN x.account_id IS NULL AND r.acknowledged_at IS NULL THEN 1 ELSE 0 END) AS unavailable FROM staff_notice_recipients r LEFT JOIN staff_notice_current_access x ON x.notice_id=r.notice_id AND x.account_id=r.account_id WHERE r.notice_id=?").bind(n.id).first();
 extra='<p>配信対象 '+esc(totals.total)+'名 / 確認済み '+esc(totals.ack||0)+'名 / 未確認 '+esc(totals.pending||0)+'名 / 対象外・取下げ '+esc(totals.unavailable||0)+'名</p>';
 if(id){
 const people=(await db.prepare("SELECT COALESCE(a.member_id,p.display_name,'運営メンバー') AS label,r.acknowledged_at,x.account_id AS eligible FROM staff_notice_recipients r JOIN accounts a ON a.id=r.account_id LEFT JOIN administrator_authority p ON p.account_id=a.id LEFT JOIN staff_notice_current_access x ON x.notice_id=r.notice_id AND x.account_id=r.account_id WHERE r.notice_id=? ORDER BY label LIMIT 500").bind(n.id).all()).results;
 extra+='<h3>確認状況</h3>'+people.map(p=>'<p>'+esc(p.label)+'：'+esc(p.acknowledged_at?"確認済み "+displayJst(p.acknowledged_at):p.eligible?"未確認":"対象外・取下げ")+'</p>').join("");
 }else extra+='<p><a href="'+base+'?id='+esc(n.id)+'">対象者別の確認状況</a></p>';
 if(n.state==="published")extra+=action({action:"withdraw",id:n.id,revision:n.revision},"連絡を取り下げる");
 }else extra=n.acknowledged_at?'<p>確認済み：'+esc(displayJst(n.acknowledged_at))+'</p>':action({action:"ack",id:n.id},"本文を確認しました");
 cards+='<article><strong>'+esc(n.title)+'</strong><p>'+esc(noticePriorityLabels[n.priority])+' / '+esc(n.scope_kind==="department"?"部署連絡":"役職連絡")+' / '+esc(n.state==="published"?"配信中":"取下げ")+'</p><pre>'+esc(n.body)+'</pre>'+extra+'</article>';
 }
 if(admin?!await systemAdmin(db,session):!await staffIdentity(db,session))return json({error:"Forbidden"},403);
 const filters=admin?"":'<p><a href="'+base+'?view=all">すべて</a>　<a href="'+base+'?view=unread">未確認</a>　<a href="'+base+'?view=seen">確認済み</a></p>';
 const priorityFilter='<form method="get" action="'+base+'">'+hInput("view",mode)+(id?hInput("id",id):"")+'<label>重要度<select name="priority">'+[["all","すべて"],...Object.entries(noticePriorityLabels)].map(([key,label])=>taskOption(key,label,priority)).join("")+'</select></label><button>絞り込む</button></form>';
 const link=base+"?view="+mode+"&priority="+priority+(id?"&id="+encodeURIComponent(id):"")+"&offset=";
 const pager=(offset?'<a href="'+esc(link+Math.max(0,offset-20))+'">前の20件</a> ':"")+(rows.length>20&&offset<100000?'<a href="'+esc(link+(offset+20))+'">次の20件</a>':"");
 return page(admin?"operations":"oxStaffNotices","",200,(admin?adminBack:'<p><a href="/staff">STAFF PORTALへ戻る</a></p>')+'<div class="portal-hero"><small>STAFF COMMUNICATION</small><h2>運営連絡・確認管理</h2><p>部署・役職の任命に基づく内部連絡です。</p></div>'+create+filters+priorityFilter+(id?'<p><a href="'+base+'">一覧へ戻る</a></p>':"")+(cards||"<p>対象の連絡はありません。</p>")+'<p>'+pager+'</p>',session.role);
}
async function saveStaffNotice(env,session,request,form,admin){
 if(!staffNoticesEnabled(env)||!session||(admin?!await systemAdmin(env.DB,session):!await staffIdentity(env.DB,session)))return json({error:"Forbidden"},403);
 const db=env.DB,id=form.get("id"),action=form.get("action"),auth=[session.id,await digest(cookie(request))];
 if(!safeId(id)||!(admin?["publish","withdraw"]:["ack"]).includes(action))return json({error:"Invalid action"},400);
 let q;
 if(action==="publish"){
 const scope=String(form.get("scope")||"").split(":"),title=getText(form,"title",150,true),body=getText(form,"body",3000,true),priority=form.get("priority");
 if(scope.length!==2||!["department","position"].includes(scope[0])||!safeId(scope[1])||!title||!body||!Object.hasOwn(noticePriorityLabels,priority))return json({error:"Invalid notice"},400);
 q=db.prepare("INSERT INTO staff_notices(id,scope_kind,scope_id,title,body,priority,actor_id) SELECT ?,?,?,?,?,?,? WHERE "+projectSessionGuard+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,...scope,title,body,priority,session.id,...auth);
 }else if(action==="withdraw"){
 const rev=form.get("revision");if(!/^[1-9][0-9]{0,8}$/.test(rev||""))return json({error:"Invalid revision"},400);
 q=db.prepare("UPDATE staff_notices SET state='withdrawn',revision=revision+1,actor_id=? WHERE id=? AND revision=? AND state='published' AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(session.id,id,Number(rev),...auth);
 }else{
 q=db.prepare("UPDATE staff_notice_recipients SET acknowledged_at=CURRENT_TIMESTAMP WHERE notice_id=? AND account_id=? AND acknowledged_at IS NULL AND EXISTS(SELECT 1 FROM staff_notice_current_access x WHERE x.notice_id=? AND x.account_id=?) AND "+projectSessionGuard+" RETURNING 1 AS affected").bind(id,session.id,id,session.id,...auth);
 }
 try{if(!oneAffected(await q.all()))return json({error:"Notice changed or unavailable"},409);}catch(error){if(!/constraint|staff notice .*unavailable|staff notice unavailable/i.test(String(error)+" "+String(error.cause)))throw error;return json({error:"Notice rejected"},409);}
 return redirect(admin?"/admin/staff-notices?id="+id:"/staff/notices");
}
const workEnabled=env=>productionReady(env)&&staffPortalEnabled(env)&&env.PORTAL_DEPARTMENT_WORK_ENABLED==="true";
const meetingsEnabled=env=>productionReady(env)&&staffPortalEnabled(env)&&env.PORTAL_STAFF_MEETINGS_ENABLED==="true";
const meetingPath=department=>"/staff/meetings?department="+encodeURIComponent(department);
const meetingKinds={agenda:"会議予定・議題",minutes:"議事録・決定事項"};
const meetingSessionGuard=`EXISTS(SELECT 1 FROM staff_meeting_access x JOIN sessions s ON s.account_id=x.account_id
 JOIN accounts a ON a.id=x.account_id WHERE x.account_id=? AND x.department_id=? AND s.token_hash=? AND s.expires_at>unixepoch() AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')))`;
async function staffMeetingsPage(env,session,url){
 if(!meetingsEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,scopes=(await db.prepare("SELECT x.department_id,d.name FROM staff_meeting_access x JOIN organization_departments d ON d.id=x.department_id WHERE x.account_id=? ORDER BY d.sort_order,d.name LIMIT 501").bind(session.id).all()).results;
 if(!scopes.length)return json({error:"Forbidden"},403);
 if(scopes.length>500)return json({error:"Meeting scope capacity exceeded"},503);
 const department=url.searchParams.get("department")??scopes[0].department_id,scope=scopes.find(x=>x.department_id===department);
 if(!scope)return json({error:"Not found"},404);
 const offset=url.searchParams.get("offset")??"0";
 if(!/^\d{1,6}$/.test(offset)||url.searchParams.getAll("department").length>1||url.searchParams.getAll("offset").length>1)return json({error:"Invalid filter"},400);
 const n=Number(offset),path=meetingPath(department);
 const rows=(await db.prepare("SELECT r.id,r.kind,r.meeting_date,r.title,r.body,r.created_at FROM staff_meeting_records r JOIN staff_meeting_access x ON x.department_id=r.department_id AND x.account_id=? WHERE r.department_id=? ORDER BY r.meeting_date DESC,r.created_at DESC,r.id DESC LIMIT 51 OFFSET ?").bind(session.id,department,n).all()).results;
 if(!await db.prepare("SELECT 1 FROM staff_meeting_access WHERE department_id=? AND account_id=?").bind(department,session.id).first())return json({error:"Forbidden"},403);
 const links=scopes.map(x=>'<a href="'+meetingPath(x.department_id)+'">'+esc(x.name)+'</a>').join("　");
 const form='<form method="post" action="/staff/meetings">'+hInput("department",department)+hInput("id",crypto.randomUUID())+'<label>種類<select name="kind"><option value="agenda">会議予定・議題</option><option value="minutes">議事録・決定事項</option></select></label><label>会議日（JST）<input type="date" name="meeting_date" value="'+esc(jstDate())+'" required></label>'+inputField("title","会議名",150,"")+textField("body","議題・内容・決定事項",4000,"")+'<p>登録後は編集・削除できません。訂正は別の記録として追記してください。機密性の高い個人情報は記載しないでください。</p><button>記録を登録</button></form>';
 const cards=rows.slice(0,50).map(r=>'<article><small>'+esc(r.meeting_date)+' / '+esc(meetingKinds[r.kind])+'</small><h3>'+esc(r.title)+'</h3><p style="white-space:pre-wrap">'+esc(r.body)+'</p><small>登録：'+esc(displayJst(r.created_at))+'</small></article>').join("");
 const pager=(n?'<a href="'+path+'&amp;offset='+Math.max(0,n-50)+'">前の50件</a>　':"")+(rows.length>50&&n<=999949?'<a href="'+path+'&amp;offset='+(n+50)+'">次の50件</a>':"");
 return page("oxStaffMeetings","",200,'<p><a href="/staff">STAFF PORTALへ戻る</a></p><div class="portal-hero"><small>MEETING CENTER</small><h2>運営会議・議事録</h2><p>'+esc(scope.name)+'</p></div><p>'+links+'</p>'+form+'<h2>会議記録</h2>'+(cards||"<p>記録はありません。</p>")+'<p>'+pager+'</p>',session.role);
}
async function saveStaffMeeting(env,session,request,form){
 if(!meetingsEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,department=form.get("department"),id=form.get("id"),kind=form.get("kind"),day=form.get("meeting_date"),title=getText(form,"title",150,true),body=getText(form,"body",4000,true);
 if(!safeId(department)||!safeId(id)||!Object.hasOwn(meetingKinds,kind)||typeof day!=="string"||!dateValid(day)||!title||!body)return json({error:"Invalid meeting record"},400);
 const args=[session.id,department,await digest(cookie(request))];
 if(!await db.prepare("SELECT 1 WHERE "+meetingSessionGuard).bind(...args).first())return json({error:"Forbidden"},403);
 try{const result=await db.prepare("INSERT INTO staff_meeting_records(id,department_id,kind,meeting_date,title,body,actor_id) SELECT ?,?,?,?,?,?,? WHERE "+meetingSessionGuard+" ON CONFLICT(id) DO NOTHING RETURNING 1 AS affected").bind(id,department,kind,day,title,body,session.id,...args).all();
 if(!oneAffected(result))return json({error:"Meeting record already submitted or permission changed"},409);
 }catch(error){if(!/constraint|meeting record unavailable/i.test(String(error)+" "+String(error.cause)))throw error;return json({error:"Meeting record rejected"},409);}
 return redirect(meetingPath(department));
}
const requestsEnabled=env=>productionReady(env)&&staffPortalEnabled(env)&&env.PORTAL_STAFF_REQUESTS_ENABLED==="true";
const staffRequestKinds={submit:"部署間業務依頼の提出",decide:"依頼の承認・却下"};
const staffRequestStates={pending:"承認待ち",approved:"承認済み",rejected:"却下",cancelled:"取下げ"};
const staffRequestGuard=`EXISTS(SELECT 1 FROM staff_request_access x JOIN sessions s ON s.account_id=x.account_id JOIN accounts a ON a.id=x.account_id
 WHERE x.account_id=? AND x.department_id=? AND x.kind=? AND s.token_hash=? AND s.expires_at>unixepoch() AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')))`;
async function staffRequestsPage(env,session,url){
 if(!requestsEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,scopes=(await db.prepare("SELECT x.department_id,x.kind,d.name FROM staff_request_access x JOIN organization_departments d ON d.id=x.department_id WHERE x.account_id=? ORDER BY d.sort_order,d.name,x.kind LIMIT 1001").bind(session.id).all()).results;
 if(!scopes.length)return json({error:"Forbidden"},403);
 if(scopes.length>1000)return json({error:"Request scope capacity exceeded"},503);
 const raw=url.searchParams.get("offset")??"0",state=url.searchParams.get("state")??"pending";
 if(!/^[0-9]{1,6}$/.test(raw)||!["all",...Object.keys(staffRequestStates)].includes(state)||url.searchParams.getAll("offset").length>1||url.searchParams.getAll("state").length>1)return json({error:"Invalid filter"},400);
 const offset=Number(raw),base="/staff/requests?state="+state;
 const targets=(await db.prepare("SELECT DISTINCT d.id,d.name,d.sort_order FROM organization_departments d JOIN staff_request_access x ON x.department_id=d.id AND x.kind='decide' WHERE x.account_id<>? AND NOT EXISTS(SELECT 1 FROM account_links l WHERE (l.admin_id=? AND l.member_id=x.account_id) OR (l.member_id=? AND l.admin_id=x.account_id)) ORDER BY d.sort_order,d.name LIMIT 501").bind(session.id,session.id,session.id).all()).results;
 if(targets.length>500)return json({error:"Request scope capacity exceeded"},503);
 const forms=scopes.filter(x=>x.kind==="submit").map(x=>{
 const options=targets.filter(t=>t.id!==x.department_id).map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join("");
 return options?'<details><summary>'+esc(x.name)+'から新規依頼</summary><form method="post" action="/staff/requests">'+hInput("action","submit")+hInput("id",crypto.randomUUID())+hInput("source",x.department_id)+'<label>依頼先<select name="target" required>'+options+'</select></label>'+inputField("title","依頼名",150,"")+textField("body","依頼内容",3000,"")+'<label>希望期限（JST）<input type="date" name="due_date"></label><p>依頼先の決裁権限者と依頼元の提出権限者が閲覧できます。機密性の高い個人情報は入力しないでください。</p><button>承認依頼を提出</button></form></details>':"";
 }).join("");
 const access="EXISTS(SELECT 1 FROM staff_request_access x WHERE x.account_id=? AND ((x.kind='submit' AND x.department_id=r.source_id) OR (x.kind='decide' AND x.department_id=r.target_id)))";
 const filter=state==="all"?"":" AND r.state=?";
 const rows=(await db.prepare("SELECT r.*,s.name source_name,t.name target_name,EXISTS(SELECT 1 FROM staff_request_access x WHERE x.account_id=? AND x.department_id=r.target_id AND x.kind='decide') AND r.requester_id<>? AND NOT EXISTS(SELECT 1 FROM account_links l WHERE (l.admin_id=r.requester_id AND l.member_id=?) OR (l.member_id=r.requester_id AND l.admin_id=?)) can_decide,EXISTS(SELECT 1 FROM staff_request_access x WHERE x.account_id=? AND x.department_id=r.source_id AND x.kind='submit') AND r.requester_id=? can_cancel FROM staff_department_requests r JOIN organization_departments s ON s.id=r.source_id JOIN organization_departments t ON t.id=r.target_id WHERE "+access+filter+" ORDER BY r.created_at DESC,r.id DESC LIMIT 51 OFFSET ?").bind(session.id,session.id,session.id,session.id,session.id,session.id,session.id,...(state==="all"?[]:[state]),offset).all()).results;
 if(!await db.prepare("SELECT 1 FROM staff_request_access WHERE account_id=? LIMIT 1").bind(session.id).first())return json({error:"Forbidden"},403);
 const cards=rows.slice(0,50).map(r=>{
 const decisions=r.state==="pending"&&(r.can_decide||r.can_cancel)?'<form method="post" action="/staff/requests">'+hInput("id",r.id)+hInput("revision",r.revision)+textField("note","判断・取下げ理由",1000,"")+(r.can_decide?'<button name="action" value="approved">承認</button> <button name="action" value="rejected">却下</button>':"")+(r.can_cancel?'<button name="action" value="cancelled">取下げ</button>':"")+'</form>':"";
 return '<article><small>'+esc(staffRequestStates[r.state])+' / '+esc(r.source_name)+' → '+esc(r.target_name)+'</small><h3>'+esc(r.title)+'</h3><p style="white-space:pre-wrap">'+esc(r.body)+'</p><p>希望期限：'+esc(r.due_date||"未設定")+'</p><small>提出：'+esc(displayJst(r.created_at))+'</small>'+(r.decision_note?'<p>判断理由：'+esc(r.decision_note)+'</p>':"")+decisions+'</article>';
 }).join("");
 const filters='<form method="get" action="/staff/requests"><label>状態<select name="state">'+Object.entries({all:"すべて",...staffRequestStates}).map(([key,label])=>'<option value="'+key+'"'+(state===key?" selected":"")+'>'+label+'</option>').join("")+'</select></label><button>表示</button></form>';
 const pager=(offset?'<a href="'+base+'&amp;offset='+Math.max(0,offset-50)+'">前の50件</a>　':"")+(rows.length>50&&offset<=999949?'<a href="'+base+'&amp;offset='+(offset+50)+'">次の50件</a>':"");
 return page("oxStaffRequests","",200,'<p><a href="/staff">STAFF PORTALへ戻る</a></p><div class="portal-hero"><small>REQUEST CENTER</small><h2>部署間業務依頼・承認</h2><p>内部承認であり、外部契約や支払いを行う機能ではありません。</p></div>'+forms+filters+(cards||"<p>該当する依頼はありません。</p>")+'<p>'+pager+'</p>',session.role);
}
async function saveStaffRequest(env,session,request,form){
 if(!requestsEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,id=form.get("id"),action=form.get("action"),hash=await digest(cookie(request));
 if(!safeId(id)||!["submit","approved","rejected","cancelled"].includes(action))return json({error:"Invalid request"},400);
 try{
 let result;
 if(action==="submit"){
 const source=form.get("source"),target=form.get("target"),title=getText(form,"title",150,true),body=getText(form,"body",3000,true),due=form.get("due_date");
 if(!safeId(source)||!safeId(target)||source===target||!title||!body||typeof due!=="string"||(due&&!dateValid(due)))return json({error:"Invalid request fields"},400);
 const args=[session.id,source,"submit",hash];
 if(!await db.prepare("SELECT 1 WHERE "+staffRequestGuard).bind(...args).first())return json({error:"Forbidden"},403);
 result=await db.prepare("INSERT INTO staff_department_requests(id,source_id,target_id,requester_id,title,body,due_date) SELECT ?,?,?,?,?,?,? WHERE "+staffRequestGuard+" ON CONFLICT(id) DO NOTHING RETURNING 1 AS affected").bind(id,source,target,session.id,title,body,due,...args).all();
 }else{
 const rev=form.get("revision"),note=getText(form,"note",1000,true);
 if(!/^[1-9][0-9]{0,8}$/.test(rev||"")||!note)return json({error:"Invalid decision"},400);
 const side=action==="cancelled"?"source_id":"target_id",kind=action==="cancelled"?"submit":"decide";
 const row=await db.prepare("SELECT r."+side+" AS department,r.requester_id FROM staff_department_requests r JOIN staff_request_access x ON x.department_id=r."+side+" AND x.kind=? AND x.account_id=? WHERE r.id=?").bind(kind,session.id,id).first();
 if(!row)return json({error:"Forbidden"},403);
 if(action==="cancelled"?row.requester_id!==session.id:row.requester_id===session.id||!!await db.prepare("SELECT 1 FROM account_links WHERE (admin_id=? AND member_id=?) OR (member_id=? AND admin_id=?)").bind(row.requester_id,session.id,row.requester_id,session.id).first())return json({error:"Forbidden"},403);
 const args=[session.id,row.department,kind,hash];
 result=await db.prepare("UPDATE staff_department_requests SET state=?,decision_by=?,decision_note=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='pending' AND revision=? AND "+side+"=? AND "+staffRequestGuard+" RETURNING 1 AS affected").bind(action,session.id,note,id,Number(rev),row.department,...args).all();
 }
 if(!oneAffected(result))return json({error:"Request changed or duplicate"},409);
 }catch(error){if(!/constraint|request .* unavailable/i.test(String(error)+" "+String(error.cause)))throw error;return json({error:"Request rejected"},409);}
 return redirect("/staff/requests");
}
const resourcesEnabled=env=>productionReady(env)&&staffPortalEnabled(env)&&env.PORTAL_STAFF_RESOURCES_ENABLED==="true";
const staffResourceKinds={read:"運営資料閲覧",manage:"運営資料編集・公開停止"};
const staffResourceCategories={manual:"運営マニュアル",procedure:"手順書",reference:"参考資料"};
const resourcePath=department=>"/staff/resources?department="+encodeURIComponent(department);
const resourceGuard=`EXISTS(SELECT 1 FROM staff_resource_access x JOIN sessions s ON s.account_id=x.account_id JOIN accounts a ON a.id=x.account_id
 WHERE x.account_id=? AND x.department_id=? AND x.kind='manage' AND s.token_hash=? AND s.expires_at>unixepoch() AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')))`;
async function staffResourcesPage(env,session,url){
 if(!resourcesEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,scopes=(await db.prepare("SELECT x.department_id,d.name,MAX(CASE WHEN x.kind='manage' THEN 1 ELSE 0 END) AS manage FROM staff_resource_access x JOIN organization_departments d ON d.id=x.department_id WHERE x.account_id=? GROUP BY x.department_id,d.name,d.sort_order ORDER BY d.sort_order,d.name LIMIT 501").bind(session.id).all()).results;
 if(!scopes.length)return json({error:"Forbidden"},403);
 if(scopes.length>500)return json({error:"Resource scope capacity exceeded"},503);
 const department=url.searchParams.get("department")??scopes[0].department_id,scope=scopes.find(x=>x.department_id===department);
 if(!scope)return json({error:"Not found"},404);
 const raw=url.searchParams.get("offset")??"0",archived=url.searchParams.get("archived")??"0",path=resourcePath(department);
 if(!/^[0-9]{1,6}$/.test(raw)||!["0","1"].includes(archived)||["department","offset","archived"].some(k=>url.searchParams.getAll(k).length>1))return json({error:"Invalid filter"},400);
 if(archived==="1"&&!scope.manage)return json({error:"Forbidden"},403);
 const offset=Number(raw),enabled=archived==="1"?0:1;
 const query=knowledgeQuery(env,url);if(!query)return json({error:"Invalid search"},400);
 const search=knowledgeCenterEnabled(env),q=query.q,category=search?(url.searchParams.get("category")??"all"):"all";
 if(search&&((category!=="all"&&!Object.hasOwn(staffResourceCategories,category))||url.searchParams.getAll("category").length>1))return json({error:"Invalid category"},400);
 const rows=(await db.prepare("SELECT r.id,r.category,r.title,r.body,r.enabled,r.revision,r.updated_at FROM staff_resources r WHERE r.department_id=? AND r.enabled=? AND EXISTS(SELECT 1 FROM staff_resource_access x WHERE x.department_id=r.department_id AND x.account_id=? AND (r.enabled=1 OR x.kind='manage'))"+(search?" AND (?='all' OR r.category=?) AND (?='' OR instr(lower(r.title),lower(?))>0 OR instr(lower(r.body),lower(?))>0)":"")+" ORDER BY r.updated_at DESC,r.id DESC LIMIT 51 OFFSET ?").bind(department,enabled,session.id,...(search?[category,category,q,q,q]:[]),offset).all()).results;
 const current=await db.prepare("SELECT MAX(CASE WHEN kind='manage' THEN 1 ELSE 0 END) AS manage FROM staff_resource_access WHERE department_id=? AND account_id=?").bind(department,session.id).first();
 if(current?.manage==null||(enabled===0&&!current.manage))return json({error:"Forbidden"},403);
 const form=(r={})=>'<form method="post" action="/staff/resources">'+hInput("department",department)+hInput("id",r.id||crypto.randomUUID())+hInput("revision",r.revision||0)+'<label>種類<select name="category">'+Object.entries(staffResourceCategories).map(([key,label])=>'<option value="'+key+'"'+((r.category||"manual")===key?" selected":"")+'>'+label+'</option>').join("")+'</select></label>'+inputField("title","資料名",150,r.title||"")+textField("body","資料本文（テキスト）",8000,r.body||"")+(r.id?'<label>状態<select name="enabled"><option value="1"'+(r.enabled?" selected":"")+'>公開中（部署内）</option><option value="0"'+(!r.enabled?" selected":"")+'>公開停止</option></select></label>':hInput("enabled","1"))+'<p>部署内の権限者だけに表示します。認証情報や機密性の高い個人情報を登録しないでください。</p><button>資料を保存</button></form>';
 const links=scopes.map(x=>'<a href="'+resourcePath(x.department_id)+'">'+esc(x.name)+'</a>').join("　");
 const cards=rows.slice(0,50).map(r=>'<article><small>'+esc(staffResourceCategories[r.category])+' / Rev '+esc(r.revision)+'</small><h3>'+esc(r.title)+'</h3><p style="white-space:pre-wrap">'+esc(r.body)+'</p><small>更新：'+esc(displayJst(r.updated_at))+'</small>'+(current.manage?'<details><summary>資料を編集</summary>'+form(r)+'</details>':"")+'</article>').join("");
 const searchForm=search?'<form method="get" action="/staff/resources">'+hInput("department",department)+hInput("archived",archived)+'<label>種類<select name="category">'+[["all","すべて"],...Object.entries(staffResourceCategories)].map(([k,v])=>'<option value="'+k+'"'+(k===category?' selected':'')+'>'+esc(v)+'</option>').join("")+'</select></label>'+knowledgeSearchField(q)+'<button>検索</button></form>':"";
 const filter=path+"&amp;archived="+archived+(search?"&amp;category="+encodeURIComponent(category)+"&amp;q="+encodeURIComponent(q):""),pager=(offset?'<a href="'+filter+'&amp;offset='+Math.max(0,offset-50)+'">前の50件</a>　':"")+(rows.length>50&&offset<=999949?'<a href="'+filter+'&amp;offset='+(offset+50)+'">次の50件</a>':"");
 return page("oxStaffResources","",200,'<p><a href="/staff">STAFF PORTALへ戻る</a></p><div class="portal-hero"><small>RESOURCE CENTER</small><h2>運営マニュアル・資料共有</h2><p>'+esc(scope.name)+'</p></div><p>'+links+'</p>'+(current.manage?'<p><a href="'+path+'">公開中</a>　<a href="'+path+'&amp;archived=1">公開停止</a></p><details><summary>新規資料を登録</summary>'+form()+'</details>':"")+'<h2>'+ (enabled?"公開中の資料":"公開停止の資料")+'</h2>'+searchForm+(cards||"<p>資料はありません。</p>")+'<p>'+pager+'</p>',session.role);
}
async function saveStaffResource(env,session,request,form){
 if(!resourcesEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,department=form.get("department"),id=form.get("id"),rev=form.get("revision"),category=form.get("category"),title=getText(form,"title",150,true),body=getText(form,"body",8000,true),enabled=form.get("enabled");
 if(!safeId(department)||!safeId(id)||!/^[0-9]{1,9}$/.test(rev||"")||!Object.hasOwn(staffResourceCategories,category)||!title||!body||!["0","1"].includes(enabled)||(Number(rev)===0&&enabled!=="1"))return json({error:"Invalid resource"},400);
 const args=[session.id,department,await digest(cookie(request))];
 if(!await db.prepare("SELECT 1 WHERE "+resourceGuard).bind(...args).first())return json({error:"Forbidden"},403);
 try{
 const q=Number(rev)===0?db.prepare("INSERT INTO staff_resources(id,department_id,category,title,body,actor_id) SELECT ?,?,?,?,?,? WHERE "+resourceGuard+" ON CONFLICT(id) DO NOTHING RETURNING 1 AS affected").bind(id,department,category,title,body,session.id,...args)
 :db.prepare("UPDATE staff_resources SET category=?,title=?,body=?,enabled=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND department_id=? AND revision=? AND "+resourceGuard+" RETURNING 1 AS affected").bind(category,title,body,Number(enabled),session.id,id,department,Number(rev),...args);
 if(!oneAffected(await q.all()))return json({error:"Resource changed or duplicate"},409);
 }catch(error){if(!/constraint|resource unavailable/i.test(String(error)+" "+String(error.cause)))throw error;return json({error:"Resource rejected"},409);}
 return redirect(resourcePath(department)+(enabled==="0"?"&archived=1":""));
}
async function staffProgressHtml(env,session){
 const db=env.DB,today=jstDate();
 const specs=[];
 if(workEnabled(env)){
  for(const [kind,label,states] of [["task","部署タスク","'open','doing'"],["partnership","営業案件","'inquiry','negotiating','agreed'"]]){
   const scope="EXISTS(SELECT 1 FROM department_work_access x WHERE x.department_id=w.department_id AND x.kind=w.kind AND x.account_id=?)";
   specs.push([label,"/staff/work","SELECT CASE WHEN EXISTS(SELECT 1 FROM department_work_access WHERE account_id=? AND kind=?) THEN (SELECT COUNT(*) FROM department_work_items w WHERE w.kind=? AND w.state IN ("+states+") AND "+scope+") END AS total, CASE WHEN EXISTS(SELECT 1 FROM department_work_access WHERE account_id=? AND kind=?) THEN (SELECT COUNT(*) FROM department_work_items w WHERE w.kind=? AND w.state IN ("+states+") AND w.due_date<>'' AND w.due_date<? AND "+scope+") END AS overdue",[session.id,kind,kind,session.id,session.id,kind,kind,today,session.id]]);
  }
 }
 if(requestsEnabled(env))specs.push(["承認待ちの業務依頼","/staff/requests","SELECT CASE WHEN EXISTS(SELECT 1 FROM staff_request_access WHERE account_id=?) THEN (SELECT COUNT(*) FROM staff_department_requests r WHERE r.state='pending' AND EXISTS(SELECT 1 FROM staff_request_access x WHERE x.account_id=? AND ((x.kind='submit' AND x.department_id=r.source_id) OR (x.kind='decide' AND x.department_id=r.target_id)))) END AS total",[session.id,session.id]]);
 if(meetingsEnabled(env))specs.push(["本日以降の会議予定","/staff/meetings","SELECT CASE WHEN EXISTS(SELECT 1 FROM staff_meeting_access WHERE account_id=?) THEN (SELECT COUNT(*) FROM staff_meeting_records r WHERE r.kind='agenda' AND r.meeting_date>=? AND EXISTS(SELECT 1 FROM staff_meeting_access x WHERE x.account_id=? AND x.department_id=r.department_id)) END AS total",[session.id,today,session.id]]);
 if(resourcesEnabled(env))specs.push(["閲覧可能な運営資料","/staff/resources","SELECT CASE WHEN EXISTS(SELECT 1 FROM staff_resource_access WHERE account_id=?) THEN (SELECT COUNT(*) FROM staff_resources r WHERE r.enabled=1 AND EXISTS(SELECT 1 FROM staff_resource_access x WHERE x.account_id=? AND x.department_id=r.department_id)) END AS total",[session.id,session.id]]);
 const cards=await Promise.all(specs.map(async([label,href,query,args])=>{try{const r=await db.prepare(query).bind(...args).first();if(!Number.isSafeInteger(r?.total)||r.total<0)return "";return '<a class="portal-metric" href="'+href+'"><small>'+esc(label)+'</small><strong>'+esc(r.total)+'件</strong>'+(Number.isSafeInteger(r.overdue)?'<span>期限超過 '+esc(r.overdue)+'件</span>':"")+'</a>';}catch{return "";}}));
 const html=cards.join("");
 return html?'<h2>部署業務の進捗</h2><p>閲覧権限のある範囲のみ集計します。取得できない項目は表示しません。</p><div class="portal-metrics">'+html+'</div>':"";
}
const partnershipCenterEnabled=env=>workEnabled(env)&&env.PORTAL_PARTNERSHIP_CENTER_ENABLED==="true";
const partnerKinds={agency:"外部事務所",creator:"個人クリエイター",organization:"団体・企業",other:"その他"};
async function partnershipCenterPage(env,session,url){
 if(!partnershipCenterEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,base="/staff/partners",scopes=(await db.prepare("SELECT x.department_id,d.name FROM department_work_access x JOIN organization_departments d ON d.id=x.department_id WHERE x.account_id=? AND x.kind='partnership' ORDER BY d.name LIMIT 501").bind(session.id).all()).results;
 if(!scopes.length)return json({error:"Forbidden"},403);
 if(scopes.length>500)return json({error:"Scope capacity exceeded"},503);
 const dep=url.searchParams.get("department")??scopes[0].department_id,scope=scopes.find(x=>x.department_id===dep);
 if(!scope)return json({error:"Not found"},404);
 const access="EXISTS(SELECT 1 FROM department_work_access WHERE account_id=? AND department_id=? AND kind='partnership')",args=[session.id,dep];
 const [partners,cases]=await db.batch([db.prepare("SELECT * FROM partnership_directory WHERE department_id=? AND "+access+" ORDER BY state,name,id LIMIT 201").bind(dep,...args),db.prepare("SELECT w.id,w.title,w.partner,w.revision,l.partner_id,l.revision AS link_revision FROM department_work_items w LEFT JOIN partnership_case_links l ON l.item_id=w.id WHERE w.department_id=? AND w.kind='partnership' AND "+access+" ORDER BY w.updated_at DESC,w.id LIMIT 100").bind(dep,...args)]);
 if(!await db.prepare("SELECT 1 WHERE "+access).bind(...args).first())return json({error:"Forbidden"},403);
 const records=partners.results.slice(0,200);
 const form=(r={})=>'<form method="post" action="'+base+'">'+hInput("action","save")+hInput("department",dep)+hInput("id",r.id||crypto.randomUUID())+hInput("revision",r.revision||0)+inputField("name","提携先名",120,r.name||"")+'<label>区分<select name="kind">'+Object.entries(partnerKinds).map(([k,v])=>taskOption(k,v,r.kind||"agency")).join("")+'</select></label>'+textField("contact","業務連絡先・備考（部署内限定）",500,r.contact||"")+'<label>状態<select name="state">'+taskOption("active","有効",r.state||"active")+taskOption("archived","保管",r.state||"active")+'</select></label><button>保存</button></form>';
 const links=scopes.map(x=>'<a href="'+base+'?department='+encodeURIComponent(x.department_id)+'">'+esc(x.name)+'</a>').join("　");
 const cards=records.map(r=>'<article><h3>'+esc(r.name)+'</h3><p>'+esc(partnerKinds[r.kind])+' / '+esc(r.state==="active"?"有効":"保管")+'</p><pre>'+esc(r.contact)+'</pre><details><summary>編集</summary>'+form(r)+'</details></article>').join("");
 const caseForms=cases.results.map(w=>'<article><strong>'+esc(w.title)+'</strong><p>既存相手先：'+esc(w.partner)+'</p><form method="post" action="'+base+'">'+hInput("action","link")+hInput("department",dep)+hInput("id",w.id)+hInput("revision",w.link_revision||0)+hInput("case_revision",w.revision)+'<label>提携先<select name="partner">'+taskOption("","未連携・解除",w.partner_id||"")+records.filter(r=>r.state==="active"||r.id===w.partner_id).map(r=>taskOption(r.id,r.name,w.partner_id)).join("")+'</select></label><button>連携を保存</button></form></article>').join("");
 return page("departmentWork","",200,'<p><a href="/staff">STAFF PORTALへ戻る</a>　<a href="'+esc(workPath(dep,"partnership"))+'">営業案件へ</a></p><h2>外部事務所・提携先管理</h2><p>'+links+'</p><p>'+esc(scope.name)+'の営業権限者のみ閲覧可能。外部への自動連絡は行いません。</p>'+(partners.results.length<200?'<details><summary>提携先を登録</summary>'+form()+'</details>':"<p>台帳上限に達しました。</p>")+cards+'<h2>既存営業案件との連携（最新100件）</h2>'+caseForms,session.role);
}
async function savePartnershipCenter(env,session,request,form){
 if(!partnershipCenterEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,dep=form.get("department"),id=form.get("id"),rev=form.get("revision"),action=form.get("action");
 if(!safeId(dep)||!safeId(id)||!/^\d{1,9}$/.test(rev||""))return json({error:"Invalid record"},400);
 const guard=workSessionGuard,auth=[session.id,dep,"partnership",await digest(cookie(request))];
 if(!await db.prepare("SELECT 1 WHERE "+guard).bind(...auth).first())return json({error:"Forbidden"},403);
 let q;
 if(action==="save"){
 const name=getText(form,"name",120,true),kind=form.get("kind"),contact=getText(form,"contact",500),state=form.get("state");
 if(!name||contact===null||!Object.hasOwn(partnerKinds,kind)||!["active","archived"].includes(state)||(Number(rev)===0&&state!=="active"))return json({error:"Invalid partner"},400);
 q=Number(rev)===0?db.prepare("INSERT INTO partnership_directory(id,department_id,name,kind,contact,state,actor_id) SELECT ?,?,?,?,?,?,? WHERE "+guard+" AND (SELECT COUNT(*) FROM partnership_directory WHERE department_id=?)<200 ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,dep,name,kind,contact,state,session.id,...auth,dep):db.prepare("UPDATE partnership_directory SET name=?,kind=?,contact=?,state=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND department_id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(name,kind,contact,state,session.id,id,dep,Number(rev),...auth);
 }else if(action==="link"){
 const partner=form.get("partner"),cr=form.get("case_revision");
 if(typeof partner!=="string"||(partner&&!safeId(partner))||!/^\d{1,9}$/.test(cr||"")||(!partner&&Number(rev)===0))return json({error:"Invalid link"},400);
 const valid="EXISTS(SELECT 1 FROM department_work_items WHERE id=? AND department_id=? AND kind='partnership' AND revision=?) AND (?='' OR EXISTS(SELECT 1 FROM partnership_directory WHERE id=? AND department_id=? AND state='active'))",va=[id,dep,Number(cr),partner,partner,dep];
 q=Number(rev)===0?db.prepare("INSERT INTO partnership_case_links(item_id,partner_id,actor_id) SELECT ?,?,? WHERE "+guard+" AND "+valid+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,partner,session.id,...auth,...va):db.prepare("UPDATE partnership_case_links SET partner_id=?,actor_id=?,revision=revision+1 WHERE item_id=? AND revision=? AND "+guard+" AND "+valid+" RETURNING 1 AS affected").bind(partner||null,session.id,id,Number(rev),...auth,...va);
 }else return json({error:"Invalid action"},400);
 try{if(!oneAffected(await q.all()))return json({error:"Partner changed or unavailable"},409);}catch(error){if(!/constraint|partner.*unavailable/i.test(String(error)+" "+String(error.cause)))throw error;return json({error:"Partner rejected"},409);}
 return redirect("/staff/partners?department="+encodeURIComponent(dep));
}
const workKinds={task:"部署タスク",partnership:"営業案件"};
const workStates={task:taskStatuses,partnership:{inquiry:"相談受付",negotiating:"調整中",agreed:"合意・実施中",closed:"完了",declined:"見送り"}};
const workPath=(department,kind)=>"/staff/work?department="+encodeURIComponent(department)+"&kind="+encodeURIComponent(kind);

const workSessionGuard=`EXISTS(SELECT 1 FROM department_work_access x JOIN sessions s ON s.account_id=x.account_id
 JOIN accounts a ON a.id=x.account_id WHERE x.account_id=? AND x.department_id=? AND x.kind=?
 AND s.token_hash=? AND s.expires_at>unixepoch() AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')))`;
const workClosed=state=>["done","cancelled","closed","declined"].includes(state);

async function departmentNotesPage(db,session,url,scope){
 const id=url.searchParams.get("item"),rawBefore=url.searchParams.get("before")??"0";
 if(!safeId(id)||!/^\d{1,15}$/.test(rawBefore))return json({error:"Invalid item"},400);
 const base=workPath(scope.department_id,scope.kind),itemUrl=base+"&item="+id,before=Number(rawBefore);
 const access=`FROM department_work_items w JOIN department_work_access x ON x.department_id=w.department_id AND x.kind=w.kind
  WHERE w.id=? AND w.department_id=? AND w.kind=? AND x.account_id=?`;
 const args=[id,scope.department_id,scope.kind,session.id];
 const [items,notes]=await db.batch([
  db.prepare("SELECT w.title,w.state,w.revision "+access).bind(...args),
  db.prepare(`SELECT n.body,n.seq,n.created_at,COALESCE(p.display_name,a.member_id,'運営メンバー') AS label FROM department_work_notes n
   LEFT JOIN accounts a ON a.id=n.actor_id LEFT JOIN administrator_authority p ON p.account_id=n.actor_id
   WHERE n.item_id IN(SELECT w.id `+access+") AND (?=0 OR n.seq<?) ORDER BY n.seq DESC LIMIT 26").bind(...args,before,before)
 ]);
 const row=items.results[0];
 if(!row)return json({error:"Not found"},404);
 const shown=notes.results.slice(0,25);
 const list=shown.map(n=>'<article><strong>'+esc(n.label)+'</strong><small>　'+esc(displayJst(n.created_at))+'</small><p>'+esc(n.body).replace(/\n/g,"<br>")+'</p></article>').join("");
 const form='<form method="post" action="/staff/work/note">'+hInput("department",scope.department_id)+hInput("kind",scope.kind)+hInput("id",id)
  +hInput("revision",row.revision)+hInput("note_id",crypto.randomUUID())+textField("body","引継ぎメモ",1500)+'<button>メモを追加</button></form>';
 const older=notes.results.length>25?'<p><a href="'+esc(itemUrl+"&before="+shown[24].seq)+'">以前のメモ</a></p>':"";
 return page("departmentWork","",200,'<p><a href="'+esc(base+(workClosed(row.state)?"&closed=1":""))+'">案件一覧へ戻る</a></p><h2>'+esc(row.title)+'</h2><p>'+esc(scope.name)+'でこの業務の権限を持つ運営メンバーが閲覧できます。</p>'+form+'<h3>引継ぎ履歴</h3>'+(before?'<a href="'+esc(itemUrl)+'">最新のメモへ</a>':"")+(list||'<p>メモはありません。</p>')+older,session.role);
}

function departmentItemForm(row,assignees){
 const kind=row.kind;
 const owners=taskOption("","未割当",row.assignee_id||"")+assignees.map(a=>taskOption(a.account_id,a.label,row.assignee_id)).join("");
 const states=Object.entries(workStates[kind]).map(([key,label])=>taskOption(key,label,row.state)).join("");
 return '<form method="post" action="/staff/work">'+hInput("id",row.id)+hInput("department",row.department_id)+hInput("kind",kind)+hInput("revision",row.revision)
  +inputField("title",kind==="task"?"タスク名":"案件名",150,row.title)
  +(kind==="partnership"?inputField("partner","相手先",120,row.partner):"")
  +'<label>担当者<select name="assignee">'+owners+'</select></label><label>進捗<select name="state">'+states+'</select></label>'
  +textField("next_action","次の対応",1000,row.next_action)+'<label>対応期限<input type="date" name="due_date" value="'+esc(row.due_date)+'"></label>'
  +'<button>'+(row.revision?"変更を保存":"登録")+'</button></form>';
}

async function departmentUpdatesPage(env,session,url){
 if(!workEnabled(env)||!session)return json({error:"Forbidden"},403);
 const before=url.searchParams.get("before")??"0";
 if(!/^\d{1,15}$/.test(before))return json({error:"Invalid cursor"},400);
 const [access,notes]=await env.DB.batch([
  env.DB.prepare("SELECT 1 FROM department_work_access WHERE account_id=? LIMIT 1").bind(session.id),
  env.DB.prepare(`SELECT n.seq,n.created_at,n.body,w.id,w.kind,w.title,w.department_id,d.name,
    COALESCE(p.display_name,a.member_id,'運営メンバー') AS author FROM department_work_notes n
    JOIN department_work_items w ON w.id=n.item_id JOIN organization_departments d ON d.id=w.department_id
    JOIN department_work_access x ON x.department_id=w.department_id AND x.kind=w.kind
    LEFT JOIN accounts a ON a.id=n.actor_id LEFT JOIN administrator_authority p ON p.account_id=n.actor_id
    WHERE x.account_id=? AND n.actor_id<>? AND (?=0 OR n.seq<?) ORDER BY n.seq DESC LIMIT 26`)
   .bind(session.id,session.id,Number(before),Number(before))
 ]);
 if(!access.results.length)return json({error:"Forbidden"},403);
 const shown=notes.results.slice(0,25);
 const cards=shown.map(n=>'<article><small>'+esc(n.name)+' ／ '+esc(workKinds[n.kind])+'</small><h3><a href="'+esc(workPath(n.department_id,n.kind)+"&item="+n.id)+'">'+esc(n.title)+'</a></h3><p>'+esc(n.body).replace(/\n/g,"<br>")+'</p><small>'+esc(n.author)+' ／ '+esc(displayJst(n.created_at))+'</small></article>').join("");
 const older=notes.results.length>25?'<p><a href="?before='+shown[24].seq+'">以前の連絡</a></p>':"";
 return page("oxStaffUpdates","",200,'<p><a href="/staff">STAFF PORTALへ戻る</a></p><h2>部署からの引継ぎ連絡</h2><p>閲覧権限のある案件に、他の運営メンバーが追加したメモです。</p>'+(Number(before)?'<p><a href="/staff/updates">最新の連絡へ</a></p>':"")+(cards||'<p>該当する連絡はありません。</p>')+older,session.role);
}

async function departmentWorkPage(env,session,url){
 if(!workEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB;
 const scopes=(await db.prepare(`SELECT x.department_id,x.kind,d.name FROM department_work_access x
  JOIN organization_departments d ON d.id=x.department_id WHERE x.account_id=? ORDER BY d.sort_order,d.name,x.kind`).bind(session.id).all()).results;
 if(!scopes.length)return json({error:"Forbidden"},403);
 const department=url.searchParams.get("department")??scopes[0].department_id,kind=url.searchParams.get("kind")??scopes[0].kind;
 const scope=scopes.find(s=>s.department_id===department&&s.kind===kind);
 if(!scope)return json({error:"Not found"},404);
 if(url.searchParams.has("item"))return departmentNotesPage(db,session,url,scope);
 const closed=url.searchParams.get("closed")??"0",rawOffset=url.searchParams.get("offset")??"0";
 if(!["0","1"].includes(closed)||!/^\d{1,7}$/.test(rawOffset))return json({error:"Invalid filter"},400);
 const offset=Number(rawOffset);
 const [owners,items]=await db.batch([
  db.prepare(`SELECT x.account_id,COALESCE(p.display_name,a.member_id,'運営メンバー') AS label
   FROM department_work_access x JOIN accounts a ON a.id=x.account_id LEFT JOIN administrator_authority p ON p.account_id=x.account_id
   JOIN department_work_access me ON me.department_id=x.department_id AND me.kind=x.kind
   WHERE me.account_id=? AND x.department_id=? AND x.kind=? ORDER BY label,x.account_id`).bind(session.id,department,kind),
  db.prepare(`SELECT w.* FROM department_work_items w JOIN department_work_access x ON x.department_id=w.department_id AND x.kind=w.kind
   WHERE x.account_id=? AND w.department_id=? AND w.kind=? AND (w.state IN ('done','cancelled','closed','declined'))=?
   ORDER BY w.due_date='',w.due_date,w.updated_at DESC,w.id LIMIT 26 OFFSET ?`).bind(session.id,department,kind,Number(closed),offset)
 ]);
 const base=workPath(department,kind),nav=scopes.map(s=>'<a href="'+esc(workPath(s.department_id,s.kind))+'">'+esc(s.name+"・"+workKinds[s.kind])+'</a>').join("　");
 const current={id:crypto.randomUUID(),department_id:department,kind,revision:0,state:kind==="task"?"open":"inquiry",due_date:""};
 const cards=items.results.slice(0,25).map(w=>{
  const owner=owners.results.find(a=>a.account_id===w.assignee_id);
  const ownerName=owner?.label||(w.assignee_id?"再割当待ち":"未割当");
  return '<article><h3>'+esc(w.title)+'</h3>'+(w.partner?'<p>相手先：'+esc(w.partner)+'</p>':"")
   +'<p>'+esc(workStates[kind][w.state])+' ／ '+esc(ownerName)+(w.due_date?' ／ 期限 '+esc(w.due_date):"")+'</p>'
   +(w.next_action?'<p>次の対応：'+esc(w.next_action)+'</p>':"")+'<p><a href="'+esc(base+"&item="+w.id)+'">引継ぎメモ</a></p><details><summary>編集</summary>'+departmentItemForm(w,owners.results)+'</details></article>';
 }).join("");
 const pageLink=(n,label)=>'<a href="'+esc(base+"&closed="+closed+"&offset="+n)+'">'+label+'</a>';
 const content='<p><a href="/staff">STAFF PORTALへ戻る</a></p>'+(kind==="partnership"&&partnershipCenterEnabled(env)?'<p><a href="/staff/partners?department='+encodeURIComponent(department)+'">外部事務所・提携先管理</a></p>':"")+'<nav aria-label="部署と業務">'+nav+'</nav><h2>'+esc(scope.name+"・"+workKinds[kind])+'</h2>'
  +'<details><summary>'+workKinds[kind]+'を登録</summary>'+departmentItemForm(current,owners.results)+'</details><p><a href="'+esc(base)+'">進行中</a>　<a href="'+esc(base+"&closed=1")+'">終了分</a></p>'
  +(cards||'<p>該当する'+workKinds[kind]+'はありません。</p>')+'<p>'+(offset?pageLink(Math.max(0,offset-25),"前の25件")+"　":"")+(items.results.length>25?pageLink(offset+25,"次の25件"):"")+'</p>';
 return page("departmentWork","",200,content,session.role);
}

async function saveDepartmentWork(env,session,request,form,note=false){
 if(!workEnabled(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,department=form.get("department"),kind=form.get("kind"),id=form.get("id"),revision=form.get("revision");
 if(!safeId(department)||!safeId(id)||!Object.hasOwn(workKinds,kind)||!/^\d{1,9}$/.test(revision||""))return json({error:"Invalid work item"},400);
 const guard=workSessionGuard,auth=[session.id,department,kind,await digest(cookie(request))];
 if(!await db.prepare("SELECT 1 WHERE "+guard).bind(...auth).first())return json({error:"Forbidden"},403);
 if(note){
  const noteId=form.get("note_id"),body=getText(form,"body",1500,true);
  if(!safeId(noteId)||!body||Number(revision)<1)return json({error:"Invalid note"},400);
  const written=await db.prepare(`INSERT INTO department_work_notes(id,item_id,item_revision,actor_id,body)
   SELECT ?,w.id,w.revision,?,? FROM department_work_items w WHERE w.id=? AND w.department_id=? AND w.kind=? AND w.revision=? AND `+guard+
   " ON CONFLICT(id) DO NOTHING RETURNING 1 AS affected").bind(noteId,session.id,body,id,department,kind,Number(revision),...auth).all();
  if(!oneAffected(written))return json({error:"画面を開き直して最新のメモを確認してください。"},409);
  return redirect(workPath(department,kind)+"&item="+id);
 }
 const title=getText(form,"title",150,true),partner=kind==="partnership"?getText(form,"partner",120,true):"",next=getText(form,"next_action",1000);
 const state=form.get("state"),due=form.get("due_date"),owner=form.get("assignee");
 if(!title||partner===null||next===null||!Object.hasOwn(workStates[kind],state)||typeof due!=="string"||(due&&!dateValid(due))||typeof owner!=="string"||(owner&&!safeId(owner)))return json({error:"Invalid work item fields"},400);
 const fields=[title,partner,next,state,due,owner||null,session.id];
 const statement=Number(revision)===0
  ?db.prepare("INSERT INTO department_work_items(id,department_id,kind,title,partner,next_action,state,due_date,assignee_id,actor_id,revision) SELECT ?,?,?,?,?,?,?,?,?,?,1 WHERE "+guard+" RETURNING 1 AS affected").bind(id,department,kind,...fields,...auth)
  :db.prepare("UPDATE department_work_items SET title=?,partner=?,next_action=?,state=?,due_date=?,assignee_id=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND department_id=? AND kind=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(...fields,id,department,kind,Number(revision),...auth);
 try{
  if(!oneAffected(await statement.all()))return json({error:"案件が更新されたか、担当権限が変わりました。画面を開き直してください。"},409);
 }catch(error){
  if(!/constraint|work item unavailable/i.test(String(error)+" "+String(error.cause)))throw error;
  return json({error:"登録内容または担当者が変わりました。画面を開き直してください。"},409);
 }
 return redirect(workPath(department,kind)+(workClosed(state)?"&closed=1":""));
}

const organizationAdvanceEnabled=env=>productionReady(env)&&organizationEnabled(env)&&env.PORTAL_ORGANIZATION_ADVANCE_ENABLED==="true";
async function hierarchyTree(db){
 const rows=(await db.prepare("SELECT d.id,d.name,h.parent_id,COALESCE(h.revision,0) revision FROM organization_departments d LEFT JOIN organization_department_hierarchy h ON h.department_id=d.id WHERE d.enabled=1 ORDER BY d.sort_order,d.name LIMIT 501").all()).results;
 if(rows.length>500)return null;
 const ids=new Set(rows.map(x=>x.id)),seen=new Set();
 function walk(parent){const items=rows.filter(x=>!seen.has(x.id)&&(parent===null?!ids.has(x.parent_id):x.parent_id===parent)).map(x=>{seen.add(x.id);return "<li>"+esc(x.name)+walk(x.id)+"</li>";}).join("");return items?"<ul>"+items+"</ul>":"";}
 return {rows,html:walk(null)||"<p>部署未設定</p>"};
}
async function hierarchyPage(env,session,admin){
 const db=env.DB;
 if(!organizationAdvanceEnabled(env)||!session||(admin?!await systemAdmin(db,session):!staffPortalEnabled(env)||!await staffIdentity(db,session)))return json({error:"Forbidden"},403);
 const tree=await hierarchyTree(db);if(!tree)return json({error:"Organization capacity exceeded"},503);
 let extra="";
 if(admin){
 const history=(await db.prepare("SELECT h.*,d.name,p.name AS parent_name FROM organization_hierarchy_history h JOIN organization_departments d ON d.id=h.department_id LEFT JOIN organization_departments p ON p.id=h.parent_id ORDER BY h.created_at DESC,h.rowid DESC LIMIT 100").all()).results;
 const forms=tree.rows.map(x=>'<form method="post" action="/admin/organization/hierarchy">'+hInput("id",x.id)+hInput("revision",x.revision)+'<strong>'+esc(x.name)+'</strong><label>上位部署<select name="parent">'+taskOption("","なし（最上位）",x.parent_id||"")+tree.rows.filter(y=>y.id!==x.id).map(y=>taskOption(y.id,y.name,x.parent_id||"")).join("")+'</select></label><label>現在のパスワード<input type="password" name="current" autocomplete="current-password" required maxlength="1024"></label><button>保存</button></form>').join("");
 extra=forms+'<h3>変更履歴（最新100件）</h3>'+history.map(h=>'<p>'+esc(h.name+" → "+(h.parent_name||"最上位")+" / Rev "+h.revision+" / "+displayJst(h.created_at))+'</p>').join("");
 }
 if(admin?!await systemAdmin(db,session):!await staffIdentity(db,session))return json({error:"Forbidden"},403);
 return page(admin?"admin":"staffOrganization","",200,'<p><a href="'+(admin?"/admin/organization":"/staff/organization")+'">組織図へ戻る</a></p><h2>部署階層</h2><p>表示上の階層です。上位部署に下位部署の権限は付与されません。停止した上位部署の子は最上位に表示します。</p>'+tree.html+extra,session.role);
}
async function saveHierarchy(env,session,request,form){
 if(!organizationAdvanceEnabled(env)||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const db=env.DB,id=form.get("id"),parent=form.get("parent")||null,rev=form.get("revision"),current=form.get("current");
 if(!safeId(id)||(parent&&!safeId(parent))||parent===id||!/^\d{1,9}$/.test(rev||"")||typeof current!=="string"||encoder.encode(current).length>1024)return json({error:"Invalid hierarchy"},400);
 const throttled=await administrativeThrottle(db,"hierarchy-admin:"+session.id,100,"/admin/organization/hierarchy");if(throttled)return throttled;
 const actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND "+ADMIN_GUARD).bind(session.id,session.id).first();
 if(!actor||!await verifyPassword(current,actor.password_hash,env))return json({error:"Current password incorrect"},403);
 const guard=projectSessionGuard+" AND "+ADMIN_GUARD+" AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND password_hash=?)",auth=[session.id,await digest(cookie(request)),session.id,session.id,actor.password_hash];
 const q=Number(rev)===0?db.prepare("INSERT INTO organization_department_hierarchy(department_id,parent_id,actor_id) SELECT ?,?,? WHERE "+guard+" ON CONFLICT(department_id) DO NOTHING RETURNING 1 AS affected").bind(id,parent,session.id,...auth):db.prepare("UPDATE organization_department_hierarchy SET parent_id=?,actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE department_id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(parent,session.id,id,Number(rev),...auth);
 try{return oneAffected(await q.all())?redirect("/admin/organization/hierarchy"):json({error:"Hierarchy changed"},409);}catch(e){if(/Hierarchy unavailable|constraint/i.test(String(e)+" "+String(e.cause)))return json({error:"Hierarchy unavailable or circular"},409);throw e;}
}
async function permissionDiagnosisPage(env,request,session,url,admin){
 const db=env.DB;
 if(!productionReady(env)||!organizationEnabled(env)||!session||(admin?!await systemAdmin(db,session):!staffPortalEnabled(env)||!await staffIdentity(db,session)))return json({error:"Forbidden"},403);
 if(url.searchParams.getAll("account").length>1||!admin&&url.searchParams.has("account"))return json({error:"Invalid target"},400);
 const targetId=admin?(url.searchParams.get("account")||session.id):session.id;
 if(!safeId(targetId))return json({error:"Invalid target"},400);
 const target=await db.prepare("SELECT a.id,a.role,a.member_id,p.display_name,p.level FROM accounts a LEFT JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=? AND a.status='active'").bind(targetId).first();
 if(!target)return json({error:"Account unavailable"},404);
 const back=admin?"/admin/organization":"/staff";
 const accounts=admin?(await db.prepare("SELECT a.id,a.member_id,p.display_name,a.role FROM accounts a LEFT JOIN administrator_authority p ON p.account_id=a.id WHERE a.status='active' ORDER BY a.role,a.member_id,a.id LIMIT 501").all()).results:[];
 if(accounts.length>500)return json({error:"Account capacity exceeded"},503);
 const roles=(await db.prepare("SELECT position_id,department_id,department_name,title FROM organization_active_appointments WHERE account_id=? ORDER BY department_name,title,position_id LIMIT 201").bind(targetId).all()).results;
 if(roles.length>200)return json({error:"Role capacity exceeded"},503);
 const label=x=>x.display_name||x.member_id||(x.id===session.id?"自分のアカウント":x.id);
 const selector=admin?'<form method="get" action="/admin/permissions"><label>診断対象<select name="account">'+accounts.map(x=>'<option value="'+esc(x.id)+'"'+(x.id===targetId?' selected':'')+'>'+esc(label(x))+'</option>').join("")+'</select></label><button>有効権限を確認</button></form>':"";
 const specs=[
 {title:"部署業務・営業",enabled:workEnabled(env),table:"department_work_permissions",access:"department_work_access",labels:workKinds,kind:true},
 {title:"会議記録",enabled:meetingsEnabled(env),table:"staff_meeting_permissions",access:"staff_meeting_access",labels:{meeting:"会議記録の閲覧・登録"},kind:false},
 {title:"部署間依頼",enabled:requestsEnabled(env),table:"staff_request_permissions",access:"staff_request_access",labels:staffRequestKinds,kind:true},
 {title:"運営資料",enabled:resourcesEnabled(env),table:"staff_resource_permissions",access:"staff_resource_access",labels:staffResourceKinds,kind:true}
 ];
 const groups=await Promise.all(specs.map(async spec=>{
  if(!spec.enabled)return '<section class="portal-tile"><h3>'+esc(spec.title)+'</h3><p>対象機能停止中</p></section>';
  try{
   const rows=(await db.prepare("SELECT DISTINCT a.department_id,a.department_name,a.position_id,a.title,"+(spec.kind?"g.kind AS kind":"'meeting' AS kind")+" FROM organization_active_appointments a JOIN "+spec.table+" g ON g.position_id=a.position_id AND g.enabled=1 JOIN "+spec.access+" x ON x.account_id=a.account_id AND x.department_id=a.department_id"+(spec.kind?" AND x.kind=g.kind":"")+" WHERE a.account_id=? ORDER BY a.department_name,a.title,kind LIMIT 1001").bind(targetId).all()).results;
   if(rows.length>1000)return '<section class="portal-tile"><h3>'+esc(spec.title)+'</h3><p>件数上限のため取得不可</p></section>';
   return '<section class="portal-tile"><h3>'+esc(spec.title)+'</h3>'+(rows.map(x=>'<article><strong>'+esc(spec.labels[x.kind]||x.kind)+'</strong><p>対象部署：'+esc(x.department_name)+'</p><p>付与元役職：'+esc(x.title)+'</p></article>').join("")||"<p>有効な付与なし</p>")+'</section>';
  }catch{return '<section class="portal-tile"><h3>'+esc(spec.title)+'</h3><p>取得不可</p></section>';}
 }));
 const qualification=await db.prepare("SELECT EXISTS(SELECT 1 FROM management_active_staff WHERE account_id=?) AS manager,EXISTS(SELECT 1 FROM management_assignment_actors WHERE id=?) AS assigner,EXISTS(SELECT 1 FROM organization_active_staff WHERE account_id=?) AS staff").bind(targetId,targetId,targetId).first();
 const assignmentCount=await overviewCount(db,"SELECT COUNT(*) AS n FROM management_active_assignments WHERE manager_id=?",[targetId]);
 const delegateCount=supportDelegationEnabled(env)?await overviewCount(db,"SELECT COUNT(*) AS n FROM support_desk_delegate_access WHERE account_id=?",[targetId]):null;
 const live=await readSession(db,cookie(request));
 if(live?.id!==session.id||live.role!==session.role||(admin?!await systemAdmin(db,live):!await staffIdentity(db,live)))return json({error:"Forbidden"},403);
 if(!await db.prepare("SELECT 1 FROM accounts WHERE id=? AND status='active'").bind(targetId).first())return json({error:"Account changed"},409);
 return page(admin?"admin":"oxStaffPermissions","",200,'<p><a href="'+back+'">元の画面へ戻る</a></p><div class="portal-hero"><small>PERMISSION DIAGNOSTICS</small><h2>有効権限・付与元診断</h2><p>読み取り専用 / 対象：'+esc(label(target))+'</p></div>'+selector+'<p class="portal-notice">有効な任命・権限ビューと機能設定に基づく確認です。個別操作の対象・状態・本人承認などの条件は別途適用されます。取得不可を権限なしとは判定しません。</p><div class="portal-grid"><section class="portal-tile"><h3>アカウント・資格</h3><p>アカウント種別：'+esc(target.role==="admin"?"運営管理者":"メンバー")+'</p>'+(target.role==="admin"?'<p>管理区分：'+esc(target.level==="system"?"システム管理者":target.level==="operations"?"運営管理者":"未設定")+'</p>':"")+'<p>運営資格：'+(qualification.staff?"有効":"なし")+'</p><p>マネージャー資格：'+(qualification.manager?"有効":"なし")+'</p><p>担当割当権限：'+(qualification.assigner?"有効":"なし")+'</p><p>担当枠数：'+esc(assignmentCount===null?"取得不可":assignmentCount+"件")+'</p><p>個別問い合わせ委任：'+esc(!supportDelegationEnabled(env)?"対象機能停止中":delegateCount===null?"取得不可":delegateCount+"件")+'</p></section><section class="portal-tile"><h3>有効な役職</h3>'+(roles.map(x=>'<p>'+esc(x.department_name)+' / '+esc(x.title)+'</p>').join("")||"<p>有効な任命なし</p>")+'</section>'+groups.join("")+'</div>',session.role);
}
const OX_STAFF_HUBS={work:["oxStaffWork","担当業務"],contact:["oxStaffContact","運営連絡・会議"],people:["oxStaffPeople","組織・役職"],more:["oxStaffMore","その他の運営機能"]};
async function oxStaffCatalog(env,session){
 const db=env.DB,id=session.id,groups={work:[],contact:[],people:[],more:[]};
 const add=(group,label,desc,path)=>groups[group].push([label,desc,path]);
 const has=async(table,condition="")=>!!await db.prepare("SELECT 1 FROM "+table+" WHERE account_id=?"+condition+" LIMIT 1").bind(id).first();
 if(workEnabled(env)&&await has("department_work_access")){
  add("work","部署業務・営業管理","閲覧可能な部署と業務種別から選択","/staff/work");
  add("contact","部署からの引継ぎ連絡","他の運営メンバーからの業務メモ","/staff/updates");
  if(partnershipCenterEnabled(env)&&await has("department_work_access"," AND kind='partnership'"))add("work","外部事務所・提携先","営業案件と提携先台帳","/staff/partners");
 }
 if(requestsEnabled(env)&&await has("staff_request_access"))add("work","部署間業務依頼","提出・承認・進捗確認","/staff/requests");
 if(staffNoticesEnabled(env))add("contact","運営連絡","未確認の運営連絡","/staff/notices?view=unread");
 if(meetingsEnabled(env)&&await has("staff_meeting_access"))add("contact","運営会議・議事録","閲覧可能な会議予定・議事録","/staff/meetings");
 if(resourcesEnabled(env)&&await has("staff_resource_access"))add("more","運営マニュアル・資料","閲覧権限のある共有資料","/staff/resources");
 if(supportDelegationEnabled(env))add("work","担当問い合わせ","個別に委任された問い合わせ","/staff/support-desk");
 if(businessNavigationEnabled(env)){add("work","ACTION CENTER","自分の優先対応事項","/staff/action-center");add("work","APPROVAL CENTER","閲覧可能な承認事項","/staff/approval-center");}
 add("people","組織図","部署・役職・任命を確認","/staff/organization");
 add("people","有効権限","自分の権限・付与元を確認","/staff/permissions");
 if(organizationAdvanceEnabled(env))add("people","部署階層図","部署の階層構造","/staff/organization/hierarchy");
 if(managementEnabled(env)&&await has("management_active_staff"))add("more","MANAGER CENTER","担当メンバー支援","/manager");
 if(calendarEnabled(env))add("more","カレンダー","公開配信・参加イベント","/staff/calendar");
 if(memberCardsEnabled(env))add("more","デジタル運営IDカード","本人のカード","/account/card");
 add("more","ポータル一覧","利用可能なポータル","/portals");add("more","アカウント設定","本人の設定","/account");
 return groups;
}
async function oxStaffAssigned(env,session,includeItems=false){
 if(!workEnabled(env))return {html:"",total:null,due:null,overdue:null};
 const db=env.DB,id=session.id,today=jstDate(),scope="w.assignee_id=? AND w.state NOT IN ('done','cancelled','closed','declined') AND EXISTS(SELECT 1 FROM department_work_access x WHERE x.account_id=? AND x.department_id=w.department_id AND x.kind=w.kind)";
 try{
  if(!await db.prepare("SELECT 1 FROM department_work_access WHERE account_id=? LIMIT 1").bind(id).first())return {html:"",total:null,due:null,overdue:null};
  const counts=await db.prepare("SELECT COUNT(*) AS total,COUNT(CASE WHEN w.due_date BETWEEN ? AND date(?,'+3 days') THEN 1 END) AS due,COUNT(CASE WHEN w.due_date<>'' AND w.due_date<? THEN 1 END) AS overdue FROM department_work_items w WHERE "+scope).bind(today,today,today,id,id).first();
  if(!includeItems)return {html:"",...counts};
  const items=await db.prepare("SELECT w.id,w.title,w.department_id,w.kind,w.state,w.due_date,d.name FROM department_work_items w JOIN organization_departments d ON d.id=w.department_id WHERE "+scope+" ORDER BY w.due_date='',w.due_date,w.updated_at DESC,w.id LIMIT 101").bind(id,id).all();
  const html='<section id="ox-staff-assigned"><h2>自分の担当業務（未完了）</h2><p>現在の業務権限で閲覧できる、自分に割り当てられた案件のみ表示します。</p><div class="portal-metrics">'+[["担当業務",counts.total],["期限間近",counts.due],["期限超過",counts.overdue]].map(([label,n])=>'<div class="portal-metric"><small>'+label+'</small><strong>'+esc(n)+'件</strong></div>').join("")+'</div>'+items.results.slice(0,100).map(w=>'<article><small>'+esc(w.name+" / "+workKinds[w.kind])+'</small><h3>'+esc(w.title)+'</h3><p>'+esc(workStates[w.kind][w.state])+' / 期限 '+esc(w.due_date||"未設定")+(w.due_date&&w.due_date<today?' <span class="portal-tag">期限超過</span>':"")+'</p><a href="'+esc(workPath(w.department_id,w.kind)+"&item="+encodeURIComponent(w.id))+'">引継ぎメモ</a>　<a href="'+esc(workPath(w.department_id,w.kind))+'">部署業務を開く</a></article>').join("")+(items.results.length>100?'<p>先頭100件を表示しています。部署別の一覧で確認してください。</p>':items.results.length?"":"<p>未完了の担当業務はありません。</p>")+'</section>';
  return {html,...counts};
 }catch{return {html:'<p>担当業務を取得できません。</p>',total:null,due:null,overdue:null};}
}
async function oxStaffHub(env,session,key){
 if(!staffPortalEnabled(env)||!productionReady(env)||!session||!await staffIdentity(env.DB,session))return json({error:"Forbidden"},403);
 const [mode,title]=OX_STAFF_HUBS[key],groups=await oxStaffCatalog(env,session);
 const assigned=key==="work"?await oxStaffAssigned(env,session,true):{html:""};
 const roles=key==="people"?(await env.DB.prepare("SELECT department_name,title FROM organization_active_appointments WHERE account_id=? ORDER BY department_order,sort_order,title LIMIT 201").bind(session.id).all()).results:[];
 if(roles.length>200)return json({error:"Organization capacity exceeded"},503);
 if(!await staffIdentity(env.DB,session))return json({error:"Forbidden"},403);
 return page(mode,"",200,'<div class="portal-hero"><small>STAFF PORTAL</small><h2>'+esc(title)+'</h2><p>現在の権限で利用できる業務を表示します。</p></div>'+assigned.html+(key==="people"?'<h2>所属部署・役職</h2>'+(roles.map(x=>'<article><strong>'+esc(x.department_name)+'</strong><p>'+esc(x.title)+'</p></article>').join("")||"<p>役職未設定</p>"):"")+(groups[key].length?oxAdminCards(groups[key]):"<p>現在利用できる機能はありません。</p>"),session.role,"staff",unifiedSearchLink(env,"staff"));
}
async function staffPortalPage(env,session,chart=false){
 if(!staffPortalEnabled(env)||!productionReady(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,identity=await staffIdentity(db,session);
 if(!identity)return json({error:"Forbidden"},403);
 const roles=(await db.prepare("SELECT department_id,department_name,title FROM organization_active_appointments WHERE account_id=? ORDER BY department_order,sort_order,title LIMIT 201").bind(session.id).all()).results;
 if(roles.length>200)return json({error:"Organization capacity exceeded"},503);
 if(chart){
 const rows=(await db.prepare("SELECT d.id AS department_id,d.name AS department_name,p.id AS position_id,p.title,v.account_id,COALESCE(a.member_id,h.display_name,'運営メンバー') AS label FROM organization_departments d LEFT JOIN organization_positions p ON p.department_id=d.id AND p.enabled=1 LEFT JOIN organization_active_appointments v ON v.position_id=p.id LEFT JOIN accounts a ON a.id=v.account_id LEFT JOIN administrator_authority h ON h.account_id=a.id WHERE d.enabled=1 ORDER BY d.sort_order,d.name,p.sort_order,p.title,label LIMIT 5001").all()).results;
 if(rows.length>5000)return json({error:"Organization capacity exceeded"},503);
 const departments=[...new Set(rows.map(x=>x.department_id))];
 const org=departments.map(id=>{const items=rows.filter(x=>x.department_id===id),positions=[...new Set(items.map(x=>x.position_id).filter(Boolean))];return '<section class="portal-tile"><h3>'+esc(items[0].department_name)+'</h3>'+ (positions.map(pid=>{const members=items.filter(x=>x.position_id===pid);return '<article><strong>'+esc(members[0].title)+'</strong><p>'+ (members.filter(x=>x.account_id).map(x=>esc(x.label)).join("、")||"未任命")+'</p></article>';}).join("")||"<p>役職未登録</p>")+'</section>';}).join("");
 if(!await staffIdentity(db,session))return json({error:"Forbidden"},403);
 return page("staffOrganization","",200,(organizationAdvanceEnabled(env)?'<p><a href="/staff/organization/hierarchy">部署階層図</a></p>':"")+'<p><a href="/staff">STAFF PORTALへ戻る</a></p><div class="portal-hero"><small>ORGANIZATION</small><h2>運営組織図</h2><p>現在有効な部署・役職・任命のみ表示します。</p></div><div class="portal-grid">'+(org||"<p>部署が設定されていません。</p>")+'</div>',session.role);
 }
 const stats=await db.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN slot='primary' THEN 1 ELSE 0 END),0) AS primary_count FROM management_active_assignments WHERE manager_id=?").bind(session.id).first();
 const unread=await db.prepare("SELECT COUNT(*) AS n FROM management_contact_records r JOIN management_active_assignments x ON x.member_id=r.member_id AND x.manager_id=r.manager_id AND x.slot=r.slot AND x.revision=r.assignment_revision WHERE x.manager_id=? AND r.sender_id<>? AND NOT EXISTS(SELECT 1 FROM management_contact_reads z WHERE z.record_id=r.id)").bind(session.id,session.id).first();
 if(!await staffIdentity(db,session))return json({error:"Forbidden"},403);
 const workLink=workEnabled(env)&&await db.prepare("SELECT 1 FROM department_work_access WHERE account_id=? LIMIT 1").bind(session.id).first()
  ?'<p><a href="/staff/work">部署の業務・営業管理</a>　<a href="/staff/updates">部署からの引継ぎ連絡</a></p>':"";
 const staffNoticeCount=staffNoticesEnabled(env)?await overviewCount(db,"SELECT COUNT(*) AS n FROM staff_notice_current_access WHERE account_id=? AND acknowledged_at IS NULL",[session.id]):null;
 const staffNoticeLink=staffNoticesEnabled(env)?'<p><a href="/staff/notices?view=unread">運営連絡・未確認 '+esc(staffNoticeCount===null?"取得不可":staffNoticeCount+"件")+'</a>　<a href="/staff/notices">すべての運営連絡</a></p>':"";
 const progressHtml=await staffProgressHtml(env,session);
 const upcomingWork=workEnabled(env)?await overviewCount(db,"SELECT COUNT(*) AS n FROM department_work_items w WHERE w.state NOT IN ('done','cancelled','closed','declined') AND w.due_date BETWEEN ? AND date(?,'+3 days') AND EXISTS(SELECT 1 FROM department_work_access x WHERE x.department_id=w.department_id AND x.kind=w.kind AND x.account_id=?)",[jstDate(),jstDate(),session.id]):null;
 const deadlineHtml=workEnabled(env)&&await db.prepare("SELECT 1 FROM department_work_access WHERE account_id=? LIMIT 1").bind(session.id).first()?'<p><a href="/staff/work">期限が近い部署業務（本日から3日後まで）：'+esc(upcomingWork===null?"取得不可":upcomingWork+"件")+'</a></p>':"";
 const resourceLink=resourcesEnabled(env)&&await db.prepare("SELECT 1 FROM staff_resource_access WHERE account_id=? LIMIT 1").bind(session.id).first()?'<p><a href="/staff/resources">運営マニュアル・資料共有</a></p>':"";
 const supportDeskLink=supportDelegationEnabled(env)?'<p><a href="/staff/support-desk">担当問い合わせ</a></p>':"";
 const requestLink=requestsEnabled(env)&&await db.prepare("SELECT 1 FROM staff_request_access WHERE account_id=? LIMIT 1").bind(session.id).first()?'<p><a href="/staff/requests">部署間業務依頼・承認</a></p>':"";
 const meetingLink=meetingsEnabled(env)&&await db.prepare("SELECT 1 FROM staff_meeting_access WHERE account_id=? LIMIT 1").bind(session.id).first()?'<p><a href="/staff/meetings">運営会議・議事録</a></p>':"";
 const assigned=roles.map(x=>'<article><strong>'+esc(x.department_name)+'</strong><p>'+esc(x.title)+'</p></article>').join("");
 const section=(id,title,body)=>'<section class="portal-section" id="'+id+'"><h2>'+esc(title)+'</h2><div class="portal-tile">'+(body||"<p>現在利用できる機能はありません。</p>")+'</div></section>';
 const catalog=await oxStaffCatalog(env,session),myWork=await oxStaffAssigned(env,session);
 const defaultPaths=new Set(["/staff/work","/staff/notices?view=unread","/staff/requests","/staff/meetings","/staff/resources","/staff/organization"]);
 const quickPrefs=oxQuickSection(Object.values(catalog).flat().map(([label,desc,path])=>[path,label,path,desc,defaultPaths.has(path)]),await digest("ox-staff-quick:"+session.id),"staff");
 const mySummary=myWork.total===null?"":'<div class="portal-metrics"><a class="portal-metric" href="/staff/hub/work#ox-staff-assigned"><small>自分の未完了業務</small><strong>'+esc(myWork.total)+'件</strong></a><a class="portal-metric" href="/staff/hub/work#ox-staff-assigned"><small>期限間近</small><strong>'+esc(myWork.due)+'件</strong></a><a class="portal-metric" href="/staff/hub/work#ox-staff-assigned"><small>期限超過</small><strong>'+esc(myWork.overdue)+'件</strong></a></div>';
 const staffSections=section("ox-staff-contact","優先対応・運営連絡",staffNoticeLink+deadlineHtml+progressHtml)+section("ox-staff-work","部署業務・営業管理",workLink+requestLink+meetingLink)+section("ox-staff-more","資料・メンバー支援",resourceLink+supportDeskLink+calendarLink(env,"staff"));
 if(!await staffIdentity(db,session))return json({error:"Forbidden"},403);
 return page("staffHome","",200,'<div class="portal-hero"><small>STAFF PORTAL</small><h2>'+esc(identity.name)+' / 運営ダッシュボード</h2><p>担当業務とメンバー支援を確認する運営専用ポータルです。</p></div><div class="portal-metrics"><a class="portal-metric" href="/manager"><small>担当メンバー</small><strong>'+esc(stats.total)+'名</strong></a><a class="portal-metric" href="/manager"><small>主担当</small><strong>'+esc(stats.primary_count)+'名</strong></a><a class="portal-metric" href="/manager#manager-contacts"><small>未読担当連絡</small><strong>'+esc(unread.n)+'件</strong></a></div>'+mySummary+quickPrefs+'<h2>所属部署・役職</h2>'+(assigned||"<p>役職未設定</p>")+'<p><a href="/staff/permissions">自分の有効権限・付与元を診断</a></p>'+businessNavLink(env,"staff")+staffSections+(memberCardsEnabled(env)?'<p><a href="/account/card">デジタル運営IDカード</a></p>':"")+'<div class="portal-grid"><a class="portal-tile overview-shortcut" href="/staff/organization"><strong>組織図</strong><p>有効な部署・役職・任命を確認</p></a><a class="portal-tile overview-shortcut" href="/manager"><strong>MANAGER CENTER</strong><p>担当者への連絡・面談・活動支援</p></a><a class="portal-tile overview-shortcut" href="/account"><strong>アカウント設定</strong><p>本人の設定</p></a></div><p><a href="'+(session.role==="admin"?"/admin":"/")+'">元のポータルへ戻る</a></p>',session.role,"staff",unifiedSearchLink(env,"staff"));
}

async function organizationAdminPage(env,session,params=new URLSearchParams()){
 const db=env.DB;
 if(!organizationEnabled(env)||!productionReady(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const [departments,positions,staff,appointments,history]=await Promise.all([
 db.prepare("SELECT * FROM organization_departments ORDER BY sort_order,name LIMIT 501").all(),
 db.prepare("SELECT * FROM organization_positions ORDER BY sort_order,title LIMIT 1001").all(),
 db.prepare("SELECT a.id,a.member_id,p.display_name,a.email,m.revision manager_revision,COALESCE(s.revision,0) revision,COALESCE(o.revision,0) active_revision,COALESCE(s.enabled,0) enabled FROM management_active_staff v JOIN accounts a ON a.id=v.account_id JOIN management_staff m ON m.account_id=a.id LEFT JOIN organization_staff s ON s.account_id=a.id LEFT JOIN organization_active_staff o ON o.account_id=a.id LEFT JOIN administrator_authority p ON p.account_id=a.id ORDER BY a.email LIMIT 501").all(),
 db.prepare("SELECT a.*,CASE WHEN v.account_id IS NULL THEN 0 ELSE 1 END AS active FROM organization_appointments a LEFT JOIN organization_active_appointments v ON v.account_id=a.account_id AND v.position_id=a.position_id LIMIT 5001").all(),
 db.prepare("SELECT * FROM organization_history ORDER BY id DESC LIMIT 100").all()
 ]);
 const d=departments.results,p=positions.results,st=staff.results,ap=appointments.results;
 if(d.length>500||p.length>1000||st.length>500||ap.length>5000)return json({error:"Organization capacity exceeded"},503);
 const label=x=>x.display_name||x.member_id||x.email;
 const form=(kind,id,rev,fields,button)=>'<form method="post" action="/admin/organization">'+hInput("kind",kind)+hInput("id",id)+hInput("revision",rev)+fields+'<label>現在のパスワード<input type="password" name="current" autocomplete="current-password" maxlength="1024" required></label><button>'+esc(button)+'</button></form>';
 const catalogFields=(name,value="",order=0,enabled=1)=>'<label>'+esc(name)+'<input name="name" maxlength="80" required value="'+esc(value)+'"></label><label>表示順<input type="number" name="sort" min="0" max="9999" required value="'+esc(order)+'"></label><label>状態<select name="enabled"><option value="1"'+(enabled===1?" selected":"")+'>有効</option><option value="0"'+(enabled===0?" selected":"")+'>停止</option></select></label>';
 const permissions=workEnabled(env)?(await db.prepare("SELECT position_id,kind,enabled,revision FROM department_work_permissions").all()).results:[];
 const resourcePermissions=resourcesEnabled(env)?(await db.prepare("SELECT position_id,kind,enabled,revision FROM staff_resource_permissions").all()).results:[];
 const resourceForms=position=>{if(!resourcesEnabled(env)||!position.enabled)return "";return Object.entries(staffResourceKinds).map(([key,label])=>{const perm=resourcePermissions.find(x=>x.position_id===position.id&&x.kind===key),enabled=perm?.enabled===1;return form("resourcePermission",position.id,perm?.revision||0,hInput("resource_kind",key)+hInput("enabled",enabled?0:1),label+"権限を"+(enabled?"解除":"付与"));}).join("");};
 const requestPermissions=requestsEnabled(env)?(await db.prepare("SELECT position_id,kind,enabled,revision FROM staff_request_permissions").all()).results:[];
 const requestForms=position=>{if(!requestsEnabled(env)||!position.enabled)return "";return Object.entries(staffRequestKinds).map(([key,label])=>{const perm=requestPermissions.find(x=>x.position_id===position.id&&x.kind===key),enabled=perm?.enabled===1;return form("requestPermission",position.id,perm?.revision||0,hInput("request_kind",key)+hInput("enabled",enabled?0:1),label+"権限を"+(enabled?"解除":"付与"));}).join("");};
 const meetingPermissions=meetingsEnabled(env)?(await db.prepare("SELECT position_id,enabled,revision FROM staff_meeting_permissions").all()).results:[];
 const meetingForm=position=>{if(!meetingsEnabled(env)||!position.enabled)return "";const perm=meetingPermissions.find(x=>x.position_id===position.id),enabled=perm?.enabled===1;return form("meetingPermission",position.id,perm?.revision||0,hInput("enabled",enabled?0:1),"会議記録の閲覧・登録権限を"+(enabled?"解除":"付与"));};
 const workForms=position=>{
  if(!workEnabled(env)||!position.enabled)return "";
  return Object.entries(workKinds).map(([kind,label])=>{
   const permission=permissions.find(g=>g.position_id===position.id&&g.kind===kind);
   const enabled=permission?.enabled===1;
   return form("workPermission",position.id,permission?.revision||0,hInput("work_kind",kind)+hInput("enabled",enabled?0:1),label+(enabled?"の権限を解除":"の権限を付与"));
  }).join("");
 };
 const bulkPermissionForm=position=>{
 if(!position.enabled||!d.some(x=>x.id===position.department_id&&x.enabled))return "";
 const sources={workPermission:permissions,meetingPermission:meetingPermissions,requestPermission:requestPermissions,resourcePermission:resourcePermissions};
 const options=permissionBatchSpecs(env).flatMap(spec=>Object.entries(spec.labels).map(([key,title])=>{const row=sources[spec.kind].find(x=>x.position_id===position.id&&(!spec.field||x.kind===key)),enabled=row?.enabled===1;return '<label><input type="checkbox" name="selection" value="'+esc(spec.kind+"|"+key+"|"+(row?.revision||0)+"|"+(enabled?0:1))+'">'+esc(title)+"："+(enabled?"付与済み → 解除":"未付与 → 付与")+'</label>';})).join("");
 return options?'<details><summary>この役職の権限を一括変更</summary><p>最大5項目。システム管理者権限や任命そのものは変更しません。</p><form method="post" action="/admin/organization">'+hInput("kind","bulkPermissions")+hInput("id",position.id)+hInput("positionRevision",position.revision)+options+batchPasswordFields+'<button>選択権限を順次変更</button></form></details>':"";
 };
 const deptCards=d.map(x=>'<article><h3>'+esc(x.name)+'</h3>'+form("department",x.id,x.revision,catalogFields("部署名",x.name,x.sort_order,x.enabled),"部署を保存")+'<h4>役職</h4>'+p.filter(y=>y.department_id===x.id).map(y=>'<details><summary>'+esc(y.title)+(y.enabled?"":"（停止）")+'</summary>'+form("position",y.id,y.revision,hInput("department",x.id)+catalogFields("役職名",y.title,y.sort_order,y.enabled),"役職を保存")+bulkPermissionForm(y)+workForms(y)+meetingForm(y)+requestForms(y)+resourceForms(y)+'</details>').join("")+(x.enabled?form("position","",0,hInput("department",x.id)+catalogFields("新規役職名"),"役職を追加"):"")+'</article>').join("");
 const enabledPositions=p.filter(x=>x.enabled&&d.some(y=>y.id===x.department_id&&y.enabled));
 const staffFilter=params.get("staff")||"all";
 if(!["all","active","pending","unassigned"].includes(staffFilter)||params.getAll("staff").length>1)return json({error:"Invalid staff filter"},400);
 const staffGroups={all:st,active:st.filter(x=>x.active_revision),pending:st.filter(x=>!x.active_revision),unassigned:st.filter(x=>x.active_revision&&!ap.some(z=>z.account_id===x.id&&z.active))};
 const filterForm='<form method="get" action="/admin/organization"><label>運営資格・役職の状態<select name="staff">'+[["all","すべて"],["active","運営任命済み"],["pending","未任命・再任命待ち"],["unassigned","役職未設定"]].map(([key,title])=>'<option value="'+key+'"'+(key===staffFilter?" selected":"")+'>'+title+'（'+staffGroups[key].length+'）</option>').join("")+'</select></label><button>絞り込む</button> <a href="/admin/organization">条件をクリア</a></form>';
 const staffCards=staffGroups[staffFilter].map(x=>{
 const positionsHtml=ap.filter(z=>z.account_id===x.id&&z.active).map(z=>{const pos=p.find(y=>y.id===z.position_id),dept=d.find(y=>y.id===pos?.department_id);return '<article><p>'+esc(dept?.name||"")+' / '+esc(pos?.title||"")+'</p>'+form("appointment",x.id,z.revision,hInput("position",z.position_id)+hInput("staff_revision",x.active_revision)+hInput("enabled",0),"役職解除")+'</article>';}).join("");
 const options=enabledPositions.filter(pos=>!ap.some(z=>z.account_id===x.id&&z.position_id===pos.id&&z.active)).map(pos=>'<option value="'+esc(pos.id)+'">'+esc(d.find(y=>y.id===pos.department_id)?.name||"")+' / '+esc(pos.title)+'</option>').join("");
 const assignForms=enabledPositions.filter(pos=>!ap.some(z=>z.account_id===x.id&&z.position_id===pos.id&&z.active)).map(pos=>{const prev=ap.find(z=>z.account_id===x.id&&z.position_id===pos.id);return form("appointment",x.id,prev?.revision||0,hInput("position",pos.id)+hInput("staff_revision",x.active_revision)+hInput("enabled",1), (d.find(y=>y.id===pos.department_id)?.name||"")+" / "+pos.title+" に任命");}).join("");
 return '<article><h3>'+esc(label(x))+'</h3><p>'+(x.active_revision?"運営メンバー":"未任命・再任命待ち")+'</p>'+(x.id===session.id?"<p>自分の運営資格は変更できません。</p>":form("staff",x.id,x.revision,hInput("manager_revision",x.manager_revision)+hInput("enabled",x.active_revision?0:1),x.active_revision?"運営資格解除":"運営メンバーに任命"))+(x.active_revision?'<h4>現在の役職</h4>'+(positionsHtml||"<p>未設定</p>")+(options?'<details><summary>役職・兼務の追加</summary>'+assignForms+'</details>':""):"")+'</article>';
 }).join("");
 const chart=d.filter(x=>x.enabled).map(x=>'<article><h3>'+esc(x.name)+'</h3>'+p.filter(y=>y.department_id===x.id&&y.enabled).map(y=>{const grants=[...permissions.filter(g=>g.position_id===y.id&&g.enabled).map(g=>workKinds[g.kind]),...resourcePermissions.filter(g=>g.position_id===y.id&&g.enabled).map(g=>staffResourceKinds[g.kind]),...requestPermissions.filter(g=>g.position_id===y.id&&g.enabled).map(g=>staffRequestKinds[g.kind]),...(meetingPermissions.some(g=>g.position_id===y.id&&g.enabled)?["会議記録"]:[])];return '<p><strong>'+esc(y.title)+'</strong>：'+(ap.filter(z=>z.position_id===y.id&&z.active).map(z=>esc(label(st.find(t=>t.id===z.account_id)||{email:"不明"}))).join("、")||"未任命")+'</p><p>付与済み部署権限：'+esc(grants.join("、")||"なし（有効機能のみ）")+'</p>';}).join("")+'</article>').join("");
 const audit=history.results.map(x=>'<article><strong>'+esc(x.kind)+' / '+esc(x.target_id)+'</strong><p>'+esc(x.old_value||"未設定")+' → '+esc(x.new_value)+'</p><small>'+esc(x.actor_id)+' / Rev '+esc(x.revision)+' / '+esc(displayJst(x.created_at))+'</small></article>').join("");
 return page("admin","",200,adminBack+'<p><a href="/admin/permissions">アカウント別の有効権限診断</a></p>'+(organizationAdvanceEnabled(env)?'<p><a href="/admin/organization/hierarchy">部署階層・上位部署設定</a></p>':"")+'<div class="portal-hero"><small>ORGANIZATION CENTER</small><h2>組織・人事管理</h2><p>部署・役職と運営資格は公開プロフィールとは独立しています。</p></div><p>有効部署 '+d.filter(x=>x.enabled).length+' / 運営メンバー '+st.filter(x=>x.active_revision).length+' 名</p><h2>組織一覧</h2>'+(chart||"<p>部署未設定</p>")+'<h2>部署・役職管理</h2>'+form("department","",0,catalogFields("新規部署名"),"部署を追加")+deptCards+'<h2>運営メンバー・兼務管理</h2><p>マネージャー資格を付与済みのアカウントが対象です。</p>'+filterForm+(staffCards||"<p>対象メンバーはいません。</p>")+'<details><summary>変更履歴（最新100件）</summary>'+audit+'</details>');
}
async function mutateOrganization(env,session,form,request,proof=null){
 const db=env.DB;
 if(!organizationEnabled(env)||!productionReady(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 if(!proof&&form.get("kind")==="bulkPermissions")return await runScopedAdminBatch(env,session,form,request,"organization");
 const kind=form.get("kind"),id=form.get("id"),raw=form.get("revision"),enabled=form.get("enabled"),current=form.get("current");
 if(!["department","position","staff","appointment","workPermission","meetingPermission","requestPermission","resourcePermission"].includes(kind)||!/^\d{1,9}$/.test(raw||"")||!["0","1"].includes(enabled)||typeof current!=="string"||encoder.encode(current).length>1024)return json({error:"Invalid organization operation"},400);
 if(kind==="workPermission"&&!workEnabled(env))return json({error:"Forbidden"},403);
 if(kind==="resourcePermission"&&!resourcesEnabled(env))return json({error:"Forbidden"},403);
 if(kind==="requestPermission"&&!requestsEnabled(env))return json({error:"Forbidden"},403);
 if(kind==="meetingPermission"&&!meetingsEnabled(env))return json({error:"Forbidden"},403);
 const rev=Number(raw),on=Number(enabled);
 if((rev===0&&on!==1)||((kind==="department"||kind==="position")?(rev===0?id!=="":!safeId(id)):!safeId(id)))return json({error:"Invalid identifier"},400);
 const throttled=await administrativeThrottle(db,"organization-admin:"+session.id,150,"/admin/organization");if(throttled)return throttled;
 const actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=?)").bind(session.id,session.id).first();
 if(!actor||(proof?proof.id!==session.id||proof.passwordHash!==actor.password_hash||proof.authority!=="management_system_actors"||proof.sessionHash!==await digest(cookie(request))||proof.positionId!==id:!await verifyPassword(current,actor.password_hash,env)))return json({error:"Current password incorrect"},403);
 const guard=`EXISTS(SELECT 1 FROM management_system_actors v JOIN accounts a ON a.id=v.id JOIN sessions s ON s.account_id=v.id
 WHERE v.id=? AND a.password_hash=? AND s.token_hash=? AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour'))`+(proof?" AND EXISTS(SELECT 1 FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.id=? AND p.revision=? AND p.enabled=1 AND d.enabled=1)":"");
 const args=[session.id,actor.password_hash,await digest(cookie(request)),...(proof?[proof.positionId,proof.positionRevision]:[])];
 let q;
 if(kind==="department"||kind==="position"){
 const name=getText(form,"name",80,true),sort=form.get("sort"),department=form.get("department");
 if(!name||/[\x00-\x1f\x7f]/.test(name)||!/^\d{1,4}$/.test(sort||"")||(kind==="position"&&!safeId(department)))return json({error:"Invalid catalog"},400);
 const order=Number(sort),newId=crypto.randomUUID();
 if(kind==="department")q=rev===0?db.prepare("INSERT INTO organization_departments(id,name,sort_order,actor_id) SELECT ?,?,?,? WHERE "+guard+" RETURNING 1 AS affected").bind(newId,name,order,session.id,...args):db.prepare("UPDATE organization_departments SET name=?,enabled=?,sort_order=?,revision=revision+1,actor_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(name,on,order,session.id,id,rev,...args);
 else q=rev===0?db.prepare("INSERT INTO organization_positions(id,department_id,title,sort_order,actor_id) SELECT ?,?,?,?,? WHERE "+guard+" RETURNING 1 AS affected").bind(newId,department,name,order,session.id,...args):db.prepare("UPDATE organization_positions SET title=?,enabled=?,sort_order=?,revision=revision+1,actor_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND department_id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(name,on,order,session.id,id,department,rev,...args);
 }else if(kind==="resourcePermission"){
 const resourceKind=form.get("resource_kind");if(!Object.hasOwn(staffResourceKinds,resourceKind))return json({error:"Invalid resource permission"},400);
 q=rev===0?db.prepare("INSERT INTO staff_resource_permissions(position_id,kind,enabled,revision,actor_id) SELECT ?,?,1,1,? WHERE "+guard+" RETURNING 1 AS affected").bind(id,resourceKind,session.id,...args)
 :db.prepare("UPDATE staff_resource_permissions SET enabled=?,revision=revision+1,actor_id=? WHERE position_id=? AND kind=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(on,session.id,id,resourceKind,rev,...args);
 }else if(kind==="requestPermission"){
 const requestKind=form.get("request_kind");if(!Object.hasOwn(staffRequestKinds,requestKind))return json({error:"Invalid request permission"},400);
 q=rev===0?db.prepare("INSERT INTO staff_request_permissions(position_id,kind,enabled,revision,actor_id) SELECT ?,?,1,1,? WHERE "+guard+" RETURNING 1 AS affected").bind(id,requestKind,session.id,...args)
 :db.prepare("UPDATE staff_request_permissions SET enabled=?,revision=revision+1,actor_id=? WHERE position_id=? AND kind=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(on,session.id,id,requestKind,rev,...args);
 }else if(kind==="meetingPermission"){
 q=rev===0?db.prepare("INSERT INTO staff_meeting_permissions(position_id,enabled,revision,actor_id) SELECT ?,1,1,? WHERE "+guard+" RETURNING 1 AS affected").bind(id,session.id,...args)
 :db.prepare("UPDATE staff_meeting_permissions SET enabled=?,revision=revision+1,actor_id=? WHERE position_id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(on,session.id,id,rev,...args);
 }else if(kind==="workPermission"){
 const workKind=form.get("work_kind");
 if(!Object.hasOwn(workKinds,workKind))return json({error:"Invalid work permission"},400);
 q=rev===0?db.prepare("INSERT INTO department_work_permissions(position_id,kind,enabled,revision,actor_id) SELECT ?,?,1,1,? WHERE "+guard+" RETURNING 1 AS affected").bind(id,workKind,session.id,...args)
  :db.prepare("UPDATE department_work_permissions SET enabled=?,revision=revision+1,actor_id=? WHERE position_id=? AND kind=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(on,session.id,id,workKind,rev,...args);
 }else if(kind==="staff"){
 const mr=form.get("manager_revision");
 if(id===session.id||!/^[1-9]\d{0,8}$/.test(mr||""))return json({error:"Invalid staff operation"},400);
 q=rev===0?db.prepare("INSERT INTO organization_staff(account_id,manager_revision,actor_id) SELECT ?,?,? WHERE "+guard+" RETURNING 1 AS affected").bind(id,Number(mr),session.id,...args):db.prepare("UPDATE organization_staff SET enabled=?,manager_revision=?,revision=revision+1,actor_id=?,updated_at=CURRENT_TIMESTAMP WHERE account_id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(on,Number(mr),session.id,id,rev,...args);
 }else{
 const position=form.get("position"),sr=form.get("staff_revision");
 if(!safeId(position)||!/^[1-9]\d{0,8}$/.test(sr||""))return json({error:"Invalid appointment"},400);
 q=rev===0?db.prepare("INSERT INTO organization_appointments(account_id,position_id,staff_revision,actor_id) SELECT ?,?,?,? WHERE "+guard+" RETURNING 1 AS affected").bind(id,position,Number(sr),session.id,...args):db.prepare("UPDATE organization_appointments SET enabled=?,staff_revision=?,revision=revision+1,actor_id=?,updated_at=CURRENT_TIMESTAMP WHERE account_id=? AND position_id=? AND revision=? AND "+guard+" RETURNING 1 AS affected").bind(on,Number(sr),session.id,id,position,rev,...args);
 }
 try{const result=await q.all();if(!oneAffected(result))return json({error:"Organization operation stale"},409);}catch{return json({error:"Organization operation rejected"},409);}
 return redirect("/admin/organization");
}


const accountLinkEnabled=env=>env.PORTAL_ACCOUNT_LINK_ENABLED==="true";
const accountRecoveryEnabled=env=>accountLinkAuthEnabled(env)&&env.PORTAL_ACCOUNT_LINK_RECOVERY_ENABLED==="true";
async function accountLinkAdminPage(env,session){
 const db=env.DB;
 if(!accountLinkEnabled(env)||!productionReady(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const accounts=(await db.prepare("SELECT a.id,a.email,a.role,a.member_id,p.display_name FROM accounts a LEFT JOIN administrator_authority p ON p.account_id=a.id WHERE a.status='active' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id) AND (a.role='member' OR (a.role='admin' AND p.account_id IS NOT NULL)) ORDER BY a.role,a.email LIMIT 501").all()).results;
 const recovery=accountRecoveryEnabled(env);
 const released=recovery?"EXISTS(SELECT 1 FROM account_link_releases r WHERE r.link_id=q.id)":"0";
 const rows=(await db.prepare("SELECT q.*,"+released+" AS released,a.email AS admin_email,m.email AS member_email FROM account_link_requests q LEFT JOIN accounts a ON a.id=q.admin_id LEFT JOIN accounts m ON m.id=q.member_id ORDER BY q.created_at DESC,q.id DESC LIMIT 200").all()).results;
 if(accounts.length>500)return json({error:"Account capacity exceeded"},503);
 const links=accountLinkAuthEnabled(env)?(await db.prepare("SELECT id,admin_id,member_id,state,revision FROM account_links ORDER BY created_at DESC LIMIT 501").all()).results:[];
 if(links.length>500)return json({error:"Link capacity exceeded"},503);
 const options=role=>'<option value="">選択してください</option>'+accounts.filter(x=>x.role===role&&(role!=="admin"||x.id!==session.id)&&!links.some(l=>[l.admin_id,l.member_id].includes(x.id))).map(x=>'<option value="'+esc(x.id)+'">'+esc((x.display_name||x.member_id||"")+' / '+x.email)+'</option>').join("");
 const password='<label>現在の自分のパスワード<input name="current" type="password" required maxlength="1024" autocomplete="current-password"></label>';
 const confirm='<label><input type="checkbox" name="confirm" value="yes" required>対象者と操作内容を確認しました</label>';
 const recoverable=recovery?(await db.prepare(`SELECT l.id,l.revision,a.email AS admin_email,m.email AS member_email,m.status,
   (SELECT i.id FROM account_link_recovery_issues i WHERE i.link_id=l.id ORDER BY i.rowid DESC LIMIT 1) AS last_issue
   FROM account_links l JOIN accounts a ON a.id=l.admin_id JOIN accounts m ON m.id=l.member_id
   WHERE l.admin_id<>? ORDER BY m.email LIMIT 500`).bind(session.id).all()).results:[];
 const recoveryForms=recoverable.map(l=>'<article><strong>'+esc(l.admin_email)+' ⇔ '+esc(l.member_email)+'</strong><p>ライバー用アカウント：'+(l.status==="suspended"?"利用停止中":"有効")+'</p><form method="post" action="/admin/account-links/recovery">'+hInput("id",l.id)+hInput("revision",l.revision)+hInput("last_issue",l.last_issue||"")+password+confirm+'<button>'+(l.last_issue?"復旧コードを再発行":"統合を停止して復旧コードを発行")+'</button></form></article>').join("");
 const recoverySection=recoveryForms?'<h2>統合解除・ログイン復旧</h2><p>発行すると両モードからログアウトし、切替が停止します。本人が1時間以内に新しいパスワードを設定すると統合解除が完了し、ライバー用アカウントを再び利用できます。利用停止中の場合も対象です。</p>'+recoveryForms:"";
 const list=rows.map(q=>{const l=links.find(x=>x.id===q.id);return '<article><strong>'+esc(q.admin_email||q.admin_id)+' ⇔ '+esc(q.member_email||q.member_id)+'</strong><p>'+esc(q.released?"統合解除済":l?(l.state==="active"?"統合済":"統合停止中"):q.state==="pending"?(q.expires_at<=now()?"期限切れ":"本人確認待ち"):q.state==="cancelled"?"取消済":"無効化済")+' / Rev '+esc(q.revision)+'</p>'+(q.state==="pending"&&!l?'<form method="post" action="/admin/account-links">'+hInput("action","cancel")+hInput("id",q.id)+hInput("revision",q.revision)+password+confirm+'<button>事前承認を取り消す</button></form>':"")+'</article>';}).join("");
 return page("admin","",200,adminBack+'<div class="portal-hero"><small>ACCOUNT INTEGRATION</small><h2>アカウント統合の事前承認</h2><p>この操作だけでは統合されません。本人が運営用アカウントから両方のパスワードを確認する必要があります。重複したマネージャー資格は統合前に整理してください。</p></div><form method="post" action="/admin/account-links">'+hInput("action","approve")+'<label>運営用アカウント<select name="admin" required>'+options("admin")+'</select></label><label>所属ライバー用アカウント<select name="member" required>'+options("member")+'</select></label>'+password+confirm+'<button>統合対象を事前承認（24時間）</button></form>'+recoverySection+'<h2>承認台帳（最新200件）</h2>'+(list||"<p>登録はありません。</p>"));
}
async function issueAccountRecovery(env,session,request,form){
 const db=env.DB;
 if(!accountRecoveryEnabled(env)||!productionReady(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const id=form.get("id"),revision=form.get("revision"),lastIssue=form.get("last_issue"),current=form.get("current");
 if(!safeId(id)||!/^[1-9]\d{0,8}$/.test(revision||"")||(lastIssue!==""&&!safeId(lastIssue))||
    form.get("confirm")!=="yes"||typeof current!=="string"||encoder.encode(current).length>1024)return json({error:"Invalid recovery request"},400);
 if(!pepperReady(env)||!kdfConfigValid(env))return json({error:"Password setup unavailable"},503);
 if(!await limit(db,"account-recovery:"+session.id,5))return json({error:"Too many attempts"},429);
 const actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=?").bind(session.id).first();
 if(!actor||!await verifyPassword(current,actor.password_hash,env))return json({error:"Current password incorrect"},403);
 const token=randomToken(),tokenHash=await digest(token),source=await digest(cookie(request));
 const issued=await db.prepare(`INSERT INTO account_link_recovery_issues(id,link_id,actor_id,token_hash,expires_at)
   SELECT ?,l.id,a.id,?,unixepoch()+3600 FROM account_links l JOIN accounts a ON a.id=?
   JOIN management_system_actors actor ON actor.id=a.id JOIN sessions s ON s.account_id=a.id
   WHERE l.id=? AND l.revision=? AND a.id<>l.admin_id AND a.password_hash=? AND s.token_hash=?
   AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour')
   AND COALESCE((SELECT id FROM account_link_recovery_issues WHERE link_id=l.id ORDER BY rowid DESC LIMIT 1),'')=?
   RETURNING 1 AS affected`).bind(crypto.randomUUID(),tokenHash,session.id,id,Number(revision),actor.password_hash,source,lastIssue).all();
 if(!oneAffected(issued))return json({error:"Recovery request stale"},409);
 return page("admin","復旧コードを発行しました。",200,adminBack+'<p>本人にだけコードを渡してください。本人が<a href="/activate">初回設定ページ</a>で新しいパスワードを設定すると、所属ライバー用のログインが復旧します。有効期限は1時間です。</p><code>'+esc(token)+'</code><p><a href="/admin/account-links">アカウント統合へ戻る</a></p>');
}

async function redeemAccountRecovery(env,tokenHash,password){
 const db=env.DB;
 const target=await db.prepare("SELECT id,member_id FROM account_link_redeemable_codes WHERE token_hash=?").bind(tokenHash).first();
 if(!target)return activationPage("コードが無効または期限切れです。",400);
 const operation=crypto.randomUUID(),newHash=await hashPassword(password,env);
 const results=await db.batch([
   db.prepare(`INSERT INTO account_link_releases(link_id,issue_id,operation_id)
     SELECT link_id,id,? FROM account_link_redeemable_codes WHERE id=? AND token_hash=? RETURNING 1 AS affected`)
     .bind(operation,target.id,tokenHash),
   db.prepare(`UPDATE accounts SET password_hash=?,status='active',updated_at=CURRENT_TIMESTAMP
     WHERE id=? AND EXISTS(SELECT 1 FROM account_link_releases WHERE operation_id=?) RETURNING 1 AS affected`)
     .bind(newHash,target.member_id,operation)
 ]);
 if(!oneAffected(results[0])||!oneAffected(results[1]))return activationPage("コードが無効または期限切れです。",400);
 return redirect("/");
}

async function mutateAccountLinkRequest(env,session,form){
 const db=env.DB;
 if(!accountLinkEnabled(env)||!productionReady(env)||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
 const action=form.get("action"),current=form.get("current");
 if(!["approve","cancel"].includes(action)||form.get("confirm")!=="yes"||typeof current!=="string"||encoder.encode(current).length>1024)return json({error:"Invalid account link operation"},400);
 // Cap total admin operations, including correctly authenticated requests.
 const back="/admin/account-links",limited=await administrativeThrottle(db,"account-link-admin-operations:"+session.id,30,back);
 if(limited)return limited;
 // Reserve one of five password attempts atomically before checking the password.
 // Refund only this successful reservation, in the same window; never clear
 // other failed or concurrent attempts. Retain the existing security bucket.
 const passwordKey="account-link-admin:"+session.id,state=await rateLimitState(db,passwordKey,5);
 if(!state.allowed)return administrativeThrottleResponse(state,back);
 const actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=?)").bind(session.id,session.id).first();
 if(!actor||!await verifyPassword(current,actor.password_hash,env))return json({error:"Current password incorrect"},403);
 const refund=await db.prepare("UPDATE login_limits SET attempts=attempts-1 WHERE bucket_hash=? AND window_until=? AND attempts>0").bind(await digest(passwordKey),state.windowUntil).run();
 if(refund.success!==true)return json({error:"Account link authorization unavailable"},503);
 const guard="EXISTS(SELECT 1 FROM management_system_actors WHERE id=?) AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND password_hash=?)",args=[session.id,session.id,actor.password_hash];
 let q;
 if(action==="approve"){
 const admin=form.get("admin"),member=form.get("member");
 if(!safeId(admin)||!safeId(member)||admin===member||admin===session.id)return json({error:"Independent approval required"},400);
 q=db.prepare("INSERT INTO account_link_requests(id,admin_id,member_id,approved_by,actor_id,expires_at) SELECT ?,?,?,?,?,? WHERE "+guard+" RETURNING 1 AS affected").bind(crypto.randomUUID(),admin,member,session.id,session.id,now()+86400,...args);
 }else{
 const id=form.get("id"),rev=form.get("revision");
 if(!safeId(id)||!/^[1-9]\d{0,8}$/.test(rev||""))return json({error:"Invalid cancellation"},400);
 q=db.prepare("UPDATE account_link_requests SET state='cancelled',actor_id=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND state='pending' AND "+guard+" RETURNING 1 AS affected").bind(session.id,id,Number(rev),...args);
 }
 try{const result=await q.all();if(!oneAffected(result))return json({error:"Account link request stale"},409);}catch{return json({error:"Account link request rejected"},409);}
 return redirect("/admin/account-links");
}


const accountLinkAuthEnabled=env=>accountLinkEnabled(env)&&env.PORTAL_ACCOUNT_LINK_AUTH_ENABLED==="true";
const accountLinkFor=async(db,session)=>session?db.prepare("SELECT l.id,l.admin_id,l.member_id,l.revision,l.state,a.email AS login_email FROM account_links l JOIN accounts a ON a.id=l.admin_id WHERE ? IN(l.admin_id,l.member_id)").bind(session.id).first():null;
async function accountIntegrationPage(env,session){
 if(!accountLinkAuthEnabled(env)||!productionReady(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,link=await accountLinkFor(db,session);
 const back=session.role==="admin"?adminBack:memberBack;
 if(link){
 const live=await db.prepare("SELECT 1 FROM account_links_active WHERE id=?").bind(link.id).first();
 const officialAlias=live&&env.POPPOO_MAIL_LOGIN_ENABLED==="true"&&env.POPPOO_MAIL_LINKED_LOGIN_ENABLED==="true"?await db.prepare("SELECT m.email FROM accounts m JOIN mail_member_addresses r ON r.member_id=m.member_id AND r.address=m.email COLLATE NOCASE AND r.state='reserved' WHERE m.id=? AND m.role='member' AND m.status='active' AND m.password_hash='linked-secondary-disabled-v1'").bind(link.member_id).first():null;
 const qualifications=live&&managementEnabled(env)?(await db.prepare("SELECT account_id FROM management_active_staff WHERE account_id IN (?,?)").bind(link.admin_id,link.member_id).all()).results:[];
 const staff=live&&staffPortalEnabled(env)?(await db.prepare("SELECT account_id FROM organization_active_staff WHERE account_id IN (?,?)").bind(link.admin_id,link.member_id).all()).results:[];
 const operational=(label,href,rows)=>{const q=rows[0];if(!q)return "";return '<li><strong>'+label+'</strong>：'+(q.account_id===session.id?'<a href="'+href+'">開く</a>':'上のモード切替後に利用できます（'+(q.account_id===link.admin_id?"管理者":"所属ライバー")+'モード）')+'</li>';};
 const form=live?'<form method="post" action="/account/switch">'+hInput("revision",link.revision)+hInput("target",session.role==="admin"?"member":"admin")+(session.role==="member"?'<label>統合ログインのパスワード<input type="password" name="current" maxlength="1024" autocomplete="current-password" required></label>':"")+'<button>'+(session.role==="admin"?"MEMBER PORTALへ切替":"ADMIN CENTERへ切替")+'</button></form>':'<p>統合アクセス停止中です。運営に復旧を依頼してください。</p>';
 return page("accountIntegration","",200,back+'<h2>統合アカウント</h2><p>ログイン：'+esc(link.login_email)+'</p>'+(officialAlias?'<p>公式ログインID：'+esc(officialAlias.email)+'（統合パスワードを使用）</p>':"")+'<p>統合アカウントの復旧は運営へお問い合わせください。</p><p>現在のモード：'+(session.role==="admin"?"管理者":"所属ライバー")+'</p>'+form+'<h3>利用可能なポータル</h3><ul>'+(live?'<li>ADMIN CENTER・MEMBER PORTAL</li>':"")+operational("STAFF PORTAL","/staff",staff)+operational("MANAGER CENTER","/manager",qualifications)+'</ul>',session.role);
 }
 const pending=await db.prepare("SELECT q.id,q.revision,a.email AS admin_email,m.email AS member_email FROM account_link_pending q JOIN accounts a ON a.id=q.admin_id JOIN accounts m ON m.id=q.member_id WHERE q.admin_id=?").bind(session.id).first();
 if(!pending)return page("accountIntegration","",200,back+'<h2>アカウント統合</h2><p>事前承認はありません。統合を希望する場合はシステム管理者にご相談ください。運営用アカウントでログインして手続きしてください。</p>',session.role);
 return page("accountIntegration","",200,back+'<h2>アカウント統合・本人確認</h2><p>統合後は運営用ログインのみを使用します。所属ライバー用パスワードは無効になり、全端末で再ログインが必要です。</p><p>運営用：'+esc(pending.admin_email)+' / ライバー用：'+esc(pending.member_email)+'</p><form method="post" action="/account/link">'+hInput("id",pending.id)+hInput("revision",pending.revision)+'<label>運営用パスワード<input name="admin_password" type="password" maxlength="1024" autocomplete="current-password" required></label><label>ライバー用パスワード<input name="member_password" type="password" maxlength="1024" autocomplete="off" required></label><label><input type="checkbox" name="confirm" value="yes" required>両アカウントが自分のものであり、統合に同意します</label><button>本人確認して統合</button></form>',session.role);
}
async function activateAccountLink(env,session,request,form){
 if(!accountLinkAuthEnabled(env)||!productionReady(env)||session?.role!=="admin")return json({error:"Forbidden"},403);
 const db=env.DB,id=form.get("id"),revision=form.get("revision"),ap=form.get("admin_password"),mp=form.get("member_password");
 if(!safeId(id)||!/^[1-9]\d{0,8}$/.test(revision||"")||form.get("confirm")!=="yes"||[ap,mp].some(p=>typeof p!=="string"||encoder.encode(p).length>1024||!p))return json({error:"Invalid link proof"},400);
 if(!await limit(db,"account-link-proof:"+session.id,5))return json({error:"Too many attempts"},429);
 const q=await db.prepare("SELECT q.*,a.password_hash AS ah,m.password_hash AS mh FROM account_link_pending q JOIN accounts a ON a.id=q.admin_id JOIN accounts m ON m.id=q.member_id WHERE q.id=? AND q.admin_id=? AND q.revision=?").bind(id,session.id,Number(revision)).first();
 if(!q)return json({error:"Link approval unavailable"},409);
 const proofs=await Promise.all([verifyPassword(ap,q.ah,env),verifyPassword(mp,q.mh,env)]);
 if(!proofs.every(Boolean))return json({error:"Account verification failed"},403);
 const source=await digest(cookie(request));
 try{
 const result=await db.prepare("INSERT INTO account_links(id,admin_id,member_id,request_revision) SELECT q.id,q.admin_id,q.member_id,q.revision FROM account_link_pending q JOIN accounts a ON a.id=q.admin_id JOIN accounts m ON m.id=q.member_id JOIN sessions s ON s.account_id=a.id WHERE q.id=? AND q.admin_id=? AND q.revision=? AND a.password_hash=? AND m.password_hash=? AND s.token_hash=? AND s.expires_at>? AND s.created_at>datetime('now','-1 hour') RETURNING 1 AS affected").bind(id,session.id,Number(revision),q.ah,q.mh,source,now()).all();
 if(!oneAffected(result))return json({error:"Link approval or credentials changed"},409);
 }catch{return json({error:"Account link rejected"},409);}
 return redirect("/",clearSessionCookie());
}
async function switchAccountContext(env,session,request,form){
 if(!accountLinkAuthEnabled(env)||!productionReady(env)||!session)return json({error:"Forbidden"},403);
 const db=env.DB,target=form.get("target"),rev=form.get("revision");
 if(!["admin","member"].includes(target)||target===session.role||!/^[1-9]\d{0,8}$/.test(rev||""))return json({error:"Invalid mode"},400);
 if(!await limit(db,"account-link-switch:"+session.id,15))return json({error:"Too many attempts"},429);
 const old=await digest(cookie(request)),token=randomToken(),hash=await digest(token),t=now();
 const link=await db.prepare("SELECT l.*,s.expires_at AS source_expiry,a.password_hash AS ah FROM account_links_active l JOIN accounts a ON a.id=l.admin_id JOIN sessions s ON s.account_id=? AND s.token_hash=? WHERE ? IN(l.admin_id,l.member_id) AND l.revision=? AND s.expires_at>?").bind(session.id,old,session.id,Number(rev),t).first();
 if(!link)return json({error:"Link unavailable"},409);
 let results,expires;
 try{
 if(target==="member"){
 expires=Math.min(link.source_expiry,t+ADMIN_SESSION_SECONDS);
 results=await db.batch([
 db.prepare("INSERT INTO account_link_session_grants(token_hash,link_id,link_revision,source_hash,expires_at) SELECT ?,id,revision,?,? FROM account_links_active WHERE id=? AND revision=? AND admin_id=? AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=? AND account_id=? AND expires_at>=? AND created_at>datetime('now','-1 hour'))").bind(hash,old,expires,link.id,link.revision,session.id,old,session.id,expires),
 db.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) SELECT g.token_hash,l.member_id,g.expires_at FROM account_link_session_grants g JOIN account_links_active l ON l.id=g.link_id AND l.revision=g.link_revision WHERE g.token_hash=? AND g.source_hash=? RETURNING 1 AS affected").bind(hash,old),
 db.prepare("DELETE FROM sessions WHERE token_hash=? AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=?) RETURNING 1 AS affected").bind(old,hash)]);
 if(!oneAffected(results[1])||!oneAffected(results[2]))return json({error:"Mode switch unavailable"},409);
 }else{
 const current=form.get("current");
 if(typeof current!=="string"||encoder.encode(current).length>1024||!await verifyPassword(current,link.ah,env))return json({error:"Current password incorrect"},403);
 expires=t+ADMIN_SESSION_SECONDS;
 results=await db.batch([
 db.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) SELECT ?,l.admin_id,? FROM account_links_active l JOIN accounts a ON a.id=l.admin_id JOIN sessions s ON s.account_id=l.member_id JOIN account_link_session_grants g ON g.token_hash=s.token_hash AND g.link_id=l.id AND g.link_revision=l.revision WHERE l.id=? AND l.revision=? AND l.member_id=? AND s.token_hash=? AND s.expires_at>? AND g.expires_at>? AND a.password_hash=? RETURNING 1 AS affected").bind(hash,expires,link.id,link.revision,session.id,old,t,t,link.ah),
 db.prepare("DELETE FROM sessions WHERE token_hash=? AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=?) RETURNING 1 AS affected").bind(old,hash)]);
 if(!oneAffected(results[0])||!oneAffected(results[1]))return json({error:"Mode switch unavailable"},409);
 }
 }catch{return json({error:"Mode switch rejected"},409);}
 try{await audit(db,session.id,"account.context."+target,link.id);}catch{}
 return redirect(target==="admin"?"/admin":"/",sessionCookie(token,target).replace(/Max-Age=\d+$/,"Max-Age="+Math.max(0,expires-now())));
}


// MM-C is test-only until publication and cleanup are implemented.
const mediaTestIntakeEnabled=env=>env.PORTAL_MEDIA_INTAKE_ENABLED==="true"&&env.PORTAL_TEST_MODE==="true"&&env.PORTAL_PRODUCTION_ENABLED!=="true"&&memberModeEnabled(env)&&!!env.MEDIA_KV&&typeof env.MEDIA_KV.put==="function"&&typeof env.MEDIA_KV.get==="function";
// Both feature flags default OFF. Deployment and activation are a separate release decision.
const mediaPublicationEnabled=env=>env.PORTAL_MEDIA_INTAKE_ENABLED==="true"&&env.PORTAL_MEDIA_PUBLICATION_ENABLED==="true"&&publicationReady(env)&&!!env.MEDIA_KV&&typeof env.MEDIA_KV.put==="function"&&typeof env.MEDIA_KV.get==="function"&&typeof env.MEDIA_KV.delete==="function";
const mediaIntakeEnabled=env=>mediaTestIntakeEnabled(env)||mediaPublicationEnabled(env);
// Compare against a concrete observed main SHA, not a moving branch alias.
async function compareMediaMain(env,commit){
 if(!shaValid(commit))throw Error("Invalid commit");
 const ref=await gitCall(env,"/git/ref/heads/main"),head=ref?.object?.sha;
 if(!shaValid(head))throw new GitHubFailure("head-ref","invalid-response");
 if(head===commit)return {behind_by:0,status:"identical",merge_base_commit:{sha:commit}};
 return gitCall(env,"/compare/"+commit+"..."+head);
}
function mediaGitAdapter(env,profileMedia=null){
 if(!mediaPublicationEnabled(env))throw Error("Media publication disabled");
 return {
  async registry(){const head=await gitHead(env);return githubDataset(env,"talents",head.sha)},
  async stage({memberId,path,bytes,datasetSha,profile=null}){
   if(!mediaPublicationEnabled(env)||!path||(!profile&&!renewalProfileHeaderValid(memberId,path))||(profile&&(!profileMedia||profileMedia.profileMediaPath(memberId,profile.slot,profile.requestId,profile.mime)!==path))||!shaValid(datasetSha)||!(bytes instanceof Uint8Array)||bytes.length>5242880)throw Error("Invalid media publication");
   const head=await gitHead(env),dataset=await githubDataset(env,"talents",head.sha);
   if(dataset.sha!==datasetSha)throw Error("Public profile changed");
   const matches=dataset.data.filter(m=>m.id===memberId);
   if(matches.length!==1||matches[0].published!==true||matches[0].isRetired===true)throw Error("Member unavailable");
   const member=matches[0],updated=profile?await profileMedia.applyProfileMedia(member,profile):{...member,headerImage:path};
   if(renewalProfileError(updated))throw Error("Invalid profile extension");
   const commitSha=await buildPublicationCommit(env,head,dataset.data.map(m=>m===member?updated:m),{path,bytes},updated);
   return {baseSha:head.sha,commitSha};
  },
  async head(){return (await gitHead(env)).sha},
  async publish({baseSha,commitSha,force}){
   if(!mediaPublicationEnabled(env)||force!==false||!shaValid(baseSha)||!shaValid(commitSha)||baseSha===commitSha)throw Error("Invalid media ref update");
   if((await gitHead(env)).sha!==baseSha)throw Error("Branch head changed");
   const result=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:commitSha,force:false});
   if(result?.object?.sha!==commitSha)throw Error("Unconfirmed ref update");
  },
  async compare(commit){return compareMediaMain(env,commit)}
 };
}
const mediaIntakePaths=new Set(["/media","/media/upload","/media/image","/media/withdraw","/admin/media","/admin/media/image","/admin/media/approve","/admin/media/reject","/admin/media/reconcile","/admin/media/recover","/admin/media/proxy-upload","/media/compress.js"]);
async function mediaIntakeRoute(request,env,url){
 if(!mediaIntakeEnabled(env))return json({error:"Media intake unavailable"},404);
 const session=await readSession(env.DB,cookie(request));
 const admin=url.pathname.startsWith("/admin/");
 if(session?.role!==(admin?"admin":"member"))return json({error:"Forbidden"},403);
 // The literal dynamic import keeps the existing standalone Worker regression harness compatible.
 const mod=await import("./media-intake.mjs");
 return mod.handleMediaIntake(request,env,url,session,{page,json,esc,limit,csrfCookieValue,equalSecret,publishedMembers,imageMime,redirect,proxyEnabled:mediaPublicationEnabled(env),proxySessionValid:async()=>{const current=await readSession(env.DB,cookie(request));return current?.id===session.id&&current.role==="admin";},mediaGit:mediaPublicationEnabled(env)?mediaGitAdapter(env,await import("./profile-media.mjs")):null});
}

const cmsMediaPortalPaths=new Set(["/admin/cms-media","/admin/cms-media/image","/admin/cms-media/upload","/admin/cms-media/publish","/admin/cms-media/reconcile","/admin/cms-media/recover","/admin/cms-media/cleanup"]);
function cmsMediaGit(env){
 if(!mediaPublicationEnabled(env))throw Error("Media publication disabled");
 return {
 async stage({path,bytes}){
  if(!/^assets\/images\/(talents|news|home|common)\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(png|jpg|webp)$/.test(path)||!(bytes instanceof Uint8Array)||bytes.length>5242880)throw Error("Invalid CMS image");
  const head=await gitHead(env),parts=path.split("/");
  let treeSha=head.tree;
  for(let i=0;i<parts.length;i++){
   const t=await gitCall(env,"/git/trees/"+treeSha);
   if(t.truncated||!Array.isArray(t.tree))throw Error("Unverified tree");
   const found=t.tree.filter(x=>x.path===parts[i]);
   if(!found.length)break;
   if(i===parts.length-1||found.length!==1||found[0].type!=="tree"||!shaValid(found[0].sha))throw Error("Image path already exists or conflicts");
   treeSha=found[0].sha;
  }
  const blob=await gitBlob(env,bytesBase64(bytes));
  const tree=await gitCall(env,"/git/trees","POST",{base_tree:head.tree,tree:[{path,mode:"100644",type:"blob",sha:blob}]});
  if(!shaValid(tree.sha))throw Error("Invalid tree");
  const commit=await gitCall(env,"/git/commits","POST",{message:"Publish approved CMS image",tree:tree.sha,parents:[head.sha]});
  if(!shaValid(commit.sha))throw Error("Invalid commit");
  return {baseSha:head.sha,commitSha:commit.sha};
 },
 async head(){return (await gitHead(env)).sha},
 async publish({baseSha,commitSha,force}){
  if(!mediaPublicationEnabled(env)||force!==false||!shaValid(baseSha)||!shaValid(commitSha)||(await gitHead(env)).sha!==baseSha)throw Error("Publication changed");
  const result=await gitCall(env,"/git/refs/heads/main","PATCH",{sha:commitSha,force:false});
  if(result?.object?.sha!==commitSha)throw Error("Unconfirmed ref");
 },
 async compare(commit){return compareMediaMain(env,commit)}
 };
}
async function cmsMediaPortalGet(env,session,url){
 if(session?.role!=="admin"||!mediaIntakeEnabled(env))return json({error:"Forbidden"},403);
 const db=env.DB;
 if(url.pathname==="/admin/cms-media/image"){
  const id=url.searchParams.get("id");
  if(!safeId(id))return json({error:"Not found"},404);
  const select="SELECT r.id,r.owner_id AS owner,r.kind,r.mime,r.size_bytes AS size,r.sha256,r.state,r.expires_at AS expiresAt,r.revision FROM media_requests r JOIN cms_media_bindings b ON b.request_id=r.id WHERE r.id=? AND r.state IN ('submitted','processing') AND r.expires_at>unixepoch()";
  const row=await db.prepare(select).bind(id).first();if(!row)return json({error:"Not found"},404);
  try{const mod=await import("./media-storage.mjs"),bytes=await mod.readReservedMedia(env.MEDIA_KV,row),current=await db.prepare(select).bind(id).first();
  if(!bytes||imageMime(bytes,5242880)!==row.mime||!current||current.revision!==row.revision||!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(session.id).first())return json({error:"Image unavailable"},404);
  return new Response(bytes,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Cross-Origin-Resource-Policy":"same-origin"}});
  }catch{return json({error:"Image unavailable"},409);}
 }
 const rows=(await db.prepare("SELECT r.id,r.state,r.revision,r.size_bytes,b.path,b.folder FROM media_requests r JOIN cms_media_bindings b ON b.request_id=r.id ORDER BY (r.state IN ('submitted','processing')) DESC,r.updated_at DESC LIMIT 100").all()).results;
 const jobs=(await db.prepare("SELECT id,request_id,state,commit_sha FROM cms_media_jobs WHERE state IN ('preparing','prepared','pushing') ORDER BY updated_at DESC LIMIT 100").all()).results;
 const confirm='<label><input type="checkbox" name="confirm" value="yes" required>操作内容と掲載許諾を確認しました</label>';
 const cards=rows.map(r=>'<article><p>'+esc(r.folder)+' / '+esc(r.state)+' / '+esc(Math.ceil(r.size_bytes/1024))+' KiB</p>'+(r.state==="submitted"?'<p><a href="/admin/cms-media/image?id='+esc(r.id)+'">非公開プレビュー</a></p>'+(mediaPublicationEnabled(env)?'<form method="post" action="/admin/cms-media/publish">'+hInput("id",r.id)+hInput("revision",r.revision)+confirm+'<button>承認・画像公開</button></form>':""):r.state==="published"?'<p>公開パス：<code>'+esc(r.path)+'</code></p>':"")+'</article>').join("");
 const pending=jobs.map(j=>'<article><p>'+esc(j.id)+' / '+esc(j.state)+'</p>'+(j.state==="pushing"?'<form method="post" action="/admin/cms-media/reconcile">'+hInput("id",j.id)+confirm+'<button>公開結果を照合</button></form>':'<form method="post" action="/admin/cms-media/recover">'+hInput("id",j.id)+confirm+'<button>未送信ジョブを解除</button></form>')+'</article>').join("");
 return page("reviews","",200,adminBack+'<h2>CMS画像管理</h2><p>画像は一時KVに非公開で保存されます。承認後は公開GitHubに掲載され、公開パスをCMSに登録できます。公開後はGit履歴に残ります。</p><form method="post" enctype="multipart/form-data" action="/admin/cms-media/upload"><label>保存先<select name="folder"><option value="talents">メンバー</option><option value="news">NEWS</option><option value="home">TOP・バナー</option><option value="common">共通</option></select></label><label>画像（PNG・JPEG・WebP、5MiB以下）<input type="file" name="image" accept="image/png,image/jpeg,image/webp" required></label>'+confirm+'<button>非公開で提出</button></form><h3>画像一覧</h3>'+(cards||"<p>提出画像はありません。</p>")+'<h3>未確定公開ジョブ</h3>'+pending+'<h3>永続画像容量回収</h3><p>参照のないイベント・バッジ・公式素材画像を単件処理します。現在の画像・保管済み素材は保持します。</p><form method="post" action="/admin/cms-media/cleanup">'+confirm+'<button>1件処理</button></form>');
}
async function cmsMediaPortalPost(env,session,form,path){
 if(session?.role!=="admin"||!mediaIntakeEnabled(env)||form.get("confirm")!=="yes")return json({error:"Forbidden"},403);
 const db=env.DB,mod=await import("./cms-media.mjs");
 try{
 if(path==="/admin/cms-media/cleanup"){const cleanup=await import("./domain-media-cleanup.mjs"),result=await cleanup.cleanOneDomainPrivateMedia(db,env.MEDIA_KV,session.id,"all");return page("reviews","",200,adminBack+'<p>永続画像容量回収：'+esc(result.status)+'</p><p><a href="/admin/cms-media">画像管理へ戻る</a></p>');}
 if(path==="/admin/cms-media/upload"){
 const file=form.get("image"),folder=form.get("folder");
 if(!file?.size||file.size>5242880||typeof file.arrayBuffer!=="function")return json({error:"Invalid image"},400);
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=imageMime(bytes,5242880);
 if(!mime||mime!==file.type)return json({error:"Invalid image"},400);
 await mod.stageCmsMedia({db,kv:env.MEDIA_KV,actor:session.id,folder,bytes,mime,imageMime,confirmed:true});
 return redirect("/admin/cms-media");
 }
 const id=form.get("id");
 if(path==="/admin/cms-media/recover"){if(!await mod.recoverCmsMedia(db,session.id,id))return json({error:"Job cannot be recovered"},409);return redirect("/admin/cms-media");}
 if(!mediaPublicationEnabled(env))return json({error:"Publication unavailable"},403);
 const git=cmsMediaGit(env);
 const result=path==="/admin/cms-media/reconcile"?await mod.reconcileCmsMedia(db,git,session.id,id):await mod.publishCmsMedia({db,kv:env.MEDIA_KV,git,actor:session.id,id,revision:Number(form.get("revision")),imageMime,confirmed:true});
 return result.status==="published"?redirect("/admin/cms-media"):page("reviews","",409,adminBack+'<h2>CMS画像公開結果</h2><p>'+(result.status==="uncertain"?"公開結果を確認できませんでした。画像を再送せず、公開結果を照合してください。":"公開処理を完了できませんでした。最新状態を確認してください。")+'</p>'+(result.jobId?'<p>ジョブID：<code>'+esc(result.jobId)+'</code></p>':"")+(result.reason?'<p>診断コード：<code>'+esc(result.reason)+'</code></p>':"")+'<p><a href="/admin/cms-media">CMS画像管理へ戻る</a></p>');
 }catch{return json({error:"CMS media operation unavailable"},409);}
}
async function legacyMediaPage(env,session){
 if(!session||!mediaIntakeEnabled(env)||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const db=env.DB,mod=await import("./legacy-media-migration.mjs"),stats=await mod.legacyInventory(db);
 const rows=(await db.prepare("SELECT master_id,revision,length(image_data) AS size FROM achievement_badge_images WHERE mime<>'' AND substr(image_data,1,3)<>X'6b763a' ORDER BY master_id LIMIT 50").all()).results;
 const jobs=(await db.prepare("SELECT id,master_id,source_revision,actor_id FROM legacy_badge_migration WHERE state='staged' AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments a WHERE a.object_id=legacy_badge_migration.id) ORDER BY created_at,id LIMIT 50").all()).results;
 const eventRows=(await db.prepare("SELECT kind,target_id,source_revision,master_revision,length(data) AS size FROM legacy_event_media_sources ORDER BY kind,target_id LIMIT 50").all()).results;
 const eventJobs=(await db.prepare("SELECT id,kind,target_id,actor_id FROM legacy_event_media_migration WHERE state='staged' AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments a WHERE a.object_id=legacy_event_media_migration.id) ORDER BY created_at,id LIMIT 50").all()).results;
 const profileRows=(await db.prepare("SELECT a.id,a.slot,u.member_id,length(a.image_data) AS size FROM avatar_requests a JOIN accounts u ON u.id=a.account_id AND u.role='member' AND u.status='active' WHERE NOT EXISTS(SELECT 1 FROM publication_jobs WHERE request_id=a.id AND state IN ('processing','published')) AND NOT EXISTS(SELECT 1 FROM legacy_profile_migration WHERE old_id=a.id AND state IN ('staged','done')) ORDER BY a.created_at,a.id LIMIT 50").all()).results;
 const profileJobs=(await db.prepare("SELECT id,old_id,actor_id FROM legacy_profile_migration WHERE state='staged' ORDER BY created_at,id LIMIT 50").all()).results;
 const confirm='<label><input type="checkbox" name="confirm" value="yes" required>移行対象と操作内容を確認しました</label>';
 return page("reviews","",200,adminBack+'<h2>旧画像データ移行</h2><p><a href="/admin/media-migration/cutover">残存画像・切替状況</a></p><p><a href="/admin/media-migration/recovery">保留・失敗移行の復旧管理</a></p><p>旧画像はKV取得とハッシュ検証に成功するまで残します。公開処理は行いません。Base64の容量は文字列長です。取得不可は0件ではありません。</p>'+stats.map(r=>'<p>'+esc(r.kind)+'：'+esc(r.n===null?"取得不可":r.n+"件 / "+r.bytes+" bytes")+'</p>').join("")+'<h3>バッジ画像（最大50件）</h3>'+rows.map(r=>'<form method="post" action="/admin/media-migration/stage">'+hInput("id",r.master_id)+hInput("revision",r.revision)+'<p>'+esc(r.master_id)+' / '+esc(r.size)+' bytes</p>'+confirm+'<button>KVへコピー</button></form>').join("")+'<h3>未確定コピー</h3>'+jobs.map(j=>'<p>'+esc(j.master_id)+' / '+esc(j.id)+'</p>'+(j.actor_id===session.id?'<form method="post" action="/admin/media-migration/finalize">'+hInput("id",j.id)+confirm+'<button>取得検証・参照切替</button></form>':'<p>登録した管理者による照合が必要です。</p>')).join("")+'<h3>イベント・マスター移行可能画像（最大50件）</h3>'+eventRows.map(r=>'<form method="post" action="/admin/media-migration/stage-event">'+hInput("id",r.target_id)+hInput("kind",r.kind)+hInput("revision",r.source_revision)+hInput("masterRevision",r.master_revision)+'<p>'+esc(r.kind)+' / '+esc(r.target_id)+' / '+esc(r.size)+' Base64 bytes</p>'+confirm+'<button>永続KVへコピー</button></form>').join("")+'<h3>イベント未確定コピー</h3>'+eventJobs.map(j=>'<p>'+esc(j.kind)+' / '+esc(j.target_id)+' / '+esc(j.id)+'</p>'+(j.actor_id===session.id?'<form method="post" action="/admin/media-migration/finalize-event">'+hInput("id",j.id)+confirm+'<button>取得検証・参照切替</button></form>':'<p>登録管理者による照合が必要です。</p>')).join("")+'<p>公開済み参加者を含む共通マスター、未確定公開ジョブ、取消済み・削除申請中のイベントは移行保留。</p><h3>旧プロフィール画像申請</h3><p>元の申請は期限なしです。移行後30日で期限切れとなることを本人に説明し、了承を得た申請のみ移行してください。</p>'+profileRows.map(r=>'<form method="post" action="/admin/media-migration/stage-profile">'+hInput("id",r.id)+'<p>'+esc(r.member_id)+' / '+esc(r.slot)+' / '+esc(r.size)+' bytes</p><label><input type="checkbox" name="consent" value="yes" required>本人から30日保存への移行了承を得ました</label>'+confirm+'<button>一時KVへコピー</button></form>').join("")+'<h3>プロフィール未確定コピー</h3>'+profileJobs.map(j=>'<p>'+esc(j.old_id)+' / '+esc(j.id)+'</p>'+(j.actor_id===session.id?'<form method="post" action="/admin/media-migration/finalize-profile">'+hInput("id",j.id)+confirm+'<button>取得検証・申請切替</button></form>':'<p>登録管理者による照合が必要です。</p>')).join(""),session.role);
}
async function mediaCutoverPage(env,session){
 if(!session||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 try{const m=await import("./media-cutover-status.mjs"),s=await m.mediaCutoverStatus(env.DB);
 return page("reviews","",200,adminBack+'<h2>画像移行・旧経路切替状況</h2><p><a href="/admin/media-migration">移行管理</a> / <a href="/admin/media-migration/recovery">復旧管理</a></p><p>D1書込停止：'+(s.stopped?"有効（不可逆）":"未有効化")+' / 新画像受付：'+(mediaIntakeEnabled(env)?"有効":"停止中")+' / 公開連携：'+(mediaPublicationEnabled(env)?"有効":"停止中")+'</p><p>旧画像 '+esc(s.remaining)+' 件 / 永続移行未確定 '+esc(s.pending)+' 件 / 永続予約中 '+esc(s.reserved)+' 件。旧画像が残っていても新規書込停止は可能です。旧画像閲覧・審査・移行は維持します。</p><h3>残存理由別集計</h3>'+s.groups.map(r=>'<p>'+esc(r.kind)+' / '+esc(r.label)+'：'+esc(r.n)+'件 / '+esc(r.bytes)+' 保存bytes</p>').join("")+'<h3>残存データ（最大100件）</h3>'+s.rows.map(r=>'<p>'+esc(r.kind)+' / '+esc(r.target_id)+' / '+esc(r.label)+'</p>').join("")+'<p>この画面から停止を有効化することはできません。正式リリース時にのみ別途適用します。</p>',session.role);
 }catch{return json({error:"Cutover inventory unavailable"},503);}
}
async function legacyRecoveryPage(env,session){
 if(!session||!mediaIntakeEnabled(env)||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const db=env.DB;
 const stale=(await db.prepare("SELECT s.object_id AS id,s.kind,s.target_id,o.state FROM legacy_private_migration_stale s JOIN private_media_objects o ON o.id=s.object_id WHERE o.state IN ('reserved','ready') AND o.updated_at<=unixepoch()-86400 ORDER BY o.updated_at,o.id LIMIT 50").all()).results;
 const retired=(await db.prepare("SELECT o.id,o.kind,o.target_id,o.state FROM private_media_objects o JOIN legacy_private_migration_abandonments a ON a.object_id=o.id WHERE o.state='retired' AND o.retired_at<=unixepoch()-120 ORDER BY o.retired_at,o.id LIMIT 50").all()).results;
 const stalled=(await db.prepare("SELECT j.id,j.old_id AS target_id,'profile' AS kind,r.state FROM legacy_profile_migration j JOIN media_requests r ON r.id=j.id WHERE j.state='staged' AND r.state='reserved' AND r.created_at<=unixepoch()-900 ORDER BY r.created_at,r.id LIMIT 50").all()).results;
 const handoffs=(await db.prepare("SELECT j.id,j.kind,j.target_id FROM legacy_private_migration_pending j JOIN private_media_objects o ON o.id=j.id WHERE j.actor_id<>? AND o.state IN ('reserved','ready') AND o.updated_at<=unixepoch()-120 AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments a WHERE a.object_id=j.id) ORDER BY o.updated_at,j.id LIMIT 50").bind(session.id).all()).results;
 const forms=(rows,operation,label)=>rows.map(r=>'<form method="post" action="/admin/media-migration/recovery">'+hInput("id",r.id)+hInput("operation",operation)+'<p>'+esc(r.kind)+' / '+esc(r.target_id)+' / '+esc(r.id)+'</p><label>復旧理由<textarea name="reason" maxlength="300" required></textarea></label><label><input type="checkbox" name="confirm" value="yes" required>操作対象を確認しました</label><button>'+esc(label)+'</button></form>').join("")||"<p>該当なし</p>";
 return page("reviews","",200,adminBack+'<h2>移行復旧管理</h2><p><a href="/admin/media-migration">移行管理へ戻る</a></p><p>登録者と異なるシステム管理者も操作できます。元画像の参照切替・削除は行いません。永続KVは元データが更新済み等で24時間以上経過し、コピー実体をハッシュ照合できる場合のみ退役できます。</p><h3>他の管理者からの移行引継ぎ</h3><p>元画像とKV実体を照合し、成功時だけ参照を切り替えます。元の登録者は変更しません。</p>'+forms(handoffs,"handoff-private","照合・引継ぎ完了")+'<h3>古い移行コピー</h3>'+forms(stale,"cancel-private","コピー照合・退役")+'<h3>退役済みコピーの容量回収</h3>'+forms(retired,"release-private","KV削除・容量解放")+'<h3>停滞プロフィール移行</h3><p>15分経過後は移行予約のみ取り消し、元申請を維持します。一時KV容量はTTL回収を待ちます。</p>'+forms(stalled,"cancel-profile","移行予約取消"),session.role);
}
async function legacyMediaPost(env,session,request,form,path){
 if(!session||!mediaIntakeEnabled(env)||!await systemAdmin(env.DB,session)||form.get("confirm")!=="yes")return json({error:"Forbidden"},403);
 if(!await limit(env.DB,"legacy-media:"+session.id,10))return json({error:"Too many requests"},429);
 const sessionValid=async()=>{const live=await readSession(env.DB,cookie(request));return live?.id===session.id&&await systemAdmin(env.DB,live)};
 try{const mod=await import("./legacy-media-migration.mjs"),opts={db:env.DB,kv:env.MEDIA_KV,actor:session.id,id:form.get("id"),revision:Number(form.get("revision")),imageMime,sessionValid};
 let result;
 if(path==="/admin/media-migration/recovery"){const operation=form.get("operation"),params={...opts,operation,reason:form.get("reason")};if(operation==="handoff-private"){const m=await import("./legacy-migration-handoff.mjs");result=await m.handoffLegacyPrivate(params);}else{const m=await import("./legacy-migration-recovery.mjs");result=await m.recoverLegacyMigration(params);}return page("reviews","",["cancelled","retired","released","done"].includes(result.status)?200:409,adminBack+'<p>復旧結果：'+esc(result.status)+'</p><p><a href="/admin/media-migration/recovery">復旧管理へ戻る</a></p>');}
 else if(path.endsWith("-profile")){const p=await import("./legacy-profile-migration.mjs");const params={...opts,loadMembers:()=>publishedMembers(env),consent:form.get("consent")==="yes"};result=path.endsWith("/stage-profile")?await p.stageLegacyProfile(params):await p.finalizeLegacyProfile(params);}
 else if(path.endsWith("-event")){const e=await import("./legacy-event-migration.mjs");result=path.endsWith("/stage-event")?await e.stageLegacyEvent({...opts,kind:form.get("kind"),masterRevision:Number(form.get("masterRevision"))}):await e.finalizeLegacyEvent(opts);}
 else result=path.endsWith("/stage")?await mod.stageLegacyBadge(opts):await mod.finalizeLegacyBadge(opts);
 return page("reviews","",["staged","done"].includes(result.status)?200:409,adminBack+'<p>移行結果：'+esc(result.status)+'</p><p><a href="/admin/media-migration">移行管理へ戻る</a></p>');
 }catch{return json({error:"Migration retained or unavailable"},409);}
}
// Keep the setup page outside the regular portal navigation until mail is ready.
const mailSetupEnabled=env=>productionReady(env)&&env.POPPOO_MAIL_LOGIN_ENABLED==="true"&&env.POPPOO_MAIL_SETUP_ENABLED==="true";
// A single exact, server-configured member ID; no request-supplied authorization.
// Shared eligibility check; return only fixed diagnostic codes, never private data.
const mailPilotActivationEnabled=env=>env.POPPOO_MAIL_PILOT_ACTIVATION_ENABLED==="true"&&env.POPPOO_MAIL_LIFECYCLE_ENABLED==="true"&&env.POPPOO_MAIL_ROUTING_ENABLED==="true"&&env.POPPOO_MAIL_SETUP_ENABLED!=="true"&&env.POPPOO_MAIL_LOGIN_ENABLED!=="true";
async function mailPilotEligibility(env,session){
 if(!productionReady(env)||!memberModeEnabled(env))return "production-unavailable";
 if(env.POPPOO_MAIL_PILOT_ENABLED!=="true")return "pilot-disabled";
 if(env.POPPOO_MAIL_RESERVATION_ENABLED!=="true")return "reservation-disabled";
 if(mailSetupEnabled(env))return "full-setup-enabled";
 if(!/^[A-Za-z0-9_-]{1,64}$/.test(env.POPPOO_MAIL_PILOT_MEMBER_ID||""))return "target-invalid";
 if(session?.role!=="member"||typeof session.member_id!=="string")return "member-mode-required";
 if(session.member_id!==env.POPPOO_MAIL_PILOT_MEMBER_ID)return "target-mismatch";
 if(!publicationReady(env))return "publication-unavailable";
 try{
  const {data}=await githubDataset(env,"talents");
  const matches=data.filter(m=>typeof m?.id==="string"&&m.id.toLowerCase()===session.member_id.toLowerCase());
  if(matches.length!==1||matches[0].id!==session.member_id||matches[0].isRetired===true||matches[0].published!==true)return "registry-ineligible";
 }catch{return "registry-read-failed";}
 try{
  const {memberMailSetupState}=await import("./mail-registry.mjs");
  if((await env.DB.prepare(latestLifecycle).bind(session.id).first())?.state==="left")return "lifecycle-left";
  return await memberMailSetupState(env.DB,{...session,mailPilot:true,mailPilotActivation:mailPilotActivationEnabled(env)})?"eligible":"account-or-reservation-ineligible";
 }catch{return "state-read-failed";}
}
async function mailPilotSession(env,session){
 return await mailPilotEligibility(env,session)==="eligible"?{...session,mailPilot:true,mailPilotActivation:mailPilotActivationEnabled(env)}:null;
}
// Preserve the configured pilot path; general setup is separately authorized on every request.
async function mailScopedSession(env,session){
 const pilot=await mailPilotSession(env,session);
 if(pilot&&env.POPPOO_MAIL_GENERAL_ROUTE_CHANGE_ENABLED!=="true")return pilot;
 if(!productionReady(env)||!memberModeEnabled(env)||!publicationReady(env))return pilot;
 try{
  const {generalMailSetupEnabled,generalMailActivationEnabled,generalMailEligibility}=await import("./mail-general-access.mjs");
  if(!generalMailSetupEnabled(env))return pilot;
  const {data}=await githubDataset(env,"talents");
  const actor=await generalMailEligibility(env,session,data);
  if(!actor)return pilot;
  const scoped={...session,mailGeneral:true,mailLinkedSetup:actor.linked===true,mailGeneralActivation:generalMailActivationEnabled(env)};
  if(env.POPPOO_MAIL_GENERAL_ROUTE_CHANGE_ENABLED==="true"&&scoped.mailGeneralActivation){
   const {memberMailSetupState}=await import("./mail-registry.mjs");
   const {mailRouteAttestationsAvailable,hasCurrentMailRouteAttestation}=await import("./mail-route-attestations.mjs");
   const state=await memberMailSetupState(env.DB,scoped);
   if(state?.route_id&&await mailRouteAttestationsAvailable(env.DB)&&(state.route_state==="stopped"||state.route_state==="active"&&await hasCurrentMailRouteAttestation(env.DB,session.member_id)))scoped.mailGeneralRouteChange=true;
  }
  return pilot&&!scoped.mailGeneralRouteChange?pilot:scoped;
 }catch{return pilot;}
}
// Read-only administrator diagnostic uses the configured target, not request parameters.
async function adminMailPilotDiagnostic(env){
 const target=env.POPPOO_MAIL_PILOT_MEMBER_ID;
 const valid=typeof target==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(target);
 let accountStatus="not-tested",reservation="not-tested",eligibility="not-tested";
 if(valid){
  try{
   const rows=(await env.DB.prepare("SELECT id,member_id,role,status FROM accounts WHERE member_id=? AND role='member'").bind(target).all()).results||[];
   accountStatus=rows.length===0?"missing":rows.length!==1?"ambiguous":rows[0].status==="active"?"active":"inactive";
   const row=await env.DB.prepare("SELECT state FROM mail_member_addresses WHERE member_id=?").bind(target).first();
   reservation=row?.state==="reserved"?"reserved":row?"not-reserved":"missing";
   if(accountStatus==="active")eligibility=await mailPilotEligibility(env,rows[0]);
  }catch{eligibility="diagnostic-read-failed";}
 }
 const checks=[["先行試験",env.POPPOO_MAIL_PILOT_ENABLED==="true"?"有効":"無効"],["対象ID形式",valid?"正常":"未設定・不正"],["予約機能",env.POPPOO_MAIL_RESERVATION_ENABLED==="true"?"有効":"無効"],["全体初回設定",mailSetupEnabled(env)?"有効・競合":"無効"],["対象アカウント",accountStatus],["アドレス予約",reservation],["表示条件",eligibility]];
 return '<h2>MAIL PILOT DIAGNOSTICS</h2><p>設定対象の所属メンバーを読み取り専用で診断します。個人メール・内部アカウントID・認証情報は表示しません。</p>'+checks.map(([k,v])=>'<p>'+esc(k)+'：'+esc(v)+'</p>').join("");
}

const mailAccountRecoveryReady=env=>productionReady(env)&&memberModeEnabled(env)&&env.POPPOO_MAIL_ACCOUNT_RECOVERY_ENABLED==="true"&&env.POPPOO_MAIL_SEND_ENABLED==="true"&&typeof env.POPPOO_MAIL_SENDER?.send==="function"&&pepperReady(env)&&kdfConfigValid(env);
function mailAccountRecoveryPage(message="",status=200){
 return page("mailRecovery",message,status,'<h2>パスワードの再設定</h2><p>通常の所属メンバー用アカウントが対象です。本人確認済みの転送先にコードを送ります。</p><form method="post" action="/account/recovery">'+hInput("action","send")+'<label>公式メールアドレス<input name="email" type="email" required maxlength="254" autocomplete="username"></label><button>復旧コードを送信する</button></form><h2>復旧コードをお持ちの方</h2><form method="post" action="/account/recovery">'+hInput("action","redeem")+'<label>復旧コード<input name="token" required minlength="64" maxlength="64" autocomplete="off" spellcheck="false"></label><label>新しいパスワード（20文字以上）<input name="password" type="password" minlength="20" maxlength="1024" autocomplete="new-password" required></label><label>確認用パスワード<input name="confirm" type="password" minlength="20" maxlength="1024" autocomplete="new-password" required></label><button>パスワードを再設定</button></form><p><a href="/">ログイン画面へ戻る</a></p><p>管理者・統合アカウントや復旧できない場合は運営へお問い合わせください。</p>');
}
async function memberMailSetupPage(env,session,message="",status=200){
 if(!mailSetupEnabled(env)){session=await mailScopedSession(env,session);if(!session)return json({error:"Forbidden"},403);}
 const {memberMailSetupState}=await import("./mail-registry.mjs"),state=await memberMailSetupState(env.DB,session);
 if(!state)return json({error:"Mail setup unavailable"},403);
 const logout='<form method="post" action="/logout"><button>ログアウト</button></form>';
 const info='<h2>POPPŌ MAIL 初回設定</h2><p>公式メールアドレス：<strong>'+esc(state.address||state.email)+'</strong></p>'+(session.mailGeneral===true?'<p>ログインIDは変更されません。本人確認とCloudflare転送先認証が完了した後、有効化が許可されている場合は受信を開始できます。</p><p><a href="/account">アカウント設定に戻る</a></p>':session.mailPilot===true?'<p>先行試験：ログインIDは変更されません。本人確認とCloudflare転送先認証が完了した後、許可された場合に限り受信を有効化できます。</p><p><a href="/account">アカウント設定に戻る</a></p>':"")+'<p>受信専用のメールです。普段使用しているメールアドレスへ転送します。転送先は公式HPに公開しません。</p>';
 if(state.reservation_state!=="reserved"||(session.mailPilot!==true&&session.mailGeneral!==true&&state.address!==state.email.toLowerCase()))return page("mailSetup","メールアドレスの登録状態を運営に確認してください。",409,info+logout);
 const routeNotice=session.mailGeneralRouteChange===true?(state.route_state==="stopped"?'<p>受信は停止中です。新たに本人確認と転送先認証を完了すると再開できます。</p>':'<p>転送先変更中も、切り替えが完了するまでは現在の転送先を維持します。</p>'):"";
 const form='<form method="post" action="/account/mail"><label>転送先メールアドレス<input name="destination" type="email" maxlength="90" autocomplete="email" required></label><label><input name="confirm" type="checkbox" value="yes" required>受信専用であること、本人認証が必要なことを確認しました。</label><button>転送先を登録</button></form>';
 const verification=state.request_state==="pending"&&env.POPPOO_MAIL_SEND_ENABLED==="true"&&typeof env.POPPOO_MAIL_SENDER?.send==="function"?'<form method="post" action="/account/mail"><input type="hidden" name="action" value="send-proof"><button>本人確認メールを送信・再送信</button></form><form method="post" action="/account/mail"><input type="hidden" name="action" value="verify-proof"><label>メールに記載された認証コード<input name="code" required minlength="64" maxlength="64" autocomplete="off" spellcheck="false"></label><button>本人確認</button></form>':"";
 const proofDone=state.request_state==="proof_verified"?'<p>本人確認が完了しました。Cloudflareの転送先認証と受信設定が必要です。</p>'+(env.POPPOO_MAIL_ROUTING_ENABLED==="true"?'<form method="post" action="/account/mail"><input type="hidden" name="action" value="provider-check"><button>転送先認証を登録・確認</button></form>':""):"";
 const canActivate=session.mailGeneral===true?session.mailGeneralActivation===true:session.mailPilot===true?session.mailPilotActivation===true:env.POPPOO_MAIL_ACTIVATION_ENABLED==="true";
 const activation=canActivate&&state.request_state==="proof_verified"&&state.provider_destination_id&&((session.mailPilot!==true&&session.mailGeneral!==true)||session.mailGeneralRouteChange===true||(!state.route_id&&!state.route_state))?'<form method="post" action="/account/mail"><input type="hidden" name="action" value="activate-route"><button>メール受信を有効化</button></form>':"";
 const review=["activating","activation_review"].includes(state.request_state)?'<p>受信設定を処理中、または運営による確認が必要です。設定を繰り返さず運営へお問い合わせください。</p>':"";
 const recovery=canActivate&&state.request_state==="activation_review"&&env.POPPOO_MAIL_RECOVERY_ENABLED==="true"?'<form method="post" action="/account/mail"><input type="hidden" name="action" value="reconcile-route"><button>設定結果を再確認</button></form>':"";
 const pending=state.pending_destination&&!["active","stopped"].includes(state.request_state)?'<p>設定中の転送先：'+esc(state.pending_destination)+'</p><p>本人認証・転送ルール設定の完了までは新しい転送先で受信できません。</p>':'';
 const active=(state.ready||(session.mailPilot===true||session.mailGeneral===true)&&state.route_state==="active"&&(state.request_state==="active"||session.mailGeneralRouteChange===true&&!["activating","activation_review"].includes(state.request_state))&&state.active_destination)?'<p>利用中の転送先：'+esc(state.active_destination)+'</p><p><a href="/">ポータルに戻る</a></p>':'';
 let common="";
 if(env.POPPOO_MAIL_COMMON_ENABLED==="true"&&env.POPPOO_MAIL_COMMON_CONSENT_ENABLED==="true"&&state.ready&&session?.role==="member"){
  const {memberCommonConsentOverview,commonMailCatalog}=await import("./mail-common.mjs");
  const items=await memberCommonConsentOverview(env.DB,session);
  common='<section><h2>共通窓口の担当・転送同意</h2><p>担当窓口宛のメールには個人情報や機密情報が含まれる場合があります。確認済みの転送先への受信に同意するか選択してください。同意だけでは転送は開始されません。</p>'+items.map(r=>{
   const item=commonMailCatalog.find(x=>x.local===r.local_part),accepted=r.decision==="accepted";
   return '<article><h3>'+esc(item.label)+' / '+esc(item.address)+'</h3><p>'+esc(accepted?"同意済み":r.decision==="withdrawn"?"同意撤回済み":"同意待ち")+'</p><form method="post" action="/account/mail">'+hInput("action","common-consent")+hInput("local",r.local_part)+hInput("revision",String(r.revision))+hInput("route_revision",String(r.route_revision))+hInput("decision",accepted?"withdrawn":"accepted")+'<label><input type="checkbox" name="confirm" value="yes" required>内容を確認しました。</label><button>'+ (accepted?"同意を撤回する":"転送に同意する")+'</button></form></article>';
  }).join("")+(items.length?"":"<p>現在、同意対象の窓口はありません。</p>")+'</section>';
 }
 return page("mailSetup",message,status,info+active+routeNotice+common+pending+proofDone+verification+activation+review+recovery+(review||(session.mailPilot===true||session.mailGeneral===true&&session.mailGeneralRouteChange!==true)&&state.route_state?"":form)+logout);
}
async function memberMailSetupSubmit(env,session,form){
 if(!mailSetupEnabled(env)){session=await mailScopedSession(env,session);if(!session)return json({error:"Forbidden"},403);}
 if(session?.role!=="member")return json({error:"Forbidden"},403);
 const action=form.get("action");
 if(session.mailGeneral===true&&action!=="common-consent"){
  if(![null,"","send-proof","verify-proof","provider-check",...(session.mailGeneralActivation===true?["activate-route","reconcile-route"]:[])].includes(action))return json({error:"General mail action unavailable"},403);
  const {memberMailSetupState}=await import("./mail-registry.mjs"),state=await memberMailSetupState(env.DB,session);
  if(!state||(state.route_state||state.route_id)&&session.mailGeneralRouteChange!==true)return json({error:"General route changes unavailable"},409);
 }
 if(session.mailPilot===true){
  const allowed=[null,"","send-proof","verify-proof","provider-check",...(session.mailPilotActivation===true?["activate-route","reconcile-route"]:[])];
  if(!allowed.includes(action))return json({error:"Pilot action unavailable"},403);
  const {memberMailSetupState}=await import("./mail-registry.mjs"),state=await memberMailSetupState(env.DB,session);
  if(!state||state.route_state)return json({error:"Pilot route changes unavailable"},409);
 }
 if(action==="common-consent"){
  if(env.POPPOO_MAIL_COMMON_ENABLED!=="true"||env.POPPOO_MAIL_COMMON_CONSENT_ENABLED!=="true")return json({error:"Forbidden"},403);
  const revision=form.get("revision"),routeRevision=form.get("route_revision");
  if(form.get("confirm")!=="yes"||! /^[1-9][0-9]{0,8}$/.test(revision||"")||! /^[1-9][0-9]{0,8}$/.test(routeRevision||""))return json({error:"Invalid request"},400);
  if(!await limit(env.DB,"mail-common-consent:"+session.id,10))return json({error:"Too many attempts"},429);
  try{
   const {saveCommonConsent}=await import("./mail-common.mjs"),decision=form.get("decision"),local=form.get("local");
   if(decision==="accepted"){
    const {data}=await githubDataset(env,"talents");
    const matches=data.filter(m=>typeof m.id==="string"&&m.id.toLowerCase()===String(session.member_id).toLowerCase());
    if(matches.length!==1||matches[0].id!==session.member_id||matches[0].isRetired===true||matches[0].published!==true)throw Error("common-consent-registry-ineligible");
   }
   await saveCommonConsent(env.DB,session,local,Number(revision),Number(routeRevision),decision);
   if(decision==="withdrawn"&&env.POPPOO_MAIL_COMMON_ROUTING_ENABLED==="true"){
    try{const {stopWithdrawnCommonRoute}=await import("./mail-common-provider.mjs");await stopWithdrawnCommonRoute(env,session,local,Number(revision),Number(routeRevision));}
    catch{return memberMailSetupPage(env,session,"同意撤回は記録済みですが、転送停止を確認できていません。運営へお問い合わせください。",409);}
   }
   return redirect("/account/mail");
  }
  catch{return memberMailSetupPage(env,session,"同意内容を保存できません。担当・転送先の状態を確認してください。",409);}
 }
 if(action==="activate-route"||action==="reconcile-route"){
  if(action==="reconcile-route"&&env.POPPOO_MAIL_RECOVERY_ENABLED!=="true")return json({error:"Mail recovery disabled"},403);
  if((session.mailGeneral===true?session.mailGeneralActivation!==true:session.mailPilot===true?session.mailPilotActivation!==true:env.POPPOO_MAIL_ACTIVATION_ENABLED!=="true")||env.POPPOO_MAIL_ROUTING_ENABLED!=="true")return json({error:"Mail activation disabled"},403);
  if(!await limit(env.DB,"mail-activate:"+session.id,5))return json({error:"Too many attempts"},429);
  try{
   const {data}=await githubDataset(env,"talents"),matches=data.filter(m=>typeof m.id==="string"&&m.id.toLowerCase()===session.member_id.toLowerCase());
   if(matches.length!==1||matches[0].id!==session.member_id||matches[0].isRetired===true||(session.mailPilot===true||session.mailGeneral===true)&&matches[0].published!==true)throw Error("Mail member unavailable");
   const {activateMemberRoute,reconcileMemberActivation}=await import("./mail-provider.mjs");
   await (action==="reconcile-route"?reconcileMemberActivation(env,session):activateMemberRoute(env,session));
   return memberMailSetupPage(env,session,"メール受信設定が完了しました。");
  }
  catch{return memberMailSetupPage(env,session,"受信設定を完了できません。転送先認証を確認するか、運営へお問い合わせください。",409);}
 }
 if(action==="provider-check"){
  if(env.POPPOO_MAIL_ROUTING_ENABLED!=="true")return json({error:"Mail routing disabled"},403);
  if(!await limit(env.DB,"mail-provider:"+session.id,5))return json({error:"Too many attempts"},429);
  try{const {checkMemberProviderDestination}=await import("./mail-provider.mjs");const result=await checkMemberProviderDestination(env,session);return memberMailSetupPage(env,session,result.verified?(session.mailGeneral===true?(session.mailGeneralActivation===true?"Cloudflareの転送先認証が完了しました。受信設定の有効化へ進んでください。":"Cloudflareの転送先認証が完了しました。受信開始は運営の案内をお待ちください。"):session.mailPilot===true?"Cloudflareの転送先認証が完了しました。先行試験の認証工程は完了です。転送はまだ開始されません。":"Cloudflareの転送先認証が完了しています。受信設定の有効化へ進んでください。"):"Cloudflareの転送先認証メールを確認し、認証後に再度このボタンを押してください。");}
  catch{return memberMailSetupPage(env,session,"転送先認証を確認できません。時間をおいて再試行してください。",409);}
 }
 if(action==="send-proof"||action==="verify-proof"){
  if(!await limit(env.DB,"mail-proof:"+session.id,5))return json({error:"Too many attempts"},429);
  if(action==="send-proof"){
   try{const {sendMemberMailProof}=await import("./mail-send.mjs");await sendMemberMailProof(env,session);return memberMailSetupPage(env,session,"認証メールを送信しました。メールに記載されたコードを入力してください。");}
   catch{return memberMailSetupPage(env,session,"認証メールを送信できません。時間をおいて再試行するか、運営へお問い合わせください。",409);}
  }
  const {acceptMemberMailProof}=await import("./mail-registry.mjs");
  if(!await acceptMemberMailProof(env.DB,session,String(form.get("code")||"").trim()))return memberMailSetupPage(env,session,"認証コードが無効か、有効期限が切れています。",400);
  return redirect("/account/mail");
 }
 if(action!==null&&action!=="")return json({error:"Invalid mail action"},400);
 if(form.get("confirm")!=="yes")return memberMailSetupPage(env,session,"利用条件を確認してください。",400);
 if(!await limit(env.DB,"mail-setup:"+session.id,5))return json({error:"Too many attempts"},429);
 try{const {prepareMemberForwarding}=await import("./mail-registry.mjs");await prepareMemberForwarding(env.DB,session,form.get("destination"));}
 catch{return memberMailSetupPage(env,session,"転送先を登録できません。アドレスまたは登録状態を確認してください。",400);}
 return redirect("/account/mail");
}
async function adminMailManagementPage(env,session,message="",status=200){
 if(env.POPPOO_MAIL_MANAGEMENT_ENABLED!=="true"||!await systemAdmin(env.DB,session))return json({error:"Forbidden"},403);
 const {loadMailLifecycleRows,inspectMailLifecycle}=await import("./mail-lifecycle.mjs");
 const rows=await loadMailLifecycleRows(env.DB);
 let report=null,rules=null,catchAllStatus="未照合";
 const {diagnoseMailRouting}=await import("./mail-routing.mjs");
 const diag=await diagnoseMailRouting(env);
 const diagLabels={"not-tested":"未実施","ok":"成功","permission-denied":"認証・権限エラー","http-error":"HTTPエラー","invalid-response":"応答形式不一致","provider-rejected":"API拒否","transport-failed":"通信失敗","fetch-context":"Fetch実行コンテキスト不正","transport-timeout":"通信タイムアウト","redirect-rejected":"リダイレクト拒否"};
 const diagText=k=>esc(diagLabels[k]||"不明");
 const diagHtml='<h2>MAIL API DIAGNOSTICS</h2><p>設定：'+Object.entries(diag.config).map(([k,v])=>esc(k)+': '+(v?"正常":"未設定・形式不正")).join(" / ")+'</p><p>ルールAPI：'+diagText(diag.rules)+' / Catch-all API：'+diagText(diag.catchAll)+' / 転送先API：'+diagText(diag.destinations)+'</p><p>Catch-all診断：'+(diag.catchAllEnabled===null?"未照合":diag.catchAllEnabled?"有効・要確認":"無効（推奨）")+'</p>';

 const {inspectCommonMail,commonAssignmentOverview}=await import("./mail-common.mjs");
 const drafts=env.POPPOO_MAIL_COMMON_ENABLED==="true"?await commonAssignmentOverview(env.DB):null;
 const commonRoutingEnabled=env.POPPOO_MAIL_COMMON_ENABLED==="true"&&env.POPPOO_MAIL_COMMON_CONSENT_ENABLED==="true"&&env.POPPOO_MAIL_COMMON_ROUTING_ENABLED==="true";
 const commonRouting=commonRoutingEnabled?await (await import("./mail-common-provider.mjs")).commonRouteOverview(env.DB):[];
 const commonControls=r=>{
  const item=commonRouting.find(x=>x.local===r.local);
  if(!item)return "";
  const labels={unconfigured:"未設定",active:"転送有効",stopped:"停止済み",activating:"有効化処理中",stopping:"停止処理中",activation_review:"有効化結果要確認",stop_review:"停止結果要確認",activation_rejected:"有効化失敗"};
  const action=item.state==="active"?"stop":env.POPPOO_MAIL_RECOVERY_ENABLED==="true"&&["activation_review","stop_review"].includes(item.state)?"reconcile":item.consentReady&&["unconfigured","stopped"].includes(item.state)?"activate":null;
  return '<p>本人同意：'+(item.consentReady?"有効":"未確認・無効")+' / 管理状態：'+esc(labels[item.state]||"要確認")+'</p>'+(action?'<form method="post" action="/admin/mail/common">'+hInput("local",r.local)+hInput("operation",action)+'<label><input type="checkbox" name="confirm" value="yes" required>対象窓口と操作内容を確認しました。</label><button>'+(action==="stop"?"転送を停止する":action==="reconcile"?"設定結果を照合する":"転送を有効にする")+'</button></form>':"")+(["activation_review","stop_review"].includes(item.state)?'<form method="post" action="/admin/mail/common">'+hInput("local",r.local)+hInput("operation","stop")+'<label><input type="checkbox" name="confirm" value="yes" required>管理済みの転送ルールが一致する場合のみ停止します。</label><button>要確認の転送を停止する</button></form>':"");
 };
 const assignmentForm=r=>{
  if(!drafts)return "";
  const saved=drafts.assignments.find(x=>x.local_part===r.local);
  const routing=commonRouting.find(x=>x.local===r.local);
  if(routing&&!["unconfigured","stopped"].includes(routing.state))return '<p>担当者：'+esc(saved?.member_id||"未設定")+'</p><p>担当者変更には転送停止・設定照合が必要です。</p>';
  const options=drafts.eligible.map(id=>'<option value="'+esc(id)+'"'+(saved?.member_id===id?' selected':'')+'>'+esc(id)+'</option>').join("");
  return '<p>担当者案：'+esc(saved?.member_id||"未設定")+'</p>'+(options?'<form method="post" action="/admin/mail/common">'+hInput("local",r.local)+hInput("revision",String(saved?.revision||0))+'<label>担当メンバー<select name="member_id" required><option value="">選択してください</option>'+options+'</select></label><button>担当者案を保存</button></form>':"");
 };
 if(env.POPPOO_MAIL_ROUTING_ENABLED==="true"){
  try{
   const {emailRoutingClient}=await import("./mail-routing.mjs"),client=emailRoutingClient(env);
   rules=await client.listRules();
   try{const catchAll=await client.getCatchAll();catchAllStatus=catchAll.enabled===false?"無効（推奨）":catchAll.enabled===true?"有効・要確認":"不明・要確認";}catch{}
   if(publicationReady(env)){const {data}=await githubDataset(env,"talents");report=inspectMailLifecycle(rows,data,rules,env.POPPOO_MAIL_PILOT_MEMBER_ID||"");}
  }catch{}
 }
 let migrationCards="";
 if(env.POPPOO_MAIL_MIGRATION_ENABLED==="true"){
  const {planExistingMailMigration}=await import("./mail-migration.mjs"),plan=await planExistingMailMigration(env.DB);
  const labels={"invalid-member-id":"ID要確認",retired:"退所済み",conflict:"競合あり","linked-review":"統合アカウント・個別確認","inactive-review":"未有効化・停止中","reservation-required":"アドレス確保待ち","official-active":"公式ID・転送設定あり","official-setup":"公式ID・転送設定待ち","legacy-review":"旧ID・移行待ち"};
  const canMigrate=mailAccountRecoveryReady(env)&&publicationReady(env)&&env.POPPOO_MAIL_LOGIN_ENABLED==="true"&&env.POPPOO_MAIL_LEGACY_LOGIN_ENABLED==="true"&&env.POPPOO_MAIL_MIGRATION_WRITE_ENABLED==="true";
  const eligible=plan.filter(r=>r.state==="legacy-review");
  const canLinkedMigrate=canMigrate&&accountLinkAuthEnabled(env)&&env.POPPOO_MAIL_LINKED_LOGIN_ENABLED==="true";
  const confirmation='<label>管理者の現在のパスワード<input type="password" name="current" autocomplete="current-password" maxlength="1024" required></label><label><input type="checkbox" name="confirm" value="yes" required>対象と新しい公式IDを確認し、本人への案内を準備しました。</label><label><input type="checkbox" name="receipt_confirmed" value="yes" required>選択した全員について、公式アドレスへの実際の受信成功を本人から確認し、ログイン移行に同意を得ました。</label>';
  migrationCards='<h2>既存アカウント移行診断</h2><p>旧ログインIDやパスワード情報は表示しません。移行後は既存セッションが無効になります。通常メンバーの旧IDは30日間利用可能です。統合アカウントの旧ライバーIDは復活せず、運営用IDは維持されます。</p>'+plan.map(r=>'<article><strong>'+esc(r.memberId)+'</strong><p>'+esc(r.officialAddress||"未確保")+' / '+esc(labels[r.state]||"要確認")+'</p>'+(canMigrate&&r.state==="legacy-review"?'<form method="post" action="/admin/mail/migrate">'+hInput("member_id",r.memberId)+hInput("official",r.officialAddress)+confirmation+'<button>このアカウントを移行</button></form>':canLinkedMigrate&&r.state==="linked-review"&&r.officialAddress?'<form method="post" action="/admin/mail/migrate">'+hInput("operation","linked")+hInput("member_id",r.memberId)+hInput("official",r.officialAddress)+confirmation+'<button>統合アカウントを個別移行</button></form>':"")+'</article>').join("")+(canMigrate&&eligible.length?'<h3>一括移行（最大20件）</h3><form method="post" action="/admin/mail/migrate">'+hInput("operation","batch")+eligible.slice(0,20).map(r=>'<label><input type="checkbox" name="members" value="'+esc(r.memberId)+'">'+esc(r.memberId)+' / '+esc(r.officialAddress)+'</label>').join("")+confirmation+'<button>選択したアカウントを移行</button></form>':"");
 }
 const sendEnabled=env.POPPOO_MAIL_SEND_ENABLED==="true",senderReady=typeof env.POPPOO_MAIL_SENDER?.send==="function";
 const deliveryHtml='<h2>MAIL DELIVERY TEST</h2><p>送信機能：'+(sendEnabled?"有効":"無効")+' / 送信バインディング：'+(senderReady?"正常":"未設定")+'</p><p>送信元：noreply@poppoo.jp / 宛先：操作する管理者本人の登録済み外部アドレス。1日3回、60秒間隔、全体送信枠に合算。</p>'+(sendEnabled&&senderReady&&productionReady(env)?'<form method="post" action="/admin/mail/test"><label><input type="checkbox" name="confirm" value="yes" required>本人宛てにテストメールを送信します。</label><label>現在のパスワード<input type="password" name="current" autocomplete="current-password" maxlength="1024" required></label><button>テストメールを送信</button></form>':"");
 const common=inspectCommonMail(rules);
 const commonLabels={"unverified":"未照合","unconfigured":"未設定","forward-configured":"転送ルールあり（受信未検証）","disabled":"停止中","duplicate":"重複","review":"要確認"};
 const commonCards=["公式窓口","運営・部署","技術・管理"].map(group=>'<h3>'+esc(group)+'</h3>'+common.filter(r=>r.group===group).map(r=>'<article><strong>'+esc(r.address)+'</strong><p>'+esc(r.label)+' / '+(r.initial?"初期整備候補":"予約済み・必要時整備")+'</p><p>'+esc(commonLabels[r.state])+'</p>'+assignmentForm(r)+commonControls(r)+'</article>').join("")).join("");
 const items=report||rows.map(r=>({memberId:r.member_id,address:r.address,reservation:r.reservation_state,account:r.account_status||"unissued",route:r.route_state||"unconfigured",request:r.request_state||"none",issue:"unverified"}));
 const labels={none:"正常（照合時点）",unverified:"未照合",duplicate:"重複",untracked:"未管理ルール",drift:"設定不一致","operation-review":"操作結果の確認が必要","registry-review":"登録情報の確認が必要","stop-required":"転送停止が必要"};
 const card=items.map(r=>'<article><h3>'+esc(r.memberId)+'</h3><p>'+esc(r.address)+'</p><p>確保：'+esc(r.reservation)+' / アカウント：'+esc(r.account)+' / 転送：'+esc(r.route)+' / 申請：'+esc(r.request)+'</p><p>診断：'+esc(labels[r.issue]||"要確認")+'</p>'+(r.route==="stop_review"&&env.POPPOO_MAIL_RECOVERY_ENABLED==="true"?'<form method="post" action="/admin/mail/reconcile">'+hInput("member_id",r.memberId)+'<label><input type="checkbox" name="confirm" value="yes" required>停止済み設定の照合結果をDBに反映する</label><button>停止結果を照合</button></form>':"")+'</article>').join("");
 return page("admin",message,status,adminBack+'<div class="portal-hero"><small>MAIL MANAGEMENT</small><h2>公式メール管理</h2><p>メール設定診断・停止結果の照合です。外部ルールの再発行は行いません。個人の転送先や認証コードは表示しません。</p></div><p>登録件数：'+items.length+' / 外部照合：'+(report?"取得成功":"未実施・取得不可")+'</p><p>Catch-all：'+esc(catchAllStatus)+'</p><h2>メンバーメール</h2>'+card+'<h2>共通窓口メール（29件）</h2><p>初期整備候補は12件。担当者案の保存は転送設定の有効化ではありません。</p>'+commonCards+migrationCards+diagHtml+await adminMailPilotDiagnostic(env)+deliveryHtml+'<p><a href="/admin/mail">再確認</a></p>');
}
async function handleRequest(request,env){
 const url=new URL(request.url),path=url.pathname,db=env.DB;
 let step="request";
 try{
 if(path==="/public/streaming"){
  const api=await import("./streaming-public-api.mjs");
  return api.streamingPublicResponse(request,{enabled:env.PORTAL_MAINTENANCE!=="true"&&recurringScheduleEnabled(env)&&env.POPPOO_STREAMING_PUBLIC_ENABLED==="true",load:async()=>{
   const datasets=await api.loadStreamingDatasets(async()=>{
    const head=await gitHead(env),[s,t]=await Promise.all([githubDataset(env,"schedule",head.sha),githubDataset(env,"talents",head.sha)]);
    return {schedules:s.data,talents:t.data};
   });
   return api.readPublicStreaming(env.DB,{...datasets,now:Date.now(),watchEnabled:env.POPPOO_STREAMING_SESSION_ENABLED==="true"&&env.POPPOO_STREAMING_WATCH_ENABLED==="true",sessionEnabled:env.POPPOO_STREAMING_SESSION_ENABLED==="true"});
  }});
 }
 if(path==="/cms/events"||path.startsWith("/cms/events/"))return await cmsEventAPI(request,env,url);
 if(request.method==="GET"&&path==="/admin/events/connect")return await cmsConnectPage(request,env,url);
 if(request.method==="GET"&&path==="/health"){
 const state=await portalHealth(env);
 return json(state,state.schemaReady?200:503);
 }
 if(env.PORTAL_MAINTENANCE==="true"&&!(request.method==="GET"&&["/","/admin","/admin/accounts","/admin/reviews","/admin/operations","/admin/audit","/admin/diagnostics","/admin/system-monitor","/admin/recovery-center","/admin/incidents","/admin/config-history","/account","/admin/events","/admin/projects/recovery","/admin/news-reservations"].includes(path))&&!(request.method==="POST"&&["/login","/logout","/admin/incidents","/admin/config-history","/admin/reconcile","/admin/collab-reconcile","/admin/events/reconcile","/admin/events/master-reconcile","/admin/events/master-recover","/admin/projects/recovery","/admin/news-reservations"].includes(path)))return json({error:"Maintenance mode"},503);
 // Server-side onboarding gate, not just a hidden navigation link.
 // Enable only after verification and routing activation are available.
 if(request.method==="GET"&&path==="/account/mail"&&!mailSetupEnabled(env))return await memberMailSetupPage(env,await readMailSession(db,cookie(request)));
 if(mailSetupEnabled(env)){
  const session=await readSession(db,cookie(request));
  if(path==="/account/mail"&&request.method==="GET")return await memberMailSetupPage(env,session);
  if(session?.role==="member"){
   const {memberMailSetupState}=await import("./mail-registry.mjs"),state=await memberMailSetupState(db,session);
   const allowed=(request.method==="POST"&&["/account/mail","/logout","/account/password"].includes(path))||(request.method==="GET"&&path==="/account");
   if(state&&!state.ready&&!allowed)return request.method==="GET"?redirect("/account/mail"):json({error:"Mail setup required"},403);
  }
 }
 if(request.method==="GET"&&["/media-center","/admin/media-center"].includes(path)){
 const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");
 if(!mediaIntakeEnabled(env)||session?.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 const mod=await import("./media-center.mjs");
 return await mod.mediaCenterPage(env,session,url,{page,json,esc,back:admin?adminBack:memberBack,publication:mediaPublicationEnabled(env),badges:badgeImagesEnabled(env),assets:creativeAssetsEnabled(env),readSession:()=>readSession(db,cookie(request))});
 }
 if(request.method==="GET"&&path==="/media/compress.js"){
 const session=await readSession(db,cookie(request));
 if(!session||!["member","admin"].includes(session.role)||session.role==="member"&&!memberModeEnabled(env))return json({error:"Forbidden"},403);
 return (await import("./media-compression.mjs")).mediaCompressionResponse(imageMime);
 }
 if(mediaIntakePaths.has(path)){step="media-intake";return await mediaIntakeRoute(request,env,url);}
 if(request.method==="GET"&&path==="/admin/media-migration/cutover")return await mediaCutoverPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/media-migration/recovery")return await legacyRecoveryPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/media-migration")return await legacyMediaPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&cmsMediaPortalPaths.has(path))return await cmsMediaPortalGet(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&["/events","/admin/events","/events/image","/admin/events/image","/admin/events/master-image"].includes(path)){const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");if(!session||session.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);return path==="/admin/events/master-image"?await previewMasterImage(env,session,url):path.endsWith("/image")?await eventImage(env,session,admin,url):await eventsPage(env,session,admin,url);}
 if(request.method==="GET"&&["/admin/organization/hierarchy","/staff/organization/hierarchy"].includes(path))return await hierarchyPage(env,await readSession(db,cookie(request)),path.startsWith("/admin/"));
 if(request.method==="GET"&&path==="/admin/recurring")return await recurringOperationsPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/management/handover")return await handoverPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&["/search","/admin/search","/staff/search","/manager/search"].includes(path)){
 const mode=path.startsWith("/admin/")?"admin":path.startsWith("/staff/")?"staff":path.startsWith("/manager/")?"manager":"member";
 return await unifiedSearchPage(env,request,await readSession(db,cookie(request)),url,mode);
 }
 if(request.method==="GET"&&["/action-center","/admin/action-center","/staff/action-center","/manager/action-center","/admin/approval-center","/staff/approval-center"].includes(path)){
 const mode=path.startsWith("/admin/")?"admin":path.startsWith("/staff/")?"staff":path.startsWith("/manager/")?"manager":"member";
 return await businessNavigationPage(env,request,await readSession(db,cookie(request)),url,mode,path.endsWith("/approval-center"));
 }
 if(request.method==="GET"&&["/achievements/image","/admin/achievements/image"].includes(path))return await readBadgeImage(env,await readSession(db,cookie(request)),url,path.startsWith("/admin/"));
 if(request.method==="GET"&&["/achievements","/admin/achievements"].includes(path))return await achievementBadgesPage(env,await readSession(db,cookie(request)),url,path.startsWith("/admin/"));
 if(request.method==="GET"&&["/member-voice","/admin/member-voice"].includes(path))return await memberVoicePage(env,await readSession(db,cookie(request)),url,path.startsWith("/admin/"));
 if(request.method==="GET"&&["/member-support/resources/image","/admin/member-support/resources/image"].includes(path))return await readResourceImage(env,await readSession(db,cookie(request)),url,path.startsWith("/admin/"));
 if(request.method==="GET"&&["/member-support/resources","/admin/member-support/resources"].includes(path)){
 const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");
 if(!memberSupportEnabled(env)||session?.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 return await supportResourcesPage(env,url,admin);
 }
 if(request.method==="GET"&&["/member-support/requests","/admin/member-support/requests"].includes(path)){
 const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");
 if(!memberSupportEnabled(env)||session?.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 return await supportRequestsPage(env,session,url,admin);
 }
 if(request.method==="GET"&&["/member-support","/member-support/goals"].includes(path)){
 const session=await readSession(db,cookie(request));
 if(!memberSupportEnabled(env)||session?.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 return path.endsWith("/goals")?await memberGoalsPage(env,session,url.searchParams):await memberSupportPage(env,session);
 }
 if(request.method==="GET"&&path==="/communication-center"){
 const session=await readSession(db,cookie(request));
 if(!communicationCenterEnabled(env)||session?.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 return await communicationCenterPage(env,session,url.searchParams);
 }
 if(request.method==="GET"&&path==="/account/discord"){
 const session=await readSession(db,cookie(request));
 if(!personalDiscordConfigured(env)||!session||session.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 return await memberDiscordPage(env,session);
 }
 if(request.method==="GET"&&path==="/account"){const session=await readMailSession(db,cookie(request));if(!session)return redirect("/");if(session.role!=="admin"&&(!memberModeEnabled(env)||env.PORTAL_MAINTENANCE==="true"))return json({error:"Forbidden"},403);return await accountPage(env,session);}
 if(request.method==="GET"&&["/messages","/admin/messages","/admin/activity-report","/messages/updates","/admin/messages/updates","/admin/tasks","/admin/dossier"].includes(path)){
 const session=await readSession(db,cookie(request));const admin=path.startsWith("/admin/");if(!session||session.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 return path==="/admin/activity-report"?await activityReport(env,url):path==="/admin/tasks"?await tasksPage(env,url):path==="/admin/dossier"?await memberDossier(env,url):path.endsWith("/updates")?await messageUpdates(env,session,url):await messagesPage(env,session,url);
 }
 if(request.method==="GET"&&path==="/admin/notifications"){const session=await readSession(db,cookie(request));if(session?.role!=="admin")return json({error:"Forbidden"},403);return await notificationPage(env);}
 if(request.method==="GET"&&path==="/admin/audit"){const session=await readSession(db,cookie(request));if(session?.role!=="admin")return json({error:"Forbidden"},403);return await auditPage(db,new URL(request.url).searchParams,session);}
 if(request.method==="GET"&&path==="/setup"){
  if(!env.BOOTSTRAP_SECRET||await db.prepare("SELECT id FROM accounts WHERE role='admin' LIMIT 1").first())return json({error:"Setup unavailable"},404);
  return page("setup");
 }
 if(request.method==="GET"&&path==="/portals"){
  const session=await readSession(db,cookie(request));if(!session)return redirect("/");if(session.role!=="admin"&&(session.role!=="member"||!memberModeEnabled(env)))return json({error:"Forbidden"},403);
  return await mxPortalsPage(env,session,url.searchParams.get("view")==="switcher");
 }
 if(request.method==="GET"&&["/member/activity","/member/contact","/member/profile","/member/more","/member/requests"].includes(path)){
  const session=await readSession(db,cookie(request));if(!session)return redirect("/");
  if(session.role!=="member"||!memberModeEnabled(env)||env.PORTAL_MAINTENANCE==="true")return json({error:"Forbidden"},403);
  return path==="/member/requests"?await mxRequestsPage(env,session):await mxMemberHub(env,session,path.split("/")[2]);
 }
 if(request.method==="GET"&&path==="/"){const session=await readSession(db,cookie(request));return session?.role==="admin"?redirect("/admin"):session&&session.role==="member"&&memberModeEnabled(env)&&env.PORTAL_MAINTENANCE!=="true"?await memberDashboard(env,session):page("login","",200,mailAccountRecoveryReady(env)?'<p><a href="/account/recovery">パスワードをお忘れの方</a></p>':"");}
 if(request.method==="GET"&&path==="/account/recovery")return mailAccountRecoveryReady(env)?mailAccountRecoveryPage():json({error:"Not found"},404);
 if(request.method==="GET"&&["/collab-board","/admin/collab-board"].includes(path)){
 const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");
 if(!collabBoardEnabled(env)||!session||session.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 return await collabBoardPage(env,session,admin,url.searchParams);
 }
 if(request.method==="GET"&&["/surveys","/admin/surveys","/admin/surveys/csv"].includes(path)){
 const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");
 if(!surveyEnabled(env)||!session||session.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 return path==="/admin/surveys/csv"?await surveyCsv(db,new URL(request.url).searchParams.get("id")):await surveyPage(env,session,admin,url.searchParams);
 }
 if(request.method==="GET"&&["/member-support/goals/export","/member-support/plan/export","/events/export"].includes(path))return await exportMemberRecords(env,await readSession(db,cookie(request)),path==="/events/export"?"events":path.includes("/goals/")?"goals":"plans");
 if(request.method==="GET"&&path==="/activity/export")return await exportMemberActivity(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&["/activity","/notices","/applications"].includes(path)){
 const session=await readSession(db,cookie(request));if(!session)return redirect("/");if(session.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 return path==="/activity"?await activityPage(env,session):path==="/notices"?await noticesPage(db,session,communicationEnabled(env),url.searchParams):await applicationsPage(db,session,url.searchParams);
 }
 if(request.method==="GET"&&path==="/admin/github-diagnostic"){
 step="github-diagnostic";
 const session=await readSession(db,cookie(request));if(session?.role!=="admin")return json({error:"Forbidden"},403);
 return await githubConnectionDiagnostic(env);
 }
 if(request.method==="GET"&&["/admin/reviews","/admin/review-image"].includes(path)){
 const session=await readSession(db,cookie(request));if(session?.role!=="admin")return json({error:"Forbidden"},403);
 step=path==="/admin/reviews"?"review-read":"review-image";
 return path==="/admin/reviews"?await reviewPage(env):await adminReviewImage(db,url.searchParams.get("id"));
 }
 if(request.method==="GET"&&path==="/admin/operations"){const session=await readSession(db,cookie(request));if(session?.role!=="admin")return json({error:"Forbidden"},403);return await operationsPage(env);}
 if(request.method==="GET"&&path==="/schedule/recurring"){const session=await readSession(db,cookie(request));if(!session)return redirect("/");step="schedule-read";return await recurringSchedulePage(env,session,null,url.searchParams.get("saved")==="1");}
 if(request.method==="GET"&&path==="/schedule"){const session=await readSession(db,cookie(request));if(!session)return redirect("/");if(session.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);step="schedule-read";return await schedulePage(env,session,false,url.searchParams);}
 if(request.method==="GET"&&["/profile/preview","/admin/review-preview"].includes(path))return await profileRequestPreview(env,request,await readSession(db,cookie(request)),url,path.startsWith("/admin/"));
 if(request.method==="GET"&&path==="/profile"){const session=await readSession(db,cookie(request));if(!session)return redirect("/");if(session.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);return await profilePage(env,session);}
 if(request.method==="GET"&&(path==="/avatars"||path==="/avatars/image")){
 const session=await readSession(db,cookie(request));if(!session)return redirect("/");if(session.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 return path==="/avatars"?await avatarPage(env,session):await privateAvatar(db,session,url.searchParams.get("slot"),url.searchParams.get("v"));
 }
 if(request.method==="GET"&&path==="/activate"){if(!memberModeEnabled(env))return json({error:"Activation disabled"},404);return activationPage();}
 if(request.method==="GET"&&path==="/admin/account-delete"){const session=await readSession(db,cookie(request));return accountDeletePage(env,session,url.searchParams.get("id"),request);}
 if(request.method==="GET"&&path==="/management/archive")return managementArchivePage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/management/contact")return managementContactPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/management/followups")return await managementFollowupsPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/manager/detail")return managementDetailPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/management/goals")return managementGoalsPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/manager")return managerCenterPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&["/member/calendar","/admin/calendar","/manager/calendar","/staff/calendar"].includes(path))return await portalCalendar(env,request,url,path.split("/")[1]);
 if(request.method==="GET"&&path==="/account/card")return await memberCardPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&["/member-support/plan","/manager/plan"].includes(path))return await monthlyPlanPage(env,await readSession(db,cookie(request)),url,path.startsWith("/manager/"));
 if(request.method==="GET"&&path==="/member-support/reflections")return await memberReflectionPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/activity/summary")return await memberActivitySummary(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/staff/updates")return await departmentUpdatesPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path===newsReservationPath)return await scheduledNewsPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/projects/recovery")return await projectRecoveryPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&["/projects","/admin/projects"].includes(path))return await officialProjectsPage(env,await readSession(db,cookie(request)),url,path.startsWith("/admin/"));
 if(request.method==="GET"&&["/staff/notices","/admin/staff-notices"].includes(path))return await staffNoticePage(env,await readSession(db,cookie(request)),url,path.startsWith("/admin/"));
 if(request.method==="GET"&&path==="/staff/support-desk")return await staffSupportDesk(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/staff/resources")return await staffResourcesPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/staff/requests")return await staffRequestsPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/staff/meetings")return await staffMeetingsPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/staff/partners")return await partnershipCenterPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/staff/work")return await departmentWorkPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/my-managers")return myManagersPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/management/history")return managementHistoryPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&["/staff/permissions","/admin/permissions"].includes(path))return permissionDiagnosisPage(env,request,await readSession(db,cookie(request)),url,path.startsWith("/admin/"));
 if(request.method==="GET"&&path.startsWith("/staff/hub/")){const key=path.slice("/staff/hub/".length);if(!Object.hasOwn(OX_STAFF_HUBS,key))return json({error:"Not found"},404);return await oxStaffHub(env,await readSession(db,cookie(request)),key);}
 if(request.method==="GET"&&["/staff","/staff/organization"].includes(path))return staffPortalPage(env,await readSession(db,cookie(request)),path.endsWith("/organization"));
 if(request.method==="GET"&&path==="/account/integration")return accountIntegrationPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/account-links")return accountLinkAdminPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/organization")return organizationAdminPage(env,await readSession(db,cookie(request)),new URL(request.url).searchParams);
 if(request.method==="GET"&&["/lifecycle/detail","/admin/lifecycle/detail"].includes(path))return await lifecycleDetail(env,await readSession(db,cookie(request)),url,path.startsWith("/admin/"));
 if(request.method==="GET"&&["/lifecycle","/admin/lifecycle"].includes(path))return await lifecyclePage(env,await readSession(db,cookie(request)),url,path.startsWith("/admin/"));
 if(request.method==="GET"&&path==="/admin/inactive-governance")return await inactiveGovernancePage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/admin/retention")return await retentionPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/config-history")return await configHistoryPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/incidents")return await incidentCenterPage(env,await readSession(db,cookie(request)),url);
 if(request.method==="GET"&&path==="/admin/recovery-center")return await adminRecoveryCenter(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/mail")return await adminMailManagementPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/system-monitor")return await adminSystemMonitor(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/diagnostics")return adminDiagnosticsPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/management")return managementAdminPage(env,await readSession(db,cookie(request)));
 if(request.method==="GET"&&path==="/admin/administrators"){const session=await readSession(db,cookie(request));return administratorsPage(env,session);}
 if(request.method==="GET"&&path.startsWith("/admin/hub/")){const key=path.slice("/admin/hub/".length);if(!Object.hasOwn(OX_ADMIN_HUBS,key))return json({error:"Not found"},404);const session=await readSession(db,cookie(request));if(!session)return redirect("/");if(session.role!=="admin")return json({error:"Forbidden"},403);return await oxAdminHub(env,session,key);}
 if(request.method==="GET"&&(path==="/admin"||path==="/admin/accounts")){const session=await readSession(db,cookie(request));if(!session)return redirect("/");if(session.role!=="admin")return json({error:"Forbidden"},403);return path==="/admin"?await adminOverview(env,session):await adminPage(db,"",200,memberModeEnabled(env),"",productionReady(env)&&await systemAdmin(db,session),env.POPPOO_MAIL_LOGIN_ENABLED==="true"); }
 if(request.method!=="POST"||!["/lifecycle/detail","/admin/lifecycle/detail","/setup","/login","/logout","/account/recovery","/account/mail","/admin/mail/test","/admin/mail/reconcile","/admin/mail/common","/admin/mail/migrate","/admin/accounts","/admin/suspend","/admin/invite","/admin/account-delete","/admin/administrators","/admin/account-links","/admin/account-links/recovery","/staff/work","/staff/work/note","/staff/meetings","/staff/requests","/staff/resources","/staff/notices","/admin/staff-notices","/projects","/admin/projects","/admin/projects/recovery","/admin/news-reservations","/member-support/reflections","/account/link","/account/switch","/admin/organization","/admin/management","/management/contact","/management/meeting-outcome","/management/followups","/management/goals","/activate","/profile/save","/profile/withdraw","/avatars/upload","/avatars/withdraw","/schedule/save","/schedule/delete","/schedule/collab","/schedule/recurring/save","/schedule/recurring/exception","/schedule/recurring/occurrence","/schedule/live/start","/schedule/live/end","/schedule/live/extend","/schedule/live/adhoc","/schedule/live/url","/activity/save","/activity/delete","/activity/publish","/notices/read","/notices/target-read","/collab-board/create","/collab-board/edit","/collab-board/join","/collab-board/withdraw","/collab-board/review","/collab-board/state","/admin/collab-board/state","/surveys/answer","/admin/surveys/create","/admin/surveys/state","/admin/surveys/edit","/admin/surveys/delete","/applications/submit","/applications/withdraw","/admin/notice-create","/admin/notice-toggle","/admin/notice-metadata","/admin/notice-target-save","/admin/notice-delete","/admin/application-review","/admin/collab-publish","/admin/collab-reconcile","/admin/review","/admin/review-bulk","/admin/reconcile","/account/password","/account/discord/save","/account/discord/delete","/account/discord/test","/communication-center/read","/member-support/goals/save","/member-support/goals/state","/member-support/goals/event","/member-support/requests/create","/member-support/requests/reply","/member-support/requests/state","/admin/member-support/requests/reply","/admin/member-support/requests/state","/admin/member-support/requests/route","/admin/member-support/delegate","/staff/support-desk","/staff/partners","/member-voice","/admin/member-voice","/achievements","/admin/achievements","/admin/achievements/image-save","/admin/incidents","/admin/retention","/admin/config-history","/management/handover","/admin/recurring","/admin/organization/hierarchy","/member-support/plan","/admin/member-support/resources/save","/admin/member-support/resources/state","/admin/member-support/resources/image-save","/admin/cms-media/upload","/admin/cms-media/publish","/admin/cms-media/reconcile","/admin/cms-media/recover","/admin/cms-media/cleanup","/admin/media-migration/stage","/admin/media-migration/finalize","/admin/media-migration/stage-event","/admin/media-migration/finalize-event","/admin/media-migration/stage-profile","/admin/media-migration/finalize-profile","/admin/media-migration/recovery","/admin/member-support/assign","/admin/reset-account","/admin/member-email","/admin/notification-retry","/messages/send","/messages/read","/admin/messages/send","/admin/messages/read","/messages/read-all","/admin/messages/read-all","/admin/tasks/save","/events/save","/events/withdraw","/admin/events/master-create","/admin/events/master-link","/admin/events/master-edit","/admin/events/master-merge","/admin/events/master-reconcile","/admin/events/master-recover","/admin/events/media-cleanup","/admin/events/master-image-save","/admin/events/connect","/admin/events/bulk-add","/admin/events/add","/admin/events/edit","/admin/events/publish","/admin/events/return","/admin/events/remove","/admin/events/reconcile"].includes(path))return json({error:"Not found"},404);
 const origin=request.headers.get("Origin");
 if(origin!==url.origin||["cross-site","same-site"].includes(request.headers.get("Sec-Fetch-Site")))return json({error:"Cross-origin request rejected"},403);

 const ip=request.headers.get("CF-Connecting-IP")||"unknown";
 if(["/login","/activate","/setup","/account/password","/account/recovery"].includes(path)&&!await limit(db,"auth-ip:"+ip,AUTH_IP_LIMIT))return page(path==="/setup"?"setup":"login","試行回数の上限です。15分後にお試しください。",429);
 if(!["/login","/activate","/setup","/account/password","/logout"].includes(path)&&!await limit(db,"mutation-ip:"+ip,120))return json({error:"Too many requests"},429);
 const upload=path==="/avatars/upload"||["/events/save","/admin/events/add","/admin/events/edit","/admin/events/master-image-save","/admin/achievements/image-save","/admin/member-support/resources/image-save","/admin/cms-media/upload"].includes(path)&&(request.headers.get("Content-Type")||"").startsWith("multipart/form-data;"),contentType=request.headers.get("Content-Type")||"";
 if(upload?!contentType.startsWith("multipart/form-data;"):!contentType.startsWith("application/x-www-form-urlencoded"))return json({error:"Invalid request"},400);
 if(upload){const session=await readSession(db,cookie(request));if(["/admin/member-support/resources/image-save","/admin/cms-media/upload"].includes(path)?(session?.role!=="admin"||!mediaIntakeEnabled(env)):(path.startsWith("/admin/events/")||path==="/admin/achievements/image-save")?(session?.role!=="admin"||!productionReady(env)):(session?.role!=="member"||!memberModeEnabled(env)))return json({error:"Forbidden"},403);}
 const reader=request.body?.getReader();let size=0;const chunks=[];if(reader){while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>(upload?(["/admin/member-support/resources/image-save","/admin/cms-media/upload"].includes(path)?5308416:540672):path==="/profile/save"?131072:32768)){await reader.cancel();return json({error:"Request too large"},413);}chunks.push(value);}}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 const form=upload?await new Request(request.url,{method:"POST",headers:{"Content-Type":contentType},body:bytes}).formData():new URLSearchParams(new TextDecoder().decode(bytes)),email=typeof form.get("email")==="string"?form.get("email").trim().toLowerCase():"",password=typeof form.get("password")==="string"?form.get("password"):"";
 const csrfCookie=csrfCookieValue(request),submitted=form.get("csrf");
 if(!csrfCookie||typeof submitted!=="string"||!/^[a-f0-9]{64}$/.test(submitted)||!await equalSecret(submitted,csrfCookie))return page("csrf","安全確認の有効期限切れ、または画面とCookieの不一致により操作を中断しました。送信内容は保存されていません。",403,'<p><a href="/">ポータルを開き直す</a></p><p>入力し直してから再送信してください。</p>');
 if(path==="/account/recovery"){
  if(!mailAccountRecoveryReady(env))return json({error:"Not found"},404);
  const action=form.get("action");
  const {sendAccountRecoveryMail,redeemMailAccountRecovery}=await import("./mail-account-recovery.mjs");
  if(action==="send"){
   if(validEmail(email)&&await limit(db,"mail-recovery-email:"+email,5)){
    try{await sendAccountRecoveryMail(env,email);}catch{}
   }
   return mailAccountRecoveryPage("対象のアカウントで送信可能な場合、本人確認済みの転送先へコードを送信します。");
  }
  if(action==="redeem"){
   if(!passwordValid(password)||password!==form.get("confirm"))return mailAccountRecoveryPage("入力内容を確認してください。",400);
   try{if(await redeemMailAccountRecovery(env,(form.get("token")||"").trim(),password,hashPassword))return page("login","パスワードを再設定しました。新しいパスワードでログインしてください。");}catch{}
   return mailAccountRecoveryPage("コードが無効または期限切れです。",400);
  }
  return json({error:"Invalid action"},400);
 }
 if(path==="/account/mail")return await memberMailSetupSubmit(env,await readMailSession(db,cookie(request)),form);
 if(["/lifecycle/detail","/admin/lifecycle/detail"].includes(path))return await saveLifecycleDetail(env,await readSession(db,cookie(request)),request,form,path.startsWith("/admin/"));
 if(path==="/management/goals")return mutateManagementGoals(env,await readSession(db,cookie(request)),form);
 if(path==="/management/followups")return await saveManagementFollowup(env,await readSession(db,cookie(request)),request,form);
 if(path==="/management/meeting-outcome")return await saveManagementMeetingOutcome(env,await readSession(db,cookie(request)),request,form);
 if(path==="/management/contact")return mutateManagementContact(env,await readSession(db,cookie(request)),request,form);
 if(path==="/account/link")return activateAccountLink(env,await readSession(db,cookie(request)),request,form);
 if(path==="/account/switch")return switchAccountContext(env,await readSession(db,cookie(request)),request,form);
 if(path==="/admin/account-links/recovery")return await issueAccountRecovery(env,await readSession(db,cookie(request)),request,form);
 if(path==="/admin/account-links")return mutateAccountLinkRequest(env,await readSession(db,cookie(request)),form);
 if(path==="/member-support/plan")return await saveMonthlyPlan(env,await readSession(db,cookie(request)),request,form);
 if(path==="/member-support/reflections")return await saveMemberReflection(env,await readSession(db,cookie(request)),request,form);
 if(path===newsReservationPath)return await mutateScheduledNews(env,await readSession(db,cookie(request)),request,form);
 if(path==="/admin/projects/recovery")return await recoverProjectPublication(env,await readSession(db,cookie(request)),request,form);
 if(path==="/projects"||path==="/admin/projects")return await saveOfficialProject(env,await readSession(db,cookie(request)),request,form,path.startsWith("/admin/"));
 if(path==="/staff/notices"||path==="/admin/staff-notices")return await saveStaffNotice(env,await readSession(db,cookie(request)),request,form,path.startsWith("/admin/"));
 if(path==="/admin/organization/hierarchy")return await saveHierarchy(env,await readSession(db,cookie(request)),request,form);
 if(path==="/admin/recurring")return await saveRecurringOperations(env,await readSession(db,cookie(request)),request,form);
 if(path==="/management/handover")return await saveHandover(env,await readSession(db,cookie(request)),request,form);
 if(path==="/admin/retention")return await saveRetentionPolicy(env,await readSession(db,cookie(request)),request,form);
 if(path==="/admin/config-history")return await saveConfigHistory(env,await readSession(db,cookie(request)),request,form);
 if(path==="/admin/incidents")return await saveIncident(env,await readSession(db,cookie(request)),request,form);
 if(path==="/admin/achievements/image-save")return await saveBadgeImage(env,await readSession(db,cookie(request)),request,form);
 if(path==="/achievements"||path==="/admin/achievements")return await saveAchievementBadge(env,await readSession(db,cookie(request)),request,form,path.startsWith("/admin/"));
 if(path==="/member-voice"||path==="/admin/member-voice")return await saveMemberVoice(env,await readSession(db,cookie(request)),request,form,path.startsWith("/admin/"));
 if(path==="/admin/member-support/delegate")return await saveSupportDelegation(env,await readSession(db,cookie(request)),request,form);
 if(path==="/staff/support-desk")return await replyStaffSupport(env,await readSession(db,cookie(request)),request,form);
 if(path==="/staff/resources")return await saveStaffResource(env,await readSession(db,cookie(request)),request,form);
 if(path==="/staff/requests")return await saveStaffRequest(env,await readSession(db,cookie(request)),request,form);
 if(path==="/staff/meetings")return await saveStaffMeeting(env,await readSession(db,cookie(request)),request,form);
 if(path==="/staff/partners")return await savePartnershipCenter(env,await readSession(db,cookie(request)),request,form);
 if(path==="/staff/work"||path==="/staff/work/note")return await saveDepartmentWork(env,await readSession(db,cookie(request)),request,form,path==="/staff/work/note");
 if(path==="/admin/organization")return await mutateOrganization(env,await readSession(db,cookie(request)),form,request);
 if(path==="/admin/management")return await mutateManagement(env,await readSession(db,cookie(request)),form,request);
 if(["/messages/send","/messages/read","/admin/messages/send","/admin/messages/read","/messages/read-all","/admin/messages/read-all"].includes(path)){
 const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");if(!session||session.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 step="message-mutation";return await mutateMessages(env,session,form,path);
 }
 if(path.startsWith("/events/")||path.startsWith("/admin/events/")){const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");if(!session||session.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);if(admin&&["/admin/events/master-create","/admin/events/master-link"].includes(path))return await createEventMaster(env,session,form,path.endsWith("master-link"));if(admin&&path==="/admin/events/master-reconcile")return await reconcileMasterJob(env,session,form);if(admin&&path==="/admin/events/master-recover")return await recoverMasterJob(env,session,form);if(admin&&path==="/admin/events/media-cleanup"){if(!mediaIntakeEnabled(env)||form.get("confirm")!=="yes")return json({error:"Media cleanup unavailable"},403);const mod=await import("./domain-media-cleanup.mjs");const result=form.get("storage")==="temporary"?await (await import("./event-temporary-cleanup.mjs")).cleanOneEventTemporaryMedia(db,env.MEDIA_KV,session.id):await mod.cleanOneDomainPrivateMedia(db,env.MEDIA_KV,session.id,"events");return page("adminEvents","",200,adminBack+'<p>イベント画像容量回収：'+esc(result.status)+'</p><p><a href="/admin/events">イベント管理へ戻る</a></p>');}if(admin&&path==="/admin/events/master-image-save")return await saveMasterImage(env,session,form);if(admin&&path==="/admin/events/connect")return await grantCmsEventSession(env,session,request,form);if(admin&&["/admin/events/master-edit","/admin/events/master-merge"].includes(path))return await mutateEventMaster(env,session,form,path);if(admin&&path==="/admin/events/bulk-add")return await bulkEventAdd(env,session,form);if(admin&&["/admin/events/add","/admin/events/edit"].includes(path))return await saveEvent(env,session,form,path,true);return admin?await eventPublish(env,session,form,path):await saveEvent(env,session,form,path);}
 if(path==="/logout"){await revokeSession(db,cookie(request));return redirect("/",clearSessionCookie());}
 if(path==="/admin/member-support/assign"){const session=await readSession(db,cookie(request));if(!memberSupportEnabled(env)||session?.role!=="admin")return json({error:"Forbidden"},403);return await mutateSupportAssignment(env,session,form);}
 if(["/admin/media-migration/stage","/admin/media-migration/finalize","/admin/media-migration/stage-event","/admin/media-migration/finalize-event","/admin/media-migration/stage-profile","/admin/media-migration/finalize-profile","/admin/media-migration/recovery"].includes(path))return await legacyMediaPost(env,await readSession(db,cookie(request)),request,form,path);
 if(cmsMediaPortalPaths.has(path))return await cmsMediaPortalPost(env,await readSession(db,cookie(request)),form,path);
 if(path==="/admin/member-support/resources/image-save")return await saveResourceImage(env,await readSession(db,cookie(request)),request,form);
 if(["/admin/member-support/resources/save","/admin/member-support/resources/state"].includes(path)){
 const session=await readSession(db,cookie(request));
 if(!memberSupportEnabled(env)||session?.role!=="admin")return json({error:"Forbidden"},403);
 return await mutateSupportResource(env,session,form,path);
 }
 if(path.startsWith("/member-support/requests/")||path.startsWith("/admin/member-support/requests/")){
 const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");
 if(!memberSupportEnabled(env)||session?.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 return await mutateSupportRequest(env,session,form,path,admin);
 }
 if(["/member-support/goals/save","/member-support/goals/state","/member-support/goals/event"].includes(path)){
 const session=await readSession(db,cookie(request));
 if(!memberSupportEnabled(env)||session?.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 return path.endsWith("/event")?await mutateGoalEvent(env,session,form):await mutateMemberGoal(env,session,form,path);
 }
 if(path==="/communication-center/read"){
 const session=await readSession(db,cookie(request));
 if(!communicationCenterEnabled(env)||session?.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 return await markCommunicationSeen(env,session,form);
 }
 if(["/account/discord/save","/account/discord/delete","/account/discord/test"].includes(path)){
 const session=await readSession(db,cookie(request));
 if(!session||session.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 return await mutateMemberDiscord(env,session,form,path);
 }
 if(path==="/account/password"){const session=await readSession(db,cookie(request));if(!session||(session.role!=="admin"&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);return await changePassword(env,session,form);}
 if(path.startsWith("/avatars/")){
 const session=await readSession(db,cookie(request));if(session?.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 if(path==="/avatars/upload"){step="avatar-upload";return await uploadAvatar(env,session,form);}
 const slot=form.get("slot"),id=form.get("id");if(!avatarSlot(slot)||typeof id!=="string")return json({error:"Invalid submission"},400);
 const result=await db.prepare("DELETE FROM avatar_requests WHERE account_id=? AND slot=? AND id=? AND NOT EXISTS(SELECT 1 FROM publication_jobs j WHERE j.request_id=avatar_requests.id AND j.state='processing') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') RETURNING 1 AS affected").bind(session.id,slot,id,session.id).all();
 if(!oneAffected(result))return json({error:"Submission unavailable"},409);
 return redirect("/avatars");
 }
 if(["/activity/save","/activity/delete","/activity/publish","/notices/read","/notices/target-read","/applications/submit","/applications/withdraw"].includes(path)){
 const session=await readSession(db,cookie(request));if(session?.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 if(path==="/activity/publish")return await submitActivityPublication(env,session,form);
 if(path.startsWith("/activity/"))return await mutateActivity(db,session,form,path);
 const id=form.get("id")||"";
 if(path==="/notices/target-read"){
 if(!communicationEnabled(env)||!safeId(id))return json({error:"Forbidden"},403);
 await db.prepare("INSERT OR IGNORE INTO targeted_notice_reads(notice_id) SELECT id FROM targeted_notices WHERE id=? AND recipient_id=? AND "+targetedVisibility+" AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active')").bind(id,session.id,session.id).run();
 return redirect("/notices");
 }
 if(path==="/notices/read"){
 if(!safeId(id))return json({error:"Invalid notice"},400);
 await db.prepare(communicationEnabled(env)?"INSERT OR IGNORE INTO notice_reads(notice_id,account_id) SELECT n.id,? FROM portal_notices n LEFT JOIN notice_metadata m ON m.notice_id=n.id WHERE n.id=? AND "+noticeVisibility+" AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='active' AND role='member')":"INSERT OR IGNORE INTO notice_reads(notice_id,account_id) SELECT id,? FROM portal_notices WHERE id=? AND published=1 AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='active' AND role='member')").bind(session.id,id,session.id).run();return redirect("/notices");
 }
 let result;
 if(path==="/applications/submit"){
 const kind=form.get("kind"),body=getText(form,"body",1000,true);if(!Object.hasOwn(applicationKinds,kind)||body===null||(body.startsWith(COLLAB_PREFIX.trimEnd())||body.startsWith(COLLAB_V2.trimEnd())))return json({error:"Invalid application"},400);
 result=await db.prepare("INSERT INTO member_applications(id,account_id,kind,body) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') AND (SELECT COUNT(*) FROM member_applications WHERE account_id=? AND status='pending')<10 RETURNING 1 AS affected").bind(crypto.randomUUID(),session.id,kind,body,session.id,session.id).all();
 }else{
 if(!safeId(id))return json({error:"Invalid application"},400);
 result=await db.prepare("UPDATE member_applications SET status='withdrawn',updated_at=CURRENT_TIMESTAMP WHERE id=? AND account_id=? AND status='pending' AND NOT EXISTS(SELECT 1 FROM collab_publication_jobs j WHERE j.request_id=member_applications.id AND j.state='processing') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') RETURNING 1 AS affected").bind(id,session.id,session.id).all();
 }
 if(!oneAffected(result))return json({error:"Application unavailable or limit reached"},409);return redirect("/applications#application-history");
 }
 if(path.startsWith("/schedule/")){
 const session=await readSession(db,cookie(request));if(session?.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 if(["/schedule/live/start","/schedule/live/end","/schedule/live/extend","/schedule/live/adhoc","/schedule/live/url"].includes(path)){step="streaming-session";return await mutateStreamingSession(env,session,form,path);}
 if(path==="/schedule/recurring/occurrence"){step="schedule-publication";return await mutateRecurringOccurrence(env,session,form);}
 if(path==="/schedule/recurring/exception"){step="schedule-publication";return await recurringSchedulePage(env,session,form,false,true);}
 if(path==="/schedule/recurring/save"){step="schedule-publication";return await recurringSchedulePage(env,session,form);}
 if(path==="/schedule/collab"){step="collab-request";return await submitCollab(env,session,form);}
 step="schedule-publication";return await mutateSchedule(env,session,form,path);
 }
 if(path.startsWith("/profile/")){
 const session=await readSession(db,cookie(request));if(session?.role!=="member"||!memberModeEnabled(env))return json({error:"Forbidden"},403);
 if(path==="/profile/save")return await saveProfile(env,session,form);
 const result=await db.prepare("UPDATE profile_requests SET status='withdrawn',updated_at=CURRENT_TIMESTAMP WHERE id=? AND account_id=? AND status IN ('draft','pending','returned') AND NOT EXISTS(SELECT 1 FROM publication_jobs j WHERE j.request_id=profile_requests.id AND j.state='processing') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') RETURNING 1 AS affected").bind(form.get("id")||"",session.id,session.id).all();
 if(!oneAffected(result))return json({error:"Request unavailable"},409);
 return redirect("/profile");
 }
 if(path==="/activate"){
  if(!memberModeEnabled(env)||!pepperReady(env)||!kdfConfigValid(env))return json({error:"Activation disabled"},404);
  const token=(form.get("token")||"").trim();if(!/^[a-f0-9]{64}$/.test(token)||!passwordValid(password)||encoder.encode(password).length>1024||password!==form.get("confirm"))return activationPage("入力内容を確認してください。",400);
  const tokenHash=await digest(token);
  const target=await db.prepare("SELECT a.id FROM activation_tokens t JOIN accounts a ON a.id=t.account_id WHERE t.token_hash=? AND t.used_at IS NULL AND t.expires_at>? AND (a.role='member' OR (a.role='admin' AND EXISTS(SELECT 1 FROM administrator_authority p WHERE p.account_id=a.id))) AND a.status='invited'").bind(tokenHash,now()).first();
  if(!target&&accountRecoveryEnabled(env)&&productionReady(env))return await redeemAccountRecovery(env,tokenHash,password);
  if(!target)return activationPage("招待コードが無効または期限切れです。",400);
  step="activation-password-hash";const hash=await hashPassword(password,env);
  const results=await db.batch([db.prepare("UPDATE accounts SET password_hash=?,status='active',updated_at=CURRENT_TIMESTAMP WHERE id=? AND (role='member' OR (role='admin' AND EXISTS(SELECT 1 FROM administrator_authority p WHERE p.account_id=accounts.id))) AND status='invited' AND EXISTS(SELECT 1 FROM activation_tokens WHERE token_hash=? AND account_id=accounts.id AND used_at IS NULL AND expires_at>?) RETURNING 1 AS affected").bind(hash,target.id,tokenHash,now()),db.prepare("UPDATE activation_tokens SET used_at=CURRENT_TIMESTAMP WHERE token_hash=? AND account_id=? AND used_at IS NULL AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='active')").bind(tokenHash,target.id,target.id)]);
  if(!oneAffected(results[0]))return activationPage("招待コードが無効または期限切れです。",400);
  return redirect("/");
 }
 if(path.startsWith("/collab-board/")||path==="/admin/collab-board/state"){
 const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");
 if(!session||session.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 return await mutateCollabBoard(env,session,form,path);
 }
 if(path==="/surveys/answer"||["/admin/surveys/create","/admin/surveys/state","/admin/surveys/edit","/admin/surveys/delete"].includes(path)){
 const session=await readSession(db,cookie(request)),admin=path.startsWith("/admin/");
 if(!session||session.role!==(admin?"admin":"member")||(!admin&&!memberModeEnabled(env)))return json({error:"Forbidden"},403);
 return await mutateSurvey(env,session,form,path);
 }
 if(path.startsWith("/admin/")){
 step="admin-session";
 const session=await readSession(db,cookie(request));if(session?.role!=="admin")return json({error:"Forbidden"},403);
 if(path==="/admin/account-delete")return await deleteStoppedAccount(env,session,form,request);
 if(path==="/admin/administrators")return await mutateAdministrators(env,session,form);
 if(path==="/admin/tasks/save")return await saveTask(env,session,form);
 if(path==="/admin/notification-retry")return await retryNotification(env,session,form);
 if(path==="/admin/mail/test"){
  if(!productionReady(env)||env.POPPOO_MAIL_MANAGEMENT_ENABLED!=="true"||env.POPPOO_MAIL_SEND_ENABLED!=="true"||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
  if(form.get("confirm")!=="yes"||!await limit(db,"mail-test-auth:"+session.id,5))return json({error:"Invalid or limited request"},400);
  const current=form.get("current"),actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(session.id).first();
  if(!actor||typeof current!=="string"||encoder.encode(current).length>1024||!await verifyPassword(current,actor.password_hash,env))return json({error:"Forbidden"},403);
  try{const {sendAdminMailTest}=await import("./mail-send.mjs");await sendAdminMailTest(env,session);return adminMailManagementPage(env,session,"送信APIが受理しました。受信箱をご確認ください。");}
  catch(e){return adminMailManagementPage(env,session,e?.message==="mail-test-limit"?"送信試行上限に達しました。":"試験送信を確認できません。受信箱と監査ログを確認し、連続再送を避けてください。",409);}
 }
 if(path==="/admin/mail/migrate"){
  if(!mailAccountRecoveryReady(env)||!publicationReady(env)||env.POPPOO_MAIL_MANAGEMENT_ENABLED!=="true"||env.POPPOO_MAIL_MIGRATION_ENABLED!=="true"||env.POPPOO_MAIL_MIGRATION_WRITE_ENABLED!=="true"||env.POPPOO_MAIL_LOGIN_ENABLED!=="true"||env.POPPOO_MAIL_LEGACY_LOGIN_ENABLED!=="true"||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
  if(form.get("confirm")!=="yes"||form.get("receipt_confirmed")!=="yes"||!await limit(db,"mail-migration:"+session.id,5))return json({error:"Invalid or limited request"},400);
  const current=form.get("current"),actor=await db.prepare("SELECT password_hash FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(session.id).first();
  if(!actor||typeof current!=="string"||!await verifyPassword(current,actor.password_hash,env))return json({error:"Forbidden"},403);
  const batch=form.get("operation")==="batch",linked=form.get("operation")==="linked",ids=batch?form.getAll("members"):[form.get("member_id")];
  if(linked&&(!accountLinkAuthEnabled(env)||env.POPPOO_MAIL_LINKED_LOGIN_ENABLED!=="true"))return json({error:"Forbidden"},403);
  if(!ids.length||ids.length>20||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=="string"||! /^[A-Za-z0-9_-]{1,64}$/.test(id)))return json({error:"Invalid members"},400);
  const {migrateExistingMemberLogin,migrateLinkedMemberLogin,planExistingMailMigration,verifyMigrationDelivery}=await import("./mail-migration.mjs"),plan=await planExistingMailMigration(db);
  if(ids.some(id=>!plan.some(r=>r.memberId===id&&r.state===(linked?"linked-review":"legacy-review")&&(batch||r.officialAddress===form.get("official")))))return adminMailManagementPage(env,session,"移行候補が変わりました。画面を再確認してください。",409);
  const {data}=await githubDataset(env,"talents");
  let success=0,failed=0;
  for(const id of ids){
   try{if(!await verifyMigrationDelivery(env,id))throw Error("mail-migration-delivery-unverified");await (linked?migrateLinkedMemberLogin:migrateExistingMemberLogin)(env,session,id,data);success++;}catch{failed++;}
  }
  return adminMailManagementPage(env,session,"移行結果：成功 "+success+" 件 / 未完了 "+failed+" 件。",failed?409:200);
 }
 if(path==="/admin/mail/common"){
  if(!productionReady(env)||env.POPPOO_MAIL_MANAGEMENT_ENABLED!=="true"||env.POPPOO_MAIL_COMMON_ENABLED!=="true"||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
  if(!await limit(db,"mail-common:"+session.id,30))return json({error:"Too many attempts"},429);
  const operation=form.get("operation");
  if(operation==="activate"||operation==="stop"||operation==="reconcile"){
   if(env.POPPOO_MAIL_COMMON_CONSENT_ENABLED!=="true"||env.POPPOO_MAIL_COMMON_ROUTING_ENABLED!=="true"||form.get("confirm")!=="yes")return json({error:"Forbidden"},403);
   try{
    if(operation!=="stop"){
     const assignment=await db.prepare("SELECT member_id FROM mail_common_assignments WHERE local_part=?").bind(form.get("local")).first();
     const {data}=await githubDataset(env,"talents");
     const matches=data.filter(m=>typeof m.id==="string"&&m.id.toLowerCase()===String(assignment?.member_id).toLowerCase());
     if(!assignment||matches.length!==1||matches[0].id!==assignment.member_id||matches[0].isRetired===true||matches[0].published!==true)throw Error("common-assignment-registry-ineligible");
    }
    const {activateCommonRoute,stopCommonRoute,reconcileCommonRoute}=await import("./mail-common-provider.mjs");await (operation==="activate"?activateCommonRoute:operation==="reconcile"?reconcileCommonRoute:stopCommonRoute)(env,session,form.get("local"));return redirect("/admin/mail");}
   catch{return adminMailManagementPage(env,session,"転送操作を完了できません。設定の状態を確認してください。",409);}
  }
  if(operation!==null&&operation!=="")return json({error:"Invalid operation"},400);
  const rev=form.get("revision")||"";
  if(!/^(0|[1-9][0-9]{0,8})$/.test(rev))return json({error:"Invalid revision"},400);
  try{const {saveCommonAssignment}=await import("./mail-common.mjs");await saveCommonAssignment(db,session,form.get("local"),form.get("member_id"),Number(rev),now(),env.POPPOO_MAIL_COMMON_ROUTING_ENABLED==="true");return redirect("/admin/mail");}
  catch{return adminMailManagementPage(env,session,"担当者案を保存できません。登録状態を確認してください。",409);}
 }
 if(path==="/admin/mail/reconcile"){
  if(!productionReady(env)||env.POPPOO_MAIL_MANAGEMENT_ENABLED!=="true"||env.POPPOO_MAIL_RECOVERY_ENABLED!=="true"||!await systemAdmin(db,session))return json({error:"Forbidden"},403);
  if(form.get("confirm")!=="yes"||! /^[A-Za-z0-9_-]{1,64}$/.test(form.get("member_id")||""))return json({error:"Invalid request"},400);
  if(!await limit(db,"mail-recovery:"+session.id,5))return json({error:"Too many attempts"},429);
  try{const {reconcileStoppedRoute}=await import("./mail-lifecycle.mjs");await reconcileStoppedRoute(env,form.get("member_id"));return adminMailManagementPage(env,session,"停止結果の照合が完了しました。");}
  catch{return adminMailManagementPage(env,session,"停止結果を確定できません。Cloudflare設定を確認してください。",409);}
 }
 if(path==="/admin/member-email")return await changeMemberEmail(env,session,form);
 if(path==="/admin/reset-account")return await resetMemberAccount(env,session,form);
 if(path==="/admin/review-bulk")return await bulkProfileReview(env,request,session,form);
 if(path==="/admin/review"){step="review-submit";return await reviewSubmission(env,session,form);}
 if(path==="/admin/reconcile")return await reconcilePublication(env,form);
 if(path==="/admin/collab-publish")return await publishCollab(env,session,form);
 if(path==="/admin/collab-reconcile")return await reconcileCollab(env,form);
 if(["/admin/notice-create","/admin/notice-toggle","/admin/notice-metadata","/admin/notice-target-save","/admin/notice-delete","/admin/application-review"].includes(path))return await mutateOperations(db,session,form,path,communicationEnabled(env));
 if(path==="/admin/accounts"){
 if(!memberModeEnabled(env)||!pepperReady(env)||!kdfConfigValid(env))return json({error:"Account issuance disabled"},403);
 const memberId=form.get("member_id")||"",mailLogin=env.POPPOO_MAIL_LOGIN_ENABLED==="true";
 const issuancePage=(message,status)=>adminPage(db,message,status,memberModeEnabled(env),"",false,mailLogin);
 if((!mailLogin&&!validEmail(email))||! /^[A-Za-z0-9_-]{1,100}$/.test(memberId))return await issuancePage("入力内容を確認してください。",400);
 // Issuance uses the same public, read-only registry as the account selection page.
 step="account-registry";
 const members=await publishedMembers();if(members.filter(m=>m.id===memberId).length!==1)return await issuancePage("公開メンバーを選択してください。",400);
 let loginEmail=email;
 if(mailLogin){
  if(env.POPPOO_MAIL_RESERVATION_ENABLED!=="true"||!publicationReady(env))return json({error:"Official mail registration unavailable"},503);
  step="account-mail-reservation";
  try{const {data}=await githubDataset(env,"talents");const {reserveLoginAddress}=await import("./mail-registry.mjs");loginEmail=await reserveLoginAddress(db,memberId,data);}
  catch{return await issuancePage("公式メールアドレスを確保できません。登録情報・重複・メール管理設定を確認してください。",409);}
 }
 step="account-insert";
 const id=crypto.randomUUID(),legacyGuard=await legacyReservationGuard(db);const result=await db.prepare("INSERT INTO accounts(id,email,member_id,role,status) SELECT ?,?,?,\'member\',\'invited\' WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role=\'admin\' AND status=\'active\')"+legacyGuard+" ON CONFLICT DO NOTHING RETURNING 1 AS affected").bind(id,loginEmail,memberId,session.id,...(legacyGuard?[loginEmail]:[])).all();if(!oneAffected(result))return await issuancePage("メールアドレスまたはメンバーは登録済みです。",409);
 return redirect("/admin/accounts");
 }
 const id=form.get("id")||"";if(!safeId(id))return json({error:"Invalid account"},400);
 if(path==="/admin/invite"){
  if(!memberModeEnabled(env)||!pepperReady(env)||!kdfConfigValid(env))return json({error:"Invitation disabled"},403);
  step="invite-token";
  const token=randomToken(),tokenHash=await digest(token);
  step="invite-save";
  const result=await db.batch([db.prepare("DELETE FROM activation_tokens WHERE account_id IN (SELECT id FROM accounts WHERE id=? AND role='member' AND status='invited')").bind(id),db.prepare("INSERT INTO activation_tokens(token_hash,account_id,expires_at) SELECT ?,id,? FROM accounts WHERE id=? AND role='member' AND status='invited' RETURNING 1 AS affected").bind(tokenHash,now()+86400,id)]);
  if(!oneAffected(result[1]))return json({error:"Account not eligible"},409);
  step="invite-display";
  return await adminPage(db,"招待コードを発行しました。",200,true,token,false,env.POPPOO_MAIL_LOGIN_ENABLED==="true");
 }
 if(path!=="/admin/suspend")return json({error:"Not found"},404);
 const mailSchema=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mail_member_routes'").first();
 const mail=mailSchema?await import("./mail-lifecycle.mjs"):null;
 const mailGuard=mail?await mail.mailTransitionGuard(db,"accounts.member_id"):"";
 if(!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='member' AND status<>'suspended' AND NOT EXISTS(SELECT 1 FROM publication_jobs WHERE account_id=accounts.id AND state='processing') AND NOT EXISTS(SELECT 1 FROM collab_publication_jobs WHERE account_id=accounts.id AND state='processing') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')").bind(id,session.id).first())return json({error:"Account unavailable or publication in progress"},409);
 try{if(mail)await mail.stopBeforeAccountTransition(env,id);}catch{return json({error:"Mail stop requires review; account status unchanged"},409);}
 const stopped=await db.batch([
 db.prepare("UPDATE accounts SET status='suspended',updated_at=CURRENT_TIMESTAMP WHERE id=? AND role='member' AND status<>'suspended' AND NOT EXISTS(SELECT 1 FROM publication_jobs WHERE account_id=accounts.id AND state='processing') AND NOT EXISTS(SELECT 1 FROM collab_publication_jobs WHERE account_id=accounts.id AND state='processing') AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')"+mailGuard+" RETURNING 1 AS affected").bind(id,session.id),
 db.prepare("DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts WHERE id=? AND role='member' AND status='suspended')").bind(id),
 db.prepare("DELETE FROM activation_tokens WHERE account_id IN (SELECT id FROM accounts WHERE id=? AND role='member' AND status='suspended')").bind(id)
 ]);
 if(!oneAffected(stopped[0]))return json({error:"Account unavailable or publication in progress"},409);
 if(env.POPPOO_MAIL_LIFECYCLE_ENABLED==="true"&&env.POPPOO_MAIL_ROUTING_ENABLED==="true"){
  try{
   const {syncIneligibleCommonRoutes}=await import("./mail-common-provider.mjs"),result=await syncIneligibleCommonRoutes(env);
   if(result.review)return json({error:"Account suspended; common mail stop requires review"},409);
  }catch{return json({error:"Account suspended; common mail stop requires review"},409);}
 }
 return redirect("/admin/accounts");
 }
 if(!validEmail(email)||encoder.encode(password).length>1024)return page(path==="/setup"?"setup":"login","入力内容を確認してください。",400);
 if(path==="/setup"){
  if(!pepperReady(env)||!kdfConfigValid(env))return json({error:"Password setup unavailable"},503);
  if(await db.prepare("SELECT id FROM accounts WHERE role=\'admin\' LIMIT 1").first())return json({error:"Setup unavailable"},404);
  if(!await equalSecret(form.get("secret"),env.BOOTSTRAP_SECRET))return page("setup","登録できませんでした。",403);
  if(!passwordValid(password))return page("setup","パスワードは20文字以上にしてください。",400);
  step="password-hash";
 const hash=await hashPassword(password,env);
 step="administrator-insert";
  const legacyGuard=await legacyReservationGuard(db);
  const result=await db.prepare("INSERT INTO accounts(id,email,role,status,password_hash) SELECT ?,?,'admin','active',? WHERE NOT EXISTS(SELECT 1 FROM accounts WHERE role='admin')"+legacyGuard+" RETURNING 1 AS affected").bind(crypto.randomUUID(),email,hash,...(legacyGuard?[email]:[])).all();
  if(!oneAffected(result))return json({error:"Setup unavailable"},409);
  return redirect("/");
 }
 if(!pepperReady(env)||!kdfConfigValid(env))return json({error:"Authentication configuration unavailable"},503);
 if(!await limit(db,"email:"+email,AUTH_EMAIL_LIMIT))return page("login","試行回数の上限です。15分後にお試しください。",429);
 let account=await db.prepare("SELECT id,status,password_hash,role,email FROM accounts WHERE email=?").bind(email).first(),legacyLogin=false,linkedOfficialLogin=false;
 if(account?.role==="member"&&account.password_hash==="linked-secondary-disabled-v1"&&productionReady(env)&&memberModeEnabled(env)&&accountLinkAuthEnabled(env)&&env.POPPOO_MAIL_LOGIN_ENABLED==="true"&&env.POPPOO_MAIL_LINKED_LOGIN_ENABLED==="true"){
  const {findLinkedOfficialLogin}=await import("./mail-linked-login.mjs");
  const linked=await findLinkedOfficialLogin(db,email);
  if(linked){
   account=linked;linkedOfficialLogin=true;
   if(!await limit(db,"email:"+account.email,AUTH_EMAIL_LIMIT))return page("login","試行回数の上限です。15分後にお試しください。",429);
  }
 }
 if(!account&&productionReady(env)&&env.POPPOO_MAIL_LOGIN_ENABLED==="true"&&env.POPPOO_MAIL_LEGACY_LOGIN_ENABLED==="true"){
  const {findLegacyLoginAccount}=await import("./mail-migration.mjs");
  account=await findLegacyLoginAccount(db,email);
  legacyLogin=!!account;
  if(account&&!await limit(db,"email:"+account.email,AUTH_EMAIL_LIMIT))return page("login","試行回数の上限です。15分後にお試しください。",429);
 }
 const dummy=(pepperReady(env)?"pbkdf2-sha256-hmac-v1$":"pbkdf2-sha256$")+(pepperReady(env)?configuredIterations(env):ITERATIONS)+"$"+"0".repeat(64)+"$"+"0".repeat(64);
 step="password-verify";
 const valid=await verifyPassword(password,account?.password_hash==="linked-secondary-disabled-v1"?dummy:account?.password_hash||dummy,env);
 if(!valid||account?.password_hash==="linked-secondary-disabled-v1"||account?.status!=="active"||(account.role==="member"&&(!memberModeEnabled(env)||env.PORTAL_MAINTENANCE==="true"))){
 // Do not log submitted identifiers, passwords, IPs or tokens. Known IDs are internal.
 try{await audit(db,null,"login.failure",account?.id||null);}catch{}
 return page("login","メールアドレスまたはパスワードを確認してください。",401);
 }
 await revokeSession(db,cookie(request));
 step="session-create";
 let session;
 if(legacyLogin){
  const {claimLegacyLoginSession}=await import("./mail-migration.mjs"),token=randomToken();
  if(!await claimLegacyLoginSession(db,email,account,await digest(token)))return page("login","メールアドレスまたはパスワードを確認してください。",401);
  session={token};
 }else if(linkedOfficialLogin){
  const {claimLinkedOfficialSession}=await import("./mail-linked-login.mjs"),token=randomToken();
  if(!await claimLinkedOfficialSession(db,email,account,await digest(token)))return page("login","メールアドレスまたはパスワードを確認してください。",401);
  session={token};
 }else session=await createSession(db,account.id,account.password_hash,account.email||email);
 try{await audit(db,account.id,"login",account.id);}catch{}
 const cms=url.searchParams.get("cms");
 return redirect(account.role==="admin"&&cmsEventsEnabled(env)&&cmsChallenge(cms)?"/admin/events/connect?challenge="+cms:"/",sessionCookie(session.token,account.role));
 }catch(error){const diagnostic=safeGitDiagnostic(error);console.error("Portal operation failed",step,error?.name||"Error",diagnostic);return json({error:"Service unavailable",step,revision:PORTAL_REVISION,...(["schedule-read","schedule-publication","review-read","review-submit"].includes(step)?diagnostic:{})},503);}
}
// Reserved DB-release state: both maintenance ON and production explicitly OFF.
// Evaluate raw bindings before feature resolution, routing, auth, CSRF or jobs.
// All non-health requests are denied, including CMS and recovery endpoints.
const dbReleaseGateActive=env=>env.PORTAL_MAINTENANCE==="true"&&env.PORTAL_PRODUCTION_ENABLED==="false";
const dbReleaseHealthRequest=request=>request.method==="GET"&&new URL(request.url).pathname==="/health";
const dbReleaseTrackingConfigured=env=>env.RELEASE_CONTROL_DB!==undefined;
const dbReleaseBarrierModule=()=>import("./db-release-barrier.mjs");
async function dbReleaseTrackingStatus(env){
 if(!dbReleaseTrackingConfigured(env))return {ready:false,closed:null};
 try{const m=await dbReleaseBarrierModule(),s=await m.workerBarrier(env.RELEASE_CONTROL_DB).status();return {ready:true,closed:s.owner!==null};}
 catch{return {ready:false,closed:null};}
}
async function dbReleaseTrack(env,kind,handler){
 const m=await dbReleaseBarrierModule();
 return m.trackedInvocation(m.workerBarrier(env.RELEASE_CONTROL_DB),{id:crypto.randomUUID(),kind},handler);
}
export default {
 async fetch(request,env,ctx){
 const dbGate=dbReleaseGateActive(env);
 if(dbGate&&!dbReleaseHealthRequest(request))return json({error:"Database maintenance",dbReleaseGateActive:true},503);
 env=resolveFeatureEnvironment(env);
 if(!env)return json({ok:false,error:"Invalid feature configuration",revision:PORTAL_REVISION,featureConfigurationValid:false},503);
 // The strict health path skips the ordinary router and response cookie logic.
 if(dbGate){
  try{const state=await portalHealth(env);return json(state,state.schemaReady?200:503);}
  catch{return json({ok:false,error:"Database maintenance health unavailable",dbReleaseGateVersion:1,dbReleaseGateActive:true},503);}
 }
 const run=async defer=>{
  const response=await handleRequest(request,env);
  if(defer&&request.method==="POST"&&response.status===303&&["/profile/save","/avatars/upload","/media/upload","/admin/media/proxy-upload","/activity/publish","/applications/submit","/schedule/collab","/messages/send","/events/save","/events/withdraw"].includes(new URL(request.url).pathname)&&notificationEnabled(env)){
   defer(deliverNotifications(env).catch(()=>{}));
  }
  return await preserveCsrf(request,response);
 };
 // Health is read-only, and must remain accessible while admission is closed.
 if(!dbReleaseTrackingConfigured(env)||dbReleaseHealthRequest(request))return run(ctx?p=>ctx.waitUntil(p):null);
 try{
  // Register before admission so a disconnect during the first D1 call
  // also gets the runtime's limited grace period. Run the handler once.
  let settled;
  if(typeof ctx?.waitUntil==="function"){
   const lifetime=new Promise(resolve=>{settled=resolve;});
   ctx.waitUntil(lifetime);
  }
  let tracked;
  try{tracked=await dbReleaseTrack(env,"http",run);}
  finally{settled?.();}
  return tracked.admitted?tracked.value:json({error:"Database maintenance",dbReleaseGateActive:true},503);
 }catch{return json({error:"Database processing unavailable"},503);}
 },
 async scheduled(controller,env,ctx){if(dbReleaseGateActive(env))return;
  env=resolveFeatureEnvironment(env);if(!env){console.error("Invalid feature configuration; scheduled processing skipped");return;}
  const work=()=>Promise.all([env.POPPOO_MAIL_RESERVATION_ENABLED==="true"?syncRegisteredMemberMail(env).catch(()=>{console.error("Mail reservation sync failed");}):Promise.resolve(),deliverNotifications(env).catch(()=>{}),deliverMemberCommunication(env).catch(()=>{}),deliverSharedCommunication(env).catch(()=>{}),runScheduledProjectPublications(env).catch(()=>{console.error("Scheduled project publication failed");}).then(()=>runScheduledNewsPublications(env)).catch(()=>{console.error("Scheduled NEWS publication failed");}).then(()=>runRecurringSchedulePublication(env)).catch(()=>{console.error("Recurring schedule publication failed");}),mediaIntakeEnabled(env)?import("./media-maintenance.mjs").then(m=>m.runMediaMaintenance(env.DB,env.MEDIA_KV)).catch(()=>{console.error("Media maintenance failed");}):Promise.resolve()]);
  if(!dbReleaseTrackingConfigured(env)){ctx.waitUntil(work());return;}
  // The invocation token remains live until all scheduled promises settle.
  try{await dbReleaseTrack(env,"cron",async defer=>{defer(work());});}
  catch{console.error("Database processing unavailable; scheduled processing skipped");}
 }
};
