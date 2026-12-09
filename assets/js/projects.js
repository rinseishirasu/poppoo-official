(async()=>{
 const title=document.getElementById("projects-title"),status=document.getElementById("projects-status"),grid=document.getElementById("projects-grid");
 const labels={ja:["企画を読み込み中...","掲載中の公式企画はありません。","公式企画を取得できませんでした。"],en:["Loading projects…","No official projects are listed.","Could not load projects."],ko:["기획을 불러오는 중…","공개된 공식 기획이 없습니다.","기획을 불러올 수 없습니다."],"zh-Hant":["載入企劃中…","目前沒有公開企劃。","無法載入企劃。"],"zh-Hans":["载入企划中…","目前没有公开企划。","无法载入企划。"],id:["Memuat proyek…","Belum ada proyek resmi.","Gagal memuat proyek."],th:["กำลังโหลดโครงการ…","ยังไม่มีโครงการทางการ","โหลดโครงการไม่ได้"]}[publicLanguage];
 title.textContent=publicUiText("projects",publicLanguage);status.textContent=labels[0];
 const data=await loadPublicData("data/projects.json");
 if(datasetFailed("data/projects.json")){status.textContent=labels[2];return;}
 const rows=publicOfficialProjects(data,scheduleJstDay());status.textContent=rows.length?publicCount(rows.length):labels[1];grid.replaceChildren(...rows.map(publicProjectCard));
})().catch(()=>{document.getElementById("projects-status").textContent=publicText("取得できません");});
