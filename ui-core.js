/* LoopShift B2B Commerce MVP: UI shell, router, shared widgets */
(function(){
'use strict';
const LS = window.LS, E = LS.E;
const UI = LS.UI = {V:{}, A:{}, state:{}};

/* ---------- tiny helpers ---------- */
const esc = s => String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
UI.esc = esc;
/* assets sit next to the shared code; an edition in a sub-folder (lab/) finds them through the header logo's path */
UI.asset = name=>{ const img=document.querySelector('.top .brand img'); const src=img?img.getAttribute('src'):'assets/x'; return src.slice(0, src.lastIndexOf('/')+1)+name; };
UI.money = (n,dp)=>E.money(n,dp);
UI.m2 = n=>E.money(n,2);
UI.q = q=>E.qtyFmt(q);
const DAYMS=864e5;
UI.date = ts=>{ if(!ts) return ''; const d=new Date(ts); return d.toLocaleDateString('en-IN',{day:'numeric',month:'short'}); };
UI.time = ts=>{ if(!ts) return ''; const d=new Date(ts); return d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}); };
UI.dt = ts=>{ if(!ts) return ''; const t0=E.today0(); const d=new Date(ts);
  if(ts>=t0) return 'Today '+UI.time(ts);
  if(ts>=t0-DAYMS) return 'Yesterday '+UI.time(ts);
  return UI.date(ts)+' '+UI.time(ts); };
UI.ago = ts=>{ const h=(Date.now()-ts)/36e5; if(h<1) return Math.max(1,Math.round(h*60))+' min'; if(h<48) return Math.round(h)+' h'; return Math.round(h/24)+' days'; };
UI.toast = function(msg, tone){
  const t=document.createElement('div'); t.className='toast '+(tone||''); t.textContent=msg; document.body.appendChild(t);
  requestAnimationFrame(()=>t.classList.add('show')); setTimeout(()=>{t.classList.remove('show'); setTimeout(()=>t.remove(),300)}, 3200);
};
UI.err = function(e){ UI.toast(e && e.message ? e.message : String(e), 'bad'); };
UI.go = h=>{ if(location.hash==='#'+h) render(); else location.hash=h; };
UI.rerender = ()=>render(true);

/* ---------- icons (Lucide paths, stroke 1.75) ---------- */
const IC = {
  dashboard:'<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  orders:'<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  products:'<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  customers:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  inventory:'<path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/><path d="M6 18h12"/><path d="M6 14h12"/><rect x="6" y="10" width="12" height="12"/>',
  intel:'<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
  warehouse:'<path d="M9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  reports:'<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6"/><path d="M8 18v-2"/><path d="M12 18v-4"/><path d="M16 18v-6"/>',
  marketing:'<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  integrations:'<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
  admin:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  shop:'<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  upload:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  sparkles:'<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
  search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  plus:'<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus:'<path d="M5 12h14"/>',
  x:'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  print:'<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/>',
  alert:'<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  purchase:'<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  wallet:'<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  truck:'<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62L18.3 9.38a1 1 0 0 0-.78-.38H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  menu:'<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
  moon:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  chev:'<path d="m9 18 6-6-6-6"/>',
  back:'<path d="m15 18-6-6 6-6"/>',
  download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  edit:'<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  package:'<path d="M16.5 9.4 7.55 4.24"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/>',
  tag:'<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r="1"/>',
  lock:'<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
};
UI.icon = (n,cls)=>'<svg class="ic '+(n==='sparkles'?'ic-ai ':'')+(cls||'')+'" viewBox="0 0 24 24" fill="none" stroke="'+(n==='sparkles'?'url(#ls-ai)':'currentColor')+'" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(IC[n]||'')+'</svg>';

