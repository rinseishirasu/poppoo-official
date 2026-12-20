(() => {
"use strict";
const REPO="rinseishirasu/poppoo-official";
const BRANCH="main";
const API="https://api.github.com";
const AUTH_API=(document.querySelector('meta[name="poppoo-auth-api"]')?.content||"").replace(/\/$/,"");
const FILES={talents:"talents.json",schedule:"schedule.json",news:"news.json",home:"home.json",settings:"settings.json"};
const LABELS={talents:"参加メンバー",schedule:"配信予定",news:"お知らせ",home:"トップページ設定",settings:"サイト基本設定"};
const MEMBERSHIP_PORTAL="https://poppoo-member-portal.rinsei-shirasu.workers.dev/admin/membership";
const membershipNewError=(previous,next)=>next.some(t=>!previous.some(p=>p.id===t.id))?"新規メンバー登録は本人同意が必要です。加入管理ポータルで手続きしてください。":"";
const CMS_MEDIA_PORTAL="https://poppoo-member-portal.rinsei-shirasu.workers.dev/admin/cms-media";
const cmsMediaPortalMarkup=()=>'<a class="btn secondary" href="'+CMS_MEDIA_PORTAL+'" target="_blank" rel="noopener noreferrer">ポータル画像管理を開く</a><small>画像を提出・承認後、画像ライブラリを再読み込みして公開済み画像を選択してください。</small>';
function openCmsMediaPortal(){window.open(CMS_MEDIA_PORTAL,"_blank","noopener,noreferrer");}
const STORAGE_KEY="poppoo-admin-draft-v1";
const BASELINE_KEY=STORAGE_KEY+"-baseline";
let draftConflict=false, dataReady=false, imageBusy=false;
const singleton=k=>["home","settings"].includes(k);
const SCHEMAS={
 settings:[["published","設定を有効にする","checkbox"],["openCohorts","期生の登録可否（運営用）","cohortPolicy"],["operator","運営者名","text"],["representative","代表者","text"],["chair","盛り上げ会長","text"],["founded","設立・活動開始日（表示用）","text"],["base","活動拠点","text"],["aboutLead","コミュニティ紹介","textarea"],["communityPolicy","運営方針","textarea"],["joinIntro","参加案内の紹介文","textarea"],["requirements","募集対象（1行に1項目）","textarea"],["applicationUrl","応募窓口URL（HTTPS・任意）","url"],["contactUrl","お問い合わせ窓口URL（HTTPS・任意）","url"],["officialXUrl","ぽっぽー公式XのプロフィールURL（任意）","url"],["officialXEmbed","公式Xタイムラインの埋め込みを許可（Xの利用条件確認後）","checkbox"],["footerText","フッター紹介文","textarea"],["seoTitle","検索・SNS表示タイトル（トップページ）","text"],["seoDescription","検索・SNS表示説明文（トップページ）","textarea"],["seoImage","SNS共有画像パス（画像ライブラリからコピー）","text"]],
 home:[["published","設定を有効にする","checkbox"],["headline1","キャッチコピー1行目","text"],["headline2","キャッチコピー2行目","text"],["lead","紹介メッセージ","textarea"],["heroImage","メインビジュアル画像（任意）","image"],["featuredIds","ピックアップメンバー","memberSelect"],["notice","トップページのお知らせ（任意）","textarea"],["aboutText","コミュニティ紹介文","textarea"],["joinText","参加案内メッセージ","text"],...["News","Schedule","Members","About","Join"].map((v,i)=>["hide"+v,["最新情報","配信予定","メンバー","概要","参加案内"][i]+"を非表示","checkbox"])],
 talents:[["id","ID","text",true],["published","公開する","checkbox"],["name","活動名","text",true],["nameEn","活動名の英字表記（任意・120文字以内）","text"],["imageColor","イメージカラー（任意）","themeColor"],["cohort","期生","cohort"],["memberDisplayOrder","メンバー掲載順（任意・1〜9999）","text"],["hideNewMemberBadge","新メンバーのNEW表示を無効にする","checkbox"],["isRetired","退会済み（現役メンバーから分離）","checkbox"],["isManagement","運営メンバー兼所属ライバーに設定","checkbox"],["managementSortOrder","運営メンバー表示順（任意・1〜9999）","text"],["roles","コミュニティ内の役職（複数はカンマ区切り）","roles"],["affiliationAgency","所属事務所（任意）","agency"],["iconImage","プロフィールアイコン画像","image"],["avatarImages","LOOKBOOK（アバター画像）","gallery"],["catchphrase","キャッチコピー","text"],["bio","自己紹介","textarea"],["achievements","活動実績（1行に「日付 | 内容 | 詳細」）","achievements"],["hiddenSections","公式サイトに表示しない項目","visibility"],["birthday","誕生日（例：1月1日）","text"],["debutDate","REALITYデビュー日","date"],["joinDate","ぽっぽー加入日","date"],["anniversaries","その他の記念日（1行に 日付 | 記念日名）","anniversaries"],["activityStatus","活動状況（例：活動中・休止中）","text"],["regularSchedule","定期配信（例：毎週金曜21:00）","text"],["fanName","ファンネーム","text"],["oshiMark","ファンマーク","text"],["streamTag","配信タグ","text"],["fanArtTag","ファンアートタグ","text"],["likes","趣味・好きなもの","textarea"],["tags","主な配信ジャンル（カンマ区切り）","tags"],["links","公式リンク（1行に「表示名 | URL」）","links"],["voiceIntro","自己紹介ボイス","voice"],["voiceIntroText","自己紹介ボイスの文字起こし（任意）","voiceText"],["voiceGreeting","挨拶ボイス","voice"],["voiceGreetingText","挨拶ボイスの文字起こし（任意）","voiceText"]],
 schedule:[["published","公開する","checkbox"],["memberId","参加メンバー","scheduleMember"],["talent","参加メンバー名","scheduleName",true],["date","配信日","date",true],["time","開始時刻","time",true],["title","配信タイトル","text",true],["platform","配信プラットフォーム","text"],["url","配信先URL（任意）","url"]],
 news:[["id","ID（自動生成）","newsId",true],["title","タイトル","text",true],["date","投稿日","date",true],["category","カテゴリー","newsCategory"],["body","本文","textarea",true],["summary","概要（任意・未入力時は本文から自動生成）","textarea"],["memberIds","関連メンバー","newsMembers"],["thumbnailImage","サムネイル画像（任意）","image"],["published","公開する","checkbox"]],
};
const data={talents:[],schedule:[],news:[],home:[],settings:[]};
const baseline={};
let publishing=false;
let current="talents",editing=-1,accessToken="",githubLogin="",tokenExpiresAt=0,authPopup=null;
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function status(message){const el=$("admin-status");el.textContent=message;el.dataset.tone=/失敗|できません|不正|停止|中止|重複/.test(message)?"error":/公開しました|保存しました|準備完了|読み込みました/.test(message)?"success":/確認|注意|未保存/.test(message)?"warning":"info"}
function saveDraft(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(data));if(!draftConflict)localStorage.setItem(BASELINE_KEY,JSON.stringify(baseline));return true}catch{status("ブラウザー内に保存できませんでした。公開操作を行う前に内容を控えてください。");return false}}
function authReady(){return Boolean(accessToken&&Date.now()<tokenExpiresAt)}
function updateAuthUI(){
 const ready=authReady();
 $("cms-top-auth").textContent=ready?"@"+githubLogin:"未ログイン";
 $("auth-status").textContent=ready?"ログイン中: @"+githubLogin:"ログインしていません";
 $("auth-detail").textContent=ready?"GitHubへの直接公開が利用できます。ログインはこのブラウザーのメモリー上だけで保持されます。":(AUTH_API.includes("YOUR-WORKER")||!AUTH_API?"認証サーバーの設定がまだ完了していません。セットアップガイドを確認してください。":"公開するには運営者のGitHubアカウントでログインしてください。");
 $("login-button").disabled=ready||!AUTH_API||AUTH_API.includes("YOUR-WORKER");
 $("logout-button").disabled=!ready;
 $("publish-button").disabled=!ready||!dataReady||publishing||imageBusy||draftConflict;
 document.querySelector(".admin-auth-panel").dataset.authenticated=String(ready);
}
const ALL_COHORTS=[...Array.from({length:11},(_,i)=>i+"期生"),"その他"];
const DEFAULT_OPEN_COHORTS=ALL_COHORTS.slice(2);
function cohortValues(value){return Array.isArray(value)?value:typeof value==="string"&&value?[value]:[]}
function cohortPolicyError(value){return value===undefined||Array.isArray(value)&&value.every(v=>ALL_COHORTS.includes(v))&&new Set(value).size===value.length?"":"期生の登録可否設定が不正です。"}
function openCohorts(settings){const value=settings?.[0]?.openCohorts;return value===undefined?[...DEFAULT_OPEN_COHORTS]:cohortPolicyError(value)?[]:ALL_COHORTS.filter(v=>value.includes(v))}
function editableMemberCohorts(previous,selected,open){
 const allowed=new Set(cohortValues(selected).filter(v=>open.includes(v)));
 return [...new Set([...cohortValues(previous).filter(v=>!open.includes(v)||allowed.has(v)),...allowed])];
}
function memberCohortError(item,previous,open){
 const old=cohortValues(previous?.cohort),next=cohortValues(item.cohort);
 const added=next.filter(v=>!open.includes(v)&&!old.includes(v));
 if(added.length)return "受付終了または対象外の期生は新規設定できません: "+added.join("・");
 const removed=old.filter(v=>!open.includes(v)&&!next.includes(v));
 if(removed.length)return "受付終了済みの登録期生は変更できません: "+removed.join("・");
 return "";
}
// M3: translations are separate from original content and structural fields.
const TRANSLATION_LANGUAGES=[["en","English（英語）"],["ko","한국어（韓国語）"],["zh-Hant","繁體中文（繁体字）"],["zh-Hans","简体中文（簡体字）"],["id","Bahasa Indonesia（インドネシア語）"],["th","ไทย（タイ語）"]];
const TRANSLATION_FIELDS={
 talents:[["name","活動名（外国語表記）",120],["catchphrase","キャッチコピー",500],["bio","自己紹介",10000],["likes","趣味・好きなもの",4000],["affiliationAgency","所属事務所",300],["activityStatus","活動状況",300],["regularSchedule","定期配信",1000],["fanName","ファンネーム",300],["voiceIntroText","自己紹介ボイスの文字起こし",2000],["voiceGreetingText","挨拶ボイスの文字起こし",2000]],
 news:[["title","記事タイトル",500],["summary","概要",2000],["body","記事本文",30000]],
 schedule:[["title","配信タイトル",500]],
 home:[["headline1","キャッチコピー1行目",500],["headline2","キャッチコピー2行目",500],["lead","紹介メッセージ",4000],["notice","トップページのお知らせ",4000],["aboutText","コミュニティ紹介文",4000],["joinText","参加案内メッセージ",4000]],
 settings:[["operator","運営者名",300],["representative","代表者（外国語表記）",120],["chair","盛り上げ会長（外国語表記）",120],["base","活動拠点",500],["aboutLead","コミュニティ紹介",10000],["communityPolicy","運営方針",10000],["joinIntro","参加案内の紹介文",10000],["requirements","募集対象（1行に1項目）",10000],["footerText","フッター紹介文",2000],["seoTitle","検索・SNS表示タイトル",500],["seoDescription","検索・SNS表示説明文",2000]]
};
const translationObject=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
function translationError(kind,value){
 if(value===undefined)return "";
 if(!translationObject(value))return "翻訳データの形式が不正です。";
 const fields=TRANSLATION_FIELDS[kind]||[];
 for(const [lang,entry] of Object.entries(value)){
  if(!TRANSLATION_LANGUAGES.some(x=>x[0]===lang)||!translationObject(entry))return "翻訳の言語またはデータ形式が不正です。";
  for(const [key,text] of Object.entries(entry)){const field=fields.find(f=>f[0]===key);if(!field||typeof text!=="string"||text.length>field[2])return "翻訳項目・文字数を確認してください："+lang+" / "+key;}
 }
 return "";
}
function collectTranslations(kind,rows){
 const result={};
 for(const [lang,key,value] of rows){
  if(!TRANSLATION_LANGUAGES.some(x=>x[0]===lang)||!TRANSLATION_FIELDS[kind]?.some(f=>f[0]===key)||typeof value!=="string")continue;
  const text=value.trim();if(!text)continue;
  (result[lang]??={})[key]=text;
 }
 return result;
}
function translationEditorHtml(kind){
 const fields=TRANSLATION_FIELDS[kind]||[];
 return '<details class="admin-translation-editor admin-field-wide" data-translation-editor><summary>翻訳管理（多言語）</summary><p class="admin-form-guide">日本語の原文は変更しません。未入力の翻訳は原文を使用します。公開後は対応言語のページに反映されます。現在の公開対応言語は日本語・英語・韓国語・繁体字・簡体字・インドネシア語・タイ語です。</p><p class="small">翻訳文もデータ公開時に公開GitHubへ保存されます。非公開情報を入力しないでください。</p><label class="admin-translation-language">編集言語<select data-translation-language>'+TRANSLATION_LANGUAGES.map(([code,label])=>'<option value="'+code+'">'+esc(label)+'</option>').join("")+'</select></label><p data-translation-progress role="status"></p>'+TRANSLATION_LANGUAGES.map(([code,label],i)=>'<section class="admin-translation-panel" data-translation-panel="'+code+'" '+(i?'hidden':'')+'><h3>'+esc(label)+'</h3>'+fields.map(([key,name,max])=>'<label class="admin-field"><span>'+esc(name)+'</span><small class="admin-translation-source" data-translation-source="'+key+'"></small><textarea data-translation-lang="'+code+'" data-translation-key="'+key+'" lang="'+code+'" rows="'+(max>2000?5:2)+'" maxlength="'+max+'"></textarea><small>最大 '+max+' 文字・空欄で原文表示</small></label>').join("")+'</section>').join("")+'</details>';
}
function setupTranslationEditor(form,kind,item){
 const box=form.querySelector("[data-translation-editor]");if(!box)return;
 const selector=box.querySelector("[data-translation-language]"),inputs=[...box.querySelectorAll("[data-translation-lang]")],panels=[...box.querySelectorAll("[data-translation-panel]")];
 const old=translationObject(item.translations)?item.translations:{};
 for(const input of inputs){const value=old[input.dataset.translationLang]?.[input.dataset.translationKey];input.value=typeof value==="string"?value:""}
 const refresh=()=>{
  const lang=selector.value;
  for(const panel of panels)panel.hidden=panel.dataset.translationPanel!==lang;
  const sourceValue=key=>{const field=form.elements.namedItem(key);return typeof field?.value==="string"?field.value:typeof item[key]==="string"?item[key]:""};
  const active=inputs.filter(el=>el.dataset.translationLang===lang&&sourceValue(el.dataset.translationKey).trim()),filled=active.filter(el=>el.value.trim()).length;
  box.querySelector("[data-translation-progress]").textContent="入力済み "+filled+" / "+active.length+" 項目（原文登録済みの項目のみ集計）";
  for(const source of box.querySelectorAll("[data-translation-source]")){const key=source.dataset.translationSource,field=form.elements.namedItem(key),value=typeof field?.value==="string"?field.value:typeof item[key]==="string"?item[key]:"";source.textContent=value.trim()?"原文："+value.trim():"原文：未入力";}
 };
 selector.addEventListener("input",e=>e.stopPropagation());selector.addEventListener("change",refresh);
 // A single delegated handler on the replaceable editor; original fields refresh on opening/switching.
 box.addEventListener("input",refresh);box.addEventListener("toggle",()=>{if(box.open)refresh()});refresh();
}
function fieldHtml(field){
 const [key,label,type,required]=field,req=required?" required":"",mark=required?' <span class="admin-required-label">必須</span>':"";
 if(type==="newsMembers")return `<fieldset class="admin-choice-group admin-field-wide"><legend>${label}（複数選択可）</legend><small>選択したメンバーの個別プロフィールにこの記事を掲載します。未選択の場合は共通のお知らせとしてNEWSのみに掲載されます。</small><div class="admin-choice-grid" data-related-options>${data.talents.filter(t=>t?.id).map(t=>`<label><input type="checkbox" name="${key}" value="${esc(t.id)}"><span>${esc(t.name||t.id)}${t.published===true?"":"（非公開）"}</span></label>`).join("")}</div></fieldset>`;
 if(type==="newsId")return `<input type="hidden" name="${key}">`;
 if(type==="newsCategory")return `<label class="admin-field"><span>${label}</span><select name="${key}">${["お知らせ","メンバー情報","運営情報","サイト更新","その他"].map(v=>`<option value="${v}">${v}</option>`).join("")}</select></label>`;
 if(type==="scheduleName")return '<input type="hidden" name="talent">';
 if(type==="scheduleMember")return '<fieldset class="admin-choice-group admin-field-wide schedule-participant-editor"><legend>配信形式・参加者</legend><label>配信形式<select name="scheduleFormat"><option value="solo">ソロ配信</option><option value="collab">コラボ配信</option></select></label><input type="hidden" name="memberId"><input type="hidden" name="scheduleMemberIds"><input type="hidden" name="scheduleGuests"><div class="schedule-member-picker"><label>ぽっぽーの参加メンバー<select data-schedule-member-select><option value="">メンバーを選択</option></select></label><button type="button" class="admin-small-button" data-schedule-member-add>追加</button></div><div data-schedule-members></div><div data-schedule-guest-panel hidden><h3>外部コラボ相手</h3><p class="small">掲載許諾を確認してください。公式リンクは任意です。</p><div data-schedule-guests></div><button type="button" class="admin-small-button" data-schedule-guest-add>＋ 外部コラボ相手を追加</button></div><p data-schedule-participant-count role="status"></p></fieldset>';
 if(type==="memberSelect")return `<fieldset class="admin-choice-group admin-field-wide"><legend>${label}（複数選択可）</legend><small>未選択の場合は公開メンバー全員を表示します。画像未設定のメンバーは代替アイコンで表示されます。</small>${data.talents.filter(t=>t.published===true).map(t=>`<label><input type="checkbox" name="${key}" value="${esc(t.id)}">${esc(t.name)}</label>`).join("")}</fieldset>`;
 if(type==="themeColor")return `<div class="admin-field admin-field-wide"><label>イメージカラー（任意）<input name="${key}" type="text" pattern="#[0-9a-fA-F]{6}" placeholder="#666666" maxlength="7"></label><label>カラーピッカー <input type="color" data-theme-picker value="#666666"></label><button type="button" class="admin-small-button" data-theme-clear>標準色に戻す</button><div class="admin-theme-preview" data-theme-preview><span class="admin-theme-swatch" aria-hidden="true"></span><div><strong>MEMBER PROFILE</strong><p>イメージカラーの表示見本</p><small data-theme-label></small></div></div><small>空欄の場合はニュートラルなグレーを使用します。本文・見出しは読みやすさを保つように自動調整します。</small></div>`;
 if(key==="activityStatus")return '<label class="admin-field"><span>'+esc(label)+'</span><input name="activityStatus" list="member-activity-status-options" maxlength="80"><datalist id="member-activity-status-options">'+["活動中","活動休止中","準備中","不定期活動"].map(v=>'<option value="'+v+'"></option>').join("")+'</datalist><small>候補から選ぶか、従来どおり自由に入力できます。</small></label>';
 if(type==="checkbox")return `<label class="admin-check"><input name="${key}" type="checkbox"><span>${label}${key==="isManagement"?'<small style="display:block">チェックなし：所属ライバー。チェックあり：運営メンバー兼所属ライバー。公式HPの表示専用で、ポータルの管理権限は付与されません。</small>':key==="isRetired"?'<small style="display:block">退会登録時は公開設定と運営メンバー設定を解除してください。プロフィールを消去せず、管理用の退会記録として残します。ポータルアカウントの停止・公開済み配信予定等の整理は別途必要です。</small>':key==="hideNewMemberBadge"?'<small style="display:block">通常は加入日から30日間、公式HPにNEWを表示します。</small>':""}</span></label>`;
 if(type==="visibility")return `<fieldset class="admin-choice-group admin-field-wide"><legend>${label}</legend><small>チェックした項目は公式サイトの該当表示・検索対象から除外します。GitHubの公開リポジトリに保存されたデータ自体は非公開になりません。機密情報は登録しないでください。</small><div class="admin-choice-grid">${[["bio","自己紹介"],["facts","基本プロフィール"],["personality","趣味・好きなもの"],["fan","ファン情報"],["gallery","アバターギャラリー"],["voice","ボイスプロフィール"],["activity","活動状況・配信ジャンル・定期配信"],["achievements","活動実績"],["collab","コラボ実績"],["card","デジタルプロフィールカード"],["works","作品情報"],["schedule","配信スケジュール"],["news","関連ニュース"],["links","公式リンク"]].map(([v,l])=>`<label><input type="checkbox" name="hiddenSections" value="${v}"><span>${l}</span></label>`).join("")}</div></fieldset>`;
 if(type==="anniversaries")return `<label class="admin-field admin-field-wide"><span>${label}</span><textarea name="${key}" rows="5" placeholder="2026-11-23 | 新ビジュアル公開"></textarea><small>YYYY-MM-DD または MM-DD と記念日名を入力してください。</small></label>`;
 if(type==="achievements")return `<label class="admin-field admin-field-wide"><span>${label}</span><textarea name="${key}" rows="4" placeholder="2026-11-23 | 活動開始 | 架空事務所 ぽっぽーで活動開始"></textarea><small>日付は任意です。日付・内容・詳細を「 | 」で区切って入力します。公開メンバーの表示対象の活動実績は、ACTIVITY・TOP・サイト内検索にも掲載されます。</small></label>`;
 if(type==="cohortPolicy")return `<fieldset class="admin-choice-group admin-field-wide admin-cohort-policy"><legend>${label}</legend><p class="admin-form-guide">チェックした期生のみ、新規登録・追加設定が可能になります。受付終了済みの既存メンバーの期生情報は維持します。</p><small>下書きを保存して「このデータを公開する」を押すと有効になります。「設定を有効にする」のチェック（公開サイトの表示設定）とは独立して動作します。</small><p data-cohort-policy-current></p><div class="admin-choice-grid">${ALL_COHORTS.map(v=>`<label><input type="checkbox" name="openCohortChoice" value="${v}"><span>${v}<small data-cohort-choice-status></small></span></label>`).join("")}</div><p data-cohort-policy-count role="status"></p></fieldset>`;
 if(type==="cohort"){const open=openCohorts(baseline.settings);return `<fieldset class="admin-choice-group admin-field-wide"><legend>${label}（複数選択可）</legend><small>受付中の期生のみ選択できます。受付設定はサイト基本設定から変更できます。</small><div data-closed-cohorts class="admin-closed-cohorts" hidden></div><div data-closed-cohort-draft class="admin-closed-cohorts" hidden></div><div class="admin-choice-grid">${open.map(v=>`<label><input type="checkbox" name="cohort" value="${v}"><span>${v}</span></label>`).join("")}</div>${open.length?"":'<p class="small">現在、登録可能な期生はありません。</p>'}</fieldset>`;}

 if(type==="voice")return `<div class="admin-field admin-field-wide admin-voice-field"><span>${label}</span><input type="file" name="${key}Audio" accept=".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/wav"><small>MP3・M4A・WAV、各5MB以下。アップロード時点で公開GitHubに保存されます。本人の掲載許諾を確認してください。</small><input type="hidden" name="${key}"><div data-voice-path="${key}"></div></div>`;
 if(type==="voiceText")return `<label class="admin-field admin-field-wide"><span>${label}</span><textarea name="${key}" rows="3" maxlength="2000"></textarea><small>聞き取りが難しい方にも内容が伝わるよう、可能な範囲で入力してください。</small></label>`;
 if(type==="image")return `<div class="admin-field admin-field-wide admin-image-field"><span>${label}</span>${cmsMediaPortalMarkup()}<input type="hidden" name="${key}"><span class="admin-image-path" data-image-path="${key}"></span></div>`;
 if(type==="gallery")return `<div class="admin-field admin-field-wide admin-image-field"><span>${label}</span>${cmsMediaPortalMarkup()}<input type="hidden" name="${key}"><div class="admin-gallery-path" data-image-path="${key}"></div></div>`;
 if(type==="textarea")return `<label class="admin-field admin-field-wide"><span>${label}${mark}</span><textarea name="${key}" rows="4"${req}></textarea></label>`;
 if(type==="roles")return `<label class="admin-field admin-field-wide"><span>${label}</span><textarea name="${key}" rows="2" placeholder="代表者, 盛り上げ会長"></textarea><small>入力した役職はメンバーカードとプロフィールに表示されます。</small></label>`;
 if(type==="agency")return `<label class="admin-field"><span>${label}</span><input name="${key}" type="text" placeholder="例：〇〇プロダクション"><small>ぽっぽー以外に所属事務所がある場合のみ入力してください。</small></label>`;
 if(type==="tags"||type==="links")return `<label class="admin-field admin-field-wide"><span>${label}</span><textarea name="${key}" rows="3" placeholder="${type==="tags"?"雑談, ゲーム":"X | https://x.com/..."}"></textarea></label>`;
 return `<label class="admin-field"><span>${label}${mark}</span><input name="${key}" type="${type}"${req} ${key==="id"?'pattern="[A-Za-z0-9_\\-]+" placeholder="例：member_name" autocapitalize="none" spellcheck="false"':key==="url"?'placeholder="https://"':""}>${key==="id"?'<small data-id-hint>半角英数字・ハイフン・アンダースコア。登録後は変更できません（メンバーID）。</small>':""}</label>`;
}
function galleryValues(input){
 try{const value=JSON.parse(input.value||"[]");return Array.isArray(value)?value:[]}catch{return []}
}
function adminImagePreview(path,alt){
 const src=typeof path==="string"&&(/^assets\/(?:image|images)\/[A-Za-z0-9_./-]+\.(?:png|jpe?g|webp|gif)$/i.test(path)&&!path.split("/").includes("..")||/^https:\/\//i.test(path))?path:"";
 const box=document.createElement("span");box.className="admin-image-thumb";if(!src){box.textContent="画像なし";return box}
 const img=document.createElement("img");img.alt=alt;img.loading="lazy";img.referrerPolicy="no-referrer";img.addEventListener("error",()=>{box.textContent="反映待ち・取得不可"},{once:true});img.src=src;box.append(img);return box
}
function renderSingleImage(key,path){
 const note=$("content-form").querySelector('[data-image-path="'+key+'"]');if(!note)return;note.replaceChildren();if(!path){note.textContent="画像未登録";return}
 const row=document.createElement("div");row.className="admin-image-row";row.append(adminImagePreview(path,"登録画像"));
 const content=document.createElement("div");content.className="admin-image-info";const label=document.createElement("small");label.textContent=path;const button=document.createElement("button");button.type="button";button.className="admin-small-button danger";button.dataset.imageDelete=key;button.dataset.imagePathValue=path;button.textContent="掲載解除";content.append(label,button);row.append(content);note.append(row)
}
function renderGallery(input){
 const note=$("content-form").querySelector('[data-image-path="avatarImages"]');if(!note||!input)return;
 const values=galleryValues(input);
 note.replaceChildren();
 if(!values.length){note.textContent="LOOKBOOKに掲載する画像は未登録です。";return}
 values.forEach((entry,i)=>{
  const row=document.createElement("div");row.className="admin-management-row admin-gallery-row";row.append(adminImagePreview(entry.src,"LOOK "+(i+1)));
  const info=document.createElement("div");info.className="admin-image-info";
  const filename=document.createElement("small");filename.textContent=entry.src;
  info.append(filename);
  for(const [key,caption,tag] of [["title","衣装名・表示名","input"],["description","説明","textarea"],["category","衣装カテゴリー","input"],["publishedDate","公開日","input"]]){
   const label=document.createElement("label"),field=document.createElement(tag);
   label.textContent=(i+1)+"枚目の"+caption+"（任意）";
   field.value=entry[key]||"";
   if(key==="title")field.placeholder="LOOK "+String(i+1).padStart(2,"0");
   else if(key==="description")field.rows=2;
   else if(key==="category"){field.maxLength=40;field.placeholder="例：通常衣装、季節衣装"}
   else if(key==="publishedDate")field.type="date";
   field.addEventListener("input",()=>{entry[key]=field.value;input.value=JSON.stringify(values)});
   label.append(field);info.append(label);
  }
  row.append(info);
  const controls=document.createElement("div");controls.className="admin-management-controls";controls.style.flexWrap="wrap";
  for(const [action,title,disabled] of [["main","先頭へ",i===0],["up","上へ",i===0],["down","下へ",i===values.length-1],["delete","掲載解除",false]]){
   const b=document.createElement("button");b.type="button";b.textContent=title;b.className="admin-small-button"+(action==="delete"?" danger":"");b.disabled=disabled;b.setAttribute("aria-label",(i+1)+"枚目 "+title);
   if(action==="delete")b.dataset.galleryDelete=String(i);else{b.dataset.galleryMove=action;b.dataset.galleryIndex=String(i)}controls.append(b)
  }
  row.append(controls);note.append(row)
 })
}
function moveGallery(action,index){
 if(imageBusy||publishing||current!=="talents")return;
 const input=$("content-form").elements.namedItem("avatarImages");if(!input)return;
 const values=galleryValues(input);if(!Number.isInteger(index)||index<0||index>=values.length)return;
 const to=action==="main"?0:action==="up"?index-1:action==="down"?index+1:index;
 if(to<0||to>=values.length||to===index)return;
 const [value]=values.splice(index,1);values.splice(to,0,value);input.value=JSON.stringify(values);renderGallery(input);input.dispatchEvent(new Event("input",{bubbles:true}));status("アバターの掲載順を変更しました。保存・公開すると反映されます。")
}
const profileChecklist=[
 ["活動名",t=>t.name],["期生",t=>t.cohort?.length],["キャッチコピー",t=>t.catchphrase],["プロフィール画像",t=>t.iconImage],["自己紹介",t=>t.bio],["誕生日",t=>t.birthday],["活動ジャンル",t=>t.tags?.length],["公式リンク",t=>t.links?.length],["ファン情報",t=>t.fanName||t.oshiMark||t.streamTag||t.fanArtTag],["趣味・好きなもの",t=>t.likes]
];
function updateProfileSummary(){
 const box=$("admin-live-profile");if(!box||current!=="talents")return;
 const t=formObject(),done=profileChecklist.filter(([,check])=>Boolean(check(t))).length;
 box.querySelector("[data-profile-preview-name]").textContent=t.name||"活動名未入力";
 box.querySelector("[data-profile-preview-caption]").textContent=t.catchphrase||"キャッチコピー未入力";
 box.querySelector("[data-profile-preview-meta]").textContent=[t.isManagement===true?"運営メンバー兼所属ライバー":"所属ライバー",...(t.cohort||[]),...(t.roles||[])].join(" / ");
 box.querySelector("[data-profile-preview-state]").textContent=t.published?"公開設定オン（保存・公開前）":"非公開設定";
 box.querySelector("progress").value=done;
 box.querySelector("[data-profile-preview-score]").textContent=done+" / "+profileChecklist.length+" 項目入力済み（任意項目を含む目安）";
 box.querySelector("[data-profile-preview-missing]").textContent=profileChecklist.filter(([,check])=>!check(t)).map(([label])=>label).join("、")||"すべて入力済み";
}
function setupScheduleParticipants(form,item){
 const kind=form.elements.namedItem("scheduleFormat"),idField=form.elements.namedItem("memberId"),nameField=form.elements.namedItem("talent"),idsField=form.elements.namedItem("scheduleMemberIds"),guestsField=form.elements.namedItem("scheduleGuests");
 const picker=form.querySelector("[data-schedule-member-select]"),add=form.querySelector("[data-schedule-member-add]"),list=form.querySelector("[data-schedule-members]"),guestPanel=form.querySelector("[data-schedule-guest-panel]"),guestList=form.querySelector("[data-schedule-guests]"),count=form.querySelector("[data-schedule-participant-count]");
 let ids=scheduleParticipantIds(item,data.talents),guests=Array.isArray(item.guests)?item.guests.map(g=>({name:String(g?.name||""),url:String(g?.url||"")})):[];
 kind.value=scheduleFormat(item);
 const dirty=()=>idsField.dispatchEvent(new Event("input",{bubbles:true}));
 const sync=()=>{idsField.value=JSON.stringify(ids);guestsField.value=JSON.stringify(guests.filter(g=>g.name.trim()||g.url.trim()).map(g=>({name:g.name.trim(),url:g.url.trim()})));idField.value=ids[0]||"";nameField.value=data.talents.find(t=>t?.id===ids[0])?.name||"";count.textContent="ぽっぽー "+ids.length+"名 / 外部 "+guests.filter(g=>g.name.trim()).length+"名";guestPanel.hidden=kind.value!=="collab"};
 const btn=(text,fn,disabled=false)=>{const b=document.createElement("button");b.type="button";b.className="admin-small-button";b.textContent=text;b.disabled=disabled;b.onclick=fn;return b};
 const renderMembers=()=>{list.replaceChildren();picker.replaceChildren(new Option("メンバーを選択",""));for(const t of data.talents.filter(t=>t?.id&&!ids.includes(t.id))){picker.append(new Option((t.name||t.id)+(t.published===true?"":"（非公開）"),t.id))}add.disabled=kind.value==="solo"&&ids.length>0;
 ids.forEach((id,i)=>{const row=document.createElement("div");row.className="admin-management-row";const label=document.createElement("span");const t=data.talents.find(t=>t?.id===id);label.textContent=(i+1)+". "+(t?.name||id)+(t?.published===true?"":t?"（非公開）":"（登録なし）");const actions=document.createElement("div");actions.className="admin-management-controls";actions.append(btn("上へ",()=>{[ids[i-1],ids[i]]=[ids[i],ids[i-1]];renderMembers();sync();dirty()},i===0),btn("下へ",()=>{[ids[i+1],ids[i]]=[ids[i],ids[i+1]];renderMembers();sync();dirty()},i===ids.length-1),btn("除外",()=>{ids.splice(i,1);renderMembers();sync();dirty()}));row.append(label,actions);list.append(row)})};
 const renderGuests=()=>{guestList.replaceChildren();guests.forEach((g,i)=>{const row=document.createElement("div");row.className="schedule-guest-row";for(const [key,label,type] of [["name","活動名","text"],["url","公式リンク（任意）","url"]]){const l=document.createElement("label");l.textContent=label;const input=document.createElement("input");input.type=type;input.value=g[key];input.placeholder=key==="url"?"https://...":"コラボ相手の活動名";input.addEventListener("input",()=>{g[key]=input.value;sync();dirty()});l.append(input);row.append(l)}row.append(btn("除外",()=>{guests.splice(i,1);renderGuests();sync();dirty()}));guestList.append(row)})};
 add.onclick=()=>{if(picker.value&&!ids.includes(picker.value)&&(kind.value==="collab"||!ids.length)){ids.push(picker.value);renderMembers();sync();dirty()}};
 form.querySelector("[data-schedule-guest-add]").onclick=()=>{guests.push({name:"",url:""});renderGuests();sync();dirty()};
 kind.addEventListener("change",()=>{if(kind.value==="solo"&&(ids.length>1||guests.length)){if(!confirm("ソロ配信に変更すると先頭のメンバー以外の参加者を除外します。よろしいですか？")){kind.value="collab";sync();return}ids=ids.slice(0,1);guests=[]}renderMembers();renderGuests();sync();dirty()});
 if(!item.id&&!item.date&&!item.platform)form.elements.namedItem("platform").value="REALITY";
 renderMembers();renderGuests();sync();
}


/* Phase 2-B: structured layout editor. Reuses the existing CMS draft/publish path. */
function setupRenewalLayoutEditor(form,item){
 const fields=form.querySelector("#form-fields");if(!fields)return;
 const box=document.createElement("fieldset");box.className="admin-field-wide cms-layout-editor";box.dataset.renewalLayoutEditor="true";
 const legend=document.createElement("legend");legend.textContent="公式HP構成管理（TOP）";
 const note=document.createElement("p");note.className="small";note.textContent="有効にするとTOP構成が旧トップページ非表示設定より優先されます。必須導線は非表示不可。バナーは掲載期間内のみ、企画・作品は対応機能の公開後に表示します。保存・公開するまで反映されません。";
 const enabled=document.createElement("input");enabled.type="checkbox";enabled.dataset.layoutEnabled="true";
 const label=document.createElement("label");label.append(enabled,document.createTextNode(" 新しいTOP構成を使用する"));
 const names={hero:"メインビジュアル",banners:"メインバナー",today:"本日の配信予定",events:"参加イベント",members:"メンバー",news:"NEWS",schedule:"配信予定",projects:"公式企画（準備中）",contents:"作品（準備中）",about:"ABOUT",join:"参加案内"};
 const source=item.renewalCms,valid=!renewalCmsError(source),initial=valid?source?.layout:null;
 enabled.checked=!!initial;
 const order=[...(initial?.order||RENEWAL_CMS_SECTIONS)],hidden=new Set(initial?.hidden||[]);
 const list=document.createElement("ol");list.className="cms-layout-list";
 const warning=document.createElement("p");warning.className="small";warning.textContent=valid?"":"既存の共通設定が不正です。変更せずに修正が必要です。";
 const render=()=>{
  list.replaceChildren();
  order.forEach((key,i)=>{
   const li=document.createElement("li");li.dataset.layoutSection=key;
   const title=document.createElement("strong");title.textContent=names[key];
   const controls=document.createElement("div");controls.className="cms-layout-controls";
   const required=RENEWAL_CMS_REQUIRED.includes(key);
   const visibility=document.createElement("label"),check=document.createElement("input");check.type="checkbox";check.checked=!hidden.has(key);check.disabled=!enabled.checked||required||!valid;check.dataset.layoutVisible=key;visibility.append(check,document.createTextNode(required?" 必須":" 表示"));check.onchange=()=>{if(check.checked)hidden.delete(key);else hidden.add(key);formDirty=true};
   const move=delta=>{const target=i+delta;if(target<1||target>=order.length||i===0)return;[order[i],order[target]]=[order[target],order[i]];formDirty=true;render();const next=list.querySelector('[data-layout-section="'+key+'"] [data-layout-move="'+delta+'"]');if(next&&!next.disabled)next.focus();else list.querySelector('[data-layout-section="'+key+'"] button:not(:disabled)')?.focus()};
   for(const [delta,text] of [[-1,"上へ"],[1,"下へ"]]){const b=document.createElement("button");b.type="button";b.className="admin-small-button";b.textContent=text;b.dataset.layoutMove=String(delta);b.setAttribute("aria-label",names[key]+" "+text);b.disabled=!enabled.checked||!valid||i===0||i+delta<1||i+delta>=order.length;b.onclick=()=>move(delta);controls.append(b)}
   controls.append(visibility);li.append(title,controls);list.append(li);
  });
 };
 enabled.disabled=!valid;enabled.onchange=()=>{formDirty=true;render()};
 const reset=document.createElement("button");reset.type="button";reset.className="admin-small-button";reset.textContent="標準の順序に戻す";reset.disabled=!valid;reset.onclick=()=>{order.splice(0,order.length,...RENEWAL_CMS_SECTIONS);hidden.clear();formDirty=true;render()};
 box.append(legend,note,label,warning,list,reset);fields.prepend(box);render();
 box.readLayout=()=>({changed:valid,layout:enabled.checked?{order:[...order],hidden:order.filter(k=>hidden.has(k))}:undefined});
}
function renewalLayoutForSave(config,editor){
 const original=config===undefined?undefined:JSON.parse(JSON.stringify(config));
 if(!editor?.changed)return original;
 if(editor.layout)return {...(original||{version:1}),layout:editor.layout};
 if(original){delete original.layout;if(Object.keys(original).length===1&&original.version===1)return undefined}
 return original;
}


/* Phase 2-C: approved public banners, managed with the site settings draft. */
function setupRenewalBannerEditor(form,item){
 const fields=form.querySelector("#form-fields");if(!fields)return;
 const box=document.createElement("fieldset");box.className="admin-field-wide cms-layout-editor";box.dataset.renewalBannerEditor="true";
 const legend=document.createElement("legend");legend.textContent="メインバナー管理";
 const note=document.createElement("p");note.className="small";note.textContent="最大12件。画像ライブラリの assets/images/home/ の公開済み画像パスを指定。新規画像はポータルで提出・承認してください。開始・終了は日本時間（終了時刻は含まない）。公開後は期間外でもデータ・画像を第三者が取得できます。解禁前情報・非公開素材は登録しないでください。";
 const valid=!renewalCmsError(item.renewalCms),list=document.createElement("div");list.className="cms-banner-list";
 const add=document.createElement("button");add.type="button";add.className="btn secondary";add.textContent="＋ バナーを追加";add.dataset.bannerAdd="true";add.disabled=!valid;
 const sync=()=>{add.disabled=!valid||list.children.length>=12;};
 function row(b={}){
  const card=document.createElement("section");card.className="cms-banner-row";card.dataset.bannerRow="true";
  const input=(key,label,type,value,max)=>{const wrapper=document.createElement("label");wrapper.textContent=label;const el=document.createElement("input");el.type=type;el.dataset.bannerField=key;el.value=value??"";if(max)el.maxLength=max;if(type==="datetime-local")el.step="1";if(type==="number"){el.min="0";el.max="9999";el.step="1"}el.disabled=!valid;wrapper.append(el);card.append(wrapper);return el};
  const id=input("id","バナーID（半角英数字・ハイフン）","text",b.id||"banner-"+crypto.randomUUID(),64);id.readOnly=true;
  input("title","タイトル","text",b.title,120);input("alt","画像の代替テキスト","text",b.alt,200);
  const image=input("image","画像パス（assets/images/home/）","text",b.image,240);
  const preview=document.createElement("div");preview.className="cms-banner-preview";const show=()=>{preview.replaceChildren();if(cmsSafeImage(image.value.trim())){const img=document.createElement("img");img.src=image.value.trim();img.alt="バナー画像プレビュー";img.addEventListener("error",()=>{preview.textContent="画像未反映・取得不可"},{once:true});preview.append(img)}};image.addEventListener("input",show);show();card.append(preview);
  const portalLink=document.createElement("a");portalLink.href=CMS_MEDIA_PORTAL;portalLink.target="_blank";portalLink.rel="noopener noreferrer";portalLink.className="btn secondary";portalLink.textContent="ポータル画像管理を開く（公開後、上の画像パス欄に登録）";card.append(portalLink);
  input("url","リンク先（公開ページ名またはHTTPS URL）","text",b.url,2048);
  input("sortOrder","表示順（小さい数が先）","number",b.sortOrder??list.children.length*10+10);
  input("startAt","掲載開始（日本時間）","datetime-local",cmsJstInput(b.startAt));
  input("endAt","掲載終了（日本時間）","datetime-local",cmsJstInput(b.endAt));
  const approval=document.createElement("label"),check=document.createElement("input");check.type="checkbox";check.dataset.bannerField="published";check.checked=b.published===true;check.disabled=!valid;approval.append(check,document.createTextNode(" 掲載許諾・公開承認済み（期間外も公開可能）"));card.append(approval);
  const remove=document.createElement("button");remove.type="button";remove.className="admin-small-button danger";remove.textContent="掲載登録を削除";remove.dataset.bannerRemove="true";remove.disabled=!valid;remove.onclick=()=>{if(imageBusy||publishing)return;card.remove();formDirty=true;sync()};card.append(remove);list.append(card);sync();
 }
 for(const b of valid?item.renewalCms?.banners||[]:[])row(b);
 if(!valid){const warn=document.createElement("p");warn.textContent="既存の共通設定が不正です。修正されるまで編集できません。";box.append(warn)}
 add.onclick=()=>{if(imageBusy||publishing||list.children.length>=12)return;row();formDirty=true;list.lastElementChild.querySelector('[data-banner-field="title"]').focus()};
 box.append(legend,note,list,add);fields.prepend(box);
 box.readBanners=()=>valid?[...list.children].map(card=>{const val=k=>card.querySelector('[data-banner-field="'+k+'"]').value.trim();return {id:val("id"),title:val("title"),alt:val("alt"),image:val("image"),url:val("url"),sortOrder:val("sortOrder")===""?null:Number(val("sortOrder")),startAt:cmsJstToUtc(val("startAt")),endAt:cmsJstToUtc(val("endAt")),published:card.querySelector('[data-banner-field="published"]').checked}}):undefined;
}


/* Phase 2-D: allowlisted seasonal themes; no custom CSS or scripts. */
function setupRenewalThemeEditor(form,item){
 const fields=form.querySelector("#form-fields");if(!fields)return;
 const box=document.createElement("fieldset");box.className="admin-field-wide cms-layout-editor";box.dataset.renewalThemeEditor="true";
 const legend=document.createElement("legend");legend.textContent="季節限定デザイン・テーマ管理";
 const note=document.createElement("p");note.className="small";note.textContent="最大12件。日本時間で適用期間を設定します。期間の重複は不可。該当なしは通常デザインに戻ります。端末・閲覧者のライト／ダーク設定は変更しません。保存・公開後に有効になります。";
 const names={spring:"春",summer:"夏",autumn:"秋",winter:"冬"};
 const valid=!renewalCmsError(item.renewalCms),list=document.createElement("div");list.className="cms-season-list";
 const add=document.createElement("button");add.type="button";add.className="btn secondary";add.textContent="＋ 季節テーマを追加";add.dataset.themeAdd="true";
 const sync=()=>{add.disabled=!valid||list.children.length>=12};
 function row(t={}){
  const card=document.createElement("section");card.className="cms-season-row";card.dataset.themeRow="true";card.dataset.themeId=t.id||"season-"+crypto.randomUUID();
  const wrap=(label,el)=>{const w=document.createElement("label");w.textContent=label;w.append(el);card.append(w)};
  const select=document.createElement("select");select.dataset.themeField="theme";select.disabled=!valid;
  for(const name of RENEWAL_CMS_THEMES){const o=document.createElement("option");o.value=name;o.textContent=names[name];select.append(o)}select.value=t.theme||"spring";wrap("季節テーマ",select);
  const preview=document.createElement("div");preview.className="cms-season-preview";preview.dataset.themePreview=select.value;preview.textContent="POPPŌ / "+names[select.value];select.onchange=()=>{preview.dataset.themePreview=select.value;preview.textContent="POPPŌ / "+names[select.value];formDirty=true};card.append(preview);
  for(const [key,label] of [["startAt","適用開始（日本時間）"],["endAt","適用終了（日本時間）"]]){const el=document.createElement("input");el.type="datetime-local";el.step="1";el.dataset.themeField=key;el.value=cmsJstInput(t[key]);el.disabled=!valid;wrap(label,el)}
  const approval=document.createElement("input");approval.type="checkbox";approval.dataset.themeField="published";approval.checked=t.published===true;approval.disabled=!valid;wrap("公開承認済み",approval);
  const remove=document.createElement("button");remove.type="button";remove.className="admin-small-button danger";remove.textContent="テーマ設定を削除";remove.dataset.themeRemove="true";remove.disabled=!valid;remove.onclick=()=>{if(imageBusy||publishing)return;card.remove();formDirty=true;sync()};card.append(remove);list.append(card);sync();
 }
 for(const t of valid?item.renewalCms?.themes||[]:[])row(t);
 if(!valid){const p=document.createElement("p");p.textContent="既存の共通設定が不正です。修正されるまで編集できません。";box.append(p)}
 add.onclick=()=>{if(imageBusy||publishing||list.children.length>=12)return;row();formDirty=true;list.lastElementChild.querySelector("select").focus()};
 box.append(legend,note,list,add);fields.prepend(box);sync();
 box.readThemes=()=>valid?[...list.children].map(card=>{const field=k=>card.querySelector('[data-theme-field="'+k+'"]');return {id:card.dataset.themeId,theme:field("theme").value,startAt:cmsJstToUtc(field("startAt").value),endAt:cmsJstToUtc(field("endAt").value),published:field("published").checked}}):undefined;
}

// M13 F2: structured local work draft editor, published only by the existing CMS action.
function setupMemberWorksEditor(form,item){
 const target=form.querySelector('[data-profile-group="10"]');if(!target)return;
 const box=document.createElement("fieldset");box.className="admin-field-wide";box.dataset.memberWorksEditor="true";
 const legend=document.createElement("legend");legend.textContent="作品一覧（最大50件）";
 const note=document.createElement("p");note.className="small";note.textContent="作品は本人の掲載許諾と権利を確認して登録してください。公開操作後は非表示・未来日の作品もGitHub公開リポジトリに保存されます。未解禁・機密情報は登録しないでください。";
 const valid=!memberWorksError(item.works),rows=valid?JSON.parse(JSON.stringify(item.works||[])):[];
 const list=document.createElement("div"),summary=document.createElement("p");summary.setAttribute("role","status");
 const add=document.createElement("button");add.type="button";add.className="btn secondary";add.dataset.workAdd="true";add.textContent="＋ 作品を追加";
 const confirmLabel=document.createElement("label"),confirmation=document.createElement("input");confirmation.type="checkbox";confirmation.dataset.workConfirm="true";confirmLabel.append(confirmation,document.createTextNode("作品の変更内容・掲載権利・公開範囲を確認しました"));
 const dirty=()=>{confirmation.checked=false;formDirty=true;sync()};
 const sync=()=>{summary.textContent=valid?"登録作品 "+rows.length+" / 50件":"既存作品データが不正です。上書きせず運営に確認してください。";add.disabled=!valid||rows.length>=50;confirmation.disabled=!valid;};
 const render=()=>{
  list.replaceChildren();
  rows.forEach((row,index)=>{
   const card=document.createElement("fieldset");card.dataset.workRow=row.id;card.className="admin-choice-group admin-field-wide";
   const heading=document.createElement("legend");heading.textContent="作品 "+(index+1);card.append(heading);
   for(const [key,label,type,max] of [["category","カテゴリー","select",0],["title","作品名","text",120],["description","説明","textarea",1000],["date","公開日","date",0],["url","作品URL（HTTPS）","url",500],["published","サイトに掲載する","checkbox",0]]){
    const l=document.createElement("label");l.textContent=label;
    const el=document.createElement(type==="select"?"select":type==="textarea"?"textarea":"input");el.dataset.workField=key;
    if(type==="select")for(const [value,name] of Object.entries(MEMBER_WORK_CATEGORIES))el.append(new Option(name,value));
    else if(type!=="textarea")el.type=type;
    if(max)el.maxLength=max;
    if(type==="checkbox")el.checked=row[key];else el.value=row[key]||"";
    el.addEventListener("input",()=>{row[key]=type==="checkbox"?el.checked:el.value;dirty()});l.append(el);card.append(l);
   }
   const thumbnailLabel=document.createElement("label"),thumbnailInput=document.createElement("input");thumbnailLabel.textContent="サムネイル画像（任意・承認済み公開パス）";thumbnailInput.type="text";thumbnailInput.dataset.workField="thumbnailImage";thumbnailInput.value=row.thumbnailImage||"";thumbnailInput.placeholder="assets/images/common/…";thumbnailInput.addEventListener("input",()=>{const value=thumbnailInput.value.trim();if(value)row.thumbnailImage=value;else delete row.thumbnailImage;dirty()});thumbnailLabel.append(thumbnailInput);card.append(thumbnailLabel);
   const mediaLink=document.createElement("a");mediaLink.href=CMS_MEDIA_PORTAL;mediaLink.target="_blank";mediaLink.rel="noopener noreferrer";mediaLink.className="btn secondary";mediaLink.textContent="ポータル画像管理（共通）を開く";card.append(mediaLink);
   const mediaNote=document.createElement("small");mediaNote.textContent="共通フォルダで画像の提出・承認を行い、表示された公開パスを登録してください。公開時に画像の存在を確認します。";card.append(mediaNote);
   const remove=document.createElement("button");remove.type="button";remove.className="admin-small-button danger";remove.dataset.workRemove="true";remove.textContent="登録を削除";remove.onclick=()=>{if(imageBusy||publishing)return;rows.splice(index,1);dirty();render()};card.append(remove);list.append(card);
  });sync();
 };
 add.onclick=()=>{if(imageBusy||publishing||!valid||rows.length>=50)return;rows.push({id:crypto.randomUUID(),category:"video",title:"",description:"",date:"",url:"",published:false});dirty();render();list.lastElementChild?.querySelector('[data-work-field="title"]')?.focus()};
 box.readWorks=()=>valid?rows.map(row=>({...row,title:row.title.trim(),description:row.description.replace(/\r\n/g,"\n").trim(),url:row.url.trim()})):item.works;
 box.worksConfirmed=()=>confirmation.checked;
 box.append(legend,note,summary,list,add,confirmLabel);target.append(box);render();
}

function renderForm(item={}){
 const form=$("content-form");form.reset();if(current==="talents")item=normalizedMemberProfile(item);const groups=[["基本情報","name nameEn id cohort memberDisplayOrder isManagement managementSortOrder roles affiliationAgency activityStatus"],["画像・カラー","iconImage avatarImages imageColor"],["自己紹介","catchphrase bio likes"],["記念日","birthday debutDate joinDate anniversaries"],["配信活動","tags regularSchedule achievements"],["ファン情報","fanName oshiMark streamTag fanArtTag"],["公式リンク","links"],["公開設定","published isRetired hideNewMemberBadge hiddenSections"],["ボイス","voiceIntro voiceIntroText voiceGreeting voiceGreetingText"],["翻訳管理",""],["作品管理",""]];
 const fields=$("form-fields"),tabs=$("cms-profile-tabs");tabs.hidden=current!=="talents";tabs.replaceChildren();
 if(current==="talents"){const used=new Set(groups.flatMap(g=>g[1].split(" ")));groups[0][1]+=" "+SCHEMAS[current].filter(f=>!used.has(f[0])).map(f=>f[0]).join(" ");fields.innerHTML=groups.map(([label,keys],i)=>'<section class="cms-profile-group admin-fields" data-profile-group="'+i+'" '+(i?'hidden':'')+'><h3 class="admin-field-wide">'+esc(label)+'</h3>'+keys.split(" ").filter(Boolean).map(key=>SCHEMAS[current].find(f=>f[0]===key)).filter(Boolean).map(fieldHtml).join("")+'</section>').join("");
 const select=i=>{fields.querySelectorAll("[data-profile-group]").forEach((p,j)=>p.hidden=i!==j);Array.from(tabs.children).forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)))};
 groups.forEach(([label],i)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=()=>select(i);tabs.append(b)});select(0);
 }else fields.innerHTML=SCHEMAS[current].map(fieldHtml).join("");
 if(current==="news"&&editing<0){const box=document.createElement("div");box.className="admin-field-wide cms-news-template";box.innerHTML='<label>お知らせテンプレート<select data-news-template><option value="">選択してください</option>'+Object.entries(NEWS_TEMPLATES).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v.label)+'</option>').join("")+'</select></label><button type="button" class="btn secondary" data-apply-news-template>テンプレートを適用</button><small>未入力部分を置き換え、掲載許諾を確認してから公開してください。</small>';fields.prepend(box);box.querySelector("[data-apply-news-template]").onclick=()=>{const t=newsTemplate(box.querySelector("select").value);if(!t)return;const e=form.elements;if((e.namedItem("title").value||e.namedItem("body").value||e.namedItem("summary").value)&&!confirm("タイトル・本文・概要・カテゴリーをテンプレートで置き換えますか？"))return;for(const k of ["title","body","category"])e.namedItem(k).value=t[k];e.namedItem("summary").value="";e.namedItem("published").checked=false;if(!e.namedItem("date").value)e.namedItem("date").value=new Date(Date.now()+9*3600000).toISOString().slice(0,10);formDirty=true;status("テンプレートを適用しました。要入力部分を編集してください。");};}
 const translationTarget=current==="talents"?fields.querySelector('[data-profile-group="9"]'):fields;
 if(translationTarget){translationTarget.insertAdjacentHTML("beforeend",translationEditorHtml(current));if(current==="talents")translationTarget.querySelector("[data-translation-editor]").open=true;}
 if(form._profileInvalidHandler)form.removeEventListener("invalid",form._profileInvalidHandler,true);form._profileInvalidHandler=e=>{const group=e.target.closest("[data-profile-group]");if(group&&group.hidden)tabs.children[Number(group.dataset.profileGroup)]?.click()};form.addEventListener("invalid",form._profileInvalidHandler,true);
 for(const [key,,type] of SCHEMAS[current]){
  const el=form.elements.namedItem(key);if(!el&&!["memberSelect","newsMembers","cohort","cohortPolicy"].includes(type))continue;
  if(type==="newsMembers"){
   const values=Array.isArray(item[key])?item[key].filter(v=>typeof v==="string"):[];
   const options=form.querySelector("[data-related-options]");
   for(const id of values)if(!data.talents.some(t=>t?.id===id)){const label=document.createElement("label"),input=document.createElement("input");input.type="checkbox";input.name=key;input.value=id;label.append(input,document.createTextNode(id+"（登録なし）"));options.append(label)}
   form.querySelectorAll('input[name="memberIds"]').forEach(e=>e.checked=values.includes(e.value));
  }else if(type==="scheduleMember"){
   el.value=item.memberId||"";
  }else if(type==="memberSelect")form.querySelectorAll('input[name="featuredIds"]').forEach(e=>e.checked=(item[key]||[]).includes(e.value));
  else if(type==="newsId")el.value=item.id||crypto.randomUUID();
  else if(type==="newsCategory"){const value=newsCategory(item[key]);if(![...el.options].some(o=>o.value===value))el.append(new Option(value,value));el.value=value;}
  else if(type==="checkbox")el.checked=item[key]===true;
  else if(type==="visibility"){const values=Array.isArray(item[key])?item[key]:[];form.querySelectorAll('input[name="hiddenSections"]').forEach(input=>input.checked=values.includes(input.value))}
  else if(type==="anniversaries"){const rows=Array.isArray(item[key])?item[key]:item.anniversary?[{date:item.anniversary,title:"活動記念日"}]:[];el.value=rows.map(x=>[x.date,x.title].join(" | ")).join("\n")}
  else if(type==="achievements"){el.value=Array.isArray(item[key])?item[key].map(x=>[x.date||"",x.title||"",x.description||""].join(" | ")).join("\n"):(item[key]||"")}
  else if(type==="cohortPolicy"){
   const chosen=openCohorts([item]),active=openCohorts(baseline.settings),inputs=[...form.querySelectorAll('input[name="openCohortChoice"]')];
   const summary=form.querySelector("[data-cohort-policy-current]");summary.textContent="現在の受付中："+(active.join("・")||"なし");
   const update=()=>{for(const input of inputs){input.parentElement.querySelector("[data-cohort-choice-status]").textContent=input.checked?"登録可":"受付終了"}form.querySelector("[data-cohort-policy-count]").textContent="編集中：登録可 "+inputs.filter(input=>input.checked).length+" / "+inputs.length+" 区分"};
   inputs.forEach(input=>{input.checked=chosen.includes(input.value);input.addEventListener("change",update)});update();
  }
  else if(type==="cohort"){const values=cohortValues(item[key]),open=openCohorts(baseline.settings),old=cohortValues(baseline.talents?.find(t=>t.id===item.id)?.cohort);form.querySelectorAll('input[name="cohort"]').forEach(input=>input.checked=values.includes(input.value));const locked=form.querySelector("[data-closed-cohorts]"),retained=old.filter(v=>!open.includes(v));if(locked){locked.hidden=!retained.length;locked.textContent=retained.length?"登録済み（変更不可）："+retained.join("・"):""}const draft=form.querySelector("[data-closed-cohort-draft]"),invalid=values.filter(v=>!open.includes(v)&&!old.includes(v));if(draft){draft.hidden=!invalid.length;draft.textContent=invalid.length?"受付終了後の未公開設定："+invalid.join("・")+" は今回の下書き保存時に解除されます。":""}}

  else if(type==="voice"){el.value=item[key]||"";renderVoiceField(key,el.value,item.id||"")}
  else if(type==="image"){el.value=item[key]||"";renderSingleImage(key,el.value)}
  else if(type==="gallery"){el.value=JSON.stringify(memberLookbook(item));renderGallery(el)}
  else if(type==="tags"||type==="roles")el.value=Array.isArray(item[key])?item[key].join(", "):(item[key]||"");
  else if(type==="links"){const rows=Array.isArray(item[key])?item[key]:[],membership=rows.find(x=>x?.label===REALITY_MEMBERSHIP_LABEL);el.value=rows.filter(x=>x!==membership).map(x=>(x.label||"")+" | "+(x.url||"")).join("\n");const label=document.createElement("label");label.className="admin-field admin-field-wide";label.innerHTML='<span>REALITYメンバーシップURL（任意）</span><input name="reality_membership_url" type="url" maxlength="500" placeholder="https://reality.app/r/membership/…"><small>本人の加入ページURL。未開設・掲載終了の場合は空欄。公式リンクの合計10件に含まれます。</small>';label.querySelector("input").value=membership?.url||"";el.closest("label").before(label);}
  else el.value=item[key]??"";
 }
 if(current==="settings"){setupRenewalThemeEditor(form,item);setupRenewalBannerEditor(form,item);setupRenewalLayoutEditor(form,item)}
 setupTranslationEditor(form,current,item);
 if(current==="talents")setupMemberWorksEditor(form,item);
 if(current==="news"){const date=form.elements.namedItem("date");if(!item.id&&!item.date)date.value=new Date(Date.now()+9*3600000).toISOString().slice(0,10);const body=form.elements.namedItem("body"),summary=form.elements.namedItem("summary");body.rows=10;summary.rows=3;const note=document.createElement("small");note.textContent="空欄の場合、記事一覧・SNS共有用の概要は本文から自動生成します。";summary.closest("label")?.append(note);}
 if(current==="talents"){
 const id=form.elements.namedItem("id");if(id&&editing>=0&&item.id){id.readOnly=true;const hint=form.querySelector("[data-id-hint]");if(hint)hint.textContent="登録済みID（変更不可）。配信予定や関連ニュースとの紐づけに使用します。"}
 const intro=fields.querySelector('[data-profile-group="2"]');if(intro){const p=document.createElement("p");p.className="admin-field-wide admin-form-guide";p.textContent="自己紹介には挨拶・特技・活動目標・本人メッセージなどを自由に記載できます。旧項目の表示対象の情報は自動で引き継がれます。";intro.querySelector("h3")?.after(p)}
 const basics=fields.querySelector('[data-profile-group="0"]');if(basics){const p=document.createElement("p");p.className="admin-field-wide admin-form-guide";p.textContent="活動名とIDが必須です。その他は任意です。分かる情報から登録できます。";basics.querySelector("h3")?.after(p)}
 const images=fields.querySelector('[data-profile-group="1"]');if(images){const p=document.createElement("p");p.className="admin-field-wide admin-form-guide";p.textContent="メンバー一覧とプロフィールの先頭にはアイコンを表示します。LOOKBOOKにはアバターを登録順に表示します。アップロード時点でGitHubに公開されるため、掲載許諾を確認してください。";images.querySelector("h3")?.after(p)}
 const publish=fields.querySelector('[data-profile-group="7"]');if(publish){const p=document.createElement("p");p.className="admin-field-wide admin-form-guide";p.textContent="公開設定は下書きを保存した後、公開操作を行うと公式サイトに反映されます。";publish.querySelector("h3")?.after(p)}
 }
 if(current==="schedule"){
 const ownership=document.createElement("div");ownership.className="admin-field admin-field-wide";
 const note=document.createElement("p");note.textContent=item.scheduleSource==="member"&&item.published===true?"本人管理の予定です。対象メンバーの変更・非公開化・コラボ配信への変更を行うと運営管理へ切り替わります。":"運営管理の予定です。メンバーポータルからは公開中の予定の閲覧のみ可能です。";ownership.append(note);const historyLabel=document.createElement("label"),historySelect=document.createElement("select"),historyNote=document.createElement("small");historyLabel.textContent="コラボ実績の掲載承認";historySelect.name="collabHistoryAction";historySelect.append(new Option(item.collabHistoryApproved===true?"現在の承認を維持（内容変更時は解除）":"未承認のまま","keep"),new Option("開催確認・参加者全員の掲載許諾を確認済みとして承認","approve"),new Option("実績掲載の承認を取り消す","revoke"));historyNote.textContent="前日以前の公開コラボ配信が対象です。内容変更後は再承認が必要です。下書き保存・公開後に反映されます。";historyLabel.append(historySelect,historyNote);ownership.append(historyLabel);
 if(item.scheduleSource==="member"&&item.published===true){const label=document.createElement("label"),check=document.createElement("input");check.type="checkbox";check.name="scheduleTakeOver";label.append(check,document.createTextNode("この予定を運営管理に切り替える（本人の編集・削除を停止）"));ownership.append(label)}
 fields.append(ownership);
 setupScheduleParticipants(form,item);
 const durationField=document.createElement("label");durationField.className="admin-field admin-field-wide";durationField.innerHTML='<span>配信時間（分・任意）</span><input name="scheduleDuration" type="number" min="1" max="1440" step="1"><small>未入力の場合は終了時刻なし。開始時刻を変更すると終了時刻も自動計算されます。</small><output data-schedule-end-preview aria-live="polite"></output>';
 form.elements.namedItem("time").closest("label").after(durationField);
 const durationInput=durationField.querySelector("input"),preview=durationField.querySelector("output"),savedDuration=cmsScheduleDuration(item);durationInput.value=Number.isFinite(savedDuration)?String(savedDuration):"";
 if(Number.isNaN(savedDuration))durationInput.required=true;
 const updateEnd=()=>{try{const next=cmsApplyScheduleDuration({date:form.elements.namedItem("date").value,time:form.elements.namedItem("time").value},durationInput.value);preview.textContent=next.endDate?"終了予定（JST）："+next.endDate+" "+next.endTime:"終了時刻未指定";}catch{preview.textContent="配信日・開始時刻・配信時間を確認してください。"}};
 durationInput.addEventListener("input",updateEnd);for(const key of ["date","time"])form.elements.namedItem(key).addEventListener("input",updateEnd);updateEnd();
 }
 const color=form.elements.namedItem("imageColor"),picker=form.querySelector("[data-theme-picker]");if(color&&picker){const preview=form.querySelector("[data-theme-preview]"),label=form.querySelector("[data-theme-label]");const sync=()=>{const p=applyMemberPalette(preview,color.value);picker.value=p.base;label.textContent=color.value&&!/^#[0-9a-f]{6}$/i.test(color.value)?"#RRGGBB 形式で入力してください":color.value?p.base.toUpperCase():"標準色 "+p.base.toUpperCase()};sync();color.addEventListener("input",sync);picker.addEventListener("input",()=>{color.value=picker.value;color.dispatchEvent(new Event("input",{bubbles:true}))});form.querySelector("[data-theme-clear]").onclick=()=>{color.value="";color.dispatchEvent(new Event("input",{bubbles:true}))}}
 document.getElementById("admin-live-profile")?.remove();
 if(current==="talents"){const box=document.createElement("details");box.id="admin-live-profile";box.className="cms-overview-panel";box.style.marginBlock="12px";box.innerHTML='<summary>入力状況・簡易プレビュー</summary><strong data-profile-preview-name></strong><p data-profile-preview-caption></p><p data-profile-preview-meta></p><p data-profile-preview-state></p><label>プロフィール入力状況 <progress max="10" value="0"></progress></label><p data-profile-preview-score></p><small>未入力の目安：<span data-profile-preview-missing></span>。すべての項目が必須ではありません。公開ページの表示は別途プレビューで確認してください。</small>';fields.before(box);updateProfileSummary()}
 $("editor-title").textContent=LABELS[current]+"を"+(editing<0?"登録":"編集");
 $("save-button").textContent="下書きを保存";
 $("publish-description").textContent=LABELS[current]+"のデータ "+data[current].length+"件をGitHubへ公開します。";
}
function summary(item){
 if(singleton(current))return LABELS[current];
 if(current==="talents")return [item.name].filter(Boolean).join(" / ");
 if(current==="schedule")return [item.date,item.time,item.endTime?(item.endDate===item.date?"〜"+item.endTime:"〜"+item.endDate+" "+item.endTime):"",scheduleFormat(item)==="collab"?"コラボ配信":"",scheduleParticipants(item,data.talents,false).map(p=>p.name).join("・")||item.talent,item.title].filter(Boolean).join("　");
 return [item.date,item.title].filter(Boolean).join("　");
}

// M7-6: count only existing source fields, not unused optional inputs.
function translationCoverage(kind,item,lang){
 const fields=(TRANSLATION_FIELDS[kind]||[]).filter(([key])=>typeof item?.[key]==="string"&&item[key].trim());
 const missing=fields.filter(([key])=>typeof item.translations?.[lang]?.[key]!=="string"||!item.translations[lang][key].trim());
 return {total:fields.length,filled:fields.length-missing.length,missing:missing.map(([,label])=>label)};
}
function translationReport(dataset,lang){
 const rows=[];
 for(const kind of Object.keys(TRANSLATION_FIELDS))for(const item of dataset[kind]||[]){
  if(!item||item.published!==true)continue;
  const coverage=translationCoverage(kind,item,lang);
  if(coverage.total)rows.push({kind,name:item.name||item.title||LABELS[kind],...coverage});
 }
 return {rows,total:rows.reduce((n,r)=>n+r.total,0),filled:rows.reduce((n,r)=>n+r.filled,0)};
}
function renderTranslationDashboard(){
 const target=$("cms-translation-report");if(!target)return;
 const selected=target.querySelector("select")?.value||"en";
 const open=target.querySelector("details")?.open||false;
 const report=translationReport(data,selected);
 const pct=r=>r.total?Math.round(100*r.filled/r.total)+"%":"対象なし";
 const summary=TRANSLATION_LANGUAGES.map(([lang,label])=>{
  const draft=translationReport(data,lang),live=translationReport(baseline,lang);
  return '<tr><th scope="row">'+esc(label)+'</th><td>'+esc(pct(live))+' ('+live.filled+'/'+live.total+')</td><td>'+esc(pct(draft))+' ('+draft.filled+'/'+draft.total+')</td></tr>';
 }).join("");
 const groups=Object.keys(TRANSLATION_FIELDS).map(kind=>{
  const rows=report.rows.filter(r=>r.kind===kind),total=rows.reduce((n,r)=>n+r.total,0),filled=rows.reduce((n,r)=>n+r.filled,0);
  return '<tr><th scope="row">'+esc(LABELS[kind])+'</th><td>'+esc(pct({total,filled}))+'</td><td>'+filled+'/'+total+'</td></tr>';
 }).join("");
 const missing=report.rows.filter(r=>r.missing.length);
 target.innerHTML='<p class="small">公開設定のデータのみ集計します。公開済みは最後に読み込んだ公開データです。非公開項目や固有名詞も、原文があれば集計に含まれます。</p><div class="cms-translation-table"><table><caption>言語別登録率</caption><thead><tr><th>言語</th><th>公開済み</th><th>編集中</th></tr></thead><tbody>'+summary+'</tbody></table></div><label class="admin-translation-language">詳細を表示する言語<select>'+TRANSLATION_LANGUAGES.map(([lang,label])=>'<option value="'+lang+'" '+(lang===selected?'selected':'')+'>'+esc(label)+'</option>').join("")+'</select></label><div class="cms-translation-table"><table><caption>コンテンツ別登録率（編集中）</caption><thead><tr><th>分類</th><th>登録率</th><th>登録済み／対象</th></tr></thead><tbody>'+groups+'</tbody></table></div><details '+(open?'open':'')+'><summary>未翻訳項目の詳細（'+missing.length+'件のデータ）</summary>'+ (missing.length?missing.map(row=>'<div class="cms-translation-missing"><strong>'+esc(LABELS[row.kind]+"｜"+row.name)+'</strong><small>'+row.filled+'/'+row.total+' 項目</small><p>'+esc(row.missing.join("・"))+'</p><button type="button" class="btn secondary" data-cms-jump="'+row.kind+'">編集カテゴリへ →</button></div>').join(""):'<p>未翻訳項目はありません（対象データがない場合を含む）。</p>')+'</details>';
 target.querySelector("select").addEventListener("change",renderTranslationDashboard);
}
function renderDashboard(){
 renderTranslationDashboard();
 const metrics=$("cms-metrics");if(!metrics)return;
 const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 const members=data.talents.filter(Boolean),cohorts=new Map();
 for(const t of members){const groups=Array.isArray(t.cohort)?t.cohort:t.cohort?[t.cohort]:[];for(const g of new Set(groups.filter(Boolean).length?groups.filter(Boolean):["未設定"]))cohorts.set(g,(cohorts.get(g)||0)+1)}
 const upcoming=data.schedule.filter(s=>s&&s.date>=today).sort((a,b)=>(a.date+" "+(a.time||"")).localeCompare(b.date+" "+(b.time||"")));
 const dates=nextAnniversaryEvents(anniversaryRecords(members,data.settings),today).map(e=>({date:e.date,label:e.title,name:e.name,published:true}));
 const state=x=>x.published===true?"公開設定":"非公開";
 const rows=(items,fn,empty)=>items.length?items.slice(0,5).map(fn).join(""):'<p class="admin-empty">'+empty+'</p>';
 metrics.innerHTML=Object.keys(FILES).filter(k=>!singleton(k)).map(k=>{const total=data[k].length,pub=data[k].filter(x=>x?.published===true).length,live=(baseline[k]||[]).filter(x=>x?.published===true).length;return '<div class="cms-metric"><span>'+LABELS[k]+'</span><strong>'+total+'<small>件登録</small></strong><small>公開データ '+live+'件 / 編集中の公開設定 '+pub+'件</small></div>'}).join("");
 const detail=$("cms-overview");if(!detail)return;
 detail.innerHTML='<section class="cms-overview-panel"><h3>期生別メンバー数</h3>'+rows([...cohorts].sort((a,b)=>String(a[0]).localeCompare(String(b[0]),"ja",{numeric:true})),([g,n])=>'<div class="cms-overview-row"><span>'+esc(g)+'</span><strong>'+n+' 名</strong></div>',"登録メンバーなし")+'<small>複数期生はそれぞれに集計します（最大5区分表示）。</small></section><section class="cms-overview-panel"><h3>直近の配信予定</h3>'+rows(upcoming,s=>'<div class="cms-overview-row"><div><small>'+esc(s.date)+' '+esc(s.time)+'</small><strong>'+esc(s.title)+'</strong><small>'+esc(scheduleParticipants(s,data.talents,false).map(p=>p.name).join("・")||s.talent)+'</small></div><span>'+state(s)+'</span></div>',"今後の配信予定はありません")+'</section><section class="cms-overview-panel"><h3>これからの公開設定の記念日</h3>'+rows(dates,d=>'<div class="cms-overview-row"><div><small>'+esc(d.date)+'</small><strong>'+esc(d.name)+'</strong><small>'+esc(d.label)+'</small></div><span>'+state(d)+'</span></div>',"登録された記念日はありません")+'</section>';
}

function canonical(v){return JSON.stringify(v,(_,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x)}
function changes(kind,after=data[kind],before=baseline[kind]||[]){
 const key=x=>singleton(kind)?"settings":kind==="schedule"?(x.id?"id:"+x.id:"legacy:"+canonical([x.date,x.time,x.talent,x.title])):String(x.id||"");
 const groups=a=>{const m=new Map();for(const x of a){const k=key(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m};
 const old=groups(before),next=groups(after),out=[];
 for(const k of new Set([...old.keys(),...next.keys()])){
 const a=[...(old.get(k)||[])],b=[...(next.get(k)||[])];
 for(let i=a.length-1;i>=0;i--){const j=b.findIndex(x=>canonical(x)===canonical(a[i]));if(j>=0){a.splice(i,1);b.splice(j,1)}}
 while(a.length&&b.length)out.push({type:"変更",before:a.shift(),after:b.shift()});
 for(const x of a)out.push({type:"削除",before:x});for(const x of b)out.push({type:"新規",after:x});
 }return out;
}
function renderChanges(){
 const panel=$("cms-changes");if(!panel)return;
 const list=changes(current),name=x=>x.name||x.title||x.id||LABELS[current];
 const title=$("cms-changes-title");if(title)title.textContent="未公開の変更内容（"+list.length+"件）";
 const draft=$("cms-draft-summary");if(draft){const pending=Object.keys(FILES).map(k=>[k,changes(k).length]).filter(([,n])=>n>0);draft.replaceChildren();const label=document.createElement("strong");label.textContent=pending.length?"保存済み・未公開の変更 "+pending.reduce((n,x)=>n+x[1],0)+"件":"保存済み・未公開の変更はありません";draft.append(label);for(const [k,n] of pending){const button=document.createElement("button");button.type="button";button.dataset.cmsJump=k;button.className="btn secondary";button.textContent=LABELS[k]+" "+n+"件 →";draft.append(button)}}
 const counts=Object.keys(FILES).map(k=>LABELS[k]+" "+changes(k).length+"件").join(" / ");
 panel.innerHTML='<p>'+esc(counts)+'</p><h3>'+esc(LABELS[current])+'：変更 '+list.length+'件</h3>'+ (list.length?list.map(d=>{const a=d.before||{},b=d.after||{},keys=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>canonical(a[k])!==canonical(b[k]));return '<details class="cms-change-row"><summary>'+esc(d.type+"｜"+name(d.after||d.before))+'</summary>'+keys.map(k=>'<div class="cms-change-field"><strong>'+esc(SCHEMAS[current].find(f=>f[0]===k)?.[1]||k)+'</strong><div><small>変更前</small><pre>'+esc(a[k]===undefined?"（なし）":JSON.stringify(a[k],null,2))+'</pre></div><div><small>変更後</small><pre>'+esc(b[k]===undefined?"（なし）":JSON.stringify(b[k],null,2))+'</pre></div></div>').join("")+'</details>'}).join(""):'<p>保存済みの変更はありません。</p>');
}
// LF01-LF03: CMS must not take ownership of generated occurrences or erase tombstones.
const recurringMetadataKeys=["recurrenceKey","recurrenceRuleRevision","recurrenceAuthorityEpoch","recurrenceCancelled","recurrenceLifecycleCancelled","recurrenceEdited"];
const isRecurringProtected=s=>!!s&&(s.scheduleSource==="recurring"||recurringMetadataKeys.some(k=>Object.hasOwn(s,k)));
const recurringProtectionMessage="定時配信の変更・中止はメンバーポータルで行ってください。CMSでは自動登録データを変更・削除できません。";
function scheduleSourceError(s){
 const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
 const day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
 const time=v=>typeof v==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
 const owner=typeof s.memberId==="string"&&!!s.memberId&&uuid(s.id);
 if(s.scheduleSource==="recurring"){
  const [rule,date,...rest]=typeof s.recurrenceKey==="string"?s.recurrenceKey.split(":"):[];
  const minutes=(Date.parse(s.endDate+"T"+s.endTime+":00+09:00")-Date.parse(s.date+"T"+s.time+":00+09:00"))/60000;
  const valid=owner&&/^[A-Za-z0-9_-]{1,64}$/.test(s.memberId)&&uuid(rule)&&day(date)&&!rest.length&&Number.isSafeInteger(s.recurrenceRuleRevision)&&s.recurrenceRuleRevision>=1&&(s.recurrenceAuthorityEpoch===undefined||Number.isSafeInteger(s.recurrenceAuthorityEpoch)&&s.recurrenceAuthorityEpoch>=0)&&day(s.date)&&day(s.endDate)&&time(s.time)&&time(s.endTime)&&Number.isInteger(minutes)&&minutes>=15&&minutes<=1440&&(s.format===undefined||s.format==="solo")&&(s.memberIds===undefined||Array.isArray(s.memberIds)&&s.memberIds.length===1&&s.memberIds[0]===s.memberId)&&(s.guests===undefined||Array.isArray(s.guests)&&s.guests.length===0)&&["recurrenceCancelled","recurrenceLifecycleCancelled","recurrenceEdited"].every(k=>s[k]===undefined||typeof s[k]==="boolean")&&(s.published===true&&s.recurrenceCancelled!==true&&s.recurrenceLifecycleCancelled!==true||s.published===false&&s.recurrenceCancelled===true)&&(s.recurrenceLifecycleCancelled!==true||s.recurrenceCancelled===true);
  return valid?"":"定時配信の管理情報が不正です";
 }
 if(isRecurringProtected(s))return "定時配信の管理情報と管理区分が一致しません";
 if(s.scheduleSource===undefined||s.scheduleSource==="admin")return "";
 if(s.scheduleSource==="member"&&owner&&s.published===true)return "";
 return "配信予定の管理区分が不正です";
}
function recurringChangeError(before,after){
 const protectedRows=rows=>rows.filter(isRecurringProtected).map(canonical).sort();
 return canonical(protectedRows(before))===canonical(protectedRows(after))?"":recurringProtectionMessage;
}
// LF08: the recurring publisher rejects missing or duplicate schedule identifiers.
function cmsScheduleIdentityError(s,ids,keys){
 if(typeof s.id!=="string"||!/^[A-Za-z0-9_-]+$/.test(s.id))return "配信予定IDが未設定または不正です";
 if(ids.has(s.id))return "配信予定IDが重複しています";
 ids.add(s.id);
 if(s.recurrenceKey!==undefined){
  if(typeof s.recurrenceKey!=="string"||keys.has(s.recurrenceKey))return "定時配信の識別キーが不正または重複しています";
  keys.add(s.recurrenceKey);
 }
 return "";
}
// LF04: store wall-clock endpoints in JST; no browser timezone dependence.
function cmsScheduleStart(s){
 if(typeof s.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s.date)||typeof s.time!=="string"||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.time))return NaN;
 const n=Date.parse(s.date+"T"+s.time+":00Z");
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,16)===s.date+"T"+s.time?n:NaN;
}
function cmsScheduleDuration(s){
 if(s.endDate===undefined&&s.endTime===undefined)return null;
 const minutes=(cmsScheduleStart({date:s.endDate,time:s.endTime})-cmsScheduleStart(s))/60000;
 return Number.isInteger(minutes)&&minutes>=1&&minutes<=1440?minutes:NaN;
}
function cmsScheduleTimeError(s){
 if(!Number.isFinite(cmsScheduleStart(s)))return "配信日・開始時刻が不正です";
 if(Number.isNaN(cmsScheduleDuration(s)))return "終了時刻は開始から1〜1440分以内にしてください";
 return "";
}
function cmsApplyScheduleDuration(s,value){
 const next={...s},start=cmsScheduleStart(s);
 if(!Number.isFinite(start))throw Error("配信日・開始時刻が不正です");
 if(value===""){delete next.endDate;delete next.endTime;return next;}
 if(typeof value!=="string"||!/^[1-9]\d{0,3}$/.test(value)||Number(value)>1440)throw Error("配信時間は1〜1440分で指定してください");
 const end=new Date(start+Number(value)*60000).toISOString();
 if(end.length!==24)throw Error("終了日が不正です");
 next.endDate=end.slice(0,10);next.endTime=end.slice(11,16);
 return next;
}
// Missing/unknown ownership is administrative, never implicitly member-editable.
function scheduleSourceForSave(previous,next,takeOver){
 return previous?.scheduleSource==="member"&&previous.published===true&&next.published===true&&typeof previous.memberId==="string"&&previous.memberId&&previous.memberId===next.memberId&&scheduleFormat(next)==="solo"&&!takeOver?"member":"admin";
}
// Retain the original array index after filtering and sorting to keep edit/delete targets correct.
function adminListRows(kind,items,before,options={}){
 const {term="",visibility="",period="",sort="default",changedOnly=false,today=""}=options;
 const original=new Map(),key=x=>kind==="schedule"?(x.id?"id:"+x.id:"legacy:"+canonical([x.date,x.time,x.talent,x.title])):singleton(kind)?"settings":String(x.id||"");
 for(const x of before||[]){const k=key(x);if(!original.has(k))original.set(k,[]);original.get(k).push(x)}
 const normalize=v=>String(v??"").normalize("NFKC").toLocaleLowerCase("ja-JP").trim();
 const terms=normalize(term).split(/\s+/).filter(Boolean);
 const date=x=>kind==="talents"?x.joinDate||"":x.date||"";
 const rows=items.map((item,i)=>{const old=original.get(key(item))||[];return {item,i,change:old.length?(old.some(x=>canonical(x)===canonical(item))?"":"変更"):"追加"}}).filter(({item,change})=>(!visibility||(visibility==="retired"?kind==="talents"&&item.isRetired===true:visibility==="current"?kind==="talents"&&item.isRetired!==true:(item.published===true)===(visibility==="yes")))&&(!changedOnly||change)&&(!period||kind!=="schedule"||period==="upcoming"&&item.date>=today||period==="past"&&item.date<today)&&terms.every(t=>normalize(JSON.stringify(item)).includes(t)));
 const cmp=(a,b)=>String(date(a.item)).localeCompare(String(date(b.item)))||String(a.item.time||"").localeCompare(String(b.item.time||""));
 if(sort==="name")rows.sort((a,b)=>String(a.item.name||a.item.title||"").localeCompare(String(b.item.name||b.item.title||""),"ja")||a.i-b.i);
 else if(sort==="new"||sort==="old")rows.sort((a,b)=>Number(!date(a.item))-Number(!date(b.item))||(sort==="new"?-cmp(a,b):cmp(a,b))||a.i-b.i);
 else if(kind==="schedule")rows.sort((a,b)=>Number(a.item.date<today)-Number(b.item.date<today)||(a.item.date<today?-cmp(a,b):cmp(a,b))||a.i-b.i);
 else if(kind==="news")rows.sort((a,b)=>-cmp(a,b)||a.i-b.i);
 else if(kind==="talents")rows.sort((a,b)=>Number(a.item.isRetired===true)-Number(b.item.isRetired===true)||memberDisplayRank(a.item)-memberDisplayRank(b.item)||a.i-b.i);
 return rows;
}
// Bulk edits only touch explicitly selected editorial fields. Management and retirement remain individual settings.
function buildMemberBulk(items,ids,patch,open){
 const wanted=new Set(ids);if(!wanted.size||wanted.size!==ids.length)throw Error("対象メンバーを選択してください。");
 if(!["","活動中","活動休止中","準備中","不定期活動"].includes(patch.activity)||!["","yes","no"].includes(patch.visibility)||!["","add","remove"].includes(patch.cohortMode))throw Error("一括編集の指定が不正です。");
 if(patch.cohortMode&&!open.includes(patch.cohort))throw Error("受付中の期生を選択してください。");
 if(!patch.activity&&!patch.visibility&&!patch.cohortMode)throw Error("変更する項目を指定してください。");
 let found=0,changed=0;
 const next=items.map(t=>{if(!wanted.has(t.id))return t;found++;if(t.isRetired===true)throw Error("退会済みメンバーは個別編集してください。");
 const n={...t};if(patch.activity)n.activityStatus=patch.activity;if(patch.visibility)n.published=patch.visibility==="yes";
 if(patch.cohortMode){const values=cohortValues(t.cohort);n.cohort=patch.cohortMode==="add"?[...new Set([...values,patch.cohort])]:values.filter(v=>v!==patch.cohort);}
 if(canonical(n)!==canonical(t))changed++;return n;});
 if(found!==wanted.size)throw Error("対象メンバーが変更されました。選択し直してください。");return {next,changed};
}
const NEWS_TEMPLATES=Object.freeze({
 join:{label:"新メンバー加入",title:"新メンバー加入のお知らせ",category:"メンバー情報",body:"いつもぽっぽーを応援いただき、ありがとうございます。\n\nこのたび、【要入力：メンバー名】が新たに加入いたしました。\n\n加入日：【要入力：加入日】\n\n今後の活動にぜひご注目ください。"},
 pause:{label:"活動休止",title:"活動休止のお知らせ",category:"メンバー情報",body:"いつもぽっぽーを応援いただき、ありがとうございます。\n\n【要入力：メンバー名】は、【要入力：休止開始日】より活動を休止いたします。\n\n今後の活動については、本人の意向を尊重し、必要に応じてお知らせいたします。"},
 resume:{label:"活動再開",title:"活動再開のお知らせ",category:"メンバー情報",body:"いつもぽっぽーを応援いただき、ありがとうございます。\n\n【要入力：メンバー名】が【要入力：再開日】より活動を再開いたします。\n\n引き続き温かい応援をよろしくお願いいたします。"},
 leave:{label:"退会",title:"退会のお知らせ",category:"メンバー情報",body:"いつもぽっぽーを応援いただき、ありがとうございます。\n\n【要入力：メンバー名】は、【要入力：退会日】をもってぽっぽーを退会いたしました。\n\nこれまでの活動に感謝し、今後の活動を応援しております。"},
 maintenance:{label:"サイト更新・メンテナンス",title:"公式HPに関するお知らせ",category:"サイト更新",body:"いつも公式HPをご利用いただき、ありがとうございます。\n\n【要入力：更新・メンテナンス内容】についてお知らせいたします。\n\n対象・日時：【要入力：対象・日時】\n\nご確認のほどよろしくお願いいたします。"}
});
function newsTemplate(key){return Object.hasOwn(NEWS_TEMPLATES,key)?{...NEWS_TEMPLATES[key]}:null;}
function hasNewsPlaceholder(item){return [item.title,item.body,item.summary].some(v=>typeof v==="string"&&v.includes("【要入力："));}
const bulkSelected=new Set();
function renderBulkSelection(){
 const panel=$("cms-member-bulk");panel.hidden=current!=="talents";if(panel.hidden){bulkSelected.clear();return;}
 const visible=[...$("content-list").querySelectorAll("[data-bulk-id]")],valid=new Set(visible.map(el=>el.dataset.bulkId));
 for(const id of bulkSelected)if(!valid.has(id))bulkSelected.delete(id);
 for(const el of visible){el.checked=bulkSelected.has(el.dataset.bulkId);el.closest("label").hidden=!panel.open;}
 $("cms-bulk-count").textContent=bulkSelected.size+"名選択";
 const cohort=$("cms-bulk-cohort"),old=cohort.value;cohort.replaceChildren(new Option("選択してください",""),...openCohorts(baseline.settings).map(v=>new Option(v,v)));cohort.value=[...cohort.options].some(o=>o.value===old)?old:"";
}

