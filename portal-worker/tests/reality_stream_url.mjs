import test from "node:test";
import assert from "node:assert/strict";
import {normalizeRealityStreamUrl as normalize} from "../reality-stream-url.mjs";
test("accept observed viewer syntax, discard tracking",()=>{
 assert.equal(normalize("https://reality.app/viewer/123456789"),"https://reality.app/viewer/123456789");
 assert.equal(normalize(" https://reality.app/viewer/123456789/?s=fixture&_t=fixture "),"https://reality.app/viewer/123456789");
});
test("reject blank, spoofed, nonviewer, unsafe or ambiguous paths",()=>{
 for(const value of [null,42,"","http://reality.app/viewer/123","https://reality.app.evil.invalid/viewer/123","https://reality.app@evil.invalid/viewer/123","https://evil@reality.app/viewer/123","https://reality.app:443/viewer/123","https://reality.app/profile/123","https://reality.app/viewer/","https://reality.app/viewer/123#x","https://reality.app/viewer/%31","https://reality.app/viewer/123/../456","https://reality.app/viewer/123\\evil","https://reality.app/viewer/0","https://reality.app/viewer/123?x=\nfoo"])assert.equal(normalize(value),null,String(value));
});