/* ---------- product thumbnails (drawn by selling unit, coloured by category) ---------- */
UI.thumb = function(p, size){
  size = size||40; const cat = E.cat(p.cat)||{col:'#9AA3B8'}; const c = cat.col;
  const lbl = LS.ED.packLabel ? LS.ED.packLabel(p) : (p.packSize+(p.packUnit==='pc'?'':p.packUnit)).replace('.0','');
  const shapes = {
    bag:`<path d="M14 14 Q20 8 26 14 L30 14 Q36 10 38 16 L44 54 Q32 60 20 54 Z" transform="translate(-4 0)" fill="${c}" stroke="#0003"/><path d="M14 14 Q22 18 30 14" stroke="#0004" fill="none" transform="translate(-4 0)"/>`,
    pack:`<rect x="12" y="10" width="32" height="44" rx="5" fill="${c}" stroke="#0003"/><rect x="12" y="10" width="32" height="7" rx="3" fill="#0002"/>`,
    pouch:`<path d="M14 12 h28 l2 40 q-16 6 -32 0 z" fill="${c}" stroke="#0003"/><line x1="15" y1="18" x2="41" y2="18" stroke="#0004"/>`,
    bottle:`<rect x="24" y="6" width="8" height="8" rx="1" fill="#0004"/><path d="M22 14 h12 q6 6 6 14 v24 q0 4 -4 4 h-16 q-4 0 -4 -4 v-24 q0 -8 6 -14z" fill="${c}" stroke="#0003"/>`,
    can:`<rect x="13" y="12" width="30" height="42" rx="4" fill="${c}" stroke="#0003"/><rect x="34" y="6" width="7" height="8" rx="1" fill="#0004"/><path d="M18 12 q10 -8 20 0" stroke="#0005" fill="none"/>`,
    tin:`<rect x="12" y="12" width="32" height="42" rx="2" fill="${c}" stroke="#0003"/><circle cx="37" cy="16" r="3" fill="#0004"/><rect x="12" y="12" width="32" height="5" fill="#0002"/>`,
    block:`<path d="M10 24 l18 -8 l18 8 v20 l-18 8 l-18 -8z" fill="${c}" stroke="#0003"/><path d="M10 24 l18 8 l18 -8 M28 32 v20" stroke="#0003" fill="none"/>`,
    box:`<path d="M10 22 l18 -8 l18 8 v22 l-18 8 l-18 -8z" fill="${c}" stroke="#0003"/><path d="M10 22 l18 8 l18 -8 M28 30 v22" stroke="#0004" fill="none"/>`,
    roll:`<rect x="10" y="20" width="36" height="22" rx="4" fill="${c}" stroke="#0003"/><ellipse cx="10" cy="31" rx="4" ry="11" fill="#fff" stroke="#0003"/><circle cx="10" cy="31" r="3" fill="#0004"/>`,
    bucket:`<path d="M12 18 h32 l-4 36 h-24 z" fill="${c}" stroke="#0003"/><path d="M12 18 q16 -14 32 0" stroke="#0005" fill="none"/>`,
    jar:`<rect x="18" y="8" width="20" height="7" rx="2" fill="#0004"/><rect x="14" y="15" width="28" height="39" rx="6" fill="${c}" stroke="#0003"/>`,
    piece:`<path d="M23 8 h10 v14 l11 24 q2 8 -6 8 h-20 q-8 0 -6 -8 l11 -24z" fill="${c}" stroke="#0003"/><rect x="21" y="6" width="14" height="4" rx="1.5" fill="#0004"/>`,
    set:`<rect x="9" y="16" width="38" height="36" rx="4" fill="${c}" stroke="#0003"/><rect x="9" y="16" width="38" height="8" rx="3" fill="#0002"/><circle cx="18" cy="20" r="1.6" fill="#0005"/><circle cx="38" cy="20" r="1.6" fill="#0005"/>`,
    kit:`<rect x="8" y="18" width="40" height="34" rx="4" fill="${c}" stroke="#0003"/><path d="M21 18 v-5 h14 v5" fill="none" stroke="#0005" stroke-width="2.5"/><rect x="8" y="26" width="40" height="3" fill="#0002"/>`,
    pair:`<rect x="10" y="14" width="15" height="40" rx="2" fill="${c}" stroke="#0003"/><rect x="10" y="14" width="15" height="12" rx="2" fill="#0003"/><rect x="31" y="14" width="15" height="40" rx="2" fill="${c}" stroke="#0003"/><rect x="31" y="42" width="15" height="12" rx="2" fill="#0003"/>`,
    bundle:`<ellipse cx="28" cy="34" rx="18" ry="16" fill="none" stroke="${c}" stroke-width="5"/><ellipse cx="28" cy="34" rx="11" ry="9" fill="none" stroke="${c}" stroke-width="4"/><rect x="40" y="10" width="6" height="12" rx="1" fill="#0004"/>`
  };
  const body = shapes[p.sellUnit]||shapes.pack;
  return `<svg class="thumb" width="${size}" height="${size}" viewBox="0 0 56 60" role="img" aria-label="${esc(p.sellUnit)}"><rect x="0" y="0" width="56" height="60" rx="10" class="thumb-bg"/>${body}<rect x="13" y="33" width="30" height="13" rx="3" fill="#ffffffd9"/><text x="28" y="43" text-anchor="middle" font-size="${lbl.length>5?7.5:9}" font-weight="700" font-family="Inter,sans-serif" fill="#0B1020">${esc(lbl)}</text></svg>`;
};

