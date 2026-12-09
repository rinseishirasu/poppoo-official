(async()=>{
"use strict";
const $=id=>document.getElementById(id);
const calendar=$("anniversary-calendar"),home=$("home-anniversary-list");if(!calendar&&!home)return;
const [talents,settings]=await Promise.all([loadPublicData("data/talents.json"),loadPublicData("data/settings.json")]);
const today=scheduleJstDay(),[thisYear,thisMonth]=today.split("-").map(Number),records=anniversaryRecords(talents,settings);
const labels={birthday:publicText("誕生日"),debut:publicText("デビュー"),join:publicText("加入"),other:publicText("その他"),community:publicText("設立")};
const failed=datasetFailed("data/talents.json"),settingsFailed=datasetFailed("data/settings.json");
const make=(tag,className,value)=>{const el=document.createElement(tag);if(className)el.className=className;if(value!==undefined)el.textContent=value;return el};
const empty=(el,message)=>el.replaceChildren(make("p","empty-state",message));
const days=e=>Math.round((Date.parse(e.date)-Date.parse(today))/86400000);
function homeEventRow(e){
 const a=make("a","anniversary-event");a.href=e.href;
 const date=make("time","anniversary-event-date",e.date.replaceAll("-","/"));date.dateTime=e.date;
 const info=make("div","anniversary-event-info");info.append(make("span","anniversary-kind "+e.kind,labels[e.kind]),make("strong","",publicAnniversaryTitle(e)));if(e.shifted)info.append(make("small","anniversary-shift-note",publicText("2月29日の記念日（平年は3月1日）")));a.append(date,info);
 a.append(make("span","anniversary-countdown-label",publicDaysAway(days(e))));return a;
}
if(home){
 const upcoming=nextAnniversaryEvents(records,today);
 if(failed||settingsFailed){empty(home,publicText("一部の記念日情報を取得できませんでした。"));return}
 home.replaceChildren(...upcoming.slice(0,3).map(homeEventRow));if(!upcoming.length)empty(home,publicText("掲載中の記念日はありません。"));return;
}
const status=$("anniversary-status"),member=$("anniversary-member"),kind=$("anniversary-kind"),list=$("anniversary-list"),up=$("anniversary-upcoming");
const people=new Map(records.filter(e=>e.id).map(e=>[e.id,e.name]));
for(const [id,name] of people){const option=make("option","",name);option.value=id;member.append(option)}
const params=new URLSearchParams(location.search),id=params.get("member");if(people.has(id))member.value=id;
if([...kind.options].some(o=>o.value===params.get("kind")))kind.value=params.get("kind");
let year=thisYear,month=thisMonth;
function anniversaryMonthSelection(value){
 if(typeof value!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(value))return null;
 const [y,m]=value.split("-").map(Number);return y>=1900&&y<=9998?[y,m]:null;
}
const requestedMonth=anniversaryMonthSelection(params.get("month"));if(requestedMonth)[year,month]=requestedMonth;
const overview = $("anniversary-overview");
// Keep the month grid available on mobile; respect the visitor’s own collapse choice.
overview.open = true;
const viewLabels={ja:["表示形式","カレンダーと一覧","一覧のみ","表示する年月"],en:["View","Calendar and list","List only","Month and year"],ko:["보기 방식","달력과 목록","목록만","표시할 연월"],"zh-Hant":["顯示方式","日曆與列表","僅列表","顯示年月"],"zh-Hans":["显示方式","日历与列表","仅列表","显示年月"],id:["Tampilan","Kalender dan daftar","Daftar saja","Bulan dan tahun"],th:["รูปแบบการแสดง","ปฏิทินและรายการ","รายการเท่านั้น","เดือนและปี"]}[publicLanguage];
const viewSwitch=$("anniversary-view-switch"),bothButton=$("anniversary-view-both"),listButton=$("anniversary-view-list"),monthPicker=$("anniversary-month-picker");
viewSwitch.setAttribute("aria-label",viewLabels[0]);bothButton.textContent=viewLabels[1];listButton.textContent=viewLabels[2];$("anniversary-month-picker-label").textContent=viewLabels[3];
let view=params.get("view")==="list"?"list":"both",selectedDate="";
function applyView(){
 overview.hidden=view==="list";overview.parentElement.classList.toggle("anniversary-list-only",view==="list");bothButton.setAttribute("aria-pressed",String(view==="both"));listButton.setAttribute("aria-pressed",String(view==="list"));
}
bothButton.onclick=()=>{view="both";overview.open=true;applyView();syncUrl()};listButton.onclick=()=>{view="list";applyView();syncUrl()};
applyView();
monthPicker.addEventListener("change",()=>{const value=anniversaryMonthSelection(monthPicker.value);if(value){[year,month]=value;selectedDate="";renderMonth()}else monthPicker.value=dateKey(1).slice(0,7)});

const dateKey = day => [year, String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
const dateFormat = options => new Intl.DateTimeFormat(publicLanguage, {
  calendar: "gregory", timeZone: "UTC", month: "short", day: "numeric", weekday: "short", ...options
});
const monthlyDate = dateFormat();
const upcomingDate = dateFormat({year: "numeric"});
let filteredRecords = [];

function syncUrl() {
  const url = new URL(location.href);
  for (const [key, value] of [["member", member.value], ["kind", kind.value], ["month", dateKey(1).slice(0, 7)], ["view",view==="list"?"list":""]]) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== location.href) {
    // The calendar also runs in embedded previews where the URL can be read-only.
    try { history.replaceState(history.state, "", url.href) } catch {}
  }
}

function groupByDate(events) {
  const groups = new Map();
  for (const event of events) {
    if (!groups.has(event.date)) groups.set(event.date, []);
    groups.get(event.date).push(event);
  }
  return groups;
}

function markSelectedDate(){
 for(const button of calendar.querySelectorAll("button[data-anniversary-date]"))button.setAttribute("aria-pressed",String(button.dataset.anniversaryDate===selectedDate));
 for(const section of list.querySelectorAll("[data-anniversary-date]"))section.classList.toggle("anniversary-date-selected",section.dataset.anniversaryDate===selectedDate);
}
function focusDate(key) {
  const target = $("anniversary-date-" + Number(key.slice(8)));
  if (!target) return;
  selectedDate=key;markSelectedDate();
  target.focus({preventScroll: true});
  target.scrollIntoView({block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
}

function groupedEvent(event) {
  const link = make("a", "anniversary-member-event");
  link.href = event.href;
  link.append(make("strong", "anniversary-name", event.name),
    make("span", "anniversary-kind " + event.kind, publicAnniversaryLabel(event)));
  if (event.shifted) link.append(make("small", "anniversary-shift-note", publicText("2月29日の記念日（平年は3月1日）")));
  return link;
}

function dateGroup(key, events, isUpcoming) {
  const section = make("section", "anniversary-date-group");
  const header = make("div", "anniversary-date-header");
  const heading = make(isUpcoming ? "h3" : "h4");
  const formatter = isUpcoming ? upcomingDate : monthlyDate;
  const time = make("time", "", formatter.format(new Date(key + "T00:00:00Z")));
  time.dateTime = key;
  heading.append(time);
  header.append(heading);
  if (isUpcoming) {
    header.append(make("span", "anniversary-countdown-label", publicDaysAway(days(events[0]))));
  } else {
    section.id = "anniversary-date-" + events[0].day;
    section.dataset.anniversaryDate=key;
    section.tabIndex = -1;
    heading.id = section.id + "-heading";
    section.setAttribute("aria-labelledby", heading.id);
    if (key === today) header.append(make("span", "anniversary-countdown-label", publicText("本日")));
  }
  section.append(header, ...events.map(groupedEvent));
  if (isUpcoming) {
    const jump = make("button", "anniversary-jump", publicText("カレンダーで見る"));
    jump.type = "button";
    jump.addEventListener("click", () => {
      [year, month] = key.split("-").map(Number);
      renderMonth();
      focusDate(key);
    });
    section.append(jump);
  }
  return section;
}

function monthGrid(groups) {
  const table = make("table", "anniversary-table");
  table.setAttribute("aria-label", publicMonth(year, month) + " " + publicText("カレンダー"));
  const week = table.createTHead().insertRow();
  for (const day of ["日", "月", "火", "水", "木", "金", "土"]) {
    const cell = make("th", "", publicText(day));
    cell.scope = "col";
    week.append(cell);
  }
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const body = table.createTBody();
  for (let offset = 0; offset < first + last; offset += 7) {
    const row = body.insertRow();
    for (let column = 0; column < 7; column++) {
      const cell = row.insertCell();
      const day = offset + column - first + 1;
      if (day < 1 || day > last) continue;
      const key = dateKey(day);
      const events = groups.get(key);
      const number = make(events ? "button" : "span", "anniversary-day", day);
      if (key === today) {
        number.classList.add("is-today");
        number.setAttribute("aria-current", "date");
      }
      if (events) {
        number.type = "button";
        number.dataset.anniversaryDate=key;
        number.setAttribute("aria-pressed",String(key===selectedDate));
        const count = make("span", "anniversary-day-count", events.length);
        count.setAttribute("aria-hidden", "true");
        number.append(count);
        number.setAttribute("aria-label", publicDateLabel(key, true) + " · " + events.map(publicAnniversaryTitle).join(" / "));
        number.addEventListener("click", () => focusDate(key));
      }
      cell.append(number);
    }
  }
  return table;
}

function renderMonth() {
  const events = filteredRecords.map(record => anniversaryOccurrence(record, year))
    .filter(event => event && event.month === month)
    .sort((a, b) => a.day - b.day || a.name.localeCompare(b.name, "ja"));
  const groups = groupByDate(events);
  if(!groups.has(selectedDate))selectedDate="";
  $("anniversary-month").textContent = publicMonth(year, month);
  monthPicker.value=dateKey(1).slice(0,7);
  const count = publicCount(events.length, "anniversaries");
  status.textContent = failed || settingsFailed ? publicText("一部の記念日情報を取得できませんでした。") + " " + count : count;
  calendar.replaceChildren(monthGrid(groups));
  list.replaceChildren(...Array.from(groups, ([key, items]) => dateGroup(key, items, false)));
  if (!events.length) empty(list, publicText("選択した月の記念日はありません。"));
  markSelectedDate();
  $("anniversary-prev").disabled = year === 1900 && month === 1;
  $("anniversary-next").disabled = year === 9998 && month === 12;
  syncUrl();
}

function applyFilters() {
  filteredRecords = records.filter(record => (!member.value || record.id === member.value)
    && (!kind.value || record.kind === kind.value));
  $("anniversary-filter-note").textContent = [people.get(member.value), kind.value && kind.selectedOptions[0].textContent]
    .filter(Boolean).join(" / ");
  $("anniversary-reset").disabled = !member.value && !kind.value;
  const groups = Array.from(groupByDate(nextAnniversaryEvents(filteredRecords, today))).slice(0, 3);
  up.replaceChildren(...groups.map(([key, items]) => dateGroup(key, items, true)));
  if (!groups.length) empty(up, publicText("対象の記念日はありません。"));
  renderMonth();
}

function move(delta) {
  const target = new Date(Date.UTC(year, month - 1 + delta, 1));
  year = target.getUTCFullYear();
  month = target.getUTCMonth() + 1;
  renderMonth();
}
$("anniversary-prev").addEventListener("click", () => move(-1));
$("anniversary-next").addEventListener("click", () => move(1));
$("anniversary-today").addEventListener("click", () => { year = thisYear; month = thisMonth; renderMonth() });
member.addEventListener("change", applyFilters);
kind.addEventListener("change", applyFilters);
$("anniversary-reset").addEventListener("click", () => { member.value = ""; kind.value = ""; applyFilters(); member.focus() });
applyFilters();
})().catch(()=>{const el=document.getElementById("anniversary-status")||document.getElementById("home-anniversary-list");if(el)el.textContent=publicText("記念日を取得できませんでした。ページを再読み込みしてください。")});
