import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const css=read("assets/css/design-system.css"),site=read("assets/js/site.js");
for(const token of ["@media(min-width:600px) and (max-width:1280px)","@media(max-width:599px)","grid-template-columns:minmax(0,1fr) 44px 44px","env(safe-area-inset-bottom,0px)","scroll-padding-top:calc(var(--public-header-height","font-size:16px;max-width:100%;min-width:0",".pop-table-scroll{max-width:100%;overflow-x:auto","@media(prefers-reduced-motion:reduce)","animation:none!important;transition:none!important","--pop-ui-motion-duration:220ms"])assert.ok(css.includes(token),token);
assert.doesNotMatch(css,/overflow-x:\s*hidden/);
for(const token of ['preference.addEventListener("change"','observer?.disconnect();mutations?.disconnect()','entry.target.contains(document.activeElement)','animationcancel','pop-table-scroll'])assert.ok(site.includes(token),token);
// Member cards use the same motion preference as the other TOP rails.
assert.match(read("assets/js/pages.js"),/addPublicRail\(homeT\)/);
const rail=site.slice(site.indexOf("function addPublicRail("),site.indexOf("function installHomeHighlights("));
assert.match(rail,/list\.scrollBy\([^\n]*matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\?"instant":"smooth"/);
new Function(site);
console.log("PASS responsive layout and motion contracts");