/* ---------- chips ---------- */
const ST_TONE = {'Draft':'muted','Pending approval':'warn','Confirmed':'info','Picking':'info','Picked':'info','Packed':'info','Dispatched':'ok','Delivered':'ok','Cancelled':'bad'};
UI.stChip = s=>`<span class="chip ${ST_TONE[s]||''}">${esc(s)}</span>`;
UI.chChip = ch=>`<span class="chip ch-${ch}">${ch==='staff'?'Staff desk':ch==='portal'?'Portal':ch==='handwritten'?'Handwritten':ch==='tally'?'Tally':esc(ch)}</span>`;
UI.clsChip = c=>`<span class="chip cls cls-${c==='Non-moving'?'none':c.toLowerCase()}">${esc(c)}</span>`;
UI.confChip = c=>{ const cfg=E.cfg(); const k = c>=cfg.confHigh?'high':c>=cfg.confLow?'medium':'low'; return `<span class="chip conf conf-${k}" title="Confidence ${Math.round(c*100)}%">${k==='high'?'High':k==='medium'?'Check':'Low'} · ${Math.round(c*100)}%</span>`; };
UI.actChip = a=>`<span class="chip ${a.tone||''}" title="${esc(a.why)}">${esc(a.k)}</span>`;

/* ---------- charts ---------- */
UI.bars = function(data, opt){
  opt=opt||{}; const h=opt.h||160, w=opt.w||640, pad=24; const n=data.length; const max=Math.max(1,...data.map(d=>d.v));
  const bw=(w-pad)/n;
  let s=`<svg class="chart" viewBox="0 0 ${w} ${h+22}" preserveAspectRatio="none" role="img" aria-label="${esc(opt.label||'chart')}">`;
  [0.5,1].forEach(f=>{ const y=h-(h-10)*f; s+=`<line x1="${pad}" x2="${w}" y1="${y}" y2="${y}" class="grid"/><text x="0" y="${y+4}" class="axis">${esc(opt.short?opt.short(max*f):Math.round(max*f))}</text>`; });
  data.forEach((d,i)=>{ const bh=(h-10)*d.v/max; const x=pad+i*bw+bw*0.15; const cls=d.hl?'bar hl':'bar';
    s+=`<rect class="${cls}" x="${x}" y="${h-bh}" width="${bw*0.7}" height="${Math.max(0,bh)}" rx="3"><title>${esc(d.t||'')}: ${esc(opt.fmt?opt.fmt(d.v):d.v)}</title></rect>`;
    if(d.l && (n<=16 || i%Math.ceil(n/10)===0)) s+=`<text x="${x+bw*0.35}" y="${h+15}" text-anchor="middle" class="axis">${esc(d.l)}</text>`; });
  return s+'</svg>';
};
UI.spark = function(arr, w, h){
  w=w||120;h=h||28; const max=Math.max(1,...arr); const step=w/Math.max(1,arr.length-1);
  const pts=arr.map((v,i)=>(i*step).toFixed(1)+','+(h-2-(h-4)*v/max).toFixed(1)).join(' ');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="var(--color-primary)" stroke-width="1.5"/></svg>`;
};
UI.hbar = (v,max,tone)=>`<span class="hbar"><span class="${tone||''}" style="width:${Math.max(0,Math.min(100,max?v/max*100:0)).toFixed(1)}%"></span></span>`;
UI.kpi = (label, value, sub, href, tone)=>`<a class="kpi ${tone||''}" ${href?`href="#${href}"`:''}><span class="kpi-l">${esc(label)}</span><span class="kpi-v">${value}</span><span class="kpi-s">${sub||''}</span></a>`;

/* ---------- csv ---------- */
UI.csv = function(name, rows){
  const s = rows.map(r=>r.map(v=>{ v=v==null?'':String(v); return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; }).join(',')).join('\n');
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(['﻿'+s],{type:'text/csv'})); a.download=name+'.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};

/* ---------- modal ---------- */
UI.modal = function(title, body, actions){
  UI.closeModal();
  const m=document.createElement('div'); m.className='modal-wrap'; m.id='modal';
  m.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-h"><h3>${esc(title)}</h3><button class="icon-btn" data-act="close-modal" aria-label="Close">${UI.icon('x')}</button></div><div class="modal-b">${body}</div><div class="modal-f">${actions||''}</div></div>`;
  document.body.appendChild(m);
  gate(m);
  const f=m.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled])'); if(f) setTimeout(()=>f.focus(),30);
};
UI.closeModal = ()=>{ const m=document.getElementById('modal'); if(m) m.remove(); };
UI.A['close-modal'] = UI.closeModal;

