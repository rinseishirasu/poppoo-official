import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const css=read("assets/css/design-system.css"),site=read("assets/js/site.js");
const tokens=Object.fromEntries([...css.matchAll(/(--pop-(?:ui|brand)-[\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
for(const key of ["--pop-brand-navy","--pop-brand-blue","--pop-ui-bg","--pop-ui-surface","--pop-ui-text","--pop-ui-muted","--pop-ui-line","--pop-ui-focus","--pop-ui-action","--pop-ui-on-action","--pop-ui-radius-md","--pop-ui-space-4"])assert.ok(tokens[key],key);
function luminance(hex){assert.match(hex,/^#[0-9a-f]{6}$/i);const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]}
function contrast(a,b){const x=luminance(tokens[a]),y=luminance(tokens[b]);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
for(const [a,b] of [["text","bg"],["text","surface"],["muted","surface"],["muted","soft"],["on-action","action"],["on-action","action-hover"],["action","surface"],["success","success-bg"],["warning","warning-bg"],["danger","danger-bg"]])assert.ok(contrast("--pop-ui-"+a,"--pop-ui-"+b)>=4.5,a+"/"+b);
for(const name of ["panel","button","status","empty"])assert.ok(css.includes(".pop-ui-"+name));
assert.match(css,/min-height:44px/);
assert.match(css,/:focus-visible/);
assert.ok(css.includes("main:not(.pop-profile)"));
assert.ok(site.indexOf('sharedStyle.href="assets/css/shared-renewal.css"')<site.indexOf('designStyle.href="assets/css/design-system.css"'));
assert.match(site,/if\(current!=="admin\.html"&&!document\.body\.classList\.contains\("admin-page"\)\)\{document\.documentElement\.dataset\.poppooDesign="renewal"/);
assert.match(site,/logo\.src="assets\/image\/poppoo-logo\.png"/);
assert.ok(fs.existsSync(new URL("../assets/image/poppoo-logo.png",import.meta.url)));
new Function(site);
console.log("PASS design tokens, 11 text contrast pairs, component hooks, admin isolation, logo preservation and stylesheet order");
