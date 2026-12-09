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
 let currentUrl="",busy=false,version=0;
 const clear=()=>{if(currentUrl)URL.revokeObjectURL(currentUrl);currentUrl="";preview.hidden=true;preview.removeAttribute("src")};
 const show=file=>{clear();if(!file||!mimeTypes.includes(file.type)||file.size>20*1048576)return;currentUrl=URL.createObjectURL(file);preview.src=currentUrl;preview.hidden=false;};
 const info=()=>{const f=input.files[0];status.textContent=f?"選択中："+Math.ceil(f.size/1024)+" KiB / 上限 "+Math.ceil(maxSize()/1024)+" KiB":"";};
 input.addEventListener("change",()=>{version++;show(input.files[0]);info()});
 slot?.addEventListener("change",()=>{version++;info()});
 compress.addEventListener("click",async()=>{
 const file=input.files[0],v=version;if(!file||busy)return;
 if(!mimeTypes.includes(file.type)||file.size>20*1048576){status.textContent="20MiB以下のPNG/JPG/WebPを選択してください。";return;}
 busy=true;compress.disabled=true;let bitmap;
 try{
 bitmap=await createImageBitmap(file);
 if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>32000000)throw Error("dimensions");
 let scale=Math.min(1,2048/bitmap.width,2048/bitmap.height,Math.sqrt(4194304/(bitmap.width*bitmap.height))),blob=null;
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");if(!ctx)throw Error("canvas");
 // Bound both encoding attempts and canvas dimensions; no automatic upload.
 for(let n=0;n<4&&!blob;n++){
 canvas.width=Math.max(1,Math.floor(bitmap.width*scale));canvas.height=Math.max(1,Math.floor(bitmap.height*scale));
 ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
 for(const quality of [.88,.72,.55]){
 const candidate=await new Promise(r=>canvas.toBlob(r,"image/webp",quality));
 if(candidate?.type==="image/webp"&&candidate.size<=maxSize()){blob=candidate;break;}
 }
 scale*=.75;
 }
 if(!blob)throw Error("compression");
 if(version!==v)return;
 const dt=new DataTransfer();dt.items.add(new File([blob],"compressed.webp",{type:blob.type}));input.files=dt.files;
 show(input.files[0]);status.textContent="圧縮済み："+Math.ceil(blob.size/1024)+" KiB。プレビューを確認してください。";
 }catch{status.textContent="圧縮できませんでした。端末で静止画に書き出して再選択してください。";}
 finally{bitmap?.close();busy=false;compress.disabled=false;}
 });
 form.addEventListener("submit",e=>{
 const f=input.files[0];if(busy||f&&(!mimeTypes.includes(f.type)||f.size>maxSize())||input.required&&!f){e.preventDefault();status.textContent="圧縮処理の終了を待ち、指定の上限以下の画像を選択してください。";}
 });
 window.addEventListener("pagehide",clear);
 }
})();`;
export function mediaCompressionResponse(){return new Response("const limits=Object.freeze("+JSON.stringify(compressionLimits)+");\n"+logic,{headers:{"Content-Type":"text/javascript; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});}