/* ---------- product picker (searchable) ---------- */
UI.searchProducts = function(q, opt){
  opt=opt||{}; q=(q||'').trim();
  let list = E.products().filter(p=>p.active || opt.all);
  if(opt.cat) list=list.filter(p=>p.cat===opt.cat);
  if(q){ const m=E.match(q, 60); const set=new Map(m.map((x,i)=>[x.sku,i]));
    const qq=q.toLowerCase(); list.forEach(p=>{ if(!set.has(p.sku) && (p.sku.toLowerCase().includes(qq))) set.set(p.sku,-1); });
    list=list.filter(p=>set.has(p.sku)).sort((a,b)=>set.get(a.sku)-set.get(b.sku)); }
  return list;
};

/* ---------- navigation ---------- */
const NAV = [
  {g:'Dashboard', icon:'dashboard', area:'dashboard', items:[['dashboard','Dashboard']]},
  {g:'Orders', icon:'orders', area:'orders', items:[['orders','All orders'],['order-new','Create order'],['upload','Handwritten upload'],['review','Review queue'],['learning','Handwriting learning']]},
  {g:'Products', icon:'products', area:'products', items:[['catalogue','Catalogue'],['categories','Categories'],['item-groups','Item groups'],['price-lists','Price lists']]},
  {g:'Customers', icon:'customers', area:'customers', items:[['customers','Profiles'],['customer-pricing','Pricing'],['receivables','Dues and payments']]},
  {g:'Inventory', icon:'inventory', area:'inventory', items:[['stock','Stock overview'],['adjustments','Adjustments and receipts'],['movements','Movements'],['reservations','Reservations'],['expiry','Expiry']]},
  {g:'Purchases', icon:'purchase', area:'purchase', items:[['vendors','Vendors'],['purchase-orders','Purchase orders'],['po-new','New purchase order']]},
  {g:'Inventory intelligence', icon:'intel', area:'intel', items:[['classification','Movement classification'],['ageing','Inventory ageing'],['replenishment','Replenishment']]},
  {g:'Warehouse operations', icon:'warehouse', area:'warehouse', items:[['picking','Picking sheets'],['verification','Picking verification'],['packing','Packing'],['dispatch','Dispatch']]},
  {g:'Reports', icon:'reports', area:'reports', items:[['report-sales','Sales'],['report-orders','Orders'],['report-inventory','Inventory'],['report-customers','Customers']]},
  {g:'Marketing', icon:'marketing', area:'future', items:[['marketing','Planned for later']], future:true},
  {g:'Integrations', icon:'integrations', area:'tally', items:[['tally','TallyPrime']]},
  {g:'Administration', icon:'admin', area:'admin', items:[['org','Company profile'],['users','Users'],['roles','Roles'],['config','Configuration'],['import','Import data'],['audit','Audit logs']]}
];
const PORTAL_NAV = [{g:'My account', icon:'shop', area:'portal', items:[['shop','Shop'],['cart','Cart'],['portal-upload','Upload a handwritten order'],['my-orders','My orders']]}];
/* Who sees what. A route or menu item opens for anyone with at least one of its permissions.
   The owner has every permission; only owners see Users and Roles. */
