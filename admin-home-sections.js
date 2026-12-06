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
  const v=R.video||{},pv=(p,t,ar)=>{if(!p)return"";const u=esc(imgUrl(p));return t=="video"?`<video src="${u}" controls muted playsinline style="width:100%;max-width:360px;aspect-ratio:${ar};object-fit:cover;border-radius:10px"></video>`:`<img src="${u}" alt="" style="width:100%;max-width:360px;aspect-ratio:${ar};object-fit:cover;border-radius:10px">`};
  return`<div class="pan"><h3 style="margin-bottom:6px">Home video</h3><p class="mut" style="margin-bottom:10px">Shown on the shop home page after Fan favourites, as a full-width banner (plays automatically, muted, on a loop). Upload an MP4 or WebM video, or a GIF or photo. <b>Recommended sizes</b> — Web: ${MS.web.t} · Mobile: ${MS.mob.t}. Mobile is optional; if empty, phones show the web version. Nothing is shown until you upload one.</p>
<div class="row" style="align-items:flex-start;margin-bottom:10px"><div style="flex:1;min-width:200px"><span class="mut">Web</span><br>${pv(v.media_path,v.media_type,"12/5")||'<p class="mut">No video uploaded yet.</p>'}</div><div style="flex:1;min-width:200px"><span class="mut">Mobile</span><br>${pv(v.mobile_path,v.mobile_type,"3/2")||'<p class="mut">Not set — phones show the web version (may be cropped)</p>'}</div></div>
<form class="row" id="hs-vf" style="align-items:flex-end"><label class="mut" style="display:grid;gap:4px">Web video · ${MS.web.t}<input type="file" id="hs-file" accept="video/*,image/*,.gif" style="max-width:260px"></label><label class="mut" style="display:grid;gap:4px">Mobile video · ${MS.mob.t}<input type="file" id="hs-mfile" accept="video/*,image/*,.gif" style="max-width:260px"></label><input id="hs-cap" placeholder="Short description (not shown on the page)" maxlength="80" value="${esc(v.caption||"")}" style="max-width:280px"><button class="pri">${v.media_path?"Replace / save":"Upload"}</button>${v.mobile_path?'<button type="button" id="hs-rmm">Remove mobile version</button>':""}${v.media_path?'<button type="button" class="dng" id="hs-rm">Remove video</button>':""}</form></div>`}

 function draw(m){
  m.innerHTML=hdr("Home Sections")+`<p class="mut" style="margin-bottom:12px">Control the sections between the top banner and the product list on the shop home page.</p>`+SEC.map(s=>picker(...s)).join("")+video();
  m.onchange=e=>{const c=e.target.closest("input[data-k]");if(!c)return;const k=c.dataset.k,id=+c.value;sel[k]=c.checked?[...new Set([...sel[k],id])]:sel[k].filter(x=>x!=id)};
  m.oninput=e=>{const s=e.target.dataset&&e.target.dataset.s;if(!s)return;const t=e.target.value.trim().toLowerCase();document.querySelectorAll("#hs-"+s+" label").forEach(l=>l.hidden=!!t&&!l.dataset.n.includes(t))};
  m.onclick=async e=>{const b=e.target.closest("button");if(!b)return;
   try{
    if(b.dataset.save){const k=b.dataset.save;await save(k,{product_ids:sel[k]});toast("Saved")}
    else if(b.dataset.auto){const k=b.dataset.auto;await save(k,{product_ids:[]});sel[k]=[];toast("Now automatic");draw(m)}
    else if(b.id=="hs-rm"){if(!await ask("Remove the home video?",{ok:"Remove"}))return;const o=[R.video&&R.video.media_path,R.video&&R.video.mobile_path].filter(Boolean);await save("video",{media_path:null,media_type:null,mobile_path:null,mobile_type:null,caption:null});if(o.length)sb.storage.from("product-images").remove(o);R.video={};draw(m)}
    else if(b.id=="hs-rmm"){if(!await ask("Remove the mobile version? Phones will show the web video instead.",{ok:"Remove"}))return;const old=R.video.mobile_path;await save("video",{mobile_path:null,mobile_type:null});if(old)sb.storage.from("product-images").remove([old]);R.video.mobile_path=null;R.video.mobile_type=null;draw(m)}
   }catch(er){toast(er&&er.message||"Could not save")}};
  $("hs-vf").onsubmit=async e=>{e.preventDefault();const f=$("hs-file").files[0],f2=$("hs-mfile").files[0],cap=$("hs-cap").value.trim()||null,b=e.target.querySelector(".pri"),v=R.video||{};
   if(!f&&!f2&&!v.media_path)return toast("Choose a video to upload");
   if(f2&&!f&&!v.media_path)return toast("Upload the web video first, then add the mobile version");
   b.disabled=true;let p1=null,p2=null;
   try{if(!await mediaOk0(f,MS.web)||!await mediaOk0(f2,MS.mob)){b.disabled=false;return}
    if(f)p1=await upMedia(f,n=>{b.textContent="Uploading web "+n+"%"});if(f2)p2=await upMedia(f2,n=>{b.textContent="Uploading mobile "+n+"%"});
    await save("video",{media_path:p1||v.media_path,media_type:f?mtype(f):v.media_type,mobile_path:p2||v.mobile_path||null,mobile_type:f2?mtype(f2):(v.mobile_type||null),caption:cap});
    if(p1&&v.media_path)sb.storage.from("product-images").remove([v.media_path]);if(p2&&v.mobile_path)sb.storage.from("product-images").remove([v.mobile_path]);
   }catch(er){b.disabled=false;const o=[p1,p2].filter(Boolean);if(o.length)sb.storage.from("product-images").remove(o);return toast(er&&er.message||"Could not save")}
   toast("Home video saved");load(m)}}
 const mediaOk0=async(f,s)=>!f||mediaOk(f,s);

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
