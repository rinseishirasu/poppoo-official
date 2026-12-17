import test from "node:test";
import assert from "node:assert/strict";
import {verifySocialAnalytics} from "../../scripts/social-analytics-publication.mjs";
const script='const id="G-Z945P64FF8";';
const tag='<script defer src="assets/js/analytics-consent.js" data-poppoo-analytics="G-Z945P64FF8"></script>';
const read=async url=>url.endsWith(".js")?script:/contact|audition/.test(url)?"<html></html>":tag+"Google Analytics 4 同意した場合に限り 計測対象外";
test("public tags policy and exact deployed script",async()=>{assert.equal((await verifySocialAnalytics({readText:read,expectedScript:script})).verified,true)});
test("wrong tag duplicate tag direct Google load exclusions and script drift fail",async()=>{for(const change of [async u=>u.endsWith(".js")?"bad":read(u),async u=>u.endsWith("contact.html")?tag:read(u),async u=>u.endsWith("policy.html")?tag:read(u),async u=>u.endsWith("news.html")?tag+tag:read(u),async u=>u.endsWith("talents.html")?tag+"googletagmanager.com/gtag/js":read(u)])await assert.rejects(verifySocialAnalytics({readText:change,expectedScript:script}))});