function renderList(){
 renderChanges();
 renderDashboard();
 const list=data[current],today=new Date(Date.now()+9*3600000).toISOString().slice(0,10),filtered=adminListRows(current,list,baseline[current],{term:$("cms-search").value,visibility:$("cms-visibility").value,period:$("cms-period").value,sort:$("cms-sort").value,changedOnly:$("cms-changed-only").checked,today});$("item-count").textContent=filtered.length+" / "+list.length+"件";
 $("cms-period-field").hidden=current!=="schedule";
 for(const option of $("cms-visibility").options)if(["retired","current"].includes(option.value))option.hidden=current!=="talents";
 $("content-list").innerHTML=filtered.length?filtered.map(({item,i,change})=>`<article class="admin-list-item"><div>${current==="talents"&&item.isRetired!==true?`<label class="cms-bulk-member-choice" hidden><input type="checkbox" data-bulk-id="${esc(item.id)}"> 一括編集の対象</label>`:""}<strong>${esc(summary(item)||"名称未設定")}</strong><div class="cms-record-tags"><span class="admin-publish-state ${item.published?"is-published":""}">${item.published?"公開設定":"非公開"}</span>${current==="talents"?`<span class="admin-publish-state">${item.isRetired===true?"退会済み":"現役・登録中"}</span>${item.memberDisplayOrder?`<span class="admin-publish-state">掲載順 ${esc(item.memberDisplayOrder)}</span>`:""}`:""}${change?`<span class="cms-record-change">未公開・${change}</span>`:""}${current==="schedule"?`<span class="admin-publish-state">${isRecurringProtected(item)?"定時配信・自動登録":item.scheduleSource==="member"&&item.published===true?"本人管理":"運営管理"}</span><span class="admin-publish-state">${item.date<today?"過去":"本日以降"}</span>`:""}</div></div><div class="admin-list-actions">${current==="schedule"&&isRecurringProtected(item)?'<span class="small">メンバーポータルで管理</span>':`<button type="button" data-edit="${i}" class="admin-small-button">編集</button><button type="button" data-delete="${i}" class="admin-small-button danger">削除</button>`}</div></article>`).join(""):'<p class="admin-empty">'+(list.length?"条件に一致するデータはありません。":"登録済みデータはありません。")+'</p>';
 renderBulkSelection();
}
$("cms-search")?.addEventListener("input",renderList);
$("cms-visibility")?.addEventListener("change",renderList);
for(const id of ["cms-period","cms-sort","cms-changed-only"])$(id).addEventListener("change",renderList);
function clearListFilters(){bulkSelected.clear();$("cms-member-bulk").open=false;$("cms-search").value="";$("cms-visibility").value="";$("cms-period").value="";$("cms-sort").value="default";$("cms-changed-only").checked=false}
$("cms-list-reset").addEventListener("click",()=>{clearListFilters();renderList();$("cms-search").focus()});
let formDirty=false;
function editorMode(open){$("cms-workspace-title").textContent=LABELS[current]+(open?"を編集":"の管理");$("cms-workspace-hint").textContent=open?"入力 → 下書きを保存 → 公開": "登録済みデータの確認・編集・公開";$("clear-button").hidden=!open;$("cms-other-actions").open=false;document.querySelector(".admin-form-actions").hidden=!open;$("publish-button").hidden=open&&!singleton(current);document.querySelector(".admin-editor").hidden=!open;document.querySelector(".admin-list-panel").hidden=open&&!singleton(current);$("cms-new-record").hidden=singleton(current)||open;$("cms-back-list").hidden=!open||singleton(current);}
function allowDiscard(){if(imageBusy||publishing){status("画像・音声処理・公開中は編集画面を切り替えられません。");return false}return !formDirty||confirm("未保存の入力内容を破棄しますか？")}
$("content-form").addEventListener("input",()=>{formDirty=true;updateProfileSummary()});
 $("content-form").addEventListener("change",updateProfileSummary);