const AREA_PERMS = {
  dashboard:['dashboard'], orders:['orders_create','orders_review','orders_approve'], products:['products_edit'],
  customers:['customers_edit'], intel:['intel'], reports:['reports'], warehouse:['warehouse_pick','warehouse_dispatch'],
  admin:['owner'], future:['dashboard'], tally:['tally'], purchase:['purchase'], import:['import'], credit:['credit']
};
function can(area){
  if(area==='portal') return E.isPortal();
  if(E.isPortal()) return false;
  if(area==='inventory') return E.can('inventory_adjust') ? true : E.can('inventory_view') ? 'view' : false;
  const ks = AREA_PERMS[area] || [area];
  return E.can(...ks);
}
const ROUTE_PERMS = {
  'dashboard':['dashboard'],
  'orders':['orders_view','orders_create','orders_review','orders_approve'], 'order':['orders_view','orders_create','orders_review','orders_approve'],
  'order-new':['orders_create'], 'order-edit':['orders_create','orders_review','orders_approve'], 'upload':['orders_create'],
  'review':['orders_review','orders_approve'], 'learning':['orders_review'],
  'catalogue':['products_view','products_edit','prices_edit'], 'product':['products_view','products_edit','prices_edit'], 'product-new':['products_edit'],
  'categories':['products_view','products_edit','prices_edit'], 'price-lists':['products_view','prices_edit'],
  'customers':['customers_view','customers_edit'], 'customer':['customers_view','customers_edit'], 'customer-new':['customers_edit'], 'customer-pricing':['customers_view'],
  'stock':['inventory_view','inventory_adjust'], 'movements':['inventory_view','inventory_adjust'], 'reservations':['inventory_view','inventory_adjust'], 'adjustments':['inventory_view','inventory_adjust'],
  'classification':['intel'], 'ageing':['intel'], 'replenishment':['intel'],
  'picking':['warehouse_pick'], 'pick':['warehouse_pick'], 'verification':['warehouse_pick'], 'packing':['warehouse_dispatch'], 'dispatch':['warehouse_dispatch'],
  'report-sales':['reports'], 'report-orders':['reports'], 'report-inventory':['reports'], 'report-customers':['reports'],
  'marketing':['dashboard'], 'integrations':['tally'], 'tally':['tally'],
  'users':['owner'], 'roles':['owner'], 'config':['config'], 'audit':['audit'], 'org':['org'], 'import':['import'],
  'item-groups':['products_view','products_edit','prices_edit'], 'expiry':['inventory_view','inventory_adjust'], 'receivables':['customers_view','customers_edit','credit'],
  'vendors':['purchase'], 'vendor':['purchase'], 'purchase-orders':['purchase'], 'po-new':['purchase'], 'po-edit':['purchase'], 'po-print':['purchase'], 'po':['purchase'],
  'doc':['orders_view','orders_create','orders_review','orders_approve'], 'wh-doc':['warehouse_pick','warehouse_dispatch']
};
UI.ROUTE_PERMS = ROUTE_PERMS;
function canRoute(key){
  if(['shop','cart','portal-upload','my-orders','my-order','my-doc','reorder'].includes(key)) return E.isPortal();
  if(E.isPortal()) return false;
  if(key==='no-access') return true;
  const ks = ROUTE_PERMS[key]; return ks ? E.can(...ks) : E.isOwner();
}
UI.canRoute = canRoute;
/* Buttons, forms and fields that need a permission. Hidden or switched off on screen, refused if clicked,
   and checked again in the engine and, when signed in, in the database. */
