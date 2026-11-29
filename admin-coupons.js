/* Coupons & offers (owner only). Loaded by index.html like admin-recovery.js.
   Uses the admin page's own helpers: sb, me, P (products), CT (categories), $, hdr, esc, inr, ask, wr, toast. */
(function(){
 "use strict";
 let L=[],F=null;                                   // L = coupons, F = the coupon being created or edited

 const loc=iso=>{if(!iso)return"";const d=new Date(iso);return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16)};
 const num=v=>v===""||v==null?null:Number(v);
 const g=id=>$(id)?$(id).value:"";
 const BLANK=()=>({id:null,code:"",description:"",discount_type:"percent",discount_value:10,max_discount:"",min_order_amount:249,applies_to:"all",applies_to_ids:[],starts_at:loc(new Date().toISOString()),expires_at:"",usage_limit:"",per_customer_limit:1,is_active:true});

 const offer=c=>c.discount_type=="flat"?inr(c.discount_value)+" off":c.discount_value+"% off"+(c.max_discount?" (up to "+inr(c.max_discount)+")":"");
 const scope=c=>{if(c.applies_to=="all")return"Whole cart";const ids=c.applies_to_ids||[];
  return(c.applies_to=="category"?"Categories: ":"Products: ")+ids.map(i=>{const x=(c.applies_to=="category"?CT:P).find(y=>String(y.id)==String(i));return x?x.name:"#"+i}).join(", ")};
 const state=c=>{const n=Date.now();
  if(!c.is_active)return["Paused","wr"];
  if(c.expires_at&&new Date(c.expires_at)<n)return["Expired","bad"];
  if(new Date(c.starts_at)>n)return["Scheduled","lo"];
  if(c.usage_limit&&c.used_count>=c.usage_limit)return["Fully claimed","bad"];
  return["Live","ok"]};

 /* read the form into F so a re-draw never loses what was typed */
 function read(){if(!F||!$("cf"))return;
  F.code=g("cf-code");F.description=g("cf-note");F.discount_type=g("cf-type");F.discount_value=g("cf-val");F.max_discount=g("cf-max");
  F.min_order_amount=g("cf-min");F.applies_to=g("cf-scope");F.applies_to_ids=[...document.querySelectorAll("#cf-ids input:checked")].map(x=>x.value);
  F.starts_at=g("cf-from");F.expires_at=g("cf-to");F.usage_limit=g("cf-use");F.per_customer_limit=g("cf-per");F.is_active=$("cf-on").checked}

 const form=()=>{const f=F,pc=f.discount_type=="percent",list=f.applies_to=="category"?CT:f.applies_to=="product"?P:[];
  return`<div class="pan"><h3 style="margin-bottom:10px">${f.id?"Edit coupon":"New coupon"}</h3>
<form class="f" id="cf">
<label>Coupon code (what the customer types)<span class="row"><input id="cf-code" value="${esc(f.code)}" maxlength="20" placeholder="DIWALI20" required style="text-transform:uppercase"><button type="button" class="sm" id="cf-gen">Generate</button></span></label>
<label>Private note (customers never see this)<input id="cf-note" value="${esc(f.description||"")}" maxlength="120"></label>
<div class="row"><label style="flex:1;min-width:150px">Offer<select id="cf-type"><option value="percent" ${pc?"selected":""}>Percent off</option><option value="flat" ${pc?"":"selected"}>Flat ₹ off</option></select></label>
<label style="flex:1;min-width:120px">${pc?"Percent":"Amount (₹)"}<input id="cf-val" type="number" min="1" ${pc?'max="100"':""} step="1" value="${esc(f.discount_value)}" required></label>
${pc?`<label style="flex:1;min-width:150px">Max discount ₹ (optional)<input id="cf-max" type="number" min="1" value="${esc(f.max_discount)}"></label>`:""}</div>
<label>Minimum order (₹)<input id="cf-min" type="number" min="0" value="${esc(f.min_order_amount)}"></label>
<label>Applies to<select id="cf-scope"><option value="all" ${f.applies_to=="all"?"selected":""}>Whole cart</option><option value="category" ${f.applies_to=="category"?"selected":""}>Selected categories</option><option value="product" ${f.applies_to=="product"?"selected":""}>Selected products</option></select></label>
${list.length?`<div id="cf-ids" style="max-height:170px;overflow:auto;border:1px solid var(--ln);border-radius:10px;padding:8px 10px;display:grid;gap:6px">${list.map(x=>`<label class="row" style="gap:8px"><input type="checkbox" style="width:auto" value="${esc(x.id)}" ${(f.applies_to_ids||[]).includes(String(x.id))?"checked":""}> ${esc(x.name)}</label>`).join("")}</div>`:""}
<div class="row"><label style="flex:1;min-width:190px">Starts<input id="cf-from" type="datetime-local" value="${esc(f.starts_at)}"></label><label style="flex:1;min-width:190px">Ends (leave blank for no end)<input id="cf-to" type="datetime-local" value="${esc(f.expires_at)}"></label></div>
<div class="row"><label style="flex:1;min-width:190px">Total uses (blank = unlimited)<input id="cf-use" type="number" min="1" value="${esc(f.usage_limit)}"></label><label style="flex:1;min-width:190px">Uses per customer phone (blank = unlimited)<input id="cf-per" type="number" min="1" value="${esc(f.per_customer_limit)}"></label></div>
<label class="row" style="gap:8px"><input id="cf-on" type="checkbox" style="width:auto" ${f.is_active?"checked":""}> Active (customers can use it)</label>
<div class="row"><button class="pri" type="submit">Save coupon</button><button type="button" id="cf-x">Cancel</button></div></form></div>`};

 const table=()=>`<div class="pan tbl w"><div class="w"><table><tr><th>Code</th><th>Offer</th><th>Applies to</th><th>Min order</th><th>Used</th><th>Valid until</th><th>Status</th><th></th></tr>
${L.map(c=>{const[s,k]=state(c);return`<tr><td><b>${esc(c.code)}</b>${c.description?`<br><span class="mut">${esc(c.description)}</span>`:""}</td><td>${esc(offer(c))}</td><td><span class="mut">${esc(scope(c))}</span></td><td>${inr(c.min_order_amount)}</td><td>${c.used_count}${c.usage_limit?" / "+c.usage_limit:""}</td><td>${c.expires_at?new Date(c.expires_at).toLocaleDateString("en-IN"):"No end"}</td><td><span class="bd ${k}">${s}</span></td>
<td><div class="row"><button class="sm" data-hi="${c.id}">Orders</button><button class="sm" data-ed="${c.id}">Edit</button><button class="sm" data-tg="${c.id}">${c.is_active?"Pause":"Resume"}</button><button class="sm dng" data-dl="${c.id}">Delete</button></div></td></tr>`}).join("")||'<tr><td colspan="8" class="mut">No coupons yet. Choose New coupon to create a code your customers can use at checkout.</td></tr>'}</table></div></div>`;

 function draw(m){
  m.innerHTML=hdr("Coupons &amp; offers",'<button class="pri" id="cp-new">New coupon</button>')+
   '<p class="mut" style="margin-bottom:12px">Customers paste the code on the payment step of checkout. The discount is checked again on the server before they pay. The banner at the top of the shop is edited in Settings.</p>'+(F?form():"")+table();
  if($("cf"))$("cf").onsubmit=e=>{e.preventDefault();save(m)};
 }

 async function save(m){read();
  const code=F.code.trim().toUpperCase().replace(/\s+/g,"");
  if(!/^[A-Z0-9_-]{3,20}$/.test(code))return toast("Code must be 3 to 20 letters or numbers, no spaces");
  const val=Number(F.discount_value);if(!(val>0))return toast("Enter the discount");
  if(F.discount_type=="percent"&&val>100)return toast("Percent cannot be more than 100");
  if(F.applies_to!="all"&&!F.applies_to_ids.length)return toast("Tick at least one "+F.applies_to+" this coupon applies to");
  if(F.expires_at&&F.starts_at&&new Date(F.expires_at)<=new Date(F.starts_at))return toast("The end date must be after the start date");
  const row={code,description:F.description.trim()||null,discount_type:F.discount_type,discount_value:val,
   max_discount:F.discount_type=="percent"?num(F.max_discount):null,min_order_amount:Number(F.min_order_amount)||0,
   applies_to:F.applies_to,applies_to_ids:F.applies_to=="all"?[]:F.applies_to_ids,
   starts_at:F.starts_at?new Date(F.starts_at).toISOString():new Date().toISOString(),expires_at:F.expires_at?new Date(F.expires_at).toISOString():null,
   usage_limit:num(F.usage_limit),per_customer_limit:num(F.per_customer_limit),is_active:F.is_active};
  try{
   if(F.id)await wr(sb.from("coupons").update(row).eq("id",F.id).select("id"));
   else await wr(sb.from("coupons").insert(row).select("id"));
  }catch(er){return toast(er.code=="23505"||/duplicate|unique/i.test(er.message||"")?"That code already exists":er.message)}
  F=null;toast("Coupon saved");await load(m)}

 async function load(m){
  const r=await sb.from("coupons").select("*").order("created_at",{ascending:false});
  if(r.error){const miss=r.error.code=="42P01"||r.error.code=="PGRST205"||/does not exist|schema cache/i.test(r.error.message||"");
   m.innerHTML=hdr("Coupons &amp; offers")+'<div class="warn">'+(miss?"Coupons are not set up yet. Run 4-coupons.sql in the Supabase SQL Editor, then refresh this page.":esc(r.error.message))+"</div>";return}
  L=r.data||[];draw(m)}

 async function history(c){
  const r=await sb.from("coupon_redemptions").select("*").eq("coupon_id",c.id).order("created_at",{ascending:false});
  const d=$("dg"),rows=r.data||[];
  d.innerHTML=`<div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(c.code)}: paid orders that used it</h3><button class="sm" id="x">Close</button></div>
${rows.length?`<table style="margin-top:12px"><tr><th>Order</th><th>Phone</th><th>Saved</th><th>Date</th></tr>${rows.map(x=>`<tr><td>${esc(x.order_number)}</td><td>${esc(x.customer_phone||"")}</td><td>${inr(x.discount_amount)}</td><td>${new Date(x.created_at).toLocaleString("en-IN")}</td></tr>`).join("")}</table><p class="mut" style="margin-top:10px">Total saved by customers: <b>${inr(rows.reduce((a,x)=>a+Number(x.discount_amount),0))}</b></p>`:'<p class="mut" style="margin-top:12px">No paid orders have used this coupon yet.</p>'}`;
  $("x").onclick=()=>d.close();d.showModal()}

 window.coupons=async function(m){
  if(!me||me.role!="owner"){m.innerHTML=hdr("Coupons &amp; offers")+'<p class="mut">Coupons are only available to the owner.</p>';return}
  m.innerHTML=hdr("Coupons &amp; offers")+'<p class="mut">Loading…</p>';
  m.onclick=async e=>{const t=e.target.closest("button");if(!t)return;const c=id=>L.find(x=>x.id==id);
   if(t.id=="cp-new"){F=BLANK();return draw(m)}
   if(t.id=="cf-x"){F=null;return draw(m)}
   if(t.id=="cf-gen"){read();const ch="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";F.code="TOA"+Array.from({length:5},()=>ch[Math.floor(Math.random()*ch.length)]).join("");return draw(m)}
   if(t.dataset.ed){const x=c(t.dataset.ed);F={...x,discount_value:x.discount_value,max_discount:x.max_discount??"",usage_limit:x.usage_limit??"",per_customer_limit:x.per_customer_limit??"",applies_to_ids:(x.applies_to_ids||[]).map(String),starts_at:loc(x.starts_at),expires_at:loc(x.expires_at),description:x.description||""};draw(m);return window.scrollTo({top:0,behavior:"smooth"})}
   if(t.dataset.hi)return history(c(t.dataset.hi));
   if(t.dataset.tg){const x=c(t.dataset.tg);try{await wr(sb.from("coupons").update({is_active:!x.is_active}).eq("id",x.id).select("id"))}catch(er){return toast(er.message)}return load(m)}
   if(t.dataset.dl){const x=c(t.dataset.dl);if(!await ask("Delete coupon "+x.code+"?\nIts order history is deleted too. Pause it instead to keep the history.",{ok:"Delete"}))return;
    try{await wr(sb.from("coupons").delete().eq("id",x.id).select("id"))}catch(er){return toast(er.message)}return load(m)}};
  /* changing the offer type or scope redraws the form (keeping what was typed) */
  m.onchange=e=>{if(e.target.id=="cf-type"||e.target.id=="cf-scope"){read();if(e.target.id=="cf-scope")F.applies_to_ids=[];draw(m)}};
  await load(m)};
})();