$("cms-new-record").onclick=()=>{if(current==="talents"){window.open(MEMBERSHIP_PORTAL,"_blank","noopener,noreferrer");status("新規加入管理ポータルで、本人同意を経て登録してください。");return;}editing=-1;renderForm();formDirty=false;editorMode(true)};
$("cms-back-list").onclick=()=>{if(!allowDiscard())return;editing=-1;renderForm();formDirty=false;editorMode(false)};
window.addEventListener("beforeunload",e=>{if(formDirty){e.preventDefault();e.returnValue=""}});
function renderTabs(){
 clearListFilters();
 document.querySelectorAll(".admin-tab").forEach(b=>{const active=b.dataset.kind===current;b.classList.toggle("active",active);b.setAttribute("aria-selected",String(active))});
 if(singleton(current)){editing=data[current].length?0:-1;renderForm(data[current][0]||{})}else renderForm();formDirty=false;editorMode(singleton(current));renderList();updateAuthUI();
}
// Keep malformed rows until validation so a typo cannot silently discard a link.
function parseProfileLinks(value){
 return String(value||"").split(/\r?\n/).filter(line=>line.trim()).map(line=>{const i=line.indexOf("|");return i<0?{label:line.trim(),url:""}:{label:line.slice(0,i).trim(),url:line.slice(i+1).trim()}});
}
function profileLinkError(links){
 if(links===undefined)return "";
 if(!Array.isArray(links))return "公式リンクの形式が不正です。";
 const membership=links.filter(x=>x?.label===REALITY_MEMBERSHIP_LABEL);if(membership.length&&(membership.length!==1||links.length>10||!validRealityMembershipUrl(membership[0].url)))return "REALITYメンバーシップURLは公式の加入ページ（HTTPS）を1件、公式リンク合計10件以内で登録してください。";
 if(membership.length&&links.some(x=>x!==membership[0]&&x?.url===membership[0].url))return "メンバーシップURLが他の公式リンクと重複しています。";
 for(let i=0;i<links.length;i++){const l=links[i];if(!l||typeof l.label!=="string"||!l.label.trim()||typeof l.url!=="string"||!scheduleGuestUrl(l.url))return "公式リンク "+(i+1)+"行目: 「表示名 | http:// または https:// で始まるURL」を確認してください。";}
 return "";
}