const ORD_EDIT=['orders_create','orders_review','orders_approve'], REVIEW=['orders_review','orders_approve'];
const ACT_PERMS = {
  'prod-edit':['products_edit','prices_edit'], 'prod-save':['products_edit','prices_edit'],
  'cust-edit':['customers_edit'], 'cust-save':['customers_edit'], 'cust-order':['orders_create'],
  'adj-pick':['inventory_adjust'], 'adj-save':['inventory_adjust'], 'rcv-save':['inventory_adjust'],
  'cfg-save':['config'], 'key-save':['config'], 'key-clear':['config'],
  'ord-cancel':['orders_cancel'], 'ord-cancel-go':['orders_cancel'], 'ord-confirm':['orders_approve'], 'ord-deliver':['warehouse_dispatch','orders_approve'],
  'pick-start':['warehouse_pick'], 'pk-done':['warehouse_pick'], 'pk-fill':['warehouse_pick'], 'pk-short':['warehouse_pick'], 'pp-pick':['warehouse_pick'],
  'pack-open':['warehouse_dispatch'], 'pack-save':['warehouse_dispatch'], 'disp-open':['warehouse_dispatch'], 'disp-save':['warehouse_dispatch'],
  'learn-del':['orders_review'], 'learn-ok':['orders_review'],
  'rv-add':REVIEW, 'rv-del':REVIEW, 'rv-hint':REVIEW, 'rv-save':REVIEW, 'rv-sub':REVIEW,
  'ed-add':ORD_EDIT, 'ed-cust':ORD_EDIT, 'ed-cust-clear':ORD_EDIT, 'ed-del':ORD_EDIT, 'ed-q-dec':ORD_EDIT, 'ed-q-inc':ORD_EDIT, 'ed-save':ORD_EDIT, 'ed-price-reset':ORD_EDIT,
  'ed-price':['orders_price'], 'ed-price-set':['orders_price'],
  'up-read':['orders_create'], 'up-sample':['orders_create'], 'up-text':['orders_create'],
  'csv-import':['import'], 'csv-check':['import'], 'csv-go':['import'], 'imp-open':['import'], 'imp-check':['import'], 'imp-go':['import'],
  'cat-csv':['export'], 'cl-csv':['export'], 'orders-csv':['export'], 'r-csv':['export'], 'rp-csv':['export'], 'stock-csv':['export'], 'cloud-download':['export'],
  'cloud-xlsx-open':['owner'], 'user-add':['owner'], 'user-save':['owner'], 'user-edit':['owner'], 'user-remove':['owner'], 'user-remove-go':['owner'],
  'role-add':['owner'], 'role-save':['owner'], 'role-edit':['owner'], 'role-reset':['owner'], 'role-del':['owner'],
  'pay-open':['credit','customers_edit'], 'cp-clear':['prices_edit'],
  'grp-new':['products_edit'], 'grp-edit':['products_edit'], 'grp-del':['products_edit'], 'grp-del-ok':['products_edit'],
  'ci-pick':['customers_edit'], 'ci-add':['customers_edit'], 'ci-add-hist':['customers_edit'], 'ci-rm':['customers_edit'], 'ci-rm-ok':['customers_edit'],
  'rcv-csv':['export'], 'ex-csv':['export'],
  'tly-save':['tally'], 'tly-test':['tally'], 'tly-key-save':['tally'], 'tly-key-clear':['tally'], 'tly-pull':['tally'], 'tly-link':['tally'], 'tly-review':['tally','import'], 'tly-fill':['tally'],
  'tly-send':['tally'], 'tly-retry':['tally'], 'tly-retry-all':['tally'], 'tly-queue':['tally'], 'tly-log-csv':['tally'],
  'acct-add':['owner'], 'acct-edit':['owner'], 'acct-save':['owner'], 'acct-update':['owner'], 'acct-remove':['owner']
};
const ON_PERMS = { 'disc':['prices_edit'], 'cp-set':['prices_edit'], 'ed-q':ORD_EDIT, 'ed-qty':ORD_EDIT, 'ed-note':ORD_EDIT, 'ed-cust-q':ORD_EDIT, 'rv-ok':REVIEW, 'rv-sku':REVIEW, 'rv-why':REVIEW, 'rv-q':REVIEW, 'pk-ok':['warehouse_pick'], 'pk-q':['warehouse_pick'] };
UI.ACT_PERMS = ACT_PERMS; UI.ON_PERMS = ON_PERMS;
function allowed(map, name){ const ks=map[name]; if(!ks) return true; if(E.isPortal()) return true; return E.can(...ks); }  // unlisted acts (sign-in screens) need no loaded data
UI.allowedAct = name=>allowed(ACT_PERMS, name);
/* Hide what this person can't use. Runs after every page and every pop-up is drawn. */
function gate(root){
  if(!root || E.isPortal()) return;
  root.querySelectorAll('[data-act]').forEach(el=>{ if(!allowed(ACT_PERMS, el.dataset.act)) el.remove(); });
  root.querySelectorAll('form[data-submit]').forEach(f=>{ if(!allowed(ACT_PERMS, f.dataset.submit)){ f.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=true); const b=f.id && root.querySelector(`button[form="${f.id}"]`); if(b) b.remove(); } });
  root.querySelectorAll('[data-on]').forEach(el=>{ if(!allowed(ON_PERMS, el.dataset.on)) el.disabled=true; });
  root.querySelectorAll('a[href^="#"]').forEach(a=>{ const r=resolve(decodeURIComponent(a.getAttribute('href').slice(1))); if(r && !canRoute(r.key) && a.classList.contains('btn')) a.remove(); });
}
UI.gate = gate;
UI.can = can;
function navHtml(cur){
  const role=E.session().role;
  const groups = (role==='Customer portal' ? PORTAL_NAV : NAV).map(g=>Object.assign({}, g, {items:g.items.filter(([h])=>canRoute(h))})).filter(g=>g.items.length);
  const review = E.orders().filter(o=>o.st==='Draft'&&o.ch==='handwritten' || o.st==='Pending approval').length;
  const pick = E.orders().filter(o=>o.st==='Confirmed'||o.st==='Picking').length;
  const cartN = (UI.state.cart||[]).length;
  return groups.map(g=>`<div class="nav-g ${g.future?'future':''}"><div class="nav-gh">${UI.icon(g.icon)}<span>${esc(g.g)}</span>${g.future?'<span class="soon">Later</span>':''}</div>${g.items.map(([h,l])=>{
    let badge=''; if(h==='review'&&review) badge=`<span class="badge">${review}</span>`; if(h==='picking'&&pick) badge=`<span class="badge">${pick}</span>`; if(h==='cart'&&cartN) badge=`<span class="badge">${cartN}</span>`;
    const active = cur===h || (cur.startsWith(h+'-') && !NAV.some(gg=>gg.items.some(([x])=>x!==h&&cur.startsWith(x))));
    return `<a class="nav-i ${active?'on':''}" href="#${h}">${esc(l)}${badge}</a>`; }).join('')}</div>`).join('');
}

