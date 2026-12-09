import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const site=read("assets/js/site.js"),css=read("assets/css/design-system.css");
const context=vm.createContext({location:new URL("https://example.invalid/index.html"),window:{},URL,URLSearchParams,Intl});
vm.runInContext("window.parent=window;",context);
vm.runInContext(site.slice(0,site.indexOf("function translateStaticPublic(root)")),context);
const languages=vm.runInContext("Object.keys(PUBLIC_LANGUAGES)",context);
const links=vm.runInContext("Object.values(renewalNavigation).flat()",context);
assert.equal(links.length,10);
assert.equal(new Set(links.map(x=>x[1])).size,10);
for(const [,path] of links)assert.ok(fs.existsSync(new URL("../"+path,import.meta.url)),path);
for(const lang of languages){
 const {html,fan,community}=vm.runInContext('({html:renewalNavContent("favorites.html",key=>publicUiText(key,'+JSON.stringify(lang)+')),fan:PUBLIC_UI['+JSON.stringify(lang)+'].fanNavigation,community:PUBLIC_UI['+JSON.stringify(lang)+'].communityNavigation})',context);
 assert.ok(html.includes(fan)&&html.includes(community));
 assert.ok(html.includes('href="favorites.html" aria-current="page"'));
 assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
 assert.equal((html.match(/data-current="true"/g)||[]).length,1);
 assert.equal((html.match(/<details /g)||[]).length,2);
}
assert.ok(site.includes('renewalNavContent(navCurrent,ui)')&&site.includes('renewalNavLink(item,navCurrent,ui)'));
assert.ok(site.includes('memberPortalLink("nav")')&&site.includes('memberPortalLink("footer")'));
assert.ok(site.includes('aria-controls="main-navigation"')&&site.includes('btn.setAttribute("aria-expanded",String(open))'));
assert.ok(site.includes('group.querySelector("summary")')||site.includes('openGroup.querySelector("summary").focus()'));
assert.ok(site.includes('matchMedia("(min-width:1281px)")')&&css.includes('@media(min-width:1281px)'));
assert.ok(css.includes('.pop-nav-group:not([open])')&&css.includes('min-height:44px'));
assert.ok(site.includes('if(footer&&current!=="admin.html")')&&site.includes('logo.src="assets/image/poppoo-logo.png"'));
console.log("PASS navigation routes, all seven languages, current page, disclosures, member login, breakpoint and CMS isolation");