function formObject(){
 let obj={};
 for(const [key,,type] of SCHEMAS[current]){
  const el=$("content-form").elements.namedItem(key);if(!el&&!["memberSelect","newsMembers","cohort","cohortPolicy"].includes(type))continue;
  if(type==="newsMembers")obj[key]=Array.from($("content-form").querySelectorAll('input[name="memberIds"]:checked')).map(e=>e.value);
  else if(type==="memberSelect")obj[key]=Array.from($("content-form").querySelectorAll('input[name="featuredIds"]:checked')).map(e=>e.value);
  else if(type==="checkbox")obj[key]=el.checked;
  else if(type==="visibility")obj[key]=Array.from($("content-form").querySelectorAll('input[name="hiddenSections"]:checked')).map(input=>input.value);
  else if(type==="anniversaries")obj[key]=el.value.split(/\r?\n/).filter(s=>s.trim()).map(s=>{const [date,...title]=s.split("|");return {date:date.trim(),title:title.join("|").trim()}});
  else if(type==="achievements")obj[key]=el.value.split(/\r?\n/).map(line=>{const parts=line.split("|").map(s=>s.trim());return parts[1]?{date:parts[0],title:parts[1],description:parts.slice(2).join(" | ")}:null}).filter(Boolean);
  else if(type==="cohortPolicy")obj[key]=Array.from($("content-form").querySelectorAll('input[name="openCohortChoice"]:checked')).map(input=>input.value);
  else if(type==="cohort")obj[key]=editableMemberCohorts(baseline.talents?.find(t=>t.id===data.talents[editing]?.id)?.cohort,Array.from($("content-form").querySelectorAll('input[name="cohort"]:checked')).map(input=>input.value),openCohorts(baseline.settings));
  else if(type==="image")obj[key]=el.value;
  else if(type==="gallery"){
   const entries=galleryValues(el);
   obj[key]=entries.map(entry=>entry.src);
   const captions=entries.map(({src,title="",description="",category="",publishedDate=""})=>({src,title:title.trim(),description:description.trim(),...(category.trim()?{category:category.trim()}:{}),...(publishedDate?{publishedDate}:{})}))
    .filter(entry=>entry.title||entry.description||entry.category||entry.publishedDate);
   if(captions.length||data.talents[editing]?.lookbook!==undefined)obj.lookbook=captions;
   if(data.talents[editing]?.avatarImage!==undefined)obj.avatarImage=obj[key][0]||"";
  }
  else if(type==="tags"||type==="roles")obj[key]=el.value.split(",").map(s=>s.trim()).filter(Boolean);
  else if(type==="links"){obj[key]=parseProfileLinks(el.value);const url=$("content-form").elements.namedItem("reality_membership_url")?.value.trim();if(url)obj[key].push({label:REALITY_MEMBERSHIP_LABEL,url});}
  else obj[key]=el.value.trim();
 }
 if(current==="talents"){for(const [key,,transcript] of VOICE_SLOTS){for(const field of [key,transcript])if(!obj[field]&&data.talents[editing]?.[field]===undefined)delete obj[field]}obj.profileFormat=2;const old=data.talents[editing];if(old&&Array.isArray(old.hiddenSections))obj.hiddenSections=[...new Set([...obj.hiddenSections,...old.hiddenSections.filter(k=>["message","credit"].includes(k))])];obj=preserveRenewalProfileFields(obj,old);const worksEditor=$("content-form").querySelector("[data-member-works-editor]");const works=worksEditor?.readWorks();if(works!==undefined&&(memberWorksError(works)||works.length||old&&Object.hasOwn(old,"works")))obj.works=JSON.parse(JSON.stringify(works));else if(!worksEditor&&old&&Object.hasOwn(old,"works"))obj.works=JSON.parse(JSON.stringify(old.works));}
 if(current==="schedule"){const form=$("content-form");obj.memberIds=JSON.parse(form.elements.namedItem("scheduleMemberIds").value||"[]");obj.guests=JSON.parse(form.elements.namedItem("scheduleGuests").value||"[]");obj.format=form.elements.namedItem("scheduleFormat").value;obj.memberId=obj.memberIds[0]||"";obj.talent=data.talents.find(t=>t?.id===obj.memberId)?.name||"";}
 const translationRows=[...$("content-form").querySelectorAll("[data-translation-lang]")].map(el=>[el.dataset.translationLang,el.dataset.translationKey,el.value]);
 // Preserve the public CMS contract when editing unrelated site settings.
 if(current==="settings"){
  const box=$("content-form").querySelector("[data-renewal-layout-editor]");
  const value=renewalLayoutForSave(data.settings[editing]?.renewalCms,box?.readLayout());if(value!==undefined)obj.renewalCms=JSON.parse(JSON.stringify(value));
  const banners=$("content-form").querySelector("[data-renewal-banner-editor]")?.readBanners();const merged=cmsBannersForSave(obj.renewalCms,banners);if(merged===undefined)delete obj.renewalCms;else obj.renewalCms=merged;
  const themes=$("content-form").querySelector("[data-renewal-theme-editor]")?.readThemes();const themed=cmsThemesForSave(obj.renewalCms,themes);if(themed===undefined)delete obj.renewalCms;else obj.renewalCms=themed;
 }
 const translations=collectTranslations(current,translationRows);if(Object.keys(translations).length||data[current][editing]?.translations!==undefined)obj.translations=translations;
 return obj;
}
function validateDataset(kind,items){
 if(singleton(kind)&&Array.isArray(items)&&items.length>1)return "トップページ設定は1件のみです。";
 if(!Array.isArray(items))return "データ形式が配列ではありません。";
 const ids=new Set(),keys=new Set();
 for(let i=0;i<items.length;i++){
  const item=items[i];
  if(!item||typeof item!=="object"||Array.isArray(item))return (i+1)+"件目のデータ形式が正しくありません。";
  const translationInvalid=translationError(kind,item.translations);if(translationInvalid)return (i+1)+"件目: "+translationInvalid;
  for(const [key,label,,required] of SCHEMAS[kind])if(required&&(!String(item[key]??"").trim()))return (i+1)+"件目:「"+label+"」を入力してください。";
  if(["talents","news"].includes(kind)){
   if(!/^[A-Za-z0-9_-]+$/.test(item.id||""))return (i+1)+"件目: IDは半角英数字・ハイフン・アンダースコアで入力してください。";
   if(ids.has(item.id))return "ID「"+item.id+"」が重複しています。";
   ids.add(item.id);
  }
  if(kind==="news"&&hasNewsPlaceholder(item))return (i+1)+"件目: お知らせテンプレートの要入力部分を置き換えてください（非公開データも公開リポジトリに保存されます）。";
  if(kind==="news"&&item.memberIds!==undefined&&(!Array.isArray(item.memberIds)||item.memberIds.some(id=>typeof id!=="string"||!/^[A-Za-z0-9_-]+$/.test(id))||new Set(item.memberIds).size!==item.memberIds.length))return (i+1)+"件目: 関連メンバーIDを確認してください。";
  if(kind==="schedule"){const error=scheduleSourceError(item)||cmsScheduleIdentityError(item,ids,keys);if(error)return (i+1)+"件目: "+error;}
  if(kind==="schedule"){const error=scheduleParticipantError(item);if(error)return (i+1)+"件目: "+error;}
  if(kind==="schedule"){const error=collabHistoryApprovalError(item,new Date(Date.now()+9*3600000).toISOString().slice(0,10));if(error)return (i+1)+"件目: "+error;}
  if(kind==="schedule"&&item.memberId&&(!/^[A-Za-z0-9_-]+$/.test(item.memberId)))return (i+1)+"件目: 対象メンバーIDを確認してください。";
  if(kind==="schedule"){const error=cmsScheduleTimeError(item);if(error)return (i+1)+"件目: "+error;}
  if(kind==="news"&&item.thumbnailImage&&!/^assets\/images\/news\/[A-Za-z0-9_-]+\.(png|jpg|webp|gif)$/.test(item.thumbnailImage))return "ニュース画像の保存先が正しくありません。";
  if(kind==="news"&&!/^\d{4}-\d{2}-\d{2}$/.test(item.date))return (i+1)+"件目: 日付はYYYY-MM-DD形式で入力してください。";
  if(kind==="settings"&&cohortPolicyError(item.openCohorts))return cohortPolicyError(item.openCohorts);
  if(kind==="settings"&&officialXError(item))return officialXError(item);
  if(kind==="settings"){const error=renewalCmsError(item.renewalCms);if(error)return (i+1)+"件目: "+error;if(item.renewalCms!==undefined&&item.published!==true)return "公開CMS設定は公開承認済みサイト設定にのみ登録できます。";}
  if(kind==="talents"&&renewalProfileError(item))return (i+1)+"件目: "+renewalProfileError(item);
  if(kind==="talents"&&memberWorksError(item.works))return (i+1)+"件目: "+memberWorksError(item.works);
  if(kind==="talents"&&lookbookMetadataError(item.lookbook))return (i+1)+"件目: "+lookbookMetadataError(item.lookbook);
  if(kind==="talents"&&item.memberDisplayOrder!==undefined&&item.memberDisplayOrder!==""&&!/^[1-9][0-9]{0,3}$/.test(String(item.memberDisplayOrder)))return "メンバー掲載順は1〜9999の整数で入力してください。";
  if(kind==="talents"&&["isRetired","hideNewMemberBadge"].some(key=>item[key]!==undefined&&typeof item[key]!=="boolean"))return "メンバー管理設定が不正です。";
  if(kind==="talents"&&item.isRetired===true&&(item.published===true||item.isManagement===true))return "退会済みメンバーは公開設定と運営メンバー設定を解除してください。";
  if(kind==="talents"&&item.isManagement!==undefined&&typeof item.isManagement!=="boolean")return "運営メンバー設定が不正です。";
  if(kind==="talents"&&item.managementSortOrder!==undefined&&item.managementSortOrder!==""&&!/^[1-9][0-9]{0,3}$/.test(String(item.managementSortOrder)))return "運営メンバー表示順は1〜9999の整数で入力してください。";
  if(kind==="talents"){const error=memberCohortError(item,baseline.talents?.find(t=>t.id===item.id),openCohorts(baseline.settings));if(error)return (i+1)+"件目: "+error;}
  if(kind==="settings")for(const key of ["applicationUrl","contactUrl"])if(item[key]){try{if(new URL(item[key]).protocol!=="https:")throw Error()}catch{return "窓口URLは有効なHTTPS URLを指定してください。"}}
  if(item.url&&!/^https?:\/\//i.test(item.url))return (i+1)+"件目: URLはhttp://またはhttps://で始めてください。";
  if(kind==="talents"&&item.imageColor&&!/^#[0-9a-f]{6}$/i.test(item.imageColor))return (i+1)+"件目: イメージカラーは #RRGGBB 形式で入力してください。";
  if(kind==="talents"&&item.cohort!==undefined&&!Array.isArray(item.cohort))item.cohort=item.cohort?[item.cohort]:[];
  if(kind==="talents")for(const key of ["iconImage","avatarImage"])if(item[key]&&!/^(https:\/\/|assets\/images\/talents\/)/i.test(item[key]))return (i+1)+"件目: 画像の保存先が正しくありません。";
  if(kind==="talents"&&item.avatarImages!==undefined&&(!Array.isArray(item.avatarImages)||item.avatarImages.some(v=>typeof v!=="string"||!/^(https:\/\/|assets\/images\/talents\/)/i.test(v))))return (i+1)+"件目: アバターギャラリーの画像データを確認してください。";
  if(kind==="talents"){const error=profileLinkError(item.links)||memberVoiceError(item);if(error)return (i+1)+"件目: "+error;}
 }
 return "";
}

function renderVoiceField(key,path,id){
 const note=$("content-form").querySelector('[data-voice-path="'+key+'"]');if(!note)return;note.replaceChildren();if(!path){note.textContent="音声未登録";return}
 const label=document.createElement("small");label.textContent=path;note.append(label);
 if(validVoicePath(id,path)){const audio=document.createElement("audio");audio.controls=true;audio.preload="none";audio.src=path;audio.setAttribute("aria-label",VOICE_SLOTS.find(v=>v[0]===key)?.[1]||"ボイス");audio.addEventListener("error",()=>{const msg=document.createElement("p");msg.textContent="音声を取得できません。公開サイトへの反映後に再確認してください。";audio.after(msg)},{once:true});note.append(audio)}
 const remove=document.createElement("button");remove.type="button";remove.className="admin-small-button danger";remove.textContent="掲載解除";remove.onclick=()=>{if(imageBusy||publishing||!confirm("音声の掲載を解除します。保存・公開後に反映されます。元ファイルは公開GitHubに残ります。"))return;const el=$("content-form").elements.namedItem(key);el.value="";renderVoiceField(key,"",id);formDirty=true;status("音声の掲載を解除しました。下書きを保存してください。")};note.append(remove);
}
function voiceFileType(name,bytes){
 const ext=String(name).toLowerCase().match(/\.(mp3|m4a|wav)$/)?.[1];if(!ext||bytes.length<12)return "";
 const ascii=(offset,length)=>String.fromCharCode(...bytes.subarray(offset,offset+length));
 if(ext==="mp3"&&(ascii(0,3)==="ID3"||(bytes[0]===255&&(bytes[1]&224)===224)))return ext;
 if(ext==="m4a"&&ascii(4,4)==="ftyp")return ext;
 if(ext==="wav"&&ascii(0,4)==="RIFF"&&ascii(8,4)==="WAVE")return ext;
 return "";
}
async function uploadMemberVoice(input){
 if(imageBusy||publishing||!dataReady||current!=="talents"){input.value="";return}
 if(!authReady()){input.value="";status("音声をGitHubへ保存するにはログインしてください。");return}
 const form=$("content-form"),key=input.name.replace(/Audio$/,""),id=(form.elements.namedItem("id")?.value||"").trim(),hidden=form.elements.namedItem(key),file=input.files?.[0];
 if(!file)return;
 if(!VOICE_SLOTS.some(v=>v[0]===key)||!hidden||!/^[A-Za-z0-9_-]+$/.test(id)){input.value="";status("先にメンバーIDを入力してください。");return}
 if(file.size<=0||file.size>5*1024*1024||!/\.(mp3|m4a|wav)$/i.test(file.name)){input.value="";status("MP3・M4A・WAV形式の5MB以下の音声を選択してください。");return}
 if(!confirm("音声はアップロード時点で公開GitHubに保存されます。非公開設定でもファイルに直接アクセスできます。本人・権利者の掲載許諾を確認しましたか？")){input.value="";return}
 imageBusy=true;updateAuthUI();input.disabled=true;status("ボイスをGitHubへアップロードしています...");
 try{
 const bytes=new Uint8Array(await file.arrayBuffer()),ext=voiceFileType(file.name,bytes);if(!ext)throw Error("音声ファイルの形式を確認してください。");
 const path="assets/audio/talents/"+id+"/"+key+"-"+crypto.randomUUID()+"."+ext;
 let binary="";for(let j=0;j<bytes.length;j+=8192)binary+=String.fromCharCode(...bytes.subarray(j,j+8192));
 const put=await githubRequest("/repos/"+REPO+"/contents/"+path.split("/").map(encodeURIComponent).join("/"),{method:"PUT",body:JSON.stringify({message:"Upload member voice "+key+" for "+id,content:btoa(binary),branch:BRANCH})});
 if(!put.ok)throw Error("音声のアップロードに失敗しました ("+put.status+")");
 if(!hidden.isConnected){status("音声ファイルは保存されましたが、編集欄には登録されていません。");return}
 hidden.value=path;renderVoiceField(key,path,id);formDirty=true;status("音声をGitHubに保存しました。下書き保存・公開でプロフィールに反映します。");
 }catch(e){status(e.message||"音声のアップロードに失敗しました。")}finally{imageBusy=false;updateAuthUI();input.disabled=false;input.value=""}
}
// Defensive handler for a stale/injected file field; never reads bytes.
function uploadTalentImage(input){input.value="";openCmsMediaPortal();}
// Unlink on draft only; never remove a file still referenced by the public site.
function unlinkImage(key,index=null){
 if(imageBusy||publishing)return;
 const form=$("content-form"),el=form.elements.namedItem(key),note=form.querySelector('[data-image-path="'+key+'"]');
 if(!el||!note||!confirm("画像の掲載を解除します。保存・公開すると反映されます。元ファイルはGitHubに残ります。"))return;
 if(key==="avatarImages"){
 const values=JSON.parse(el.value||"[]");if(!Number.isInteger(index)||index<0||index>=values.length)return;
 values.splice(index,1);el.value=JSON.stringify(values);
 renderGallery(el);
 }else{el.value="";note.textContent="画像未登録"}
 formDirty=true;updateProfileSummary();status("画像の掲載を解除しました。保存・公開するまで公式サイトは変更されません。");
}
$("form-fields").addEventListener("click",e=>{
 const gallery=e.target.closest("[data-gallery-delete]"),single=e.target.closest("[data-image-delete]"),move=e.target.closest("[data-gallery-move]");
 if(move)moveGallery(move.dataset.galleryMove,Number(move.dataset.galleryIndex));
 if(gallery)unlinkImage("avatarImages",Number(gallery.dataset.galleryDelete));
 if(single&&["iconImage","avatarImage","thumbnailImage","heroImage"].includes(single.dataset.imageDelete))unlinkImage(single.dataset.imageDelete);
});
$("form-fields").addEventListener("change",e=>{if(e.target.matches('input[type="file"][name$="Audio"]'))uploadMemberVoice(e.target);else if(e.target.matches('input[type="file"][name$="File"]'))uploadTalentImage(e.target)});
$("content-form").addEventListener("submit",e=>{
 e.preventDefault();if(!dataReady||publishing||imageBusy){status("読み込み・公開・メディア処理中は保存できません。");return}const obj=formObject();
 if(current==="talents"&&!baseline.talents?.some(t=>t.id===obj.id)){status("新規登録は本人同意が必要です。加入管理ポータルで手続きしてください。");return;}
 if(current==="settings"&&officialXError(obj)){status("保存できません: "+officialXError(obj));return}
 if(current==="settings"){const invalid=renewalCmsError(obj.renewalCms);if(invalid||obj.renewalCms!==undefined&&obj.published!==true){status("保存できません: "+(invalid||"公開サイト構成を使用する場合は設定を有効にしてください。"));return}}
 const translationInvalid=translationError(current,obj.translations);if(translationInvalid){status("保存できません: "+translationInvalid);return}
 if(current==="schedule"){
 const previous=editing>=0?data.schedule[editing]:null;
 if(isRecurringProtected(previous)){status(recurringProtectionMessage);return;}
 try{Object.assign(obj,cmsApplyScheduleDuration(obj,$("content-form").elements.namedItem("scheduleDuration").value));}catch(error){status("保存できません: "+error.message);return;}
 const invalid=scheduleParticipantError(obj,data.talents);if(invalid){status("保存できません: "+invalid);return}
 if(obj.published&&obj.memberIds.some(id=>!data.talents.some(t=>t?.id===id&&t.published===true))){status("公開する配信予定には公開メンバーのみ登録してください。");return}
 obj.id=previous?.id||crypto.randomUUID();
 obj.scheduleSource=scheduleSourceForSave(previous,obj,$("content-form").elements.namedItem("scheduleTakeOver")?.checked===true);
 if(previous?.scheduleSource==="member"&&obj.scheduleSource==="admin"&&!confirm("この予定は運営管理へ切り替わり、本人の編集・削除が停止されます。よろしいですか？"))return;
 if(obj.scheduleSource==="member"){delete obj.memberIds;delete obj.guests;delete obj.format;}
 const action=$("content-form").elements.namedItem("collabHistoryAction")?.value||"keep",today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 if(action==="approve"){const error=collabHistoryApprovalError({...obj,collabHistoryApproved:true},today);if(error){status("保存できません: "+error);return}}
 if(collabHistoryApprovalForSave(previous,obj,action,today))obj.collabHistoryApproved=true;else if(previous?.collabHistoryApproved===true||action==="revoke")obj.collabHistoryApproved=false;

 }
 if(current==="talents"&&renewalProfileError(obj)){status("保存できません: "+renewalProfileError(obj));return}
 if(current==="talents"){const workError=memberWorksError(obj.works),previous=data.talents[editing]?.works||[],next=obj.works||[];if(workError){status("保存できません: "+workError);$("cms-profile-tabs").children[10]?.click();return}if(canonical(previous)!==canonical(next)&&!$("content-form").querySelector("[data-member-works-editor]")?.worksConfirmed()){status("保存できません: 作品の変更内容・掲載権利・公開範囲を確認してください。");$("cms-profile-tabs").children[10]?.click();return}}
 if(current==="talents"&&lookbookMetadataError(obj.lookbook)){status("保存できません: "+lookbookMetadataError(obj.lookbook));return}
 if(current==="talents"){const voiceError=memberVoiceError(obj);if(voiceError){status("保存できません: "+voiceError);return}const error=profileLinkError(obj.links);if(error){status("保存できません: "+error);const field=$("content-form").elements.namedItem("links"),group=field?.closest("[data-profile-group]");if(group&&group.hidden)$("cms-profile-tabs").children[Number(group.dataset.profileGroup)]?.click();field?.focus();return}}
 if(current==="talents"&&editing>=0&&data.talents[editing]?.id!==obj.id){status("登録済みメンバーのIDは関連ニュース・配信予定との紐づけを保つため変更できません。");return}
 if(current==="talents"&&obj.anniversaries?.some(x=>{const m=x.date.match(/^(?:(\d{4})[-/])?(\d{1,2})(?:月|[-/])(\d{1,2})日?$/);if(!m||!x.title)return true;const d=new Date(Date.UTC(Number(m[1]||2000),Number(m[2])-1,Number(m[3])));return d.getUTCMonth()!==Number(m[2])-1||d.getUTCDate()!==Number(m[3])})){status("その他の記念日の日付・名称が不正です。");return}
 
 
 if(obj.url&&!/^https?:\/\//i.test(obj.url)){status("URLは http:// または https:// で始まる形式にしてください。");return}
 if(obj.id&&data[current].some((x,i)=>x.id===obj.id&&i!==editing)){status("同じIDがすでに登録されています。別のIDを指定してください。");return}
 if(singleton(current))data[current]=[obj];else if(editing<0)data[current].push(obj);else {const merged={...data[current][editing],...obj};if(current==="schedule"&&obj.endDate===undefined&&obj.endTime===undefined){delete merged.endDate;delete merged.endTime;}data[current][editing]=merged;}
 editing=singleton(current)?0:-1;renderForm(singleton(current)?data[current][0]:{});renderList();const saved=saveDraft();formDirty=false;editorMode(singleton(current));if(saved)status("変更を一時保存しました。公開するには「このデータを公開する」を押してください。");
});
$("clear-button").addEventListener("click",()=>{if(!allowDiscard())return;editing=singleton(current)&&data[current].length?0:-1;renderForm();formDirty=false;status("入力欄をクリアしました。")});
$("cms-member-bulk").addEventListener("toggle",renderBulkSelection);
$("content-list").addEventListener("change",e=>{const el=e.target.closest("[data-bulk-id]");if(!el||current!=="talents")return;if(el.checked)bulkSelected.add(el.dataset.bulkId);else bulkSelected.delete(el.dataset.bulkId);renderBulkSelection();});
$("cms-bulk-select").onclick=()=>{for(const el of $("content-list").querySelectorAll("[data-bulk-id]"))bulkSelected.add(el.dataset.bulkId);renderBulkSelection();};
$("cms-bulk-clear").onclick=()=>{bulkSelected.clear();renderBulkSelection();};
$("cms-bulk-form").addEventListener("submit",e=>{e.preventDefault();if(current!=="talents"||!dataReady||publishing||imageBusy||draftConflict||formDirty){status("現在、一括編集できません。");return;}
 try{const patch=Object.fromEntries(new FormData(e.currentTarget)),{next,changed}=buildMemberBulk(data.talents,[...bulkSelected],patch,openCohorts(baseline.settings));
 const invalid=validateDataset("talents",JSON.parse(JSON.stringify(next)));if(invalid)throw Error(invalid);
 if(!changed){status("変更対象はありません。");return;}
 const names=data.talents.filter(t=>bulkSelected.has(t.id)).map(t=>t.name).join("、");
 if(!confirm("対象："+names+"\n変更 "+changed+"名\n活動状況："+(patch.activity||"変更なし")+"\n公開："+(patch.visibility==="yes"?"公開":patch.visibility==="no"?"非公開":"変更なし")+"\n期生："+(patch.cohortMode?(patch.cohortMode==="add"?"追加 ":"解除 ")+patch.cohort:"変更なし")+"\n下書きに反映します。まだ公開されません。"))return;
 data.talents=next;bulkSelected.clear();e.currentTarget.reset();renderList();if(saveDraft())status(changed+"名の変更を一時保存しました。公開前に変更内容を確認してください。");
 }catch(err){status("一括編集を停止しました："+err.message);}
});
$("content-list").addEventListener("click",e=>{
 const edit=e.target.closest("[data-edit]"),del=e.target.closest("[data-delete]");
 if(edit){if(!allowDiscard())return;const i=Number(edit.dataset.edit);if(current==="schedule"&&isRecurringProtected(data.schedule[i])){status(recurringProtectionMessage);return;}editing=i;renderForm(data[current][editing]);formDirty=false;editorMode(true);window.scrollTo({top:0,behavior:"instant"})}
 if(del){if(!dataReady||publishing||imageBusy)return;const i=Number(del.dataset.delete);if(current==="schedule"&&isRecurringProtected(data.schedule[i])){status(recurringProtectionMessage);return;}if(!confirm("このデータを削除しますか？"))return;data[current].splice(i,1);editing=-1;saveDraft();renderForm();renderList();status("データを削除しました。公開するには公開ボタンを押してください。")}
});
document.querySelectorAll(".admin-tab").forEach(b=>b.addEventListener("click",()=>{if(!allowDiscard())return;current=b.dataset.kind;editing=-1;renderTabs()}));
$("reset-button").addEventListener("click",async()=>{
 if(publishing||imageBusy)return;
 if(!confirm("このブラウザー内の編集内容を破棄し、GitHub上の公開データを読み直しますか？"))return;
 try{await loadRemote();dataReady=true;localStorage.removeItem(STORAGE_KEY);localStorage.removeItem(BASELINE_KEY);draftConflict=false;editing=-1;renderTabs();status("公開データを読み込みました。")}catch(e){status(e.message+"。編集内容は維持しました。")}
});
async function loadRemote(){
 const next={};for(const key of Object.keys(FILES)){const r=await fetch("data/"+FILES[key],{cache:"no-store"});if(!r.ok)throw new Error("公開データを取得できません: "+LABELS[key]);const a=await r.json();if(!Array.isArray(a))throw new Error("データ形式が不正です: "+LABELS[key]);next[key]=a}Object.assign(data,next);Object.assign(baseline,JSON.parse(JSON.stringify(next)));
}
function base64Utf8(value){
 const bytes=new TextEncoder().encode(value);let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary);
}
async function githubRequest(path,options={}){
 const response=await fetch(API+path,{...options,headers:{Accept:"application/vnd.github+json","Authorization":"Bearer "+accessToken,"X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json",...(options.headers||{})}});
 if(response.status===401){accessToken="";githubLogin="";tokenExpiresAt=0;updateAuthUI();throw new Error("GitHubログインの有効期限が切れました。再度ログインしてください。")}
 return response;
}
// Publish JSON and its generated Open Graph pages in a single non-forced commit.
async function publishWithSharePages(kind,file,snapshot){
 const base="/repos/"+REPO+"/",encoded=file.split("/").map(encodeURIComponent).join("/");
 const git=async(path,method="GET",payload)=>{const res=await githubRequest(base+path,{method,...(payload?{body:JSON.stringify(payload)}:{})});if(!res.ok)throw Error("OGP付き公開を中止しました ("+res.status+")。GitHubの状態を確認してから再試行してください。");return res.json()};
 const head=await git("git/ref/heads/"+encodeURIComponent(BRANCH)),parent=head.object?.sha;
 if(!/^[a-f0-9]{40}$/.test(parent||""))throw Error("公開ブランチを確認できません。");
 const commit=await git("git/commits/"+parent),treeSha=commit.tree?.sha;
 if(!/^[a-f0-9]{40}$/.test(treeSha||""))throw Error("公開データのツリーを確認できません。");
 const remote=await git("contents/"+encoded+"?ref="+parent);
 const decoded=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(remote.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0))));
 if(canonical(decoded)!==canonical(baseline[kind]))throw Error("GitHub上のデータが変更されました。上書きを中止しました。公開データを再読込してください。");
 const generated=new Map(),snapshotItems=JSON.parse(snapshot);
 if(kind==="talents"){
  const oldPaths=new Set(decoded.flatMap(t=>(Array.isArray(t.works)?t.works:[]).map(w=>w?.thumbnailImage).filter(memberWorkThumbnailValid)));
  const addedPaths=[...new Set(snapshotItems.flatMap(t=>(Array.isArray(t.works)?t.works:[]).map(w=>w?.thumbnailImage).filter(memberWorkThumbnailValid)))].filter(path=>!oldPaths.has(path));
  if(addedPaths.length){
   const imageTree=await git("git/trees/"+treeSha+"?recursive=1");
   if(imageTree.truncated||!Array.isArray(imageTree.tree))throw Error("作品画像一覧が不完全です。公開を中止しました。");
   const images=new Set(imageTree.tree.filter(entry=>entry.type==="blob"&&entry.mode==="100644"&&memberWorkThumbnailValid(entry.path)).map(entry=>entry.path));
   if(addedPaths.some(path=>!images.has(path)))throw Error("作品サムネイルが公開済み画像に存在しません。ポータル画像管理で承認してから登録してください。");
  }
 }
 for(const item of (kind==="settings"?[]:snapshotItems)){if(item.published!==true)continue;const entry=sharePageHtml(kind,item);if(!entry||generated.has(entry.path))throw Error("共有ページを生成できません。公開レコードのID・名称を確認してください。");generated.set(entry.path,entry.content)}
 const existing=await git("git/trees/"+treeSha);
 if(existing.truncated||!Array.isArray(existing.tree))throw Error("共有ページ一覧が不完全です。公開を中止しました。");
 const prefix=kind==="talents"?"share-member-":"share-news-",pattern=new RegExp("^"+prefix+"[A-Za-z0-9_-]+\\.html$");
 const entries=[{path:file,mode:"100644",type:"blob",content:snapshot},...[...generated].map(([path,content])=>({path,mode:"100644",type:"blob",content}))];
 for(const entry of existing.tree)if(kind!=="settings"&&entry.type==="blob"&&pattern.test(entry.path)&&!generated.has(entry.path))entries.push({path:entry.path,mode:"100644",type:"blob",sha:null});
 const decodeFile=async path=>{const remote=await git("contents/"+path+"?ref="+parent);return new TextDecoder().decode(Uint8Array.from(atob(remote.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0)))};
 if(kind==="talents"){const currentSettings=JSON.parse(await decodeFile("data/settings.json"));if(!Array.isArray(currentSettings)||canonical(openCohorts(currentSettings))!==canonical(openCohorts(baseline.settings)))throw Error("期生の受付設定が変更されました。編集内容を控えて公開データを再読込してください。");for(const item of snapshotItems){const error=memberCohortError(item,decoded.find(t=>t.id===item.id),openCohorts(currentSettings));if(error)throw Error(error)}}
 if(kind==="settings"){const html=await decodeFile("index.html");entries.push({path:"index.html",mode:"100644",type:"blob",content:homepageSeo(html,snapshotItems)})}
 else{
 const other=kind==="talents"?"news":"talents",otherItems=JSON.parse(await decodeFile("data/"+other+".json"));
 if(!Array.isArray(otherItems))throw Error("サイトマップの公開データを確認できません。");
 entries.push({path:"sitemap.xml",mode:"100644",type:"blob",content:sitemapXml(kind==="talents"?snapshotItems:otherItems,kind==="news"?snapshotItems:otherItems)});
 }
 const tree=await git("git/trees","POST",{base_tree:treeSha,tree:entries});
 if(!/^[a-f0-9]{40}$/.test(tree.sha||""))throw Error("共有ページの保存を確認できません。");
 const next=await git("git/commits","POST",{message:"Update "+file+" and Open Graph pages via Poppoo Admin",tree:tree.sha,parents:[parent]});
 if(!/^[a-f0-9]{40}$/.test(next.sha||""))throw Error("公開コミットを確認できません。");
 const latest=await git("git/ref/heads/"+encodeURIComponent(BRANCH));
 if(latest.object?.sha!==parent)throw Error("別の更新を検出したため公開を中止しました。再読み込みしてください。");
 const updated=await git("git/refs/heads/"+encodeURIComponent(BRANCH),"PATCH",{sha:next.sha,force:false});
 if(updated.object?.sha!==next.sha)throw Error("公開結果を確認できません。GitHub上の状態をご確認ください。");
 return {commit:{sha:next.sha}};
}
async function publishCurrent(){
 if(publishing||imageBusy||!dataReady)return;
 if(formDirty){status("未保存の入力があります。先に変更を保存してください。");return}
 if(draftConflict){status("保存済み下書きと公開データの比較基準が一致しません。下書きを控えて公開データを読み直してください。");return}
 if(!authReady()){status("先にGitHubへログインしてください。");updateAuthUI();return}
 if(current==="talents"){const error=membershipNewError(baseline.talents||[],data.talents);if(error){status("公開できません: "+error);return;}}
 if(current==="schedule"){const error=recurringChangeError(baseline.schedule,data.schedule);if(error){status("公開できません: "+error);return;}}
 const issues=checkData(data).filter(x=>x.kind===current);
 const errors=issues.filter(x=>x.level==="error");if(errors.length){status("公開できません: "+errors[0].message+"（データ整合性チェックを確認してください）");return}
 const validation=validateDataset(current,data[current]);if(validation){status("公開できません: "+validation);return}
 const kind=current, snapshot=JSON.stringify(data[current],null,2)+"\n",file="data/"+FILES[kind],button=$("publish-button");
 const diff=changes(kind);if(canonical(baseline[kind])===canonical(data[kind])){status("公開する変更はありません。");return}
 if(!confirm(LABELS[kind]+"を公開します。新規 "+diff.filter(x=>x.type==="新規").length+"件、変更 "+diff.filter(x=>x.type==="変更").length+"件、削除 "+diff.filter(x=>x.type==="削除").length+"件。"+(issues.some(x=>x.level==="warning")?"\n警告 "+issues.filter(x=>x.level==="warning").length+"件があります。整合性チェックの内容を確認してください。":"")+"\nよろしいですか？"))return;
 publishing=true;
 button.disabled=true;button.textContent="公開中...";
 try{
  let result;
  if(["talents","news","settings"].includes(kind))result=await publishWithSharePages(kind,file,snapshot);
  else{
  const encodedPath=file.split("/").map(encodeURIComponent).join("/");
  const get=await githubRequest("/repos/"+REPO+"/contents/"+encodedPath+"?ref="+encodeURIComponent(BRANCH));
  let sha=null;
  if(get.status===200){const existing=await get.json();sha=existing.sha;const remote=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(existing.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0))));if(canonical(remote)!==canonical(baseline[kind]))throw Error("GitHub上のデータが読み込み後に変更されました。上書きを中止しました。編集内容を控えてから公開データを読み直してください。")}
  else {const detail=await get.text();throw new Error("現在の公開データを確認できませんでした ("+get.status+"): "+detail.slice(0,180))}
  const payload={message:"Update "+file+" via Poppoo Admin",content:base64Utf8(snapshot),branch:BRANCH};
  if(sha)payload.sha=sha;
  const put=await githubRequest("/repos/"+REPO+"/contents/"+encodedPath,{method:"PUT",body:JSON.stringify(payload)});
  if(!put.ok){const detail=await put.text();throw new Error("GitHubへの保存に失敗しました ("+put.status+"): "+detail.slice(0,240))}
  result=await put.json();
  }
  baseline[kind]=JSON.parse(snapshot);renderList();
  const saved=saveDraft();
  status("公開しました。GitHubのコミット: "+(result.commit?.sha||"完了")+(saved?"":"。ブラウザー内の保存に失敗しました。公開データを再読込してください。")+". 公式サイトへの反映には数分かかる場合があります。");
 }catch(error){status(error.message||"公開に失敗しました。変更内容はブラウザー内に残っています。")}
 finally{publishing=false;button.textContent="このデータを公開する";updateAuthUI()}
}
$("publish-button").addEventListener("click",publishCurrent);
$("login-button").addEventListener("click",()=>{
 if(!AUTH_API||AUTH_API.includes("YOUR-WORKER")){status("認証サーバーURLが未設定です。worker/README.mdの手順に沿って設定してください。");return}
 authPopup=window.open(AUTH_API+"/auth/start","poppoo-github-auth","popup=yes,width=620,height=760");
 if(!authPopup){status("ログイン画面を開けませんでした。ポップアップを許可してください。");return}
 status("GitHubの認証画面を開いています...");
});
$("logout-button").addEventListener("click",()=>{accessToken="";githubLogin="";tokenExpiresAt=0;authPopup=null;updateAuthUI();status("このブラウザーのログイン情報を破棄しました。")});
window.addEventListener("message",event=>{
 if(!AUTH_API||event.origin!==new URL(AUTH_API).origin||!authPopup||event.source!==authPopup)return;
 if(!event.data||event.data.type!=="POPPOO_GITHUB_AUTH")return;
 authPopup=null;
 if(event.data.error){status(event.data.error);return}
 if(!event.data.token||!event.data.login){status("GitHub認証の応答を確認できませんでした。");return}
 accessToken=event.data.token;githubLogin=event.data.login;tokenExpiresAt=Date.now()+Number(event.data.expiresIn||28800)*1000;
 updateAuthUI();status("@"+githubLogin+" としてログインしました。公開するカテゴリを選択してください。");
});


