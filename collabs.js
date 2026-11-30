/* Collab invitations (owner only). Reads the collab_requests table filled by the shop's /collab/ form
   (see supabase/sql/4-collab-requests.sql in the store repo; run that SQL once in Supabase).
   Uses the admin page's own helpers: sb, $, hdr, esc, fdt, wr, toast. */
(function(){
 "use strict";
 const ST=[["new","New"],["contacted","Contacted"],["accepted","Accepted"],["declined","Declined"]];
 const CLS={new:"wr",contacted:"lo",accepted:"ok",declined:"bad"};
 let L=[],flt="all",q="";

 const wa=n=>"https://wa.me/91"+String(n||"").replace(/\D/g,"").slice(-10);
 const ig=h=>"https://instagram.com/"+encodeURIComponent(String(h||"").replace(/^@/,"").trim());

 function rows(){
  const s=q.trim().toLowerCase();
  return L.filter(r=>(flt=="all"||r.status==flt)&&(!s||[r.name,r.instagram,r.whatsapp,r.email,r.message,r.followers,(r.content_types||[]).join(" ")].join(" ").toLowerCase().includes(s)))}

 function table(){
  const R=rows();
  if(!R.length)return'<div class="pan"><p class="mut">'+(L.length?"No collab invitations match this filter.":"No collab invitations yet.")+"</p></div>";
  return`<div class="pan tbl w"><div class="w"><table><tr><th>Received</th><th>Name</th><th>Instagram</th><th>Followers</th><th>Content</th><th>Contact</th><th>Message</th><th>Status</th></tr>
${R.map(r=>`<tr><td>${esc(fdt(r.created_at))}</td><td><b>${esc(r.name)}</b></td>
<td><a href="${ig(r.instagram)}" target="_blank" rel="noopener">@${esc(String(r.instagram).replace(/^@/,""))}</a></td>
<td>${esc(r.followers)}</td><td>${(r.content_types||[]).map(t=>`<span class="bd">${esc(t)}</span>`).join(" ")||"–"}</td>
<td><a href="${wa(r.whatsapp)}" target="_blank" rel="noopener">WhatsApp ${esc(r.whatsapp)}</a>${r.email?`<br><a href="mailto:${esc(r.email)}">${esc(r.email)}</a>`:""}</td>
<td style="max-width:280px;white-space:pre-wrap">${r.message?esc(r.message):'<span class="mut">–</span>'}</td>
<td><select data-id="${r.id}" aria-label="Status for ${esc(r.name)}" style="width:auto">${ST.map(x=>`<option value="${x[0]}" ${r.status==x[0]?"selected":""}>${x[1]}</option>`).join("")}</select></td></tr>`).join("")}</table></div></div>`}

 function draw(m){
  const cnt=k=>k=="all"?L.length:L.filter(r=>r.status==k).length;
  m.innerHTML=hdr("Collab invitations",'<button class="sm" id="cb-re">Refresh</button>')+
   '<p class="mut" style="margin-bottom:12px">Requests sent from the Collab page on the shop (reels and room tours). Change the status as you follow up.</p>'+
   `<div class="tabs">${[["all","All"]].concat(ST).map(x=>`<button class="tab ${flt==x[0]?"on":""}" data-f="${x[0]}">${x[1]}<span class="cnt" style="background:${x[0]=="new"&&cnt("new")?"var(--bad)":"var(--mut)"}">${cnt(x[0])}</span></button>`).join("")}</div>
   <div class="row" style="margin-bottom:14px"><input id="cb-q" type="search" placeholder="Search name, Instagram, phone, email, message" value="${esc(q)}" style="max-width:340px"></div><div id="cb-tbl">${table()}</div>`;
  m.onclick=e=>{const f=e.target.closest("[data-f]");if(f){flt=f.dataset.f;draw(m);return}if(e.target.id=="cb-re")load(m)};
  m.oninput=e=>{if(e.target.id!="cb-q")return;q=e.target.value;$("cb-tbl").innerHTML=table()};
  m.onchange=async e=>{const s=e.target.closest("select[data-id]");if(!s)return;
   const r=L.find(x=>String(x.id)==s.dataset.id);if(!r)return;const old=r.status;
   try{await wr(sb.from("collab_requests").update({status:s.value}).eq("id",r.id).select("id"));r.status=s.value;draw(m)}
   catch(err){s.value=old;toast(err&&err.message||"Could not update the status")}}}

 async function load(m){
  m.innerHTML=hdr("Collab invitations","")+'<div class="pan"><p class="mut">Loading…</p></div>';
  const r=await sb.from("collab_requests").select("*").order("created_at",{ascending:false}).limit(1000);
  if(r.error){m.innerHTML=hdr("Collab invitations","")+`<div class="warn">Could not load collab invitations: ${esc(r.error.message)}. Run supabase/sql/4-collab-requests.sql from the store repo once in the Supabase SQL Editor.</div>`;return}
  L=r.data||[];draw(m)}

 window.collabs=function(m){load(m)};
})();
