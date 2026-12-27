// Public UI language foundation (M1). Content and CMS data remain in Japanese.
const PUBLIC_LANGUAGES={ja:"日本語",en:"English",ko:"한국어","zh-Hant":"繁體中文","zh-Hans":"简体中文",id:"Bahasa Indonesia",th:"ภาษาไทย"};
const PUBLIC_UI={
 ja:{members:"メンバー",schedule:"配信予定",news:"お知らせ",about:"ぽっぽーについて",join:"参加案内",home:"ぽっぽー トップページ",search:"検索",siteSearch:"サイト内検索",menuOpen:"メニューを開く",menuClose:"メニューを閉じる",navigation:"メインナビゲーション",language:"表示言語",skip:"本文へ移動",contents:"コンテンツ",guide:"ご案内",community:"コミュニティについて",memberList:"参加メンバー",anniversary:"記念日カレンダー",activity:"メンバーの活動実績",contact:"お問い合わせ",policy:"プライバシー・サイトポリシー",memberLogin:"メンバーログイン",footerLogin:"メンバー専用ログイン",backTop:"ページ上部へ",footerLine1:"「好き」を配信に。「個性」を輝きに。",footerLine2:"一人ひとりの個性と、自分らしい配信活動を応援します。"},
 en:{members:"Members",schedule:"Schedule",news:"News",about:"About",join:"Join us",home:"Poppoo home",search:"Search",siteSearch:"Site search",menuOpen:"Open menu",menuClose:"Close menu",navigation:"Main navigation",language:"Display language",skip:"Skip to content",contents:"Explore",guide:"Information",community:"About our community",memberList:"Our members",anniversary:"Anniversaries",activity:"Member achievements",contact:"Contact",policy:"Privacy & site policy",memberLogin:"Member login",footerLogin:"Member login (Japanese)",backTop:"Back to top",footerLine1:"Turn your passion into streams. Let your individuality shine.",footerLine2:"We support every member’s individuality and creative journey."}
};
Object.assign(PUBLIC_UI,{"ko":{"members":"멤버","schedule":"방송 일정","news":"공지사항","about":"소개","join":"참여 안내","home":"Poppoo 홈페이지","search":"검색","siteSearch":"사이트 검색","menuOpen":"메뉴 열기","menuClose":"메뉴 닫기","navigation":"주 메뉴","language":"표시 언어","skip":"본문으로 이동","contents":"콘텐츠","guide":"안내","community":"커뮤니티 소개","memberList":"참여 멤버","anniversary":"기념일 달력","activity":"멤버 활동 실적","contact":"문의","policy":"개인정보 및 사이트 정책","memberLogin":"멤버 로그인","footerLogin":"멤버 로그인(일본어)","backTop":"맨 위로","footerLine1":"좋아하는 것을 방송으로. 개성을 빛나게.","footerLine2":"각자의 개성과 자신만의 방송 활동을 응원합니다."},"zh-Hant":{"members":"成員","schedule":"直播行程","news":"最新消息","about":"關於我們","join":"加入指南","home":"Poppoo 首頁","search":"搜尋","siteSearch":"站內搜尋","menuOpen":"開啟選單","menuClose":"關閉選單","navigation":"主導覽","language":"顯示語言","skip":"跳至主要內容","contents":"內容","guide":"資訊","community":"關於社群","memberList":"參與成員","anniversary":"紀念日日曆","activity":"成員活動成果","contact":"聯絡我們","policy":"隱私與網站政策","memberLogin":"成員登入","footerLogin":"成員登入（日文）","backTop":"返回頂端","footerLine1":"將熱愛化為直播。讓個性綻放光芒。","footerLine2":"支持每位成員的個性與自主直播活動。"},"zh-Hans":{"members":"成员","schedule":"直播日程","news":"最新消息","about":"关于我们","join":"加入指南","home":"Poppoo 首页","search":"搜索","siteSearch":"站内搜索","menuOpen":"打开菜单","menuClose":"关闭菜单","navigation":"主导航","language":"显示语言","skip":"跳至主要内容","contents":"内容","guide":"信息","community":"关于社区","memberList":"参与成员","anniversary":"纪念日日历","activity":"成员活动成果","contact":"联系我们","policy":"隐私与网站政策","memberLogin":"成员登录","footerLogin":"成员登录（日语）","backTop":"返回顶部","footerLine1":"将热爱化为直播。让个性绽放光芒。","footerLine2":"支持每位成员的个性与自主直播活动。"}});
Object.assign(PUBLIC_UI,{"id":{"members":"Anggota","schedule":"Jadwal siaran","news":"Pengumuman","about":"Tentang kami","join":"Bergabung","home":"Beranda Poppoo","search":"Cari","siteSearch":"Pencarian situs","menuOpen":"Buka menu","menuClose":"Tutup menu","navigation":"Navigasi utama","language":"Bahasa tampilan","skip":"Lompat ke konten","contents":"Konten","guide":"Informasi","community":"Tentang komunitas","memberList":"Anggota kami","anniversary":"Hari istimewa","activity":"Pencapaian anggota","contact":"Kontak","policy":"Privasi dan kebijakan situs","memberLogin":"Masuk anggota","footerLogin":"Masuk anggota (bahasa Jepang)","backTop":"Kembali ke atas","footerLine1":"Wujudkan hal yang kamu sukai lewat siaran. Biarkan keunikanmu bersinar.","footerLine2":"Kami mendukung keunikan dan kegiatan siaran setiap anggota."},"th":{"members":"สมาชิก","schedule":"ตารางไลฟ์","news":"ประกาศ","about":"เกี่ยวกับเรา","join":"เข้าร่วม","home":"หน้าแรก Poppoo","search":"ค้นหา","siteSearch":"ค้นหาในเว็บไซต์","menuOpen":"เปิดเมนู","menuClose":"ปิดเมนู","navigation":"เมนูหลัก","language":"ภาษาที่แสดง","skip":"ข้ามไปยังเนื้อหา","contents":"เนื้อหา","guide":"ข้อมูล","community":"เกี่ยวกับชุมชน","memberList":"สมาชิกของเรา","anniversary":"ปฏิทินวันสำคัญ","activity":"ผลงานของสมาชิก","contact":"ติดต่อเรา","policy":"ความเป็นส่วนตัวและนโยบายเว็บไซต์","memberLogin":"เข้าสู่ระบบสมาชิก","footerLogin":"เข้าสู่ระบบสมาชิก (ภาษาญี่ปุ่น)","backTop":"กลับด้านบน","footerLine1":"เปลี่ยนสิ่งที่รักเป็นการไลฟ์ เปล่งประกายในแบบของคุณ","footerLine2":"เราสนับสนุนเอกลักษณ์และกิจกรรมไลฟ์ในแบบของสมาชิกแต่ละคน"}});
const PUBLIC_LANGUAGE_KEY="poppoo-public-language-v1";
function supportedPublicLanguage(value){return typeof value==="string"&&Object.prototype.hasOwnProperty.call(PUBLIC_LANGUAGES,value)}
function canonicalPublicLanguage(value){if(typeof value!=="string"||value.length>35)return null;const parts=value.toLowerCase().split("-");if(!parts.every(p=>/^[a-z0-9]{1,8}$/.test(p)))return null;if(parts[0]==="zh"){if(parts.includes("hant")||["tw","hk","mo"].includes(parts[1]))return "zh-Hant";if(parts.length===1||parts.includes("hans")||["cn","sg"].includes(parts[1]))return "zh-Hans";return null}return supportedPublicLanguage(parts[0])?parts[0]:null}
function resolvePublicLanguage(requested,saved,enabled=true){return !enabled?"ja":canonicalPublicLanguage(requested)||canonicalPublicLanguage(saved)||"ja"}
for(const [lang,labels] of Object.entries({"ja":["ファン向け","コミュニティ案内","お気に入り"],"en":["For fans","Community","Favorites"],"ko":["팬을 위한 정보","커뮤니티 안내","즐겨찾기"],"zh-Hant":["粉絲資訊","社群資訊","我的收藏"],"zh-Hans":["粉丝资讯","社区资讯","我的收藏"],"id":["Untuk penggemar","Komunitas","Favorit"],"th":["สำหรับแฟน ๆ","ข้อมูลชุมชน","รายการโปรด"]}))Object.assign(PUBLIC_UI[lang],{fanNavigation:labels[0],communityNavigation:labels[1],favorites:labels[2]});
function publicUiText(key,lang){return PUBLIC_UI[lang]?.[key]??PUBLIC_UI.ja[key]??key}
function readPublicLanguage(url,storage,enabled){if(!enabled)return "ja";let saved=null;try{saved=storage?.getItem(PUBLIC_LANGUAGE_KEY)}catch{}const lang=resolvePublicLanguage(url.searchParams.get("lang"),saved,true);if(canonicalPublicLanguage(url.searchParams.get("lang")))try{storage?.setItem(PUBLIC_LANGUAGE_KEY,lang)}catch{}return lang}
function publicLanguageUrl(url,lang){const result=new URL(url.href);if(supportedPublicLanguage(lang))result.searchParams.set("lang",lang);return result}
function publicNavigationUrl(href,here,lang){
 if(typeof href!=="string"||!href.trim()||href.trim().startsWith("#")||!supportedPublicLanguage(lang))return null;
 try{const url=new URL(href,here);const directory=here.pathname.slice(0,here.pathname.lastIndexOf("/")+1);
 if(url.origin!==here.origin||url.pathname.slice(0,url.pathname.lastIndexOf("/")+1)!==directory||!url.pathname.endsWith(".html")||url.pathname.endsWith("/admin.html")||url.searchParams.has("cmsPreview")||url.searchParams.has("lang"))return null;
 return publicLanguageUrl(url,lang);
 }catch{return null}
}

for(const [lang,label] of Object.entries({ja:"作品一覧",en:"Works",ko:"작품 목록","zh-Hant":"作品列表","zh-Hans":"作品列表",id:"Karya",th:"ผลงาน"}))PUBLIC_UI[lang].works=label;
for(const [lang,label] of Object.entries({ja:"イベント一覧",en:"Events",ko:"이벤트 목록","zh-Hant":"活動列表","zh-Hans":"活动列表",id:"Acara",th:"กิจกรรม"}))PUBLIC_UI[lang].events=label;
for(const [lang,label] of Object.entries({ja:"公式企画",en:"Projects",ko:"공식 기획","zh-Hant":"官方企劃","zh-Hans":"官方企划",id:"Proyek resmi",th:"โครงการทางการ"}))PUBLIC_UI[lang].projects=label;
const renewalNavigation={
 primary:[["members","talents.html"],["schedule","schedule.html"],["news","news.html"]],
 fan:[["events","events.html"],["projects","projects.html"],["works","contents.html"],["anniversary","anniversary.html"],["activity","activity.html"],["favorites","favorites.html"]],
 community:[["about","about.html"],["join","audition.html"],["contact","contact.html"],["policy","policy.html"]]
};
function renewalNavLink([key,href],active,translate){return '<a href="'+href+'"'+(active===href?' aria-current="page"':'')+'>'+translate(key)+'</a>';}
function renewalNavGroup(key,items,active,translate){
 return '<details class="pop-nav-group"'+(items.some(([,href])=>href===active)?' data-current="true"':'')+'><summary>'+translate(key)+' <span aria-hidden="true">⌄</span></summary><div class="pop-nav-group-links">'+items.map(item=>renewalNavLink(item,active,translate)).join("")+'</div></details>';
}
function renewalNavContent(active,translate){
 return renewalNavigation.primary.map(item=>renewalNavLink(item,active,translate)).join("")+renewalNavGroup("fanNavigation",renewalNavigation.fan,active,translate)+renewalNavGroup("communityNavigation",renewalNavigation.community,active,translate);
}

// Dedicated member login; keep separate from public membership applications and CMS.
const MEMBER_PORTAL_URL="https://poppoo-member-portal.rinsei-shirasu.workers.dev/";
const memberPortalLink=(placement)=>placement==="nav"
 ?'<a class="pop-member-portal-link" href="'+MEMBER_PORTAL_URL+'" referrerpolicy="no-referrer"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><span>'+ui("memberLogin")+'</span></a>'
 :'<a class="pop-footer-member-portal" href="'+MEMBER_PORTAL_URL+'" referrerpolicy="no-referrer">'+ui("footerLogin")+'</a>';
const pageFile=location.pathname.split("/").pop()||"index.html";
const localeHome=pageFile.match(/^lang-(en|ko|zh-Hant|zh-Hans|id|th)\.html$/)?.[1];
const shareRoute=pageFile.match(/^share-(member|news)-([A-Za-z0-9_-]+)\.html$/);
const current=shareRoute?(shareRoute[1]==="member"?"talent.html":"news-detail.html"):localeHome?"index.html":pageFile;
const publicDetailId=()=>shareRoute?shareRoute[2]:new URLSearchParams(location.search).get("id");
const publicLanguageEnabled=current!=="admin.html"&&window.parent===window&&!new URLSearchParams(location.search).has("cmsPreview");
let publicLanguageStorage=null;try{if(publicLanguageEnabled)publicLanguageStorage=window.localStorage}catch{}
const verifiedLanguagePreview=(()=>{try{return window.parent!==window&&new URLSearchParams(location.search).has("cmsPreview")&&window.frameElement?.id==="cms-preview-frame"&&window.parent.location.pathname.endsWith("/admin.html")}catch{return false}})();
const publicLanguage=verifiedLanguagePreview?resolvePublicLanguage(new URLSearchParams(location.search).get("lang"),null,true):localeHome||readPublicLanguage(new URL(location.href),publicLanguageStorage,publicLanguageEnabled);
const ui=key=>publicUiText(key,publicLanguage);
// M2: translate authored interface text only, before CMS content is loaded.
const PUBLIC_EN_TEXT={
 "作品一覧":"Works","作品を見る（外部サイト）":"View work (external site)","作品を読み込み中...":"Loading works...","メンバーの創作活動から生まれた作品を紹介します。":"Explore works created by our members.","作品名・メンバー名など":"Work title, member name, etc.","作品はまだありません。":"No works to display.","作品を取得できませんでした。":"Could not load works.","条件に一致する作品はありません。":"No matching works.","動画":"Video","歌・音楽":"Music","ボイス":"Voice","イラスト":"Illustration",
 "REALITY配信者コミュニティ": "REALITY Creator Community",
 "「好き」を配信に。": "Turn your passion into streams.",
 "「個性」を輝きに。": "Let your individuality shine.",
 "ぽっぽーは、配信を楽しむ仲間が集い、それぞれの個性と活動を応援し合うコミュニティです。": "Poppoo brings together creators who enjoy streaming and support one another.",
 "メンバーを見る": "Meet our members",
 "配信予定を見る": "View schedule",
 "お気に入り": "Favorites",
 "ぽっぽーの仲間たち": "Meet the Poppoo community",
 "メンバー": "Members",
 "全員を見る →": "View all members →",
 "読み込み中...": "Loading...",
 "お知らせ": "News",
 "すべて見る →": "View all →",
 "配信予定": "Schedule",
 "一覧を見る →": "View list →",
 "ぽっぽーについて": "About Poppoo",
 "一人ひとりの個性と活動ペースを尊重し、情報交換や交流を通じて互いの活動を応援します。": "We respect each member's individuality and pace, supporting one another through conversation and information sharing.",
 "私たちについて": "About us",
 "参加案内": "Join us",
 "REALITYで活動する方へ。参加条件・費用・応募窓口をご案内します。": "For REALITY creators: learn about eligibility, costs and how to apply.",
 "参加案内を見る": "How to join",
 "ぽっぽー公式アイコン": "Poppoo official icon",
 "参加メンバー一覧": "Member directory",
 "ホーム": "Home",
 "REALITYを中心に活動する配信者コミュニティです。": "A community of creators active primarily on REALITY.",
 "架空事務所 ぽっぽーは、REALITYで活動するVライバーが交流し、互いの活動を応援するコミュニティです。": "Poppoo is a community where virtual streamers on REALITY connect and support one another.",
 "「架空事務所」はコミュニティの名称です。芸能事務所として専属マネジメントを行う組織ではなく、活動の主体は一人ひとりのメンバーです。": "“Fictional agency” is part of our community name. We are not a talent agency providing exclusive management; each member directs their own activities.",
 "名前の由来": "Our name",
 "「ぽっぽー」は汽車の汽笛をイメージした名前です。自分らしい活動へ踏み出すきっかけとなり、その歩みを応援し合える場所でありたいという想いを込めています。": "The name Poppoo evokes a steam train's whistle. We hope to be a place where creators take their first steps in their own way and support one another along the journey.",
 "活動方針": "Community principles",
 "一人ひとりの個性と活動ペースを尊重し、互いに情報交換や交流ができる関係づくりを大切にします。": "We respect each person's individuality and pace, and value relationships that encourage conversation and information sharing.",
 "自分らしく活動する": "Create in your own way",
 "学業や仕事、生活とのバランスを大切にし、活動の内容やペースは本人が決めます。": "Members decide what they create and how often, while balancing study, work and everyday life.",
 "仲間と交流する": "Connect with other creators",
 "参加メンバー全員が交流の場に参加し、情報交換や自主的なコラボを通じて互いの活動を応援します。": "All members participate in a shared space for communication and support one another through information sharing and voluntary collaborations.",
 "参加・活動の自由": "Freedom to participate and create",
 "コミュニティ主催のイベントは行わず、メンバーの自主的な活動を尊重します。活動の休止・退会は随時申請できます。": "The community does not organize its own events and respects members' independent activities. Members may request a break or withdrawal at any time.",
 "参加費用・配信収益について →": "Costs and streaming revenue →",
 "コミュニティ概要": "Community overview",
 "名称": "Name",
 "架空事務所 ぽっぽー": "Poppoo (架空事務所 ぽっぽー)",
 "運営者名": "Operator",
 "ぽっぽー運営": "Poppoo management",
 "代表者": "Representative",
 "盛り上げ会長": "Community engagement chair",
 "設立・活動開始": "Founded",
 "2026年11月25日": "November 25, 2026",
 "活動拠点": "Location",
 "日本国内・オンライン": "Japan / Online",
 "活動形態": "Community type",
 "REALITYを中心とした配信者コミュニティ": "Creator community focused on REALITY",
 "参加メンバーを見る →": "Meet our members →",
 "参加案内を見る →": "How to join →",
 "REALITYで活動する方の参加条件・費用・応募方法をご案内します。": "Information on eligibility, costs and how to apply for REALITY creators.",
 "ぽっぽーは、配信者同士の交流を目的としたコミュニティです。参加は芸能事務所への専属所属を意味するものではありません。": "Poppoo is a community for creators to connect. Joining does not mean exclusive affiliation with a talent agency.",
 "活動方針を確認する →": "Read our community principles →",
 "参加申込み": "Applications",
 "応募窓口を準備中です。": "Applications are being prepared.",
 "現在、このページから応募を送信することはできません。受付方法は決まり次第お知らせします。": "Applications cannot currently be submitted from this page. We will announce the application process once it is ready.",
 "参加条件": "Eligibility",
 "REALITYで配信活動を行いたい方": "People who wish to stream on REALITY",
 "REALITYの利用条件を満たし、別途審査を受けられる方（コミュニティ独自の応募年齢制限はありません）": "People who meet REALITY's terms of use and can undergo a separate review (the community has no additional application age limit).",
 "コミュニティの活動方針やルールを理解し、責任をもって活動できる方": "People who understand the community's principles and rules and can act responsibly.",
 "費用・配信収益": "Costs and streaming revenue",
 "参加費・月額費用": "Joining and monthly fees",
 "無料": "Free",
 "配信収益": "Streaming revenue",
 "原則、本人に帰属": "In principle, belongs to the individual creator",
 "他の事務所に所属している場合は、所属事務所との契約内容に従います。": "If you belong to another agency, the terms of your agreement with that agency apply.",
 "よくある質問": "Frequently asked questions",
 "他の事務所に所属していても参加できますか？": "Can I join if I belong to another agency?",
 "他の事務所に所属している方も参加できます。事前に所属事務所との契約やルールをご確認ください。": "Yes. Please check your agency's agreement and rules in advance.",
 "活動を休止・退会できますか？": "Can I take a break or leave?",
 "休止・退会は随時申請できます。": "You may request a break or withdrawal at any time.",
 "メンバー同士で交流やコラボはできますか？": "Can members connect and collaborate?",
 "メンバー全員が参加する交流の場があり、自主的なコラボも可能です。": "All members have a shared space for communication, and voluntary collaborations are possible.",
 "活動方針を見る": "Community principles",
 "お問い合わせについて →": "Contact information →",
 "お問い合わせ": "Contact",
 "ぽっぽー運営へのご連絡・ご相談についてご案内します。": "Information on contacting and consulting Poppoo management.",
 "受付窓口": "Contact channel",
 "お問い合わせ窓口を準備中です。": "Our contact channel is being prepared.",
 "現在、このページからお問い合わせを送信することはできません。受付方法は決まり次第お知らせします。": "Inquiries cannot currently be submitted from this page. We will announce the contact process once it is ready.",
 "お問い合わせ内容": "Types of inquiries",
 "コミュニティ・参加について": "Community and membership",
 "活動方針、運営、参加条件など。": "Community principles, management, eligibility and related topics.",
 "交流・コラボについて": "Connections and collaborations",
 "コミュニティに関する交流やコラボのご相談。個々のメンバーへの依頼は、本人の連絡先をご確認ください。": "Inquiries about community connections or collaborations. For requests to individual members, please use their own contact channels.",
 "公式サイトについて": "Official website",
 "掲載情報、権利に関するご連絡、表示やリンクの不具合など。": "Published information, rights-related inquiries, display or link problems and similar matters.",
 "ご連絡の際のお願い": "When contacting us",
 "受付窓口が公開された後は、ご相談の内容を具体的にお知らせください。サイトの不具合については、対象ページのURLや発生状況をお伝えいただけると確認しやすくなります。": "Once the contact channel is available, describe your inquiry in detail. For website issues, include the affected URL and circumstances to help us investigate.",
 "個人情報や非公開情報は、SNSの公開投稿など第三者が閲覧できる場所へ送らないでください。": "Do not send personal or non-public information through publicly visible channels such as public social media posts.",
 "個人の配信や活動に関するご質問は、各メンバーのプロフィールや本人のSNS・配信先をご確認ください。": "For questions about individual streams or activities, please check each member's profile, social media or streaming channels.",
 "メンバー一覧 →": "Member directory →",
 "プライバシー・サイトポリシー →": "Privacy & site policy →",
 "プライバシー・サイトポリシー": "Privacy & site policy",
 "本サイトでの情報の取り扱いと利用上の基本事項をご案内します。": "How this site handles information and the basic terms of its use.",
 "目次": "Contents",
 "基本方針": "Basic principles",
 "個人情報の取り扱い": "Personal information",
 "掲載情報": "Published information",
 "アクセス情報": "Access information",
 "外部サービス・リンク": "External services and links",
 "著作権・掲載素材": "Copyright and published materials",
 "禁止事項": "Prohibited activities",
 "免責事項": "Disclaimer",
 "改定について": "Revisions",
 "架空事務所 ぽっぽーの運営者（以下「ぽっぽー運営」）は、公式サイト（以下「本サイト」）の運営にあたり、利用者および掲載対象者のプライバシーと権利に配慮します。本ポリシーは、本サイトにおける情報の取り扱いと利用上の基本事項を定めるものです。": "The operators of Poppoo (“Poppoo management”) respect the privacy and rights of visitors and persons featured on this official website (“the Site”). This policy sets out how information is handled and the basic terms of use.",
 "一般閲覧者向けの公開ページには、お問い合わせ・応募情報を直接送信するフォームを設置していません。外部受付窓口を案内する場合は、リンク先で情報の取り扱いをご確認ください。": "Public pages do not contain forms for directly submitting inquiries or applications. If an external contact channel is provided, please check its information handling practices.",
 "今後、ぽっぽー運営が応募・お問い合わせ等により個人情報を取得する場合は、受付時に取得する情報、利用目的、管理方法および問い合わせ方法を案内し、必要に応じて本ポリシーを更新します。": "If Poppoo management collects personal information through applications or inquiries in the future, it will explain the information collected, its purpose, management practices and contact methods at the time of collection, and update this policy as needed.",
 "公開プロフィール・掲載情報": "Public profiles and published information",
 "メンバーの活動名、プロフィール、配信予定、活動実績等は、活動の紹介を目的に掲載します。外部コラボ相手の情報は、掲載許諾を確認したうえで掲載する運用とします。": "Members' creator names, profiles, schedules and achievements are published to introduce their activities. Information about external collaborators is published after permission is confirmed.",
 "本サイトは公開リポジトリを利用しているため、登録された公開用データはページ上で非表示にしても閲覧される可能性があります。非表示設定は機密情報の保護を目的とするものではありません。": "The Site uses a public repository. Data intended for publication may remain accessible even if hidden on a page. Visibility settings are not intended to protect confidential information.",
 "掲載内容の訂正・削除に関するご相談は、": "For requests to correct or remove published information, please check the availability of our",
 "お問い合わせページ": "contact page",
 "で受付状況をご確認ください。": ".",
 "アクセス情報について": "Access information",
 "本サイトの公開・運用に利用するホスティングサービス等において、アクセス日時、接続元情報、ブラウザ情報などがサービス提供者により記録される場合があります。": "Service providers used to host and operate the Site may record access times, connection information and browser information.",
 "これらの情報の取得・利用・保存については、各サービス提供者の規約およびプライバシーポリシーをご確認ください。ぽっぽー運営が独自にアクセス解析ツール等を導入する場合は、その内容に応じて本ページで案内します。": "Please review each provider's terms and privacy policy for details of collection, use and storage. If Poppoo management introduces its own analytics tools, information will be provided here as appropriate.",
 "お気に入り機能は、登録したメンバーのIDを利用者のブラウザー内のローカルストレージに保存します。この機能自体はお気に入りの登録内容を運営側のサーバーへ送信しません。登録解除またはブラウザーのサイトデータ削除により消去できます。端末間の同期は行いません。": "Favorites stores selected member IDs in your browser's local storage. The feature itself does not send selections to management servers. You can remove selections or clear your browser's site data. Favorites do not sync across devices.",
 "外部サービス・リンクについて": "External services and links",
 "本サイトでは、配信プラットフォームやSNSなど、外部サービスへのリンクを掲載する場合があります。リンク先での情報の取り扱い、提供内容および利用条件については、各サービスの運営者が定める規約・プライバシーポリシーをご確認ください。": "The Site may link to external services such as streaming platforms and social media. Please consult each service operator's terms and privacy policy for information handling, content and conditions of use.",
 "外部サービスの利用は、利用者ご自身の判断と責任でお願いいたします。": "Use external services at your own discretion and responsibility.",
 "著作権・掲載素材について": "Copyright and published materials",
 "本サイトに掲載する文章、画像、ロゴ、音声、その他の素材に関する権利は、ぽっぽー運営または正当な権利を有する権利者に帰属します。法令上認められる場合を除き、権利者の許可なく転載、複製、改変、再配布等を行うことを禁止します。": "Rights to text, images, logos, audio and other materials on the Site belong to Poppoo management or their legitimate rights holders. Except as permitted by law, reproduction, copying, modification and redistribution without the rights holder's permission are prohibited.",
 "権利上の問題や掲載内容に関する連絡窓口については、": "For rights-related issues or published content, please see our",
 "をご確認ください。": ".",
 "本サイトの利用にあたり、次の行為を禁止します。": "The following activities are prohibited when using the Site:",
 "法令または公序良俗に反する行為": "Activities contrary to laws or public order and morals",
 "ぽっぽー運営または第三者の権利・利益を侵害する行為": "Infringement of the rights or interests of Poppoo management or third parties",
 "本サイトの運営やサーバーに過度な負荷を与える行為、または運営を妨げる行為": "Excessive load on the Site or its servers, or interference with its operation",
 "その他、ぽっぽー運営が不適切と判断する行為": "Other activities deemed inappropriate by Poppoo management",
 "ぽっぽー運営は、本サイトに掲載する情報について、正確性や最新性に配慮しますが、その完全性、正確性、有用性等を保証するものではありません。掲載内容は、必要に応じて予告なく変更または削除する場合があります。": "Poppoo management takes care to keep information accurate and current, but does not guarantee its completeness, accuracy or usefulness. Content may be changed or removed without notice as needed.",
 "本サイトまたは外部リンク先の利用に関連して利用者に生じた損害について、ぽっぽー運営は法令上認められる範囲で責任を負いません。": "To the extent permitted by law, Poppoo management is not liable for damages arising from use of the Site or external links.",
 "本ポリシーの改定": "Policy revisions",
 "本サイトの運営状況や関連する法令・サービス内容の変更等に応じて、本ポリシーを改定する場合があります。改定した内容は本ページに掲載します。": "This policy may be revised in response to changes in site operations, applicable laws or services. Revisions will be published on this page.",
 "制定日：2026年11月23日": "Established: November 23, 2026",
 "改定日：2026年11月27日": "Revised: November 27, 2026",
 "お問い合わせページへ": "Go to contact page",
 "ポリシー目次": "Policy contents",
 "それぞれの個性と活動をご紹介します。": "Discover each member's individuality and activities.",
 "気になるメンバーを登録すると、配信予定や記念日をまとめて確認できます。": "Save your favorite members to see their schedules and anniversaries in one place.",
 "♡ お気に入り一覧": "♡ My favorites",
 "キーワード検索": "Keyword search",
 "絞り込み・並べ替え": "Filters and sorting",
 "期生": "Generation",
 "すべての期生": "All generations",
 "役職": "Role",
 "すべての役職": "All roles",
 "活動状況": "Activity status",
 "すべての活動状況": "All statuses",
 "活動ジャンル": "Content genres",
 "すべてのジャンル": "All genres",
 "表示順": "Sort by",
 "登録順": "Registration order",
 "名前順": "Name",
 "期生順": "Generation",
 "加入日が新しい順": "Newest join date",
 "条件をクリア": "Clear filters",
 "カード": "Cards",
 "リスト": "List",
 "参加メンバー情報を読み込み中...": "Loading members...",
 "記念日カレンダー": "Anniversary calendar",
 "メンバーの活動実績": "Member achievements",
 "※本人の掲載許可を得た公開プロフィールのみ表示しています。": "Only public profiles authorized by their members are displayed.",
 "名前・趣味・活動ジャンルなど": "Name, hobbies, genres, etc.",
 "表示形式": "View mode",
 "適用中の絞り込み条件": "Active filters",
 "メンバー関連情報": "Member information",
 "プロフィールを読み込み中...": "Loading profile...",
 "コミュニティからのお知らせや参加メンバーの活動情報をお届けします。": "News from the community and updates on our members' activities.",
 "キーワード": "Keyword",
 "関連メンバー": "Related members",
 "すべてのお知らせ": "All news",
 "カテゴリー": "Category",
 "すべてのカテゴリー": "All categories",
 "掲載年": "Publication year",
 "すべての年": "All years",
 "新しい順": "Newest first",
 "古い順": "Oldest first",
 "お知らせを読み込み中...": "Loading news...",
 "さらに表示": "Show more",
 "お知らせを検索": "Search news",
 "記事を読み込み中...": "Loading article...",
 "参加メンバーの配信予定を一覧でご案内します。": "Browse upcoming streams from our members.",
 "今後すべて": "All upcoming",
 "本日": "Today",
 "今日": "Today",
 "明日": "Tomorrow",
 "7日間": "7 days",
 "メンバー・配信形式などで絞り込む": "Filter by member, format and more",
 "すべてのメンバー": "All members",
 "日付": "Date",
 "すべての日付": "All dates",
 "配信形式": "Stream format",
 "すべての形式": "All formats",
 "ソロ配信": "Solo",
 "コラボ配信": "Collaboration",
 "配信媒体": "Platform",
 "すべての媒体": "All platforms",
 "本日以降の予定を掲載しています。変更・休止や配信中かどうかは各配信先でご確認ください。": "Schedules from today onward are displayed. Check each streaming channel for changes, cancellations or live status.",
 "配信予定を読み込み中...": "Loading schedule...",
 "※時刻は日本時間（JST）を基準に掲載します。": "All times are Japan Standard Time (JST).",
 "表示期間": "Date range",
 "今後7日間の日付別配信予定": "Upcoming seven-day schedule",
 "配信タイトルなど": "Stream title, etc.",
 "配信予定一覧": "Stream schedule",
 "一人ひとりの大切な日を、みんなでお祝いしよう。": "Celebrate each member's special days together.",
 "すべて": "All",
 "記念日の種類": "Anniversary type",
 "誕生日": "Birthday",
 "デビュー周年": "Debut anniversary",
 "加入周年": "Joining anniversary",
 "その他の記念日": "Other anniversaries",
 "設立記念日": "Founding anniversary",
 "記念日を読み込み中...": "Loading anniversaries...",
 "以下の記念日一覧とカレンダーに適用します。": "Applies to the upcoming dates and calendar below.",
 "これからの記念日": "Upcoming anniversaries",
 "直近3日分の記念日を日付ごとに紹介します。": "The next three dates with anniversaries, grouped by date.",
 "月別カレンダー": "Monthly calendar",
 "今月": "This month",
 "デビュー": "Debut",
 "加入": "Joined",
 "その他": "Other",
 "設立": "Founded",
 "選択月の記念日": "Anniversaries this month",
 "日付は日本時間です。公開プロフィールとコミュニティ情報をもとに表示します。2月29日の記念日は、うるう年は2月29日、平年は3月1日に表示します。": "Dates are in Japan Standard Time and based on public profiles and community information. February 29 anniversaries are observed on February 29 in leap years and March 1 in other years.",
 "前月": "Previous month",
 "翌月": "Next month",
 "それぞれの「好き」から生まれた、活動の歩み。": "Milestones born from each creator's passions.",
 "メンバー個人の活動実績を紹介しています。": "Explore our members' individual achievements.",
 "年": "Year",
 "活動実績を読み込み中...": "Loading achievements...",
 "活動実績を表示するにはJavaScriptを有効にしてください。": "Enable JavaScript to view achievements.",
 "活動名・メンバー名など": "Activity or member name, etc.",
 "お気に入りメンバー": "Favorite members",
 "気になるメンバーの活動を、まとめてチェック。": "Keep up with your favorite creators in one place.",
 "お気に入りはこのブラウザー内に保存されます。ログイン不要・端末間の同期はありません。": "Favorites are saved in this browser. No login is required and selections do not sync across devices.",
 "今後の配信予定": "Upcoming streams",
 "全体の配信予定 →": "Full schedule →",
 "カレンダー →": "Calendar →",
 "関連するお知らせ": "Related news",
 "お知らせ一覧 →": "All news →",
 "お気に入り機能を使うにはJavaScriptを有効にしてください。": "Enable JavaScript to use favorites.",
 "サイト内検索": "Site search",
 "メンバーや活動情報、お知らせなどをまとめて探せます。": "Find members, activities, news and more in one place.",
 "検索": "Search",
 "複数のキーワードをスペースで区切って検索できます。": "Separate multiple keywords with spaces.",
 "ニュース": "News",
 "記念日": "Anniversaries",
 "活動実績": "Achievements",
 "基本情報": "Information",
 "検索データを読み込み中...": "Loading search data...",
 "サイト内検索にはJavaScriptが必要です。各ページの一覧から情報をご確認ください。": "Site search requires JavaScript. Browse individual pages to find information.",
 "メンバー名・配信タイトル・誕生日など": "Member name, stream title, birthday, etc.",
 "検索対象": "Search categories",
 "ページが見つかりません": "Page not found",
 "アクセスしようとしたページは、移動または削除されたか、URLが間違っている可能性があります。": "The requested page may have moved or been removed, or the URL may be incorrect.",
 "お手数ですが、URLをご確認いただくか、トップページから目的のページをお探しください。": "Please check the URL or use the homepage to find the page you need.",
 "トップページへ戻る": "Back to home",
 "参加メンバーを見る": "Meet our members",
 "/ ぽっぽーについて": "/ About Poppoo",
 "/ 参加案内": "/ Join us",
 "/ お問い合わせ": "/ Contact",
 "/ プライバシー・サイトポリシー": "/ Privacy & site policy",
 "/ メンバー": "/ Members",
 "/ お知らせ": "/ News",
 "/ 配信予定": "/ Schedule",
 "/ 記念日カレンダー": "/ Anniversary calendar",
 "/ メンバーの活動実績": "/ Member achievements",
 "/ お気に入り": "/ Favorites",
 "/ サイト内検索": "/ Site search"
};
Object.assign(PUBLIC_EN_TEXT,{"現在、お知らせはありません。":"There are currently no announcements."});
const publicEnglish=publicLanguage==="en";
const PUBLIC_OTHER_TEXT={"ko":{"REALITY配信者コミュニティ":"REALITY 크리에이터 커뮤니티","「好き」を配信に。":"좋아하는 것을 방송으로.","「個性」を輝きに。":"개성을 빛나게.","ぽっぽーは、配信を楽しむ仲間が集い、それぞれの個性と活動を応援し合うコミュニティです。":"Poppoo는 방송을 즐기는 사람들이 모여 서로의 개성과 활동을 응원하는 커뮤니티입니다.","メンバーを見る":"멤버 보기","配信予定を見る":"방송 일정 보기","お気に入り":"즐겨찾기","ぽっぽーの仲間たち":"Poppoo의 멤버들","メンバー":"멤버","全員を見る →":"전체 멤버 보기 →","読み込み中...":"불러오는 중...","お知らせ":"공지사항","すべて見る →":"모두 보기 →","配信予定":"방송 일정","一覧を見る →":"목록 보기 →","ぽっぽーについて":"Poppoo 소개","一人ひとりの個性と活動ペースを尊重し、情報交換や交流を通じて互いの活動を応援します。":"각자의 개성과 활동 속도를 존중하며 정보 교류와 소통을 통해 서로의 활동을 응원합니다.","私たちについて":"우리 소개","参加案内":"참여 안내","REALITYで活動する方へ。参加条件・費用・応募窓口をご案内します。":"REALITY에서 활동하는 분들을 위한 참여 조건, 비용 및 신청 안내입니다.","参加案内を見る":"참여 안내 보기","ぽっぽー公式アイコン":"Poppoo 공식 아이콘","参加メンバー一覧":"멤버 목록","ホーム":"홈","REALITYを中心に活動する配信者コミュニティです。":"REALITY를 중심으로 활동하는 방송 크리에이터 커뮤니티입니다.","架空事務所 ぽっぽーは、REALITYで活動するVライバーが交流し、互いの活動を応援するコミュニティです。":"가상 사무소 Poppoo는 REALITY에서 활동하는 버추얼 스트리머들이 교류하고 서로의 활동을 응원하는 커뮤니티입니다.","「架空事務所」はコミュニティの名称です。芸能事務所として専属マネジメントを行う組織ではなく、活動の主体は一人ひとりのメンバーです。":"‘가상 사무소’는 커뮤니티 명칭입니다. 전속 매니지먼트를 제공하는 연예 기획사가 아니며, 각 멤버가 자신의 활동을 주도합니다.","名前の由来":"이름의 유래","「ぽっぽー」は汽車の汽笛をイメージした名前です。自分らしい活動へ踏み出すきっかけとなり、その歩みを応援し合える場所でありたいという想いを込めています。":"‘ぽっぽー’는 기차의 기적 소리에서 따온 이름입니다. 자신만의 활동을 시작하고 서로의 여정을 응원하는 공간이 되고자 하는 마음을 담았습니다.","活動方針":"활동 방침","一人ひとりの個性と活動ペースを尊重し、互いに情報交換や交流ができる関係づくりを大切にします。":"각자의 개성과 활동 속도를 존중하고 서로 정보를 나누고 교류할 수 있는 관계를 소중히 여깁니다.","自分らしく活動する":"나답게 활동하기","学業や仕事、生活とのバランスを大切にし、活動の内容やペースは本人が決めます。":"학업, 일상 및 업무와의 균형을 중시하며 활동 내용과 속도는 본인이 결정합니다.","仲間と交流する":"동료와 교류하기","参加メンバー全員が交流の場に参加し、情報交換や自主的なコラボを通じて互いの活動を応援します。":"모든 참여 멤버가 교류 공간에 참여하며 정보 공유와 자발적인 합동 방송으로 서로를 응원합니다.","参加・活動の自由":"참여 및 활동의 자유","コミュニティ主催のイベントは行わず、メンバーの自主的な活動を尊重します。活動の休止・退会は随時申請できます。":"커뮤니티 주최 행사는 진행하지 않으며 멤버의 자율적인 활동을 존중합니다. 활동 중단이나 탈퇴는 언제든 신청할 수 있습니다.","参加費用・配信収益について →":"참여 비용 및 방송 수익 →","コミュニティ概要":"커뮤니티 개요","名称":"명칭","架空事務所 ぽっぽー":"가상 사무소 Poppoo (架空事務所 ぽっぽー)","運営者名":"운영자","ぽっぽー運営":"Poppoo 운영진","代表者":"대표","盛り上げ会長":"커뮤니티 활성화 회장","設立・活動開始":"설립일","2026年11月25日":"2026년 11월 25일","活動拠点":"활동 거점","日本国内・オンライン":"일본 / 온라인","活動形態":"활동 형태","REALITYを中心とした配信者コミュニティ":"REALITY 중심 방송 크리에이터 커뮤니티","参加メンバーを見る →":"멤버 보기 →","参加案内を見る →":"참여 안내 보기 →","REALITYで活動する方の参加条件・費用・応募方法をご案内します。":"REALITY 활동자를 위한 참여 조건, 비용 및 신청 방법을 안내합니다.","ぽっぽーは、配信者同士の交流を目的としたコミュニティです。参加は芸能事務所への専属所属を意味するものではありません。":"Poppoo는 방송 크리에이터 간 교류를 위한 커뮤니티입니다. 참여가 연예 기획사 전속 소속을 의미하지는 않습니다.","活動方針を確認する →":"활동 방침 확인 →","参加申込み":"참여 신청","応募窓口を準備中です。":"신청 창구를 준비 중입니다.","現在、このページから応募を送信することはできません。受付方法は決まり次第お知らせします。":"현재 이 페이지에서 신청서를 제출할 수 없습니다. 접수 방법이 정해지면 안내하겠습니다.","参加条件":"참여 조건","REALITYで配信活動を行いたい方":"REALITY에서 방송 활동을 하고 싶은 분","REALITYの利用条件を満たし、別途審査を受けられる方（コミュニティ独自の応募年齢制限はありません）":"REALITY 이용 조건을 충족하고 별도 심사를 받을 수 있는 분(커뮤니티 자체 연령 제한은 없습니다)","コミュニティの活動方針やルールを理解し、責任をもって活動できる方":"커뮤니티의 활동 방침과 규칙을 이해하고 책임감 있게 활동할 수 있는 분","費用・配信収益":"비용 및 방송 수익","参加費・月額費用":"가입비 및 월회비","無料":"무료","配信収益":"방송 수익","原則、本人に帰属":"원칙적으로 본인에게 귀속","他の事務所に所属している場合は、所属事務所との契約内容に従います。":"다른 기획사에 소속된 경우 해당 기획사와의 계약을 따릅니다.","よくある質問":"자주 묻는 질문","他の事務所に所属していても参加できますか？":"다른 기획사에 소속되어도 참여할 수 있나요?","他の事務所に所属している方も参加できます。事前に所属事務所との契約やルールをご確認ください。":"다른 기획사 소속인 분도 참여할 수 있습니다. 소속사의 계약과 규칙을 미리 확인해 주세요.","活動を休止・退会できますか？":"활동을 중단하거나 탈퇴할 수 있나요?","休止・退会は随時申請できます。":"활동 중단 및 탈퇴는 언제든 신청할 수 있습니다.","メンバー同士で交流やコラボはできますか？":"멤버끼리 교류하거나 합동 방송을 할 수 있나요?","メンバー全員が参加する交流の場があり、自主的なコラボも可能です。":"모든 멤버가 참여하는 교류 공간이 있으며 자발적인 합동 방송도 가능합니다.","活動方針を見る":"활동 방침 보기","お問い合わせについて →":"문의 안내 →","お問い合わせ":"문의","ぽっぽー運営へのご連絡・ご相談についてご案内します。":"Poppoo 운영진에게 연락하거나 문의하는 방법을 안내합니다.","受付窓口":"문의 창구","お問い合わせ窓口を準備中です。":"문의 창구를 준비 중입니다.","現在、このページからお問い合わせを送信することはできません。受付方法は決まり次第お知らせします。":"현재 이 페이지에서 문의를 제출할 수 없습니다. 접수 방법이 정해지면 안내하겠습니다.","お問い合わせ内容":"문의 내용","コミュニティ・参加について":"커뮤니티 및 참여","活動方針、運営、参加条件など。":"활동 방침, 운영, 참여 조건 등.","交流・コラボについて":"교류 및 협업","コミュニティに関する交流やコラボのご相談。個々のメンバーへの依頼は、本人の連絡先をご確認ください。":"커뮤니티 관련 교류 및 협업 문의입니다. 개별 멤버에게 요청하려면 본인의 연락처를 확인해 주세요.","公式サイトについて":"공식 사이트","掲載情報、権利に関するご連絡、表示やリンクの不具合など。":"게시 정보, 권리 관련 문의, 표시 또는 링크 오류 등.","ご連絡の際のお願い":"문의 시 유의 사항","受付窓口が公開された後は、ご相談の内容を具体的にお知らせください。サイトの不具合については、対象ページのURLや発生状況をお伝えいただけると確認しやすくなります。":"문의 창구가 공개되면 문의 내용을 구체적으로 알려 주세요. 사이트 오류는 해당 페이지 URL과 발생 상황을 알려 주시면 확인에 도움이 됩니다.","個人情報や非公開情報は、SNSの公開投稿など第三者が閲覧できる場所へ送らないでください。":"개인정보나 비공개 정보는 SNS 공개 게시물 등 제3자가 볼 수 있는 곳에 보내지 마세요.","個人の配信や活動に関するご質問は、各メンバーのプロフィールや本人のSNS・配信先をご確認ください。":"개인의 방송이나 활동에 관한 질문은 각 멤버의 프로필, SNS 및 방송 채널을 확인해 주세요.","メンバー一覧 →":"멤버 목록 →","プライバシー・サイトポリシー →":"개인정보 및 사이트 정책 →","プライバシー・サイトポリシー":"개인정보 및 사이트 정책","本サイトでの情報の取り扱いと利用上の基本事項をご案内します。":"사이트의 정보 처리 및 이용에 관한 기본 사항을 안내합니다.","目次":"목차","基本方針":"기본 방침","個人情報の取り扱い":"개인정보 처리","掲載情報":"게시 정보","アクセス情報":"접속 정보","外部サービス・リンク":"외부 서비스 및 링크","著作権・掲載素材":"저작권 및 게시 자료","禁止事項":"금지 사항","免責事項":"면책 사항","改定について":"개정 안내","公開プロフィール・掲載情報":"공개 프로필 및 게시 정보","お問い合わせページ":"문의 페이지","アクセス情報について":"접속 정보 안내","外部サービス・リンクについて":"외부 서비스 및 링크","著作権・掲載素材について":"저작권 및 게시 자료","本ポリシーの改定":"정책 개정","制定日：2026年11月23日":"제정일: 2026년 11월 23일","改定日：2026年11月27日":"개정일: 2026년 11월 27일","お問い合わせページへ":"문의 페이지로","ポリシー目次":"정책 목차","それぞれの個性と活動をご紹介します。":"각 멤버의 개성과 활동을 소개합니다.","気になるメンバーを登録すると、配信予定や記念日をまとめて確認できます。":"관심 있는 멤버를 즐겨찾기에 추가하면 방송 일정과 기념일을 한곳에서 확인할 수 있습니다.","♡ お気に入り一覧":"♡ 즐겨찾기 목록","キーワード検索":"키워드 검색","絞り込み・並べ替え":"필터 및 정렬","期生":"기수","すべての期生":"모든 기수","役職":"직책","すべての役職":"모든 직책","活動状況":"활동 상태","すべての活動状況":"모든 활동 상태","活動ジャンル":"활동 장르","すべてのジャンル":"모든 장르","表示順":"정렬 순서","登録順":"등록순","名前順":"이름순","期生順":"기수순","加入日が新しい順":"최근 가입순","条件をクリア":"필터 초기화","カード":"카드","リスト":"목록","参加メンバー情報を読み込み中...":"멤버 정보를 불러오는 중...","記念日カレンダー":"기념일 달력","メンバーの活動実績":"멤버 활동 실적","※本人の掲載許可を得た公開プロフィールのみ表示しています。":"본인의 게시 허락을 받은 공개 프로필만 표시합니다.","名前・趣味・活動ジャンルなど":"이름, 취미, 활동 장르 등","表示形式":"보기 방식","適用中の絞り込み条件":"적용 중인 필터","メンバー関連情報":"멤버 관련 정보","プロフィールを読み込み中...":"프로필을 불러오는 중...","コミュニティからのお知らせや参加メンバーの活動情報をお届けします。":"커뮤니티 공지와 멤버의 활동 소식을 전합니다.","キーワード":"키워드","関連メンバー":"관련 멤버","すべてのお知らせ":"모든 공지","カテゴリー":"카테고리","すべてのカテゴリー":"모든 카테고리","掲載年":"게시 연도","すべての年":"모든 연도","新しい順":"최신순","古い順":"오래된 순","お知らせを読み込み中...":"공지를 불러오는 중...","さらに表示":"더 보기","お知らせを検索":"공지 검색","記事を読み込み中...":"기사를 불러오는 중...","参加メンバーの配信予定を一覧でご案内します。":"멤버의 방송 일정을 한눈에 확인하세요.","今後すべて":"모든 예정","本日":"오늘","今日":"오늘","明日":"내일","7日間":"7일간","メンバー・配信形式などで絞り込む":"멤버, 방송 형식 등으로 필터링","すべてのメンバー":"모든 멤버","日付":"날짜","すべての日付":"모든 날짜","配信形式":"방송 형식","すべての形式":"모든 형식","ソロ配信":"개인 방송","コラボ配信":"합동 방송","配信媒体":"방송 플랫폼","すべての媒体":"모든 플랫폼","本日以降の予定を掲載しています。変更・休止や配信中かどうかは各配信先でご確認ください。":"오늘 이후의 일정을 표시합니다. 변경, 취소 또는 방송 중 여부는 각 방송 채널에서 확인해 주세요.","配信予定を読み込み中...":"방송 일정을 불러오는 중...","※時刻は日本時間（JST）を基準に掲載します。":"시간은 일본 표준시(JST)를 기준으로 합니다.","表示期間":"표시 기간","今後7日間の日付別配信予定":"향후 7일간의 날짜별 방송 일정","配信タイトルなど":"방송 제목 등","配信予定一覧":"방송 일정 목록","一人ひとりの大切な日を、みんなでお祝いしよう。":"각 멤버의 소중한 날을 함께 축하해요.","すべて":"전체","記念日の種類":"기념일 종류","誕生日":"생일","デビュー周年":"데뷔 기념일","加入周年":"가입 기념일","その他の記念日":"기타 기념일","設立記念日":"설립 기념일","記念日を読み込み中...":"기념일을 불러오는 중...","以下の記念日一覧とカレンダーに適用します。":"아래 기념일 목록과 달력에 적용됩니다.","これからの記念日":"다가오는 기념일","直近3日分の記念日を日付ごとに紹介します。":"다가오는 기념일 중 가장 가까운 세 날짜를 날짜별로 소개합니다.","月別カレンダー":"월별 달력","今月":"이번 달","デビュー":"데뷔","加入":"가입","その他":"기타","設立":"설립","選択月の記念日":"선택한 달의 기념일","日付は日本時間です。公開プロフィールとコミュニティ情報をもとに表示します。2月29日の記念日は、うるう年は2月29日、平年は3月1日に表示します。":"날짜는 일본 시간 기준이며 공개 프로필과 커뮤니티 정보를 바탕으로 표시합니다. 2월 29일 기념일은 윤년에 2월 29일, 평년에 3월 1일에 표시됩니다.","前月":"이전 달","翌月":"다음 달","それぞれの「好き」から生まれた、活動の歩み。":"각자의 좋아하는 것에서 시작된 활동의 발자취.","メンバー個人の活動実績を紹介しています。":"멤버 개인의 활동 실적을 소개합니다.","年":"연도","活動実績を読み込み中...":"활동 실적을 불러오는 중...","活動実績を表示するにはJavaScriptを有効にしてください。":"활동 실적을 보려면 JavaScript를 활성화해 주세요.","活動名・メンバー名など":"활동명, 멤버 이름 등","お気に入りメンバー":"즐겨찾기 멤버","気になるメンバーの活動を、まとめてチェック。":"관심 있는 멤버의 활동을 한곳에서 확인하세요.","お気に入りはこのブラウザー内に保存されます。ログイン不要・端末間の同期はありません。":"즐겨찾기는 이 브라우저에 저장됩니다. 로그인은 필요 없으며 기기 간 동기화는 지원하지 않습니다.","今後の配信予定":"다가오는 방송 일정","全体の配信予定 →":"전체 방송 일정 →","カレンダー →":"달력 →","関連するお知らせ":"관련 공지","お知らせ一覧 →":"공지 목록 →","お気に入り機能を使うにはJavaScriptを有効にしてください。":"즐겨찾기를 사용하려면 JavaScript를 활성화해 주세요.","サイト内検索":"사이트 검색","メンバーや活動情報、お知らせなどをまとめて探せます。":"멤버, 활동 정보, 공지 등을 한곳에서 검색할 수 있습니다.","検索":"검색","複数のキーワードをスペースで区切って検索できます。":"여러 키워드는 공백으로 구분해 검색할 수 있습니다.","ニュース":"뉴스","記念日":"기념일","活動実績":"활동 실적","基本情報":"기본 정보","検索データを読み込み中...":"검색 데이터를 불러오는 중...","サイト内検索にはJavaScriptが必要です。各ページの一覧から情報をご確認ください。":"사이트 검색에는 JavaScript가 필요합니다. 각 페이지의 목록에서 정보를 확인해 주세요.","メンバー名・配信タイトル・誕生日など":"멤버 이름, 방송 제목, 생일 등","検索対象":"검색 대상","ページが見つかりません":"페이지를 찾을 수 없습니다","アクセスしようとしたページは、移動または削除されたか、URLが間違っている可能性があります。":"요청하신 페이지가 이동 또는 삭제되었거나 URL이 잘못되었을 수 있습니다.","お手数ですが、URLをご確認いただくか、トップページから目的のページをお探しください。":"URL을 확인하거나 홈페이지에서 원하는 페이지를 찾아 주세요.","トップページへ戻る":"홈으로 돌아가기","参加メンバーを見る":"멤버 보기","登録済み":"저장됨","プロフィールを見る →":"프로필 보기 →","記事を読む →":"기사 읽기 →","配信ページを見る ↗":"방송 페이지 보기 ↗","配信先リンク未登録":"방송 링크 미등록","時間未定":"시간 미정","配信":"방송","所属事務所":"소속사","REALITYデビュー日":"REALITY 데뷔일","ぽっぽー加入日":"Poppoo 가입일","ファンネーム":"팬 이름","ファンマーク":"팬 마크","配信タグ":"방송 태그","ファンアートタグ":"팬아트 태그","主な配信ジャンル":"주요 방송 장르","定期配信":"정기 방송","自己紹介":"자기소개","基本プロフィール":"기본 프로필","配信活動":"방송 활동","趣味・好きなもの":"취미와 좋아하는 것","ファン情報":"팬 정보","アバターギャラリー":"아바타 갤러리","衣装やビジュアルのバリエーションをご紹介します。":"의상과 비주얼의 다양한 모습을 소개합니다.","ボイスプロフィール":"보이스 프로필","自己紹介ボイス":"자기소개 음성","挨拶ボイス":"인사 음성","文字起こしを見る":"텍스트 보기","音声を取得できませんでした。":"음성을 불러오지 못했습니다.","メンバープロフィール":"멤버 프로필","イメージカラー":"이미지 컬러","本人のSNS・配信先":"공식 SNS 및 방송 채널","画像を拡大":"이미지 확대","閉じる":"닫기","← 前のメンバー":"← 이전 멤버","次のメンバー →":"다음 멤버 →","← 参加メンバー一覧へ戻る":"← 멤버 목록으로","このプロフィールを共有":"이 프로필 공유","プロフィール内の項目を見る":"프로필 항목 보기","プロフィール内メニュー":"프로필 메뉴","メンバー切り替え":"멤버 전환","プロフィールは準備中です":"프로필 준비 중","お探しのプロフィールは、まだ公開されていないか、掲載を終了しています。":"찾으시는 프로필은 아직 공개되지 않았거나 게시가 종료되었습니다.","参加メンバー一覧へ戻る":"멤버 목록으로 돌아가기","この記事を共有":"이 기사 공유","← お知らせ一覧へ戻る":"← 공지 목록으로","← 新しい記事":"← 최신 기사","古い記事 →":"이전 기사 →","同じカテゴリーのお知らせ":"같은 카테고리의 공지","前後の記事":"이전 및 다음 기사","記事が見つかりませんでした":"기사를 찾을 수 없습니다","記事が公開されていないか、掲載を終了している可能性があります。":"기사가 공개되지 않았거나 게시가 종료되었을 수 있습니다.","お知らせ一覧へ戻る":"공지 목록으로 돌아가기","メンバーを探す →":"멤버 찾기 →","まだお気に入りメンバーがいません。":"아직 즐겨찾기 멤버가 없습니다.","メンバー一覧から登録する":"멤버 목록에서 추가하기","予定を見る →":"일정 보기 →","記念日を見る →":"기념일 보기 →","現在、掲載中の配信予定はありません。":"현재 등록된 방송 일정이 없습니다.","条件に一致する配信予定はありません。":"조건에 맞는 방송 일정이 없습니다.","条件に一致するお知らせはありません。":"조건에 맞는 공지가 없습니다.","現在、お知らせはありません。":"현재 공지가 없습니다.","現在、掲載中のお知らせはありません。":"현재 게시된 공지가 없습니다.","条件に一致するメンバーはいません。検索条件を変更してください。":"조건에 맞는 멤버가 없습니다. 검색 조건을 변경해 주세요.","参加メンバーの紹介は準備中です。":"멤버 소개를 준비 중입니다.","参加メンバー情報は準備中です。公開準備が整い次第、こちらでご紹介します。":"멤버 정보를 준비 중입니다. 공개 준비가 완료되면 이곳에 소개합니다.","ほかのメンバー":"다른 멤버","メインビジュアル":"메인 비주얼","通信状況をご確認のうえ、もう一度お試しください。":"네트워크 연결을 확인하고 다시 시도해 주세요.","再読み込み":"새로고침","一覧へ戻る →":"목록으로 →","画像を取得できませんでした。":"이미지를 불러오지 못했습니다.","メンバー情報を取得できませんでした。":"멤버 정보를 불러오지 못했습니다.","メンバー情報を確認できません。":"멤버 정보를 확인할 수 없습니다.","ブラウザーの保存情報を読み込めませんでした。保存設定をご確認ください。":"브라우저 저장 정보를 읽을 수 없습니다. 저장 설정을 확인해 주세요.","お気に入り情報を確認できません。":"즐겨찾기 정보를 확인할 수 없습니다.","お気に入りのメンバーを登録すると表示されます。":"멤버를 즐겨찾기에 추가하면 표시됩니다.","配信予定を取得できませんでした。":"방송 일정을 불러오지 못했습니다.","お知らせを取得できませんでした。":"공지를 불러오지 못했습니다.","公開されている記念日はありません。":"공개된 기념일이 없습니다.","現在、関連するお知らせはありません。":"현재 관련 공지가 없습니다.","カレンダーで見る":"달력에서 보기","2月29日の記念日（平年は3月1日）":"2월 29일 기념일(평년은 3월 1일)","一部の記念日情報を取得できませんでした。":"일부 기념일 정보를 불러오지 못했습니다.","掲載中の記念日はありません。":"게시된 기념일이 없습니다.","対象の記念日はありません。":"해당 기념일이 없습니다.","選択した月の記念日はありません。":"선택한 달에 기념일이 없습니다.","記念日を取得できませんでした。ページを再読み込みしてください。":"기념일을 불러오지 못했습니다. 새로고침해 주세요.","活動実績を取得できませんでした。":"활동 실적을 불러오지 못했습니다.","ページを再読み込みしてください。":"페이지를 새로고침해 주세요.","現在、掲載中の活動実績はありません。":"현재 게시된 활동 실적이 없습니다.","条件に一致する活動実績はありません。":"조건에 맞는 활동 실적이 없습니다.","日付未登録":"날짜 미등록","日付未登録・その他":"날짜 미등록 및 기타","活動実績の表示に失敗しました。ページを再読み込みしてください。":"활동 실적을 표시하지 못했습니다. 새로고침해 주세요.","キーワードを入力するか、検索対象を選んでください。":"키워드를 입력하거나 검색 대상을 선택해 주세요.","メンバー名、ニュース、配信タイトル、誕生日などを入力して検索してください。":"멤버 이름, 뉴스, 방송 제목, 생일 등을 입력하여 검색하세요.","条件に一致する情報がありません。別のキーワードをお試しください。":"조건에 맞는 정보가 없습니다. 다른 키워드를 사용해 보세요.","検索を初期化できませんでした。ページを再読み込みしてください。":"검색을 초기화하지 못했습니다. 새로고침해 주세요.","参加申込みは下記の外部窓口からご確認ください。":"참여 신청은 아래 외부 창구를 확인해 주세요.","応募窓口へ":"신청 창구로","お問い合わせは下記の外部窓口をご利用ください。":"문의는 아래 외부 창구를 이용해 주세요.","お問い合わせ窓口へ":"문의 창구로","このページをシェア":"이 페이지 공유","共有方法を選ぶ":"공유 방법 선택","URLコピー":"URL 복사","共有用URL":"공유 URL","その他の共有":"다른 공유 방법","表示されたURLをコピーしてください。":"표시된 URL을 복사해 주세요.","URLをコピーしました。":"URL을 복사했습니다.","共有操作が完了しました。":"공유가 완료되었습니다.","共有できませんでした。URLコピーをご利用ください。":"공유하지 못했습니다. URL 복사를 이용해 주세요.","ジャンル":"장르","媒体":"플랫폼","取得できません":"불러올 수 없음","記事":"기사","プロフィール":"프로필","参加メンバー情報":"멤버 정보","登録メンバー":"즐겨찾기 멤버","前のメンバーを表示":"이전 멤버 보기","次のメンバーを表示":"다음 멤버 보기","アバター画像を拡大":"아바타 이미지 확대","プロフィール画像を拡大":"프로필 이미지 확대","画像プレビュー":"이미지 미리보기","メンバー情報":"멤버 소식","運営情報":"운영 소식","サイト更新":"사이트 업데이트","日":"일","月":"월","火":"화","水":"수","木":"목","金":"금","土":"토","/ ぽっぽーについて":"/ Poppoo 소개","/ 参加案内":"/ 참여 안내","/ お問い合わせ":"/ 문의","/ プライバシー・サイトポリシー":"/ 개인정보 및 사이트 정책","/ メンバー":"/ 멤버","/ お知らせ":"/ 공지사항","/ 配信予定":"/ 방송 일정","/ 記念日カレンダー":"/ 기념일 달력","/ メンバーの活動実績":"/ 멤버 활동 실적","/ お気に入り":"/ 즐겨찾기","/ サイト内検索":"/ 사이트 검색"},"zh-Hant":{"REALITY配信者コミュニティ":"REALITY 創作者社群","「好き」を配信に。":"將熱愛化為直播。","「個性」を輝きに。":"讓個性綻放光芒。","ぽっぽーは、配信を楽しむ仲間が集い、それぞれの個性と活動を応援し合うコミュニティです。":"Poppoo 是喜愛直播的夥伴聚集、彼此支持個性與創作活動的社群。","メンバーを見る":"認識成員","配信予定を見る":"查看直播行程","お気に入り":"我的收藏","ぽっぽーの仲間たち":"Poppoo 的夥伴","メンバー":"成員","全員を見る →":"查看所有成員 →","読み込み中...":"載入中…","お知らせ":"最新消息","すべて見る →":"查看全部 →","配信予定":"直播行程","一覧を見る →":"查看列表 →","ぽっぽーについて":"關於 Poppoo","一人ひとりの個性と活動ペースを尊重し、情報交換や交流を通じて互いの活動を応援します。":"尊重每位成員的個性與活動步調，透過資訊交流互相支持。","私たちについて":"關於我們","参加案内":"加入指南","REALITYで活動する方へ。参加条件・費用・応募窓口をご案内します。":"為 REALITY 創作者介紹加入條件、費用與申請方式。","参加案内を見る":"查看加入指南","ぽっぽー公式アイコン":"Poppoo 官方圖示","参加メンバー一覧":"成員列表","ホーム":"首頁","REALITYを中心に活動する配信者コミュニティです。":"以 REALITY 為主要活動平台的直播創作者社群。","架空事務所 ぽっぽーは、REALITYで活動するVライバーが交流し、互いの活動を応援するコミュニティです。":"架空事務所 Poppoo 是讓 REALITY 虛擬直播主交流、互相支持的社群。","「架空事務所」はコミュニティの名称です。芸能事務所として専属マネジメントを行う組織ではなく、活動の主体は一人ひとりのメンバーです。":"「架空事務所」是社群名稱，並非提供專屬經紀管理的演藝事務所；每位成員自主決定活動。","名前の由来":"名稱由來","「ぽっぽー」は汽車の汽笛をイメージした名前です。自分らしい活動へ踏み出すきっかけとなり、その歩みを応援し合える場所でありたいという想いを込めています。":"「ぽっぽー」源於蒸汽火車的汽笛聲，寄託著成為創作者踏出自我風格的第一步、彼此支持的場所的心願。","活動方針":"活動方針","一人ひとりの個性と活動ペースを尊重し、互いに情報交換や交流ができる関係づくりを大切にします。":"尊重每位成員的個性與活動步調，重視能彼此分享資訊與交流的關係。","自分らしく活動する":"展現自我風格","学業や仕事、生活とのバランスを大切にし、活動の内容やペースは本人が決めます。":"重視學業、工作與生活的平衡，活動內容和步調由本人決定。","仲間と交流する":"與夥伴交流","参加メンバー全員が交流の場に参加し、情報交換や自主的なコラボを通じて互いの活動を応援します。":"所有成員皆可參與交流空間，透過資訊分享及自主合作互相支持。","参加・活動の自由":"加入與活動自由","コミュニティ主催のイベントは行わず、メンバーの自主的な活動を尊重します。活動の休止・退会は随時申請できます。":"社群不主辦活動，尊重成員自主活動。可隨時申請暫停活動或退出。","参加費用・配信収益について →":"加入費用與直播收益 →","コミュニティ概要":"社群概要","名称":"名稱","架空事務所 ぽっぽー":"架空事務所 Poppoo","運営者名":"營運方","ぽっぽー運営":"Poppoo 營運團隊","代表者":"代表","盛り上げ会長":"社群活躍會長","設立・活動開始":"成立日期","2026年11月25日":"2026年11月25日","活動拠点":"活動據點","日本国内・オンライン":"日本境內／線上","活動形態":"活動形式","REALITYを中心とした配信者コミュニティ":"以 REALITY 為主的直播創作者社群","参加メンバーを見る →":"認識成員 →","参加案内を見る →":"查看加入指南 →","REALITYで活動する方の参加条件・費用・応募方法をご案内します。":"介紹 REALITY 創作者的加入條件、費用及申請方式。","ぽっぽーは、配信者同士の交流を目的としたコミュニティです。参加は芸能事務所への専属所属を意味するものではありません。":"Poppoo 是以直播創作者交流為目的的社群，加入並不代表與演藝事務所簽訂專屬合約。","活動方針を確認する →":"查看活動方針 →","参加申込み":"加入申請","応募窓口を準備中です。":"申請管道準備中。","現在、このページから応募を送信することはできません。受付方法は決まり次第お知らせします。":"目前無法在此頁面提交申請。申請方式確定後將另行公告。","参加条件":"加入條件","REALITYで配信活動を行いたい方":"希望在 REALITY 直播的人士","REALITYの利用条件を満たし、別途審査を受けられる方（コミュニティ独自の応募年齢制限はありません）":"符合 REALITY 使用條件且可接受另行審核的人士（社群無額外申請年齡限制）","コミュニティの活動方針やルールを理解し、責任をもって活動できる方":"理解社群方針與規則並能負責任地活動的人士","費用・配信収益":"費用與直播收益","参加費・月額費用":"加入費與月費","無料":"免費","配信収益":"直播收益","原則、本人に帰属":"原則上歸本人所有","他の事務所に所属している場合は、所属事務所との契約内容に従います。":"若隸屬其他事務所，則依與該事務所的合約辦理。","よくある質問":"常見問題","他の事務所に所属していても参加できますか？":"隸屬其他事務所也可以加入嗎？","他の事務所に所属している方も参加できます。事前に所属事務所との契約やルールをご確認ください。":"可以加入，請事先確認所屬事務所的合約與規則。","活動を休止・退会できますか？":"可以暫停活動或退出嗎？","休止・退会は随時申請できます。":"可隨時申請暫停或退出。","メンバー同士で交流やコラボはできますか？":"成員之間可以交流或合作嗎？","メンバー全員が参加する交流の場があり、自主的なコラボも可能です。":"設有全體成員參與的交流空間，也可以自主合作。","活動方針を見る":"查看活動方針","お問い合わせについて →":"聯絡資訊 →","お問い合わせ":"聯絡我們","ぽっぽー運営へのご連絡・ご相談についてご案内します。":"介紹聯絡 Poppoo 營運團隊與諮詢的方式。","受付窓口":"聯絡管道","お問い合わせ窓口を準備中です。":"聯絡管道準備中。","現在、このページからお問い合わせを送信することはできません。受付方法は決まり次第お知らせします。":"目前無法在此頁面提交詢問。受理方式確定後將另行公告。","お問い合わせ内容":"聯絡事項","コミュニティ・参加について":"社群與加入","活動方針、運営、参加条件など。":"活動方針、營運、加入條件等。","交流・コラボについて":"交流與合作","コミュニティに関する交流やコラボのご相談。個々のメンバーへの依頼は、本人の連絡先をご確認ください。":"社群相關交流與合作諮詢。若要委託個別成員，請確認本人的聯絡方式。","公式サイトについて":"官方網站","掲載情報、権利に関するご連絡、表示やリンクの不具合など。":"刊載資訊、權利相關聯絡、顯示或連結異常等。","ご連絡の際のお願い":"聯絡時的注意事項","受付窓口が公開された後は、ご相談の内容を具体的にお知らせください。サイトの不具合については、対象ページのURLや発生状況をお伝えいただけると確認しやすくなります。":"聯絡管道公開後，請具體說明諮詢內容。網站異常請附上頁面網址及發生情況，以便確認。","個人情報や非公開情報は、SNSの公開投稿など第三者が閲覧できる場所へ送らないでください。":"請勿將個人資料或非公開資訊傳送至社群媒體公開貼文等第三方可閱覽的地方。","個人の配信や活動に関するご質問は、各メンバーのプロフィールや本人のSNS・配信先をご確認ください。":"個人直播與活動相關問題，請查看各成員的個人檔案、社群媒體或直播平台。","メンバー一覧 →":"成員列表 →","プライバシー・サイトポリシー →":"隱私與網站政策 →","プライバシー・サイトポリシー":"隱私與網站政策","本サイトでの情報の取り扱いと利用上の基本事項をご案内します。":"介紹本站的資訊處理與基本使用事項。","目次":"目錄","基本方針":"基本方針","個人情報の取り扱い":"個人資料處理","掲載情報":"刊載資訊","アクセス情報":"存取資訊","外部サービス・リンク":"外部服務與連結","著作権・掲載素材":"著作權與刊載素材","禁止事項":"禁止事項","免責事項":"免責聲明","改定について":"修訂說明","公開プロフィール・掲載情報":"公開個人檔案與刊載資訊","お問い合わせページ":"聯絡頁面","アクセス情報について":"存取資訊","外部サービス・リンクについて":"外部服務與連結","著作権・掲載素材について":"著作權與刊載素材","本ポリシーの改定":"政策修訂","制定日：2026年11月23日":"制定日期：2026年11月23日","改定日：2026年11月27日":"修訂日期：2026年11月27日","お問い合わせページへ":"前往聯絡頁面","ポリシー目次":"政策目錄","それぞれの個性と活動をご紹介します。":"介紹每位成員的個性與活動。","気になるメンバーを登録すると、配信予定や記念日をまとめて確認できます。":"收藏喜愛的成員，即可集中查看直播行程與紀念日。","♡ お気に入り一覧":"♡ 我的收藏","キーワード検索":"關鍵字搜尋","絞り込み・並べ替え":"篩選與排序","期生":"期別","すべての期生":"所有期別","役職":"職務","すべての役職":"所有職務","活動状況":"活動狀態","すべての活動状況":"所有狀態","活動ジャンル":"活動類型","すべてのジャンル":"所有類型","表示順":"排序方式","登録順":"登錄順序","名前順":"名稱順序","期生順":"期別順序","加入日が新しい順":"最新加入優先","条件をクリア":"清除條件","カード":"卡片","リスト":"列表","参加メンバー情報を読み込み中...":"正在載入成員資訊…","記念日カレンダー":"紀念日日曆","メンバーの活動実績":"成員活動成果","※本人の掲載許可を得た公開プロフィールのみ表示しています。":"僅顯示經本人同意刊載的公開個人檔案。","名前・趣味・活動ジャンルなど":"姓名、興趣、活動類型等","表示形式":"顯示方式","適用中の絞り込み条件":"目前的篩選條件","メンバー関連情報":"成員相關資訊","プロフィールを読み込み中...":"正在載入個人檔案…","コミュニティからのお知らせや参加メンバーの活動情報をお届けします。":"提供社群公告與成員活動資訊。","キーワード":"關鍵字","関連メンバー":"相關成員","すべてのお知らせ":"所有消息","カテゴリー":"分類","すべてのカテゴリー":"所有分類","掲載年":"刊載年份","すべての年":"所有年份","新しい順":"由新到舊","古い順":"由舊到新","お知らせを読み込み中...":"正在載入消息…","さらに表示":"顯示更多","お知らせを検索":"搜尋消息","記事を読み込み中...":"正在載入文章…","参加メンバーの配信予定を一覧でご案内します。":"查看成員直播行程列表。","今後すべて":"所有未來行程","本日":"今日","今日":"今天","明日":"明天","7日間":"7 天","メンバー・配信形式などで絞り込む":"依成員、直播形式等篩選","すべてのメンバー":"所有成員","日付":"日期","すべての日付":"所有日期","配信形式":"直播形式","すべての形式":"所有形式","ソロ配信":"單人直播","コラボ配信":"合作直播","配信媒体":"直播平台","すべての媒体":"所有平台","本日以降の予定を掲載しています。変更・休止や配信中かどうかは各配信先でご確認ください。":"刊載今日起的行程。變更、取消或直播狀態請至各直播平台確認。","配信予定を読み込み中...":"正在載入直播行程…","※時刻は日本時間（JST）を基準に掲載します。":"所有時間以日本標準時間（JST）為準。","表示期間":"顯示期間","今後7日間の日付別配信予定":"未來 7 天每日直播行程","配信タイトルなど":"直播標題等","配信予定一覧":"直播行程列表","一人ひとりの大切な日を、みんなでお祝いしよう。":"一起慶祝每位成員的重要日子。","すべて":"全部","記念日の種類":"紀念日類型","誕生日":"生日","デビュー周年":"出道週年","加入周年":"加入週年","その他の記念日":"其他紀念日","設立記念日":"成立紀念日","記念日を読み込み中...":"正在載入紀念日…","以下の記念日一覧とカレンダーに適用します。":"套用至下方紀念日列表與日曆。","これからの記念日":"即將到來的紀念日","直近3日分の記念日を日付ごとに紹介します。":"依日期介紹最近三個有紀念日的日期。","月別カレンダー":"月曆","今月":"本月","デビュー":"出道","加入":"加入","その他":"其他","設立":"成立","選択月の記念日":"所選月份的紀念日","日付は日本時間です。公開プロフィールとコミュニティ情報をもとに表示します。2月29日の記念日は、うるう年は2月29日、平年は3月1日に表示します。":"日期以日本時間為準，依公開個人檔案與社群資訊顯示。2月29日的紀念日於閏年顯示在2月29日，平年顯示在3月1日。","前月":"上個月","翌月":"下個月","それぞれの「好き」から生まれた、活動の歩み。":"由每份熱愛累積而成的活動足跡。","メンバー個人の活動実績を紹介しています。":"介紹各成員的活動成果。","年":"年份","活動実績を読み込み中...":"正在載入活動成果…","活動実績を表示するにはJavaScriptを有効にしてください。":"請啟用 JavaScript 以查看活動成果。","活動名・メンバー名など":"活動名稱、成員名稱等","お気に入りメンバー":"收藏成員","気になるメンバーの活動を、まとめてチェック。":"集中查看喜愛成員的活動。","お気に入りはこのブラウザー内に保存されます。ログイン不要・端末間の同期はありません。":"收藏儲存在此瀏覽器，無需登入，且不會跨裝置同步。","今後の配信予定":"即將開始的直播","全体の配信予定 →":"所有直播行程 →","カレンダー →":"日曆 →","関連するお知らせ":"相關消息","お知らせ一覧 →":"消息列表 →","お気に入り機能を使うにはJavaScriptを有効にしてください。":"請啟用 JavaScript 以使用收藏功能。","サイト内検索":"站內搜尋","メンバーや活動情報、お知らせなどをまとめて探せます。":"集中搜尋成員、活動資訊與最新消息。","検索":"搜尋","複数のキーワードをスペースで区切って検索できます。":"多個關鍵字可用空格分隔。","ニュース":"消息","記念日":"紀念日","活動実績":"活動成果","基本情報":"基本資訊","検索データを読み込み中...":"正在載入搜尋資料…","サイト内検索にはJavaScriptが必要です。各ページの一覧から情報をご確認ください。":"站內搜尋需要 JavaScript，亦可從各頁面列表查找資訊。","メンバー名・配信タイトル・誕生日など":"成員名稱、直播標題、生日等","検索対象":"搜尋範圍","ページが見つかりません":"找不到頁面","アクセスしようとしたページは、移動または削除されたか、URLが間違っている可能性があります。":"您要瀏覽的頁面可能已移動或刪除，或網址有誤。","お手数ですが、URLをご確認いただくか、トップページから目的のページをお探しください。":"請確認網址，或從首頁尋找所需頁面。","トップページへ戻る":"返回首頁","参加メンバーを見る":"認識成員","登録済み":"已收藏","プロフィールを見る →":"查看個人檔案 →","記事を読む →":"閱讀文章 →","配信ページを見る ↗":"前往直播頁面 ↗","配信先リンク未登録":"尚未登錄直播連結","時間未定":"時間待定","配信":"直播","所属事務所":"所屬事務所","REALITYデビュー日":"REALITY 出道日期","ぽっぽー加入日":"加入 Poppoo 日期","ファンネーム":"粉絲名稱","ファンマーク":"應援標記","配信タグ":"直播標籤","ファンアートタグ":"二創標籤","主な配信ジャンル":"主要直播類型","定期配信":"定期直播","自己紹介":"自我介紹","基本プロフィール":"基本資料","配信活動":"直播活動","趣味・好きなもの":"興趣與喜好","ファン情報":"粉絲資訊","アバターギャラリー":"虛擬角色圖集","衣装やビジュアルのバリエーションをご紹介します。":"介紹不同服裝與造型。","ボイスプロフィール":"語音介紹","自己紹介ボイス":"自我介紹語音","挨拶ボイス":"問候語音","文字起こしを見る":"查看逐字稿","音声を取得できませんでした。":"無法載入語音。","メンバープロフィール":"成員個人檔案","イメージカラー":"代表色","本人のSNS・配信先":"本人社群媒體與直播平台","画像を拡大":"放大圖片","閉じる":"關閉","← 前のメンバー":"← 上一位成員","次のメンバー →":"下一位成員 →","← 参加メンバー一覧へ戻る":"← 返回成員列表","このプロフィールを共有":"分享個人檔案","プロフィール内の項目を見る":"查看個人檔案項目","プロフィール内メニュー":"個人檔案導覽","メンバー切り替え":"切換成員","プロフィールは準備中です":"個人檔案準備中","お探しのプロフィールは、まだ公開されていないか、掲載を終了しています。":"此個人檔案尚未公開或已下架。","参加メンバー一覧へ戻る":"返回成員列表","この記事を共有":"分享文章","← お知らせ一覧へ戻る":"← 返回消息列表","← 新しい記事":"← 較新文章","古い記事 →":"較舊文章 →","同じカテゴリーのお知らせ":"同分類消息","前後の記事":"上一篇與下一篇","記事が見つかりませんでした":"找不到文章","記事が公開されていないか、掲載を終了している可能性があります。":"文章可能尚未公開或已下架。","お知らせ一覧へ戻る":"返回消息列表","メンバーを探す →":"尋找成員 →","まだお気に入りメンバーがいません。":"尚未收藏任何成員。","メンバー一覧から登録する":"從成員列表收藏","予定を見る →":"查看行程 →","記念日を見る →":"查看紀念日 →","現在、掲載中の配信予定はありません。":"目前沒有刊載的直播行程。","条件に一致する配信予定はありません。":"沒有符合條件的直播行程。","条件に一致するお知らせはありません。":"沒有符合條件的消息。","現在、お知らせはありません。":"目前沒有消息。","現在、掲載中のお知らせはありません。":"目前沒有刊載的消息。","条件に一致するメンバーはいません。検索条件を変更してください。":"沒有符合條件的成員，請調整搜尋條件。","参加メンバーの紹介は準備中です。":"成員介紹準備中。","参加メンバー情報は準備中です。公開準備が整い次第、こちらでご紹介します。":"成員資訊準備中，公開後將於此介紹。","ほかのメンバー":"其他成員","メインビジュアル":"主視覺","通信状況をご確認のうえ、もう一度お試しください。":"請確認網路連線後重試。","再読み込み":"重新載入","一覧へ戻る →":"返回列表 →","画像を取得できませんでした。":"無法載入圖片。","メンバー情報を取得できませんでした。":"無法載入成員資訊。","メンバー情報を確認できません。":"無法確認成員資訊。","ブラウザーの保存情報を読み込めませんでした。保存設定をご確認ください。":"無法讀取瀏覽器儲存資料，請確認儲存設定。","お気に入り情報を確認できません。":"無法確認收藏資訊。","お気に入りのメンバーを登録すると表示されます。":"收藏成員後即可顯示。","配信予定を取得できませんでした。":"無法載入直播行程。","お知らせを取得できませんでした。":"無法載入消息。","公開されている記念日はありません。":"沒有公開的紀念日。","現在、関連するお知らせはありません。":"目前沒有相關消息。","カレンダーで見る":"在日曆中查看","2月29日の記念日（平年は3月1日）":"2月29日的紀念日（平年為3月1日）","一部の記念日情報を取得できませんでした。":"無法載入部分紀念日資訊。","掲載中の記念日はありません。":"沒有刊載的紀念日。","対象の記念日はありません。":"沒有符合條件的紀念日。","選択した月の記念日はありません。":"所選月份沒有紀念日。","記念日を取得できませんでした。ページを再読み込みしてください。":"無法載入紀念日，請重新載入頁面。","活動実績を取得できませんでした。":"無法載入活動成果。","ページを再読み込みしてください。":"請重新載入頁面。","現在、掲載中の活動実績はありません。":"目前沒有刊載的活動成果。","条件に一致する活動実績はありません。":"沒有符合條件的活動成果。","日付未登録":"未登錄日期","日付未登録・その他":"未登錄日期／其他","活動実績の表示に失敗しました。ページを再読み込みしてください。":"無法顯示活動成果，請重新載入頁面。","キーワードを入力するか、検索対象を選んでください。":"請輸入關鍵字或選擇搜尋範圍。","メンバー名、ニュース、配信タイトル、誕生日などを入力して検索してください。":"輸入成員名稱、消息、直播標題或生日等進行搜尋。","条件に一致する情報がありません。別のキーワードをお試しください。":"沒有符合條件的資訊，請嘗試其他關鍵字。","検索を初期化できませんでした。ページを再読み込みしてください。":"無法初始化搜尋，請重新載入頁面。","参加申込みは下記の外部窓口からご確認ください。":"請透過下方外部管道確認加入申請。","応募窓口へ":"前往申請管道","お問い合わせは下記の外部窓口をご利用ください。":"請使用下方外部聯絡管道。","お問い合わせ窓口へ":"前往聯絡管道","このページをシェア":"分享此頁面","共有方法を選ぶ":"選擇分享方式","URLコピー":"複製網址","共有用URL":"分享網址","その他の共有":"其他分享方式","表示されたURLをコピーしてください。":"請複製顯示的網址。","URLをコピーしました。":"已複製網址。","共有操作が完了しました。":"分享完成。","共有できませんでした。URLコピーをご利用ください。":"無法分享，請使用複製網址。","ジャンル":"類型","媒体":"平台","取得できません":"無法載入","記事":"文章","プロフィール":"個人檔案","参加メンバー情報":"成員資訊","登録メンバー":"已收藏成員","前のメンバーを表示":"查看前一位成員","次のメンバーを表示":"查看下一位成員","アバター画像を拡大":"放大角色圖片","プロフィール画像を拡大":"放大個人檔案圖片","画像プレビュー":"圖片預覽","メンバー情報":"成員消息","運営情報":"營運消息","サイト更新":"網站更新","日":"日","月":"一","火":"二","水":"三","木":"四","金":"五","土":"六","/ ぽっぽーについて":"/ 關於 Poppoo","/ 参加案内":"/ 加入指南","/ お問い合わせ":"/ 聯絡我們","/ プライバシー・サイトポリシー":"/ 隱私與網站政策","/ メンバー":"/ 成員","/ お知らせ":"/ 最新消息","/ 配信予定":"/ 直播行程","/ 記念日カレンダー":"/ 紀念日日曆","/ メンバーの活動実績":"/ 成員活動成果","/ お気に入り":"/ 我的收藏","/ サイト内検索":"/ 站內搜尋"},"zh-Hans":{"REALITY配信者コミュニティ":"REALITY 创作者社区","「好き」を配信に。":"将热爱化为直播。","「個性」を輝きに。":"让个性绽放光芒。","ぽっぽーは、配信を楽しむ仲間が集い、それぞれの個性と活動を応援し合うコミュニティです。":"Poppoo 是喜爱直播的伙伴聚集、彼此支持个性与创作活动的社区。","メンバーを見る":"认识成员","配信予定を見る":"查看直播日程","お気に入り":"我的收藏","ぽっぽーの仲間たち":"Poppoo 的伙伴","メンバー":"成员","全員を見る →":"查看所有成员 →","読み込み中...":"加载中…","お知らせ":"最新消息","すべて見る →":"查看全部 →","配信予定":"直播日程","一覧を見る →":"查看列表 →","ぽっぽーについて":"关于 Poppoo","一人ひとりの個性と活動ペースを尊重し、情報交換や交流を通じて互いの活動を応援します。":"尊重每位成员的个性与活动节奏，通过信息交流互相支持。","私たちについて":"关于我们","参加案内":"加入指南","REALITYで活動する方へ。参加条件・費用・応募窓口をご案内します。":"为 REALITY 创作者介绍加入条件、费用与申请方式。","参加案内を見る":"查看加入指南","ぽっぽー公式アイコン":"Poppoo 官方图标","参加メンバー一覧":"成员列表","ホーム":"首页","REALITYを中心に活動する配信者コミュニティです。":"以 REALITY 为主要活动平台的直播创作者社区。","架空事務所 ぽっぽーは、REALITYで活動するVライバーが交流し、互いの活動を応援するコミュニティです。":"架空事务所 Poppoo 是让 REALITY 虚拟主播交流、互相支持的社区。","「架空事務所」はコミュニティの名称です。芸能事務所として専属マネジメントを行う組織ではなく、活動の主体は一人ひとりのメンバーです。":"“架空事务所”是社区名称，并非提供专属经纪管理的演艺机构；每位成员自主决定活动。","名前の由来":"名称由来","「ぽっぽー」は汽車の汽笛をイメージした名前です。自分らしい活動へ踏み出すきっかけとなり、その歩みを応援し合える場所でありたいという想いを込めています。":"“ぽっぽー”源于蒸汽火车的汽笛声，寄托着成为创作者迈出自我风格的第一步、彼此支持的场所的心愿。","活動方針":"活动方针","一人ひとりの個性と活動ペースを尊重し、互いに情報交換や交流ができる関係づくりを大切にします。":"尊重每位成员的个性与活动节奏，重视能够彼此分享信息与交流的关系。","自分らしく活動する":"展现自我风格","学業や仕事、生活とのバランスを大切にし、活動の内容やペースは本人が決めます。":"重视学业、工作与生活的平衡，活动内容和节奏由本人决定。","仲間と交流する":"与伙伴交流","参加メンバー全員が交流の場に参加し、情報交換や自主的なコラボを通じて互いの活動を応援します。":"所有成员均参与交流空间，通过信息分享和自主合作互相支持。","参加・活動の自由":"加入与活动自由","コミュニティ主催のイベントは行わず、メンバーの自主的な活動を尊重します。活動の休止・退会は随時申請できます。":"社区不主办活动，尊重成员自主活动。可随时申请暂停活动或退出。","参加費用・配信収益について →":"加入费用与直播收益 →","コミュニティ概要":"社区概况","名称":"名称","架空事務所 ぽっぽー":"架空事务所 Poppoo","運営者名":"运营方","ぽっぽー運営":"Poppoo 运营团队","代表者":"代表","盛り上げ会長":"社区活跃会长","設立・活動開始":"成立日期","2026年11月25日":"2026年11月25日","活動拠点":"活动地点","日本国内・オンライン":"日本境内／线上","活動形態":"活动形式","REALITYを中心とした配信者コミュニティ":"以 REALITY 为主的直播创作者社区","参加メンバーを見る →":"认识成员 →","参加案内を見る →":"查看加入指南 →","REALITYで活動する方の参加条件・費用・応募方法をご案内します。":"介绍 REALITY 创作者的加入条件、费用及申请方式。","ぽっぽーは、配信者同士の交流を目的としたコミュニティです。参加は芸能事務所への専属所属を意味するものではありません。":"Poppoo 是以直播创作者交流为目的的社区，加入并不代表与演艺机构签订专属合约。","活動方針を確認する →":"查看活动方针 →","参加申込み":"加入申请","応募窓口を準備中です。":"申请渠道准备中。","現在、このページから応募を送信することはできません。受付方法は決まり次第お知らせします。":"目前无法在此页面提交申请。申请方式确定后将另行公告。","参加条件":"加入条件","REALITYで配信活動を行いたい方":"希望在 REALITY 直播的人士","REALITYの利用条件を満たし、別途審査を受けられる方（コミュニティ独自の応募年齢制限はありません）":"符合 REALITY 使用条件且可接受另行审核的人士（社区无额外申请年龄限制）","コミュニティの活動方針やルールを理解し、責任をもって活動できる方":"理解社区方针与规则并能负责任地活动的人士","費用・配信収益":"费用与直播收益","参加費・月額費用":"加入费与月费","無料":"免费","配信収益":"直播收益","原則、本人に帰属":"原则上归本人所有","他の事務所に所属している場合は、所属事務所との契約内容に従います。":"若隶属其他机构，则依与该机构的合约办理。","よくある質問":"常见问题","他の事務所に所属していても参加できますか？":"隶属其他机构也可以加入吗？","他の事務所に所属している方も参加できます。事前に所属事務所との契約やルールをご確認ください。":"可以加入，请事先确认所属机构的合约与规则。","活動を休止・退会できますか？":"可以暂停活动或退出吗？","休止・退会は随時申請できます。":"可随时申请暂停或退出。","メンバー同士で交流やコラボはできますか？":"成员之间可以交流或合作吗？","メンバー全員が参加する交流の場があり、自主的なコラボも可能です。":"设有全体成员参与的交流空间，也可以自主合作。","活動方針を見る":"查看活动方针","お問い合わせについて →":"联系信息 →","お問い合わせ":"联系我们","ぽっぽー運営へのご連絡・ご相談についてご案内します。":"介绍联系 Poppoo 运营团队与咨询的方式。","受付窓口":"联系渠道","お問い合わせ窓口を準備中です。":"联系渠道准备中。","現在、このページからお問い合わせを送信することはできません。受付方法は決まり次第お知らせします。":"目前无法在此页面提交咨询。受理方式确定后将另行公告。","お問い合わせ内容":"联系事项","コミュニティ・参加について":"社区与加入","活動方針、運営、参加条件など。":"活动方针、运营、加入条件等。","交流・コラボについて":"交流与合作","コミュニティに関する交流やコラボのご相談。個々のメンバーへの依頼は、本人の連絡先をご確認ください。":"社区相关交流与合作咨询。若要委托个别成员，请确认本人的联系方式。","公式サイトについて":"官方网站","掲載情報、権利に関するご連絡、表示やリンクの不具合など。":"刊载信息、权利相关联系、显示或链接异常等。","ご連絡の際のお願い":"联系时的注意事项","受付窓口が公開された後は、ご相談の内容を具体的にお知らせください。サイトの不具合については、対象ページのURLや発生状況をお伝えいただけると確認しやすくなります。":"联系渠道公开后，请具体说明咨询内容。网站异常请附上页面网址及发生情况，以便确认。","個人情報や非公開情報は、SNSの公開投稿など第三者が閲覧できる場所へ送らないでください。":"请勿将个人信息或非公开信息发送至社交媒体公开帖子等第三方可查看的地方。","個人の配信や活動に関するご質問は、各メンバーのプロフィールや本人のSNS・配信先をご確認ください。":"个人直播与活动相关问题，请查看各成员的个人资料、社交媒体或直播平台。","メンバー一覧 →":"成员列表 →","プライバシー・サイトポリシー →":"隐私与网站政策 →","プライバシー・サイトポリシー":"隐私与网站政策","本サイトでの情報の取り扱いと利用上の基本事項をご案内します。":"介绍本站的信息处理与基本使用事项。","目次":"目录","基本方針":"基本方针","個人情報の取り扱い":"个人信息处理","掲載情報":"刊载信息","アクセス情報":"访问信息","外部サービス・リンク":"外部服务与链接","著作権・掲載素材":"著作权与刊载素材","禁止事項":"禁止事项","免責事項":"免责声明","改定について":"修订说明","公開プロフィール・掲載情報":"公开个人资料与刊载信息","お問い合わせページ":"联系页面","アクセス情報について":"访问信息","外部サービス・リンクについて":"外部服务与链接","著作権・掲載素材について":"著作权与刊载素材","本ポリシーの改定":"政策修订","制定日：2026年11月23日":"制定日期：2026年11月23日","改定日：2026年11月27日":"修订日期：2026年11月27日","お問い合わせページへ":"前往联系页面","ポリシー目次":"政策目录","それぞれの個性と活動をご紹介します。":"介绍每位成员的个性与活动。","気になるメンバーを登録すると、配信予定や記念日をまとめて確認できます。":"收藏喜爱的成员，即可集中查看直播日程与纪念日。","♡ お気に入り一覧":"♡ 我的收藏","キーワード検索":"关键词搜索","絞り込み・並べ替え":"筛选与排序","期生":"期别","すべての期生":"所有期别","役職":"职务","すべての役職":"所有职务","活動状況":"活动状态","すべての活動状況":"所有状态","活動ジャンル":"活动类型","すべてのジャンル":"所有类型","表示順":"排序方式","登録順":"登记顺序","名前順":"名称顺序","期生順":"期别顺序","加入日が新しい順":"最新加入优先","条件をクリア":"清除条件","カード":"卡片","リスト":"列表","参加メンバー情報を読み込み中...":"正在加载成员信息…","記念日カレンダー":"纪念日日历","メンバーの活動実績":"成员活动成果","※本人の掲載許可を得た公開プロフィールのみ表示しています。":"仅显示经本人同意刊载的公开个人资料。","名前・趣味・活動ジャンルなど":"姓名、兴趣、活动类型等","表示形式":"显示方式","適用中の絞り込み条件":"当前的筛选条件","メンバー関連情報":"成员相关信息","プロフィールを読み込み中...":"正在加载个人资料…","コミュニティからのお知らせや参加メンバーの活動情報をお届けします。":"提供社区公告与成员活动信息。","キーワード":"关键词","関連メンバー":"相关成员","すべてのお知らせ":"所有消息","カテゴリー":"分类","すべてのカテゴリー":"所有分类","掲載年":"刊载年份","すべての年":"所有年份","新しい順":"由新到旧","古い順":"由旧到新","お知らせを読み込み中...":"正在加载消息…","さらに表示":"显示更多","お知らせを検索":"搜索消息","記事を読み込み中...":"正在加载文章…","参加メンバーの配信予定を一覧でご案内します。":"查看成员直播日程列表。","今後すべて":"所有未来日程","本日":"今日","今日":"今天","明日":"明天","7日間":"7 天","メンバー・配信形式などで絞り込む":"按成员、直播形式等筛选","すべてのメンバー":"所有成员","日付":"日期","すべての日付":"所有日期","配信形式":"直播形式","すべての形式":"所有形式","ソロ配信":"单人直播","コラボ配信":"合作直播","配信媒体":"直播平台","すべての媒体":"所有平台","本日以降の予定を掲載しています。変更・休止や配信中かどうかは各配信先でご確認ください。":"刊载今日起的日程。变更、取消或直播状态请至各直播平台确认。","配信予定を読み込み中...":"正在加载直播日程…","※時刻は日本時間（JST）を基準に掲載します。":"所有时间以日本标准时间（JST）为准。","表示期間":"显示期间","今後7日間の日付別配信予定":"未来 7 天每日直播日程","配信タイトルなど":"直播标题等","配信予定一覧":"直播日程列表","一人ひとりの大切な日を、みんなでお祝いしよう。":"一起庆祝每位成员的重要日子。","すべて":"全部","記念日の種類":"纪念日类型","誕生日":"生日","デビュー周年":"出道周年","加入周年":"加入周年","その他の記念日":"其他纪念日","設立記念日":"成立纪念日","記念日を読み込み中...":"正在加载纪念日…","以下の記念日一覧とカレンダーに適用します。":"应用至下方纪念日列表与日历。","これからの記念日":"即将到来的纪念日","直近3日分の記念日を日付ごとに紹介します。":"按日期介绍最近三个有纪念日的日期。","月別カレンダー":"月历","今月":"本月","デビュー":"出道","加入":"加入","その他":"其他","設立":"成立","選択月の記念日":"所选月份的纪念日","日付は日本時間です。公開プロフィールとコミュニティ情報をもとに表示します。2月29日の記念日は、うるう年は2月29日、平年は3月1日に表示します。":"日期以日本时间为准，依公开个人资料与社区信息显示。2月29日的纪念日于闰年显示在2月29日，平年显示在3月1日。","前月":"上个月","翌月":"下个月","それぞれの「好き」から生まれた、活動の歩み。":"由每份热爱积累而成的活动足迹。","メンバー個人の活動実績を紹介しています。":"介绍各成员的活动成果。","年":"年份","活動実績を読み込み中...":"正在加载活动成果…","活動実績を表示するにはJavaScriptを有効にしてください。":"请启用 JavaScript 以查看活动成果。","活動名・メンバー名など":"活动名称、成员名称等","お気に入りメンバー":"收藏成员","気になるメンバーの活動を、まとめてチェック。":"集中查看喜爱成员的活动。","お気に入りはこのブラウザー内に保存されます。ログイン不要・端末間の同期はありません。":"收藏保存在此浏览器，无需登录，且不会跨设备同步。","今後の配信予定":"即将开始的直播","全体の配信予定 →":"所有直播日程 →","カレンダー →":"日历 →","関連するお知らせ":"相关消息","お知らせ一覧 →":"消息列表 →","お気に入り機能を使うにはJavaScriptを有効にしてください。":"请启用 JavaScript 以使用收藏功能。","サイト内検索":"站内搜索","メンバーや活動情報、お知らせなどをまとめて探せます。":"集中搜索成员、活动信息与最新消息。","検索":"搜索","複数のキーワードをスペースで区切って検索できます。":"多个关键词可用空格分隔。","ニュース":"消息","記念日":"纪念日","活動実績":"活动成果","基本情報":"基本信息","検索データを読み込み中...":"正在加载搜索数据…","サイト内検索にはJavaScriptが必要です。各ページの一覧から情報をご確認ください。":"站内搜索需要 JavaScript，也可从各页面列表查找信息。","メンバー名・配信タイトル・誕生日など":"成员名称、直播标题、生日等","検索対象":"搜索范围","ページが見つかりません":"找不到页面","アクセスしようとしたページは、移動または削除されたか、URLが間違っている可能性があります。":"您要访问的页面可能已移动或删除，或网址有误。","お手数ですが、URLをご確認いただくか、トップページから目的のページをお探しください。":"请确认网址，或从首页查找所需页面。","トップページへ戻る":"返回首页","参加メンバーを見る":"认识成员","登録済み":"已收藏","プロフィールを見る →":"查看个人资料 →","記事を読む →":"阅读文章 →","配信ページを見る ↗":"前往直播页面 ↗","配信先リンク未登録":"尚未登记直播链接","時間未定":"时间待定","配信":"直播","所属事務所":"所属机构","REALITYデビュー日":"REALITY 出道日期","ぽっぽー加入日":"加入 Poppoo 日期","ファンネーム":"粉丝名称","ファンマーク":"应援标记","配信タグ":"直播标签","ファンアートタグ":"二创标签","主な配信ジャンル":"主要直播类型","定期配信":"定期直播","自己紹介":"自我介绍","基本プロフィール":"基本资料","配信活動":"直播活动","趣味・好きなもの":"兴趣与喜好","ファン情報":"粉丝信息","アバターギャラリー":"虚拟角色图集","衣装やビジュアルのバリエーションをご紹介します。":"介绍不同服装与造型。","ボイスプロフィール":"语音介绍","自己紹介ボイス":"自我介绍语音","挨拶ボイス":"问候语音","文字起こしを見る":"查看文字稿","音声を取得できませんでした。":"无法加载语音。","メンバープロフィール":"成员个人资料","イメージカラー":"代表色","本人のSNS・配信先":"本人社交媒体与直播平台","画像を拡大":"放大图片","閉じる":"关闭","← 前のメンバー":"← 上一位成员","次のメンバー →":"下一位成员 →","← 参加メンバー一覧へ戻る":"← 返回成员列表","このプロフィールを共有":"分享个人资料","プロフィール内の項目を見る":"查看个人资料项目","プロフィール内メニュー":"个人资料导航","メンバー切り替え":"切换成员","プロフィールは準備中です":"个人资料准备中","お探しのプロフィールは、まだ公開されていないか、掲載を終了しています。":"此个人资料尚未公开或已下架。","参加メンバー一覧へ戻る":"返回成员列表","この記事を共有":"分享文章","← お知らせ一覧へ戻る":"← 返回消息列表","← 新しい記事":"← 较新文章","古い記事 →":"较旧文章 →","同じカテゴリーのお知らせ":"同分类消息","前後の記事":"上一篇与下一篇","記事が見つかりませんでした":"找不到文章","記事が公開されていないか、掲載を終了している可能性があります。":"文章可能尚未公开或已下架。","お知らせ一覧へ戻る":"返回消息列表","メンバーを探す →":"查找成员 →","まだお気に入りメンバーがいません。":"尚未收藏任何成员。","メンバー一覧から登録する":"从成员列表收藏","予定を見る →":"查看日程 →","記念日を見る →":"查看纪念日 →","現在、掲載中の配信予定はありません。":"目前没有刊载的直播日程。","条件に一致する配信予定はありません。":"没有符合条件的直播日程。","条件に一致するお知らせはありません。":"没有符合条件的消息。","現在、お知らせはありません。":"目前没有消息。","現在、掲載中のお知らせはありません。":"目前没有刊载的消息。","条件に一致するメンバーはいません。検索条件を変更してください。":"没有符合条件的成员，请调整搜索条件。","参加メンバーの紹介は準備中です。":"成员介绍准备中。","参加メンバー情報は準備中です。公開準備が整い次第、こちらでご紹介します。":"成员信息准备中，公开后将在此介绍。","ほかのメンバー":"其他成员","メインビジュアル":"主视觉","通信状況をご確認のうえ、もう一度お試しください。":"请确认网络连接后重试。","再読み込み":"重新加载","一覧へ戻る →":"返回列表 →","画像を取得できませんでした。":"无法加载图片。","メンバー情報を取得できませんでした。":"无法加载成员信息。","メンバー情報を確認できません。":"无法确认成员信息。","ブラウザーの保存情報を読み込めませんでした。保存設定をご確認ください。":"无法读取浏览器存储数据，请确认存储设置。","お気に入り情報を確認できません。":"无法确认收藏信息。","お気に入りのメンバーを登録すると表示されます。":"收藏成员后即可显示。","配信予定を取得できませんでした。":"无法加载直播日程。","お知らせを取得できませんでした。":"无法加载消息。","公開されている記念日はありません。":"没有公开的纪念日。","現在、関連するお知らせはありません。":"目前没有相关消息。","カレンダーで見る":"在日历中查看","2月29日の記念日（平年は3月1日）":"2月29日的纪念日（平年为3月1日）","一部の記念日情報を取得できませんでした。":"无法加载部分纪念日信息。","掲載中の記念日はありません。":"没有刊载的纪念日。","対象の記念日はありません。":"没有符合条件的纪念日。","選択した月の記念日はありません。":"所选月份没有纪念日。","記念日を取得できませんでした。ページを再読み込みしてください。":"无法加载纪念日，请重新加载页面。","活動実績を取得できませんでした。":"无法加载活动成果。","ページを再読み込みしてください。":"请重新加载页面。","現在、掲載中の活動実績はありません。":"目前没有刊载的活动成果。","条件に一致する活動実績はありません。":"没有符合条件的活动成果。","日付未登録":"未登记日期","日付未登録・その他":"未登记日期／其他","活動実績の表示に失敗しました。ページを再読み込みしてください。":"无法显示活动成果，请重新加载页面。","キーワードを入力するか、検索対象を選んでください。":"请输入关键词或选择搜索范围。","メンバー名、ニュース、配信タイトル、誕生日などを入力して検索してください。":"输入成员名称、消息、直播标题或生日等进行搜索。","条件に一致する情報がありません。別のキーワードをお試しください。":"没有符合条件的信息，请尝试其他关键词。","検索を初期化できませんでした。ページを再読み込みしてください。":"无法初始化搜索，请重新加载页面。","参加申込みは下記の外部窓口からご確認ください。":"请通过下方外部渠道确认加入申请。","応募窓口へ":"前往申请渠道","お問い合わせは下記の外部窓口をご利用ください。":"请使用下方外部联系渠道。","お問い合わせ窓口へ":"前往联系渠道","このページをシェア":"分享此页面","共有方法を選ぶ":"选择分享方式","URLコピー":"复制网址","共有用URL":"分享网址","その他の共有":"其他分享方式","表示されたURLをコピーしてください。":"请复制显示的网址。","URLをコピーしました。":"已复制网址。","共有操作が完了しました。":"分享完成。","共有できませんでした。URLコピーをご利用ください。":"无法分享，请使用复制网址。","ジャンル":"类型","媒体":"平台","取得できません":"无法加载","記事":"文章","プロフィール":"个人资料","参加メンバー情報":"成员信息","登録メンバー":"已收藏成员","前のメンバーを表示":"查看前一位成员","次のメンバーを表示":"查看下一位成员","アバター画像を拡大":"放大角色图片","プロフィール画像を拡大":"放大个人资料图片","画像プレビュー":"图片预览","メンバー情報":"成员消息","運営情報":"运营消息","サイト更新":"网站更新","日":"日","月":"一","火":"二","水":"三","木":"四","金":"五","土":"六","/ ぽっぽーについて":"/ 关于 Poppoo","/ 参加案内":"/ 加入指南","/ お問い合わせ":"/ 联系我们","/ プライバシー・サイトポリシー":"/ 隐私与网站政策","/ メンバー":"/ 成员","/ お知らせ":"/ 最新消息","/ 配信予定":"/ 直播日程","/ 記念日カレンダー":"/ 纪念日日历","/ メンバーの活動実績":"/ 成员活动成果","/ お気に入り":"/ 我的收藏","/ サイト内検索":"/ 站内搜索"}};
Object.assign(PUBLIC_EN_TEXT,{"REALITYメンバーシップ":"REALITY Membership"});
const REALITY_MEMBERSHIP_LABEL="REALITYメンバーシップ";
function validRealityMembershipUrl(value){
 if(typeof value!=="string"||value.length>500||!/^https:\/\/reality\.app\/r\/membership\/[^/?#\s\\]+\/?(?:[?#][^\s\\]*)?$/.test(value)||/[\x00-\x1f\x7f]/.test(value))return false;
 try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="reality.app"&&!u.username&&!u.password&&!u.port&&/^\/r\/membership\/[^/]+\/?$/.test(u.pathname);}catch{return false;}
}
function publicText(value){const dict=publicEnglish?PUBLIC_EN_TEXT:PUBLIC_OTHER_TEXT[publicLanguage];return typeof value==="string"&&dict&&Object.prototype.hasOwnProperty.call(dict,value)?dict[value]:value}
Object.assign(PUBLIC_EN_TEXT,{"カレンダーで見る":"View in calendar","2月29日の記念日（平年は3月1日）":"February 29 anniversary (March 1 in common years)","一部の記念日情報を取得できませんでした。":"Some anniversary information could not be loaded.","掲載中の記念日はありません。":"No anniversaries are listed.","対象の記念日はありません。":"No matching anniversaries.","選択した月の記念日はありません。":"No anniversaries in the selected month.","記念日を取得できませんでした。ページを再読み込みしてください。":"Could not load anniversaries. Reload the page.","活動実績を取得できませんでした。":"Achievements could not be loaded.","ページを再読み込みしてください。":"Reload the page.","現在、掲載中の活動実績はありません。":"No achievements are listed.","条件に一致する活動実績はありません。":"No achievements match your filters.","日付未登録":"Date not provided","日付未登録・その他":"Undated / Other","活動実績の表示に失敗しました。ページを再読み込みしてください。":"Could not display achievements. Reload the page.","プロフィールを見る →":"View profile →","キーワードを入力するか、検索対象を選んでください。":"Enter a keyword or select a category.","メンバー名、ニュース、配信タイトル、誕生日などを入力して検索してください。":"Search member names, news, stream titles, birthdays and more.","条件に一致する情報がありません。別のキーワードをお試しください。":"No matching information. Try another keyword.","検索を初期化できませんでした。ページを再読み込みしてください。":"Could not initialize search. Reload the page.","日":"Sun","月":"Mon","火":"Tue","水":"Wed","木":"Thu","金":"Fri","土":"Sat","ぽっぽーについて":"About Poppoo","REALITYで活動する配信者の交流コミュニティ":"Community for REALITY creators","ぽっぽーに込めた想い":"The idea behind Poppoo","個性・交流・自分のペースを大切に":"Individuality, connection and your own pace","コミュニティ概要・運営者":"Community overview and management","設立・代表者・活動拠点":"Founding, representative and location","募集対象・参加条件":"Eligibility and membership","REALITYで活動したい方へ":"For aspiring REALITY creators","参加費・月額費用は無料。収益は原則本人に帰属":"No joining or monthly fees. Revenue generally belongs to the creator.","応募窓口":"Applications","参加申込み・受付方法":"Application process","他の事務所・休止・退会・交流":"Other agencies, breaks, withdrawal and connections","受付窓口・ご相談内容":"Contact channels and inquiries","個人情報・著作権・利用について":"Personal information, copyright and site use","掲載データと非表示設定の取り扱い":"Published data and visibility settings"});
function publicCount(n,unit="items"){if(publicEnglish)return n+" "+(n===1&&unit.endsWith("s")?(unit.endsWith("ies")?unit.slice(0,-3)+"y":unit.slice(0,-1)):unit);return n+({ko:unit==="members"?"명":"건","zh-Hant":unit==="members"?" 位":" 筆","zh-Hans":unit==="members"?" 位":" 条",id:unit==="members"?" anggota":unit==="anniversaries"?" hari istimewa":" entri",th:unit==="members"?" คน":" รายการ"}[publicLanguage]||(unit==="members"?"名":"件"))}
function publicMonth(y,m){return publicLanguage==="ja"?y+"年"+m+"月":new Intl.DateTimeFormat(publicLanguage,{calendar:"gregory",year:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(y,m-1,1)))}
function publicAnniversaryLabel(e){if(publicLanguage==="ja")return e.occurrenceLabel;const key={birthday:"誕生日",debut:"デビュー周年",join:"加入周年",community:"設立記念日"}[e.kind],label=key?publicText(key):e.label;const n=Number(e.date.slice(0,4))-e.year;return label+(key&&e.year!=null&&e.kind!=="birthday"?(publicEnglish?" ("+n+(n===1?" year":" years")+")":publicLanguage==="ko"?" ("+n+"주년)":publicLanguage==="id"?" ("+n+" tahun)":publicLanguage==="th"?" (ครบ "+n+" ปี)":" ("+n+(publicLanguage==="zh-Hant"?"週年)":"周年)")):"")}
function publicAnniversaryTitle(e){return publicLanguage==="ja"?e.title:e.name+" · "+publicAnniversaryLabel(e)}
function publicCohort(v){const m=typeof v==="string"&&v.match(/^(\d+)期生$/);return m&&publicLanguage!=="ja"?publicEnglish?"Gen "+m[1]:publicLanguage==="ko"?m[1]+"기":publicLanguage==="id"?"Generasi "+m[1]:publicLanguage==="th"?"รุ่น "+m[1]:"第"+m[1]+"期":v}
function publicDaysAway(n){return n===0?publicText("本日"):publicEnglish?n+(n===1?" day away":" days away"):publicLanguage==="ko"?n+"일 후":publicLanguage==="id"?n+" hari lagi":publicLanguage==="th"?"อีก "+n+" วัน":publicLanguage.startsWith("zh")?n+" 天後".replace("後",publicLanguage==="zh-Hans"?"后":"後"):n+"日後"}
function publicWeekday(date){return new Intl.DateTimeFormat(publicLanguage,{calendar:"gregory",weekday:"short",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"))}
Object.assign(PUBLIC_EN_TEXT,{"登録済み":"Saved","記事を読む →":"Read article →","配信ページを見る ↗":"Open stream ↗","配信先リンク未登録":"Stream link unavailable","時間未定":"Time TBA","配信":"Stream","所属事務所":"Agency","REALITYデビュー日":"REALITY debut date","ぽっぽー加入日":"Poppoo join date","ファンネーム":"Fan name","ファンマーク":"Fan mark","配信タグ":"Stream tag","ファンアートタグ":"Fan art tag","主な配信ジャンル":"Main streaming genres","定期配信":"Regular schedule","自己紹介":"About me","基本プロフィール":"Basic profile","配信活動":"Streaming activities","趣味・好きなもの":"Hobbies and interests","ファン情報":"Fan information","アバターギャラリー":"Avatar gallery","衣装やビジュアルのバリエーションをご紹介します。":"Explore outfit and visual variations.","ボイスプロフィール":"Voice profile","自己紹介ボイス":"Introduction voice","挨拶ボイス":"Greeting voice","文字起こしを見る":"View transcript","音声を取得できませんでした。":"Audio could not be loaded.","メンバープロフィール":"Member profile","イメージカラー":"Member color","本人のSNS・配信先":"Official social and streaming links","画像を拡大":"Enlarge image","閉じる":"Close","← 前のメンバー":"← Previous member","次のメンバー →":"Next member →","← 参加メンバー一覧へ戻る":"← Back to members","このプロフィールを共有":"Share this profile","プロフィール内の項目を見る":"Profile sections","プロフィール内メニュー":"Profile navigation","メンバー切り替え":"Browse members","プロフィールは準備中です":"Profile not available","お探しのプロフィールは、まだ公開されていないか、掲載を終了しています。":"The requested profile has not been published or is no longer available.","参加メンバー一覧へ戻る":"Back to members","この記事を共有":"Share this article","← お知らせ一覧へ戻る":"← Back to news","← 新しい記事":"← Newer article","古い記事 →":"Older article →","同じカテゴリーのお知らせ":"More in this category","前後の記事":"Adjacent articles","記事が見つかりませんでした":"Article not found","記事が公開されていないか、掲載を終了している可能性があります。":"The article may not be published or may no longer be available.","お知らせ一覧へ戻る":"Back to news","メンバーを探す →":"Find members →","まだお気に入りメンバーがいません。":"You have no favorite members yet.","メンバー一覧から登録する":"Browse members","予定を見る →":"View schedule →","記念日を見る →":"View anniversary →","現在、掲載中の配信予定はありません。":"No upcoming streams are listed.","条件に一致する配信予定はありません。":"No streams match your filters.","条件に一致するお知らせはありません。":"No news matches your filters.","現在、掲載中のお知らせはありません。":"No news is listed.","条件に一致するメンバーはいません。検索条件を変更してください。":"No members match your filters. Try changing your search.","参加メンバーの紹介は準備中です。":"Member profiles are being prepared.","参加メンバー情報は準備中です。公開準備が整い次第、こちらでご紹介します。":"Member information will appear here once it is ready.","ほかのメンバー":"More members","メインビジュアル":"Featured visual","通信状況をご確認のうえ、もう一度お試しください。":"Check your connection and try again.","再読み込み":"Reload","一覧へ戻る →":"← Back to list","画像を取得できませんでした。":"Image could not be loaded.","メンバー情報を取得できませんでした。":"Member information could not be loaded.","メンバー情報を確認できません。":"Member information is unavailable.","ブラウザーの保存情報を読み込めませんでした。保存設定をご確認ください。":"Could not read browser storage. Check your storage settings.","お気に入り情報を確認できません。":"Favorites are unavailable.","お気に入りのメンバーを登録すると表示されます。":"Add a favorite member to see information here.","配信予定を取得できませんでした。":"Schedule could not be loaded.","お知らせを取得できませんでした。":"News could not be loaded.","公開されている記念日はありません。":"No public anniversaries.","現在、関連するお知らせはありません。":"No related news.","参加申込みは下記の外部窓口からご確認ください。":"Please visit the external channel below to apply.","応募窓口へ":"Application channel","お問い合わせは下記の外部窓口をご利用ください。":"Please use the external contact channel below.","お問い合わせ窓口へ":"Contact channel","このページをシェア":"Share this page","共有方法を選ぶ":"Choose how to share","URLコピー":"Copy URL","共有用URL":"Share URL","その他の共有":"More sharing options","表示されたURLをコピーしてください。":"Copy the displayed URL.","URLをコピーしました。":"URL copied.","共有操作が完了しました。":"Sharing completed.","共有できませんでした。URLコピーをご利用ください。":"Could not share. Use Copy URL instead.","保存情報を読み込めないため変更を中止しました。ブラウザーの保存設定をご確認ください。":"Changes cancelled because stored favorites could not be read. Check browser storage settings.","ブラウザーに保存できませんでした。保存設定をご確認ください。":"Could not save to browser storage. Check your storage settings.","ジャンル":"Genre","媒体":"Platform","取得できません":"Unavailable","記事":"Article","プロフィール":"Profile","参加メンバー情報":"Member information","登録メンバー":"Saved members","前のメンバーを表示":"Show previous members","次のメンバーを表示":"Show next members","アバター画像を拡大":"Enlarge avatar","プロフィール画像を拡大":"Enlarge profile image","画像プレビュー":"Image preview","メンバー情報":"Member updates","運営情報":"Management updates","サイト更新":"Site updates"});
for(const [lang,entries] of Object.entries({"ko":{"架空事務所 ぽっぽーの運営者（以下「ぽっぽー運営」）は、公式サイト（以下「本サイト」）の運営にあたり、利用者および掲載対象者のプライバシーと権利に配慮します。本ポリシーは、本サイトにおける情報の取り扱いと利用上の基本事項を定めるものです。":"가상 사무소 ぽっぽー의 운영자(이하 ‘Poppoo 운영진’)는 공식 사이트(이하 ‘본 사이트’)를 운영하면서 이용자와 게시 대상자의 개인정보 및 권리를 존중합니다. 본 정책은 사이트의 정보 처리 및 이용에 관한 기본 사항을 정합니다.","一般閲覧者向けの公開ページには、お問い合わせ・応募情報を直接送信するフォームを設置していません。外部受付窓口を案内する場合は、リンク先で情報の取り扱いをご確認ください。":"일반 방문자용 공개 페이지에는 문의나 신청 정보를 직접 제출하는 양식이 없습니다. 외부 접수 창구를 안내할 경우 해당 사이트의 정보 처리 방침을 확인해 주세요.","今後、ぽっぽー運営が応募・お問い合わせ等により個人情報を取得する場合は、受付時に取得する情報、利用目的、管理方法および問い合わせ方法を案内し、必要に応じて本ポリシーを更新します。":"향후 운영진이 신청이나 문의 등을 통해 개인정보를 수집할 경우 접수 시 수집 항목, 이용 목적, 관리 방법과 문의 방법을 안내하고 필요에 따라 본 정책을 갱신합니다.","メンバーの活動名、プロフィール、配信予定、活動実績等は、活動の紹介を目的に掲載します。外部コラボ相手の情報は、掲載許諾を確認したうえで掲載する運用とします。":"멤버의 활동명, 프로필, 방송 일정 및 활동 실적 등은 활동 소개를 위해 게시합니다. 외부 협업 상대의 정보는 게시 허락을 확인한 후 게시합니다.","本サイトは公開リポジトリを利用しているため、登録された公開用データはページ上で非表示にしても閲覧される可能性があります。非表示設定は機密情報の保護を目的とするものではありません。":"본 사이트는 공개 저장소를 사용하므로 공개용으로 등록된 데이터는 페이지에서 숨겨도 열람될 수 있습니다. 숨김 설정은 기밀 정보 보호를 위한 것이 아닙니다.","掲載内容の訂正・削除に関するご相談は、":"게시 내용의 정정 및 삭제에 관한 문의는 ","で受付状況をご確認ください。":"에서 접수 가능 여부를 확인해 주세요.","本サイトの公開・運用に利用するホスティングサービス等において、アクセス日時、接続元情報、ブラウザ情報などがサービス提供者により記録される場合があります。":"본 사이트의 공개 및 운영에 사용하는 호스팅 서비스 등의 제공자가 접속 일시, 접속 출처, 브라우저 정보 등을 기록할 수 있습니다.","これらの情報の取得・利用・保存については、各サービス提供者の規約およびプライバシーポリシーをご確認ください。ぽっぽー運営が独自にアクセス解析ツール等を導入する場合は、その内容に応じて本ページで案内します。":"이러한 정보의 수집, 이용 및 보관은 각 서비스 제공자의 약관과 개인정보 처리방침을 확인해 주세요. 운영진이 자체 접속 분석 도구 등을 도입할 경우 해당 내용에 따라 이 페이지에서 안내합니다.","お気に入り機能は、登録したメンバーのIDを利用者のブラウザー内のローカルストレージに保存します。この機能自体はお気に入りの登録内容を運営側のサーバーへ送信しません。登録解除またはブラウザーのサイトデータ削除により消去できます。端末間の同期は行いません。":"즐겨찾기 기능은 등록한 멤버 ID를 이용자 브라우저의 로컬 저장소에 저장합니다. 이 기능 자체는 즐겨찾기 등록 내용을 운영진의 서버에 전송하지 않습니다. 등록 해제 또는 브라우저 사이트 데이터 삭제로 지울 수 있으며 기기 간 동기화는 하지 않습니다.","本サイトでは、配信プラットフォームやSNSなど、外部サービスへのリンクを掲載する場合があります。リンク先での情報の取り扱い、提供内容および利用条件については、各サービスの運営者が定める規約・プライバシーポリシーをご確認ください。":"본 사이트는 방송 플랫폼이나 SNS 등 외부 서비스의 링크를 게시할 수 있습니다. 링크된 사이트의 정보 처리, 제공 내용 및 이용 조건은 각 서비스 운영자의 약관과 개인정보 처리방침을 확인해 주세요.","外部サービスの利用は、利用者ご自身の判断と責任でお願いいたします。":"외부 서비스는 이용자 본인의 판단과 책임으로 이용해 주세요.","本サイトに掲載する文章、画像、ロゴ、音声、その他の素材に関する権利は、ぽっぽー運営または正当な権利を有する権利者に帰属します。法令上認められる場合を除き、権利者の許可なく転載、複製、改変、再配布等を行うことを禁止します。":"본 사이트에 게시된 문장, 이미지, 로고, 음성 및 기타 자료의 권리는 운영진 또는 정당한 권리자에게 귀속됩니다. 법령상 허용되는 경우를 제외하고 권리자의 허락 없는 전재, 복제, 변경 및 재배포 등을 금지합니다.","権利上の問題や掲載内容に関する連絡窓口については、":"권리 문제 및 게시 내용에 관한 연락 창구는 ","をご確認ください。":"를 확인해 주세요.","本サイトの利用にあたり、次の行為を禁止します。":"본 사이트 이용 시 다음 행위를 금지합니다.","法令または公序良俗に反する行為":"법령 또는 공서양속에 반하는 행위","ぽっぽー運営または第三者の権利・利益を侵害する行為":"운영진 또는 제3자의 권리와 이익을 침해하는 행위","本サイトの運営やサーバーに過度な負荷を与える行為、または運営を妨げる行為":"본 사이트 운영이나 서버에 과도한 부하를 주거나 운영을 방해하는 행위","その他、ぽっぽー運営が不適切と判断する行為":"그 밖에 운영진이 부적절하다고 판단하는 행위","ぽっぽー運営は、本サイトに掲載する情報について、正確性や最新性に配慮しますが、その完全性、正確性、有用性等を保証するものではありません。掲載内容は、必要に応じて予告なく変更または削除する場合があります。":"운영진은 본 사이트에 게시하는 정보의 정확성과 최신성을 고려하지만 완전성, 정확성, 유용성 등을 보장하지 않습니다. 게시 내용은 필요에 따라 사전 예고 없이 변경하거나 삭제할 수 있습니다.","本サイトまたは外部リンク先の利用に関連して利用者に生じた損害について、ぽっぽー運営は法令上認められる範囲で責任を負いません。":"본 사이트 또는 외부 링크 이용과 관련하여 이용자에게 발생한 손해에 대해 운영진은 법령이 허용하는 범위에서 책임을 지지 않습니다.","本サイトの運営状況や関連する法令・サービス内容の変更等に応じて、本ポリシーを改定する場合があります。改定した内容は本ページに掲載します。":"사이트 운영 상황 및 관련 법령이나 서비스 내용의 변경 등에 따라 본 정책을 개정할 수 있습니다. 개정된 내용은 이 페이지에 게시합니다.","REALITYで活動する配信者の交流コミュニティ":"REALITY 방송 크리에이터의 교류 커뮤니티","ぽっぽーに込めた想い":"Poppoo에 담긴 마음","個性・交流・自分のペースを大切に":"개성과 교류, 자신만의 속도 존중","コミュニティ概要・運営者":"커뮤니티 개요 및 운영진","設立・代表者・活動拠点":"설립일, 대표, 활동 거점","募集対象・参加条件":"모집 대상 및 참여 조건","REALITYで活動したい方へ":"REALITY에서 활동하고 싶은 분께","参加費・月額費用は無料。収益は原則本人に帰属":"가입비 및 월회비 무료. 수익은 원칙적으로 본인에게 귀속","応募窓口":"신청 창구","参加申込み・受付方法":"참여 신청 및 접수 방법","他の事務所・休止・退会・交流":"타 기획사, 활동 중단, 탈퇴 및 교류","受付窓口・ご相談内容":"문의 창구 및 문의 내용","個人情報・著作権・利用について":"개인정보, 저작권 및 이용 안내","掲載データと非表示設定の取り扱い":"게시 데이터 및 숨김 설정 처리","保存情報を読み込めないため変更を中止しました。ブラウザーの保存設定をご確認ください。":"저장 정보를 읽을 수 없어 변경을 중단했습니다. 브라우저 저장 설정을 확인해 주세요.","ブラウザーに保存できませんでした。保存設定をご確認ください。":"브라우저에 저장하지 못했습니다. 저장 설정을 확인해 주세요."},"zh-Hant":{"架空事務所 ぽっぽーの運営者（以下「ぽっぽー運営」）は、公式サイト（以下「本サイト」）の運営にあたり、利用者および掲載対象者のプライバシーと権利に配慮します。本ポリシーは、本サイトにおける情報の取り扱いと利用上の基本事項を定めるものです。":"架空事務所 ぽっぽー 的營運者（以下稱「Poppoo 營運團隊」）在營運官方網站（以下稱「本站」）時，尊重使用者及刊載對象的隱私與權利。本政策規範本站的資訊處理及基本使用事項。","一般閲覧者向けの公開ページには、お問い合わせ・応募情報を直接送信するフォームを設置していません。外部受付窓口を案内する場合は、リンク先で情報の取り扱いをご確認ください。":"一般訪客使用的公開頁面未設置直接提交詢問或申請資訊的表單。若提供外部受理管道，請確認連結網站的資訊處理方式。","今後、ぽっぽー運営が応募・お問い合わせ等により個人情報を取得する場合は、受付時に取得する情報、利用目的、管理方法および問い合わせ方法を案内し、必要に応じて本ポリシーを更新します。":"未來若營運團隊透過申請或詢問等取得個人資料，將於受理時說明蒐集項目、使用目的、管理方式與聯絡方法，並視需要更新本政策。","メンバーの活動名、プロフィール、配信予定、活動実績等は、活動の紹介を目的に掲載します。外部コラボ相手の情報は、掲載許諾を確認したうえで掲載する運用とします。":"成員的活動名稱、個人檔案、直播行程及活動成果等資訊，以介紹活動為目的刊載。外部合作對象的資訊將在確認刊載許可後發布。","本サイトは公開リポジトリを利用しているため、登録された公開用データはページ上で非表示にしても閲覧される可能性があります。非表示設定は機密情報の保護を目的とするものではありません。":"本站使用公開儲存庫，因此登錄的公開用資料即使在頁面隱藏，仍可能被查閱。隱藏設定並非用於保護機密資訊。","掲載内容の訂正・削除に関するご相談は、":"如需更正或刪除刊載內容，請於","で受付状況をご確認ください。":"確認受理狀態。","本サイトの公開・運用に利用するホスティングサービス等において、アクセス日時、接続元情報、ブラウザ情報などがサービス提供者により記録される場合があります。":"本站公開及營運所使用的主機託管等服務，可能由服務提供者記錄存取日期時間、連線來源及瀏覽器資訊等。","これらの情報の取得・利用・保存については、各サービス提供者の規約およびプライバシーポリシーをご確認ください。ぽっぽー運営が独自にアクセス解析ツール等を導入する場合は、その内容に応じて本ページで案内します。":"這些資訊的取得、使用及保存方式，請參閱各服務提供者的條款與隱私政策。若營運團隊自行引入流量分析工具等，將依其內容於本頁說明。","お気に入り機能は、登録したメンバーのIDを利用者のブラウザー内のローカルストレージに保存します。この機能自体はお気に入りの登録内容を運営側のサーバーへ送信しません。登録解除またはブラウザーのサイトデータ削除により消去できます。端末間の同期は行いません。":"收藏功能將已收藏成員的 ID 儲存在使用者瀏覽器的本機儲存空間。此功能本身不會將收藏內容傳送至營運方伺服器。可取消收藏或清除瀏覽器網站資料，且不會跨裝置同步。","本サイトでは、配信プラットフォームやSNSなど、外部サービスへのリンクを掲載する場合があります。リンク先での情報の取り扱い、提供内容および利用条件については、各サービスの運営者が定める規約・プライバシーポリシーをご確認ください。":"本站可能刊載直播平台或社群媒體等外部服務連結。連結網站的資訊處理、服務內容及使用條件，請查閱各服務營運者的條款與隱私政策。","外部サービスの利用は、利用者ご自身の判断と責任でお願いいたします。":"請由使用者自行判斷並負責使用外部服務。","本サイトに掲載する文章、画像、ロゴ、音声、その他の素材に関する権利は、ぽっぽー運営または正当な権利を有する権利者に帰属します。法令上認められる場合を除き、権利者の許可なく転載、複製、改変、再配布等を行うことを禁止します。":"本站刊載的文字、圖片、標誌、音訊及其他素材之權利，歸營運團隊或合法權利人所有。除法令允許的情形外，禁止未經權利人許可轉載、複製、修改或再散布等行為。","権利上の問題や掲載内容に関する連絡窓口については、":"如有權利問題或刊載內容相關聯絡，請參閱","をご確認ください。":"。","本サイトの利用にあたり、次の行為を禁止します。":"使用本站時，禁止下列行為。","法令または公序良俗に反する行為":"違反法令或公序良俗的行為","ぽっぽー運営または第三者の権利・利益を侵害する行為":"侵害營運團隊或第三方權利與利益的行為","本サイトの運営やサーバーに過度な負荷を与える行為、または運営を妨げる行為":"對本站營運或伺服器造成過度負載，或妨礙營運的行為","その他、ぽっぽー運営が不適切と判断する行為":"其他營運團隊判斷為不適當的行為","ぽっぽー運営は、本サイトに掲載する情報について、正確性や最新性に配慮しますが、その完全性、正確性、有用性等を保証するものではありません。掲載内容は、必要に応じて予告なく変更または削除する場合があります。":"營運團隊重視本站刊載資訊的正確性與時效性，但不保證其完整性、正確性或實用性等。刊載內容可能視需要不經預告而變更或刪除。","本サイトまたは外部リンク先の利用に関連して利用者に生じた損害について、ぽっぽー運営は法令上認められる範囲で責任を負いません。":"因使用本站或外部連結而使使用者遭受的損害，營運團隊於法令允許的範圍內不負責任。","本サイトの運営状況や関連する法令・サービス内容の変更等に応じて、本ポリシーを改定する場合があります。改定した内容は本ページに掲載します。":"本政策可能依本站營運狀況、相關法令或服務內容的變更等進行修訂。修訂內容將刊載於本頁。","REALITYで活動する配信者の交流コミュニティ":"REALITY 直播創作者的交流社群","ぽっぽーに込めた想い":"Poppoo 名稱的寓意","個性・交流・自分のペースを大切に":"重視個性、交流與自己的步調","コミュニティ概要・運営者":"社群概要與營運方","設立・代表者・活動拠点":"成立日期、代表與活動據點","募集対象・参加条件":"招募對象與加入條件","REALITYで活動したい方へ":"給希望在 REALITY 活動的人士","参加費・月額費用は無料。収益は原則本人に帰属":"加入費與月費免費，收益原則上歸本人所有","応募窓口":"申請管道","参加申込み・受付方法":"加入申請與受理方式","他の事務所・休止・退会・交流":"其他事務所、暫停、退出與交流","受付窓口・ご相談内容":"聯絡管道與諮詢內容","個人情報・著作権・利用について":"個人資料、著作權與使用說明","掲載データと非表示設定の取り扱い":"刊載資料與隱藏設定的處理","保存情報を読み込めないため変更を中止しました。ブラウザーの保存設定をご確認ください。":"無法讀取儲存資料，已取消變更。請確認瀏覽器儲存設定。","ブラウザーに保存できませんでした。保存設定をご確認ください。":"無法儲存至瀏覽器，請確認儲存設定。"},"zh-Hans":{"架空事務所 ぽっぽーの運営者（以下「ぽっぽー運営」）は、公式サイト（以下「本サイト」）の運営にあたり、利用者および掲載対象者のプライバシーと権利に配慮します。本ポリシーは、本サイトにおける情報の取り扱いと利用上の基本事項を定めるものです。":"架空事务所 ぽっぽー 的运营者（以下称“Poppoo 运营团队”）在运营官方网站（以下称“本站”）时，尊重用户及刊载对象的隐私与权利。本政策规定本站的信息处理及基本使用事项。","一般閲覧者向けの公開ページには、お問い合わせ・応募情報を直接送信するフォームを設置していません。外部受付窓口を案内する場合は、リンク先で情報の取り扱いをご確認ください。":"面向普通访客的公开页面未设置直接提交咨询或申请信息的表单。如提供外部受理渠道，请确认链接网站的信息处理方式。","今後、ぽっぽー運営が応募・お問い合わせ等により個人情報を取得する場合は、受付時に取得する情報、利用目的、管理方法および問い合わせ方法を案内し、必要に応じて本ポリシーを更新します。":"今后如运营团队通过申请或咨询等获取个人信息，将在受理时说明收集内容、使用目的、管理方式及联系方式，并视需要更新本政策。","メンバーの活動名、プロフィール、配信予定、活動実績等は、活動の紹介を目的に掲載します。外部コラボ相手の情報は、掲載許諾を確認したうえで掲載する運用とします。":"成员的活动名称、个人资料、直播日程及活动成果等信息，以介绍活动为目的刊载。外部合作对象的信息将在确认刊载许可后发布。","本サイトは公開リポジトリを利用しているため、登録された公開用データはページ上で非表示にしても閲覧される可能性があります。非表示設定は機密情報の保護を目的とするものではありません。":"本站使用公开代码仓库，因此登记的公开用数据即使在页面隐藏，仍可能被查阅。隐藏设置并非用于保护机密信息。","掲載内容の訂正・削除に関するご相談は、":"如需更正或删除刊载内容，请在","で受付状況をご確認ください。":"确认受理状态。","本サイトの公開・運用に利用するホスティングサービス等において、アクセス日時、接続元情報、ブラウザ情報などがサービス提供者により記録される場合があります。":"本站公开及运营所使用的托管等服务，可能由服务提供者记录访问日期时间、连接来源及浏览器信息等。","これらの情報の取得・利用・保存については、各サービス提供者の規約およびプライバシーポリシーをご確認ください。ぽっぽー運営が独自にアクセス解析ツール等を導入する場合は、その内容に応じて本ページで案内します。":"这些信息的获取、使用及保存方式，请参阅各服务提供者的条款与隐私政策。如运营团队自行引入访问分析工具等，将根据其内容在本页说明。","お気に入り機能は、登録したメンバーのIDを利用者のブラウザー内のローカルストレージに保存します。この機能自体はお気に入りの登録内容を運営側のサーバーへ送信しません。登録解除またはブラウザーのサイトデータ削除により消去できます。端末間の同期は行いません。":"收藏功能将已收藏成员的 ID 保存在用户浏览器的本地存储空间。此功能本身不会将收藏内容发送至运营方服务器。可取消收藏或清除浏览器网站数据，且不会跨设备同步。","本サイトでは、配信プラットフォームやSNSなど、外部サービスへのリンクを掲載する場合があります。リンク先での情報の取り扱い、提供内容および利用条件については、各サービスの運営者が定める規約・プライバシーポリシーをご確認ください。":"本站可能刊载直播平台或社交媒体等外部服务链接。链接网站的信息处理、服务内容及使用条件，请查阅各服务运营者的条款与隐私政策。","外部サービスの利用は、利用者ご自身の判断と責任でお願いいたします。":"请由用户自行判断并负责使用外部服务。","本サイトに掲載する文章、画像、ロゴ、音声、その他の素材に関する権利は、ぽっぽー運営または正当な権利を有する権利者に帰属します。法令上認められる場合を除き、権利者の許可なく転載、複製、改変、再配布等を行うことを禁止します。":"本站刊载的文字、图片、标志、音频及其他素材的权利，归运营团队或合法权利人所有。除法律法规允许的情形外，禁止未经权利人许可转载、复制、修改或再分发等行为。","権利上の問題や掲載内容に関する連絡窓口については、":"如有权利问题或刊载内容相关联系，请参阅","をご確認ください。":"。","本サイトの利用にあたり、次の行為を禁止します。":"使用本站时，禁止下列行为。","法令または公序良俗に反する行為":"违反法律法规或公序良俗的行为","ぽっぽー運営または第三者の権利・利益を侵害する行為":"侵害运营团队或第三方权利与利益的行为","本サイトの運営やサーバーに過度な負荷を与える行為、または運営を妨げる行為":"对本站运营或服务器造成过度负载，或妨碍运营的行为","その他、ぽっぽー運営が不適切と判断する行為":"其他运营团队判断为不适当的行为","ぽっぽー運営は、本サイトに掲載する情報について、正確性や最新性に配慮しますが、その完全性、正確性、有用性等を保証するものではありません。掲載内容は、必要に応じて予告なく変更または削除する場合があります。":"运营团队重视本站刊载信息的准确性与时效性，但不保证其完整性、准确性或实用性等。刊载内容可能视需要不经预告而变更或删除。","本サイトまたは外部リンク先の利用に関連して利用者に生じた損害について、ぽっぽー運営は法令上認められる範囲で責任を負いません。":"因使用本站或外部链接而使用户遭受的损害，运营团队在法律法规允许的范围内不承担责任。","本サイトの運営状況や関連する法令・サービス内容の変更等に応じて、本ポリシーを改定する場合があります。改定した内容は本ページに掲載します。":"本政策可能根据本站运营情况、相关法律法规或服务内容的变更等进行修订。修订内容将刊载于本页。","REALITYで活動する配信者の交流コミュニティ":"REALITY 直播创作者的交流社区","ぽっぽーに込めた想い":"Poppoo 名称的寓意","個性・交流・自分のペースを大切に":"重视个性、交流与自己的节奏","コミュニティ概要・運営者":"社区概况与运营方","設立・代表者・活動拠点":"成立日期、代表与活动地点","募集対象・参加条件":"招募对象与加入条件","REALITYで活動したい方へ":"给希望在 REALITY 活动的人士","参加費・月額費用は無料。収益は原則本人に帰属":"加入费与月费免费，收益原则上归本人所有","応募窓口":"申请渠道","参加申込み・受付方法":"加入申请与受理方式","他の事務所・休止・退会・交流":"其他机构、暂停、退出与交流","受付窓口・ご相談内容":"联系渠道与咨询内容","個人情報・著作権・利用について":"个人信息、著作权与使用说明","掲載データと非表示設定の取り扱い":"刊载数据与隐藏设置的处理","保存情報を読み込めないため変更を中止しました。ブラウザーの保存設定をご確認ください。":"无法读取存储数据，已取消更改。请确认浏览器存储设置。","ブラウザーに保存できませんでした。保存設定をご確認ください。":"无法保存至浏览器，请确认存储设置。"}}))Object.assign(PUBLIC_OTHER_TEXT[lang],entries);
function publicFormat(key,...args){
 const table={
 members:["{0}명 / 공개 멤버 {1}명","{0} 位／公開成員 {1} 位","{0} 位／公开成员 {1} 位"],
 showing:["{1}건 중 {0}건 표시","顯示 {1} 筆中的 {0} 筆","显示 {1} 条中的 {0} 条"],
 streams:["{0}건 / 예정 방송 {1}건","{0} 筆／即將直播 {1} 筆","{0} 条／即将直播 {1} 条"],
 saved:["즐겨찾기 멤버 {0}명","已收藏成員：{0} 位","已收藏成员：{0} 位"],
 favoriteAdd:["{0}님을 즐겨찾기에 추가했습니다.","已收藏 {0}。","已收藏 {0}。"],
 favoriteRemove:["{0}님을 즐겨찾기에서 제거했습니다.","已取消收藏 {0}。","已取消收藏 {0}。"],
 filterClear:["{0} 필터 해제","清除 {0} 篩選","清除 {0} 筛选"],
 loadFail:["{0}을(를) 불러오지 못했습니다.","無法載入{0}。","无法加载{0}。"],
 anniversaryMonth:["{0} 기념일","{0}的紀念日","{0}的纪念日"],
 anniversaryFilter:["필터: {0} / {1}. 아래 달력 및 목록에 적용됩니다.","篩選：{0}／{1}。套用至下方日曆及列表。","筛选：{0}／{1}。应用至下方日历及列表。"],
 total:["{1}건 중 {0}건 표시 / 전체 {2}건","顯示 {1} 筆中的 {0} 筆／共 {2} 筆","显示 {1} 条中的 {0} 条／共 {2} 条"],
 search:["“{0}” 검색 결과 {1}건","「{0}」的搜尋結果 {1} 筆","“{0}”的搜索结果 {1} 条"],
 searchKind:["검색 대상: {0} {1}건","搜尋範圍：{0} {1} 筆","搜索范围：{0} {1} 条"],
 partial:["일부 데이터를 불러오지 못했습니다.","無法載入部分資料。","无法加载部分数据。"],
 allMembers:["모든 멤버 및 커뮤니티","所有成員與社群","所有成员与社区"],
 allTypes:["모든 종류","所有類型","所有类型"],
 share:["{0}(으)로 공유 (새 창)","透過 {0} 分享（新視窗）","通过 {0} 分享（新窗口）"]
 };
 for(const [k,v] of Object.entries({"members":["{0} / {1} anggota publik","{0} / {1} สมาชิกที่เปิดเผย"],"showing":["Menampilkan {0} dari {1} hasil","แสดง {0} จาก {1} รายการ"],"streams":["{0} / {1} siaran mendatang","{0} / {1} ไลฟ์ที่กำลังจะมาถึง"],"saved":["Anggota favorit: {0}","สมาชิกโปรด: {0} คน"],"favoriteAdd":["{0} ditambahkan ke favorit.","เพิ่ม {0} ในรายการโปรดแล้ว"],"favoriteRemove":["{0} dihapus dari favorit.","ลบ {0} จากรายการโปรดแล้ว"],"filterClear":["Hapus filter {0}","ล้างตัวกรอง {0}"],"loadFail":["Tidak dapat memuat {0}.","ไม่สามารถโหลด {0} ได้"],"anniversaryMonth":["Hari istimewa {0}","วันสำคัญใน {0}"],"anniversaryFilter":["Filter: {0} / {1}. Berlaku untuk kalender dan daftar di bawah.","ตัวกรอง: {0} / {1} ใช้กับปฏิทินและรายการด้านล่าง"],"total":["Menampilkan {0} dari {1} hasil / total {2}","แสดง {0} จาก {1} รายการ / ทั้งหมด {2}"],"search":["Hasil pencarian “{0}”: {1}","ผลการค้นหา “{0}”: {1} รายการ"],"searchKind":["Kategori pencarian: {0}, {1} hasil","ขอบเขตการค้นหา: {0}, {1} รายการ"],"partial":["Sebagian data tidak dapat dimuat.","ไม่สามารถโหลดข้อมูลบางส่วนได้"],"allMembers":["Semua anggota dan komunitas","สมาชิกทั้งหมดและชุมชน"],"allTypes":["Semua jenis","ทุกประเภท"],"share":["Bagikan melalui {0} (jendela baru)","แชร์ผ่าน {0} (หน้าต่างใหม่)"]}))table[k].push(...v);
 const index=["ko","zh-Hant","zh-Hans","id","th"].indexOf(publicLanguage);return index>=0&&table[key]?table[key][index].replace(/\{(\d+)\}/g,(_,n)=>String(args[Number(n)]??"")):null
}
Object.assign(PUBLIC_OTHER_TEXT,{"id":{"REALITY配信者コミュニティ":"Komunitas kreator REALITY","「好き」を配信に。":"Wujudkan hal yang kamu sukai lewat siaran.","「個性」を輝きに。":"Biarkan keunikanmu bersinar.","ぽっぽーは、配信を楽しむ仲間が集い、それぞれの個性と活動を応援し合うコミュニティです。":"Poppoo adalah komunitas tempat para kreator yang menyukai siaran berkumpul dan saling mendukung keunikan serta kegiatan masing-masing.","メンバーを見る":"Kenali anggota","配信予定を見る":"Lihat jadwal siaran","お気に入り":"Favorit","ぽっぽーの仲間たち":"Kenali komunitas Poppoo","メンバー":"Anggota","全員を見る →":"Lihat semua anggota →","読み込み中...":"Memuat...","お知らせ":"Pengumuman","すべて見る →":"Lihat semua →","配信予定":"Jadwal siaran","一覧を見る →":"Lihat daftar →","ぽっぽーについて":"Tentang Poppoo","一人ひとりの個性と活動ペースを尊重し、情報交換や交流を通じて互いの活動を応援します。":"Kami menghargai keunikan dan ritme kegiatan setiap anggota serta saling mendukung melalui pertukaran informasi dan interaksi.","私たちについて":"Tentang kami","参加案内":"Panduan bergabung","REALITYで活動する方へ。参加条件・費用・応募窓口をご案内します。":"Untuk kreator REALITY: informasi persyaratan, biaya, dan cara mendaftar.","参加案内を見る":"Cara bergabung","ぽっぽー公式アイコン":"Ikon resmi Poppoo","参加メンバー一覧":"Daftar anggota","ホーム":"Beranda","REALITYを中心に活動する配信者コミュニティです。":"Komunitas kreator yang terutama berkegiatan di REALITY.","架空事務所 ぽっぽーは、REALITYで活動するVライバーが交流し、互いの活動を応援するコミュニティです。":"Poppoo adalah komunitas tempat streamer virtual di REALITY berinteraksi dan saling mendukung kegiatan.","「架空事務所」はコミュニティの名称です。芸能事務所として専属マネジメントを行う組織ではなく、活動の主体は一人ひとりのメンバーです。":"“Agensi fiktif” adalah bagian dari nama komunitas. Kami bukan agensi hiburan yang memberikan manajemen eksklusif; setiap anggota mengelola kegiatannya sendiri.","名前の由来":"Asal nama","「ぽっぽー」は汽車の汽笛をイメージした名前です。自分らしい活動へ踏み出すきっかけとなり、その歩みを応援し合える場所でありたいという想いを込めています。":"Nama Poppoo terinspirasi dari peluit kereta uap. Kami berharap menjadi tempat para kreator memulai kegiatan dengan cara mereka sendiri dan saling mendukung perjalanan mereka.","活動方針":"Prinsip komunitas","一人ひとりの個性と活動ペースを尊重し、互いに情報交換や交流ができる関係づくりを大切にします。":"Kami menghargai keunikan dan ritme setiap orang serta mengutamakan hubungan yang memungkinkan pertukaran informasi dan interaksi.","自分らしく活動する":"Berkarya dengan caramu sendiri","学業や仕事、生活とのバランスを大切にし、活動の内容やペースは本人が決めます。":"Anggota menentukan isi dan ritme kegiatan sendiri dengan tetap menjaga keseimbangan studi, pekerjaan, dan kehidupan sehari-hari.","仲間と交流する":"Berinteraksi dengan sesama kreator","参加メンバー全員が交流の場に参加し、情報交換や自主的なコラボを通じて互いの活動を応援します。":"Semua anggota berpartisipasi dalam ruang interaksi bersama dan saling mendukung melalui pertukaran informasi dan kolaborasi sukarela.","参加・活動の自由":"Kebebasan bergabung dan berkarya","コミュニティ主催のイベントは行わず、メンバーの自主的な活動を尊重します。活動の休止・退会は随時申請できます。":"Komunitas tidak mengadakan acara sendiri dan menghargai kegiatan mandiri anggota. Anggota dapat mengajukan jeda kegiatan atau pengunduran diri kapan saja.","参加費用・配信収益について →":"Biaya dan pendapatan siaran →","コミュニティ概要":"Ikhtisar komunitas","名称":"Nama","架空事務所 ぽっぽー":"Poppoo (架空事務所 ぽっぽー)","運営者名":"Pengelola","ぽっぽー運営":"Pengelola Poppoo","代表者":"Perwakilan","盛り上げ会長":"Ketua penggerak komunitas","設立・活動開始":"Didirikan","2026年11月25日":"25 November 2026","活動拠点":"Lokasi kegiatan","日本国内・オンライン":"Jepang / Daring","活動形態":"Bentuk komunitas","REALITYを中心とした配信者コミュニティ":"Komunitas kreator yang berfokus pada REALITY","参加メンバーを見る →":"Kenali anggota →","参加案内を見る →":"Cara bergabung →","REALITYで活動する方の参加条件・費用・応募方法をご案内します。":"Informasi persyaratan, biaya, dan cara mendaftar bagi kreator REALITY.","ぽっぽーは、配信者同士の交流を目的としたコミュニティです。参加は芸能事務所への専属所属を意味するものではありません。":"Poppoo adalah komunitas untuk interaksi antarkreator. Bergabung tidak berarti menjadi anggota eksklusif suatu agensi hiburan.","活動方針を確認する →":"Baca prinsip komunitas →","参加申込み":"Pendaftaran","応募窓口を準備中です。":"Saluran pendaftaran sedang dipersiapkan.","現在、このページから応募を送信することはできません。受付方法は決まり次第お知らせします。":"Saat ini pendaftaran tidak dapat dikirim melalui halaman ini. Cara pendaftaran akan diumumkan setelah siap.","参加条件":"Persyaratan bergabung","REALITYで配信活動を行いたい方":"Orang yang ingin melakukan siaran di REALITY","REALITYの利用条件を満たし、別途審査を受けられる方（コミュニティ独自の応募年齢制限はありません）":"Orang yang memenuhi ketentuan penggunaan REALITY dan dapat mengikuti seleksi terpisah (komunitas tidak menetapkan batas usia tambahan).","コミュニティの活動方針やルールを理解し、責任をもって活動できる方":"Orang yang memahami prinsip dan aturan komunitas serta dapat berkegiatan secara bertanggung jawab.","費用・配信収益":"Biaya dan pendapatan siaran","参加費・月額費用":"Biaya pendaftaran dan bulanan","無料":"Gratis","配信収益":"Pendapatan siaran","原則、本人に帰属":"Pada prinsipnya milik kreator sendiri","他の事務所に所属している場合は、所属事務所との契約内容に従います。":"Jika tergabung dalam agensi lain, ketentuan kontrak dengan agensi tersebut berlaku.","よくある質問":"Pertanyaan umum","他の事務所に所属していても参加できますか？":"Apakah saya boleh bergabung jika tergabung dalam agensi lain?","他の事務所に所属している方も参加できます。事前に所属事務所との契約やルールをご確認ください。":"Ya. Silakan periksa kontrak dan aturan agensi Anda terlebih dahulu.","活動を休止・退会できますか？":"Bisakah saya berhenti sementara atau keluar?","休止・退会は随時申請できます。":"Jeda kegiatan atau pengunduran diri dapat diajukan kapan saja.","メンバー同士で交流やコラボはできますか？":"Bisakah anggota berinteraksi dan berkolaborasi?","メンバー全員が参加する交流の場があり、自主的なコラボも可能です。":"Tersedia ruang interaksi untuk semua anggota, dan kolaborasi sukarela diperbolehkan.","活動方針を見る":"Prinsip komunitas","お問い合わせについて →":"Informasi kontak →","お問い合わせ":"Kontak","ぽっぽー運営へのご連絡・ご相談についてご案内します。":"Informasi mengenai cara menghubungi dan berkonsultasi dengan pengelola Poppoo.","受付窓口":"Saluran kontak","お問い合わせ窓口を準備中です。":"Saluran kontak sedang dipersiapkan.","現在、このページからお問い合わせを送信することはできません。受付方法は決まり次第お知らせします。":"Saat ini pertanyaan tidak dapat dikirim melalui halaman ini. Cara menghubungi kami akan diumumkan setelah siap.","お問い合わせ内容":"Jenis pertanyaan","コミュニティ・参加について":"Komunitas dan keanggotaan","活動方針、運営、参加条件など。":"Prinsip komunitas, pengelolaan, persyaratan bergabung, dan sebagainya.","交流・コラボについて":"Interaksi dan kolaborasi","コミュニティに関する交流やコラボのご相談。個々のメンバーへの依頼は、本人の連絡先をご確認ください。":"Pertanyaan mengenai interaksi atau kolaborasi terkait komunitas. Untuk permintaan kepada anggota tertentu, gunakan saluran kontak anggota tersebut.","公式サイトについて":"Situs resmi","掲載情報、権利に関するご連絡、表示やリンクの不具合など。":"Informasi yang diterbitkan, persoalan hak, gangguan tampilan atau tautan, dan sebagainya.","ご連絡の際のお願い":"Saat menghubungi kami","受付窓口が公開された後は、ご相談の内容を具体的にお知らせください。サイトの不具合については、対象ページのURLや発生状況をお伝えいただけると確認しやすくなります。":"Setelah saluran kontak tersedia, jelaskan pertanyaan Anda secara terperinci. Untuk gangguan situs, sertakan URL halaman dan kondisi saat masalah terjadi agar mudah diperiksa.","個人情報や非公開情報は、SNSの公開投稿など第三者が閲覧できる場所へ送らないでください。":"Jangan kirim informasi pribadi atau nonpublik melalui tempat yang dapat dilihat pihak ketiga, seperti unggahan media sosial publik.","個人の配信や活動に関するご質問は、各メンバーのプロフィールや本人のSNS・配信先をご確認ください。":"Untuk pertanyaan mengenai siaran atau kegiatan individu, periksa profil, media sosial, dan kanal siaran masing-masing anggota.","メンバー一覧 →":"Daftar anggota →","プライバシー・サイトポリシー →":"Privasi dan kebijakan situs →","プライバシー・サイトポリシー":"Privasi dan kebijakan situs","本サイトでの情報の取り扱いと利用上の基本事項をご案内します。":"Penanganan informasi dan ketentuan dasar penggunaan situs ini.","目次":"Daftar isi","基本方針":"Prinsip dasar","個人情報の取り扱い":"Informasi pribadi","掲載情報":"Informasi yang diterbitkan","アクセス情報":"Informasi akses","外部サービス・リンク":"Layanan dan tautan eksternal","著作権・掲載素材":"Hak cipta dan materi publikasi","禁止事項":"Tindakan terlarang","免責事項":"Penafian","改定について":"Perubahan kebijakan","架空事務所 ぽっぽーの運営者（以下「ぽっぽー運営」）は、公式サイト（以下「本サイト」）の運営にあたり、利用者および掲載対象者のプライバシーと権利に配慮します。本ポリシーは、本サイトにおける情報の取り扱いと利用上の基本事項を定めるものです。":"Pengelola Poppoo (selanjutnya disebut “pengelola Poppoo”) menghormati privasi dan hak pengguna serta pihak yang ditampilkan saat mengoperasikan situs resmi ini (selanjutnya disebut “situs”). Kebijakan ini menetapkan penanganan informasi dan ketentuan dasar penggunaan situs.","一般閲覧者向けの公開ページには、お問い合わせ・応募情報を直接送信するフォームを設置していません。外部受付窓口を案内する場合は、リンク先で情報の取り扱いをご確認ください。":"Halaman publik tidak menyediakan formulir pengiriman langsung untuk pertanyaan atau pendaftaran. Jika tersedia saluran eksternal, periksa kebijakan penanganan informasi pada situs tersebut.","今後、ぽっぽー運営が応募・お問い合わせ等により個人情報を取得する場合は、受付時に取得する情報、利用目的、管理方法および問い合わせ方法を案内し、必要に応じて本ポリシーを更新します。":"Jika pengelola Poppoo kelak mengumpulkan informasi pribadi melalui pendaftaran atau pertanyaan, informasi yang dikumpulkan, tujuan, pengelolaan, dan cara menghubungi akan dijelaskan saat penerimaan. Kebijakan ini akan diperbarui bila diperlukan.","公開プロフィール・掲載情報":"Profil publik dan informasi yang diterbitkan","メンバーの活動名、プロフィール、配信予定、活動実績等は、活動の紹介を目的に掲載します。外部コラボ相手の情報は、掲載許諾を確認したうえで掲載する運用とします。":"Nama kreator, profil, jadwal siaran, dan pencapaian anggota diterbitkan untuk memperkenalkan kegiatan mereka. Informasi mitra kolaborasi eksternal diterbitkan setelah izin dipastikan.","本サイトは公開リポジトリを利用しているため、登録された公開用データはページ上で非表示にしても閲覧される可能性があります。非表示設定は機密情報の保護を目的とするものではありません。":"Situs menggunakan repositori publik. Data yang didaftarkan untuk publikasi mungkin tetap dapat diakses meskipun disembunyikan dari halaman. Pengaturan visibilitas tidak ditujukan untuk melindungi informasi rahasia.","掲載内容の訂正・削除に関するご相談は、":"Untuk permintaan koreksi atau penghapusan informasi, periksa ketersediaan layanan di ","お問い合わせページ":"halaman kontak","で受付状況をご確認ください。":".","アクセス情報について":"Informasi akses","本サイトの公開・運用に利用するホスティングサービス等において、アクセス日時、接続元情報、ブラウザ情報などがサービス提供者により記録される場合があります。":"Penyedia hosting atau layanan lain yang digunakan untuk menerbitkan dan mengoperasikan situs dapat mencatat waktu akses, sumber koneksi, dan informasi peramban.","これらの情報の取得・利用・保存については、各サービス提供者の規約およびプライバシーポリシーをご確認ください。ぽっぽー運営が独自にアクセス解析ツール等を導入する場合は、その内容に応じて本ページで案内します。":"Periksa ketentuan dan kebijakan privasi masing-masing penyedia mengenai pengumpulan, penggunaan, dan penyimpanan informasi. Jika pengelola Poppoo menerapkan alat analisis akses sendiri, keterangannya akan diberikan di halaman ini.","お気に入り機能は、登録したメンバーのIDを利用者のブラウザー内のローカルストレージに保存します。この機能自体はお気に入りの登録内容を運営側のサーバーへ送信しません。登録解除またはブラウザーのサイトデータ削除により消去できます。端末間の同期は行いません。":"Fitur favorit menyimpan ID anggota yang dipilih di penyimpanan lokal peramban pengguna. Fitur ini sendiri tidak mengirimkan pilihan favorit ke server pengelola. Pilihan dapat dihapus dengan membatalkan favorit atau menghapus data situs di peramban. Tidak ada sinkronisasi antarperangkat.","外部サービス・リンクについて":"Layanan dan tautan eksternal","本サイトでは、配信プラットフォームやSNSなど、外部サービスへのリンクを掲載する場合があります。リンク先での情報の取り扱い、提供内容および利用条件については、各サービスの運営者が定める規約・プライバシーポリシーをご確認ください。":"Situs dapat memuat tautan ke layanan eksternal seperti platform siaran dan media sosial. Periksa ketentuan dan kebijakan privasi pengelola setiap layanan mengenai penanganan informasi, isi layanan, dan syarat penggunaan.","外部サービスの利用は、利用者ご自身の判断と責任でお願いいたします。":"Gunakan layanan eksternal atas pertimbangan dan tanggung jawab sendiri.","著作権・掲載素材について":"Hak cipta dan materi publikasi","本サイトに掲載する文章、画像、ロゴ、音声、その他の素材に関する権利は、ぽっぽー運営または正当な権利を有する権利者に帰属します。法令上認められる場合を除き、権利者の許可なく転載、複製、改変、再配布等を行うことを禁止します。":"Hak atas teks, gambar, logo, audio, dan materi lain di situs dimiliki pengelola Poppoo atau pemegang hak yang sah. Kecuali diizinkan oleh hukum, penerbitan ulang, penyalinan, perubahan, dan distribusi ulang tanpa izin pemegang hak dilarang.","権利上の問題や掲載内容に関する連絡窓口については、":"Untuk persoalan hak atau isi publikasi, silakan lihat ","をご確認ください。":".","本サイトの利用にあたり、次の行為を禁止します。":"Tindakan berikut dilarang dalam penggunaan situs:","法令または公序良俗に反する行為":"Tindakan yang bertentangan dengan hukum atau ketertiban dan kesusilaan umum","ぽっぽー運営または第三者の権利・利益を侵害する行為":"Pelanggaran hak atau kepentingan pengelola Poppoo maupun pihak ketiga","本サイトの運営やサーバーに過度な負荷を与える行為、または運営を妨げる行為":"Membebani situs atau server secara berlebihan atau mengganggu operasionalnya","その他、ぽっぽー運営が不適切と判断する行為":"Tindakan lain yang dinilai tidak pantas oleh pengelola Poppoo","ぽっぽー運営は、本サイトに掲載する情報について、正確性や最新性に配慮しますが、その完全性、正確性、有用性等を保証するものではありません。掲載内容は、必要に応じて予告なく変更または削除する場合があります。":"Pengelola Poppoo berupaya menjaga ketepatan dan kebaruan informasi, tetapi tidak menjamin kelengkapan, ketepatan, atau kegunaannya. Isi publikasi dapat diubah atau dihapus tanpa pemberitahuan apabila diperlukan.","本サイトまたは外部リンク先の利用に関連して利用者に生じた損害について、ぽっぽー運営は法令上認められる範囲で責任を負いません。":"Sejauh diizinkan oleh hukum, pengelola Poppoo tidak bertanggung jawab atas kerugian pengguna terkait penggunaan situs atau tautan eksternal.","本ポリシーの改定":"Perubahan kebijakan ini","本サイトの運営状況や関連する法令・サービス内容の変更等に応じて、本ポリシーを改定する場合があります。改定した内容は本ページに掲載します。":"Kebijakan ini dapat diubah sesuai keadaan operasional situs, perubahan hukum terkait, atau layanan. Perubahan akan diterbitkan di halaman ini.","制定日：2026年11月23日":"Ditetapkan: 23 November 2026","改定日：2026年11月27日":"Direvisi: 27 November 2026","お問い合わせページへ":"Ke halaman kontak"},"th":{"REALITY配信者コミュニティ":"ชุมชนครีเอเตอร์ REALITY","「好き」を配信に。":"เปลี่ยนสิ่งที่รักเป็นการไลฟ์","「個性」を輝きに。":"เปล่งประกายในแบบของคุณ","ぽっぽーは、配信を楽しむ仲間が集い、それぞれの個性と活動を応援し合うコミュニティです。":"Poppoo คือชุมชนที่รวมผู้รักการไลฟ์เพื่อสนับสนุนเอกลักษณ์และกิจกรรมของกันและกัน","メンバーを見る":"รู้จักสมาชิก","配信予定を見る":"ดูตารางไลฟ์","お気に入り":"รายการโปรด","ぽっぽーの仲間たち":"เพื่อน ๆ ใน Poppoo","メンバー":"สมาชิก","全員を見る →":"ดูสมาชิกทั้งหมด →","読み込み中...":"กำลังโหลด...","お知らせ":"ประกาศ","すべて見る →":"ดูทั้งหมด →","配信予定":"ตารางไลฟ์","一覧を見る →":"ดูรายการ →","ぽっぽーについて":"เกี่ยวกับ Poppoo","一人ひとりの個性と活動ペースを尊重し、情報交換や交流を通じて互いの活動を応援します。":"เราเคารพเอกลักษณ์และจังหวะการทำกิจกรรมของแต่ละคน พร้อมสนับสนุนกันผ่านการแลกเปลี่ยนข้อมูลและการพูดคุย","私たちについて":"เกี่ยวกับเรา","参加案内":"คู่มือการเข้าร่วม","REALITYで活動する方へ。参加条件・費用・応募窓口をご案内します。":"สำหรับครีเอเตอร์ REALITY: ข้อมูลเงื่อนไข ค่าใช้จ่าย และช่องทางสมัคร","参加案内を見る":"วิธีเข้าร่วม","ぽっぽー公式アイコン":"ไอคอนทางการของ Poppoo","参加メンバー一覧":"รายชื่อสมาชิก","ホーム":"หน้าแรก","REALITYを中心に活動する配信者コミュニティです。":"ชุมชนครีเอเตอร์ที่ทำกิจกรรมบน REALITY เป็นหลัก","架空事務所 ぽっぽーは、REALITYで活動するVライバーが交流し、互いの活動を応援するコミュニティです。":"Poppoo เป็นชุมชนที่วีไลเวอร์บน REALITY พบปะและสนับสนุนกิจกรรมของกันและกัน","「架空事務所」はコミュニティの名称です。芸能事務所として専属マネジメントを行う組織ではなく、活動の主体は一人ひとりのメンバーです。":"“เอเจนซีสมมติ” เป็นชื่อของชุมชน ไม่ใช่องค์กรที่บริหารศิลปินแบบสังกัดเฉพาะ สมาชิกแต่ละคนเป็นผู้กำหนดกิจกรรมของตนเอง","名前の由来":"ที่มาของชื่อ","「ぽっぽー」は汽車の汽笛をイメージした名前です。自分らしい活動へ踏み出すきっかけとなり、その歩みを応援し合える場所でありたいという想いを込めています。":"ชื่อ Poppoo ได้แรงบันดาลใจจากเสียงหวูดรถไฟไอน้ำ สื่อถึงความหวังที่จะเป็นพื้นที่ให้ทุกคนเริ่มทำกิจกรรมในแบบของตนเองและสนับสนุนเส้นทางของกันและกัน","活動方針":"แนวทางการดำเนินงาน","一人ひとりの個性と活動ペースを尊重し、互いに情報交換や交流ができる関係づくりを大切にします。":"เราเคารพเอกลักษณ์และจังหวะของแต่ละคน ให้ความสำคัญกับความสัมพันธ์ที่เอื้อต่อการแลกเปลี่ยนข้อมูลและการพูดคุย","自分らしく活動する":"ทำกิจกรรมในแบบของตัวเอง","学業や仕事、生活とのバランスを大切にし、活動の内容やペースは本人が決めます。":"สมาชิกกำหนดเนื้อหาและจังหวะกิจกรรมด้วยตนเอง โดยให้ความสำคัญกับสมดุลการเรียน งาน และชีวิตประจำวัน","仲間と交流する":"พบปะเพื่อนครีเอเตอร์","参加メンバー全員が交流の場に参加し、情報交換や自主的なコラボを通じて互いの活動を応援します。":"สมาชิกทุกคนเข้าร่วมพื้นที่พูดคุยแลกเปลี่ยนและสนับสนุนกันผ่านการแลกเปลี่ยนข้อมูลและการร่วมงานโดยสมัครใจ","参加・活動の自由":"เสรีภาพในการเข้าร่วมและทำกิจกรรม","コミュニティ主催のイベントは行わず、メンバーの自主的な活動を尊重します。活動の休止・退会は随時申請できます。":"ชุมชนไม่จัดกิจกรรมในนามชุมชนและเคารพกิจกรรมอิสระของสมาชิก สามารถขอพักกิจกรรมหรือถอนตัวได้ทุกเมื่อ","参加費用・配信収益について →":"ค่าใช้จ่ายและรายได้จากการไลฟ์ →","コミュニティ概要":"ภาพรวมชุมชน","名称":"ชื่อ","架空事務所 ぽっぽー":"Poppoo (架空事務所 ぽっぽー)","運営者名":"ผู้ดำเนินงาน","ぽっぽー運営":"ทีมงาน Poppoo","代表者":"ตัวแทน","盛り上げ会長":"ประธานฝ่ายสร้างสีสันชุมชน","設立・活動開始":"วันก่อตั้ง","2026年11月25日":"25 พฤศจิกายน 2026","活動拠点":"พื้นที่ทำกิจกรรม","日本国内・オンライン":"ญี่ปุ่น / ออนไลน์","活動形態":"รูปแบบชุมชน","REALITYを中心とした配信者コミュニティ":"ชุมชนครีเอเตอร์ที่เน้น REALITY","参加メンバーを見る →":"รู้จักสมาชิก →","参加案内を見る →":"วิธีเข้าร่วม →","REALITYで活動する方の参加条件・費用・応募方法をご案内します。":"ข้อมูลเงื่อนไข ค่าใช้จ่าย และวิธีสมัครสำหรับครีเอเตอร์ REALITY","ぽっぽーは、配信者同士の交流を目的としたコミュニティです。参加は芸能事務所への専属所属を意味するものではありません。":"Poppoo เป็นชุมชนเพื่อการพบปะระหว่างครีเอเตอร์ การเข้าร่วมไม่ได้หมายถึงการเข้าสังกัดเอเจนซีบันเทิงแบบเฉพาะ","活動方針を確認する →":"อ่านแนวทางชุมชน →","参加申込み":"การสมัคร","応募窓口を準備中です。":"กำลังเตรียมช่องทางสมัคร","現在、このページから応募を送信することはできません。受付方法は決まり次第お知らせします。":"ขณะนี้ยังส่งใบสมัครผ่านหน้านี้ไม่ได้ จะแจ้งวิธีสมัครเมื่อพร้อม","参加条件":"เงื่อนไขการเข้าร่วม","REALITYで配信活動を行いたい方":"ผู้ที่ต้องการไลฟ์บน REALITY","REALITYの利用条件を満たし、別途審査を受けられる方（コミュニティ独自の応募年齢制限はありません）":"ผู้ที่มีคุณสมบัติตามข้อกำหนดของ REALITY และสามารถเข้ารับการพิจารณาแยกต่างหาก (ชุมชนไม่กำหนดอายุขั้นต่ำเพิ่มเติม)","コミュニティの活動方針やルールを理解し、責任をもって活動できる方":"ผู้ที่เข้าใจแนวทางและกฎของชุมชน และทำกิจกรรมอย่างรับผิดชอบได้","費用・配信収益":"ค่าใช้จ่ายและรายได้จากการไลฟ์","参加費・月額費用":"ค่าแรกเข้าและค่ารายเดือน","無料":"ฟรี","配信収益":"รายได้จากการไลฟ์","原則、本人に帰属":"โดยหลักเป็นของครีเอเตอร์เอง","他の事務所に所属している場合は、所属事務所との契約内容に従います。":"หากสังกัดเอเจนซีอื่น ให้เป็นไปตามสัญญากับเอเจนซีที่สังกัด","よくある質問":"คำถามที่พบบ่อย","他の事務所に所属していても参加できますか？":"เข้าร่วมได้ไหมหากสังกัดเอเจนซีอื่น?","他の事務所に所属している方も参加できます。事前に所属事務所との契約やルールをご確認ください。":"ได้ โปรดตรวจสอบสัญญาและกฎของเอเจนซีที่สังกัดก่อน","活動を休止・退会できますか？":"ขอพักกิจกรรมหรือถอนตัวได้ไหม?","休止・退会は随時申請できます。":"สามารถขอพักกิจกรรมหรือถอนตัวได้ทุกเมื่อ","メンバー同士で交流やコラボはできますか？":"สมาชิกพูดคุยและร่วมงานกันได้ไหม?","メンバー全員が参加する交流の場があり、自主的なコラボも可能です。":"มีพื้นที่พูดคุยแลกเปลี่ยนสำหรับสมาชิกทุกคน และสามารถร่วมงานกันโดยสมัครใจได้","活動方針を見る":"แนวทางชุมชน","お問い合わせについて →":"ข้อมูลการติดต่อ →","お問い合わせ":"ติดต่อเรา","ぽっぽー運営へのご連絡・ご相談についてご案内します。":"ข้อมูลการติดต่อและปรึกษาทีมงาน Poppoo","受付窓口":"ช่องทางติดต่อ","お問い合わせ窓口を準備中です。":"กำลังเตรียมช่องทางติดต่อ","現在、このページからお問い合わせを送信することはできません。受付方法は決まり次第お知らせします。":"ขณะนี้ยังส่งคำถามผ่านหน้านี้ไม่ได้ จะแจ้งช่องทางติดต่อเมื่อพร้อม","お問い合わせ内容":"ประเภทเรื่องที่ติดต่อ","コミュニティ・参加について":"ชุมชนและการเข้าร่วม","活動方針、運営、参加条件など。":"แนวทางชุมชน การดำเนินงาน เงื่อนไขเข้าร่วม และอื่น ๆ","交流・コラボについて":"การพบปะและร่วมงาน","コミュニティに関する交流やコラボのご相談。個々のメンバーへの依頼は、本人の連絡先をご確認ください。":"สอบถามเรื่องการพบปะหรือร่วมงานกับชุมชน หากต้องการติดต่อสมาชิกเป็นรายบุคคล โปรดใช้ช่องทางติดต่อของสมาชิกนั้น","公式サイトについて":"เว็บไซต์ทางการ","掲載情報、権利に関するご連絡、表示やリンクの不具合など。":"ข้อมูลที่เผยแพร่ เรื่องสิทธิ ปัญหาการแสดงผลหรือลิงก์ และอื่น ๆ","ご連絡の際のお願い":"ข้อควรทราบเมื่อติดต่อ","受付窓口が公開された後は、ご相談の内容を具体的にお知らせください。サイトの不具合については、対象ページのURLや発生状況をお伝えいただけると確認しやすくなります。":"เมื่อเปิดช่องทางติดต่อแล้ว โปรดอธิบายเรื่องที่ต้องการปรึกษาอย่างละเอียด หากพบปัญหาเว็บไซต์ โปรดระบุ URL และสถานการณ์ที่เกิดปัญหาเพื่อให้ตรวจสอบได้ง่าย","個人情報や非公開情報は、SNSの公開投稿など第三者が閲覧できる場所へ送らないでください。":"อย่าส่งข้อมูลส่วนบุคคลหรือข้อมูลที่ไม่เปิดเผยผ่านพื้นที่ที่บุคคลภายนอกอ่านได้ เช่น โพสต์สาธารณะบนโซเชียลมีเดีย","個人の配信や活動に関するご質問は、各メンバーのプロフィールや本人のSNS・配信先をご確認ください。":"หากมีคำถามเกี่ยวกับการไลฟ์หรือกิจกรรมส่วนบุคคล โปรดดูโปรไฟล์ โซเชียลมีเดีย หรือช่องไลฟ์ของสมาชิกแต่ละคน","メンバー一覧 →":"รายชื่อสมาชิก →","プライバシー・サイトポリシー →":"ความเป็นส่วนตัวและนโยบายเว็บไซต์ →","プライバシー・サイトポリシー":"ความเป็นส่วนตัวและนโยบายเว็บไซต์","本サイトでの情報の取り扱いと利用上の基本事項をご案内します。":"ข้อมูลเกี่ยวกับการจัดการข้อมูลและข้อกำหนดพื้นฐานในการใช้เว็บไซต์","目次":"สารบัญ","基本方針":"หลักการพื้นฐาน","個人情報の取り扱い":"ข้อมูลส่วนบุคคล","掲載情報":"ข้อมูลที่เผยแพร่","アクセス情報":"ข้อมูลการเข้าถึง","外部サービス・リンク":"บริการและลิงก์ภายนอก","著作権・掲載素材":"ลิขสิทธิ์และสื่อที่เผยแพร่","禁止事項":"การกระทำที่ห้าม","免責事項":"ข้อจำกัดความรับผิด","改定について":"การแก้ไขนโยบาย","架空事務所 ぽっぽーの運営者（以下「ぽっぽー運営」）は、公式サイト（以下「本サイト」）の運営にあたり、利用者および掲載対象者のプライバシーと権利に配慮します。本ポリシーは、本サイトにおける情報の取り扱いと利用上の基本事項を定めるものです。":"ผู้ดำเนินงาน Poppoo (ต่อไปนี้เรียกว่า “ทีมงาน Poppoo”) เคารพความเป็นส่วนตัวและสิทธิของผู้ใช้และผู้ที่มีข้อมูลเผยแพร่ในการดำเนินเว็บไซต์ทางการนี้ (ต่อไปนี้เรียกว่า “เว็บไซต์”) นโยบายนี้กำหนดการจัดการข้อมูลและข้อกำหนดพื้นฐานในการใช้งาน","一般閲覧者向けの公開ページには、お問い合わせ・応募情報を直接送信するフォームを設置していません。外部受付窓口を案内する場合は、リンク先で情報の取り扱いをご確認ください。":"หน้าสาธารณะไม่มีแบบฟอร์มส่งคำถามหรือข้อมูลสมัครโดยตรง หากมีช่องทางภายนอก โปรดตรวจสอบการจัดการข้อมูลของเว็บไซต์ปลายทาง","今後、ぽっぽー運営が応募・お問い合わせ等により個人情報を取得する場合は、受付時に取得する情報、利用目的、管理方法および問い合わせ方法を案内し、必要に応じて本ポリシーを更新します。":"หากในอนาคตทีมงาน Poppoo เก็บข้อมูลส่วนบุคคลจากการสมัครหรือการสอบถาม จะแจ้งข้อมูลที่เก็บ วัตถุประสงค์ วิธีจัดการ และช่องทางติดต่อ ณ เวลารับข้อมูล และปรับปรุงนโยบายตามความจำเป็น","公開プロフィール・掲載情報":"โปรไฟล์สาธารณะและข้อมูลที่เผยแพร่","メンバーの活動名、プロフィール、配信予定、活動実績等は、活動の紹介を目的に掲載します。外部コラボ相手の情報は、掲載許諾を確認したうえで掲載する運用とします。":"ชื่อกิจกรรม โปรไฟล์ ตารางไลฟ์ และผลงานของสมาชิกเผยแพร่เพื่อแนะนำกิจกรรม ข้อมูลผู้ร่วมงานภายนอกจะเผยแพร่หลังตรวจสอบการอนุญาตแล้ว","本サイトは公開リポジトリを利用しているため、登録された公開用データはページ上で非表示にしても閲覧される可能性があります。非表示設定は機密情報の保護を目的とするものではありません。":"เว็บไซต์ใช้ที่เก็บโค้ดสาธารณะ ข้อมูลที่ลงทะเบียนเพื่อเผยแพร่อาจยังเข้าถึงได้แม้ซ่อนจากหน้าเว็บ การตั้งค่าการแสดงผลไม่ได้มีไว้เพื่อปกป้องข้อมูลลับ","掲載内容の訂正・削除に関するご相談は、":"สำหรับคำขอแก้ไขหรือลบข้อมูล โปรดตรวจสอบสถานะการรับเรื่องที่","お問い合わせページ":"หน้าติดต่อ","で受付状況をご確認ください。":".","アクセス情報について":"ข้อมูลการเข้าถึง","本サイトの公開・運用に利用するホスティングサービス等において、アクセス日時、接続元情報、ブラウザ情報などがサービス提供者により記録される場合があります。":"ผู้ให้บริการโฮสติ้งหรือบริการอื่นที่ใช้เผยแพร่และดำเนินเว็บไซต์อาจบันทึกเวลาเข้าถึง แหล่งการเชื่อมต่อ และข้อมูลเบราว์เซอร์","これらの情報の取得・利用・保存については、各サービス提供者の規約およびプライバシーポリシーをご確認ください。ぽっぽー運営が独自にアクセス解析ツール等を導入する場合は、その内容に応じて本ページで案内します。":"โปรดดูข้อกำหนดและนโยบายความเป็นส่วนตัวของผู้ให้บริการแต่ละรายเกี่ยวกับการเก็บ ใช้ และจัดเก็บข้อมูล หากทีมงาน Poppoo นำเครื่องมือวิเคราะห์การเข้าถึงมาใช้เอง จะแจ้งรายละเอียดในหน้านี้ตามความเหมาะสม","お気に入り機能は、登録したメンバーのIDを利用者のブラウザー内のローカルストレージに保存します。この機能自体はお気に入りの登録内容を運営側のサーバーへ送信しません。登録解除またはブラウザーのサイトデータ削除により消去できます。端末間の同期は行いません。":"รายการโปรดจะเก็บ ID สมาชิกที่เลือกไว้ในพื้นที่จัดเก็บภายในเบราว์เซอร์ของผู้ใช้ ฟังก์ชันนี้ไม่ส่งรายการที่เลือกไปยังเซิร์ฟเวอร์ทีมงาน สามารถลบได้โดยยกเลิกรายการโปรดหรือล้างข้อมูลเว็บไซต์ในเบราว์เซอร์ ไม่มีการซิงค์ระหว่างอุปกรณ์","外部サービス・リンクについて":"บริการและลิงก์ภายนอก","本サイトでは、配信プラットフォームやSNSなど、外部サービスへのリンクを掲載する場合があります。リンク先での情報の取り扱い、提供内容および利用条件については、各サービスの運営者が定める規約・プライバシーポリシーをご確認ください。":"เว็บไซต์อาจแสดงลิงก์ไปยังบริการภายนอก เช่น แพลตฟอร์มไลฟ์และโซเชียลมีเดีย โปรดดูข้อกำหนดและนโยบายความเป็นส่วนตัวของผู้ให้บริการแต่ละรายเกี่ยวกับข้อมูล เนื้อหา และเงื่อนไขการใช้งาน","外部サービスの利用は、利用者ご自身の判断と責任でお願いいたします。":"โปรดใช้บริการภายนอกตามดุลยพินิจและความรับผิดชอบของตนเอง","著作権・掲載素材について":"ลิขสิทธิ์และสื่อที่เผยแพร่","本サイトに掲載する文章、画像、ロゴ、音声、その他の素材に関する権利は、ぽっぽー運営または正当な権利を有する権利者に帰属します。法令上認められる場合を除き、権利者の許可なく転載、複製、改変、再配布等を行うことを禁止します。":"สิทธิในข้อความ รูปภาพ โลโก้ เสียง และสื่ออื่นบนเว็บไซต์เป็นของทีมงาน Poppoo หรือผู้ทรงสิทธิโดยชอบ ห้ามเผยแพร่ซ้ำ ทำสำเนา ดัดแปลง หรือแจกจ่ายซ้ำโดยไม่ได้รับอนุญาต เว้นแต่กฎหมายอนุญาต","権利上の問題や掲載内容に関する連絡窓口については、":"สำหรับเรื่องสิทธิหรือเนื้อหาที่เผยแพร่ โปรดดู","をご確認ください。":".","本サイトの利用にあたり、次の行為を禁止します。":"ห้ามกระทำการต่อไปนี้ในการใช้เว็บไซต์","法令または公序良俗に反する行為":"การกระทำที่ขัดต่อกฎหมาย ความสงบเรียบร้อย หรือศีลธรรมอันดี","ぽっぽー運営または第三者の権利・利益を侵害する行為":"การละเมิดสิทธิหรือผลประโยชน์ของทีมงาน Poppoo หรือบุคคลภายนอก","本サイトの運営やサーバーに過度な負荷を与える行為、または運営を妨げる行為":"การสร้างภาระเกินควรแก่เว็บไซต์หรือเซิร์ฟเวอร์ หรือขัดขวางการดำเนินงาน","その他、ぽっぽー運営が不適切と判断する行為":"การกระทำอื่นที่ทีมงาน Poppoo เห็นว่าไม่เหมาะสม","ぽっぽー運営は、本サイトに掲載する情報について、正確性や最新性に配慮しますが、その完全性、正確性、有用性等を保証するものではありません。掲載内容は、必要に応じて予告なく変更または削除する場合があります。":"ทีมงาน Poppoo ให้ความสำคัญกับความถูกต้องและความเป็นปัจจุบันของข้อมูล แต่ไม่รับประกันความครบถ้วน ความถูกต้อง หรือประโยชน์ใช้สอย เนื้อหาอาจเปลี่ยนแปลงหรือลบโดยไม่แจ้งล่วงหน้าตามความจำเป็น","本サイトまたは外部リンク先の利用に関連して利用者に生じた損害について、ぽっぽー運営は法令上認められる範囲で責任を負いません。":"ภายในขอบเขตที่กฎหมายอนุญาต ทีมงาน Poppoo ไม่รับผิดชอบต่อความเสียหายของผู้ใช้ที่เกี่ยวข้องกับการใช้เว็บไซต์หรือลิงก์ภายนอก","本ポリシーの改定":"การแก้ไขนโยบายนี้","本サイトの運営状況や関連する法令・サービス内容の変更等に応じて、本ポリシーを改定する場合があります。改定した内容は本ページに掲載します。":"นโยบายนี้อาจแก้ไขตามสถานการณ์การดำเนินเว็บไซต์ การเปลี่ยนแปลงกฎหมายหรือบริการที่เกี่ยวข้อง โดยจะเผยแพร่ฉบับแก้ไขในหน้านี้","制定日：2026年11月23日":"ประกาศใช้: 23 พฤศจิกายน 2026","改定日：2026年11月27日":"แก้ไข: 27 พฤศจิกายน 2026","お問い合わせページへ":"ไปยังหน้าติดต่อ"}});
Object.assign(PUBLIC_OTHER_TEXT,{"id":{"ポリシー目次":"Daftar isi kebijakan","それぞれの個性と活動をご紹介します。":"Kenali keunikan dan kegiatan setiap anggota.","気になるメンバーを登録すると、配信予定や記念日をまとめて確認できます。":"Tambahkan anggota favorit untuk melihat jadwal dan hari istimewa mereka di satu tempat.","♡ お気に入り一覧":"♡ Favorit saya","キーワード検索":"Pencarian kata kunci","絞り込み・並べ替え":"Filter dan pengurutan","期生":"Generasi","すべての期生":"Semua generasi","役職":"Jabatan","すべての役職":"Semua jabatan","活動状況":"Status kegiatan","すべての活動状況":"Semua status","活動ジャンル":"Genre kegiatan","すべてのジャンル":"Semua genre","表示順":"Urutkan berdasarkan","登録順":"Urutan pendaftaran","名前順":"Nama","期生順":"Generasi","加入日が新しい順":"Tanggal bergabung terbaru","条件をクリア":"Hapus filter","カード":"Kartu","リスト":"Daftar","参加メンバー情報を読み込み中...":"Memuat anggota...","記念日カレンダー":"Kalender hari istimewa","メンバーの活動実績":"Pencapaian anggota","※本人の掲載許可を得た公開プロフィールのみ表示しています。":"Hanya profil publik yang diizinkan anggota bersangkutan yang ditampilkan.","名前・趣味・活動ジャンルなど":"Nama, hobi, genre, dan lainnya","表示形式":"Mode tampilan","適用中の絞り込み条件":"Filter aktif","メンバー関連情報":"Informasi anggota","プロフィールを読み込み中...":"Memuat profil...","コミュニティからのお知らせや参加メンバーの活動情報をお届けします。":"Berita komunitas dan informasi kegiatan anggota.","キーワード":"Kata kunci","関連メンバー":"Anggota terkait","すべてのお知らせ":"Semua pengumuman","カテゴリー":"Kategori","すべてのカテゴリー":"Semua kategori","掲載年":"Tahun publikasi","すべての年":"Semua tahun","新しい順":"Terbaru dahulu","古い順":"Terlama dahulu","お知らせを読み込み中...":"Memuat pengumuman...","さらに表示":"Tampilkan lebih banyak","お知らせを検索":"Cari pengumuman","記事を読み込み中...":"Memuat artikel...","参加メンバーの配信予定を一覧でご案内します。":"Lihat daftar jadwal siaran anggota.","今後すべて":"Semua jadwal mendatang","本日":"Hari ini","今日":"Hari ini","明日":"Besok","7日間":"7 hari","メンバー・配信形式などで絞り込む":"Filter berdasarkan anggota, format siaran, dan lainnya","すべてのメンバー":"Semua anggota","日付":"Tanggal","すべての日付":"Semua tanggal","配信形式":"Format siaran","すべての形式":"Semua format","ソロ配信":"Siaran solo","コラボ配信":"Kolaborasi","配信媒体":"Platform siaran","すべての媒体":"Semua platform","本日以降の予定を掲載しています。変更・休止や配信中かどうかは各配信先でご確認ください。":"Jadwal mulai hari ini ditampilkan. Periksa kanal siaran masing-masing untuk perubahan, pembatalan, atau status siaran langsung.","配信予定を読み込み中...":"Memuat jadwal...","※時刻は日本時間（JST）を基準に掲載します。":"Semua waktu menggunakan Waktu Standar Jepang (JST).","表示期間":"Rentang tanggal","今後7日間の日付別配信予定":"Jadwal siaran tujuh hari ke depan","配信タイトルなど":"Judul siaran dan lainnya","配信予定一覧":"Daftar jadwal siaran","一人ひとりの大切な日を、みんなでお祝いしよう。":"Mari rayakan hari istimewa setiap anggota bersama-sama.","すべて":"Semua","記念日の種類":"Jenis hari istimewa","誕生日":"Ulang tahun","デビュー周年":"Peringatan debut","加入周年":"Peringatan bergabung","その他の記念日":"Hari istimewa lainnya","設立記念日":"Hari jadi komunitas","記念日を読み込み中...":"Memuat hari istimewa...","以下の記念日一覧とカレンダーに適用します。":"Berlaku untuk daftar hari istimewa dan kalender di bawah ini.","これからの記念日":"Hari istimewa mendatang","直近3日分の記念日を日付ごとに紹介します。":"Tiga tanggal terdekat yang memiliki hari istimewa, dikelompokkan berdasarkan tanggal.","月別カレンダー":"Kalender bulanan","今月":"Bulan ini","デビュー":"Debut","加入":"Bergabung","その他":"Lainnya","設立":"Pendirian","選択月の記念日":"Hari istimewa bulan terpilih","日付は日本時間です。公開プロフィールとコミュニティ情報をもとに表示します。2月29日の記念日は、うるう年は2月29日、平年は3月1日に表示します。":"Tanggal menggunakan waktu Jepang dan berdasarkan profil publik serta informasi komunitas. Hari istimewa 29 Februari ditampilkan pada 29 Februari di tahun kabisat dan 1 Maret di tahun biasa.","前月":"Bulan sebelumnya","翌月":"Bulan berikutnya","それぞれの「好き」から生まれた、活動の歩み。":"Jejak kegiatan yang berawal dari hal yang disukai masing-masing kreator.","メンバー個人の活動実績を紹介しています。":"Kenali pencapaian masing-masing anggota.","年":"Tahun","活動実績を読み込み中...":"Memuat pencapaian...","活動実績を表示するにはJavaScriptを有効にしてください。":"Aktifkan JavaScript untuk melihat pencapaian.","活動名・メンバー名など":"Nama kegiatan, nama anggota, dan lainnya","お気に入りメンバー":"Anggota favorit","気になるメンバーの活動を、まとめてチェック。":"Ikuti kegiatan kreator favoritmu di satu tempat.","お気に入りはこのブラウザー内に保存されます。ログイン不要・端末間の同期はありません。":"Favorit disimpan di peramban ini. Tidak perlu masuk akun dan tidak ada sinkronisasi antarperangkat.","今後の配信予定":"Jadwal siaran mendatang","全体の配信予定 →":"Semua jadwal siaran →","カレンダー →":"Kalender →","関連するお知らせ":"Pengumuman terkait","お知らせ一覧 →":"Semua pengumuman →","お気に入り機能を使うにはJavaScriptを有効にしてください。":"Aktifkan JavaScript untuk menggunakan favorit.","サイト内検索":"Pencarian situs","メンバーや活動情報、お知らせなどをまとめて探せます。":"Temukan anggota, kegiatan, pengumuman, dan lainnya di satu tempat.","検索":"Cari","複数のキーワードをスペースで区切って検索できます。":"Pisahkan beberapa kata kunci dengan spasi.","ニュース":"Berita","記念日":"Hari istimewa","活動実績":"Pencapaian","基本情報":"Informasi dasar","検索データを読み込み中...":"Memuat data pencarian...","サイト内検索にはJavaScriptが必要です。各ページの一覧から情報をご確認ください。":"Pencarian situs memerlukan JavaScript. Telusuri daftar di setiap halaman untuk menemukan informasi.","メンバー名・配信タイトル・誕生日など":"Nama anggota, judul siaran, ulang tahun, dan lainnya","検索対象":"Kategori pencarian","ページが見つかりません":"Halaman tidak ditemukan","アクセスしようとしたページは、移動または削除されたか、URLが間違っている可能性があります。":"Halaman yang diminta mungkin telah dipindahkan atau dihapus, atau URL tidak tepat.","お手数ですが、URLをご確認いただくか、トップページから目的のページをお探しください。":"Silakan periksa URL atau gunakan beranda untuk menemukan halaman yang diinginkan.","トップページへ戻る":"Kembali ke beranda","参加メンバーを見る":"Kenali anggota","/ ぽっぽーについて":"/ Tentang Poppoo","/ 参加案内":"/ Panduan bergabung","/ お問い合わせ":"/ Kontak","/ プライバシー・サイトポリシー":"/ Privasi dan kebijakan situs","/ メンバー":"/ Anggota","/ お知らせ":"/ Pengumuman","/ 配信予定":"/ Jadwal siaran","/ 記念日カレンダー":"/ Kalender hari istimewa","/ メンバーの活動実績":"/ Pencapaian anggota","/ お気に入り":"/ Favorit","/ サイト内検索":"/ Pencarian situs","カレンダーで見る":"Lihat di kalender","2月29日の記念日（平年は3月1日）":"Hari istimewa 29 Februari (1 Maret pada tahun biasa)","一部の記念日情報を取得できませんでした。":"Sebagian informasi hari istimewa tidak dapat dimuat.","掲載中の記念日はありません。":"Belum ada hari istimewa yang tercantum.","対象の記念日はありません。":"Tidak ada hari istimewa yang sesuai.","選択した月の記念日はありません。":"Tidak ada hari istimewa pada bulan terpilih.","記念日を取得できませんでした。ページを再読み込みしてください。":"Hari istimewa tidak dapat dimuat. Muat ulang halaman.","活動実績を取得できませんでした。":"Pencapaian tidak dapat dimuat.","ページを再読み込みしてください。":"Muat ulang halaman.","現在、掲載中の活動実績はありません。":"Belum ada pencapaian yang tercantum.","条件に一致する活動実績はありません。":"Tidak ada pencapaian yang sesuai dengan filter.","日付未登録":"Tanggal belum terdaftar","日付未登録・その他":"Tanpa tanggal / Lainnya","活動実績の表示に失敗しました。ページを再読み込みしてください。":"Pencapaian tidak dapat ditampilkan. Muat ulang halaman.","プロフィールを見る →":"Lihat profil →","キーワードを入力するか、検索対象を選んでください。":"Masukkan kata kunci atau pilih kategori pencarian.","メンバー名、ニュース、配信タイトル、誕生日などを入力して検索してください。":"Cari dengan nama anggota, berita, judul siaran, ulang tahun, dan lainnya.","条件に一致する情報がありません。別のキーワードをお試しください。":"Tidak ada informasi yang sesuai. Coba kata kunci lain.","検索を初期化できませんでした。ページを再読み込みしてください。":"Pencarian tidak dapat dimulai. Muat ulang halaman.","日":"Min","月":"Sen","火":"Sel","水":"Rab","木":"Kam","金":"Jum","土":"Sab","REALITYで活動する配信者の交流コミュニティ":"Komunitas interaksi kreator REALITY","ぽっぽーに込めた想い":"Makna di balik nama Poppoo","個性・交流・自分のペースを大切に":"Menghargai keunikan, interaksi, dan ritme sendiri","コミュニティ概要・運営者":"Ikhtisar komunitas dan pengelola","設立・代表者・活動拠点":"Pendirian, perwakilan, dan lokasi kegiatan","募集対象・参加条件":"Sasaran pendaftaran dan persyaratan","REALITYで活動したい方へ":"Untuk calon kreator REALITY","参加費・月額費用は無料。収益は原則本人に帰属":"Tanpa biaya pendaftaran atau bulanan. Pendapatan pada prinsipnya milik kreator.","応募窓口":"Saluran pendaftaran","参加申込み・受付方法":"Proses pendaftaran dan penerimaan","他の事務所・休止・退会・交流":"Agensi lain, jeda, pengunduran diri, dan interaksi","受付窓口・ご相談内容":"Saluran kontak dan jenis pertanyaan","個人情報・著作権・利用について":"Informasi pribadi, hak cipta, dan penggunaan situs","掲載データと非表示設定の取り扱い":"Penanganan data publikasi dan pengaturan visibilitas","登録済み":"Tersimpan","記事を読む →":"Baca artikel →","配信ページを見る ↗":"Buka siaran ↗","配信先リンク未登録":"Tautan siaran belum tersedia","時間未定":"Waktu belum ditentukan","配信":"Siaran","所属事務所":"Agensi","REALITYデビュー日":"Tanggal debut REALITY","ぽっぽー加入日":"Tanggal bergabung dengan Poppoo","ファンネーム":"Nama penggemar","ファンマーク":"Simbol penggemar","配信タグ":"Tag siaran","ファンアートタグ":"Tag fan art","主な配信ジャンル":"Genre siaran utama","定期配信":"Jadwal siaran rutin","自己紹介":"Tentang saya","基本プロフィール":"Profil dasar","配信活動":"Kegiatan siaran","趣味・好きなもの":"Hobi dan hal yang disukai","ファン情報":"Informasi penggemar","アバターギャラリー":"Galeri avatar","衣装やビジュアルのバリエーションをご紹介します。":"Lihat berbagai variasi pakaian dan tampilan.","ボイスプロフィール":"Profil suara","自己紹介ボイス":"Suara perkenalan","挨拶ボイス":"Suara sapaan","文字起こしを見る":"Lihat transkrip","音声を取得できませんでした。":"Audio tidak dapat dimuat.","メンバープロフィール":"Profil anggota","イメージカラー":"Warna khas","本人のSNS・配信先":"Media sosial dan kanal siaran resmi","画像を拡大":"Perbesar gambar","閉じる":"Tutup","← 前のメンバー":"← Anggota sebelumnya","次のメンバー →":"Anggota berikutnya →","← 参加メンバー一覧へ戻る":"← Kembali ke daftar anggota","このプロフィールを共有":"Bagikan profil ini","プロフィール内の項目を見る":"Lihat bagian profil","プロフィール内メニュー":"Navigasi profil","メンバー切り替え":"Jelajahi anggota","プロフィールは準備中です":"Profil belum tersedia","お探しのプロフィールは、まだ公開されていないか、掲載を終了しています。":"Profil yang dicari belum dipublikasikan atau sudah ditarik.","参加メンバー一覧へ戻る":"Kembali ke daftar anggota","この記事を共有":"Bagikan artikel ini","← お知らせ一覧へ戻る":"← Kembali ke pengumuman","← 新しい記事":"← Artikel lebih baru","古い記事 →":"Artikel lebih lama →","同じカテゴリーのお知らせ":"Pengumuman dalam kategori yang sama","前後の記事":"Artikel sebelumnya dan berikutnya","記事が見つかりませんでした":"Artikel tidak ditemukan","記事が公開されていないか、掲載を終了している可能性があります。":"Artikel mungkin belum dipublikasikan atau sudah ditarik.","お知らせ一覧へ戻る":"Kembali ke pengumuman","メンバーを探す →":"Cari anggota →","まだお気に入りメンバーがいません。":"Belum ada anggota favorit.","メンバー一覧から登録する":"Tambahkan dari daftar anggota","予定を見る →":"Lihat jadwal →","記念日を見る →":"Lihat hari istimewa →","現在、掲載中の配信予定はありません。":"Belum ada jadwal siaran yang tercantum.","条件に一致する配信予定はありません。":"Tidak ada jadwal siaran yang sesuai.","条件に一致するお知らせはありません。":"Tidak ada pengumuman yang sesuai.","現在、掲載中のお知らせはありません。":"Belum ada pengumuman yang tercantum.","条件に一致するメンバーはいません。検索条件を変更してください。":"Tidak ada anggota yang sesuai. Coba ubah filter pencarian.","参加メンバーの紹介は準備中です。":"Profil anggota sedang dipersiapkan.","参加メンバー情報は準備中です。公開準備が整い次第、こちらでご紹介します。":"Informasi anggota sedang dipersiapkan dan akan ditampilkan setelah siap dipublikasikan.","ほかのメンバー":"Anggota lainnya","メインビジュアル":"Visual utama","通信状況をご確認のうえ、もう一度お試しください。":"Periksa koneksi dan coba lagi.","再読み込み":"Muat ulang","一覧へ戻る →":"Kembali ke daftar →","画像を取得できませんでした。":"Gambar tidak dapat dimuat.","メンバー情報を取得できませんでした。":"Informasi anggota tidak dapat dimuat.","メンバー情報を確認できません。":"Informasi anggota tidak tersedia.","ブラウザーの保存情報を読み込めませんでした。保存設定をご確認ください。":"Penyimpanan peramban tidak dapat dibaca. Periksa pengaturan penyimpanan.","お気に入り情報を確認できません。":"Informasi favorit tidak tersedia.","お気に入りのメンバーを登録すると表示されます。":"Tambahkan anggota favorit untuk melihat informasi di sini.","配信予定を取得できませんでした。":"Jadwal siaran tidak dapat dimuat.","お知らせを取得できませんでした。":"Pengumuman tidak dapat dimuat.","公開されている記念日はありません。":"Tidak ada hari istimewa publik.","現在、関連するお知らせはありません。":"Saat ini tidak ada pengumuman terkait.","参加申込みは下記の外部窓口からご確認ください。":"Silakan periksa saluran eksternal di bawah ini untuk mendaftar.","応募窓口へ":"Ke saluran pendaftaran","お問い合わせは下記の外部窓口をご利用ください。":"Gunakan saluran kontak eksternal di bawah ini.","お問い合わせ窓口へ":"Ke saluran kontak","このページをシェア":"Bagikan halaman ini","共有方法を選ぶ":"Pilih cara berbagi","URLコピー":"Salin URL","共有用URL":"URL berbagi","その他の共有":"Cara berbagi lainnya","表示されたURLをコピーしてください。":"Salin URL yang ditampilkan.","URLをコピーしました。":"URL telah disalin.","共有操作が完了しました。":"Berbagi selesai.","共有できませんでした。URLコピーをご利用ください。":"Tidak dapat berbagi. Gunakan Salin URL.","保存情報を読み込めないため変更を中止しました。ブラウザーの保存設定をご確認ください。":"Perubahan dibatalkan karena data favorit tidak dapat dibaca. Periksa pengaturan penyimpanan peramban.","ブラウザーに保存できませんでした。保存設定をご確認ください。":"Tidak dapat menyimpan ke peramban. Periksa pengaturan penyimpanan.","ジャンル":"Genre","媒体":"Platform","取得できません":"Tidak tersedia","記事":"Artikel","プロフィール":"Profil","参加メンバー情報":"Informasi anggota","登録メンバー":"Anggota tersimpan","前のメンバーを表示":"Tampilkan anggota sebelumnya","次のメンバーを表示":"Tampilkan anggota berikutnya","アバター画像を拡大":"Perbesar gambar avatar","プロフィール画像を拡大":"Perbesar gambar profil","画像プレビュー":"Pratinjau gambar","メンバー情報":"Informasi anggota","運営情報":"Informasi pengelola","サイト更新":"Pembaruan situs","REALITY配信者コミュニティ":"Komunitas kreator REALITY","「好き」を配信に。":"Wujudkan hal yang kamu sukai lewat siaran.","「個性」を輝きに。":"Biarkan keunikanmu bersinar.","ぽっぽーは、配信を楽しむ仲間が集い、それぞれの個性と活動を応援し合うコミュニティです。":"Poppoo adalah komunitas tempat para kreator yang menyukai siaran berkumpul dan saling mendukung keunikan serta kegiatan masing-masing.","メンバーを見る":"Kenali anggota","配信予定を見る":"Lihat jadwal siaran","お気に入り":"Favorit","ぽっぽーの仲間たち":"Kenali komunitas Poppoo","メンバー":"Anggota","全員を見る →":"Lihat semua anggota →","読み込み中...":"Memuat...","お知らせ":"Pengumuman","すべて見る →":"Lihat semua →","配信予定":"Jadwal siaran","一覧を見る →":"Lihat daftar →","ぽっぽーについて":"Tentang Poppoo","一人ひとりの個性と活動ペースを尊重し、情報交換や交流を通じて互いの活動を応援します。":"Kami menghargai keunikan dan ritme kegiatan setiap anggota serta saling mendukung melalui pertukaran informasi dan interaksi.","私たちについて":"Tentang kami","参加案内":"Panduan bergabung","REALITYで活動する方へ。参加条件・費用・応募窓口をご案内します。":"Untuk kreator REALITY: informasi persyaratan, biaya, dan cara mendaftar.","参加案内を見る":"Cara bergabung","ぽっぽー公式アイコン":"Ikon resmi Poppoo","参加メンバー一覧":"Daftar anggota","ホーム":"Beranda","REALITYを中心に活動する配信者コミュニティです。":"Komunitas kreator yang terutama berkegiatan di REALITY.","架空事務所 ぽっぽーは、REALITYで活動するVライバーが交流し、互いの活動を応援するコミュニティです。":"Poppoo adalah komunitas tempat streamer virtual di REALITY berinteraksi dan saling mendukung kegiatan.","「架空事務所」はコミュニティの名称です。芸能事務所として専属マネジメントを行う組織ではなく、活動の主体は一人ひとりのメンバーです。":"“Agensi fiktif” adalah bagian dari nama komunitas. Kami bukan agensi hiburan yang memberikan manajemen eksklusif; setiap anggota mengelola kegiatannya sendiri.","名前の由来":"Asal nama","「ぽっぽー」は汽車の汽笛をイメージした名前です。自分らしい活動へ踏み出すきっかけとなり、その歩みを応援し合える場所でありたいという想いを込めています。":"Nama Poppoo terinspirasi dari peluit kereta uap. Kami berharap menjadi tempat para kreator memulai kegiatan dengan cara mereka sendiri dan saling mendukung perjalanan mereka.","活動方針":"Prinsip komunitas","一人ひとりの個性と活動ペースを尊重し、互いに情報交換や交流ができる関係づくりを大切にします。":"Kami menghargai keunikan dan ritme setiap orang serta mengutamakan hubungan yang memungkinkan pertukaran informasi dan interaksi.","自分らしく活動する":"Berkarya dengan caramu sendiri","学業や仕事、生活とのバランスを大切にし、活動の内容やペースは本人が決めます。":"Anggota menentukan isi dan ritme kegiatan sendiri dengan tetap menjaga keseimbangan studi, pekerjaan, dan kehidupan sehari-hari.","仲間と交流する":"Berinteraksi dengan sesama kreator","参加メンバー全員が交流の場に参加し、情報交換や自主的なコラボを通じて互いの活動を応援します。":"Semua anggota berpartisipasi dalam ruang interaksi bersama dan saling mendukung melalui pertukaran informasi dan kolaborasi sukarela.","参加・活動の自由":"Kebebasan bergabung dan berkarya","コミュニティ主催のイベントは行わず、メンバーの自主的な活動を尊重します。活動の休止・退会は随時申請できます。":"Komunitas tidak mengadakan acara sendiri dan menghargai kegiatan mandiri anggota. Anggota dapat mengajukan jeda kegiatan atau pengunduran diri kapan saja.","参加費用・配信収益について →":"Biaya dan pendapatan siaran →","コミュニティ概要":"Ikhtisar komunitas","名称":"Nama","架空事務所 ぽっぽー":"Poppoo (架空事務所 ぽっぽー)","運営者名":"Pengelola","ぽっぽー運営":"Pengelola Poppoo","代表者":"Perwakilan","盛り上げ会長":"Ketua penggerak komunitas","設立・活動開始":"Didirikan","2026年11月25日":"25 November 2026","活動拠点":"Lokasi kegiatan","日本国内・オンライン":"Jepang / Daring","活動形態":"Bentuk komunitas","REALITYを中心とした配信者コミュニティ":"Komunitas kreator yang berfokus pada REALITY","参加メンバーを見る →":"Kenali anggota →","参加案内を見る →":"Cara bergabung →","REALITYで活動する方の参加条件・費用・応募方法をご案内します。":"Informasi persyaratan, biaya, dan cara mendaftar bagi kreator REALITY.","ぽっぽーは、配信者同士の交流を目的としたコミュニティです。参加は芸能事務所への専属所属を意味するものではありません。":"Poppoo adalah komunitas untuk interaksi antarkreator. Bergabung tidak berarti menjadi anggota eksklusif suatu agensi hiburan.","活動方針を確認する →":"Baca prinsip komunitas →","参加申込み":"Pendaftaran","応募窓口を準備中です。":"Saluran pendaftaran sedang dipersiapkan.","現在、このページから応募を送信することはできません。受付方法は決まり次第お知らせします。":"Saat ini pendaftaran tidak dapat dikirim melalui halaman ini. Cara pendaftaran akan diumumkan setelah siap.","参加条件":"Persyaratan bergabung","REALITYで配信活動を行いたい方":"Orang yang ingin melakukan siaran di REALITY","REALITYの利用条件を満たし、別途審査を受けられる方（コミュニティ独自の応募年齢制限はありません）":"Orang yang memenuhi ketentuan penggunaan REALITY dan dapat mengikuti seleksi terpisah (komunitas tidak menetapkan batas usia tambahan).","コミュニティの活動方針やルールを理解し、責任をもって活動できる方":"Orang yang memahami prinsip dan aturan komunitas serta dapat berkegiatan secara bertanggung jawab.","費用・配信収益":"Biaya dan pendapatan siaran","参加費・月額費用":"Biaya pendaftaran dan bulanan","無料":"Gratis","配信収益":"Pendapatan siaran","原則、本人に帰属":"Pada prinsipnya milik kreator sendiri","他の事務所に所属している場合は、所属事務所との契約内容に従います。":"Jika tergabung dalam agensi lain, ketentuan kontrak dengan agensi tersebut berlaku.","よくある質問":"Pertanyaan umum","他の事務所に所属していても参加できますか？":"Apakah saya boleh bergabung jika tergabung dalam agensi lain?","他の事務所に所属している方も参加できます。事前に所属事務所との契約やルールをご確認ください。":"Ya. Silakan periksa kontrak dan aturan agensi Anda terlebih dahulu.","活動を休止・退会できますか？":"Bisakah saya berhenti sementara atau keluar?","休止・退会は随時申請できます。":"Jeda kegiatan atau pengunduran diri dapat diajukan kapan saja.","メンバー同士で交流やコラボはできますか？":"Bisakah anggota berinteraksi dan berkolaborasi?","メンバー全員が参加する交流の場があり、自主的なコラボも可能です。":"Tersedia ruang interaksi untuk semua anggota, dan kolaborasi sukarela diperbolehkan.","活動方針を見る":"Prinsip komunitas","お問い合わせについて →":"Informasi kontak →","お問い合わせ":"Kontak","ぽっぽー運営へのご連絡・ご相談についてご案内します。":"Informasi mengenai cara menghubungi dan berkonsultasi dengan pengelola Poppoo.","受付窓口":"Saluran kontak","お問い合わせ窓口を準備中です。":"Saluran kontak sedang dipersiapkan.","現在、このページからお問い合わせを送信することはできません。受付方法は決まり次第お知らせします。":"Saat ini pertanyaan tidak dapat dikirim melalui halaman ini. Cara menghubungi kami akan diumumkan setelah siap.","お問い合わせ内容":"Jenis pertanyaan","コミュニティ・参加について":"Komunitas dan keanggotaan","活動方針、運営、参加条件など。":"Prinsip komunitas, pengelolaan, persyaratan bergabung, dan sebagainya.","交流・コラボについて":"Interaksi dan kolaborasi","コミュニティに関する交流やコラボのご相談。個々のメンバーへの依頼は、本人の連絡先をご確認ください。":"Pertanyaan mengenai interaksi atau kolaborasi terkait komunitas. Untuk permintaan kepada anggota tertentu, gunakan saluran kontak anggota tersebut.","公式サイトについて":"Situs resmi","掲載情報、権利に関するご連絡、表示やリンクの不具合など。":"Informasi yang diterbitkan, persoalan hak, gangguan tampilan atau tautan, dan sebagainya.","ご連絡の際のお願い":"Saat menghubungi kami","受付窓口が公開された後は、ご相談の内容を具体的にお知らせください。サイトの不具合については、対象ページのURLや発生状況をお伝えいただけると確認しやすくなります。":"Setelah saluran kontak tersedia, jelaskan pertanyaan Anda secara terperinci. Untuk gangguan situs, sertakan URL halaman dan kondisi saat masalah terjadi agar mudah diperiksa.","個人情報や非公開情報は、SNSの公開投稿など第三者が閲覧できる場所へ送らないでください。":"Jangan kirim informasi pribadi atau nonpublik melalui tempat yang dapat dilihat pihak ketiga, seperti unggahan media sosial publik.","個人の配信や活動に関するご質問は、各メンバーのプロフィールや本人のSNS・配信先をご確認ください。":"Untuk pertanyaan mengenai siaran atau kegiatan individu, periksa profil, media sosial, dan kanal siaran masing-masing anggota.","メンバー一覧 →":"Daftar anggota →","プライバシー・サイトポリシー →":"Privasi dan kebijakan situs →","プライバシー・サイトポリシー":"Privasi dan kebijakan situs","本サイトでの情報の取り扱いと利用上の基本事項をご案内します。":"Penanganan informasi dan ketentuan dasar penggunaan situs ini.","目次":"Daftar isi","基本方針":"Prinsip dasar","個人情報の取り扱い":"Informasi pribadi","掲載情報":"Informasi yang diterbitkan","アクセス情報":"Informasi akses","外部サービス・リンク":"Layanan dan tautan eksternal","著作権・掲載素材":"Hak cipta dan materi publikasi","禁止事項":"Tindakan terlarang","免責事項":"Penafian","改定について":"Perubahan kebijakan","架空事務所 ぽっぽーの運営者（以下「ぽっぽー運営」）は、公式サイト（以下「本サイト」）の運営にあたり、利用者および掲載対象者のプライバシーと権利に配慮します。本ポリシーは、本サイトにおける情報の取り扱いと利用上の基本事項を定めるものです。":"Pengelola Poppoo (selanjutnya disebut “pengelola Poppoo”) menghormati privasi dan hak pengguna serta pihak yang ditampilkan saat mengoperasikan situs resmi ini (selanjutnya disebut “situs”). Kebijakan ini menetapkan penanganan informasi dan ketentuan dasar penggunaan situs.","一般閲覧者向けの公開ページには、お問い合わせ・応募情報を直接送信するフォームを設置していません。外部受付窓口を案内する場合は、リンク先で情報の取り扱いをご確認ください。":"Halaman publik tidak menyediakan formulir pengiriman langsung untuk pertanyaan atau pendaftaran. Jika tersedia saluran eksternal, periksa kebijakan penanganan informasi pada situs tersebut.","今後、ぽっぽー運営が応募・お問い合わせ等により個人情報を取得する場合は、受付時に取得する情報、利用目的、管理方法および問い合わせ方法を案内し、必要に応じて本ポリシーを更新します。":"Jika pengelola Poppoo kelak mengumpulkan informasi pribadi melalui pendaftaran atau pertanyaan, informasi yang dikumpulkan, tujuan, pengelolaan, dan cara menghubungi akan dijelaskan saat penerimaan. Kebijakan ini akan diperbarui bila diperlukan.","公開プロフィール・掲載情報":"Profil publik dan informasi yang diterbitkan","メンバーの活動名、プロフィール、配信予定、活動実績等は、活動の紹介を目的に掲載します。外部コラボ相手の情報は、掲載許諾を確認したうえで掲載する運用とします。":"Nama kreator, profil, jadwal siaran, dan pencapaian anggota diterbitkan untuk memperkenalkan kegiatan mereka. Informasi mitra kolaborasi eksternal diterbitkan setelah izin dipastikan.","本サイトは公開リポジトリを利用しているため、登録された公開用データはページ上で非表示にしても閲覧される可能性があります。非表示設定は機密情報の保護を目的とするものではありません。":"Situs menggunakan repositori publik. Data yang didaftarkan untuk publikasi mungkin tetap dapat diakses meskipun disembunyikan dari halaman. Pengaturan visibilitas tidak ditujukan untuk melindungi informasi rahasia.","掲載内容の訂正・削除に関するご相談は、":"Untuk permintaan koreksi atau penghapusan informasi, periksa ketersediaan layanan di ","お問い合わせページ":"halaman kontak","で受付状況をご確認ください。":".","アクセス情報について":"Informasi akses","本サイトの公開・運用に利用するホスティングサービス等において、アクセス日時、接続元情報、ブラウザ情報などがサービス提供者により記録される場合があります。":"Penyedia hosting atau layanan lain yang digunakan untuk menerbitkan dan mengoperasikan situs dapat mencatat waktu akses, sumber koneksi, dan informasi peramban.","これらの情報の取得・利用・保存については、各サービス提供者の規約およびプライバシーポリシーをご確認ください。ぽっぽー運営が独自にアクセス解析ツール等を導入する場合は、その内容に応じて本ページで案内します。":"Periksa ketentuan dan kebijakan privasi masing-masing penyedia mengenai pengumpulan, penggunaan, dan penyimpanan informasi. Jika pengelola Poppoo menerapkan alat analisis akses sendiri, keterangannya akan diberikan di halaman ini.","お気に入り機能は、登録したメンバーのIDを利用者のブラウザー内のローカルストレージに保存します。この機能自体はお気に入りの登録内容を運営側のサーバーへ送信しません。登録解除またはブラウザーのサイトデータ削除により消去できます。端末間の同期は行いません。":"Fitur favorit menyimpan ID anggota yang dipilih di penyimpanan lokal peramban pengguna. Fitur ini sendiri tidak mengirimkan pilihan favorit ke server pengelola. Pilihan dapat dihapus dengan membatalkan favorit atau menghapus data situs di peramban. Tidak ada sinkronisasi antarperangkat.","外部サービス・リンクについて":"Layanan dan tautan eksternal","本サイトでは、配信プラットフォームやSNSなど、外部サービスへのリンクを掲載する場合があります。リンク先での情報の取り扱い、提供内容および利用条件については、各サービスの運営者が定める規約・プライバシーポリシーをご確認ください。":"Situs dapat memuat tautan ke layanan eksternal seperti platform siaran dan media sosial. Periksa ketentuan dan kebijakan privasi pengelola setiap layanan mengenai penanganan informasi, isi layanan, dan syarat penggunaan.","外部サービスの利用は、利用者ご自身の判断と責任でお願いいたします。":"Gunakan layanan eksternal atas pertimbangan dan tanggung jawab sendiri.","著作権・掲載素材について":"Hak cipta dan materi publikasi","本サイトに掲載する文章、画像、ロゴ、音声、その他の素材に関する権利は、ぽっぽー運営または正当な権利を有する権利者に帰属します。法令上認められる場合を除き、権利者の許可なく転載、複製、改変、再配布等を行うことを禁止します。":"Hak atas teks, gambar, logo, audio, dan materi lain di situs dimiliki pengelola Poppoo atau pemegang hak yang sah. Kecuali diizinkan oleh hukum, penerbitan ulang, penyalinan, perubahan, dan distribusi ulang tanpa izin pemegang hak dilarang.","権利上の問題や掲載内容に関する連絡窓口については、":"Untuk persoalan hak atau isi publikasi, silakan lihat ","をご確認ください。":".","本サイトの利用にあたり、次の行為を禁止します。":"Tindakan berikut dilarang dalam penggunaan situs:","法令または公序良俗に反する行為":"Tindakan yang bertentangan dengan hukum atau ketertiban dan kesusilaan umum","ぽっぽー運営または第三者の権利・利益を侵害する行為":"Pelanggaran hak atau kepentingan pengelola Poppoo maupun pihak ketiga","本サイトの運営やサーバーに過度な負荷を与える行為、または運営を妨げる行為":"Membebani situs atau server secara berlebihan atau mengganggu operasionalnya","その他、ぽっぽー運営が不適切と判断する行為":"Tindakan lain yang dinilai tidak pantas oleh pengelola Poppoo","ぽっぽー運営は、本サイトに掲載する情報について、正確性や最新性に配慮しますが、その完全性、正確性、有用性等を保証するものではありません。掲載内容は、必要に応じて予告なく変更または削除する場合があります。":"Pengelola Poppoo berupaya menjaga ketepatan dan kebaruan informasi, tetapi tidak menjamin kelengkapan, ketepatan, atau kegunaannya. Isi publikasi dapat diubah atau dihapus tanpa pemberitahuan apabila diperlukan.","本サイトまたは外部リンク先の利用に関連して利用者に生じた損害について、ぽっぽー運営は法令上認められる範囲で責任を負いません。":"Sejauh diizinkan oleh hukum, pengelola Poppoo tidak bertanggung jawab atas kerugian pengguna terkait penggunaan situs atau tautan eksternal.","本ポリシーの改定":"Perubahan kebijakan ini","本サイトの運営状況や関連する法令・サービス内容の変更等に応じて、本ポリシーを改定する場合があります。改定した内容は本ページに掲載します。":"Kebijakan ini dapat diubah sesuai keadaan operasional situs, perubahan hukum terkait, atau layanan. Perubahan akan diterbitkan di halaman ini.","制定日：2026年11月23日":"Ditetapkan: 23 November 2026","改定日：2026年11月27日":"Direvisi: 27 November 2026","お問い合わせページへ":"Ke halaman kontak","現在、お知らせはありません。":"Saat ini tidak ada pengumuman."},"th":{"ポリシー目次":"สารบัญนโยบาย","それぞれの個性と活動をご紹介します。":"รู้จักเอกลักษณ์และกิจกรรมของสมาชิกแต่ละคน","気になるメンバーを登録すると、配信予定や記念日をまとめて確認できます。":"เพิ่มสมาชิกที่ชื่นชอบเพื่อดูตารางไลฟ์และวันสำคัญได้ในที่เดียว","♡ お気に入り一覧":"♡ รายการโปรดของฉัน","キーワード検索":"ค้นหาด้วยคำสำคัญ","絞り込み・並べ替え":"ตัวกรองและการจัดเรียง","期生":"รุ่น","すべての期生":"ทุกรุ่น","役職":"บทบาท","すべての役職":"ทุกบทบาท","活動状況":"สถานะกิจกรรม","すべての活動状況":"ทุกสถานะ","活動ジャンル":"ประเภทกิจกรรม","すべてのジャンル":"ทุกประเภท","表示順":"เรียงตาม","登録順":"ลำดับการลงทะเบียน","名前順":"ชื่อ","期生順":"รุ่น","加入日が新しい順":"เข้าร่วมล่าสุด","条件をクリア":"ล้างตัวกรอง","カード":"การ์ด","リスト":"รายการ","参加メンバー情報を読み込み中...":"กำลังโหลดสมาชิก...","記念日カレンダー":"ปฏิทินวันสำคัญ","メンバーの活動実績":"ผลงานของสมาชิก","※本人の掲載許可を得た公開プロフィールのみ表示しています。":"แสดงเฉพาะโปรไฟล์สาธารณะที่สมาชิกอนุญาตให้เผยแพร่","名前・趣味・活動ジャンルなど":"ชื่อ งานอดิเรก ประเภทกิจกรรม ฯลฯ","表示形式":"รูปแบบการแสดงผล","適用中の絞り込み条件":"ตัวกรองที่ใช้อยู่","メンバー関連情報":"ข้อมูลสมาชิก","プロフィールを読み込み中...":"กำลังโหลดโปรไฟล์...","コミュニティからのお知らせや参加メンバーの活動情報をお届けします。":"ประกาศจากชุมชนและข่าวสารกิจกรรมของสมาชิก","キーワード":"คำสำคัญ","関連メンバー":"สมาชิกที่เกี่ยวข้อง","すべてのお知らせ":"ประกาศทั้งหมด","カテゴリー":"หมวดหมู่","すべてのカテゴリー":"ทุกหมวดหมู่","掲載年":"ปีที่เผยแพร่","すべての年":"ทุกปี","新しい順":"ใหม่สุดก่อน","古い順":"เก่าสุดก่อน","お知らせを読み込み中...":"กำลังโหลดประกาศ...","さらに表示":"แสดงเพิ่มเติม","お知らせを検索":"ค้นหาประกาศ","記事を読み込み中...":"กำลังโหลดบทความ...","参加メンバーの配信予定を一覧でご案内します。":"ดูรายการตารางไลฟ์ของสมาชิก","今後すべて":"ตารางที่กำลังจะมาทั้งหมด","本日":"วันนี้","今日":"วันนี้","明日":"พรุ่งนี้","7日間":"7 วัน","メンバー・配信形式などで絞り込む":"กรองตามสมาชิก รูปแบบไลฟ์ และอื่น ๆ","すべてのメンバー":"สมาชิกทั้งหมด","日付":"วันที่","すべての日付":"ทุกวันที่","配信形式":"รูปแบบไลฟ์","すべての形式":"ทุกรูปแบบ","ソロ配信":"ไลฟ์เดี่ยว","コラボ配信":"ไลฟ์ร่วมกัน","配信媒体":"แพลตฟอร์มไลฟ์","すべての媒体":"ทุกแพลตฟอร์ม","本日以降の予定を掲載しています。変更・休止や配信中かどうかは各配信先でご確認ください。":"แสดงตารางตั้งแต่วันนี้ โปรดตรวจสอบการเปลี่ยนแปลง การยกเลิก หรือสถานะไลฟ์จากช่องไลฟ์แต่ละแห่ง","配信予定を読み込み中...":"กำลังโหลดตารางไลฟ์...","※時刻は日本時間（JST）を基準に掲載します。":"เวลาทั้งหมดอ้างอิงเวลามาตรฐานญี่ปุ่น (JST)","表示期間":"ช่วงวันที่","今後7日間の日付別配信予定":"ตารางไลฟ์รายวันใน 7 วันข้างหน้า","配信タイトルなど":"ชื่อไลฟ์ ฯลฯ","配信予定一覧":"รายการตารางไลฟ์","一人ひとりの大切な日を、みんなでお祝いしよう。":"มาร่วมฉลองวันสำคัญของสมาชิกแต่ละคนกัน","すべて":"ทั้งหมด","記念日の種類":"ประเภทวันสำคัญ","誕生日":"วันเกิด","デビュー周年":"วันครบรอบเดบิวต์","加入周年":"วันครบรอบเข้าร่วม","その他の記念日":"วันสำคัญอื่น ๆ","設立記念日":"วันครบรอบก่อตั้ง","記念日を読み込み中...":"กำลังโหลดวันสำคัญ...","以下の記念日一覧とカレンダーに適用します。":"ใช้กับรายการวันสำคัญและปฏิทินด้านล่าง","これからの記念日":"วันสำคัญที่กำลังจะมาถึง","直近3日分の記念日を日付ごとに紹介します。":"แสดงสามวันที่ใกล้ที่สุดที่มีวันสำคัญ โดยจัดกลุ่มตามวันที่","月別カレンダー":"ปฏิทินรายเดือน","今月":"เดือนนี้","デビュー":"เดบิวต์","加入":"เข้าร่วม","その他":"อื่น ๆ","設立":"ก่อตั้ง","選択月の記念日":"วันสำคัญในเดือนที่เลือก","日付は日本時間です。公開プロフィールとコミュニティ情報をもとに表示します。2月29日の記念日は、うるう年は2月29日、平年は3月1日に表示します。":"วันที่อ้างอิงเวลาญี่ปุ่นและข้อมูลโปรไฟล์สาธารณะกับชุมชน วันสำคัญวันที่ 29 กุมภาพันธ์จะแสดงวันที่ 29 กุมภาพันธ์ในปีอธิกสุรทิน และวันที่ 1 มีนาคมในปีปกติ","前月":"เดือนก่อน","翌月":"เดือนถัดไป","それぞれの「好き」から生まれた、活動の歩み。":"เส้นทางกิจกรรมที่เกิดจากสิ่งที่แต่ละคนรัก","メンバー個人の活動実績を紹介しています。":"ทำความรู้จักผลงานของสมาชิกแต่ละคน","年":"ปี","活動実績を読み込み中...":"กำลังโหลดผลงาน...","活動実績を表示するにはJavaScriptを有効にしてください。":"โปรดเปิดใช้งาน JavaScript เพื่อดูผลงาน","活動名・メンバー名など":"ชื่อกิจกรรม ชื่อสมาชิก ฯลฯ","お気に入りメンバー":"สมาชิกโปรด","気になるメンバーの活動を、まとめてチェック。":"ติดตามกิจกรรมครีเอเตอร์ที่ชื่นชอบได้ในที่เดียว","お気に入りはこのブラウザー内に保存されます。ログイン不要・端末間の同期はありません。":"รายการโปรดบันทึกในเบราว์เซอร์นี้ ไม่ต้องเข้าสู่ระบบและไม่มีการซิงค์ระหว่างอุปกรณ์","今後の配信予定":"ตารางไลฟ์ที่กำลังจะมาถึง","全体の配信予定 →":"ตารางไลฟ์ทั้งหมด →","カレンダー →":"ปฏิทิน →","関連するお知らせ":"ประกาศที่เกี่ยวข้อง","お知らせ一覧 →":"ประกาศทั้งหมด →","お気に入り機能を使うにはJavaScriptを有効にしてください。":"โปรดเปิดใช้งาน JavaScript เพื่อใช้รายการโปรด","サイト内検索":"ค้นหาในเว็บไซต์","メンバーや活動情報、お知らせなどをまとめて探せます。":"ค้นหาสมาชิก กิจกรรม ประกาศ และอื่น ๆ ได้ในที่เดียว","検索":"ค้นหา","複数のキーワードをスペースで区切って検索できます。":"คั่นคำสำคัญหลายคำด้วยช่องว่าง","ニュース":"ข่าวสาร","記念日":"วันสำคัญ","活動実績":"ผลงาน","基本情報":"ข้อมูลพื้นฐาน","検索データを読み込み中...":"กำลังโหลดข้อมูลค้นหา...","サイト内検索にはJavaScriptが必要です。各ページの一覧から情報をご確認ください。":"การค้นหาในเว็บไซต์ต้องใช้ JavaScript สามารถค้นข้อมูลจากรายการในแต่ละหน้าได้","メンバー名・配信タイトル・誕生日など":"ชื่อสมาชิก ชื่อไลฟ์ วันเกิด ฯลฯ","検索対象":"ขอบเขตการค้นหา","ページが見つかりません":"ไม่พบหน้าเว็บ","アクセスしようとしたページは、移動または削除されたか、URLが間違っている可能性があります。":"หน้าที่ต้องการอาจถูกย้ายหรือลบ หรือ URL อาจไม่ถูกต้อง","お手数ですが、URLをご確認いただくか、トップページから目的のページをお探しください。":"โปรดตรวจสอบ URL หรือค้นหาหน้าที่ต้องการจากหน้าแรก","トップページへ戻る":"กลับหน้าแรก","参加メンバーを見る":"รู้จักสมาชิก","/ ぽっぽーについて":"/ เกี่ยวกับ Poppoo","/ 参加案内":"/ คู่มือการเข้าร่วม","/ お問い合わせ":"/ ติดต่อเรา","/ プライバシー・サイトポリシー":"/ ความเป็นส่วนตัวและนโยบายเว็บไซต์","/ メンバー":"/ สมาชิก","/ お知らせ":"/ ประกาศ","/ 配信予定":"/ ตารางไลฟ์","/ 記念日カレンダー":"/ ปฏิทินวันสำคัญ","/ メンバーの活動実績":"/ ผลงานของสมาชิก","/ お気に入り":"/ รายการโปรด","/ サイト内検索":"/ ค้นหาในเว็บไซต์","カレンダーで見る":"ดูในปฏิทิน","2月29日の記念日（平年は3月1日）":"วันสำคัญวันที่ 29 กุมภาพันธ์ (1 มีนาคมในปีปกติ)","一部の記念日情報を取得できませんでした。":"ไม่สามารถโหลดข้อมูลวันสำคัญบางส่วนได้","掲載中の記念日はありません。":"ยังไม่มีวันสำคัญที่เผยแพร่","対象の記念日はありません。":"ไม่มีวันสำคัญที่ตรงเงื่อนไข","選択した月の記念日はありません。":"ไม่มีวันสำคัญในเดือนที่เลือก","記念日を取得できませんでした。ページを再読み込みしてください。":"ไม่สามารถโหลดวันสำคัญได้ โปรดโหลดหน้าใหม่","活動実績を取得できませんでした。":"ไม่สามารถโหลดผลงานได้","ページを再読み込みしてください。":"โปรดโหลดหน้าใหม่","現在、掲載中の活動実績はありません。":"ยังไม่มีผลงานที่เผยแพร่","条件に一致する活動実績はありません。":"ไม่มีผลงานที่ตรงกับตัวกรอง","日付未登録":"ยังไม่ได้ระบุวันที่","日付未登録・その他":"ไม่ระบุวันที่ / อื่น ๆ","活動実績の表示に失敗しました。ページを再読み込みしてください。":"ไม่สามารถแสดงผลงานได้ โปรดโหลดหน้าใหม่","プロフィールを見る →":"ดูโปรไฟล์ →","キーワードを入力するか、検索対象を選んでください。":"ป้อนคำสำคัญหรือเลือกขอบเขตการค้นหา","メンバー名、ニュース、配信タイトル、誕生日などを入力して検索してください。":"ค้นหาด้วยชื่อสมาชิก ข่าวสาร ชื่อไลฟ์ วันเกิด ฯลฯ","条件に一致する情報がありません。別のキーワードをお試しください。":"ไม่พบข้อมูลที่ตรงเงื่อนไข โปรดลองคำสำคัญอื่น","検索を初期化できませんでした。ページを再読み込みしてください。":"ไม่สามารถเริ่มการค้นหาได้ โปรดโหลดหน้าใหม่","日":"อา.","月":"จ.","火":"อ.","水":"พ.","木":"พฤ.","金":"ศ.","土":"ส.","REALITYで活動する配信者の交流コミュニティ":"ชุมชนพบปะครีเอเตอร์ REALITY","ぽっぽーに込めた想い":"ความหมายเบื้องหลังชื่อ Poppoo","個性・交流・自分のペースを大切に":"ให้ความสำคัญกับเอกลักษณ์ การพบปะ และจังหวะของตัวเอง","コミュニティ概要・運営者":"ภาพรวมชุมชนและทีมงาน","設立・代表者・活動拠点":"วันก่อตั้ง ตัวแทน และพื้นที่กิจกรรม","募集対象・参加条件":"กลุ่มเป้าหมายและเงื่อนไขเข้าร่วม","REALITYで活動したい方へ":"สำหรับผู้ที่ต้องการทำกิจกรรมบน REALITY","参加費・月額費用は無料。収益は原則本人に帰属":"ไม่มีค่าแรกเข้าหรือรายเดือน รายได้โดยหลักเป็นของครีเอเตอร์","応募窓口":"ช่องทางสมัคร","参加申込み・受付方法":"วิธีสมัครและการรับสมัคร","他の事務所・休止・退会・交流":"เอเจนซีอื่น การพักกิจกรรม การถอนตัว และการพบปะ","受付窓口・ご相談内容":"ช่องทางติดต่อและเรื่องที่สอบถาม","個人情報・著作権・利用について":"ข้อมูลส่วนบุคคล ลิขสิทธิ์ และการใช้งานเว็บไซต์","掲載データと非表示設定の取り扱い":"การจัดการข้อมูลเผยแพร่และการตั้งค่าการแสดงผล","登録済み":"บันทึกแล้ว","記事を読む →":"อ่านบทความ →","配信ページを見る ↗":"ไปยังหน้าไลฟ์ ↗","配信先リンク未登録":"ยังไม่ได้ระบุลิงก์ไลฟ์","時間未定":"ยังไม่กำหนดเวลา","配信":"ไลฟ์","所属事務所":"เอเจนซีที่สังกัด","REALITYデビュー日":"วันที่เดบิวต์ REALITY","ぽっぽー加入日":"วันที่เข้าร่วม Poppoo","ファンネーム":"ชื่อแฟนคลับ","ファンマーク":"สัญลักษณ์แฟนคลับ","配信タグ":"แฮชแท็กไลฟ์","ファンアートタグ":"แฮชแท็กแฟนอาร์ต","主な配信ジャンル":"ประเภทไลฟ์หลัก","定期配信":"ตารางไลฟ์ประจำ","自己紹介":"แนะนำตัว","基本プロフィール":"โปรไฟล์พื้นฐาน","配信活動":"กิจกรรมไลฟ์","趣味・好きなもの":"งานอดิเรกและสิ่งที่ชอบ","ファン情報":"ข้อมูลแฟนคลับ","アバターギャラリー":"แกลเลอรีอวาตาร์","衣装やビジュアルのバリエーションをご紹介します。":"ชมชุดและรูปลักษณ์ที่หลากหลาย","ボイスプロフィール":"โปรไฟล์เสียง","自己紹介ボイス":"เสียงแนะนำตัว","挨拶ボイス":"เสียงทักทาย","文字起こしを見る":"ดูข้อความถอดเสียง","音声を取得できませんでした。":"ไม่สามารถโหลดเสียงได้","メンバープロフィール":"โปรไฟล์สมาชิก","イメージカラー":"สีประจำตัว","本人のSNS・配信先":"โซเชียลมีเดียและช่องไลฟ์ทางการ","画像を拡大":"ขยายรูปภาพ","閉じる":"ปิด","← 前のメンバー":"← สมาชิกก่อนหน้า","次のメンバー →":"สมาชิกถัดไป →","← 参加メンバー一覧へ戻る":"← กลับรายชื่อสมาชิก","このプロフィールを共有":"แชร์โปรไฟล์นี้","プロフィール内の項目を見る":"ดูหัวข้อในโปรไฟล์","プロフィール内メニュー":"เมนูโปรไฟล์","メンバー切り替え":"เลือกสมาชิก","プロフィールは準備中です":"โปรไฟล์ยังไม่พร้อม","お探しのプロフィールは、まだ公開されていないか、掲載を終了しています。":"โปรไฟล์ที่ต้องการยังไม่เผยแพร่หรือยุติการเผยแพร่แล้ว","参加メンバー一覧へ戻る":"กลับรายชื่อสมาชิก","この記事を共有":"แชร์บทความนี้","← お知らせ一覧へ戻る":"← กลับรายการประกาศ","← 新しい記事":"← บทความใหม่กว่า","古い記事 →":"บทความเก่ากว่า →","同じカテゴリーのお知らせ":"ประกาศในหมวดหมู่เดียวกัน","前後の記事":"บทความก่อนหน้าและถัดไป","記事が見つかりませんでした":"ไม่พบบทความ","記事が公開されていないか、掲載を終了している可能性があります。":"บทความอาจยังไม่เผยแพร่หรือยุติการเผยแพร่แล้ว","お知らせ一覧へ戻る":"กลับรายการประกาศ","メンバーを探す →":"ค้นหาสมาชิก →","まだお気に入りメンバーがいません。":"ยังไม่มีสมาชิกโปรด","メンバー一覧から登録する":"เพิ่มจากรายชื่อสมาชิก","予定を見る →":"ดูตาราง →","記念日を見る →":"ดูวันสำคัญ →","現在、掲載中の配信予定はありません。":"ยังไม่มีตารางไลฟ์ที่เผยแพร่","条件に一致する配信予定はありません。":"ไม่มีตารางไลฟ์ที่ตรงเงื่อนไข","条件に一致するお知らせはありません。":"ไม่มีประกาศที่ตรงเงื่อนไข","現在、掲載中のお知らせはありません。":"ยังไม่มีประกาศที่เผยแพร่","条件に一致するメンバーはいません。検索条件を変更してください。":"ไม่พบสมาชิกที่ตรงเงื่อนไข โปรดปรับตัวกรอง","参加メンバーの紹介は準備中です。":"กำลังเตรียมโปรไฟล์สมาชิก","参加メンバー情報は準備中です。公開準備が整い次第、こちらでご紹介します。":"กำลังเตรียมข้อมูลสมาชิก จะแสดงเมื่อพร้อมเผยแพร่","ほかのメンバー":"สมาชิกคนอื่น ๆ","メインビジュアル":"ภาพหลัก","通信状況をご確認のうえ、もう一度お試しください。":"โปรดตรวจสอบการเชื่อมต่อและลองอีกครั้ง","再読み込み":"โหลดใหม่","一覧へ戻る →":"กลับรายการ →","画像を取得できませんでした。":"ไม่สามารถโหลดรูปภาพได้","メンバー情報を取得できませんでした。":"ไม่สามารถโหลดข้อมูลสมาชิกได้","メンバー情報を確認できません。":"ไม่มีข้อมูลสมาชิก","ブラウザーの保存情報を読み込めませんでした。保存設定をご確認ください。":"ไม่สามารถอ่านข้อมูลที่บันทึกในเบราว์เซอร์ได้ โปรดตรวจสอบการตั้งค่าพื้นที่จัดเก็บ","お気に入り情報を確認できません。":"ไม่สามารถตรวจสอบรายการโปรดได้","お気に入りのメンバーを登録すると表示されます。":"เพิ่มสมาชิกโปรดเพื่อดูข้อมูลที่นี่","配信予定を取得できませんでした。":"ไม่สามารถโหลดตารางไลฟ์ได้","お知らせを取得できませんでした。":"ไม่สามารถโหลดประกาศได้","公開されている記念日はありません。":"ไม่มีวันสำคัญที่เปิดเผย","現在、関連するお知らせはありません。":"ขณะนี้ไม่มีประกาศที่เกี่ยวข้อง","参加申込みは下記の外部窓口からご確認ください。":"โปรดตรวจสอบช่องทางภายนอกด้านล่างเพื่อสมัคร","応募窓口へ":"ไปยังช่องทางสมัคร","お問い合わせは下記の外部窓口をご利用ください。":"โปรดใช้ช่องทางติดต่อภายนอกด้านล่าง","お問い合わせ窓口へ":"ไปยังช่องทางติดต่อ","このページをシェア":"แชร์หน้านี้","共有方法を選ぶ":"เลือกวิธีแชร์","URLコピー":"คัดลอก URL","共有用URL":"URL สำหรับแชร์","その他の共有":"วิธีแชร์อื่น ๆ","表示されたURLをコピーしてください。":"โปรดคัดลอก URL ที่แสดง","URLをコピーしました。":"คัดลอก URL แล้ว","共有操作が完了しました。":"แชร์เรียบร้อยแล้ว","共有できませんでした。URLコピーをご利用ください。":"ไม่สามารถแชร์ได้ โปรดใช้การคัดลอก URL","保存情報を読み込めないため変更を中止しました。ブラウザーの保存設定をご確認ください。":"ยกเลิกการเปลี่ยนแปลงเนื่องจากอ่านรายการโปรดไม่ได้ โปรดตรวจสอบการตั้งค่าพื้นที่จัดเก็บของเบราว์เซอร์","ブラウザーに保存できませんでした。保存設定をご確認ください。":"ไม่สามารถบันทึกในเบราว์เซอร์ได้ โปรดตรวจสอบการตั้งค่าพื้นที่จัดเก็บ","ジャンル":"ประเภท","媒体":"แพลตฟอร์ม","取得できません":"ไม่พร้อมใช้งาน","記事":"บทความ","プロフィール":"โปรไฟล์","参加メンバー情報":"ข้อมูลสมาชิก","登録メンバー":"สมาชิกที่บันทึกไว้","前のメンバーを表示":"แสดงสมาชิกก่อนหน้า","次のメンバーを表示":"แสดงสมาชิกถัดไป","アバター画像を拡大":"ขยายรูปอวาตาร์","プロフィール画像を拡大":"ขยายรูปโปรไฟล์","画像プレビュー":"ดูตัวอย่างรูปภาพ","メンバー情報":"ข่าวสารสมาชิก","運営情報":"ข่าวสารทีมงาน","サイト更新":"อัปเดตเว็บไซต์","REALITY配信者コミュニティ":"ชุมชนครีเอเตอร์ REALITY","「好き」を配信に。":"เปลี่ยนสิ่งที่รักเป็นการไลฟ์","「個性」を輝きに。":"เปล่งประกายในแบบของคุณ","ぽっぽーは、配信を楽しむ仲間が集い、それぞれの個性と活動を応援し合うコミュニティです。":"Poppoo คือชุมชนที่รวมผู้รักการไลฟ์เพื่อสนับสนุนเอกลักษณ์และกิจกรรมของกันและกัน","メンバーを見る":"รู้จักสมาชิก","配信予定を見る":"ดูตารางไลฟ์","お気に入り":"รายการโปรด","ぽっぽーの仲間たち":"เพื่อน ๆ ใน Poppoo","メンバー":"สมาชิก","全員を見る →":"ดูสมาชิกทั้งหมด →","読み込み中...":"กำลังโหลด...","お知らせ":"ประกาศ","すべて見る →":"ดูทั้งหมด →","配信予定":"ตารางไลฟ์","一覧を見る →":"ดูรายการ →","ぽっぽーについて":"เกี่ยวกับ Poppoo","一人ひとりの個性と活動ペースを尊重し、情報交換や交流を通じて互いの活動を応援します。":"เราเคารพเอกลักษณ์และจังหวะการทำกิจกรรมของแต่ละคน พร้อมสนับสนุนกันผ่านการแลกเปลี่ยนข้อมูลและการพูดคุย","私たちについて":"เกี่ยวกับเรา","参加案内":"คู่มือการเข้าร่วม","REALITYで活動する方へ。参加条件・費用・応募窓口をご案内します。":"สำหรับครีเอเตอร์ REALITY: ข้อมูลเงื่อนไข ค่าใช้จ่าย และช่องทางสมัคร","参加案内を見る":"วิธีเข้าร่วม","ぽっぽー公式アイコン":"ไอคอนทางการของ Poppoo","参加メンバー一覧":"รายชื่อสมาชิก","ホーム":"หน้าแรก","REALITYを中心に活動する配信者コミュニティです。":"ชุมชนครีเอเตอร์ที่ทำกิจกรรมบน REALITY เป็นหลัก","架空事務所 ぽっぽーは、REALITYで活動するVライバーが交流し、互いの活動を応援するコミュニティです。":"Poppoo เป็นชุมชนที่วีไลเวอร์บน REALITY พบปะและสนับสนุนกิจกรรมของกันและกัน","「架空事務所」はコミュニティの名称です。芸能事務所として専属マネジメントを行う組織ではなく、活動の主体は一人ひとりのメンバーです。":"“เอเจนซีสมมติ” เป็นชื่อของชุมชน ไม่ใช่องค์กรที่บริหารศิลปินแบบสังกัดเฉพาะ สมาชิกแต่ละคนเป็นผู้กำหนดกิจกรรมของตนเอง","名前の由来":"ที่มาของชื่อ","「ぽっぽー」は汽車の汽笛をイメージした名前です。自分らしい活動へ踏み出すきっかけとなり、その歩みを応援し合える場所でありたいという想いを込めています。":"ชื่อ Poppoo ได้แรงบันดาลใจจากเสียงหวูดรถไฟไอน้ำ สื่อถึงความหวังที่จะเป็นพื้นที่ให้ทุกคนเริ่มทำกิจกรรมในแบบของตนเองและสนับสนุนเส้นทางของกันและกัน","活動方針":"แนวทางการดำเนินงาน","一人ひとりの個性と活動ペースを尊重し、互いに情報交換や交流ができる関係づくりを大切にします。":"เราเคารพเอกลักษณ์และจังหวะของแต่ละคน ให้ความสำคัญกับความสัมพันธ์ที่เอื้อต่อการแลกเปลี่ยนข้อมูลและการพูดคุย","自分らしく活動する":"ทำกิจกรรมในแบบของตัวเอง","学業や仕事、生活とのバランスを大切にし、活動の内容やペースは本人が決めます。":"สมาชิกกำหนดเนื้อหาและจังหวะกิจกรรมด้วยตนเอง โดยให้ความสำคัญกับสมดุลการเรียน งาน และชีวิตประจำวัน","仲間と交流する":"พบปะเพื่อนครีเอเตอร์","参加メンバー全員が交流の場に参加し、情報交換や自主的なコラボを通じて互いの活動を応援します。":"สมาชิกทุกคนเข้าร่วมพื้นที่พูดคุยแลกเปลี่ยนและสนับสนุนกันผ่านการแลกเปลี่ยนข้อมูลและการร่วมงานโดยสมัครใจ","参加・活動の自由":"เสรีภาพในการเข้าร่วมและทำกิจกรรม","コミュニティ主催のイベントは行わず、メンバーの自主的な活動を尊重します。活動の休止・退会は随時申請できます。":"ชุมชนไม่จัดกิจกรรมในนามชุมชนและเคารพกิจกรรมอิสระของสมาชิก สามารถขอพักกิจกรรมหรือถอนตัวได้ทุกเมื่อ","参加費用・配信収益について →":"ค่าใช้จ่ายและรายได้จากการไลฟ์ →","コミュニティ概要":"ภาพรวมชุมชน","名称":"ชื่อ","架空事務所 ぽっぽー":"Poppoo (架空事務所 ぽっぽー)","運営者名":"ผู้ดำเนินงาน","ぽっぽー運営":"ทีมงาน Poppoo","代表者":"ตัวแทน","盛り上げ会長":"ประธานฝ่ายสร้างสีสันชุมชน","設立・活動開始":"วันก่อตั้ง","2026年11月25日":"25 พฤศจิกายน 2026","活動拠点":"พื้นที่ทำกิจกรรม","日本国内・オンライン":"ญี่ปุ่น / ออนไลน์","活動形態":"รูปแบบชุมชน","REALITYを中心とした配信者コミュニティ":"ชุมชนครีเอเตอร์ที่เน้น REALITY","参加メンバーを見る →":"รู้จักสมาชิก →","参加案内を見る →":"วิธีเข้าร่วม →","REALITYで活動する方の参加条件・費用・応募方法をご案内します。":"ข้อมูลเงื่อนไข ค่าใช้จ่าย และวิธีสมัครสำหรับครีเอเตอร์ REALITY","ぽっぽーは、配信者同士の交流を目的としたコミュニティです。参加は芸能事務所への専属所属を意味するものではありません。":"Poppoo เป็นชุมชนเพื่อการพบปะระหว่างครีเอเตอร์ การเข้าร่วมไม่ได้หมายถึงการเข้าสังกัดเอเจนซีบันเทิงแบบเฉพาะ","活動方針を確認する →":"อ่านแนวทางชุมชน →","参加申込み":"การสมัคร","応募窓口を準備中です。":"กำลังเตรียมช่องทางสมัคร","現在、このページから応募を送信することはできません。受付方法は決まり次第お知らせします。":"ขณะนี้ยังส่งใบสมัครผ่านหน้านี้ไม่ได้ จะแจ้งวิธีสมัครเมื่อพร้อม","参加条件":"เงื่อนไขการเข้าร่วม","REALITYで配信活動を行いたい方":"ผู้ที่ต้องการไลฟ์บน REALITY","REALITYの利用条件を満たし、別途審査を受けられる方（コミュニティ独自の応募年齢制限はありません）":"ผู้ที่มีคุณสมบัติตามข้อกำหนดของ REALITY และสามารถเข้ารับการพิจารณาแยกต่างหาก (ชุมชนไม่กำหนดอายุขั้นต่ำเพิ่มเติม)","コミュニティの活動方針やルールを理解し、責任をもって活動できる方":"ผู้ที่เข้าใจแนวทางและกฎของชุมชน และทำกิจกรรมอย่างรับผิดชอบได้","費用・配信収益":"ค่าใช้จ่ายและรายได้จากการไลฟ์","参加費・月額費用":"ค่าแรกเข้าและค่ารายเดือน","無料":"ฟรี","配信収益":"รายได้จากการไลฟ์","原則、本人に帰属":"โดยหลักเป็นของครีเอเตอร์เอง","他の事務所に所属している場合は、所属事務所との契約内容に従います。":"หากสังกัดเอเจนซีอื่น ให้เป็นไปตามสัญญากับเอเจนซีที่สังกัด","よくある質問":"คำถามที่พบบ่อย","他の事務所に所属していても参加できますか？":"เข้าร่วมได้ไหมหากสังกัดเอเจนซีอื่น?","他の事務所に所属している方も参加できます。事前に所属事務所との契約やルールをご確認ください。":"ได้ โปรดตรวจสอบสัญญาและกฎของเอเจนซีที่สังกัดก่อน","活動を休止・退会できますか？":"ขอพักกิจกรรมหรือถอนตัวได้ไหม?","休止・退会は随時申請できます。":"สามารถขอพักกิจกรรมหรือถอนตัวได้ทุกเมื่อ","メンバー同士で交流やコラボはできますか？":"สมาชิกพูดคุยและร่วมงานกันได้ไหม?","メンバー全員が参加する交流の場があり、自主的なコラボも可能です。":"มีพื้นที่พูดคุยแลกเปลี่ยนสำหรับสมาชิกทุกคน และสามารถร่วมงานกันโดยสมัครใจได้","活動方針を見る":"แนวทางชุมชน","お問い合わせについて →":"ข้อมูลการติดต่อ →","お問い合わせ":"ติดต่อเรา","ぽっぽー運営へのご連絡・ご相談についてご案内します。":"ข้อมูลการติดต่อและปรึกษาทีมงาน Poppoo","受付窓口":"ช่องทางติดต่อ","お問い合わせ窓口を準備中です。":"กำลังเตรียมช่องทางติดต่อ","現在、このページからお問い合わせを送信することはできません。受付方法は決まり次第お知らせします。":"ขณะนี้ยังส่งคำถามผ่านหน้านี้ไม่ได้ จะแจ้งช่องทางติดต่อเมื่อพร้อม","お問い合わせ内容":"ประเภทเรื่องที่ติดต่อ","コミュニティ・参加について":"ชุมชนและการเข้าร่วม","活動方針、運営、参加条件など。":"แนวทางชุมชน การดำเนินงาน เงื่อนไขเข้าร่วม และอื่น ๆ","交流・コラボについて":"การพบปะและร่วมงาน","コミュニティに関する交流やコラボのご相談。個々のメンバーへの依頼は、本人の連絡先をご確認ください。":"สอบถามเรื่องการพบปะหรือร่วมงานกับชุมชน หากต้องการติดต่อสมาชิกเป็นรายบุคคล โปรดใช้ช่องทางติดต่อของสมาชิกนั้น","公式サイトについて":"เว็บไซต์ทางการ","掲載情報、権利に関するご連絡、表示やリンクの不具合など。":"ข้อมูลที่เผยแพร่ เรื่องสิทธิ ปัญหาการแสดงผลหรือลิงก์ และอื่น ๆ","ご連絡の際のお願い":"ข้อควรทราบเมื่อติดต่อ","受付窓口が公開された後は、ご相談の内容を具体的にお知らせください。サイトの不具合については、対象ページのURLや発生状況をお伝えいただけると確認しやすくなります。":"เมื่อเปิดช่องทางติดต่อแล้ว โปรดอธิบายเรื่องที่ต้องการปรึกษาอย่างละเอียด หากพบปัญหาเว็บไซต์ โปรดระบุ URL และสถานการณ์ที่เกิดปัญหาเพื่อให้ตรวจสอบได้ง่าย","個人情報や非公開情報は、SNSの公開投稿など第三者が閲覧できる場所へ送らないでください。":"อย่าส่งข้อมูลส่วนบุคคลหรือข้อมูลที่ไม่เปิดเผยผ่านพื้นที่ที่บุคคลภายนอกอ่านได้ เช่น โพสต์สาธารณะบนโซเชียลมีเดีย","個人の配信や活動に関するご質問は、各メンバーのプロフィールや本人のSNS・配信先をご確認ください。":"หากมีคำถามเกี่ยวกับการไลฟ์หรือกิจกรรมส่วนบุคคล โปรดดูโปรไฟล์ โซเชียลมีเดีย หรือช่องไลฟ์ของสมาชิกแต่ละคน","メンバー一覧 →":"รายชื่อสมาชิก →","プライバシー・サイトポリシー →":"ความเป็นส่วนตัวและนโยบายเว็บไซต์ →","プライバシー・サイトポリシー":"ความเป็นส่วนตัวและนโยบายเว็บไซต์","本サイトでの情報の取り扱いと利用上の基本事項をご案内します。":"ข้อมูลเกี่ยวกับการจัดการข้อมูลและข้อกำหนดพื้นฐานในการใช้เว็บไซต์","目次":"สารบัญ","基本方針":"หลักการพื้นฐาน","個人情報の取り扱い":"ข้อมูลส่วนบุคคล","掲載情報":"ข้อมูลที่เผยแพร่","アクセス情報":"ข้อมูลการเข้าถึง","外部サービス・リンク":"บริการและลิงก์ภายนอก","著作権・掲載素材":"ลิขสิทธิ์และสื่อที่เผยแพร่","禁止事項":"การกระทำที่ห้าม","免責事項":"ข้อจำกัดความรับผิด","改定について":"การแก้ไขนโยบาย","架空事務所 ぽっぽーの運営者（以下「ぽっぽー運営」）は、公式サイト（以下「本サイト」）の運営にあたり、利用者および掲載対象者のプライバシーと権利に配慮します。本ポリシーは、本サイトにおける情報の取り扱いと利用上の基本事項を定めるものです。":"ผู้ดำเนินงาน Poppoo (ต่อไปนี้เรียกว่า “ทีมงาน Poppoo”) เคารพความเป็นส่วนตัวและสิทธิของผู้ใช้และผู้ที่มีข้อมูลเผยแพร่ในการดำเนินเว็บไซต์ทางการนี้ (ต่อไปนี้เรียกว่า “เว็บไซต์”) นโยบายนี้กำหนดการจัดการข้อมูลและข้อกำหนดพื้นฐานในการใช้งาน","一般閲覧者向けの公開ページには、お問い合わせ・応募情報を直接送信するフォームを設置していません。外部受付窓口を案内する場合は、リンク先で情報の取り扱いをご確認ください。":"หน้าสาธารณะไม่มีแบบฟอร์มส่งคำถามหรือข้อมูลสมัครโดยตรง หากมีช่องทางภายนอก โปรดตรวจสอบการจัดการข้อมูลของเว็บไซต์ปลายทาง","今後、ぽっぽー運営が応募・お問い合わせ等により個人情報を取得する場合は、受付時に取得する情報、利用目的、管理方法および問い合わせ方法を案内し、必要に応じて本ポリシーを更新します。":"หากในอนาคตทีมงาน Poppoo เก็บข้อมูลส่วนบุคคลจากการสมัครหรือการสอบถาม จะแจ้งข้อมูลที่เก็บ วัตถุประสงค์ วิธีจัดการ และช่องทางติดต่อ ณ เวลารับข้อมูล และปรับปรุงนโยบายตามความจำเป็น","公開プロフィール・掲載情報":"โปรไฟล์สาธารณะและข้อมูลที่เผยแพร่","メンバーの活動名、プロフィール、配信予定、活動実績等は、活動の紹介を目的に掲載します。外部コラボ相手の情報は、掲載許諾を確認したうえで掲載する運用とします。":"ชื่อกิจกรรม โปรไฟล์ ตารางไลฟ์ และผลงานของสมาชิกเผยแพร่เพื่อแนะนำกิจกรรม ข้อมูลผู้ร่วมงานภายนอกจะเผยแพร่หลังตรวจสอบการอนุญาตแล้ว","本サイトは公開リポジトリを利用しているため、登録された公開用データはページ上で非表示にしても閲覧される可能性があります。非表示設定は機密情報の保護を目的とするものではありません。":"เว็บไซต์ใช้ที่เก็บโค้ดสาธารณะ ข้อมูลที่ลงทะเบียนเพื่อเผยแพร่อาจยังเข้าถึงได้แม้ซ่อนจากหน้าเว็บ การตั้งค่าการแสดงผลไม่ได้มีไว้เพื่อปกป้องข้อมูลลับ","掲載内容の訂正・削除に関するご相談は、":"สำหรับคำขอแก้ไขหรือลบข้อมูล โปรดตรวจสอบสถานะการรับเรื่องที่","お問い合わせページ":"หน้าติดต่อ","で受付状況をご確認ください。":".","アクセス情報について":"ข้อมูลการเข้าถึง","本サイトの公開・運用に利用するホスティングサービス等において、アクセス日時、接続元情報、ブラウザ情報などがサービス提供者により記録される場合があります。":"ผู้ให้บริการโฮสติ้งหรือบริการอื่นที่ใช้เผยแพร่และดำเนินเว็บไซต์อาจบันทึกเวลาเข้าถึง แหล่งการเชื่อมต่อ และข้อมูลเบราว์เซอร์","これらの情報の取得・利用・保存については、各サービス提供者の規約およびプライバシーポリシーをご確認ください。ぽっぽー運営が独自にアクセス解析ツール等を導入する場合は、その内容に応じて本ページで案内します。":"โปรดดูข้อกำหนดและนโยบายความเป็นส่วนตัวของผู้ให้บริการแต่ละรายเกี่ยวกับการเก็บ ใช้ และจัดเก็บข้อมูล หากทีมงาน Poppoo นำเครื่องมือวิเคราะห์การเข้าถึงมาใช้เอง จะแจ้งรายละเอียดในหน้านี้ตามความเหมาะสม","お気に入り機能は、登録したメンバーのIDを利用者のブラウザー内のローカルストレージに保存します。この機能自体はお気に入りの登録内容を運営側のサーバーへ送信しません。登録解除またはブラウザーのサイトデータ削除により消去できます。端末間の同期は行いません。":"รายการโปรดจะเก็บ ID สมาชิกที่เลือกไว้ในพื้นที่จัดเก็บภายในเบราว์เซอร์ของผู้ใช้ ฟังก์ชันนี้ไม่ส่งรายการที่เลือกไปยังเซิร์ฟเวอร์ทีมงาน สามารถลบได้โดยยกเลิกรายการโปรดหรือล้างข้อมูลเว็บไซต์ในเบราว์เซอร์ ไม่มีการซิงค์ระหว่างอุปกรณ์","外部サービス・リンクについて":"บริการและลิงก์ภายนอก","本サイトでは、配信プラットフォームやSNSなど、外部サービスへのリンクを掲載する場合があります。リンク先での情報の取り扱い、提供内容および利用条件については、各サービスの運営者が定める規約・プライバシーポリシーをご確認ください。":"เว็บไซต์อาจแสดงลิงก์ไปยังบริการภายนอก เช่น แพลตฟอร์มไลฟ์และโซเชียลมีเดีย โปรดดูข้อกำหนดและนโยบายความเป็นส่วนตัวของผู้ให้บริการแต่ละรายเกี่ยวกับข้อมูล เนื้อหา และเงื่อนไขการใช้งาน","外部サービスの利用は、利用者ご自身の判断と責任でお願いいたします。":"โปรดใช้บริการภายนอกตามดุลยพินิจและความรับผิดชอบของตนเอง","著作権・掲載素材について":"ลิขสิทธิ์และสื่อที่เผยแพร่","本サイトに掲載する文章、画像、ロゴ、音声、その他の素材に関する権利は、ぽっぽー運営または正当な権利を有する権利者に帰属します。法令上認められる場合を除き、権利者の許可なく転載、複製、改変、再配布等を行うことを禁止します。":"สิทธิในข้อความ รูปภาพ โลโก้ เสียง และสื่ออื่นบนเว็บไซต์เป็นของทีมงาน Poppoo หรือผู้ทรงสิทธิโดยชอบ ห้ามเผยแพร่ซ้ำ ทำสำเนา ดัดแปลง หรือแจกจ่ายซ้ำโดยไม่ได้รับอนุญาต เว้นแต่กฎหมายอนุญาต","権利上の問題や掲載内容に関する連絡窓口については、":"สำหรับเรื่องสิทธิหรือเนื้อหาที่เผยแพร่ โปรดดู","をご確認ください。":".","本サイトの利用にあたり、次の行為を禁止します。":"ห้ามกระทำการต่อไปนี้ในการใช้เว็บไซต์","法令または公序良俗に反する行為":"การกระทำที่ขัดต่อกฎหมาย ความสงบเรียบร้อย หรือศีลธรรมอันดี","ぽっぽー運営または第三者の権利・利益を侵害する行為":"การละเมิดสิทธิหรือผลประโยชน์ของทีมงาน Poppoo หรือบุคคลภายนอก","本サイトの運営やサーバーに過度な負荷を与える行為、または運営を妨げる行為":"การสร้างภาระเกินควรแก่เว็บไซต์หรือเซิร์ฟเวอร์ หรือขัดขวางการดำเนินงาน","その他、ぽっぽー運営が不適切と判断する行為":"การกระทำอื่นที่ทีมงาน Poppoo เห็นว่าไม่เหมาะสม","ぽっぽー運営は、本サイトに掲載する情報について、正確性や最新性に配慮しますが、その完全性、正確性、有用性等を保証するものではありません。掲載内容は、必要に応じて予告なく変更または削除する場合があります。":"ทีมงาน Poppoo ให้ความสำคัญกับความถูกต้องและความเป็นปัจจุบันของข้อมูล แต่ไม่รับประกันความครบถ้วน ความถูกต้อง หรือประโยชน์ใช้สอย เนื้อหาอาจเปลี่ยนแปลงหรือลบโดยไม่แจ้งล่วงหน้าตามความจำเป็น","本サイトまたは外部リンク先の利用に関連して利用者に生じた損害について、ぽっぽー運営は法令上認められる範囲で責任を負いません。":"ภายในขอบเขตที่กฎหมายอนุญาต ทีมงาน Poppoo ไม่รับผิดชอบต่อความเสียหายของผู้ใช้ที่เกี่ยวข้องกับการใช้เว็บไซต์หรือลิงก์ภายนอก","本ポリシーの改定":"การแก้ไขนโยบายนี้","本サイトの運営状況や関連する法令・サービス内容の変更等に応じて、本ポリシーを改定する場合があります。改定した内容は本ページに掲載します。":"นโยบายนี้อาจแก้ไขตามสถานการณ์การดำเนินเว็บไซต์ การเปลี่ยนแปลงกฎหมายหรือบริการที่เกี่ยวข้อง โดยจะเผยแพร่ฉบับแก้ไขในหน้านี้","制定日：2026年11月23日":"ประกาศใช้: 23 พฤศจิกายน 2026","改定日：2026年11月27日":"แก้ไข: 27 พฤศจิกายน 2026","お問い合わせページへ":"ไปยังหน้าติดต่อ","現在、お知らせはありません。":"ขณะนี้ไม่มีประกาศ"}});
Object.assign(PUBLIC_EN_TEXT,{"外部ゲスト":"External guest","次の記念日":"Next anniversary","次回":"Next occurrence","参加メンバー":"Members","リンク":"Link","カレンダー":"Calendar"});
for(const [lang,entries] of Object.entries({"ko":{"外部ゲスト":"외부 게스트","次の記念日":"다음 기념일","次回":"다음 날짜","参加メンバー":"참여 멤버","リンク":"링크","カレンダー":"달력"},"zh-Hant":{"外部ゲスト":"外部來賓","次の記念日":"下一個紀念日","次回":"下次日期","参加メンバー":"參與成員","リンク":"連結","カレンダー":"日曆"},"zh-Hans":{"外部ゲスト":"外部嘉宾","次の記念日":"下一个纪念日","次回":"下次日期","参加メンバー":"参与成员","リンク":"链接","カレンダー":"日历"},"id":{"外部ゲスト":"Tamu eksternal","次の記念日":"Hari istimewa berikutnya","次回":"Tanggal berikutnya","参加メンバー":"Anggota","リンク":"Tautan","カレンダー":"Kalender"},"th":{"外部ゲスト":"แขกรับเชิญภายนอก","次の記念日":"วันสำคัญถัดไป","次回":"ครั้งถัดไป","参加メンバー":"สมาชิก","リンク":"ลิงก์","カレンダー":"ปฏิทิน"}}))Object.assign(PUBLIC_OTHER_TEXT[lang],entries);
PUBLIC_EN_TEXT["メンバー・種類で絞り込む"]="Filter by member or type";
for(const [lang,label] of Object.entries({ko:"멤버 또는 종류로 필터링","zh-Hant":"依成員或類型篩選","zh-Hans":"按成员或类型筛选",id:"Filter menurut anggota atau jenis",th:"กรองตามสมาชิกหรือประเภท"})){
 PUBLIC_OTHER_TEXT[lang]["メンバー・種類で絞り込む"]=label;
}
function publicDateLabel(value,short=false){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return value||"";
 const date=new Date(value+"T00:00:00Z");if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return value;
 if(publicLanguage==="ja")return short?Number(value.slice(5,7))+"/"+Number(value.slice(8)):value.replaceAll("-","/");
 return new Intl.DateTimeFormat(publicLanguage,{calendar:"gregory",...(short?{}:{year:"numeric"}),month:"numeric",day:"numeric",timeZone:"UTC"}).format(date);
}
for(const [lang,entries] of Object.entries({"en":{"メンバー区分":"Member category","すべてのメンバー区分":"All member categories","運営メンバー兼所属ライバー":"Staff & affiliated streamer","所属ライバー":"Affiliated streamer"},"ko":{"メンバー区分":"멤버 구분","すべてのメンバー区分":"모든 멤버 구분","運営メンバー兼所属ライバー":"운영진 겸 소속 스트리머","所属ライバー":"소속 스트리머"},"zh-Hant":{"メンバー区分":"成員類別","すべてのメンバー区分":"所有成員類別","運営メンバー兼所属ライバー":"營運成員兼所屬直播主","所属ライバー":"所屬直播主"},"zh-Hans":{"メンバー区分":"成员类别","すべてのメンバー区分":"所有成员类别","運営メンバー兼所属ライバー":"运营成员兼所属主播","所属ライバー":"所属主播"},"id":{"メンバー区分":"Kategori anggota","すべてのメンバー区分":"Semua kategori anggota","運営メンバー兼所属ライバー":"Staf & streamer anggota","所属ライバー":"Streamer anggota"},"th":{"メンバー区分":"ประเภทสมาชิก","すべてのメンバー区分":"ทุกประเภทสมาชิก","運営メンバー兼所属ライバー":"ทีมงานและสตรีมเมอร์ในสังกัด","所属ライバー":"สตรีมเมอร์ในสังกัด"}}))Object.assign(lang==="en"?PUBLIC_EN_TEXT:PUBLIC_OTHER_TEXT[lang],entries);
for(const [lang,entries] of Object.entries({"en":{"運営設定順":"Editorial order","新メンバー":"New member","活動中":"Active","活動休止中":"On hiatus","休止中":"On hiatus","準備中":"Preparing","活動準備中":"Preparing","不定期活動":"Occasional activity"},"ko":{"運営設定順":"운영 설정 순서","新メンバー":"신규 멤버","活動中":"활동 중","活動休止中":"활동 휴식 중","休止中":"휴식 중","準備中":"준비 중","活動準備中":"활동 준비 중","不定期活動":"비정기 활동"},"zh-Hant":{"運営設定順":"營運設定順序","新メンバー":"新成員","活動中":"活動中","活動休止中":"活動暫停中","休止中":"暫停中","準備中":"準備中","活動準備中":"活動準備中","不定期活動":"不定期活動"},"zh-Hans":{"運営設定順":"运营设置顺序","新メンバー":"新成员","活動中":"活动中","活動休止中":"活动暂停中","休止中":"暂停中","準備中":"准备中","活動準備中":"活动准备中","不定期活動":"不定期活动"},"id":{"運営設定順":"Urutan pengelola","新メンバー":"Anggota baru","活動中":"Aktif","活動休止中":"Hiatus","休止中":"Hiatus","準備中":"Persiapan","活動準備中":"Persiapan aktivitas","不定期活動":"Aktivitas tidak tetap"},"th":{"運営設定順":"ลำดับที่ทีมงานกำหนด","新メンバー":"สมาชิกใหม่","活動中":"กำลังทำกิจกรรม","活動休止中":"พักกิจกรรม","休止中":"พักกิจกรรม","準備中":"กำลังเตรียมตัว","活動準備中":"กำลังเตรียมกิจกรรม","不定期活動":"ทำกิจกรรมไม่ประจำ"}}))Object.assign(lang==="en"?PUBLIC_EN_TEXT:PUBLIC_OTHER_TEXT[lang],entries);
for(const [lang,entries] of Object.entries({"en":{"表示形式":"View","一覧表示":"List","週間カレンダー":"Week","月間カレンダー":"Month","前の期間":"Previous period","次の期間":"Next period","今日へ":"Go to today","日付を選択すると配信予定を表示します。":"Select a date to see its streams.","選択日の配信予定":"Streams on selected date","選択日に該当する配信予定はありません。":"No matching streams on this date.","配信予定をカレンダーや一覧でご案内します。":"Browse upcoming streams in calendar or list view."},"ko":{"表示形式":"보기 형식","一覧表示":"목록","週間カレンダー":"주간 달력","月間カレンダー":"월간 달력","前の期間":"이전 기간","次の期間":"다음 기간","今日へ":"오늘로","日付を選択すると配信予定を表示します。":"날짜를 선택하면 방송 일정이 표시됩니다.","選択日の配信予定":"선택한 날짜의 방송 일정","選択日に該当する配信予定はありません。":"선택한 날짜에 해당하는 방송 일정이 없습니다.","配信予定をカレンダーや一覧でご案内します。":"방송 일정을 달력 또는 목록으로 안내합니다."},"zh-Hant":{"表示形式":"顯示方式","一覧表示":"列表","週間カレンダー":"週行事曆","月間カレンダー":"月行事曆","前の期間":"上一期間","次の期間":"下一期間","今日へ":"回到今天","日付を選択すると配信予定を表示します。":"選擇日期即可查看直播行程。","選択日の配信予定":"所選日期的直播行程","選択日に該当する配信予定はありません。":"所選日期沒有符合條件的直播行程。","配信予定をカレンダーや一覧でご案内します。":"以行事曆或列表查看直播行程。"},"zh-Hans":{"表示形式":"显示方式","一覧表示":"列表","週間カレンダー":"周日历","月間カレンダー":"月日历","前の期間":"上一时段","次の期間":"下一时段","今日へ":"返回今天","日付を選択すると配信予定を表示します。":"选择日期即可查看直播日程。","選択日の配信予定":"所选日期的直播日程","選択日に該当する配信予定はありません。":"所选日期没有符合条件的直播日程。","配信予定をカレンダーや一覧でご案内します。":"通过日历或列表查看直播日程。"},"id":{"表示形式":"Tampilan","一覧表示":"Daftar","週間カレンダー":"Kalender mingguan","月間カレンダー":"Kalender bulanan","前の期間":"Periode sebelumnya","次の期間":"Periode berikutnya","今日へ":"Ke hari ini","日付を選択すると配信予定を表示します。":"Pilih tanggal untuk melihat jadwal siaran.","選択日の配信予定":"Jadwal pada tanggal pilihan","選択日に該当する配信予定はありません。":"Tidak ada jadwal yang cocok pada tanggal ini.","配信予定をカレンダーや一覧でご案内します。":"Lihat jadwal siaran melalui kalender atau daftar."},"th":{"表示形式":"รูปแบบการแสดง","一覧表示":"รายการ","週間カレンダー":"ปฏิทินรายสัปดาห์","月間カレンダー":"ปฏิทินรายเดือน","前の期間":"ช่วงก่อนหน้า","次の期間":"ช่วงถัดไป","今日へ":"ไปวันนี้","日付を選択すると配信予定を表示します。":"เลือกวันที่เพื่อดูตารางสตรีม","選択日の配信予定":"ตารางสตรีมวันที่เลือก","選択日に該当する配信予定はありません。":"ไม่มีตารางสตรีมที่ตรงกับวันที่เลือก","配信予定をカレンダーや一覧でご案内します。":"ดูตารางสตรีมผ่านปฏิทินหรือรายการ"}}))Object.assign(lang==="en"?PUBLIC_EN_TEXT:PUBLIC_OTHER_TEXT[lang],entries);
// RC4: explain the language boundary without inspecting private or authored content.
const PUBLIC_LANGUAGE_NOTICE={
 ja:"翻訳がないコンテンツは日本語で表示します。メンバー専用画面は日本語です。",
 en:"Content without a translation is shown in Japanese. Member-only pages are in Japanese.",
 ko:"번역이 없는 콘텐츠는 일본어로 표시됩니다. 멤버 전용 화면은 일본어입니다.",
 "zh-Hant":"尚未翻譯的內容會以日文顯示。成員專用頁面使用日文。",
 "zh-Hans":"尚未翻译的内容将以日语显示。成员专用页面使用日语。",
 id:"Konten tanpa terjemahan ditampilkan dalam bahasa Jepang. Halaman khusus anggota menggunakan bahasa Jepang.",
 th:"เนื้อหาที่ยังไม่มีคำแปลจะแสดงเป็นภาษาญี่ปุ่น หน้าสำหรับสมาชิกใช้ภาษาญี่ปุ่น"
};
function publicLanguageNotice(lang){return PUBLIC_LANGUAGE_NOTICE[lang]||PUBLIC_LANGUAGE_NOTICE.ja}
function publicDictionaryCoverage(){
 const keys=Object.keys(PUBLIC_EN_TEXT);
 return Object.fromEntries(Object.keys(PUBLIC_LANGUAGES).filter(lang=>lang!=="ja").map(lang=>{
 const dict=lang==="en"?PUBLIC_EN_TEXT:PUBLIC_OTHER_TEXT[lang]||{};
 const missing=keys.filter(key=>!Object.hasOwn(dict,key)||typeof dict[key]!=="string"||!dict[key].trim());
 return [lang,{total:keys.length,missing}];
 }));
}
for(const [lang,label] of Object.entries({"ko":"REALITY 멤버십","zh-Hant":"REALITY 會員資格","zh-Hans":"REALITY 会员","id":"Keanggotaan REALITY","th":"สมาชิก REALITY"}))PUBLIC_OTHER_TEXT[lang]["REALITYメンバーシップ"]=label;
// P03: add missing labels without changing translations shared by other screens.
for(const [lang,values] of Object.entries({"en":["Works","Work","View work (external site)","Loading works...","Explore works created by our members.","Work title, member name, etc.","No works to display.","Could not load works.","No matching works.","Video","Music","Voice","Illustration","Other","Keyword","Category","All categories","Member","All members","Sort order","Newest first","Oldest first","Clear filters","Show more","Reload"],"ko":["작품 목록","작품","작품 보기(외부 사이트)","작품을 불러오는 중...","멤버의 창작 활동에서 탄생한 작품을 소개합니다.","작품명, 멤버 이름 등","아직 작품이 없습니다.","작품을 불러올 수 없습니다.","조건에 맞는 작품이 없습니다.","동영상","노래·음악","보이스","일러스트","기타","키워드","카테고리","모든 카테고리","멤버","모든 멤버","정렬 순서","최신순","오래된 순","조건 초기화","더 보기","다시 불러오기"],"zh-Hant":["作品列表","作品","查看作品（外部網站）","正在載入作品...","介紹成員創作的作品。","作品名稱、成員名稱等","目前沒有作品。","無法載入作品。","沒有符合條件的作品。","影片","歌曲・音樂","語音","插畫","其他","關鍵字","類別","所有類別","成員","所有成員","排序方式","由新到舊","由舊到新","清除條件","顯示更多","重新載入"],"zh-Hans":["作品列表","作品","查看作品（外部网站）","正在加载作品...","介绍成员创作的作品。","作品名称、成员名称等","目前没有作品。","无法加载作品。","没有符合条件的作品。","视频","歌曲・音乐","语音","插画","其他","关键词","类别","所有类别","成员","所有成员","排序方式","从新到旧","从旧到新","清除条件","显示更多","重新加载"],"id":["Daftar karya","Karya","Lihat karya (situs eksternal)","Memuat karya...","Jelajahi karya kreatif para anggota.","Judul karya, nama anggota, dll.","Belum ada karya.","Karya tidak dapat dimuat.","Tidak ada karya yang sesuai.","Video","Lagu dan musik","Suara","Ilustrasi","Lainnya","Kata kunci","Kategori","Semua kategori","Anggota","Semua anggota","Urutan","Terbaru","Terlama","Hapus filter","Tampilkan lebih banyak","Muat ulang"],"th":["รายการผลงาน","ผลงาน","ดูผลงาน (เว็บไซต์ภายนอก)","กำลังโหลดผลงาน...","พบกับผลงานสร้างสรรค์ของสมาชิก","ชื่อผลงาน ชื่อสมาชิก ฯลฯ","ยังไม่มีผลงาน","ไม่สามารถโหลดผลงานได้","ไม่มีผลงานตรงกับเงื่อนไข","วิดีโอ","เพลงและดนตรี","เสียง","ภาพประกอบ","อื่น ๆ","คำค้นหา","หมวดหมู่","ทุกหมวดหมู่","สมาชิก","สมาชิกทั้งหมด","ลำดับการแสดง","ใหม่ที่สุดก่อน","เก่าที่สุดก่อน","ล้างตัวกรอง","แสดงเพิ่มเติม","โหลดใหม่"]})){
 const dict=lang==="en"?PUBLIC_EN_TEXT:PUBLIC_OTHER_TEXT[lang];
 ["作品一覧","作品","作品を見る（外部サイト）","作品を読み込み中...","メンバーの創作活動から生まれた作品を紹介します。","作品名・メンバー名など","作品はまだありません。","作品を取得できませんでした。","条件に一致する作品はありません。","動画","歌・音楽","ボイス","イラスト","その他","キーワード","カテゴリー","すべてのカテゴリー","メンバー","すべてのメンバー","表示順","新しい順","古い順","条件をクリア","さらに表示","再読み込み"].forEach((key,i)=>{if(!Object.hasOwn(dict,key))dict[key]=values[i]});
}
function translateStaticPublic(root){
 if(publicLanguage==="ja"||!root)return;
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
 while((node=walker.nextNode())){const value=node.nodeValue,trim=value.trim(),next=publicText(trim);if(trim&&next!==trim&&!node.parentElement.closest("script,style,textarea")){const el=node.parentElement;if(el.tagName==="OPTION"&&!el.hasAttribute("value"))el.value=el.value;node.nodeValue=value.replace(trim,()=>next);el.lang=publicLanguage}}
 for(const el of root.querySelectorAll("[aria-label],[placeholder],[title],[alt]"))for(const attr of ["aria-label","placeholder","title","alt"]){const value=el.getAttribute(attr);if(value&&publicText(value)!==value)el.setAttribute(attr,publicText(value))}
}
const publicLanguagePicker=()=>publicLanguageEnabled?`<label class="pop-language-control"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a16 16 0 0 1 0 18M12 3a16 16 0 0 0 0 18"/></svg><select id="pop-language-select" aria-label="${ui("language")}">${Object.entries(PUBLIC_LANGUAGES).map(([code,label])=>`<option value="${code}" lang="${code}" ${code===publicLanguage?"selected":""}>${label}</option>`).join("")}</select></label>`:"";
const navCurrent = ({ "talent.html":"talents.html", "news-detail.html":"news.html" })[current] || current;
const sharedStyle=document.createElement("link");sharedStyle.rel="stylesheet";sharedStyle.href="assets/css/shared-renewal.css";document.head.append(sharedStyle);
// Public design tokens are opt-in; keep the CMS editor unaffected, including its own styles.
if(current!=="admin.html"&&!document.body.classList.contains("admin-page")){document.documentElement.dataset.poppooDesign="renewal";const designStyle=document.createElement("link");designStyle.rel="stylesheet";designStyle.href="assets/css/design-system.css";document.head.append(designStyle);}
const mainContent=document.querySelector("main");
if(publicLanguageEnabled||verifiedLanguagePreview){if(mainContent)mainContent.dataset.publicLanguage=publicLanguage;translateStaticPublic(mainContent)}
if(mainContent&&publicLanguageEnabled&&publicLanguage!=="ja"&&current!=="admin.html"){const notice=document.createElement("p");notice.className="container public-language-notice";notice.lang=publicLanguage;notice.textContent=publicLanguageNotice(publicLanguage);mainContent.prepend(notice)}

/* Phase 1-E: public appearance preference. Independent of future seasonal themes. */
const publicAppearanceKey="poppoo-public-appearance-v1";
const publicAppearanceLabels={
 ja:["表示テーマ","端末設定","ライト","ダーク"],
 en:["Appearance","System","Light","Dark"],
 ko:["화면 테마","시스템","라이트","다크"],
 "zh-Hant":["顯示主題","系統設定","淺色","深色"],
 "zh-Hans":["显示主题","系统设置","浅色","深色"],
 id:["Tampilan","Sistem","Terang","Gelap"],
 th:["ธีมหน้าจอ","ตามระบบ","สว่าง","มืด"]
};
const publicAppearanceActive=document.documentElement.dataset.poppooDesign==="renewal";
const publicAppearanceMedia=publicAppearanceActive?matchMedia("(prefers-color-scheme: dark)"):null;
const validPublicAppearance=value=>["system","light","dark"].includes(value)?value:"system";
let publicAppearance="system";
if(publicAppearanceActive){try{publicAppearance=validPublicAppearance(localStorage.getItem(publicAppearanceKey))}catch{}}
function applyPublicAppearance(){
 if(!publicAppearanceActive)return;
 const dark=publicAppearance==="dark"||(publicAppearance==="system"&&publicAppearanceMedia.matches);
 const root=document.documentElement;
 root.dataset.poppooAppearance=publicAppearance;
 root.dataset.poppooColorScheme=dark?"dark":"light";
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta)meta.content=dark?"#101b2c":"#f5f8fc";
 document.querySelectorAll("[data-poppoo-appearance-select]").forEach(el=>{el.value=publicAppearance});
}
function publicAppearancePicker(){
 if(!publicAppearanceActive)return "";
 const labels=publicAppearanceLabels[publicLanguage]||publicAppearanceLabels.ja;
 return '<label class="pop-appearance-control"><span>'+labels[0]+'</span><select data-poppoo-appearance-select aria-label="'+labels[0]+'">'+["system","light","dark"].map((v,i)=>'<option value="'+v+'">'+labels[i+1]+'</option>').join("")+'</select></label>';
}
if(publicAppearanceActive){
 const appearanceStyle=document.createElement("link");appearanceStyle.rel="stylesheet";appearanceStyle.href="assets/css/appearance.css";document.head.append(appearanceStyle);
 applyPublicAppearance();
 if(publicAppearanceMedia.addEventListener)publicAppearanceMedia.addEventListener("change",applyPublicAppearance);else publicAppearanceMedia.addListener?.(applyPublicAppearance);
 window.addEventListener("storage",event=>{if(event.key===publicAppearanceKey||event.key===null){publicAppearance=validPublicAppearance(event.newValue);applyPublicAppearance()}});
 document.addEventListener("change",event=>{
  if(!event.target.matches?.("[data-poppoo-appearance-select]"))return;
  publicAppearance=validPublicAppearance(event.target.value);
  try{localStorage.setItem(publicAppearanceKey,publicAppearance)}catch{}
  applyPublicAppearance();
 });
}

if(mainContent){
 if(!mainContent.id)mainContent.id="main-content";
 mainContent.setAttribute("tabindex","-1");
 const skip=document.createElement("a");skip.className="pop-skip-link";skip.href="#"+mainContent.id;skip.textContent=ui("skip");skip.lang=publicLanguage;
 document.body.prepend(skip);
}
const header = document.querySelector("#site-header");
if (header) {
  header.dataset.renewalNavigation="true";
  header.innerHTML = `<div class="container header-inner pop-header"><a class="brand" href="index.html" aria-label="${ui("home")}"><img class="brand-logo" src="assets/image/poppoo-icon.png" alt=""><span class="pop-brand-name" lang="ja">ぽっぽー<small>CREATOR COMMUNITY</small></span></a><a class="pop-search-link" href="search.html" aria-label="${ui("siteSearch")}" title="${ui("siteSearch")}" ${current==="search.html"?'aria-current="page"':""}><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><span>${ui("search")}</span></a>${publicLanguagePicker()}<button class="menu-toggle" type="button" aria-expanded="false" aria-controls="main-navigation" aria-label="${ui("menuOpen")}">☰</button><nav class="nav" id="main-navigation" aria-label="${ui("navigation")}">${renewalNavContent(navCurrent,ui)}${publicAppearancePicker()}${memberPortalLink("nav")}</nav></div>`;
  header.lang=publicLanguage;
  const languageSelect=header.querySelector("#pop-language-select");
  languageSelect?.addEventListener("change",()=>{const lang=languageSelect.value;if(!supportedPublicLanguage(lang)||lang===publicLanguage)return;try{publicLanguageStorage?.setItem(PUBLIC_LANGUAGE_KEY,lang)}catch{}location.assign(publicLanguageUrl(localeHome?new URL("index.html",location.href):new URL(location.href),lang).href)});
  const btn = header.querySelector(".menu-toggle"), nav = header.querySelector(".nav");
  if(current!=="admin.html"){
   btn.before(publicTopLinks(false));
   nav.prepend(publicTopLinks(true));
   const heading=document.querySelector("main .page-heading");
   const titles={"talents.html":"TALENT","news.html":"NEWS","about.html":"ABOUT","schedule.html":"SCHEDULE","audition.html":"AUDITION","events.html":"EVENTS","contact.html":"CONTACT","anniversary.html":"ANNIVERSARY","projects.html":"PROJECTS","activity.html":"ACTIVITY","favorites.html":"FAVORITES","search.html":"SEARCH","policy.html":"POLICY"};
   if(heading&&titles[navCurrent]&&!heading.querySelector(".eyebrow"))heading.dataset.title=titles[navCurrent];
  }
  const groups=[...nav.querySelectorAll("details.pop-nav-group")];
  const closeGroups=(except=null)=>groups.forEach(group=>{if(group!==except)group.open=false});
  const setMenu=(open)=>{nav.classList.toggle("open",open);btn.setAttribute("aria-expanded",String(open));btn.textContent=open?"✕":"☰";btn.setAttribute("aria-label",ui(open?"menuClose":"menuOpen"));if(!open)closeGroups();};
  btn.addEventListener("click",()=>setMenu(!nav.classList.contains("open")));
  for(const group of groups)group.addEventListener("toggle",()=>{if(group.open)closeGroups(group)});
  nav.addEventListener("click",e=>{if(e.target.closest("a"))setMenu(false)});
  document.addEventListener("keydown",e=>{if(e.key!=="Escape")return;const openGroup=groups.find(group=>group.open&&group.contains(document.activeElement));if(openGroup){openGroup.open=false;openGroup.querySelector("summary").focus();return;}if(nav.classList.contains("open")){setMenu(false);btn.focus();}else closeGroups();});
  const desktop=matchMedia("(min-width:1281px)");
  desktop.addEventListener("change",()=>setMenu(false));
  const syncHeaderHeight=()=>document.documentElement.style.setProperty("--public-header-height",Math.ceil(header.getBoundingClientRect().height)+"px");
  syncHeaderHeight();if(typeof ResizeObserver==="function"){const observer=new ResizeObserver(syncHeaderHeight);observer.observe(header)}else window.addEventListener("resize",syncHeaderHeight,{passive:true});
  document.addEventListener("pointerdown",e=>{if(!header.contains(e.target))setMenu(false);else for(const group of groups)if(group.open&&!group.contains(e.target))group.open=false;});
  header.addEventListener("focusout",e=>{if(e.relatedTarget&&!header.contains(e.relatedTarget))setMenu(false);else if(e.relatedTarget)for(const group of groups)if(group.open&&!group.contains(e.relatedTarget))group.open=false;});
  const updateHeader=()=>header.classList.toggle("pop-header-scrolled",window.scrollY>12);
  window.addEventListener("scroll",updateHeader,{passive:true});updateHeader();
}
const footer = document.querySelector("#site-footer");
if(footer&&current!=="admin.html"){
 footer.dataset.renewalNavigation="true";
 footer.innerHTML=`<div class="container pop-footer"><div class="footer-grid"><div class="pop-footer-identity"><a class="brand" href="index.html" aria-label="${ui("home")}"><img class="brand-logo" src="assets/image/poppoo-icon.png" alt=""><span class="pop-brand-name" lang="ja">ぽっぽー<small>CREATOR COMMUNITY</small></span></a><p>${ui("footerLine1")}<br>${ui("footerLine2")}</p></div><div><strong>${ui("fanNavigation")}</strong><div class="footer-links">${[...renewalNavigation.primary,...renewalNavigation.fan].map(item=>renewalNavLink(item,navCurrent,ui)).join("")}</div></div><div><strong>${ui("communityNavigation")}</strong><div class="footer-links">${[...renewalNavigation.community,["siteSearch","search.html"]].map(item=>renewalNavLink(item,navCurrent,ui)).join("")}${memberPortalLink("footer")}${publicAppearancePicker()}</div></div></div><div class="pop-footer-bottom"><div class="copyright">© ${new Date().getFullYear()} 架空事務所 ぽっぽー. All rights reserved.</div><button type="button" class="pop-back-top">${ui("backTop")} <span aria-hidden="true">↑</span></button></div></div>`;
}else if (footer) footer.innerHTML = `<div class="container pop-footer"><div class="footer-grid"><div><a class="brand" href="index.html"><img class="brand-logo" src="assets/image/poppoo-icon.png" alt=""><span class="pop-brand-name" lang="ja">ぽっぽー<small>CREATOR COMMUNITY</small></span></a><p>${ui("footerLine1")}<br>${ui("footerLine2")}</p></div><div><strong>${ui("contents")}</strong><div class="footer-links"><a href="about.html">${ui("community")}</a><a href="talents.html">${ui("memberList")}</a><a href="schedule.html">${ui("schedule")}</a><a href="anniversary.html">${ui("anniversary")}</a><a href="activity.html">${ui("activity")}</a><a href="events.html">${ui("events")}</a><a href="projects.html">${ui("projects")}</a><a href="contents.html">${ui("works")}</a><a href="news.html">${ui("news")}</a></div></div><div><strong>${ui("guide")}</strong><div class="footer-links"><a href="audition.html">${ui("join")}</a><a href="contact.html">${ui("contact")}</a><a href="search.html">${ui("siteSearch")}</a><a href="policy.html">${ui("policy")}</a>${memberPortalLink("footer")}</div></div></div><div class="pop-footer-bottom"><button type="button" class="pop-back-top">${ui("backTop")} <span aria-hidden="true">↑</span></button><div class="copyright">© ${new Date().getFullYear()} 架空事務所 ぽっぽー. All rights reserved.</div></div></div>`;

if(footer){footer.lang=publicLanguage;footer.querySelector(".pop-back-top")?.addEventListener("click",()=>window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"}));footer.querySelectorAll(".footer-links a").forEach(a=>{if(a.getAttribute("href")===navCurrent)a.setAttribute("aria-current","page")})}

applyPublicAppearance();

// Upgrade public brand links only after the new artwork has loaded successfully.
// Keep the original icon and wordmark as a safe fallback for missing assets.
if(current!=="admin.html"&&(header||footer)){
 const logo=new Image();
 logo.className="pop-wide-logo";
 logo.alt="架空事務所 ぽっぽー";
 logo.width=1200;
 logo.height=400;
 logo.addEventListener("load",()=>{
  if(!logo.naturalWidth||!logo.naturalHeight)return;
  for(const root of [header,footer]){
   const brand=root?.querySelector("a.brand");
   if(brand)brand.replaceChildren(logo.cloneNode(false));
  }
 },{once:true});
 logo.src="assets/image/poppoo-logo.png";
}

// Keep mixed-language content honest until the page translations are complete.
if(publicLanguageEnabled&&publicLanguage!=="ja"&&mainContent){const note=document.createElement("p");note.className="pop-language-notice";note.lang=publicLanguage;note.textContent=({en:"Content without a registered translation is shown in Japanese.",ko:"번역이 등록되지 않은 콘텐츠 및 일부 안내는 일본어로 표시됩니다.","zh-Hant":"尚未登錄翻譯的內容及部分說明將以日文顯示。","zh-Hans":"尚未登记翻译的内容及部分说明将以日语显示。",id:"Konten tanpa terjemahan dan sebagian petunjuk ditampilkan dalam bahasa Jepang.",th:"เนื้อหาที่ยังไม่มีคำแปลและคำแนะนำบางส่วนจะแสดงเป็นภาษาญี่ปุ่น"})[publicLanguage];mainContent.prepend(note)}
// Carry language on public internal links, including dynamically rendered links and new tabs.
if(publicLanguageEnabled){
 const here=new URL(location.href);
 const syncLink=a=>{if(a.hasAttribute("download"))return;const url=publicNavigationUrl(a.getAttribute("href"),here,publicLanguage);if(url)a.setAttribute("href",url.href)};
 const scan=root=>{if(root.nodeType!==1)return;if(root.matches("a[href]"))syncLink(root);root.querySelectorAll("a[href]").forEach(syncLink)};
 scan(document.body);
 if(window.MutationObserver)new MutationObserver(records=>{for(const record of records){if(record.type==="attributes")syncLink(record.target);else for(const node of record.addedNodes)scan(node)}}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["href"]});
}
const previewData=(()=>{try{if(window.parent===window||!new URLSearchParams(location.search).has("cmsPreview"))return null;const frame=window.frameElement;if(!frame||frame.id!=="cms-preview-frame"||!window.parent.location.pathname.endsWith("/admin.html"))return null;const snapshot=JSON.parse(sessionStorage.getItem("poppoo-cms-preview")||"null");return snapshot&&typeof snapshot==="object"?snapshot:null}catch{return null}})();
if(previewData){const note=document.createElement("div");note.textContent="公開前プレビュー（ブラウザー内の編集データ）";note.style.cssText="padding:10px;background:#282828;color:white;text-align:center;font-size:13px";document.body.prepend(note);document.addEventListener("click",e=>{const a=e.target.closest("a");if(a&&!a.getAttribute("href")?.startsWith("#"))e.preventDefault()},true)}
// Static Open Graph detail pages. The CMS uses the same generator at publication.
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

// M4: render a localized copy; retain the original for identity, filtering and search.
const CONTENT_TRANSLATION_FIELDS={"talents":["name","catchphrase","bio","likes","affiliationAgency","activityStatus","regularSchedule","fanName","voiceIntroText","voiceGreetingText"],"news":["title","summary","body"],"schedule":["title"],"home":["headline1","headline2","lead","notice","aboutText","joinText"],"settings":["operator","representative","chair","base","aboutLead","communityPolicy","joinIntro","requirements","footerText","seoTitle","seoDescription"]};
const originalPublicRecords=new WeakMap();
function originalPublicRecord(record){return record&&originalPublicRecords.get(record)||record}
function translatedContentValue(kind,record,key,lang){
 if(lang==="ja"||!["en","ko","zh-Hant","zh-Hans","id","th"].includes(lang)||!CONTENT_TRANSLATION_FIELDS[kind]?.includes(key))return "";
 const entry=record?.translations?.[lang],value=entry&&Object.prototype.hasOwnProperty.call(entry,key)?entry[key]:undefined;
 return typeof value==="string"&&value.trim()?value.trim():"";
}
function localizedPublicRecord(kind,record,lang){
 if(!record||typeof record!=="object"||record.published!==true||lang==="ja")return record;
 const original=originalPublicRecord(record),out={...original};
 for(const key of CONTENT_TRANSLATION_FIELDS[kind]||[]){const text=translatedContentValue(kind,original,key,lang);if(text)out[key]=text}
 originalPublicRecords.set(out,original);return out;
}
function originalContentText(record,keys){const original=originalPublicRecord(record);return keys.map(key=>typeof original?.[key]==="string"?original[key]:"")}

// Participation is independent of editing ownership. Legacy schedules remain readable.
function scheduleParticipantIds(s,members=[]){
 const ids=Array.isArray(s?.memberIds)?s.memberIds:s?.memberId?[s.memberId]:[];
 const valid=[...new Set(ids.filter(id=>typeof id==="string"&&/^[A-Za-z0-9_-]+$/.test(id)))];
 if(valid.length||Array.isArray(s?.memberIds)||s?.memberId)return valid;
 const matches=members.filter(t=>t?.id&&originalPublicRecord(t).name===s?.talent);return matches.length===1?[matches[0].id]:[];
}
function scheduleGuestUrl(value){if(typeof value!=="string"||!/^https?:\/\/[^/\s\\]/i.test(value)||/[\s\\]/.test(value))return "";try{const u=new URL(value);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:""}catch{return ""}}
function scheduleGuests(s){return (Array.isArray(s?.guests)?s.guests:[]).filter(g=>g&&typeof g.name==="string"&&g.name.trim()).map(g=>({name:g.name.trim(),url:scheduleGuestUrl(g.url)}))}
function scheduleFormat(s){return s?.format==="collab"||scheduleParticipantIds(s).length+scheduleGuests(s).length>1?"collab":"solo"}
function scheduleParticipants(s,members=[],publicOnly=true){
 const ids=scheduleParticipantIds(s,members),people=ids.map(id=>members.find(t=>t?.id===id)).filter(t=>t&&(!publicOnly||t.published===true)).map(t=>({id:t.id,name:t.name||t.id,url:""}));
 if(!ids.length&&!s?.memberId&&!Array.isArray(s?.memberIds)&&typeof s?.talent==="string"&&s.talent.trim()&&!members.some(t=>originalPublicRecord(t)?.name===s.talent))people.push({id:"",name:s.talent.trim(),url:""});
 return [...people,...scheduleGuests(s).map(g=>({...g,id:"",guest:true}))];
}
function scheduleIsPublic(s,members=[]){return s?.published===true&&scheduleParticipants(s,members).some(p=>!p.guest)}
function scheduleParticipantError(s,members){
 if(s.memberIds===undefined&&s.guests===undefined&&s.format===undefined)return "";
 if(!Array.isArray(s.memberIds)||!s.memberIds.length||s.memberIds.some(id=>typeof id!=="string"||!/^[A-Za-z0-9_-]+$/.test(id))||new Set(s.memberIds).size!==s.memberIds.length||s.memberId!==s.memberIds[0])return "参加メンバーを1名以上選択してください。";
 if(members&&s.memberIds.some(id=>!members.some(t=>t?.id===id)))return "登録済みの参加メンバーを選択してください。";
 if(!Array.isArray(s.guests)||s.guests.some(g=>!g||typeof g.name!=="string"||!g.name.trim()||typeof g.url!=="string"||g.url&&!scheduleGuestUrl(g.url)))return "外部コラボ相手の活動名・公式リンクを確認してください。";
 const total=s.memberIds.length+s.guests.length;
 if(!["solo","collab"].includes(s.format)||s.format==="solo"&&total!==1||s.format==="collab"&&total<2)return "ソロ配信は1名、コラボ配信は合計2名以上を登録してください。";
 if(s.scheduleSource==="member"&&s.format==="collab")return "コラボ配信は運営管理で登録してください。";
 return "";
}

// Read old profiles without rewriting their saved data or exposing hidden legacy fields.
const VOICE_SLOTS=[["voiceIntro","自己紹介ボイス","voiceIntroText"],["voiceGreeting","挨拶ボイス","voiceGreetingText"]];
function validVoicePath(id,path){return typeof id==="string"&&/^[A-Za-z0-9_-]+$/.test(id)&&typeof path==="string"&&path.startsWith("assets/audio/talents/"+id+"/")&&/^[A-Za-z0-9_-]+\.(mp3|m4a|wav)$/.test(path.slice(("assets/audio/talents/"+id+"/").length))}
function memberVoiceError(t){
 for(const [key,label,transcript] of VOICE_SLOTS){if(t[key]!==undefined&&t[key]!==""&&!validVoicePath(t.id,t[key]))return label+"の保存先が正しくありません。";if(t[transcript]!==undefined&&(typeof t[transcript]!=="string"||t[transcript].length>2000))return label+"の文字起こしは2000文字以内で入力してください。";}return "";
}
function publicMemberVoices(t){if(!t||t.published!==true||t.hiddenSections?.includes?.("voice"))return [];return VOICE_SLOTS.filter(([key])=>validVoicePath(t.id,t[key])).map(([key,label,transcript])=>({label,path:t[key],text:typeof t[transcript]==="string"?t[transcript].trim():""}))}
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

// Public works are derived only from approved member records, with no unpublished payload.
function publicMemberWorks(members,today){
 if(typeof today!=="string"||!scheduleCalendarDate(today))return [];
 const result=[];
 for(const member of Array.isArray(members)?members:[]){
  if(member?.published!==true||member.isRetired===true||member.hiddenSections?.includes?.("works")||typeof member.id!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(member.id)||typeof member.name!=="string"||!member.name.trim()||memberWorksError(member.works))continue;
  for(const work of member.works||[])if(work.published===true&&work.date<=today)result.push({id:work.id,memberId:member.id,memberName:member.name,category:work.category,title:work.title,description:work.description,date:work.date,url:work.url,...(memberWorkThumbnailValid(work.thumbnailImage)?{thumbnailImage:work.thumbnailImage}:{})});
 }
 return result.sort((a,b)=>b.date.localeCompare(a.date)||a.memberId.localeCompare(b.memberId)||a.id.localeCompare(b.id));
}



// P03 shared card renderer: external destinations are links, never embedded players.
function publicWorkCard(work){
 const card=document.createElement("article");card.className="work-card";
 const media=document.createElement("div");media.className="work-card-media";
 const fallback=document.createElement("span");fallback.textContent=catalogLabel(work.category);media.append(fallback);
 if(memberWorkThumbnailValid(work.thumbnailImage)){
  const img=document.createElement("img");img.alt="";img.loading="lazy";img.decoding="async";img.addEventListener("error",()=>img.remove(),{once:true});img.src=work.thumbnailImage;media.append(img);
 }
 const body=document.createElement("div");body.className="work-card-body";
 const meta=document.createElement("div");meta.className="work-card-meta";const category=document.createElement("span");category.textContent=catalogLabel(work.category);const date=document.createElement("time");date.dateTime=work.date;date.textContent=publicDateLabel(work.date);meta.append(category,date);
 const title=document.createElement("h3");title.textContent=work.title;
 const member=document.createElement("a");member.className="work-card-member";member.href="talent.html?id="+encodeURIComponent(work.memberId);member.textContent=work.memberName;
 body.append(meta,title,member);
 if(work.description){const description=document.createElement("p");description.className="work-card-description";description.textContent=work.description;body.append(description)}
 const link=document.createElement("a");link.className="btn secondary";link.href=work.url;link.target="_blank";link.rel="noopener noreferrer";link.referrerPolicy="no-referrer";link.textContent=publicText("作品を見る（外部サイト）");body.append(link);card.append(media,body);return card;
}
// P02 public projection. Do not expose the private project body, entries or operational items.
function publicOfficialProjects(records,today){
 const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!validDate(today))return [];
 const rows=Array.isArray(records)?records:[],seen=new Set(),duplicates=new Set();
 for(const row of rows){if(seen.has(row?.id))duplicates.add(row?.id);seen.add(row?.id);}
 return rows.filter(p=>p?.published===true&&typeof p.id==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(p.id)&&!duplicates.has(p.id)&&typeof p.title==="string"&&!!p.title.trim()&&p.title.length<=150&&typeof p.summary==="string"&&!!p.summary.trim()&&p.summary.length<=1500&&validDate(p.date)&&p.date<=today).map(p=>({id:p.id,title:p.title.trim(),summary:p.summary.trim(),date:p.date})).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
function publicProjectCard(project){
 const card=document.createElement("article");card.className="pop-ui-panel project-public-card";card.id="project-"+project.id;
 const date=document.createElement("time");date.dateTime=project.date;date.textContent=publicDateLabel(project.date);
 const title=document.createElement("h3");title.textContent=project.title;
 const description=document.createElement("p");description.textContent=project.summary;
 card.append(date,title,description);return card;
}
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

// Phase 3-C1: optional LOOKBOOK metadata; dates are descriptive, not publication gates.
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
function lookbookMetadataError(entries){
 if(!Array.isArray(entries))return "";
 for(const entry of entries){
  if(!entry||typeof entry!=="object")continue;
  if(Object.hasOwn(entry,"category")&&!lookbookCategoryValid(entry.category))return "衣装カテゴリーは40文字以内で入力してください。";
  if(Object.hasOwn(entry,"publishedDate")&&!lookbookPublishedDateValid(entry.publishedDate))return "LOOKBOOKの公開日が不正です。";
 }
 return "";
}

// The image list controls membership and order. Captions follow the image path.
function memberLookbook(member) {
 const captions = new Map();
 for (const item of Array.isArray(member.lookbook) ? member.lookbook : []) {
  if (typeof item?.src === "string") captions.set(item.src, item);
 }
 return member.avatarImages.map(src => {
  const caption = captions.get(src);
  return {src, title: typeof caption?.title === "string" ? caption.title : "",
   description: typeof caption?.description === "string" ? caption.description : "",
   ...(lookbookCategoryValid(caption?.category)&&caption.category?{category:caption.category}:{}),
   ...(lookbookPublishedDateValid(caption?.publishedDate)&&caption.publishedDate?{publishedDate:caption.publishedDate}:{})};
 });
}
function lookbookLabel(entry,index) {
 return entry.title.trim() || "LOOK " + String(index + 1).padStart(2, "0");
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
function homepageSeo(html,settings){
 const s=(Array.isArray(settings)?settings:[]).find(x=>x?.published===true)||{};
 const text=(v,defaultValue,max)=>typeof v==="string"&&v.trim()?v.trim().replace(/\s+/g," ").slice(0,max):defaultValue;
 const title=text(s.seoTitle,"架空事務所 ぽっぽー | REALITY配信者コミュニティ公式サイト",100),desc=text(s.seoDescription,"架空事務所 ぽっぽーは、REALITYを中心に活動する配信者コミュニティです。参加メンバー、配信予定、活動実績、記念日、お知らせを掲載しています。",180);
 const image=typeof s.seoImage==="string"&&/^assets\/(?:image|images)\/[A-Za-z0-9_./-]+\.(png|jpe?g|webp|gif)$/i.test(s.seoImage)&&!s.seoImage.split("/").includes("..")?SHARE_BASE+s.seoImage:SHARE_BASE+"assets/image/poppoo-icon.png";
 const e=v=>String(v).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 let out=html.replace(/<title>[\s\S]*?<\/title>/i,()=>"<title>"+e(title)+"</title>");
 for(const [key,value] of [["description",desc],["og:title",title],["og:description",desc],["og:image",image],["twitter:title",title],["twitter:description",desc],["twitter:image",image],["twitter:card",image===SHARE_BASE+"assets/image/poppoo-icon.png"?"summary":"summary_large_image"]]){
 const re=new RegExp('<meta\\s+(?:name|property)="'+key+'"\\s+content="[^"]*"\\s*/?>',"i");
 if(!re.test(out))throw Error("TOPのSEOタグが見つかりません: "+key);
 out=out.replace(re,()=>'<meta '+(key.startsWith("og:")?"property":"name")+'="'+key+'" content="'+e(value)+'">');
 }
 const schema='<script type="application/ld+json" id="pop-home-schema">'+jsonLd({"@context":"https://schema.org","@graph":[organizationSchema(),{"@type":"WebSite","@id":SHARE_BASE+"#website",name:"架空事務所 ぽっぽー",url:SHARE_BASE,publisher:{"@id":SHARE_BASE+"#community"},inLanguage:"ja"}]})+'</script>';
 return /<script type="application\/ld\+json" id="pop-home-schema">[\s\S]*?<\/script>/.test(out)?out.replace(/<script type="application\/ld\+json" id="pop-home-schema">[\s\S]*?<\/script>/,()=>schema):out.replace("</head>",()=>schema+"\n</head>");
}
function setDetailCanonical(kind,id){
 const path=shareDetailPath(kind,id);if(!path||previewData)return;
 let tag=document.querySelector('link[rel="canonical"]');if(!tag){tag=document.createElement("link");tag.rel="canonical";document.head.append(tag)}tag.href=SHARE_BASE+path;
}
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
// M12: use the existing approved fan fields, never draft or hidden content.
function publicMemberFanInformation(member){
 if(!member||member.published!==true||member.isRetired===true||member.hiddenSections?.includes?.("fan"))return [];
 const fields=[["fanName","ファンネーム"],["oshiMark","ファンマーク"],["streamTag","配信タグ"],["fanArtTag","ファンアートタグ"]];
 return fields.filter(([key])=>typeof member[key]==="string"&&member[key].trim()).map(([key,label])=>({key,label,value:member[key].trim()}));
}

// M10: public-only card data; no private metadata, uploads or external image requests.
function publicProfileCardData(member){
 if(!member||member.published!==true||member.isRetired===true||member.hiddenSections?.includes?.("card")||typeof member.name!=="string"||!member.name.trim())return null;
 const path=shareDetailPath("talents",member.id);if(!path)return null;
 const clean=(value,max)=>typeof value==="string"?Array.from(value.replace(/[\x00-\x1f\x7f]/g," ").trim()).slice(0,max).join(""):"";
 const icon=typeof member.iconImage==="string"&&/^assets\/(?:image|images)\/[A-Za-z0-9_./-]+\.(?:png|jpe?g|webp|gif)$/i.test(member.iconImage)&&!member.iconImage.split("/").includes("..")?member.iconImage:"";
 return {id:member.id,name:clean(member.name,120),nameEn:clean(publicRenewalProfile(member).nameEn,120),catchphrase:clean(member.catchphrase,160),icon,href:SHARE_BASE+path};
}
function mountDigitalProfileCard(target,member){
 const data=publicProfileCardData(member);
 if(!target||!data||window.parent!==window||new URLSearchParams(location.search).has("cmsPreview"))return;
 const section=document.createElement("section");section.className="digital-profile-card";
 const heading=document.createElement("h3");heading.textContent=publicText("デジタルプロフィールカード");
 const description=document.createElement("p");description.textContent=publicText("公開プロフィールから共有用PNGを作成します。");
 const button=document.createElement("button");button.type="button";button.className="btn secondary profile-card-create";button.textContent=publicText("プロフィールカードを作成");
 const status=document.createElement("p");status.className="profile-card-status";status.setAttribute("role","status");
 const preview=document.createElement("canvas");preview.width=1200;preview.height=630;preview.hidden=true;preview.setAttribute("aria-label",data.name+" "+publicText("プロフィールカード"));
 const download=document.createElement("a");download.className="btn profile-card-download";download.textContent=publicText("PNGを保存");download.download="poppoo-"+data.id+".png";download.hidden=true;
 const official=document.createElement("a");official.className="text-link";official.href=data.href;official.textContent=publicText("公開プロフィールへのリンク");
 const fit=(ctx,text,maxWidth)=>{const chars=Array.from(text);while(chars.length&&ctx.measureText(chars.join("")+(chars.length<Array.from(text).length?"…":"")).width>maxWidth)chars.pop();return chars.join("")+(chars.length<Array.from(text).length?"…":"")};
 button.addEventListener("click",()=>{
  try{
   const ctx=preview.getContext("2d");if(!ctx)throw Error("Canvas unavailable");
   ctx.fillStyle="#f3f8ff";ctx.fillRect(0,0,1200,630);ctx.fillStyle="#173e69";ctx.fillRect(0,0,1200,124);
   ctx.fillStyle="#ffffff";ctx.font="bold 42px sans-serif";ctx.fillText("POPPŌ  /  MEMBER PROFILE",50,78);
   ctx.fillStyle="#dbe9f7";ctx.fillRect(48,172,300,300);ctx.fillStyle="#173e69";ctx.font="bold 120px sans-serif";ctx.textAlign="center";ctx.fillText(Array.from(data.name)[0]||"P",198,362);ctx.textAlign="left";
   const source=target.closest(".talent-profile-card")?.querySelector(".profile-avatar img");
   if(data.icon&&source?.complete&&source.naturalWidth>0&&new URL(source.src,location.href).href===new URL(data.icon,location.href).href&&new URL(source.src,location.href).origin===location.origin){
    const side=Math.min(source.naturalWidth,source.naturalHeight);ctx.drawImage(source,(source.naturalWidth-side)/2,(source.naturalHeight-side)/2,side,side,48,172,300,300);
   }
   ctx.fillStyle="#173e69";ctx.font="bold 52px sans-serif";ctx.fillText(fit(ctx,data.name,790),380,244);
   ctx.font="28px sans-serif";ctx.fillStyle="#45617c";if(data.nameEn)ctx.fillText(fit(ctx,data.nameEn,790),380,294);
   ctx.font="30px sans-serif";if(data.catchphrase)ctx.fillText(fit(ctx,data.catchphrase,790),380,375);
   ctx.fillStyle="#173e69";ctx.font="bold 26px sans-serif";ctx.fillText("架空事務所 ぽっぽー",48,545);ctx.font="20px sans-serif";ctx.fillText(fit(ctx,data.href,1100),48,585);
   download.href=preview.toDataURL("image/png");preview.hidden=false;download.hidden=false;status.textContent=publicText("プロフィールカードを作成しました。");
  }catch{preview.hidden=true;download.hidden=true;download.removeAttribute("href");status.textContent=publicText("画像を作成できませんでした。公開URLをご利用ください。")}
 });
 section.append(heading,description,button,status,preview,download,official);target.append(section);
}

// Share public URLs only; no third-party widgets or tracking scripts.
function publicShareLinks(url,title){
 const q=encodeURIComponent, text=title+"\n"+url;
 return [
 ["X","x","https://twitter.com/intent/tweet?text="+q(title)+"&url="+q(url)],
 ["LINE","line","https://social-plugins.line.me/lineit/share?url="+q(url)+"&text="+q(title)],
 ["Threads","threads","https://www.threads.com/intent/post?text="+q(text)],
 ["Facebook","facebook","https://www.facebook.com/sharer/sharer.php?u="+q(url)],
 ["Bluesky","bluesky","https://bsky.app/intent/compose?text="+q(text)],
 ["WhatsApp","whatsapp","https://wa.me/?text="+q(text)],
 ["Telegram","telegram","https://t.me/share/url?url="+q(url)+"&text="+q(title)]
 ];
}
function mountPublicShare(target,{page,id,member,title,label="このページをシェア"}){
 if(!target)return;
 // Do not expose draft titles or activate copy/share in preview or embedded pages.
 if(window.parent!==window||new URLSearchParams(location.search).has("cmsPreview")){target.hidden=true;return}
 const allowed=["index.html","talents.html","talent.html","news.html","news-detail.html","schedule.html","anniversary.html","activity.html","contents.html","events.html","projects.html","about.html","audition.html"];
 if(!allowed.includes(page))return;
 const url=new URL(page,"https://rinseishirasu.github.io/poppoo-official/");
 if(page==="index.html")url.pathname="/poppoo-official/";
 if(id&&["talent.html","news-detail.html"].includes(page)){const path=shareDetailPath(page==="talent.html"?"talents":"news",id);if(path)url.pathname="/poppoo-official/"+path;else url.searchParams.set("id",id)}
 if(member&&["news.html","schedule.html"].includes(page))url.searchParams.set("member",member);
 const href=url.href,heading=String(title||"架空事務所 ぽっぽー").trim();
 target.classList.add("pop-share-panel");target.setAttribute("role","group");target.setAttribute("aria-label",label);
 const titleEl=document.createElement("strong");titleEl.className="pop-share-heading";titleEl.textContent=publicText(label);
 const buttons=document.createElement("div");buttons.className="pop-share-buttons";
 for(const [name,kind,link] of publicShareLinks(href,heading)){
  const a=document.createElement("a");a.className="pop-share-button pop-share-"+kind;a.href=link;a.target="_blank";a.rel="noopener noreferrer";a.referrerPolicy="no-referrer";a.textContent=name;a.setAttribute("aria-label",publicFormat("share",name)??(publicEnglish?"Share via "+name+" (new window)":name+"で共有（新しい画面）"));buttons.append(a);
 }
 const status=document.createElement("p");status.className="pop-share-status";status.setAttribute("role","status");
 const fallback=document.createElement("input");fallback.className="pop-share-url";fallback.type="text";fallback.readOnly=true;fallback.value=href;fallback.hidden=true;fallback.setAttribute("aria-label",publicText("共有用URL"));
 const showFallback=()=>{fallback.hidden=false;fallback.focus();fallback.select();status.textContent=publicText("表示されたURLをコピーしてください。")};
 const copy=document.createElement("button");copy.type="button";copy.className="pop-share-button pop-share-copy";copy.textContent=publicText("URLコピー");
 copy.addEventListener("click",async()=>{try{if(!navigator.clipboard?.writeText){showFallback();return}await navigator.clipboard.writeText(href);status.textContent=publicText("URLをコピーしました。")}catch{showFallback()}});
 buttons.append(copy);
 if(typeof navigator.share==="function"){const native=document.createElement("button");native.type="button";native.className="pop-share-button pop-share-native";native.textContent=publicText("その他の共有");native.addEventListener("click",async()=>{try{await navigator.share({title:heading,url:href});status.textContent=publicText("共有操作が完了しました。")}catch(e){if(e.name!=="AbortError"){status.textContent=publicText("共有できませんでした。URLコピーをご利用ください。")}}});buttons.append(native)}
 target.replaceChildren(titleEl,buttons,status,fallback);
}
// Consistent share controls on the main public landing and listing pages.
const sharePageTitles={"projects.html":"公式企画 | 架空事務所 ぽっぽー","events.html":"イベント一覧 | 架空事務所 ぽっぽー","contents.html":"作品一覧 | 架空事務所 ぽっぽー","index.html":"架空事務所 ぽっぽー 公式サイト","talents.html":"参加メンバー | 架空事務所 ぽっぽー","news.html":"お知らせ | 架空事務所 ぽっぽー","schedule.html":"配信予定 | 架空事務所 ぽっぽー","anniversary.html":"記念日カレンダー | 架空事務所 ぽっぽー","activity.html":"メンバーの活動実績 | 架空事務所 ぽっぽー","about.html":"コミュニティについて | 架空事務所 ぽっぽー","audition.html":"参加案内 | 架空事務所 ぽっぽー"};
if(sharePageTitles[current]&&mainContent&&window.parent===window&&!new URLSearchParams(location.search).has("cmsPreview")){
 const section=document.createElement("section");section.className="container pop-page-share-wrap";
 const disclosure=document.createElement("details");disclosure.className="pop-page-share-disclosure";const summary=document.createElement("summary");summary.textContent=publicText("このページをシェア");const target=document.createElement("div");disclosure.append(summary,target);section.append(disclosure);mainContent.append(section);
 mountPublicShare(target,{page:current,title:sharePageTitles[current]});
}
// Annual dates from visible public profile fields and published site settings.
function anniversaryRecords(talents,settings){
 const records=[],seen=new Set();
 const add=(value,kind,label,name,id)=>{
 if(typeof value!=="string"||typeof label!=="string"||!label.trim())return;
 const m=value.trim().match(/^(?:(\d{4})(?:年|[-/]))?(\d{1,2})(?:月|[-/])(\d{1,2})日?$/);if(!m)return;
 const year=m[1]?Number(m[1]):null,month=Number(m[2]),day=Number(m[3]),check=new Date(Date.UTC(year||2000,month-1,day));
 if(month<1||month>12||day<1||check.getUTCMonth()!==month-1||check.getUTCDate()!==day||year!==null&&(year<1900||year>9998))return;
 const key=[id,kind,month,day,label].join("|");if(seen.has(key))return;seen.add(key);
 records.push({kind,label,name,id,month,day,year:kind==="birthday"?null:year,href:id?"talent.html?id="+encodeURIComponent(id):"about.html#about-overview"});
 };
 for(const t of Array.isArray(talents)?talents:[]){
 if(!t||t.published!==true||typeof t.id!=="string"||!/^[A-Za-z0-9_-]+$/.test(t.id)||typeof t.name!=="string"||!t.name.trim()||(Array.isArray(t.hiddenSections)&&t.hiddenSections.includes("facts")))continue;
 add(t.birthday,"birthday","誕生日",t.name,t.id);add(t.debutDate,"debut","デビュー周年",t.name,t.id);add(t.joinDate,"join","加入周年",t.name,t.id);
 const extra=Array.isArray(t.anniversaries)?t.anniversaries:[];for(const a of extra)if(a)add(a.date,"other",a.title,t.name,t.id);
 if(!extra.length)add(t.anniversary,"other","活動記念日",t.name,t.id);
 }
 const config=(Array.isArray(settings)?settings:[]).find(x=>x?.published===true);
 add(typeof config?.founded==="string"&&config.founded.trim()?config.founded:"2026年11月25日","community","設立記念日","ぽっぽー","");
 return records;
}
function anniversaryOccurrence(record,year){
 if(record.year!==null&&year<record.year+Number(["debut","join","community"].includes(record.kind)))return null;
 const d=new Date(Date.UTC(year,record.month-1,record.day));
 // February 29 anniversaries are observed on March 1 in common years only.
 const shifted=record.month===2&&record.day===29&&d.getUTCMonth()===2&&d.getUTCDate()===1;
 if(!shifted&&(d.getUTCMonth()!==record.month-1||d.getUTCDate()!==record.day))return null;
 const occurrenceLabel=(record.year!==null&&["debut","join","community"].includes(record.kind)?(record.kind==="debut"?"デビュー":record.kind==="join"?"加入":"設立")+(year-record.year)+"周年":record.label);
 return {...record,month:d.getUTCMonth()+1,day:d.getUTCDate(),shifted,date:d.toISOString().slice(0,10),occurrenceLabel,title:record.name+"の"+occurrenceLabel};
}
function nextAnniversaryEvents(records,today){
 const start=Number(today.slice(0,4)),out=[];
 for(const record of records)for(let year=Math.max(start,record.year||start);year<=Math.max(start,record.year||start)+8&&year<10000;year++){const event=anniversaryOccurrence(record,year);if(event&&event.date>=today){out.push(event);break}}
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name,"ja"));
}
// M11 contract: a past schedule alone is never proof of a completed collaboration.
function collabHistoryApprovalError(s,today){
 if(s?.collabHistoryApproved===undefined||s.collabHistoryApproved===false)return "";
 return s.collabHistoryApproved!==true||s.published!==true||s.scheduleSource!=="admin"||s.format!=="collab"||!scheduleCalendarDate(s.date)||!scheduleCalendarDate(today)||s.date>=today||scheduleParticipantError(s)?"開催済み・公開・運営管理のコラボ配信のみ実績として承認できます。":"";
}
function collabHistoryApprovalForSave(previous,next,action,today){
 if(!["keep","approve","revoke"].includes(action))return false;
 const candidate={...next,collabHistoryApproved:true};
 if(collabHistoryApprovalError(candidate,today)||action==="revoke")return false;
 if(action==="approve")return true;
 if(previous?.collabHistoryApproved!==true)return false;
 const signature=s=>JSON.stringify([s.published,s.scheduleSource,s.format,s.date,s.time,s.endDate,s.endTime,s.title,s.platform||"",s.url||"",s.memberIds,s.guests,s.translations||{}]);
 return signature(previous)===signature(next);
}
function publicMemberCollaborationHistory(member,rows,members,today){
 if(!member||member.published!==true||member.isRetired===true||member.hiddenSections?.includes?.("collab")||!scheduleCalendarDate(today))return [];
 return (Array.isArray(rows)?rows:[]).filter(s=>s?.collabHistoryApproved===true&&scheduleIsPublic(s,members)&&scheduleFormat(s)==="collab"&&scheduleCalendarDate(s.date)&&s.date<today&&scheduleParticipantIds(s,members).includes(member.id)&&typeof s.title==="string"&&s.title.trim()).map(s=>({
  date:s.date,title:s.title.trim(),platform:typeof s.platform==="string"?s.platform:"",participants:scheduleParticipants(s,members).filter(p=>p.guest||members.some(t=>t.id===p.id&&t.published===true&&t.isRetired!==true)).map(p=>({name:p.name,id:p.id||"",guest:p.guest===true})),url:scheduleGuestUrl(s.url)
 })).sort((a,b)=>b.date.localeCompare(a.date));
}

// M08/M09: JST calendar arithmetic; scheduled time never implies live status.
function nextPublicMemberSchedule(member,rows,members,now=Date.now()){
 if(!member||member.published!==true||member.isRetired===true||member.hiddenSections?.includes?.("schedule")||!Number.isFinite(now))return null;
 const local=new Date(now+9*3600000).toISOString(),today=local.slice(0,10),clock=local.slice(11,16);
 return (Array.isArray(rows)?rows:[]).filter(s=>{
  if(!scheduleIsPublic(s,members)||!scheduleParticipantIds(s,members).includes(member.id)||!scheduleCalendarDate(s.date)||s.date<today)return false;
  const timed=typeof s.time==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.time);
  if(s.time&&!timed)return false;
  return s.date>today||timed&&s.time>=clock;
 }).sort((a,b)=>a.date.localeCompare(b.date)||String(a.time||"99:99").localeCompare(String(b.time||"99:99")))[0]||null;
}
function anniversaryDaysRemaining(date,today){
 const target=scheduleCalendarDate(date),start=scheduleCalendarDate(today);
 return target&&start&&target>=start?Math.round((target-start)/86400000):null;
}

// Shared public activity records: preserve existing CMS fields and visibility.
function activityDateKey(value){
 const raw=typeof value==="string"?value.trim():"",m=raw.match(/^(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?$/);
 if(!m)return "";
 const y=Number(m[1]),month=m[2]?Number(m[2]):1,day=m[3]?Number(m[3]):1;
 if(y<1900||y>9998||month<1||month>12||day<1)return "";
 const d=new Date(Date.UTC(y,month-1,day));if(d.getUTCMonth()!==month-1||d.getUTCDate()!==day)return "";
 return m[1]+(m[2]?"-"+String(month).padStart(2,"0"):"-00")+(m[3]?"-"+String(day).padStart(2,"0"):"-00");
}
function publicActivityRecords(talents,events=[],now=Date.now()){
 const rows=[];
 for(const t of Array.isArray(talents)?talents:[]){
 if(!t||t.published!==true||typeof t.id!=="string"||!/^[A-Za-z0-9_-]+$/.test(t.id)||typeof t.name!=="string"||!t.name.trim()||t.hiddenSections?.includes?.("achievements"))continue;
 for(const a of Array.isArray(t.achievements)?t.achievements:[]){
 if(!a||typeof a.title!=="string"||!a.title.trim())continue;
 const date=typeof a.date==="string"?a.date.trim():"";
 rows.push({memberId:t.id,name:t.name,title:a.title.trim(),description:typeof a.description==="string"?a.description.trim():"",date,dateKey:activityDateKey(date),href:"talent.html?id="+encodeURIComponent(t.id)+"#activity-achievements"});
 }
 }
 for(const e of Array.isArray(events)?events:[]){if(e?.published!==true||e.cancelled||e.resultActivityApproved!==true||typeof e.title!=="string"||!e.title.trim()||typeof e.result!=="string"||!e.result.trim()||typeof e.end!=="string"||!/(?:Z|[+-]\d{2}:\d{2})$/.test(e.end))continue;const end=Date.parse(e.end);if(!Number.isFinite(end)||end>now)continue;const t=(Array.isArray(talents)?talents:[]).find(x=>x?.id===e.memberId&&x.published===true&&x.isRetired!==true&&!x.hiddenSections?.includes?.("achievements"));if(!t||typeof t.id!=="string"||!/^[A-Za-z0-9_-]+$/.test(t.id)||typeof t.name!=="string"||!t.name.trim())continue;const date=new Date(end+9*3600000).toISOString().slice(0,10);rows.push({memberId:t.id,name:t.name,title:e.title.trim(),description:e.result.trim(),date,dateKey:date,href:"talent.html?id="+encodeURIComponent(t.id)+"#activity-achievements"});}
 return rows.sort((a,b)=>b.dateKey.localeCompare(a.dateKey)||a.name.localeCompare(b.name,"ja"));
}
// Only the explicit member-level setting grants public management classification.
// Member lifecycle and public presentation. Editorial fields are not portal account permissions.
function memberDisplayRank(t){const value=String(t?.memberDisplayOrder??"");return /^[1-9][0-9]{0,3}$/.test(value)?Number(value):Infinity;}
function orderedMembers(rows){return [...rows].sort((a,b)=>memberDisplayRank(a)-memberDisplayRank(b)||0);}
function isNewPublicMember(t,todayJST){
 if(t?.published!==true||t.isRetired===true||t.hideNewMemberBadge===true||t.hiddenSections?.includes?.("facts"))return false;
 const parse=v=>{if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return NaN;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v?d.getTime():NaN;};
 const days=(parse(todayJST)-parse(t.joinDate))/86400000;
 return days>=0&&days<30;
}
function memberActivityTone(value){const tones={"活動中":"active","活動休止中":"paused","休止中":"paused","準備中":"preparing","活動準備中":"preparing","不定期活動":"occasional"},key=String(value??"").trim();return Object.hasOwn(tones,key)?tones[key]:"neutral";}
// Calendar dates are civil dates in JST, calculated in UTC to avoid device timezone and DST shifts.
function scheduleJstDay(now=Date.now()){return new Date(now+9*3600000).toISOString().slice(0,10);}
function scheduleTimeKey(time){return typeof time==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)?time:"99:99";}
function comparePublicSchedule(a,b){return a.date.localeCompare(b.date)||scheduleTimeKey(a.time).localeCompare(scheduleTimeKey(b.time));}
function scheduleCalendarDate(value){if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;const d=new Date(value+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value?d:null;}
function scheduleCalendarShift(value,days){const d=scheduleCalendarDate(value);if(!d||!Number.isInteger(days))return "";d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function scheduleCalendarRange(view,anchor){
 const d=scheduleCalendarDate(anchor);if(!d||!["month","week"].includes(view))return null;
 const iso=v=>v.toISOString().slice(0,10);
 if(view==="week"){const start=scheduleCalendarShift(anchor,-((d.getUTCDay()+6)%7));return {start,end:scheduleCalendarShift(start,6),days:Array.from({length:7},(_,i)=>scheduleCalendarShift(start,i))};}
 const first=new Date(d);first.setUTCDate(1);const last=new Date(first);last.setUTCMonth(last.getUTCMonth()+1);last.setUTCDate(0);
 const start=iso(first),end=iso(last),gridStart=scheduleCalendarShift(start,-((first.getUTCDay()+6)%7)),total=Math.ceil(((first.getUTCDay()+6)%7+last.getUTCDate())/7)*7;
 return {start,end,days:Array.from({length:total},(_,i)=>scheduleCalendarShift(gridStart,i))};
}
function scheduleCalendarMove(view,anchor,step){
 const range=scheduleCalendarRange(view,anchor);if(!range||![-1,1].includes(step))return "";
 if(view==="week")return scheduleCalendarShift(range.start,7*step);
 const d=scheduleCalendarDate(range.start);d.setUTCMonth(d.getUTCMonth()+step);return d.toISOString().slice(0,10);
}
function scheduleCalendarSelection(view,anchor,today){
 const range=scheduleCalendarRange(view,anchor),now=scheduleCalendarDate(today);if(!range||!now)return today;
 if(range.end<today)return today;return anchor<today?today:anchor;
}
function scheduleCalendarCounts(rows){const counts=new Map();for(const row of rows){if(scheduleCalendarDate(row.date))counts.set(row.date,(counts.get(row.date)||0)+1);}return counts;}

function isManagementMember(member){return member?.isManagement===true;}
function managementMembers(talents){
 const order=t=>/^[1-9][0-9]{0,3}$/.test(String(t.managementSortOrder??""))?Number(t.managementSortOrder):Infinity;
 return (Array.isArray(talents)?talents:[]).filter(t=>t?.published===true&&t.isRetired!==true&&isManagementMember(t)&&typeof t.id==="string"&&/^[A-Za-z0-9_-]+$/.test(t.id)&&typeof t.name==="string"&&t.name.trim()).sort((a,b)=>order(a)-order(b)||0);
}
// Member palette: retain the exact registered color for decoration; derive readable text.
function memberPalette(value){
 const base=typeof value==="string"&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():"#666666";
 const rgb=[1,3,5].map(i=>parseInt(base.slice(i,i+2),16));
 const hex=v=>"#"+v.map(n=>Math.round(n).toString(16).padStart(2,"0")).join("");
 const mix=(target,f)=>rgb.map((n,i)=>Math.round(n*(1-f)+target[i]*f));
 const luminance=v=>v.map(n=>{const s=n/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4}).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
 const soft=mix([255,255,255],.88),surface=mix([255,255,255],.96),border=mix([255,255,255],.68);
 // Use the darkest required variant across white and the most saturated text background.
 const backgroundL=Math.min(luminance(soft),luminance(surface)),contrast=v=>(backgroundL+.05)/(luminance(v)+.05);
 let ink=rgb.slice();
 for(let i=1;contrast(ink)<4.5&&i<=20;i++)ink=mix([0,0,0],i/20);
 return {base,soft:hex(soft),surface:hex(surface),border:hex(border),ink:hex(ink),strong:hex(mix([0,0,0],.18))};
}
function applyMemberPalette(el,value){
 const p=memberPalette(value);
 for(const [key,color] of Object.entries(p))el.style.setProperty("--member-"+(key==="base"?"color":key),color);
 return p;
}
// Keep the array return contract for static defaults and CMS preview.
const failedDatasets=new Set();
async function loadData(file){
 if(previewData&&Object.prototype.hasOwnProperty.call(previewData,file)&&Array.isArray(previewData[file])){failedDatasets.delete(file);return previewData[file]}
 try{
  const r=await fetch(file,{cache:"no-cache"});if(!r.ok)throw new Error("data");
  const data=await r.json();if(!Array.isArray(data))throw new Error("Invalid dataset");
  failedDatasets.delete(file);return data;
 }catch{failedDatasets.add(file);return []}
}
function datasetFailed(file){return failedDatasets.has(file)}
function displayPublicRecord(kind,record){return localizedPublicRecord(kind,record,publicLanguage)}
function displayPublicMembers(records){return records.map(normalizedMemberProfile).map(t=>displayPublicRecord("talents",t))}
function contentLanguage(kind,record,key){return translatedContentValue(kind,originalPublicRecord(record),key,publicLanguage)?publicLanguage:"ja"}
async function loadPublicData(file){const rows=await loadData(file),kind=file.match(/^data\/(talents|news|schedule|home|settings)\.json$/)?.[1];return kind==="talents"?displayPublicMembers(rows):kind?rows.map(row=>displayPublicRecord(kind,row)):rows}

/* Phase 2-A: public CMS contract v1. */
const RENEWAL_CMS_SECTIONS=Object.freeze(["hero","banners","today","events","members","news","schedule","projects","contents","about","join"]);
const RENEWAL_CMS_REQUIRED=Object.freeze(["hero","members","news","schedule","join"]);
const RENEWAL_CMS_THEMES=Object.freeze(["spring","summer","autumn","winter"]);
const RENEWAL_CMS_LINKS=Object.freeze(["projects.html","events.html","index.html","talents.html","schedule.html","news.html","anniversary.html","about.html","audition.html","contact.html","policy.html","favorites.html","search.html","activity.html","contents.html"]);
const cmsObject=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
const cmsKeys=(v,keys)=>cmsObject(v)&&Object.keys(v).every(k=>keys.includes(k));
const cmsText=(v,max)=>typeof v==="string"&&v.trim().length>0&&v.length<=max;
const cmsId=v=>typeof v==="string"&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(v);
function cmsTimestamp(value){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value))return NaN;
 const n=Date.parse(value);
 return Number.isFinite(n)&&new Date(n).toISOString()===value.replace("Z",".000Z")?n:NaN;
}
function cmsWindow(item){const start=cmsTimestamp(item.startAt),end=cmsTimestamp(item.endAt);return Number.isFinite(start)&&Number.isFinite(end)&&start<end}
function cmsSafeLink(v){
 if(typeof v!=="string"||v.length>2048||/[\s\\\u0000-\u001f\u007f]/.test(v))return false;
 if(RENEWAL_CMS_LINKS.includes(v))return true;
 if(!/^https:\/\/[^/]/i.test(v))return false;
 try{const u=new URL(v);return u.protocol==="https:"&&!!u.hostname&&!u.username&&!u.password}catch{return false}
}
function cmsSafeImage(v){return typeof v==="string"&&/^assets\/images\/home\/[A-Za-z0-9_-]+\.(png|jpg|webp|gif)$/.test(v)}
function renewalCmsError(config){
 if(config===undefined)return "";
 if(!cmsKeys(config,["version","layout","banners","themes"])||config.version!==1)return "CMS設定の形式またはバージョンが不正です。";
 if(config.layout!==undefined){
  const l=config.layout;
  if(!cmsKeys(l,["order","hidden"])||!Array.isArray(l.order)||!Array.isArray(l.hidden)||l.order.length!==RENEWAL_CMS_SECTIONS.length||new Set(l.order).size!==l.order.length||l.order.some(k=>!RENEWAL_CMS_SECTIONS.includes(k))||l.order[0]!=="hero"||new Set(l.hidden).size!==l.hidden.length||l.hidden.some(k=>!RENEWAL_CMS_SECTIONS.includes(k)||RENEWAL_CMS_REQUIRED.includes(k)))return "TOP構成が不正です。必須導線は非表示にできません。";
 }
 if(config.banners!==undefined){
  if(!Array.isArray(config.banners)||config.banners.length>12)return "バナーは最大12件です。";
  const ids=new Set();
  for(const b of config.banners){
   if(!cmsKeys(b,["id","title","alt","image","url","sortOrder","startAt","endAt","published"])||!cmsId(b.id)||ids.has(b.id)||b.published!==true||!cmsText(b.title,120)||!cmsText(b.alt,200)||!cmsSafeImage(b.image)||!cmsSafeLink(b.url)||!Number.isInteger(b.sortOrder)||b.sortOrder<0||b.sortOrder>9999||!cmsWindow(b))return "公開承認済みバナーの項目・画像・リンク・期間を確認してください。";
   ids.add(b.id);
  }
 }
 if(config.themes!==undefined){
  if(!Array.isArray(config.themes)||config.themes.length>12)return "季節テーマは最大12件です。";
  const ids=new Set(),windows=[];
  for(const t of config.themes){
   if(!cmsKeys(t,["id","theme","startAt","endAt","published"])||!cmsId(t.id)||ids.has(t.id)||t.published!==true||!RENEWAL_CMS_THEMES.includes(t.theme)||!cmsWindow(t))return "公開承認済み季節テーマの種類・期間を確認してください。";
   ids.add(t.id);windows.push([cmsTimestamp(t.startAt),cmsTimestamp(t.endAt)]);
  }
  windows.sort((a,b)=>a[0]-b[0]);
  if(windows.some((w,i)=>i>0&&w[0]<windows[i-1][1]))return "季節テーマの適用期間が重複しています。";
 }
 return "";
}
function renewalCmsConfiguration(settings,now=Date.now()){
 const result={version:1,configured:false,layout:{order:[...RENEWAL_CMS_SECTIONS],hidden:[]},banners:[],theme:"default"};
 if(!Array.isArray(settings)||!Number.isFinite(now))return result;
 const published=settings.filter(s=>s?.published===true);
 if(published.length!==1)return result;
 const c=published[0].renewalCms;
 if(c===undefined||renewalCmsError(c))return result;
 result.configured=true;
 if(c.layout)result.layout={order:[...c.layout.order],hidden:[...c.layout.hidden]};
 const active=x=>cmsTimestamp(x.startAt)<=now&&now<cmsTimestamp(x.endAt);
 result.banners=(c.banners||[]).filter(active).map(b=>({...b})).sort((a,b)=>a.sortOrder-b.sortOrder||(a.id<b.id?-1:a.id>b.id?1:0));
 result.theme=(c.themes||[]).find(active)?.theme||"default";
 return result;
}
async function loadRenewalCmsConfiguration(now=Date.now()){return renewalCmsConfiguration(await loadPublicData("data/settings.json"),now)}

/* Official X: public profile only, no remote requests before visitor consent. */
function officialXProfile(value){
 if(typeof value!=="string"||!/^https:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/[A-Za-z0-9_]{1,15}\/?$/i.test(value))return "";
 const id=new URL(value).pathname.split("/")[1];
 if(["home","explore","search","settings","messages","notifications","compose","intent","i","login","signup","share","privacy","tos","help","about","download","jobs"].includes(id.toLowerCase()))return "";
 return "https://x.com/"+id;
}
function officialXError(item){
 if(item.officialXUrl!==undefined&&item.officialXUrl!==""&&!officialXProfile(item.officialXUrl))return "公式Xは公開プロフィールのHTTPS URLを入力してください。";
 if(item.officialXEmbed!==undefined&&typeof item.officialXEmbed!=="boolean")return "公式Xの埋め込み設定が不正です。";
 if(item.officialXEmbed===true&&!officialXProfile(item.officialXUrl))return "タイムライン表示には公式XのURLが必要です。";
 return "";
}


function cmsJstInput(value){
 const n=cmsTimestamp(value);return Number.isFinite(n)?new Date(n+9*3600000).toISOString().slice(0,19):"";
}
function cmsJstToUtc(value){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value))return "";
 const normalized=value.length===16?value+":00":value,n=cmsTimestamp(normalized+"Z");
 if(!Number.isFinite(n))return "";
 return new Date(n-9*3600000).toISOString().replace(".000Z","Z");
}
function cmsBannersForSave(config,rows){
 const copy=config===undefined?undefined:JSON.parse(JSON.stringify(config));
 if(rows===undefined)return copy;
 if(!rows.length){if(copy){delete copy.banners;if(Object.keys(copy).length===1&&copy.version===1)return undefined}return copy}
 return {...(copy||{version:1}),banners:rows.map(b=>({...b}))};
}


function cmsThemesForSave(config,rows){
 const copy=config===undefined?undefined:JSON.parse(JSON.stringify(config));
 if(rows===undefined)return copy;
 if(!rows.length){if(copy){delete copy.themes;if(Object.keys(copy).length===1&&copy.version===1)return undefined}return copy}
 return {...(copy||{version:1}),themes:rows.map(t=>({...t}))};
}

/* End Phase 2-A public CMS contract. */

/* Phase 2-B: TOP layout and public schedule selection. */
function renewalHomeLayout(settings,legacy){
 const resolved=renewalCmsConfiguration(settings),published=Array.isArray(settings)?settings.filter(x=>x?.published===true):[];
 const explicit=resolved.configured&&!!published[0]?.renewalCms?.layout;
 const keys={news:"News",schedule:"Schedule",members:"Members",about:"About",join:"Join"};
 // Old hide settings remain effective until the operator explicitly adopts the new layout.
 return {explicit,order:resolved.layout.order,hidden:explicit?resolved.layout.hidden:resolved.layout.order.filter(k=>keys[k]&&legacy?.["hide"+keys[k]]===true)};
}
function renewalHomeToday(schedule,talents,day){
 return (Array.isArray(schedule)?schedule:[]).filter(s=>s?.date===day&&scheduleIsPublic(s,talents)).sort(comparePublicSchedule);
}
function applyRenewalHomeLayout(main,layout){
 const sections=new Map([...main.children].filter(el=>el.dataset.cmsSection).map(el=>[el.dataset.cmsSection,el]));
 for(const key of layout.order){const el=sections.get(key);if(!el)continue;el.classList.toggle("cms-layout-hidden",layout.hidden.includes(key));main.append(el)}
 // A legacy notice stays immediately below the hero, regardless of section ordering.
 const notice=main.querySelector(":scope > .pop-home-notice");if(notice)sections.get("hero")?.after(notice);
 // Sharing is a utility, not a CMS-managed content section. Keep it below all reordered sections.
 const share=main.querySelector(":scope > .pop-page-share-wrap");if(share)main.append(share);
 main.dataset.cmsLayout=layout.explicit?"custom":"default";
}

const renewalBannerLabels={ja:["注目のお知らせ","詳細を見る"],en:["Featured announcements","View details"],ko:["주요 소식","자세히 보기"],"zh-Hant":["焦點公告","查看詳情"],"zh-Hans":["焦点公告","查看详情"],id:["Pengumuman pilihan","Lihat detail"],th:["ประกาศแนะนำ","ดูรายละเอียด"]};
function renderRenewalBanners(settings){
 const root=document.getElementById("home-banners");if(!root)return;
 const banners=renewalCmsConfiguration(settings).banners;root.replaceChildren();root.hidden=true;if(!banners.length)return;
 const words=renewalBannerLabels[publicLanguage]||renewalBannerLabels.ja;
 root.classList.add("pop-section","home-renewal-section");
 const wrap=document.createElement("div");wrap.className="container";const heading=document.createElement("h2");heading.id="home-banner-heading";heading.textContent=words[0];root.setAttribute("aria-labelledby",heading.id);
 const grid=document.createElement("div");grid.className="home-banner-grid";
 for(const b of banners){
  const link=document.createElement("a");link.className="home-banner-card";link.dataset.bannerId=b.id;link.href=b.url;
  if(/^https:\/\//i.test(b.url)){link.target="_blank";link.rel="noopener noreferrer"}else if(publicLanguage!=="ja")link.href=publicLanguageUrl(new URL(b.url,location.href),publicLanguage).href;
  const img=document.createElement("img");img.src=b.image;img.alt=b.alt;img.loading="lazy";img.decoding="async";img.addEventListener("error",()=>{img.hidden=true},{once:true});
  const title=document.createElement("strong");title.textContent=b.title;const action=document.createElement("small");action.textContent=words[1]+" →";link.append(img,title,action);grid.append(link);
 }
 wrap.append(heading,grid);root.append(wrap);root.hidden=false;addPublicRail(grid);
}

const renewalHomeLabels={
 ja:["本日の配信予定","本日の配信予定はありません。","時刻未定","配信予定","日本時間"],
 en:["Today's streams","No streams scheduled today.","Time TBA","Scheduled stream","JST"],
 ko:["오늘의 방송 일정","오늘 예정된 방송이 없습니다.","시간 미정","방송 예정","일본 시간"],
 "zh-Hant":["今日直播預定","今天沒有直播預定。","時間未定","直播預定","日本時間"],
 "zh-Hans":["今日直播预定","今天没有直播预定。","时间未定","直播预定","日本时间"],
 id:["Jadwal hari ini","Tidak ada siaran terjadwal hari ini.","Waktu belum ditentukan","Jadwal siaran","Waktu Jepang"],
 th:["ตารางไลฟ์วันนี้","วันนี้ไม่มีไลฟ์ตามกำหนดการ","ยังไม่ระบุเวลา","ไลฟ์ตามกำหนดการ","เวลาญี่ปุ่น"]
};


function cardTalent(t){return `<article class="card"><div class="talent-art">${escapeHtml(t.name?.slice(0,1)||"P")}</div><div class="card-body"><h3>${escapeHtml(t.name)}</h3><p>${escapeHtml(t.catchphrase||(!t.hiddenSections?.includes?.("bio")?normalizedMemberProfile(t).bio:"")||"プロフィール準備中です。")}</p><p style="margin-top:14px"><a class="text-link" href="talent.html?id=${encodeURIComponent(t.id)}">プロフィールを見る →</a></p></div></article>`}
function escapeHtml(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

/* Progressive one-time section motion: never hide content. */
(()=>{
 const main=document.querySelector("main");
 if(!main||current==="admin.html"||!window.IntersectionObserver)return;
 const preference=matchMedia("(prefers-reduced-motion: reduce)");
 const selector=".pop-section,.pop-brand-panel,.pop-brand-intro,.audition-section,.contact-section,.profile-section,.pop-day-group,.news-card,.pop-member-card";
 const seen=new WeakSet();let observer=null,mutations=null;
 function stop(){
  observer?.disconnect();mutations?.disconnect();observer=null;mutations=null;
  main.querySelectorAll(".pop-reveal-active").forEach(el=>el.classList.remove("pop-reveal-active"));
 }
 function start(){
  if(preference.matches||observer)return;
  observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
    if(!entry.isIntersecting||preference.matches||!entry.target.isConnected)continue;
    observer?.unobserve(entry.target);
    if(seen.has(entry.target))continue;seen.add(entry.target);
    if(entry.target.contains(document.activeElement))continue;
    entry.target.classList.add("pop-reveal-active");
    const clear=()=>entry.target.classList.remove("pop-reveal-active");
    entry.target.addEventListener("animationend",clear,{once:true});
    entry.target.addEventListener("animationcancel",clear,{once:true});
   }
  },{threshold:0,rootMargin:"0px 0px -16px 0px"});
  const scan=root=>{if(root.nodeType!==1||!observer)return;for(const node of [...(root.matches(selector)?[root]:[]),...root.querySelectorAll(selector)]){if(seen.has(node)||node.closest(".pop-section")&&!node.matches(".pop-section"))continue;observer.observe(node)}};
  scan(main);
  if(window.MutationObserver){mutations=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)scan(node)});mutations.observe(main,{childList:true,subtree:true})}
 }
 preference.addEventListener("change",()=>{if(preference.matches)stop();else start()});
 start();
})();
/* Keep wide tables locally scrollable rather than hiding page overflow. */
if(current!=="admin.html"&&mainContent){
 for(const table of mainContent.querySelectorAll("table")){
  if(table.closest(".pop-table-scroll"))continue;
  const wrap=document.createElement("div");wrap.className="pop-table-scroll";
  table.before(wrap);wrap.append(table);
 }
}


const officialXLabels={
 ja:["ぽっぽー公式X","公式Xを見る","タイムラインを表示","表示するとXに接続します。","読み込めない場合は公式Xをご覧ください。"],
 en:["POPPŌ on X","Open official X","Show timeline","Showing the timeline connects to X.","If it is unavailable, open the official profile."],
 ko:["POPPŌ 공식 X","공식 X 보기","타임라인 표시","표시하면 X에 연결됩니다.","표시되지 않으면 공식 X를 확인하세요."],
 "zh-Hant":["POPPŌ 官方 X","查看官方 X","顯示時間軸","顯示時將連線至 X。","若無法顯示，請查看官方 X。"],
 "zh-Hans":["POPPŌ 官方 X","查看官方 X","显示时间线","显示时将连接至 X。","若无法显示，请查看官方 X。"],
 id:["X resmi POPPŌ","Buka X resmi","Tampilkan linimasa","Menampilkan linimasa akan terhubung ke X.","Jika tidak tersedia, buka profil resmi."],
 th:["X ทางการของ POPPŌ","เปิด X ทางการ","แสดงไทม์ไลน์","การแสดงไทม์ไลน์จะเชื่อมต่อกับ X","หากไม่แสดง โปรดเปิดโปรไฟล์ทางการ"]
};
function renderOfficialX(settings){
 const root=document.getElementById("home-official-x");if(!root||!Array.isArray(settings))return;
 const active=settings.filter(x=>x?.published===true);if(active.length!==1)return;
 const item=active[0],href=officialXProfile(item.officialXUrl);if(!href||officialXError(item))return;
 const words=officialXLabels[publicLanguage]||officialXLabels.ja;
 const head=document.createElement("h3");head.id="home-official-x-title";head.textContent=words[0];
 const link=document.createElement("a");link.className="pop-link outline";link.href=href;link.target="_blank";link.rel="noopener noreferrer";link.textContent=words[1]+" ↗";
 const handle=document.createElement("p");handle.className="home-official-x-handle";handle.textContent="@"+href.split("/").pop();
 root.replaceChildren(head,handle,link);root.hidden=false;
 if(item.officialXEmbed!==true)return;
 const note=document.createElement("p");note.className="home-official-x-note";note.textContent=words[3];
 const button=document.createElement("button");button.type="button";button.className="btn secondary";button.textContent=words[2];
 const frame=document.createElement("div");frame.className="home-official-x-timeline";frame.hidden=true;
 root.append(note,button,frame);
 button.onclick=()=>{
  button.disabled=true;frame.hidden=false;note.textContent=words[4];
  const timeline=document.createElement("a");timeline.className="twitter-timeline";timeline.href=href;timeline.textContent=words[1];timeline.dataset.height="420";timeline.dataset.theme=document.documentElement.dataset.poppooColorScheme==="dark"?"dark":"light";timeline.dataset.dnt="true";frame.append(timeline);
  if(window.twttr?.widgets?.load){window.twttr.widgets.load(frame);return}
  const script=document.createElement("script");script.src="https://platform.twitter.com/widgets.js";script.async=true;script.onerror=()=>{frame.hidden=true};document.head.append(script);
 };
}


/* D08: seasonal palette independent of D09 appearance preference. */
function applyRenewalSeason(settings){
 if(document.documentElement.dataset.poppooDesign!=="renewal")return;
 const update=()=>{
  const theme=renewalCmsConfiguration(settings).theme;
  document.documentElement.dataset.poppooSeason=theme;
 };
 update();
 window.addEventListener("focus",update);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)update()});
 // Keep a long-open page synchronized across scheduled boundaries.
 window.setInterval(()=>{if(!document.hidden)update()},60000);
}


/* Phase 2-E: new headings translated without changing existing policy text. */
const publicInfoLabels={
 ja:["サイト利用ガイドライン","ページ内のご案内","参加前にご確認ください","沿革","架空事務所 ぽっぽー設立","カテゴリーから探す","すべて"],
 en:["Site usage guidelines","On this page","Before joining","History","Poppoo established","Browse by category","All"],
 ko:["사이트 이용 가이드라인","페이지 안내","참가 전 확인 사항","연혁","POPPŌ 설립","카테고리별 검색","전체"],
 "zh-Hant":["網站使用指南","頁面導覽","參加前請確認","沿革","POPPŌ 成立","依類別瀏覽","全部"],
 "zh-Hans":["网站使用指南","页面导航","参加前请确认","沿革","POPPŌ 成立","按类别浏览","全部"],
 id:["Panduan penggunaan situs","Dalam halaman ini","Sebelum bergabung","Sejarah","POPPŌ didirikan","Telusuri kategori","Semua"],
 th:["แนวทางการใช้เว็บไซต์","ภายในหน้านี้","ก่อนเข้าร่วม","ประวัติ","ก่อตั้ง POPPŌ","ค้นหาตามหมวดหมู่","ทั้งหมด"]
};
function publicInfoLabel(key){const keys=["guidelines","pageIndex","beforeJoin","history","established","browseCategory","all"];return (publicInfoLabels[publicLanguage]||publicInfoLabels.ja)[keys.indexOf(key)]||key}
for(const el of document.querySelectorAll("[data-info-label]"))el.textContent=publicInfoLabel(el.dataset.infoLabel);

/* Optional public site settings; static content remains the default. */
(async()=>{
 if(current==="admin.html")return;
 const settings=await loadPublicData("data/settings.json");applyRenewalSeason(settings);if(current==="index.html")renderOfficialX(settings);
 const s=settings.find(x=>x?.published===true);if(!s)return;
 const set=(selector,key)=>{const el=document.querySelector(selector);if(el&&typeof s[key]==="string"&&s[key].trim()){el.textContent=s[key];el.lang=contentLanguage("settings",s,key);el.style.whiteSpace="pre-line"}};
 if(current==="about.html"){
 const fields={"運営者名":"operator","代表者":"representative","盛り上げ会長":"chair","設立・活動開始":"founded","活動拠点":"base"};
 document.querySelectorAll(".about-overview .info-box").forEach(el=>{const label=el.querySelector("strong"),key=Object.keys(fields).find(k=>publicText(k)===label?.textContent),field=fields[key];if(field&&typeof s[field]==="string"&&s[field].trim()){const value=document.createElement("span");value.textContent=s[field];value.lang=contentLanguage("settings",s,field);el.replaceChildren(label,value)}});
 set(".about-lead","aboutLead");
 set("#about-community .about-policy-intro","communityPolicy");
 }
 const url=key=>{try{const u=new URL(s[key]);return u.protocol==="https:"&&!u.username&&!u.password?u.href:""}catch{return ""}};
 const link=(el,href,label)=>{const a=document.createElement("a");a.className="pop-link";a.href=href;a.target="_blank";a.rel="noopener noreferrer";a.textContent=publicText(label);el.append(a)};
 if(current==="audition.html"){
 set(".audition-lead p","joinIntro");
 const list=document.querySelector(".audition-checklist");if(list&&s.requirements?.trim()){list.replaceChildren(...s.requirements.split(/\r?\n/).filter(v=>v.trim()).map(v=>{const li=document.createElement("li");li.textContent=v;li.lang=contentLanguage("settings",s,"requirements");return li}))}
 const href=url("applicationUrl"),box=document.querySelector(".audition-status");if(href&&box){const p=document.createElement("p");p.textContent=publicText("参加申込みは下記の外部窓口からご確認ください。");box.replaceChildren(p);link(box,href,"応募窓口へ");}
 }
 if(current==="contact.html"){const href=url("contactUrl"),box=document.querySelector(".contact-status");if(href&&box){const p=document.createElement("p");p.textContent=publicText("お問い合わせは下記の外部窓口をご利用ください。");box.replaceChildren(p);link(box,href,"お問い合わせ窓口へ");}}
 if(current==="index.html"&&publicLanguage!=="ja"){
 const title=translatedContentValue("settings",originalPublicRecord(s),"seoTitle",publicLanguage),description=translatedContentValue("settings",originalPublicRecord(s),"seoDescription",publicLanguage);
 if(title)document.title=title;if(description){const meta=document.querySelector('meta[name="description"]');if(meta)meta.content=description}
 }
 set(".pop-footer .footer-grid>div:first-child p","footerText");if(s.footerText?.trim()){const customFooter=document.querySelector(".pop-footer .footer-grid>div:first-child p");if(customFooter)customFooter.lang=contentLanguage("settings",s,"footerText")}
})();


// Public navigation and catalogue. Keep the CMS member-work contract unchanged.
const catalogWords={
 ja:["グッズ","特集","詳細を見る","閉じる","販売ページへ","公式サイトへ","このカテゴリーにはまだ公開情報がありません。","前へ","次へ","すべて","一部の情報を取得できませんでした。","リンクをコピー","コピーしました"],
 en:["Goods","Special features","Details","Close","Visit store","Official page","No releases in this category yet.","Previous","Next","All","Some information is unavailable.","Copy link","Copied"],
 ko:["굿즈","특집","자세히 보기","닫기","판매 페이지","공식 사이트","이 카테고리에는 아직 공개된 정보가 없습니다.","이전","다음","전체","일부 정보를 불러오지 못했습니다.","링크 복사","복사됨"],
 "zh-Hant":["周邊商品","特輯","查看詳情","關閉","購買頁面","官方網站","此分類尚無公開資訊。","上一個","下一個","全部","部分資訊暫時無法取得。","複製連結","已複製"],
 "zh-Hans":["周边商品","专题","查看详情","关闭","购买页面","官方网站","此分类暂无公开信息。","上一个","下一个","全部","部分信息暂时无法获取。","复制链接","已复制"],
 id:["Merchandise","Spesial","Detail","Tutup","Ke toko","Situs resmi","Belum ada rilis dalam kategori ini.","Sebelumnya","Berikutnya","Semua","Beberapa informasi tidak tersedia.","Salin tautan","Disalin"],
 th:["สินค้า","พิเศษ","รายละเอียด","ปิด","ไปที่ร้านค้า","เว็บไซต์ทางการ","ยังไม่มีรายการในหมวดนี้","ก่อนหน้า","ถัดไป","ทั้งหมด","ไม่สามารถโหลดข้อมูลบางส่วนได้","คัดลอกลิงก์","คัดลอกแล้ว"]
};
function catalogText(i){return (catalogWords[publicLanguage]||catalogWords.ja)[i]}
function catalogLabel(k){return k==="goods"?catalogText(0):k==="special"?catalogText(1):publicText(MEMBER_WORK_CATEGORIES[k])}
function catalogLinks(){
 return [["VIDEOS","video"],["MUSIC","music"],["GOODS","goods"],["SPECIAL","special"]];
}
function publicTopLinks(inMenu){
 const bar=document.createElement(inMenu?"div":"nav");
 bar.className=inMenu?"air-channels":"air-top";
 bar.setAttribute("lang","en");
 const links=inMenu?[]:[["TOP","index.html"],["NEWS","news.html"],["ABOUT","about.html"],["TALENT","talents.html"],["SCHEDULE","schedule.html"],["EVENTS","events.html"]];
 for(const [title,href] of [...links,...catalogLinks().map(([label,key])=>[label,"contents.html?category="+key])]){
  const a=document.createElement("a");a.textContent=title;a.href=href;
  if(href===(navCurrent==="contents.html"?"contents.html?category="+new URLSearchParams(location.search).get("category"):navCurrent))a.setAttribute("aria-current","page");
  bar.append(a);
 }
 return bar;
}
function publicCatalog(members,items,today){
 const result=publicMemberWorks(members,today);
 if(!scheduleCalendarDate(today)||!Array.isArray(items))return result;
 const people=new Map((Array.isArray(members)?members:[]).filter(t=>t?.published===true&&!t.isRetired&&!t.hiddenSections?.includes?.("works")&&/^[a-zA-Z0-9_-]{1,100}$/.test(t.id)&&typeof t.name==="string"&&t.name.trim()).map(t=>[t.id,t.name]));
 const seen=new Set(),duplicates=new Set();
 for(const row of items){if(seen.has(row?.id))duplicates.add(row?.id);seen.add(row?.id)}
 for(const row of items){
  if(!row||row.published!==true||duplicates.has(row.id)||!catalogLinks().some(([,k])=>row.category===k))continue;
  const {memberId,until,price,category,...record}=row;
  // Reuse existing identifier, date, thumbnail, HTTPS and text validation.
  if(memberWorkError({...record,category:"other"})||row.date>today)continue;
  if(until!==undefined&&(!scheduleCalendarDate(until)||until<today||until<row.date))continue;
  if(memberId!==undefined&&(!people.has(memberId)||typeof memberId!=="string"))continue;
  if(price!==undefined&&(category!=="goods"||typeof price!=="string"||!price.trim()||price.length>60))continue;
  result.push({...record,category,memberId:memberId||"",memberName:people.get(memberId)||"POPPŌ",official:true,price,until});
 }
 return result.sort((a,b)=>b.date.localeCompare(a.date));
}
function catalogId(w){return (w.official?"official":"member-"+w.memberId)+"."+w.id}
function catalogUrl(w){
 const query=new URLSearchParams();
 if(w.memberId)query.set("member",w.memberId);
 query.set("category",w.category);query.set("item",catalogId(w));
 return "contents.html?"+query;
}
function catalogCard(w,detail=false){
 const card=publicWorkCard(w);
 card.dataset.channel=w.category;
 for(const el of card.querySelectorAll(".work-card-media span,.work-card-meta span"))el.textContent=catalogLabel(w.category);
 const member=card.querySelector(".work-card-member");
 if(!w.memberId){const label=document.createElement("span");label.textContent=w.memberName;member.replaceWith(label)}
 const link=card.querySelector("a.btn");
 if(!detail){
  const direct=link.cloneNode(true);
  direct.className="text-link";
  if(w.category==="goods")direct.textContent=catalogText(4)+" ↗";
  if(w.category==="special")direct.textContent=catalogText(5)+" ↗";
  link.before(direct);
 }
 link.href=catalogUrl(w);link.removeAttribute("target");link.textContent=catalogText(2)+" →";
 if(w.price){const price=document.createElement("strong");price.textContent=w.price;link.before(price)}
 return card;
}
function addPublicRail(list){
 if(!list||list.children.length<2)return;
 list.classList.add("air-rail");
 const controls=document.createElement("div");controls.className="air-controls";
 const [back,next]=[-1,1].map(direction=>{
  const button=document.createElement("button");button.type="button";
  button.setAttribute("aria-label",catalogText(direction===1?8:7));button.textContent=direction===1?"→":"←";
  button.onclick=()=>list.scrollBy({left:direction*(list.children[1].offsetLeft-list.children[0].offsetLeft),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  controls.append(button);return button;
 });
 function update(){
  const end=list.scrollWidth-list.clientWidth;
  controls.hidden=end<2;back.disabled=list.scrollLeft<2;next.disabled=list.scrollLeft>=end-2;
 }
 list.after(controls);list.addEventListener("scroll",update,{passive:true});
 if(typeof ResizeObserver==="function")new ResizeObserver(update).observe(list);
 else window.addEventListener("resize",update);
 update();
}
function installHomeHighlights(layout){
 const target=document.getElementById("home-banners");
 if(!target||!target.hidden||layout?.hidden.includes("banners"))return;
 const wrap=document.createElement("div");wrap.className="air-picks";
 const list=document.createElement("div");wrap.append(list);
 for(const [label,key,link,mark] of [
  ["SCHEDULE","schedule","schedule.html","◷"],["AUDITION","join","audition.html","✦"],["ANNIVERSARY","anniversary","anniversary.html","♡"],
  ["PROJECTS","projects","projects.html","✺"],["FAVORITES","favorites","favorites.html","☆"]
 ]){
  if(layout?.hidden.includes(key))continue;
  const a=document.createElement("a");a.href=link;
  const small=document.createElement("small");small.lang="en";small.textContent=label;
  const strong=document.createElement("strong");strong.textContent=publicUiText(key,publicLanguage);
  const icon=document.createElement("span");icon.setAttribute("aria-hidden","true");icon.textContent=mark;
  a.append(small,strong,icon);list.append(a);
 }
 target.replaceChildren(wrap);target.hidden=false;
 addPublicRail(list);
}
