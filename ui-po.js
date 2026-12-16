/* LoopShift Commerce: Purchases. Vendors, purchase orders made from the SKU list, print or PDF and Excel export,
   receiving against the order with batch and expiry. Nothing is sent to vendors automatically. */
(function(){
'use strict';
const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V, A=UI.A, ON=UI.on, esc=UI.esc;
const part=(id,html)=>{ const el=document.getElementById(id); if(el) el.innerHTML=html; };
const iso=ts=>{ const d=new Date(ts||Date.now()); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const fromIso=s=>{ if(!s) return null; const [y,m,d]=s.split('-').map(Number); return new Date(y,m-1,d,12).getTime(); };
const day=ts=>ts?new Date(ts).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'';
const req='<span class="req" aria-hidden="true">*</span>';
const can=()=>E.canPurchase();
const uniq=k=>[...new Set(E.products().map(p=>p[k]).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b)));
const OPEN=['Draft','Sent','Partly received'];
UI.poChip=s=>`<span class="chip po-${s.toLowerCase().replace(/\s+/g,'-')}">${esc(s)}</span>`;
const nf=html=>`<div class="page"><div class="empty"><h2>${html}</h2></div></div>`;

/* ---------- vendors ---------- */
UI.state.ven={q:''}; UI.stateInit.push(()=>{ UI.state.ven={q:''}; });
V.vendors=function(){ const vs=E.vendors(); const pos=E.pos(); const open=pos.filter(p=>p.st==='Sent'||p.st==='Partly received');
  return `<div class="page"><div class="ph"><div><h1>Vendors</h1><p class="sub">Who you buy from, and the brands and manufacturers each one supplies</p></div><div class="ph-a">${can()?`<a class="btn" href="#import-vendors">${UI.icon('upload')}Import</a><button class="btn primary" data-act="ven-new">${UI.icon('plus')}Add vendor</button>`:''}</div></div>
  <div class="kpis">${UI.kpi('Vendors',vs.length,'')}${UI.kpi('Open purchase orders',open.length,'Sent, not fully received','purchase-orders')}${UI.kpi('On order',UI.money(open.reduce((s,p)=>s+E.poTotals(p).total,0)),'Including GST')}${UI.kpi('Drafts',pos.filter(p=>p.st==='Draft').length,'Not sent yet','purchase-orders')}</div>
  <div class="toolbar"><input type="search" placeholder="Search vendors, brands, manufacturers" value="${esc(UI.state.ven.q)}" data-on="ven-q" data-live></div>
  <div class="card" id="ven-list">${venTable()}</div></div>`; };
function venTable(){ const q=UI.state.ven.q.toLowerCase(); const vs=E.vendors().filter(v=>!q||[v.name,v.contact,v.phone,(v.brands||[]).join(' '),(v.mfrs||[]).join(' ')].join(' ').toLowerCase().includes(q));
  if(!vs.length) return `<div class="empty"><p>${E.vendors().length?'No vendors match.':'No vendors yet. Add the businesses you buy from, or import them from Excel.'}</p></div>`;
  return `<div class="tw"><table class="t"><thead><tr><th>Vendor</th><th>Contact</th><th>Supplies</th><th class="r">Items</th><th class="r">Open POs</th><th></th></tr></thead><tbody>${vs.map(v=>{const n=E.vendorProducts(v.id).length;const op=E.pos().filter(p=>p.vendor===v.id&&OPEN.includes(p.st)).length;
   return `<tr class="click" data-act="go" data-h="vendor-${v.id}"><td><b>${esc(v.name)}</b>${v.gstin?`<div class="small muted mono">${esc(v.gstin)}</div>`:''}</td><td>${esc(v.contact||'')}<div class="small muted">${esc(v.phone||'')}${v.email?' · '+esc(v.email):''}</div></td><td class="small">${esc((v.brands||[]).concat(v.mfrs||[]).join(', '))||'<span class="muted">Not set</span>'}</td><td class="r">${n}</td><td class="r">${op||''}</td><td>${can()?`<a class="btn sm" href="#po-new-${v.id}">New PO</a>`:''}</td></tr>`;}).join('')}</tbody></table></div>`; }
ON['ven-q']=UI.debounce(el=>{ UI.state.ven.q=el.value; part('ven-list',venTable()); },150);
function venForm(v){ const isNew=!v; v=v||{}; UI.state.venId=isNew?null:v.id;
  const f=(k,l,o)=>{o=o||{};return `<label class="f ${o.wide?'wide':''}">${l}${o.req?' '+req:''}<input name="${k}" value="${esc(v[k]!=null?(Array.isArray(v[k])?v[k].join(', '):v[k]):'')}" ${o.attr||''} ${o.req?'required':''}>${o.h?`<span class="hint">${o.h}</span>`:''}</label>`;};
  UI.modal(isNew?'Add vendor':'Edit '+v.name, `<form id="vf" data-submit="ven-save" class="form-grid">
   ${f('name','Vendor name',{req:true,wide:true})}${f('contact','Contact person')}${f('phone','Mobile number',{attr:'inputmode="tel"'})}${f('email','Email',{attr:'type="email"',h:'Where you send purchase orders'})}${f('gstin','GSTIN',{attr:'maxlength="15" style="text-transform:uppercase"',h:'Decides CGST and SGST, or IGST'})}
   ${f('addr','Address',{wide:true})}
   ${f('brands','Brands supplied',{wide:true,attr:'list="vf-b"',h:'Separate with commas. Items of these brands are offered on this vendor\'s POs. Known brands: '+esc(uniq('brand').slice(0,8).join(', ')||'none yet')})}
   ${f('mfrs','Manufacturers supplied',{wide:true,h:'Separate with commas. Known: '+esc(uniq('mfr').slice(0,8).join(', ')||'none yet')})}
   ${f('terms','Payment terms (days)',{attr:'type="number" min="0" max="365"',h:'Printed on the PO'})}${f('note','Note')}
   <datalist id="vf-b">${uniq('brand').map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
  </form>`, `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="vf">${isNew?'Add vendor':'Save'}</button>`); }
A['ven-new']=()=>venForm(null);
A['ven-edit']=el=>venForm(E.vendor(el.dataset.id));
A['ven-save']=f=>{ const d=UI.formData(f); const id=E.saveVendor(d, UI.state.venId||undefined); UI.closeModal(); UI.toast('Vendor saved','ok'); UI.go('vendor-'+id); UI.rerender(); };
V.vendor=function(id){ const v=E.vendor(id); if(!v) return nf('Vendor not found');
  const items=E.vendorProducts(id); const pos=E.pos().filter(p=>p.vendor===id); const sug=E.poSuggest(id); const sm={}; sug.forEach(s=>sm[s.sku]=s);
  return `<div class="page"><div class="ph"><div><a class="crumb" href="#vendors">${UI.icon('back')}Vendors</a><h1>${esc(v.name)}</h1><p class="sub">${esc([v.contact,v.phone,v.email].filter(Boolean).join(' · '))}</p></div><div class="ph-a">${can()?`<button class="btn" data-act="ven-edit" data-id="${id}">${UI.icon('edit')}Edit</button><a class="btn primary" href="#po-new-${id}">${UI.icon('plus')}New purchase order</a>`:''}</div></div>
  <div class="grid2"><div class="card"><div class="card-h"><h2>Details</h2></div><dl class="dl"><dt>GSTIN</dt><dd>${esc(v.gstin||'')||'Not given'}</dd><dt>Address</dt><dd>${esc(v.addr||'')||'Not given'}</dd><dt>Brands</dt><dd>${esc((v.brands||[]).join(', '))||'None'}</dd><dt>Manufacturers</dt><dd>${esc((v.mfrs||[]).join(', '))||'None'}</dd><dt>Payment terms</dt><dd>${v.terms!=null?v.terms+' days':'Not set'}</dd>${v.note?`<dt>Note</dt><dd>${esc(v.note)}</dd>`:''}</dl></div>
   <div class="card"><div class="card-h"><h2>Purchase orders</h2></div>${pos.length?`<table class="t compact"><tbody>${pos.slice(0,10).map(p=>`<tr class="click" data-act="go" data-h="po-${p.id}"><td class="mono">${esc(p.id)}</td><td>${day(p.ts)}</td><td class="r num">${UI.money(E.poTotals(p).total)}</td><td>${UI.poChip(p.st)}</td></tr>`).join('')}</tbody></table>`:'<p class="muted">None yet.</p>'}</div></div>
  <div class="card"><div class="card-h"><h2>Items from this vendor <span class="muted small">(${items.length})</span></h2></div>${items.length?`<div class="tw"><table class="t compact"><thead><tr><th></th><th>Item</th><th>Brand</th><th class="r">Cost price</th><th class="r">Available</th><th class="r">Suggested order</th></tr></thead><tbody>${items.map(p=>`<tr><td>${UI.thumb(p,28)}</td><td><a href="#product-${p.sku}">${esc(p.name)}</a><div class="muted small sku">${p.sku}</div></td><td class="small">${esc(p.brand||p.mfr||'')}</td><td class="r num">${p.cost!=null?UI.m2(p.cost):'<span class="muted">—</span>'}</td><td class="r num">${UI.q(E.bal(p.sku).A)}</td><td class="r num">${sm[p.sku]?UI.q(sm[p.sku].qty):''}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Add the brands or manufacturers this vendor supplies, and set brand or manufacturer on your items. Their items then show here and on new purchase orders.</p>'}</div></div>`; };

/* ---------- purchase order list ---------- */
UI.state.pol={f:'open'}; UI.stateInit.push(()=>{ UI.state.pol={f:'open'}; });
V.purchaseOrders=function(){ const all=E.pos(); const f=UI.state.pol.f;
  const list=all.filter(p=>f==='all'||(f==='open'?OPEN.includes(p.st):p.st===f));
  const cnt=s=>all.filter(p=>p.st===s).length;
  return `<div class="page"><div class="ph"><div><h1>Purchase orders</h1><p class="sub">Made from your SKU list for a vendor. Print or export each one and send it yourself.</p></div><div class="ph-a">${can()?`<a class="btn primary" href="#po-new">${UI.icon('plus')}New purchase order</a>`:''}</div></div>
  <div class="toolbar">${[['open','Open',all.filter(p=>OPEN.includes(p.st)).length],['Draft','Draft',cnt('Draft')],['Sent','Sent',cnt('Sent')],['Partly received','Partly received',cnt('Partly received')],['Received','Received',cnt('Received')],['Cancelled','Cancelled',cnt('Cancelled')],['all','All',all.length]].map(([k,l,n])=>`<button class="tab ${f===k?'on':''}" data-act="pol-f" data-v="${k}">${l} <span class="muted">${n}</span></button>`).join('')}</div>
  <div class="card">${list.length?`<div class="tw"><table class="t"><thead><tr><th>PO</th><th>Date</th><th>Vendor</th><th class="r">Items</th><th class="r">Total</th><th>Expected</th><th>Received</th><th>Status</th></tr></thead><tbody>${list.map(p=>{const t=E.poTotals(p);const pct=t.qty?Math.round(t.recv/t.qty*100):0;return `<tr class="click" data-act="go" data-h="po-${p.id}"><td class="mono">${esc(p.id)}</td><td>${day(p.ts)}</td><td>${esc(p.vname)}</td><td class="r">${p.lines.length}</td><td class="r num">${UI.money(t.total)}</td><td>${p.expected?day(p.expected):''}</td><td>${p.st==='Draft'||p.st==='Cancelled'?'':`<div class="meter"><i style="width:${pct}%"></i></div><span class="small muted">${pct}%</span>`}</td><td>${UI.poChip(p.st)}</td></tr>`;}).join('')}</tbody></table></div>`:`<div class="empty"><p>No purchase orders here.</p>${can()&&!all.length?'<a class="btn primary" href="#po-new">Make the first one</a>':''}</div>`}</div></div>`; };
A['pol-f']=el=>{ UI.state.pol.f=el.dataset.v; UI.rerender(true); };

/* ---------- new or edit purchase order ---------- */
V.poEdit=function(param, key){
  if(!can()) return nf('Your role cannot make purchase orders');
  const editing = key==='po-edit'; const po=editing?E.po(param):null;
  if(editing && !po) return nf('Purchase order not found');
  if(editing && po.st!=='Draft') return nf('Only a draft can be edited');
  const sig=(editing?'e:':'n:')+(param||'');
  if(!UI.state.poD || UI.state.poD.sig!==sig){
    UI.state.poD = po ? {sig, id:po.id, vendor:po.vendor, lines:po.lines.map(l=>({sku:l.sku,qty:l.qty,rate:l.rate})), expected:po.expected?iso(po.expected):'', note:po.note||'', brand:'', mfr:'', all:false}
      : {sig, id:null, vendor:E.vendor(param)?param:'', lines:[], expected:'', note:'', brand:'', mfr:'', all:false};
  }
  const D=UI.state.poD; const vs=E.vendors();
  if(!vs.length) return `<div class="page narrow"><div class="ph"><div><a class="crumb" href="#purchase-orders">${UI.icon('back')}Purchase orders</a><h1>New purchase order</h1></div></div><div class="card empty"><p>Add a vendor first.</p><a class="btn primary" href="#vendors">Go to vendors</a></div></div>`;
  return `<div class="page"><div class="ph"><div><a class="crumb" href="#${editing?'po-'+po.id:'purchase-orders'}">${UI.icon('back')}${editing?esc(po.id):'Purchase orders'}</a><h1>${editing?'Edit '+esc(po.id):'New purchase order'}</h1></div></div>
  <div class="card"><div class="form-grid">
   <label class="f">Vendor ${req}<select data-on="po-v"><option value="">Choose a vendor</option>${vs.map(v=>`<option value="${v.id}" ${v.id===D.vendor?'selected':''}>${esc(v.name)}</option>`).join('')}</select></label>
   <label class="f">Expected by<input type="date" value="${esc(D.expected)}" min="${iso()}" data-on="po-exp"></label>
   <label class="f wide">Note for the vendor<input value="${esc(D.note)}" data-on="po-note" placeholder="For example deliver to the back gate before 10 am"></label>
  </div>${D.vendor?venLine(D.vendor):''}</div>
  ${D.vendor?`<div class="card"><div class="card-h"><h2>Items</h2><div class="card-a"><button class="btn sm" data-act="po-sug">Add suggested quantities</button>${E.vendorProducts(D.vendor).length?`<button class="btn sm" data-act="po-allv">Add all this vendor's items</button>`:''}</div></div>
   <div class="toolbar po-add"><input id="po-item" list="po-dl" placeholder="Type an item name or SKU" data-on="po-item" autocomplete="off" aria-label="Add an item">
    <select data-on="po-brand"><option value="">Any brand</option>${uniq('brand').map(b=>`<option ${b===D.brand?'selected':''}>${esc(b)}</option>`).join('')}</select>
    <select data-on="po-mfr"><option value="">Any manufacturer</option>${uniq('mfr').map(b=>`<option ${b===D.mfr?'selected':''}>${esc(b)}</option>`).join('')}</select>
    <label class="tick"><input type="checkbox" data-on="po-all" ${D.all?'checked':''}>All items, not just this vendor's</label></div>
   <datalist id="po-dl">${dlOpts()}</datalist>
   <div id="po-lines">${linesHtml()}</div>
   <div class="row-end"><a class="btn" href="#${editing?'po-'+po.id:'purchase-orders'}">Cancel</a><button class="btn primary" data-act="po-save">${editing?'Save changes':'Save as draft'}</button></div></div>`:''}</div>`;
};
function venLine(vid){ const v=E.vendor(vid); const n=E.vendorProducts(vid).length; return `<p class="small muted">${esc([v.contact,v.phone,v.email].filter(Boolean).join(' · '))}${v.terms!=null?' · pays in '+v.terms+' days':''} · ${n?n+' items from this vendor':'No brands or manufacturers set, so all items are offered'}</p>`; }
function pool(){ const D=UI.state.poD; const vp=E.vendorProducts(D.vendor); let list=(D.all||!vp.length)?E.products().filter(p=>p.active!==false):vp;
  if(D.brand) list=list.filter(p=>p.brand===D.brand); if(D.mfr) list=list.filter(p=>p.mfr===D.mfr); return list; }
function dlOpts(){ return pool().slice(0,400).map(p=>`<option value="${esc(p.sku+' · '+p.name)}">${esc((p.brand||'')+(p.cost!=null?' · cost ₹'+p.cost:''))}</option>`).join(''); }
function linesHtml(){ const D=UI.state.poD; const v=E.vendor(D.vendor)||{}; const org=E.org(); const inter=!!(v.gstin && org.stateCode && v.gstin.slice(0,2)!==org.stateCode);
  if(!D.lines.length) return '<p class="muted">No items yet. Type an item above, or add suggested quantities.</p>';
  let tx=0, gst=0;
  const rows=D.lines.map((l,i)=>{ const p=E.product(l.sku); const amt=(+l.qty||0)*(+l.rate||0); tx+=amt; gst+=amt*(p.gst||0)/100; const b=E.bal(l.sku);
    return `<tr><td>${UI.thumb(p,28)}</td><td>${esc(p.name)}<div class="muted small sku">${p.sku}${p.brand?' · '+esc(p.brand):''} · available ${UI.q(b.A)}</div></td><td class="r"><input class="num-in" type="number" min="0" step="any" value="${l.qty}" data-on="po-q" data-i="${i}" aria-label="Quantity"> <span class="small muted">${esc(p.sellUnit)}</span></td><td class="r"><input class="num-in" type="number" min="0" step="0.01" value="${l.rate}" data-on="po-r" data-i="${i}" aria-label="Rate"></td><td class="r small">${p.gst}%</td><td class="r num">${UI.m2(amt)}</td><td><button class="icon-btn" data-act="po-rm" data-i="${i}" title="Remove">${UI.icon('x')}</button></td></tr>`; }).join('');
  return `<div class="tw"><table class="t compact"><thead><tr><th></th><th>Item</th><th class="r">Quantity</th><th class="r">Rate ₹</th><th class="r">GST</th><th class="r">Amount</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
   <div class="totals"><div><span>Taxable value</span><b>${UI.m2(tx)}</b></div>${inter?`<div><span>IGST</span><b>${UI.m2(gst)}</b></div>`:`<div><span>CGST</span><b>${UI.m2(gst/2)}</b></div><div><span>SGST</span><b>${UI.m2(gst/2)}</b></div>`}<div class="grand"><span>Total</span><b>${UI.m2(tx+gst)}</b></div></div>
   <p class="small muted">Rates start at each item's cost price. ${inter?'The vendor is in another state, so IGST applies.':'CGST and SGST apply'+(v.gstin?'':' unless the vendor\'s GSTIN shows another state')+'.'}</p>`; }
const redrawLines=()=>part('po-lines',linesHtml());
function addLine(sku, qty){ const D=UI.state.poD; const p=E.product(sku); if(!p) return false; const ex=D.lines.find(l=>l.sku===sku); if(ex){ if(qty) ex.qty=Math.max(+ex.qty||0, qty); return true; } D.lines.push({sku, qty:qty||1, rate:p.cost!=null?p.cost:0}); return true; }
ON['po-v']=el=>{ const D=UI.state.poD; D.vendor=el.value; D.brand=''; D.mfr=''; UI.rerender(true); };
ON['po-exp']=el=>{ UI.state.poD.expected=el.value; };
ON['po-note']=el=>{ UI.state.poD.note=el.value; };
ON['po-brand']=el=>{ UI.state.poD.brand=el.value; part('po-dl',dlOpts()); };
ON['po-mfr']=el=>{ UI.state.poD.mfr=el.value; part('po-dl',dlOpts()); };
ON['po-all']=el=>{ UI.state.poD.all=el.checked; part('po-dl',dlOpts()); };
ON['po-item']=el=>{ const v=el.value.trim(); if(!v) return; let sku=v.split(' · ')[0].trim().toUpperCase(); if(!E.product(sku)){ const m=pool().filter(p=>p.name.toLowerCase()===v.toLowerCase()||p.sku===sku); if(m.length===1) sku=m[0].sku; else return; }
  addLine(sku); el.value=''; redrawLines(); el.focus(); };
ON['po-q']=el=>{ const l=UI.state.poD.lines[+el.dataset.i]; if(l){ l.qty=+el.value||0; redrawLines(); } };
ON['po-r']=el=>{ const l=UI.state.poD.lines[+el.dataset.i]; if(l){ l.rate=el.value===''?0:+el.value; redrawLines(); } };
A['po-rm']=el=>{ UI.state.poD.lines.splice(+el.dataset.i,1); redrawLines(); };
A['po-sug']=()=>{ const D=UI.state.poD; const vp=E.vendorProducts(D.vendor); const s=E.poSuggest(vp.length?D.vendor:null); s.forEach(x=>addLine(x.sku,x.qty)); UI.toast(s.length?s.length+' item'+(s.length===1?'':'s')+' at or below the reorder point added':'Nothing needs ordering right now', s.length?'ok':''); redrawLines(); };
A['po-allv']=()=>{ E.vendorProducts(UI.state.poD.vendor).forEach(p=>addLine(p.sku)); redrawLines(); };
A['po-save']=()=>{ const D=UI.state.poD; const id=E.savePO({vendor:D.vendor, lines:D.lines.filter(l=>+l.qty>0), expected:D.expected?fromIso(D.expected):null, note:D.note}, D.id||undefined); UI.state.poD=null; UI.toast(id+' saved','ok'); UI.go('po-'+id); };

/* ---------- one purchase order ---------- */
V.po=function(id){ const po=E.po(id); if(!po) return nf('Purchase order not found');
  const t=E.poTotals(po); const v=E.vendor(po.vendor)||{name:po.vname}; const c=can();
  const acts={Draft:[['po-edit-go','Edit',''],['po-st','Mark as sent','primary','Sent'],['po-st','Cancel','','Cancelled']],Sent:[['po-rcv','Receive goods','primary'],['po-st','Back to draft','','Draft'],['po-st','Cancel','','Cancelled']],'Partly received':[['po-rcv','Receive more','primary'],['po-st','Close, rest not coming','','Received']],Cancelled:[['po-st','Back to draft','','Draft']],Received:[]}[po.st]||[];
  const mail=v.email?`mailto:${encodeURIComponent(v.email)}?subject=${encodeURIComponent('Purchase order '+po.id+' from '+E.org().name)}&body=${encodeURIComponent('Hello'+(v.contact?' '+v.contact:'')+',\n\nPlease find our purchase order '+po.id+' attached.\n\nThank you,\n'+E.org().name)}`:'';
  return `<div class="page"><div class="ph"><div><a class="crumb" href="#purchase-orders">${UI.icon('back')}Purchase orders</a><h1>${esc(po.id)} ${UI.poChip(po.st)}</h1><p class="sub"><a href="#vendor-${po.vendor}">${esc(po.vname)}</a> · made ${day(po.ts)} by ${esc(po.by||'')}${po.expected?' · expected '+day(po.expected):''}</p></div>
   <div class="ph-a"><a class="btn" href="#po-print-${po.id}">${UI.icon('print')}Print or PDF</a><button class="btn" data-act="po-xlsx" data-id="${po.id}">${UI.icon('download')}Excel</button>${mail?`<a class="btn" href="${mail}" title="Opens your email app. Attach the PDF or Excel file before sending">Email vendor</a>`:''}${c?acts.map(([a,l,s,to])=>`<button class="btn ${s}" data-act="${a}" data-id="${po.id}" ${to?`data-to="${to}"`:''}>${l}</button>`).join(''):''}</div></div>
  ${po.st==='Draft'?`<div class="note info">${UI.icon('alert')}<span>This is a draft. Print or export it, send it to the vendor yourself, then mark it as sent.</span></div>`:''}
  <div class="kpis">${UI.kpi('Total',UI.money(t.total),'Taxable '+UI.money(t.taxable)+' + GST '+UI.money(t.tax))}${UI.kpi('Items',po.lines.length,UI.q(t.qty)+' units')}${UI.kpi('Received',UI.q(t.recv)+' of '+UI.q(t.qty),t.qty?Math.round(t.recv/t.qty*100)+'%':'')}${UI.kpi('Vendor terms',po.terms!=null?po.terms+' days':'Not set','')}</div>
  <div class="card"><div class="tw"><table class="t"><thead><tr><th></th><th>Item</th><th>HSN</th><th class="r">Ordered</th><th class="r">Received</th><th class="r">Rate</th><th class="r">GST</th><th class="r">Amount</th></tr></thead><tbody>${po.lines.map(l=>{const p=E.product(l.sku)||{name:l.name,sku:l.sku};const done=(l.recv||0)>=l.qty-1e-9;return `<tr><td>${UI.thumb(p,28)}</td><td><a href="#product-${l.sku}">${esc(l.name)}</a><div class="muted small sku">${l.sku}</div></td><td>${esc(l.hsn||'')}</td><td class="r num">${UI.q(l.qty)} <span class="small muted">${esc(l.unit)}</span></td><td class="r num ${done?'ok-t':l.recv?'warn-t':''}">${UI.q(l.recv||0)}</td><td class="r num">${UI.m2(l.rate)}</td><td class="r">${l.gst}%</td><td class="r num">${UI.m2(l.qty*l.rate)}</td></tr>`;}).join('')}</tbody></table></div>
   <div class="totals"><div><span>Taxable value</span><b>${UI.m2(t.taxable)}</b></div>${t.inter?`<div><span>IGST</span><b>${UI.m2(t.igst)}</b></div>`:`<div><span>CGST</span><b>${UI.m2(t.cgst)}</b></div><div><span>SGST</span><b>${UI.m2(t.sgst)}</b></div>`}<div class="grand"><span>Total</span><b>${UI.m2(t.total)}</b></div></div>
   ${po.note?`<p class="small"><b>Note:</b> ${esc(po.note)}</p>`:''}</div>
  <div class="card"><div class="card-h"><h2>History</h2></div><ul class="hist">${po.hist.slice().reverse().map(h=>`<li><span class="muted small">${UI.dt(h.ts)}</span> ${esc(h.msg)} <span class="muted small">· ${esc(h.by||'')}</span></li>`).join('')}</ul></div></div>`; };
A['po-edit-go']=el=>UI.go('po-edit-'+el.dataset.id);
A['po-st']=el=>{ const to=el.dataset.to, id=el.dataset.id;
  if(to==='Cancelled'||to==='Received'){ UI.modal(to==='Cancelled'?'Cancel '+id+'?':'Close '+id+'?', `<p>${to==='Cancelled'?'The order is marked cancelled. You can move it back to draft later.':'The order is closed as received. Items not yet received are no longer expected, and stop counting as on order.'}</p>`, `<button class="btn" data-act="close-modal">Go back</button><button class="btn ${to==='Cancelled'?'danger':'primary'}" data-act="po-st-ok" data-id="${id}" data-to="${to}">${to==='Cancelled'?'Cancel order':'Close order'}</button>`); return; }
  E.setPOStatus(id,to); UI.toast(id+' marked '+to.toLowerCase(),'ok'); UI.rerender(true); };
A['po-st-ok']=el=>{ E.setPOStatus(el.dataset.id, el.dataset.to); UI.closeModal(); UI.toast('Done','ok'); UI.rerender(true); };
A['po-rcv']=el=>{ const po=E.po(el.dataset.id); UI.state.poRcv=po.id;
  const open=po.lines.filter(l=>(l.recv||0)<l.qty-1e-9);
  UI.modal('Receive goods on '+po.id, `<form id="prf" data-submit="po-rcv-save"><div class="tw"><table class="t compact"><thead><tr><th>Item</th><th class="r">Still to come</th><th class="r">Received now</th><th>Batch</th><th>Expiry</th></tr></thead><tbody>${open.map((l,i)=>{const p=E.product(l.sku)||{};return `<tr><td>${esc(l.name)}<div class="muted small sku">${l.sku}${p.shelf?' · shelf life '+p.shelf+' days':''}</div></td><td class="r num">${UI.q(l.qty-(l.recv||0))}</td><td class="r"><input class="num-in" type="number" min="0" step="any" name="q_${i}" value="${Math.round((l.qty-(l.recv||0))*1000)/1000}"><input type="hidden" name="s_${i}" value="${esc(l.sku)}"></td><td><input name="b_${i}" class="sm-in" placeholder="Optional"></td><td><input type="date" name="e_${i}" min="${iso()}"></td></tr>`;}).join('')}</tbody></table></div>
   <label class="f wide">Vendor invoice or note<input name="note"></label><p class="small muted">Stock is added now as a receipt on each item. Leave expiry empty to use the item's shelf life. Set a quantity to 0 for anything that did not come.</p></form>`,
   `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="prf">Add to stock</button>`); };
A['po-rcv-save']=f=>{ const d=UI.formData(f); const rec=[]; Object.keys(d).forEach(k=>{ const m=/^s_(\d+)$/.exec(k); if(!m) return; const i=m[1]; rec.push({sku:d[k], qty:+d['q_'+i]||0, batch:(d['b_'+i]||'').trim(), exp:d['e_'+i]?fromIso(d['e_'+i]):null}); });
  const refs=E.receivePO(UI.state.poRcv, rec, d.note); UI.closeModal(); UI.toast('Received: '+refs.join(', '),'ok'); UI.rerender(true); };

/* ---------- printable purchase order ---------- */
V.poPrint=function(id){ const po=E.po(id); if(!po) return nf('Purchase order not found');
  const org=E.org(), v=E.vendor(po.vendor)||{name:po.vname}, t=E.poTotals(po);
  return `<div class="page wide"><div class="ph no-print"><div><a class="crumb" href="#po-${po.id}">${UI.icon('back')}${esc(po.id)}</a><h1>Purchase order ${esc(po.id)}</h1></div><div class="ph-a"><button class="btn" data-act="po-xlsx" data-id="${po.id}">${UI.icon('download')}Excel</button><button class="btn primary" data-act="print">${UI.icon('print')}Print or save as PDF</button></div></div>
  ${!org.isSet&&(UI.canRoute?UI.canRoute('org'):UI.can('admin'))?`<div class="note info no-print">${UI.icon('alert')}<span>Purchase orders use your company profile. <a href="#org">Add your logo, address and GSTIN</a>.</span></div>`:''}
  <article class="doc"><header class="doc-h">${UI.orgHead()}<div class="doc-title"><h2>Purchase order</h2>${po.st==='Draft'?'<div class="small muted">Draft</div>':''}</div></header>
   <section class="doc-parties"><div><div class="lbl">Vendor</div><b>${esc(v.name)}</b><div class="small">${esc(v.addr||'')}</div>${v.gstin?`<div class="small">GSTIN <b>${esc(v.gstin)}</b></div>`:''}${v.contact||v.phone?`<div class="small">${esc([v.contact,v.phone].filter(Boolean).join(' · '))}</div>`:''}${v.email?`<div class="small">${esc(v.email)}</div>`:''}</div>
    <div><div class="lbl">Deliver to</div><b>${esc(org.legal||org.name)}</b><div class="small">${esc([org.addr1,org.addr2,org.city,org.state,org.pin].filter(Boolean).join(', '))}</div>${org.gstin?`<div class="small">GSTIN <b>${esc(org.gstin)}</b></div>`:''}${org.phones?`<div class="small">${esc(org.phones)}</div>`:''}</div>
    <dl class="doc-meta"><dt>PO no.</dt><dd>${esc(po.id)}</dd><dt>PO date</dt><dd>${esc(UI.date(po.ts))}</dd><dt>Expected by</dt><dd>${po.expected?esc(UI.date(po.expected)):'—'}</dd><dt>Payment terms</dt><dd>${po.terms!=null?po.terms+' days':'—'}</dd><dt>Tax</dt><dd>${t.inter?'IGST':'CGST + SGST'}</dd></dl></section>
   <table class="doc-t"><thead><tr><th>#</th><th>Item</th><th>HSN</th><th class="r">Qty</th><th>Unit</th><th class="r">Rate</th><th class="r">Taxable value</th><th class="r">GST</th><th class="r">Amount</th></tr></thead>
    <tbody>${po.lines.map((l,i)=>{const p=E.product(l.sku)||{};const a=l.qty*l.rate;return `<tr><td>${i+1}</td><td>${esc(l.name)}<div class="small muted">${esc(l.sku)}${p.brand?' · '+esc(p.brand):''}</div></td><td>${esc(l.hsn||'')}</td><td class="r">${UI.q(l.qty)}</td><td>${esc(l.unit)}</td><td class="r">${UI.m2(l.rate)}</td><td class="r">${UI.m2(a)}</td><td class="r">${l.gst}%</td><td class="r">${UI.m2(a*(1+l.gst/100))}</td></tr>`;}).join('')}</tbody></table>
   <section class="doc-sum"><div><table class="doc-tax"><thead><tr><th>GST rate</th><th class="r">Taxable</th>${t.inter?'<th class="r">IGST</th>':'<th class="r">CGST</th><th class="r">SGST</th>'}</tr></thead><tbody>${t.byRate.sort((a,b)=>a.rate-b.rate).map(r=>`<tr><td>${r.rate}%</td><td class="r">${UI.m2(r.taxable)}</td>${t.inter?`<td class="r">${UI.m2(r.tax)}</td>`:`<td class="r">${UI.m2(r.tax/2)}</td><td class="r">${UI.m2(r.tax/2)}</td>`}</tr>`).join('')}</tbody></table>
     <p class="small"><b>Amount in words:</b> ${esc(UI.rupeesInWords(Math.round(t.total)))}</p>${po.note?`<p class="small"><b>Note:</b> ${esc(po.note)}</p>`:''}</div>
    <div class="totals"><div><span>Taxable value</span><b>${UI.m2(t.taxable)}</b></div>${t.inter?`<div><span>IGST</span><b>${UI.m2(t.igst)}</b></div>`:`<div><span>CGST</span><b>${UI.m2(t.cgst)}</b></div><div><span>SGST</span><b>${UI.m2(t.sgst)}</b></div>`}<div class="grand"><span>Total</span><b>${UI.money(Math.round(t.total))}</b></div></div></section>
   <footer class="doc-f"><div><div class="small">Please quote the PO number on your invoice and delivery challan.</div></div><div class="sign"><div class="small">For ${esc(org.legal||org.name)}</div><div class="sign-line"></div><div class="small">Authorised signatory</div></div></footer>
  </article></div>`; };

/* ---------- Excel export ---------- */
A['po-xlsx']=async el=>{ const po=E.po(el.dataset.id); const org=E.org(), v=E.vendor(po.vendor)||{name:po.vname}, t=E.poTotals(po);
  let X; try{ X=await UI.loadExcel(); }catch(e){ UI.toast(e.message,'bad'); return; }
  const wb=new X.Workbook(); wb.creator='LoopShift Commerce'; const ws=wb.addWorksheet('Purchase order',{pageSetup:{paperSize:9,orientation:'portrait',fitToPage:true,fitToWidth:1}});
  ws.columns=[{width:5},{width:38},{width:14},{width:10},{width:10},{width:8},{width:12},{width:14},{width:8},{width:14}];
  let r=1; const put=(vals,opt)=>{ const row=ws.getRow(r++); vals.forEach((v,i)=>{ row.getCell(i+1).value=v; }); if(opt&&opt.bold) row.font={bold:true}; if(opt&&opt.size) row.font=Object.assign({},row.font,{size:opt.size}); return row; };
  if(org.logo && /^data:image\/(png|jpeg);base64,/.test(org.logo)){ try{ const ext=org.logo.slice(11,15).replace(';','')==='jpeg'?'jpeg':'png'; const imgId=wb.addImage({base64:org.logo, extension:ext}); ws.addImage(imgId,{tl:{col:7,row:0},ext:{width:160,height:60}}); }catch(e){} }
  put([null,org.legal||org.name],{bold:true,size:14}); put([null,[org.addr1,org.addr2,org.city,org.state,org.pin].filter(Boolean).join(', ')]); put([null,[org.gstin&&'GSTIN '+org.gstin, org.phones, org.email].filter(Boolean).join(' · ')]); r++;
  put([null,'PURCHASE ORDER '+po.id],{bold:true,size:13}); put([null,'Date',UI.date(po.ts)]); if(po.expected) put([null,'Expected by',UI.date(po.expected)]); if(po.terms!=null) put([null,'Payment terms',po.terms+' days']); r++;
  put([null,'Vendor'],{bold:true}); put([null,v.name]); if(v.addr) put([null,v.addr]); if(v.gstin) put([null,'GSTIN '+v.gstin]); if(v.contact||v.phone) put([null,[v.contact,v.phone,v.email].filter(Boolean).join(' · ')]); r++;
  const hr=put(['#','Item','SKU','HSN','Qty','Unit','Rate','Taxable value','GST %','Amount'],{bold:true}); hr.eachCell(c=>{ c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF224084'}}; c.font={bold:true,color:{argb:'FFFFFFFF'}}; });
  const first=r; po.lines.forEach((l,i)=>{ const row=put([i+1,l.name,l.sku,l.hsn||'',l.qty,l.unit,l.rate,null,l.gst,null]); const n=row.number; row.getCell(8).value={formula:`E${n}*G${n}`, result:Math.round(l.qty*l.rate*100)/100}; row.getCell(10).value={formula:`H${n}*(1+I${n}/100)`, result:Math.round(l.qty*l.rate*(1+l.gst/100)*100)/100}; [7,8,10].forEach(c=>row.getCell(c).numFmt='#,##0.00'); });
  const last=r-1; r++;
  const tot=(label,formula,result)=>{ const row=put([null,null,null,null,null,null,null,label]); row.getCell(10).value={formula,result}; row.getCell(10).numFmt='#,##0.00'; row.getCell(8).font={bold:true}; };
  tot('Taxable value',`SUM(H${first}:H${last})`,t.taxable);
  if(t.inter) tot('IGST',`SUM(J${first}:J${last})-SUM(H${first}:H${last})`,t.igst); else { tot('CGST',`(SUM(J${first}:J${last})-SUM(H${first}:H${last}))/2`,t.cgst); tot('SGST',`(SUM(J${first}:J${last})-SUM(H${first}:H${last}))/2`,t.sgst); }
  tot('Total',`SUM(J${first}:J${last})`,t.total);
  r++; if(po.note) put([null,'Note: '+po.note]); put([null,'Please quote the PO number on your invoice and delivery challan.']);
  const buf=await wb.xlsx.writeBuffer(); UI.saveBlob(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), po.id.replace(/[^\w\-]+/g,'-')+'.xlsx'); };
})();