/* ---------- routes ---------- */
const ROUTES = [ // [prefix, view, area]
  ['dashboard','dashboard','dashboard'],['orders','orders','orders'],['order-new','orderEdit','orders'],['order-edit','orderEdit','orders'],['order','order','orders'],['doc','doc','orders'],
  ['upload','upload','orders'],['review','review','orders'],['learning','learning','orders'],
  ['catalogue','catalogue','products'],['product-new','productEdit','products'],['product','product','products'],['categories','categories','products'],['price-lists','priceLists','products'],['item-groups','itemGroups','products'],
  ['customers','customers','customers'],['customer-new','customerEdit','customers'],['customer-pricing','customerPricing','customers'],['customer','customer','customers'],['receivables','receivables','customers'],
  ['stock','stock','inventory'],['adjustments','adjustments','inventory'],['movements','movements','inventory'],['reservations','reservations','inventory'],['expiry','expiry','inventory'],
  ['vendors','vendors','purchase'],['vendor','vendor','purchase'],['purchase-orders','purchaseOrders','purchase'],['po-new','poEdit','purchase'],['po-edit','poEdit','purchase'],['po-print','poPrint','purchase'],['po','po','purchase'],
  ['classification','classification','intel'],['ageing','ageing','intel'],['replenishment','replenishment','intel'],
  ['picking','picking','warehouse'],['pick','pick','warehouse'],['verification','verification','warehouse'],['packing','packing','warehouse'],['dispatch','dispatch','warehouse'],['wh-doc','doc','warehouse'],
  ['report-sales','reportSales','reports'],['report-orders','reportOrders','reports'],['report-inventory','reportInventory','reports'],['report-customers','reportCustomers','reports'],
  ['marketing','future','future'],['integrations','tally','tally'],['tally','tally','tally'],
  ['org','org','admin'],['import','importData','import'],['users','users','admin'],['roles','roles','admin'],['config','config','admin'],['audit','audit','admin'],
  ['no-access','noAccess','none'],
  ['shop','shop','portal'],['cart','cart','portal'],['portal-upload','upload','portal'],['my-orders','myOrders','portal'],['my-order','order','portal'],['my-doc','doc','portal']
];
function resolve(hash){
  if(hash==='no-access') return {view:'noAccess', param:'', area:'none', key:'no-access'};
  const sorted = ROUTES.slice().sort((a,b)=>b[0].length-a[0].length);
  for(const [p,v,area] of sorted){ if(hash===p) return {view:v, param:'', area, key:p}; if(hash.startsWith(p+'-')) return {view:v, param:hash.slice(p.length+1), area, key:p}; }
  return null;
}
function home(){
  if(E.isPortal()) return 'shop';
  const first = ['dashboard','orders','review','picking','packing','dispatch','catalogue','stock','customers','report-sales','config','audit'].find(canRoute);
  return first || 'no-access';
}

let lastHash='';
function render(keepScroll){
  let hash = decodeURIComponent(location.hash.slice(1));
  let r = resolve(hash);
  if(hash!==lastHash && keepScroll!==true) UI.closeModal();
  if(!r || !canRoute(r.key)){ hash=home(); r=resolve(hash); if(location.hash!=='#'+hash){ history.replaceState(null,'','#'+hash); } }
  document.getElementById('nav').innerHTML = navHtml(hash);
  document.getElementById('who').innerHTML = UI.whoHtml ? UI.whoHtml() : whoHtml();
  const main=document.getElementById('main');
  const y=window.scrollY;
  let html;
  try{ html = UI.V[r.view](r.param, r.key); }catch(e){ console.error(e); html=`<div class="page"><div class="empty"><h2>Something went wrong</h2><p>${esc(e.message)}</p></div></div>`; }
  main.innerHTML = (E.isStale()?`<div class="stale">${UI.icon('alert')} This demo's data was made on ${esc(E.anchor())}. <button class="link" data-act="reset-data">Refresh demo data</button></div>`:'') + html;
  if(UI.after){ const f=UI.after; UI.after=null; try{ f(); }catch(e){ console.error(e); } }
  gate(main);
  document.body.classList.remove('nav-open');
  if(keepScroll===true || hash===lastHash) window.scrollTo(0,y); else window.scrollTo(0,0);
  lastHash=hash;
  document.title = (main.querySelector('h1')?main.querySelector('h1').textContent+' · ':'')+'LoopShift Commerce'+(LS.ED.titleSuffix||'');
}
UI.render = render;
UI.home = home;

