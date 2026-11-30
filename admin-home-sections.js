/* Home Sections (owner only): choose the products in "New launches" and "Fan favourites", and upload the home video.
   Needs admin-home-sections.sql run once in Supabase. Uses the admin page's helpers: sb, P, $, hdr, esc, ask, toast, upMedia, imgUrl. */
(function(){
 "use strict";
 let R={},sel={};
 const SEC=[["new_launches","New launches","Leave everything unticked and the shop automatically shows a random mix of the newest products. Tick products to choose exactly what is shown (in the order of the shop's product list)."],
            ["fan_favs","Fan favourites","Leave everything unticked and the shop automatically shows the Thalapathy UNO cards plus a few random products. Tick products to choose exactly what is shown."]];
 const save=async(key,o)=>{const r=await sb.from("home_sections").upsert({key,...o,updated_at:new Date().toISOString()},{onConflict:"key"}).select("key");if(r.error)throw r.error};

 function picker(key,title,help){
  const cur=new Set(sel[key]);
  return`<div class="pan" style="margin-bottom:16px"><h3 style="margin-bottom:6px">${title}</h3><p class="mut" style="margin-bottom:10px">${help}</p>
<input type="search" data-s="${key}" placeholder="Search products" style="max-width:300px;margin-bottom:8px">
<div id="hs-${key}" style="max-height:260px;overflow:auto;border:1px solid var(--ln);border-radius:10px;padding:8px 10px;display:grid;gap:6px">
${P.map(p=>`<label class="row" style="gap:8px" data-n="${esc(p.name.toLowerCase())}"><input type="checkbox" style="width:auto" data-k="${key}" value="${p.id}" ${cur.has(p.id)?"checked":""}> ${esc(p.name)}</label>`).join("")}</div>
<div class="row" style="margin-top:10px"><button class="pri" data-save="${key}">Save ${title}</button><button data-auto="${key}">Use automatic</button><span class="mut">${sel[key].length?sel[key].length+" chosen":"Automatic"}</span></div></div>`}

 function video(){
  const v=R.video||{},u=v.media_path?esc(imgUrl(v.media_path)):"",isV=v.media_type=="video";
  return`<div class="pan"><h3 style="margin-bottom:6px">Home video</h3><p class="mut" style="margin-bottom:10px">Shown on the shop home page after Fan favourites, as a full-width banner like the top of the home page (plays automatically, muted, on a loop). Upload a video (MP4 or WebM works best), or a GIF or photo. Nothing is shown until you upload one.</p>
${u?(isV?`<video src="${u}" controls muted playsinline style="max-width:360px;width:100%;border-radius:10px;margin-bottom:10px"></video>`:`<img src="${u}" alt="" style="max-width:360px;width:100%;border-radius:10px;margin-bottom:10px">`):'<p class="mut" style="margin-bottom:10px">No video uploaded yet.</p>'}
<form class="row" id="hs-vf"><input type="file" id="hs-file" accept="video/*,image/*,.gif" style="max-width:260px"><input id="hs-cap" placeholder="Short description (not shown on the page)" maxlength="80" value="${esc(v.caption||"")}" style="max-width:280px"><button class="pri">${u?"Replace / save":"Upload"}</button>${u?'<button type="button" class="dng" id="hs-rm">Remove video</button>':""}</form></div>`}

 function draw(m){
  m.innerHTML=hdr("Home Sections")+`<p class="mut" style="margin-bottom:12px">Control the sections between the top banner and the product list on the shop home page.</p>`+SEC.map(s=>picker(...s)).join("")+video();
  m.onchange=e=>{const c=e.target.closest("input[data-k]");if(!c)return;const k=c.dataset.k,id=+c.value;sel[k]=c.checked?[...new Set([...sel[k],id])]:sel[k].filter(x=>x!=id)};
  m.oninput=e=>{const s=e.target.dataset&&e.target.dataset.s;if(!s)return;const t=e.target.value.trim().toLowerCase();document.querySelectorAll("#hs-"+s+" label").forEach(l=>l.hidden=!!t&&!l.dataset.n.includes(t))};
  m.onclick=async e=>{const b=e.target.closest("button");if(!b)return;
   try{
    if(b.dataset.save){const k=b.dataset.save;await save(k,{product_ids:sel[k]});toast("Saved")}
    else if(b.dataset.auto){const k=b.dataset.auto;await save(k,{product_ids:[]});sel[k]=[];toast("Now automatic");draw(m)}
    else if(b.id=="hs-rm"){if(!await ask("Remove the home video?",{ok:"Remove"}))return;const old=R.video&&R.video.media_path;await save("video",{media_path:null,media_type:null,caption:null});if(old)sb.storage.from("product-images").remove([old]);R.video={};draw(m)}
   }catch(er){toast(er&&er.message||"Could not save")}};
  $("hs-vf").onsubmit=async e=>{e.preventDefault();const f=$("hs-file").files[0],cap=$("hs-cap").value.trim()||null,b=e.target.querySelector(".pri"),v=R.video||{};
   if(!f&&!v.media_path)return toast("Choose a video to upload");
   b.disabled=true;let path=null;
   try{if(f){path=await upMedia(f,n=>{b.textContent="Uploading "+n+"%"});await save("video",{media_path:path,media_type:f.type.startsWith("video/")||/\.(mp4|webm|mov|m4v)$/i.test(f.name)?"video":"image",caption:cap});if(v.media_path)sb.storage.from("product-images").remove([v.media_path])}
    else await save("video",{media_path:v.media_path,media_type:v.media_type,caption:cap});
   }catch(er){b.disabled=false;if(path)sb.storage.from("product-images").remove([path]);return toast(er&&er.message||"Could not save")}
   toast("Home video saved");load(m)}}

 async function load(m){
  m.innerHTML=hdr("Home Sections")+'<p class="mut">Loading…</p>';
  const r=await sb.from("home_sections").select("*");
  if(r.error){const miss=/does not exist|PGRST205|schema cache/i.test(r.error.message||"")||r.error.code=="42P01"||r.error.code=="PGRST205";
   m.innerHTML=hdr("Home Sections")+'<div class="warn">'+(miss?"Run admin-home-sections.sql once in the Supabase SQL Editor, then refresh this page.":esc(r.error.message||"Could not load Home Sections."))+"</div>";return}
  R={};(r.data||[]).forEach(x=>R[x.key]=x);
  sel={new_launches:(R.new_launches&&R.new_launches.product_ids||[]).map(Number),fan_favs:(R.fan_favs&&R.fan_favs.product_ids||[]).map(Number)};
  draw(m)}

 window.homeSections=function(m){load(m)};
})();
