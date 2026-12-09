// Client-only optional resizing. No image data leaves the device before submit.
export const compressionLimits=Object.freeze({"/avatars/upload":524288,"/events/save":524288,"/admin/events/add":524288,"/admin/events/edit":524288,"/admin/events/master-image-save":524288,"/admin/achievements/image-save":131072,"/admin/member-support/resources/image-save":5242880,"/admin/cms-media/upload":5242880});
const logic=String.raw`(()=>{
 const mimeTypes=["image/png","image/jpeg","image/webp"];
 for(const form of document.querySelectorAll("form")){
 const path=new URL(form.action,location.href).pathname,profile=path==="/media/upload"||path==="/admin/media/proxy-upload";
 if(!profile&&!Object.hasOwn(limits,path))continue;
 const input=form.querySelector('input[type=file][name=image]');if(!input)continue;
 const slot=form.querySelector("[name=slot]"),maxSize=()=>profile?(slot?.value==="icon"?2097152:5242880):limits[path];
 let compress=form.querySelector("[data-compress]"),status=form.querySelector("[data-compress-status]"),preview=form.querySelector("[data-local-preview]");
 if(!compress){
  compress=document.createElement("button");compress.type="button";compress.textContent="端末内で画像を圧縮する";
  status=document.createElement("p");status.setAttribute("role","status");
  preview=document.createElement("img");preview.className="avatar-preview";preview.alt="選択画像のプレビュー";preview.hidden=true;
  input.closest("label")?.after(compress,status,preview);
 }
 if(!status||!preview)continue;
 if(profile)compress.textContent="端末内で画像を再調整する";
 let currentUrl="",busy=false,version=0,verified=null,replacement=null;
 const same=(a,b)=>!!a&&!!b&&a.name===b.name&&a.size===b.size&&a.type===b.type&&a.lastModified===b.lastModified;
 const selected=()=>input.files[0];
 const current=()=>replacement&&same(verified,selected())?replacement:selected();
 form.addEventListener("formdata",e=>{if(replacement&&same(verified,selected()))e.formData.set("image",replacement,replacement.name)});
 const clear=()=>{if(currentUrl)URL.revokeObjectURL(currentUrl);currentUrl="";preview.hidden=true;preview.removeAttribute("src")};
 const show=file=>{clear();if(!file||!mimeTypes.includes(file.type)||file.size>20*1048576)return;currentUrl=URL.createObjectURL(file);preview.src=currentUrl;preview.hidden=false;};
 const info=()=>{const f=input.files[0];status.textContent=f?"選択中："+Math.ceil(f.size/1024)+" KiB / 上限 "+Math.ceil(maxSize()/1024)+" KiB":"";};
 const bytes=async file=>new Uint8Array(typeof file.arrayBuffer==="function"?await file.arrayBuffer():await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error("read"));reader.readAsArrayBuffer(file)}));
 const valid=async file=>{if(!file||!mimeTypes.includes(file.type)||file.size>maxSize()||!inspect)return false;return inspect(await bytes(file),maxSize())===file.type};
 async function decode(file){
  if(typeof createImageBitmap==="function"){try{const image=await createImageBitmap(file);return {image,width:image.width,height:image.height,release:()=>image.close?.()}}catch{}}
  const load=async src=>{const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error("decode"));image.src=src});if(!image.naturalWidth||!image.naturalHeight)throw Error("decode");return image};
  // Some WebKit contexts cannot load file-backed blob URLs. Try a local data URL
  // as a final fallback; the original file is already bounded to 20 MiB.
  let url="";
  try{url=URL.createObjectURL(file);const image=await load(url);return {image,width:image.naturalWidth,height:image.naturalHeight,release:()=>URL.revokeObjectURL(url)}}catch{if(url)URL.revokeObjectURL(url)}
  const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(Error("decode"));reader.onerror=reader.onabort=()=>reject(Error("decode"));reader.readAsDataURL(file)});
  const image=await load(data);return {image,width:image.naturalWidth,height:image.naturalHeight,release:()=>{image.removeAttribute("src")}}
 }
 const encode=(canvas,type,quality)=>new Promise(resolve=>{try{canvas.toBlob(resolve,type,quality)}catch{resolve(null)}});
 // Safari may add an ICC profile or textual metadata to its canvas PNG.
 // Remove only known ancillary metadata from re-encoded PNG, never source bytes.
 // Retain every pixel/alpha chunk and revalidate with the exact server parser.
 async function normalized(candidate){
  if(!candidate||candidate.type!=="image/png")return candidate;
  const b=await bytes(candidate);if(b.length<33||![137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n))return candidate;
  const view=new DataView(b.buffer,b.byteOffset,b.byteLength),drop=new Set(["iCCP","eXIf","tEXt","zTXt","iTXt","tIME"]),parts=[b.subarray(0,8)];
  let pos=8,changed=false,ended=false;
  while(pos+12<=b.length){const n=view.getUint32(pos),end=pos+12+n,type=String.fromCharCode(...b.subarray(pos+4,pos+8));if(end>b.length||ended)return candidate;
   if(drop.has(type))changed=true;else parts.push(b.subarray(pos,end));pos=end;if(type==="IEND"){ended=true;break;}
  }
  return changed&&ended&&pos===b.length?new Blob(parts,{type:"image/png"}):candidate;
 }
 async function install(blob,file,v){
  const extension={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[blob.type];
  const prepared=new File([blob],"prepared."+extension,{type:blob.type});
  try{const dt=new DataTransfer();dt.items.add(prepared);input.files=dt.files;if(version!==v)return false;if(same(selected(),prepared)){verified=selected();return true}}catch{}
  // On browsers that prohibit FileList assignment, the native formdata event
  // can replace just the image while retaining CSRF and other native fields.
  if(version!==v||!same(selected(),file))return false;
  replacement=prepared;verified=selected();
  try{const test=new FormData(form).get("image");if(test instanceof Blob&&test.name===prepared.name&&test.size===prepared.size&&test.type===prepared.type)return true}catch{}
  replacement=null;verified=null;return false;
 }
 async function prepare(force=false){
  const file=selected(),v=++version;verified=null;replacement=null;
  if(!file){busy=false;compress.disabled=false;info();return;}
  if(!mimeTypes.includes(file.type)||file.size>20*1048576){busy=false;compress.disabled=false;status.textContent="20MiB以下のPNG/JPEG/WebP静止画を選択してください。";return;}
  busy=true;compress.disabled=true;status.textContent="端末内で画像の形式・寸法・メタデータを確認しています…";let bitmap,stage="read",originalValid=false;
  try{
   originalValid=await valid(file);if(!force&&originalValid){if(version!==v)return;verified=selected();status.textContent="受付条件を確認済み："+Math.ceil(file.size/1024)+" KiB。元の画像を維持します。";return;}
   if(version!==v)return;
   stage="decode";bitmap=await decode(file);
   if(version!==v)return;
   if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>32000000)throw Error("dimensions");
   let scale=Math.min(1,2048/bitmap.width,2048/bitmap.height,Math.sqrt(4194304/(bitmap.width*bitmap.height))),blob=null;
   stage="encode";const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{colorSpace:"srgb"});if(!ctx)throw Error("canvas");
   for(let n=0;n<4&&!blob;n++){
    if(version!==v)return;
    canvas.width=Math.max(1,Math.floor(bitmap.width*scale));canvas.height=Math.max(1,Math.floor(bitmap.height*scale));
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap.image,0,0,canvas.width,canvas.height);
    // Keep alpha intact; JPEG fallback is only permitted for opaque pixels.
    const formats=file.type==="image/png"&&!force?[["image/png",1],["image/webp",.88],["image/webp",.72],["image/webp",.55]]:[["image/webp",.88],["image/webp",.72],["image/webp",.55],["image/png",1]];
    let opaque=false;try{const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;opaque=true;for(let i=3;i<pixels.length;i+=4)if(pixels[i]!==255){opaque=false;break}}catch{}
    if(opaque)formats.push(["image/jpeg",.88],["image/jpeg",.72],["image/jpeg",.55]);
    for(const [type,quality] of formats){
     let candidate=await encode(canvas,type,quality);
     if(version!==v)return;
     if(candidate&&await valid(candidate)){blob=candidate;break;}
     candidate=await normalized(candidate);if(candidate&&await valid(candidate)){blob=candidate;break;}
    }
    scale*=.75;
   }
   if(!blob)throw Error("compression");
   if(version!==v)return;
   stage="attach";if(!await install(blob,file,v))throw Error("attach");if(version!==v)return;
   show(current());status.textContent="画像調整済み："+Math.ceil(blob.size/1024)+" KiB。プレビューを確認してから申請してください。";
  }catch{if(version===v){replacement=null;verified=null;if(originalValid&&same(selected(),file)){verified=selected();status.textContent="再調整はできませんでしたが、元の画像は受付条件を満たしています。そのまま申請できます。";}else status.textContent="画像を調整できませんでした。"+({read:"画像の読み取り",decode:"端末での画像展開",encode:"受付形式への変換",attach:"申請画像への反映"}[stage]||"画像調整")+"に失敗しました。PNG/JPEG/WebPの静止画に書き出して再選択してください。";}}
  finally{bitmap?.release();if(version===v){busy=false;compress.disabled=false;}}
 }
 input.addEventListener("change",()=>{version++;verified=null;replacement=null;busy=false;compress.disabled=false;show(input.files[0]);info();if(profile)void prepare()});
 slot?.addEventListener("change",()=>{version++;verified=null;replacement=null;busy=false;compress.disabled=false;info();if(profile&&input.files[0])void prepare()});
 compress.addEventListener("click",()=>{if(input.files[0]&&!busy)void prepare(true)});
 form.addEventListener("submit",e=>{
  const f=current();
  if(busy||f&&(!mimeTypes.includes(f.type)||f.size>maxSize())||input.required&&!f){e.preventDefault();status.textContent="画像の確認・調整が完了するまでお待ちください。";return;}
  if(profile&&f&&!same(verified,selected())){e.preventDefault();void prepare();return;}
 });
 window.addEventListener("pagehide",()=>{version++;clear()});
 }
})();`;
// The exact server validator is serialized into the authenticated local script.
 // Its result is only a convenience: every server upload still validates the bytes.
export function mediaCompressionResponse(imageMime){
 const validator=typeof imageMime==="function"?"("+imageMime.toString()+")":"null";
 return new Response("const limits=Object.freeze("+JSON.stringify(compressionLimits)+");\nconst inspect="+validator+";\n"+logic,{headers:{"Content-Type":"text/javascript; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
}
