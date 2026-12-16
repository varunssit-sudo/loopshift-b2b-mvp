/* LoopShift Commerce: item form (group, SKU, unit, picture, brand, manufacturer, cost, expiry, opening stock),
   item groups, batches and expiry, receiving with batch and expiry. */
(function(){
'use strict';
const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V, A=UI.A, ON=UI.on, esc=UI.esc;
const DAY=86400000;
const part=(id,html)=>{ const el=document.getElementById(id); if(el) el.innerHTML=html; };
const iso=ts=>{ const d=new Date(ts||Date.now()); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const fromIso=s=>{ if(!s) return null; const [y,m,d]=s.split('-').map(Number); return new Date(y,m-1,d,12).getTime(); };
const day=ts=>ts?new Date(ts).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'';
const req='<span class="req" aria-hidden="true">*</span>';
const uniq=k=>[...new Set(E.products().map(p=>p[k]).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b)));
const UNITS=()=>[...new Set(['bag','pack','pouch','bottle','can','tin','block','box','roll','bucket','jar','piece','kg','litre','carton','dozen'].concat(uniq('sellUnit')))];
const catName=id=>((E.cats().find(c=>c.id===id))||{}).name||id||'';

/* ---------- item form ---------- */
function prodForm(p){
  const isNew=!p; const g0=E.groups();
  p=p||(LS.ED&&LS.ED.productDefaults?Object.assign({}, LS.ED.productDefaults, {aliases:[]}):{sku:'',name:'',hi:'',cat:E.cats()[0].id,packSize:1,packUnit:'kg',sellUnit:'pack',price:'',gst:5,aliases:[],lead:5,zone:'Rack A',active:true});
  UI.state.pf={isNew, sku:p.sku, img:undefined, autoSku:''};
  const opt=(arr,v)=>arr.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('');
  const dl=(id,arr)=>`<datalist id="${id}">${arr.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`;
  UI.modal(isNew?'Add item':'Edit '+p.sku, `<form id="pf" data-submit="prod-save" class="form-grid">
   ${g0.length?`<label class="f">Item group<select name="group" data-on="pf-grp"><option value="">No group</option>${g0.map(g=>`<option value="${g.id}" ${g.id===p.group?'selected':''}>${esc(g.name)}${g.prefix?' ('+esc(g.prefix)+')':''}</option>`).join('')}</select><span class="hint">Fills in the SKU and the details below</span></label>`:`<div class="f"><span>Item group</span><a class="small" href="#item-groups">Create item groups</a></div>`}
   <label class="f">SKU number ${req}<input name="sku" value="${esc(p.sku)}" ${isNew?'required placeholder="For example PKD-950"':'readonly'} style="text-transform:uppercase"></label>
   <label class="f wide">Item name ${req}<input name="name" value="${esc(p.name)}" required></label>
   <label class="f wide">Local name<input name="hi" class="hi" value="${esc(p.hi)}" placeholder="Shown beside the name, for example the Hindi name"></label>
   <label class="f">Category ${req}<select name="cat">${E.cats().map(c=>`<option value="${c.id}" ${c.id===p.cat?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
   <label class="f">Unit of measure ${req}<input name="sellUnit" list="pf-units" value="${esc(p.sellUnit)}" required><span class="hint">The unit you sell in, for example bag or bottle</span></label>
   <label class="f">Pack size ${req}<input name="packSize" type="number" step="any" min="0" value="${p.packSize}" required></label>
   <label class="f">Pack unit ${req}<select name="packUnit">${opt(['kg','g','L','ml','pc'],p.packUnit)}</select></label>
   <div class="f wide"><span>Picture</span><div class="logo-pick"><span id="pf-img-v">${p.img?`<img src="${esc(p.img)}" alt="">`:'<span class="muted small">No picture</span>'}</span>
    <label class="btn sm">${UI.icon('upload')}${p.img?'Change picture':'Upload picture'}<input type="file" accept="image/png,image/jpeg,image/webp" data-on="pf-img" hidden></label><button class="btn sm danger-ghost" type="button" data-act="pf-img-del" ${p.img?'':'hidden'} id="pf-img-x">Remove</button></div><span class="hint">Resized to fit 400 × 400 pixels</span></div>
   <label class="f">Brand<input name="brand" list="pf-brands" value="${esc(p.brand||'')}"></label>
   <label class="f">Manufacturer<input name="mfr" list="pf-mfrs" value="${esc(p.mfr||'')}"></label>
   <label class="f">Selling price (₹) ${req}<input name="price" type="number" step="0.01" min="0" value="${p.price}" required></label>
   <label class="f">Cost price (₹)<input name="cost" type="number" step="0.01" min="0" value="${p.cost!=null?p.cost:''}"><span class="hint">Used for margins and purchase orders</span></label>
   <label class="f">Minimum selling price (₹)<input name="floor" type="number" step="0.01" min="0" value="${p.floor!=null?p.floor:''}" placeholder="${p.price?'If empty, '+(Math.round(p.price*88)/100):'If empty, 88% of selling price'}"></label>
   <label class="f">GST % ${req}<select name="gst">${[0,5,12,18,28].map(g=>`<option ${g===+p.gst?'selected':''}>${g}</option>`).join('')}</select></label>
   <label class="f">HSN code<input name="hsn" value="${esc(p.hsn||'')}" inputmode="numeric" maxlength="8"></label>
   <label class="f">Shelf life (days)<input name="shelf" type="number" min="0" step="1" value="${p.shelf!=null?p.shelf:''}"><span class="hint">Gives an expiry date when a batch has none</span></label>
   <label class="f">Lead time (days)<input name="lead" type="number" min="0" value="${p.lead}"></label>
   <label class="f">Store zone<input name="zone" value="${esc(p.zone)}"></label>
   <label class="f wide">Aliases and local names, comma separated<input name="aliases" value="${esc((p.aliases||[]).join(', '))}"></label>
   ${isNew?`<fieldset class="wide fs"><legend>Opening stock (optional)</legend><div class="form-grid">
    <label class="f">Quantity<input name="opening" type="number" step="any" min="0" placeholder="0"></label>
    <label class="f">As of<input name="openDate" type="date" value="${iso()}" max="${iso()}"></label>
    <label class="f">Batch number<input name="openBatch"></label>
    <label class="f">Expiry date<input name="openExp" type="date"></label></div></fieldset>`:`<p class="small muted wide">To add stock with a batch and expiry date, use <a href="#adjustments-${esc(p.sku)}">Adjustments and receipts</a>.</p>`}
   <label class="tick"><input type="checkbox" name="active" ${p.active?'checked':''}>Active</label>
   <p class="small muted wide"><span class="req">*</span> required</p>
   ${dl('pf-units',UNITS())}${dl('pf-brands',uniq('brand'))}${dl('pf-mfrs',uniq('mfr'))}
  </form>`, `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="pf">${isNew?'Add item':'Save'}</button>`);
}
UI.prodForm=prodForm;
A['prod-edit']=el=>prodForm(E.product(el.dataset.sku));
V.productEdit=function(param){ UI.after=()=>{ prodForm(null); if(param && E.group(param)){ const s=document.querySelector('#pf [name=group]'); if(s){ s.value=param; ON['pf-grp'](s); } } }; return V.catalogue(); };
ON['pf-grp']=el=>{ const f=document.getElementById('pf'); if(!f) return; const d=E.groupDefaults(el.value);
  Object.entries(d).forEach(([k,v])=>{ const i=f.elements[k]; if(i) i.value=v; });
  if(UI.state.pf.isNew){ const s=f.elements.sku; const nx=E.nextSku(el.value); if(nx && (!s.value || s.value===UI.state.pf.autoSku)){ s.value=nx; UI.state.pf.autoSku=nx; } } };
ON['pf-img']=async el=>{ const file=el.files&&el.files[0]; if(!file) return; try{ const url=await UI.shrinkImage(file,{w:400,h:400,max:30000}); UI.state.pf.img=url; part('pf-img-v',`<img src="${esc(url)}" alt="">`); const x=document.getElementById('pf-img-x'); if(x) x.hidden=false; }catch(e){ UI.toast(e.message,'bad'); } };
A['pf-img-del']=()=>{ UI.state.pf.img=''; part('pf-img-v','<span class="muted small">No picture</span>'); const x=document.getElementById('pf-img-x'); if(x) x.hidden=true; };
A['prod-save']=f=>{ const d=UI.formData(f); const isNew=UI.state.pf.isNew; const num=v=>v===''||v==null?null:+v;
  const p={sku:d.sku.trim().toUpperCase(),name:d.name.trim(),hi:d.hi.trim(),cat:d.cat,packSize:+d.packSize,packUnit:d.packUnit,sellUnit:d.sellUnit.trim().toLowerCase(),price:+d.price,floor:num(d.floor),gst:+d.gst,
    lead:d.lead===''?5:+d.lead,zone:d.zone,aliases:d.aliases.split(',').map(s=>s.trim()).filter(Boolean),active:!!d.active,
    cost:num(d.cost),brand:d.brand.trim(),mfr:d.mfr.trim(),hsn:d.hsn.trim(),shelf:num(d.shelf),group:d.group||''};
  if(!p.sku) throw new Error('SKU number is required'); if(!p.name) throw new Error('Item name is required'); if(!p.sellUnit) throw new Error('Unit of measure is required');
  if(!/^[A-Z0-9][A-Z0-9\-_/.]{0,29}$/.test(p.sku)) throw new Error('SKU can use letters, numbers, - _ / and .');
  if(!(p.price>0)) throw new Error('Selling price must be more than zero'); if(!(p.packSize>0)) throw new Error('Pack size must be more than zero');
  if(p.floor!=null && p.floor>p.price) throw new Error('The minimum selling price cannot be higher than the selling price');
  if(p.cost!=null && (isNaN(p.cost)||p.cost<0)) throw new Error('Cost price must be 0 or more');
  if(p.hsn && !/^\d{4}(\d{2}){0,2}$/.test(p.hsn)) throw new Error('HSN code should be 4, 6 or 8 digits');
  if(p.shelf!=null && (isNaN(p.shelf)||p.shelf<0)) throw new Error('Shelf life must be a number of days');
  if(UI.state.pf.img!==undefined) p.img=UI.state.pf.img;
  const open=isNew?+d.opening||0:0;
  if(open<0) throw new Error('Opening stock cannot be negative');
  if(open>0 && d.openExp && d.openDate && fromIso(d.openExp)<fromIso(d.openDate)) throw new Error('The expiry date is before the as-of date');
  if(isNew) p.base=p.name;
  E.saveProduct(p,isNew);
  if(open>0) E.addOpening(p.sku, open, {batch:d.openBatch.trim(), exp:d.openExp?fromIso(d.openExp):null, date:d.openDate?fromIso(d.openDate):null});
  UI.closeModal(); UI.toast(isNew?'Item added'+(open?' with opening stock':''):'Item saved','ok'); UI.go('product-'+p.sku); UI.rerender(); };

/* ---------- item page: more details and batches ---------- */
UI.batchChip=b=>b.status==='expired'?'<span class="chip bad">Expired</span>':b.status==='near'?`<span class="chip warn">${b.days===0?'Expires today':b.days+' day'+(b.days===1?'':'s')+' left'}</span>`:b.status==='ok'?'<span class="chip ok">OK</span>':'<span class="chip muted">No expiry</span>';
UI.batchesCard=function(sku){ const p=E.product(sku), bs=E.batches(sku);
  return `<div class="card" id="batches"><div class="card-h"><h2>Batches and expiry</h2>${UI.can('inventory')===true?`<a class="btn sm" href="#adjustments-${sku}">Receive with batch</a>`:''}</div>
  ${bs.length?`<div class="tw"><table class="t compact"><thead><tr><th>Batch</th><th>Came in</th><th>Reference</th><th class="r">In stock</th><th>Expiry</th><th></th></tr></thead><tbody>${bs.map(b=>b.type==='UNTRACKED'?`<tr><td colspan="3" class="muted">Older stock, no batch</td><td class="r num">${UI.q(b.qty)}</td><td></td><td></td></tr>`:`<tr><td class="mono">${esc(b.batch)||'<span class="muted">—</span>'}</td><td>${day(b.ts)}</td><td class="mono small">${esc(b.ref)}</td><td class="r num">${UI.q(b.qty)}</td><td>${b.exp?day(b.exp)+(b.setExp?'':' <span class="muted small">(shelf life)</span>'):'<span class="muted">—</span>'}</td><td>${UI.batchChip(b)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">No stock.</p>'}
  <p class="small muted">Stock goes out oldest first, so what is left is the newest stock. Near expiry means within ${E.nearDays(p)} days${p.shelf?'':''}. ${p.shelf?'Shelf life is '+p.shelf+' days.':'Set a shelf life on the item to get expiry dates for stock that has none.'}</p></div>`; };
const baseProduct=V.product;
V.product=function(sku){ let h=baseProduct(sku); const p=E.product(sku); if(!p) return h;
  const g=p.group&&E.group(p.group); const b=E.basePrice(sku); const mg=p.cost>0?Math.round((p.price-p.cost)/p.price*1000)/10:null;
  h=h.replace(`<dt>List price</dt><dd>${UI.m2(p.price)}</dd>`, `<dt>Unit of measure</dt><dd>${esc(p.sellUnit)}</dd><dt>Selling price</dt><dd>${UI.m2(p.price)}</dd><dt>Minimum selling price</dt><dd>${UI.m2(b)}${p.floor==null?' <span class="muted small">(88% of selling price)</span>':''}</dd><dt>Cost price</dt><dd>${p.cost!=null?UI.m2(p.cost)+(mg!=null?' <span class="muted small">· margin '+mg+'%</span>':''):'Not set'}</dd><dt>Brand</dt><dd>${esc(p.brand||'')||'Not set'}</dd><dt>Manufacturer</dt><dd>${esc(p.mfr||'')||'Not set'}</dd><dt>Item group</dt><dd>${g?`<a href="#item-groups">${esc(g.name)}</a>`:'None'}</dd><dt>HSN code</dt><dd>${esc(p.hsn||'')||'Not set'}</dd><dt>Shelf life</dt><dd>${p.shelf?p.shelf+' days':'Not set'}</dd>`);
  return h.replace(/<\/div>\s*$/, UI.batchesCard(sku)+'</div>'); };

/* ---------- item groups ---------- */
V.itemGroups=function(){ const gs=E.groups(); const can=UI.can('products');
  return `<div class="page"><div class="ph"><div><h1>Item groups</h1><p class="sub">Group items by any basis, such as type, brand or pack. A group sets the SKU prefix and numbering, and fills in unit, GST, HSN, brand and other details for new items.</p></div><div class="ph-a">${can?`<a class="btn" href="#import-groups">${UI.icon('upload')}Import</a><button class="btn primary" data-act="grp-new">${UI.icon('plus')}Add group</button>`:''}</div></div>
  <div class="card">${gs.length?`<div class="tw"><table class="t"><thead><tr><th>Group</th><th>Based on</th><th>SKU prefix</th><th>Next SKU</th><th>Fills in</th><th class="r">Items</th><th></th></tr></thead><tbody>${gs.map(g=>{const d=E.groupDefaults(g.id);const fill=[d.cat&&catName(d.cat),d.sellUnit,d.packSize&&d.packSize+' '+(d.packUnit||''),d.gst!=null&&'GST '+d.gst+'%',d.hsn&&'HSN '+d.hsn,d.brand,d.mfr,d.shelf&&d.shelf+' days shelf life'].filter(Boolean);const n=E.groupCount(g.id);
   return `<tr><td><b>${esc(g.name)}</b>${g.note?`<div class="small muted">${esc(g.note)}</div>`:''}</td><td>${esc(g.basis||'')}</td><td class="mono">${esc(g.prefix||'')}</td><td class="mono">${esc(E.nextSku(g.id)||'')}</td><td class="small">${esc(fill.join(' · '))||'<span class="muted">Nothing</span>'}</td><td class="r">${n?`<button class="link" data-act="grp-items" data-id="${g.id}">${n}</button>`:0}</td><td class="nowrap">${can?`<a class="btn sm" href="#product-new-${g.id}">${UI.icon('plus')}Item</a><button class="btn sm" data-act="grp-edit" data-id="${g.id}">Edit</button>${n?'':`<button class="icon-btn" data-act="grp-del" data-id="${g.id}" title="Delete group">${UI.icon('x')}</button>`}`:''}</td></tr>`;}).join('')}</tbody></table></div>`:`<div class="empty"><p>No item groups yet.</p>${can?`<button class="btn primary" data-act="grp-new">Add the first group</button>`:''}</div>`}</div></div>`; };
function grpForm(g){ const isNew=!g; g=g||{}; UI.state.grpId=isNew?null:g.id;
  const f=(k,l,o)=>{o=o||{};return `<label class="f ${o.wide?'wide':''}">${l}${o.req?' '+req:''}<input name="${k}" value="${esc(g[k]!=null?g[k]:'')}" ${o.attr||''} ${o.req?'required':''}>${o.h?`<span class="hint">${o.h}</span>`:''}</label>`;};
  UI.modal(isNew?'Add item group':'Edit '+g.name, `<form id="gf" data-submit="grp-save" class="form-grid">
   ${f('name','Group name',{req:true,h:'For example Basmati rice 25 kg'})}${f('basis','Based on',{attr:'list="gf-basis"',h:'What sets this group apart, for example Type, Brand or Pack size'})}
   ${f('prefix','SKU prefix',{attr:'style="text-transform:uppercase" maxlength="20"',h:'New items are numbered after it, for example RIC-B gives RIC-B001'})}
   <label class="f">Category<select name="cat"><option value="">Any</option>${E.cats().map(c=>`<option value="${c.id}" ${c.id===g.cat?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
   ${f('sellUnit','Unit of measure',{attr:'list="gf-units"'})}${f('packSize','Pack size',{attr:'type="number" step="any" min="0"'})}
   <label class="f">Pack unit<select name="packUnit"><option value="">Any</option>${['kg','g','L','ml','pc'].map(u=>`<option ${u===g.packUnit?'selected':''}>${u}</option>`).join('')}</select></label>
   <label class="f">GST %<select name="gst"><option value="">Any</option>${[0,5,12,18,28].map(x=>`<option ${g.gst!=null&&x===+g.gst?'selected':''}>${x}</option>`).join('')}</select></label>
   ${f('hsn','HSN code',{attr:'inputmode="numeric" maxlength="8"'})}${f('brand','Brand',{attr:'list="gf-brands"'})}${f('mfr','Manufacturer',{attr:'list="gf-mfrs"'})}
   ${f('shelf','Shelf life (days)',{attr:'type="number" min="0"'})}${f('lead','Lead time (days)',{attr:'type="number" min="0"'})}${f('zone','Store zone')}
   ${f('note','Note',{wide:true})}
   <datalist id="gf-basis">${['Type','Brand','Manufacturer','Pack size','Category','Grade','Usage'].map(x=>`<option value="${x}">`).join('')}</datalist><datalist id="gf-units">${UNITS().map(x=>`<option value="${esc(x)}">`).join('')}</datalist><datalist id="gf-brands">${uniq('brand').map(x=>`<option value="${esc(x)}">`).join('')}</datalist><datalist id="gf-mfrs">${uniq('mfr').map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
  </form>`, `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="gf">${isNew?'Add group':'Save'}</button>`); }
A['grp-new']=()=>grpForm(null);
A['grp-edit']=el=>grpForm(E.group(el.dataset.id));
A['grp-save']=f=>{ const d=UI.formData(f); E.saveGroup(d, UI.state.grpId||undefined); UI.closeModal(); UI.toast('Item group saved','ok'); UI.rerender(); };
A['grp-del']=el=>{ const g=E.group(el.dataset.id); UI.modal('Delete '+g.name+'?','<p>The group is removed. No items are in it.</p>',`<button class="btn" data-act="close-modal">Keep it</button><button class="btn danger" data-act="grp-del-ok" data-id="${g.id}">Delete</button>`); };
A['grp-del-ok']=el=>{ E.deleteGroup(el.dataset.id); UI.closeModal(); UI.toast('Group deleted','ok'); UI.rerender(); };
A['grp-items']=(el,ev)=>{ if(ev) ev.preventDefault(); UI.state.cat.q=E.group(el.dataset.id).prefix||E.group(el.dataset.id).name; UI.state.cat.cat=''; UI.go('catalogue'); };

/* ---------- expiry ---------- */
UI.state.ex={f:''}; UI.stateInit.push(()=>{ UI.state.ex={f:''}; });
V.expiry=function(){ const x=E.expiring(); const rows=x.rows.filter(r=>!UI.state.ex.f||r.status===UI.state.ex.f);
  return `<div class="page"><div class="ph"><div><h1>Expiry</h1><p class="sub">Stock that has expired or expires soon, by batch. Expiry comes from the batch's own date, or from the item's shelf life counted from when it came in.</p></div><div class="ph-a"><button class="btn" data-act="ex-csv">${UI.icon('download')}Export</button></div></div>
  <div class="kpis">${UI.kpi('Expired',UI.q(x.expiredQty)+' units',UI.money(x.expiredVal)+' at cost',null,x.expiredQty?'bad':'good')}${UI.kpi('Near expiry',UI.q(x.nearQty)+' units',UI.money(x.nearVal)+' at cost',null,x.nearQty?'warn':'')}${UI.kpi('Items affected',new Set(x.rows.map(r=>r.sku)).size,'')}${UI.kpi('Warning window',x.warn+' days','Shorter for items with a short shelf life')}</div>
  <div class="toolbar">${[['','All'],['expired','Expired'],['near','Near expiry']].map(([k,l])=>`<button class="tab ${UI.state.ex.f===k?'on':''}" data-act="ex-f" data-v="${k}">${l}</button>`).join('')}${UI.can('admin')?`<label class="tick">Warn this many days ahead <input class="num-in" type="number" min="1" max="365" value="${x.warn}" data-on="ex-warn"></label>`:''}</div>
  <div class="card">${rows.length?`<div class="tw"><table class="t"><thead><tr><th></th><th>Item</th><th>Batch</th><th>Came in</th><th class="r">Quantity</th><th>Expiry</th><th></th><th class="r">Value</th><th></th></tr></thead><tbody>${rows.map(r=>{const p=E.product(r.sku);return `<tr><td>${UI.thumb(p,28)}</td><td><a href="#product-${r.sku}">${esc(r.name)}</a><div class="muted small sku">${r.sku}</div></td><td class="mono">${esc(r.batch)||'—'}</td><td>${day(r.ts)}</td><td class="r num">${UI.q(r.qty)} <span class="muted small">${esc(r.unit)}</span></td><td>${day(r.exp)}${r.setExp?'':' <span class="muted small">(shelf life)</span>'}</td><td>${UI.batchChip(r)}</td><td class="r num">${UI.money(r.value)}</td><td>${UI.can('inventory')===true?`<a class="btn sm" href="#adjustments-${r.sku}">Adjust</a>`:''}</td></tr>`;}).join('')}</tbody></table></div>`:'<div class="empty"><p>Nothing has expired or expires soon.</p></div>'}</div></div>`; };
A['ex-f']=el=>{ UI.state.ex.f=el.dataset.v; UI.rerender(true); };
ON['ex-warn']=el=>{ const v=+el.value; if(v>=1&&v<=365){ E.setCfg({expiryWarnDays:v}); UI.rerender(true); } };
A['ex-csv']=()=>UI.csv('loopshift-expiry',[['sku','item','batch','came_in','quantity','unit','expiry','expiry_from','status','value']].concat(E.expiring().rows.map(r=>[r.sku,r.name,r.batch,iso(r.ts),r.qty,r.unit,iso(r.exp),r.setExp?'batch':'shelf life',r.status,r.value.toFixed(2)])));

/* ---------- receiving with batch and expiry; Tally sales in movements ---------- */
const baseAdj=V.adjustments;
V.adjustments=function(param){ let h=baseAdj(param); const sku=UI.state.adjSku; const p=sku&&E.product(sku);
  h=h.replace('<label class="f wide">Supplier invoice or note<input name="note"></label>', `<label class="f">Batch number<input name="batch"></label><label class="f">Expiry date<input name="exp" type="date" min="${iso()}"></label>${p&&p.shelf?`<p class="small muted wide">Left empty, expiry is ${p.shelf} days from today (the item's shelf life).</p>`:''}<label class="f wide">Supplier invoice or note<input name="note"></label>`);
  if(E.pos) h=h.replace('There is no purchase-order module in this phase, so receipts are entered directly.', 'Goods ordered on a purchase order are better received on the order itself, under <a href="#purchase-orders">Purchase orders</a>.');
  return h; };
A['rcv-save']=f=>{ const d=UI.formData(f); if(!(+d.q>0)) throw new Error('Enter the quantity received'); const ref=E.receiveBatch(UI.state.adjSku, +d.q, d.sup, d.note, {batch:(d.batch||'').trim(), exp:d.exp?fromIso(d.exp):null}); UI.toast(ref+' received','ok'); UI.rerender(); };
const baseMv=V.movements;
V.movements=function(param){ const h=baseMv(param); return h.replace(/(data-v="OPENING">Opening<\/button>)/, `$1<button class="tab ${UI.state.mv.type==='SALE'?'on':''}" data-act="mv-type" data-v="SALE" title="Sales recorded in Tally before LoopShift">Sale</button>`); };
})();