function whoHtml(){
  const s=E.session();
  const opts = E.roleNames().concat(['Customer portal']).map(r=>`<option value="${esc(r)}" ${s.role===r?'selected':''}>${esc(r)}</option>`).join('');
  let extra='';
  if(s.role==='Customer portal'){
    extra = `<select data-on="portal-cust" aria-label="Customer">${E.customers().filter(c=>c.id!=='C000').map(c=>`<option value="${c.id}" ${c.id===s.cust?'selected':''}>${esc(c.name)}</option>`).join('')}</select>`;
  } else {
    const users=E.users().filter(u=>u.role===s.role);
    extra = users.length>1 ? `<select data-on="user" aria-label="User">${users.map(u=>`<option value="${u.id}" ${u.id===s.user?'selected':''}>${esc(u.name)}</option>`).join('')}</select>` : `<span class="who-n">${esc((users[0]||E.user()).name)}</span>`;
  }
  return `<label class="who-l">Viewing as</label><select data-on="role" aria-label="Role">${opts}</select>${extra}`;
}
UI.on = {};
UI.stateInit = [];
UI.on.role = function(el){
  if(E.isLive()) return; // signed-in accounts keep the role they were given
  const role=el.value; const u=E.users().find(x=>x.role===role) || (role!=='Customer portal' && {id:E.session().user});
  E.setSession({role, user: u?u.id:E.session().user});
  E.log('Switched view', role);
  location.hash = home(); render();
};
UI.on.user = el=>{ E.setSession({user:el.value}); render(true); };
UI.on['portal-cust'] = el=>{ E.setSession({cust:el.value}); UI.state.cart=[]; render(true); };

UI.A['reset-data'] = ()=>{ UI.modal('Refresh demo data', '<p>This rebuilds the sample catalogue, customers, orders and stock as of today, and removes every change made in this browser. Your configuration and API key stay.</p>', '<button class="btn" data-act="close-modal">Keep my data</button><button class="btn danger" data-act="reset-confirm">Refresh data</button>'); };
UI.A['reset-confirm'] = ()=>{ UI.closeModal(); E.reset(); UI.state={}; UI.stateInit.forEach(f=>f()); UI.toast('Demo data refreshed'); render(); };
UI.A['toggle-nav'] = ()=>document.body.classList.toggle('nav-open');
UI.A['theme'] = ()=>{ const r=document.documentElement; const d=r.getAttribute('data-theme')==='dark'?'light':'dark'; r.setAttribute('data-theme',d); localStorage.setItem('loopshift-theme',d); document.getElementById('theme-btn').innerHTML=UI.icon(d==='dark'?'sun':'moon'); };
UI.A['back'] = ()=>history.back();
UI.A['print'] = ()=>window.print();

/* ---------- global events ---------- */
document.addEventListener('click', e=>{
  const a=e.target.closest('[data-act]'); if(!a) return;
  const f=UI.A[a.dataset.act]; if(!f) return;
  if(a.tagName==='A' || a.tagName==='BUTTON') e.preventDefault();
  if(!allowed(ACT_PERMS, a.dataset.act)){ UI.err(new Error('You don\'t have permission to do that. The owner can change this under Administration > Users.')); return; }
  try{ f(a,e); }catch(err){ UI.err(err); }
});
function onField(e){
  const el=e.target.closest('[data-on]'); if(!el) return;
  const texty = el.matches('input[type=search],input[type=text],input[type=number],input:not([type]),textarea');
  const live = el.dataset.live!=null;
  if(e.type==='input'){ if(!(texty && live)) return; }
  else if(texty && live) return;
  if(!allowed(ON_PERMS, el.dataset.on)) return;
  const f=UI.on[el.dataset.on]; if(f){ try{ f(el,e); }catch(err){ UI.err(err); } }
}
document.addEventListener('input', onField);
document.addEventListener('change', onField);
document.addEventListener('submit', e=>{ const f=e.target.closest('form[data-submit]'); if(!f) return; e.preventDefault(); if(!allowed(ACT_PERMS, f.dataset.submit)){ UI.err(new Error('You don\'t have permission to do that.')); return; } const h=UI.A[f.dataset.submit]; if(h){ try{ h(f,e); }catch(err){ UI.err(err); } } });
document.addEventListener('keydown', e=>{ if(e.key==='Escape') UI.closeModal(); });
UI.formData = f=>Object.fromEntries(new FormData(f).entries());

/* keep search inputs focused while results re-render */
UI.refocus = function(sel){
  const el=document.querySelector(sel); if(!el) return;
  const v=el.value; el.focus(); try{ el.setSelectionRange(v.length,v.length); }catch(e){}
};
UI.debounce = (fn,ms)=>{ let t; return function(){ const a=arguments; clearTimeout(t); t=setTimeout(()=>fn.apply(this,a), ms||180); }; };

UI.start = function(loaded){
  if(!loaded) E.load();
  const th = localStorage.getItem('loopshift-theme') || (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
  document.documentElement.setAttribute('data-theme', th);
  document.getElementById('theme-btn').innerHTML=UI.icon(th==='dark'?'sun':'moon');
  if(!UI._started){ window.addEventListener('hashchange', ()=>render()); UI._started=true; }
  render();
};
})();