function checkData(sets,paths=null){
 const issues=[],add=(kind,index,level,message)=>issues.push({kind,index,level,message});
 const validDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 const members=Array.isArray(sets.talents)?sets.talents.filter(x=>x&&typeof x==="object"):[];
 for(const kind of Object.keys(FILES)){
 const items=sets[kind];if(!Array.isArray(items)){add(kind,-1,"error","配列形式ではありません");continue}
 if(singleton(kind)&&items.length>1)add(kind,-1,"error","設定は1件のみ登録できます");
 const ids=new Set(),keys=new Set();
 items.forEach((x,i)=>{
 if(!x||typeof x!=="object"||Array.isArray(x)){add(kind,i,"error","レコード形式が不正です");return}
 const issue=(level,msg)=>add(kind,i,level,msg);
 const translationInvalid=translationError(kind,x.translations);if(translationInvalid)issue("error",translationInvalid);
 for(const [key,label,,required] of SCHEMAS[kind])if(required&&(typeof x[key]!=="string"||!x[key].trim()))issue("error",label+"が未入力または不正です");
 if(typeof x.published!=="boolean")issue("warning","公開設定が未指定または不正です");
 if(["talents","news"].includes(kind)){if(!/^[A-Za-z0-9_-]+$/.test(x.id||""))issue("error","ID形式が不正です");if(ids.has(x.id))issue("error","IDが重複しています");ids.add(x.id)}
 for(const key of ["date","debutDate","joinDate"])if((x[key]||key==="date"&&["news","schedule"].includes(kind))&&!validDate(x[key]))issue("error",key+"が実在する日付ではありません");
 if(kind==="news"&&Array.isArray(x.memberIds))for(const id of x.memberIds){const m=members.find(t=>t.id===id);if(!m)issue("warning","関連メンバーIDが見つかりません: "+id);else if(x.published===true&&m.published!==true)issue("warning","非公開メンバーへの関連付けがあります: "+id)}
 if(kind==="schedule"){const error=scheduleSourceError(x)||cmsScheduleTimeError(x);if(error)issue("error",error);}
 if(kind==="schedule"){const error=cmsScheduleIdentityError(x,ids,keys);if(error)issue("error",error);}
 if(kind==="schedule"){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time||""))issue("error","開始時刻が不正です");const error=scheduleParticipantError(x,members);if(error)issue("error",error);const ids=scheduleParticipantIds(x,members);if(!ids.length)issue("warning","登録メンバーに一致する名前がありません");for(const id of ids){const t=members.find(m=>m.id===id);if(!t)issue("warning","参加メンバーIDが見つかりません: "+id);else if(x.published===true&&t.published!==true)issue("warning","非公開メンバーへの関連付けがあります: "+id)}}
 if(kind==="talents"){const error=profileLinkError(x.links)||memberVoiceError(x);if(error)issue("error",error);for(const [key,label] of VOICE_SLOTS)if(validVoicePath(x.id,x[key])&&paths&&!paths.has(x[key]))issue("warning",label+"の音声がGitHubに見つかりません: "+x[key]);}
 if(kind==="talents"&&x.imageColor&&!/^#[0-9a-f]{6}$/i.test(x.imageColor))issue("error","イメージカラーは #RRGGBB 形式で指定してください");
 if(kind==="settings"&&paths&&Array.isArray(x.renewalCms?.banners))for(const b of x.renewalCms.banners)if(cmsSafeImage(b?.image)&&!paths.has(b.image))issue("warning","GitHubにバナー画像が見つかりません: "+b.image);
 if(kind==="settings"&&officialXError(x))issue("error",officialXError(x));
 if(kind==="settings"){const error=renewalCmsError(x.renewalCms);if(error)issue("error",error);else if(x.renewalCms!==undefined&&x.published!==true)issue("error","公開サイト構成は設定有効時のみ使用できます");}
 if(kind==="settings"&&cohortPolicyError(x.openCohorts))issue("error",cohortPolicyError(x.openCohorts));
 if(kind==="talents"){const error=memberCohortError(x,baseline.talents?.find(t=>t.id===x.id),openCohorts(baseline.settings));if(error)issue("error",error)}
 if(kind==="home"&&Array.isArray(x.featuredIds))for(const id of x.featuredIds)if(!members.some(t=>t.id===id&&t.published===true))issue("warning","公開メンバーに存在しないピックアップID: "+id);
 for(const key of ["iconImage","avatarImage","avatarImages","thumbnailImage","heroImage","seoImage"]){const values=Array.isArray(x[key])?x[key]:x[key]?[x[key]]:[];for(const v of values){if(typeof v!=="string"){issue("error",key+"の画像パスが不正です");continue}if(/^https:\/\//i.test(v)){issue("warning",key+"の外部画像は到達確認対象外です");continue}if(!/^assets\/(?:image|images)\/[A-Za-z0-9_./-]+\.(png|jpe?g|webp|gif)$/i.test(v)||v.split("/").includes(".."))issue("error",key+"の画像パスが不正です");else if(paths&&!paths.has(v))issue("warning","GitHubに画像が見つかりません: "+v)}}
 });
 }return issues;
}
function showCheck(issues,note){$("cms-check-status").textContent="エラー "+issues.filter(x=>x.level==="error").length+"件 / 警告 "+issues.filter(x=>x.level==="warning").length+"件。"+note;$("cms-check-results").replaceChildren(...issues.map(x=>{const p=document.createElement("p");p.className="cms-check-"+x.level;p.textContent=(x.level==="error"?"エラー":"警告")+" | "+LABELS[x.kind]+(x.index>=0?" "+(x.index+1)+"件目":"")+" | "+x.message;return p}))}
$("cms-check-open").onclick=()=>{$("cms-check-panel").hidden=false;showCheck(checkData(data),"画像・音声の存在確認は未実施です。");$("cms-check-panel").scrollIntoView({block:"start"})};
$("cms-check-close").onclick=()=>{$("cms-check-panel").hidden=true};
$("cms-check-run").onclick=async()=>{const button=$("cms-check-run");button.disabled=true;let paths=null,note="画像・音声の存在確認は未実施です。";try{if(authReady()){const r=await githubRequest("/repos/"+REPO+"/git/trees/"+BRANCH+"?recursive=1");if(!r.ok)throw Error("GitHub取得失敗");const tree=await r.json();if(tree.truncated||!Array.isArray(tree.tree))throw Error("一覧不完全");paths=new Set(tree.tree.filter(x=>x.type==="blob").map(x=>x.path));note="GitHub内の画像・音声パスを確認しました。外部画像は未確認です。"}}catch(e){note="画像確認を完了できませんでした: "+e.message}finally{showCheck(checkData(data,paths),note);button.disabled=false}};
const mediaPanel=$("cms-media-panel");let mediaFiles=[],mediaBusy=false;
const mediaPath=p=>/^assets\/(?:image|images)\/[A-Za-z0-9_./-]+\.(png|jpe?g|webp|gif)$/i.test(p)&&!p.split("/").includes("..");
function mediaRefs(path){const out=[];for(const [source,sets] of [["編集中",data],["読み込み時の公開データ",baseline]])for(const k of Object.keys(FILES))for(const item of sets[k]||[]){if(k==="talents"&&Array.isArray(item.works))for(const w of item.works)if(w?.thumbnailImage===path)out.push(source+" / 作品 / "+(item.name||item.id)+" / "+w.title);if(k==="settings"&&Array.isArray(item.renewalCms?.banners))for(const b of item.renewalCms.banners)if(b?.image===path)out.push(source+" / メインバナー / "+b.id);for(const field of ["iconImage","avatarImage","avatarImages","thumbnailImage","heroImage","seoImage"]){const v=item[field];if(v===path||(Array.isArray(v)&&v.some(entry=>entry===path||entry?.src===path)))out.push(source+" / "+LABELS[k]+" / "+(item.name||item.title||item.id||"設定")+" / "+field)}}return out}
function renderMedia(){const q=$("cms-media-search").value.toLowerCase(),category=$("cms-media-category").value,unused=$("cms-media-unused").checked;const list=mediaFiles.filter(f=>f.path.toLowerCase().includes(q)&&(!category||f.path.startsWith(category))&&(!unused||!mediaRefs(f.path).length));$("cms-media-count").textContent=list.length+" / "+mediaFiles.length+" 件";$("cms-media-grid").replaceChildren(...list.map(f=>{const card=document.createElement("article");card.className="cms-media-card";const img=document.createElement("img");img.src=f.path;img.loading="lazy";img.alt=f.path.split("/").pop();const name=document.createElement("strong");name.textContent=img.alt;const info=document.createElement("small");const refs=mediaRefs(f.path);info.textContent=Math.ceil(f.size/1024)+" KB / "+(refs.length?"参照あり":"登録データ内の参照なし");const detail=document.createElement("button");detail.type="button";detail.textContent="詳細・再利用";detail.className="btn secondary";detail.onclick=()=>{ $("cms-media-path").value=f.path;$("cms-media-detail").textContent=refs.length?refs.join("\n"):"登録データ内に参照はありません。固定HTML・CSS・過去履歴での使用は未確認です。";$("cms-media-apply").disabled=false};card.append(img,name,info,detail);return card}))}
async function mediaLoad(){if(mediaBusy)return;mediaBusy=true;try{if(!authReady())throw Error("GitHubへログインしてください。");const r=await githubRequest("/repos/"+REPO+"/git/trees/"+BRANCH+"?recursive=1");if(!r.ok)throw Error("画像一覧取得に失敗しました ("+r.status+")");const tree=await r.json();if(tree.truncated)throw Error("一覧が途中で切れています。取得を中止しました。");mediaFiles=tree.tree.filter(f=>f.type==="blob"&&mediaPath(f.path));renderMedia();$("cms-media-status").textContent="画像一覧を取得しました。"}catch(e){$("cms-media-status").textContent=e.message}finally{mediaBusy=false}}
$("cms-media-open").onclick=()=>{mediaPanel.hidden=false;mediaPanel.scrollIntoView({block:"start"});mediaLoad()};
$("cms-media-close").onclick=()=>{mediaPanel.hidden=true};
$("cms-media-load").onclick=mediaLoad;
for(const id of ["cms-media-search","cms-media-category","cms-media-unused"])$(id).addEventListener("input",renderMedia);
$("cms-media-copy").onclick=async()=>{try{await navigator.clipboard.writeText($("cms-media-path").value);$("cms-media-status").textContent="画像パスをコピーしました。"}catch{$("cms-media-path").select();$("cms-media-status").textContent="選択されたパスをコピーしてください。"}};
$("cms-media-apply").onclick=()=>{if(imageBusy||publishing||!dataReady){$("cms-media-status").textContent="処理中は設定できません。";return}const path=$("cms-media-path").value,key=$("cms-media-field").value,el=$("content-form").elements.namedItem(key);if(!mediaFiles.some(f=>f.path===path)||!el||!SCHEMAS[current].some(f=>f[0]===key&&["image","gallery"].includes(f[2]))){$("cms-media-status").textContent="対象の編集カテゴリ・画像欄を選択してください。";return}const folder=key==="thumbnailImage"?"news":key==="heroImage"?"home":"talents";if(!path.startsWith("assets/images/"+folder+"/")){$("cms-media-status").textContent="この画像欄には対応するカテゴリの画像を選択してください。";return}if(key==="avatarImages"){const values=galleryValues(el);if(!values.some(entry=>entry.src===path))values.push({src:path});el.value=JSON.stringify(values);renderGallery(el)}else{el.value=path;renderSingleImage(key,path)}formDirty=true;updateProfileSummary();editorMode(true);const group=el.closest("[data-profile-group]");if(group&&group.hidden)$("cms-profile-tabs").children[Number(group.dataset.profileGroup)]?.click();$("cms-media-status").textContent="編集フォームに設定しました。保存してから公開してください。"};
$("cms-media-upload").onclick=openCmsMediaPortal;
const historyPanel=$("cms-history-panel"),historyKind=$("cms-history-kind"),historyList=$("cms-history-list"),historyStatus=$("cms-history-status");
let historySnapshot=null,historyBusy=false;
function clearHistory(){historySnapshot=null;$("cms-history-meta").textContent="";$("cms-history-diff").replaceChildren();$("cms-history-restore").disabled=true;$("cms-history-content").textContent="";historyList.replaceChildren()}
async function historyAction(fn){if(historyBusy)return;historyBusy=true;for(const id of ["cms-history-load","cms-history-kind","cms-history-close","cms-history-open"])$(id).disabled=true;try{if(!authReady())throw Error("GitHubへログインしてください。");await fn()}catch(e){historyStatus.textContent=e.message}finally{historyBusy=false;for(const id of ["cms-history-load","cms-history-kind","cms-history-close","cms-history-open"])$(id).disabled=false}}
$("cms-history-open").addEventListener("click",()=>{historyPanel.hidden=false;historyKind.value=current;clearHistory();historyStatus.textContent="カテゴリを選び、履歴を取得してください。";historyPanel.scrollIntoView({block:"start"})});
$("cms-history-close").addEventListener("click",()=>{clearHistory();historyPanel.hidden=true});
historyKind.addEventListener("change",()=>{clearHistory();historyStatus.textContent="履歴を取得してください。"});
$("cms-history-load").addEventListener("click",()=>historyAction(async()=>{
 clearHistory();const kind=historyKind.value;historyStatus.textContent="履歴を取得中...";
 const q=new URLSearchParams({sha:BRANCH,path:"data/"+FILES[kind],per_page:"20"});
 const r=await githubRequest("/repos/"+REPO+"/commits?"+q);if(!r.ok)throw Error("履歴取得に失敗しました ("+r.status+")");
 const list=await r.json();if(!Array.isArray(list))throw Error("履歴形式が不正です");
 for(const entry of list){if(!/^[a-f0-9]{40}$/.test(entry.sha))continue;const b=document.createElement("button");b.type="button";b.className="cms-history-entry";b.textContent=(entry.commit?.committer?.date||"")+" | "+entry.sha.slice(0,8)+" | "+(entry.author?.login?"@"+entry.author.login:entry.commit?.author?.name||"作者不明")+" | "+(entry.commit?.message||"");b.addEventListener("click",()=>historyAction(async()=>{
 historySnapshot=null;$("cms-history-restore").disabled=true;$("cms-history-content").textContent="";$("cms-history-meta").textContent="";$("cms-history-diff").replaceChildren();
 const response=await githubRequest("/repos/"+REPO+"/contents/data/"+FILES[kind]+"?ref="+entry.sha);if(!response.ok)throw Error("過去データを取得できません ("+response.status+")");
 const file=await response.json();const items=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0))));
 if(!Array.isArray(items))throw Error("過去データ形式が不正です");
 const validation=validateDataset(kind,JSON.parse(JSON.stringify(items)))||(kind==="schedule"?recurringChangeError(baseline.schedule,items):"");$("cms-history-content").textContent=JSON.stringify(items,null,2);
 $("cms-history-meta").textContent="比較基準：読み込み時の公開データ / 過去版："+entry.sha.slice(0,8)+" / GitHub作者："+(entry.author?.login?"@"+entry.author.login:entry.commit?.author?.name||"不明");
 const diff=changes(kind,items),target=$("cms-history-diff");target.replaceChildren();const lead=document.createElement("p");lead.textContent="過去版へ戻した場合の差分 "+diff.length+"件（未公開の下書きは比較対象外）";target.append(lead);
 for(const d of diff){const detail=document.createElement("details"),summary=document.createElement("summary");summary.textContent=d.type+"｜"+(d.after?.name||d.after?.title||d.before?.name||d.before?.title||d.after?.id||d.before?.id||LABELS[kind]);detail.className="cms-change-row";detail.append(summary);for(const k of new Set([...Object.keys(d.before||{}),...Object.keys(d.after||{})])){const before=d.before?.[k],after=d.after?.[k];if(canonical(before)===canonical(after))continue;const row=document.createElement("div");row.className="cms-change-field";const label=document.createElement("strong");label.textContent=SCHEMAS[kind].find(f=>f[0]===k)?.[1]||k;row.append(label);for(const [title,v] of [["現在の公開版",before],["選択した過去版",after]]){const box=document.createElement("div"),small=document.createElement("small"),pre=document.createElement("pre");small.textContent=title;pre.textContent=v===undefined?"（なし）":JSON.stringify(v,null,2);box.append(small,pre);row.append(box);}detail.append(row);}target.append(detail);}
 historyStatus.textContent=items.length+"件 / "+entry.sha.slice(0,8)+(validation?" / 復元不可: "+validation:" / 復元可能");
 if(!validation){historySnapshot={kind,items,sha:entry.sha};$("cms-history-restore").disabled=false}
 }));historyList.append(b)}
 historyStatus.textContent=list.length+"件の履歴（最大20件）";
}));
$("cms-history-restore").addEventListener("click",()=>{
 if(historyBusy||publishing||!historySnapshot||!authReady())return;
 const {kind,items,sha}=historySnapshot;
 if(kind==="schedule"){const error=recurringChangeError(baseline.schedule,items);if(error){status(error);return;}}
 if(!confirm(LABELS[kind]+"を "+sha.slice(0,8)+" 時点の内容に置き換えます。現在の保存済み編集内容と未保存の入力は失われます。GitHubにはまだ公開しません。続けますか？"))return;
 data[kind]=JSON.parse(JSON.stringify(items));current=kind;editing=-1;renderTabs();saveDraft();status("過去データを編集用に復元しました。変更内容を確認してから公開してください。");historyPanel.hidden=true;clearHistory();
});
const previewPanel=$("cms-preview-panel"),previewFrame=$("cms-preview-frame"),previewTarget=$("cms-preview-target");
function closePreview(){previewFrame.removeAttribute("src");previewPanel.hidden=true;try{sessionStorage.removeItem("poppoo-cms-preview")}catch{}}
function refreshPreview(){
 try{
 const snapshot=JSON.parse(JSON.stringify(Object.fromEntries(Object.keys(FILES).map(k=>["data/"+FILES[k],data[k]]))));
 const selected=JSON.parse(previewTarget.value);const [page,kind,id]=selected;
 if(kind){const item=snapshot["data/"+FILES[kind]].find(x=>x.id===id);if(!item)throw Error("対象が見つかりません");item.published=true}
 const u=new URL(page,location.href);u.searchParams.set("cmsPreview","1");u.searchParams.set("lang",$("cms-preview-language").value);if(id)u.searchParams.set("id",id);
 sessionStorage.setItem("poppoo-cms-preview",JSON.stringify(snapshot));previewFrame.style.width=$("cms-preview-width").value+"px";previewFrame.src=u.href;$("cms-preview-status").textContent="保存済み編集データを表示しています。GitHubへの公開は行っていません。";
 }catch(e){previewFrame.removeAttribute("src");$("cms-preview-status").textContent="プレビューを開けません: "+e.message}
}
$("cms-preview-open").addEventListener("click",()=>{
 const options=[["index.html",null,null,"トップページ"],["about.html",null,null,"コミュニティ概要"],["audition.html",null,null,"参加案内"],["contact.html",null,null,"お問い合わせ"],["talents.html",null,null,"メンバー一覧"],["news.html",null,null,"お知らせ一覧"],["schedule.html",null,null,"配信予定一覧"],["activity.html",null,null,"活動実績一覧"],["anniversary.html",null,null,"記念日カレンダー"],...data.talents.map(t=>["talent.html","talents",t.id,"メンバー: "+t.name]),...data.news.map(n=>["news-detail.html","news",n.id,"記事: "+n.title])];
 previewTarget.replaceChildren(...options.map(([page,kind,id,label])=>{const o=document.createElement("option");o.value=JSON.stringify([page,kind,id]);o.textContent=label;return o}));previewPanel.hidden=false;refreshPreview();previewPanel.scrollIntoView({block:"start"});
});
$("cms-preview-refresh").addEventListener("click",refreshPreview);
previewTarget.addEventListener("change",refreshPreview);
$("cms-preview-language").addEventListener("change",refreshPreview);
$("cms-preview-width").addEventListener("change",()=>{previewFrame.style.width=$("cms-preview-width").value+"px"});
$("cms-preview-close").addEventListener("click",closePreview);
window.addEventListener("pagehide",closePreview);
(async()=>{
 try{await loadRemote();dataReady=true}catch(e){updateAuthUI();status(e.message+"。再読み込みしてください。");return}
 try{const draft=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null"),previous=JSON.parse(localStorage.getItem(BASELINE_KEY)||"null");if(draft&&typeof draft==="object")for(const key of Object.keys(FILES))if(Array.isArray(draft[key])){if(canonical(draft[key])===canonical(baseline[key]))continue;if(previous&&canonical(draft[key])===canonical(previous[key]))continue;if(!previous||canonical(previous[key])!==canonical(baseline[key]))draftConflict=true;data[key]=draft[key]}}catch{draftConflict=true}
 renderTabs();status(draftConflict?"保存済み下書きの比較基準を確認できません。内容を控えて公開データを読み直してください。公開は停止しています。":"準備完了。編集内容はこのブラウザー内に一時保存されます。");
})();
})();