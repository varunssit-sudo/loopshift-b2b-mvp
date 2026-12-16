/* LoopShift B2B Commerce MVP: products, customers, inventory, intelligence, warehouse, reports, admin */
(function(){
'use strict';
const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V, A=UI.A, ON=UI.on, esc=UI.esc;
const DAY=864e5;
const part=(id,html)=>{ const el=document.getElementById(id); if(el) el.innerHTML=html; };
const catName=id=>(E.cat(id)||{}).name||id;
const editInv=()=>E.can('inventory_adjust');
const opsInit=()=>{ UI.state.cat={q:'',cat:'',view:'grid',n:60,active:'1'}; UI.state.cu={q:'',cat:''}; UI.state.cp={q:'',only:false}; UI.state.so={q:'',cat:'',flt:'',n:80}; UI.state.mv={type:'',days:7,n:150}; UI.state.cl={c:'',q:''}; UI.state.rp={a:''}; UI.state.rs={days:30}; UI.state.au={q:''}; UI.state.lr={q:'',f:''}; };
opsInit(); UI.stateInit.push(opsInit);
const daysTxt=d=>d==null?'No demand':d>=999?'999+':Math.max(0,Math.round(d))+'';

/* =================== PRODUCTS =================== */
V.catalogue=function(){
  const f=UI.state.cat;
  return `<div class="page"><div class="ph"><div><h1>Catalogue</h1><p class="sub">${E.products().length} products in ${E.cats().length} categories</p></div><div class="ph-a"><button class="btn" data-act="csv-import">${UI.icon('upload')}Import CSV</button><button class="btn" data-act="cat-csv">${UI.icon('download')}Export</button><a class="btn primary" href="#product-new">${UI.icon('plus')}Add product</a></div></div>
  <div class="toolbar"><input type="search" id="cat-q" placeholder="Search name, Hindi name, alias or SKU" value="${esc(f.q)}" data-on="cat-q" data-live><select data-on="cat-cat"><option value="">All categories</option>${E.cats().map(c=>`<option value="${c.id}" ${f.cat===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select><select data-on="cat-act"><option value="1" ${f.active==='1'?'selected':''}>Active</option><option value="0" ${f.active==='0'?'selected':''}>Inactive</option><option value="" ${f.active===''?'selected':''}>All</option></select>
   <div class="seg"><button class="${f.view==='grid'?'on':''}" data-act="cat-view" data-v="grid">Cards</button><button class="${f.view==='table'?'on':''}" data-act="cat-view" data-v="table">Table</button></div></div>
  <div id="cat-list">${catList()}</div></div>`;
};
function catFiltered(){ const f=UI.state.cat; return UI.searchProducts(f.q,{cat:f.cat,all:true}).filter(p=>f.active===''?true:f.active==='1'?p.active:!p.active); }
function catList(){
  const f=UI.state.cat; const list=catFiltered(); const I=E.intelAll().map;
  const more=list.length>f.n?`<div class="more"><button class="btn" data-act="cat-more">Show more (${list.length-f.n} left)</button></div>`:'';
  if(f.view==='grid') return `<div class="prod-grid">${list.slice(0,f.n).map(p=>{const b=E.bal(p.sku);const r=I[p.sku];return `<a class="prod-card ${p.active?'':'inactive'}" href="#product-${p.sku}">${UI.thumb(p,56)}<div><b>${esc(p.name)}</b><div class="hi small">${esc(p.hi)}</div><div class="muted small"><span class="sku">${p.sku}</span> · ${esc(p.sellUnit)}</div><div class="pc-f"><b>${UI.m2(p.price)}</b><span class="small ${b.A<=0?'bad-t':''}">${UI.q(b.A)} avail.</span>${r?UI.clsChip(r.cls):''}</div></div></a>`}).join('')}</div>${more}`;
  return `<div class="tw"><table class="t"><thead><tr><th></th><th>SKU</th><th>Product</th><th>Category</th><th>Pack</th><th class="r">List price</th><th class="r">GST</th><th class="r">Available</th><th>Class</th></tr></thead><tbody>${list.slice(0,f.n).map(p=>{const b=E.bal(p.sku);const r=I[p.sku];return `<tr class="click" data-act="go" data-h="product-${p.sku}"><td>${UI.thumb(p,30)}</td><td class="sku">${p.sku}</td><td>${esc(p.name)}<div class="hi small">${esc(p.hi)}</div></td><td>${esc(catName(p.cat))}</td><td>${p.packSize} ${p.packUnit} ${esc(p.sellUnit)}</td><td class="r num">${UI.m2(p.price)}</td><td class="r">${p.gst}%</td><td class="r num">${UI.q(b.A)}</td><td>${r?UI.clsChip(r.cls):''}</td></tr>`}).join('')}</tbody></table></div>${more}`;
}
ON['cat-q']=UI.debounce(el=>{ UI.state.cat.q=el.value; UI.state.cat.n=60; part('cat-list',catList()); });
ON['cat-cat']=el=>{ UI.state.cat.cat=el.value; part('cat-list',catList()); };
ON['cat-act']=el=>{ UI.state.cat.active=el.value; part('cat-list',catList()); };
A['cat-view']=el=>{ UI.state.cat.view=el.dataset.v; UI.rerender(); };
A['cat-more']=()=>{ UI.state.cat.n+=120; part('cat-list',catList()); };
A['cat-csv']=()=>UI.csv('catalogue',[['sku','name','hindi','category','pack_size','pack_unit','selling_unit','price','gst','min_price','aliases','active']].concat(E.products().map(p=>[p.sku,p.name,p.hi,p.cat,p.packSize,p.packUnit,p.sellUnit,p.price,p.gst,E.basePrice(p.sku),(p.aliases||[]).join('; '),p.active?'yes':'no'])));
A['csv-import']=()=>UI.modal('Import products from CSV', `<p class="small">Columns: <code>sku,name,hindi,category,pack_size,pack_unit,selling_unit,price,gst,min_price</code>. min_price (minimum selling price) is optional. Existing SKUs are updated, new ones are added. Category is a code such as ${E.cats().slice(0,4).map(c=>c.id).join(', ')}.</p><textarea id="csv-in" rows="8" placeholder="sku,name,hindi,category,pack_size,pack_unit,selling_unit,price,gst,min_price&#10;${esc(LS.ED.csvExample)}"></textarea><div id="csv-out"></div>`, `<button class="btn" data-act="close-modal">Cancel</button><button class="btn" data-act="csv-check">Check</button><button class="btn primary" data-act="csv-go">Import</button>`);
function parseCsv(txt){
  const rows=txt.trim().split(/\r?\n/).map(l=>{ const out=[]; let cur='',q=false; for(const ch of l){ if(ch==='"'){q=!q;continue} if(ch===','&&!q){out.push(cur.trim());cur='';continue} cur+=ch; } out.push(cur.trim()); return out; });
  if(rows.length && /sku/i.test(rows[0][0])) rows.shift();
  const res=[]; rows.forEach((r,i)=>{ const [sku,name,hi,cat,ps,pu,su,price,gst,mp]=r; const errs=[]; const hasMp=mp!=null&&mp!=='';
    if(!sku) errs.push('SKU missing'); if(!name) errs.push('name missing'); if(!E.cat(cat)) errs.push('unknown category '+cat);
    if(!(+ps>0)) errs.push('pack size'); if(!['kg','g','L','ml','pc'].includes(pu)) errs.push('pack unit must be kg, g, L, ml or pc'); if(!(+price>0)) errs.push('price'); if(![0,5,12,18,28].includes(+gst)) errs.push('GST must be 0, 5, 12, 18 or 28'); if(hasMp&&!(+mp>0)) errs.push('min_price'); else if(hasMp&&+mp>+price) errs.push('min_price is above price');
    res.push({line:i+1, p:{sku,name,hi:hi||'',cat,packSize:+ps,packUnit:pu,sellUnit:su||'pack',price:+price,gst:+gst,base:name,...(hasMp?{floor:+mp}:{})}, errs, exists:!!E.product(sku)}); });
  return res;
}
A['csv-check']=()=>{ const r=parseCsv(document.getElementById('csv-in').value); part('csv-out', `<p class="small">${r.filter(x=>!x.errs.length&&!x.exists).length} new · ${r.filter(x=>!x.errs.length&&x.exists).length} updates · <span class="${r.some(x=>x.errs.length)?'bad-t':''}">${r.filter(x=>x.errs.length).length} with problems</span></p>${r.filter(x=>x.errs.length).map(x=>`<div class="small bad-t">Line ${x.line}: ${esc(x.errs.join(', '))}</div>`).join('')}`); };
A['csv-go']=()=>{ const r=parseCsv(document.getElementById('csv-in').value); const ok=r.filter(x=>!x.errs.length); if(!ok.length){ A['csv-check'](); return; } ok.forEach(x=>E.saveProduct(x.p, !x.exists)); UI.closeModal(); UI.toast(ok.length+' products imported'+(r.length>ok.length?', '+(r.length-ok.length)+' skipped':''),'ok'); UI.rerender(); };

V.product=function(sku){
  const p=E.product(sku); if(!p) return '<div class="page"><div class="empty"><h2>Product not found</h2></div></div>';
  const b=E.bal(sku); const r=E.intel(sku); const tx=E.txns(sku).slice(-15).reverse(); const learned=E.learned(sku); const cfg=E.cfg();
  const ser=E.series(sku,60);
  const ag=r.ageing.buckets;
  return `<div class="page"><div class="ph"><div><a class="crumb" href="#catalogue">${UI.icon('back')}Catalogue</a><div class="ph-t">${UI.thumb(p,56)}<div><h1>${esc(p.name)} ${p.active?'':'<span class="chip muted">Inactive</span>'}</h1><p class="sub"><span class="hi">${esc(p.hi)}</span> · <span class="sku">${p.sku}</span> · ${esc(catName(p.cat))}</p></div></div></div>
   <div class="ph-a">${E.can('products_edit','prices_edit')?`<button class="btn" data-act="prod-edit" data-sku="${sku}">${UI.icon('edit')}Edit</button>`:''}${editInv()?`<a class="btn" href="#adjustments-${sku}">Adjust or receive stock</a>`:''}</div></div>
  <div class="kpis">${UI.kpi('Physical',UI.q(b.P),'In the warehouse')}${UI.kpi('Reserved',UI.q(b.R),'For confirmed orders')}${UI.kpi('Available',UI.q(b.A),'Physical minus reserved',null,b.A<=r.ss&&r.add>0?'bad':'')}${UI.kpi('Days of stock',daysTxt(r.daysLeft),r.add>0?UI.q(Math.round(r.add*10)/10)+' sold a day':'No sales in '+cfg.reviewDays+' days')}</div>
  <div class="grid2">
   <div class="card"><div class="card-h"><h2>Inventory intelligence</h2>${UI.clsChip(r.cls)}</div>
    <dl class="dl"><dt>Days with sales</dt><dd>${r.saleDays} of ${r.insufficient?r.histDays:cfg.reviewDays} (${Math.round(r.pct)}%)</dd><dt>Average daily demand</dt><dd>${UI.q(Math.round(r.add*100)/100)} ${esc(p.sellUnit)}s</dd><dt>Lead time</dt><dd>${p.lead} days</dd><dt>Safety stock</dt><dd>${UI.q(Math.ceil(r.ss))} (${cfg.safetyDays} days)</dd><dt>Reorder point</dt><dd>${UI.q(Math.ceil(r.rop))}</dd><dt>Suggested order</dt><dd>${r.suggest?UI.q(r.suggest):'None'}</dd><dt>Last sale</dt><dd>${r.lastSale?UI.dt(r.lastSale):'Never'}</dd><dt>Oldest stock</dt><dd>${r.ageing.oldestDays==null?'No stock':r.ageing.oldestDays+' days'}</dd></dl>
    <div class="acts">${r.actions.map(UI.actChip).join(' ')||'<span class="muted small">No action needed</span>'}</div>
    <p class="muted small">Reorder point = average daily demand × lead time + safety stock. Demand is fulfilled (dispatched) quantity.</p></div>
   <div class="card"><div class="card-h"><h2>Dispatched per day, 60 days</h2></div>${UI.bars(ser.map((v,i)=>({v,t:UI.date(E.today0()-(59-i)*DAY),l:i%10===0?UI.date(E.today0()-(59-i)*DAY):''})),{h:140,label:'Demand'})}
    <div class="card-h"><h2>Stock age</h2></div><div class="ageing">${['0–30','31–60','61–90','90+'].map((l,i)=>`<div><span class="muted small">${l} days</span><b>${UI.q(ag[i])}</b></div>`).join('')}</div></div>
  </div>
  <div class="grid2">
   <div class="card"><div class="card-h"><h2>Details</h2></div><dl class="dl"><dt>Pack</dt><dd>${p.packSize} ${p.packUnit} per ${esc(p.sellUnit)}</dd><dt>List price</dt><dd>${UI.m2(p.price)}</dd><dt>GST</dt><dd>${p.gst}%</dd><dt>Store zone</dt><dd>${esc(p.zone)}</dd><dt>Aliases</dt><dd>${esc((p.aliases||[]).join(', '))||'None'}</dd><dt>Learned from handwriting</dt><dd>${learned.length?learned.map(e=>`<span class="chip ${E.isAuto(e)?'learn':''}" title="${e.count} fix${e.count>1?'es':''}${E.isAuto(e)?', links itself':''}">${esc(e.key)} · ${e.count}×${E.can('orders_review')?`<button class="chip-x" data-act="learn-del" data-id="${e.id}" aria-label="Forget ${esc(e.key)}">${UI.icon('x')}</button>`:''}</span>`).join(' '):'None yet'}</dd></dl></div>
   <div class="card"><div class="card-h"><h2>Recent movements</h2><a class="link" href="#movements-${sku}">All</a></div>${ledgerTable(tx,false)}</div>
  </div></div>`;
};
function ledgerTable(tx, showProd){
  if(!tx.length) return '<p class="muted">No movements.</p>';
  return `<div class="tw"><table class="t compact"><thead><tr><th>When</th>${showProd?'<th>Product</th>':''}<th>Type</th><th>Reference</th><th class="r">Physical</th><th class="r">Reserved</th><th>Note</th></tr></thead><tbody>${tx.map(t=>`<tr><td>${UI.dt(t.ts)}</td>${showProd?`<td><a href="#product-${t.sku}">${esc((E.product(t.sku)||{}).name||t.sku)}</a></td>`:''}<td><span class="chip tx-${t.type.toLowerCase()}">${t.type.charAt(0)+t.type.slice(1).toLowerCase()}</span></td><td>${/^ORD-/.test(t.ref)?`<a class="mono" href="#order-${t.ref}">${t.ref}</a>`:`<span class="mono">${esc(t.ref)}</span>`}</td><td class="r num ${t.dP<0?'bad-t':t.dP>0?'ok-t':''}">${t.dP?(t.dP>0?'+':'')+UI.q(t.dP):''}</td><td class="r num">${t.dR?(t.dR>0?'+':'')+UI.q(t.dR):''}</td><td class="small">${esc(t.note)}${t.by?` <span class="muted">· ${esc(t.by)}</span>`:''}</td></tr>`).join('')}</tbody></table></div>`;
}
A['prod-edit']=el=>prodForm(E.product(el.dataset.sku));
V.productEdit=function(){ UI.after=()=>prodForm(null); return V.catalogue(); };
function prodForm(p){
  const isNew=!p; p=p||Object.assign({}, LS.ED.productDefaults, {aliases:[]});
  const opt=(arr,v)=>arr.map(x=>`<option ${x===v?'selected':''}>${x}</option>`).join('');
  UI.modal(isNew?'Add product':'Edit '+p.sku, `<form id="pf" data-submit="prod-save" class="form-grid">
   <label class="f">SKU<input name="sku" value="${esc(p.sku)}" ${isNew?'required placeholder="For example PKD-950"':'readonly'}></label>
   <label class="f">Category<select name="cat">${E.cats().map(c=>`<option value="${c.id}" ${c.id===p.cat?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
   <label class="f wide">Name<input name="name" value="${esc(p.name)}" required></label>
   <label class="f wide">Hindi name<input name="hi" class="hi" value="${esc(p.hi)}"></label>
   <label class="f">Pack size<input name="packSize" type="number" step="any" value="${p.packSize}" required></label>
   <label class="f">Pack unit<select name="packUnit">${opt(['kg','g','L','ml','pc'],p.packUnit)}</select></label>
   <label class="f">Selling unit<select name="sellUnit">${opt(['bag','pack','pouch','bottle','can','tin','block','box','roll','bucket','jar'],p.sellUnit)}</select></label>
   <label class="f">List price (₹)<input name="price" type="number" step="0.01" value="${p.price}" required></label>
   <label class="f">Minimum selling price (₹)<input name="floor" type="number" step="0.01" value="${p.floor!=null?p.floor:''}" placeholder="${p.price?'If empty, '+(Math.round(p.price*88)/100):'If empty, 88% of list'}"></label>
   <label class="f">GST %<select name="gst">${[0,5,12,18,28].map(g=>`<option ${g===p.gst?'selected':''}>${g}</option>`).join('')}</select></label>
   <label class="f">Lead time (days)<input name="lead" type="number" value="${p.lead}"></label>
   <label class="f wide">Aliases and local names, comma separated<input name="aliases" value="${esc((p.aliases||[]).join(', '))}" placeholder="chawal, बासमती"></label>
   <label class="f">Store zone<input name="zone" value="${esc(p.zone)}"></label>
   <label class="tick"><input type="checkbox" name="active" ${p.active?'checked':''}>Active</label>
  </form>`, `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="pf">${isNew?'Add product':'Save'}</button>`);
  UI.state.pfNew=isNew;
}
A['prod-save']=f=>{ const d=UI.formData(f); const isNew=UI.state.pfNew;
  const p={sku:d.sku.trim().toUpperCase(),name:d.name.trim(),hi:d.hi.trim(),cat:d.cat,packSize:+d.packSize,packUnit:d.packUnit,sellUnit:d.sellUnit,price:+d.price,floor:d.floor===''||d.floor==null?null:+d.floor,gst:+d.gst,lead:+d.lead||5,zone:d.zone,aliases:d.aliases.split(',').map(s=>s.trim()).filter(Boolean),active:!!d.active};
  if(!p.sku||!p.name||!(p.price>0)||!(p.packSize>0)) throw new Error('SKU, name, pack size and price are required');
  if(p.floor!=null && p.floor>p.price) throw new Error('The minimum selling price cannot be higher than the list price');
  if(isNew) p.base=p.name;
  E.saveProduct(p,isNew); UI.closeModal(); UI.toast(isNew?'Product added':'Product saved','ok'); UI.go('product-'+p.sku); UI.rerender(); };

V.categories=function(){
  const I=E.intelAll().map; const t0=E.today0();
  const sales={}; E.orders().forEach(o=>{ if(o.ts<t0-30*DAY||['Draft','Pending approval','Cancelled'].includes(o.st)) return; o.lines.forEach(l=>{ const c=(E.product(l.sku)||{}).cat; sales[c]=(sales[c]||0)+l.q*l.price; }); });
  const rows=E.cats().map(c=>{ const ps=E.products().filter(p=>p.cat===c.id); return {c, n:ps.length, val:ps.reduce((s,p)=>s+(I[p.sku]?I[p.sku].value:0),0), sales:sales[c.id]||0, dead:ps.filter(p=>I[p.sku]&&I[p.sku].cls==='Non-moving').length}; });
  const maxS=Math.max(...rows.map(r=>r.sales));
  return `<div class="page"><div class="ph"><div><h1>Categories</h1><p class="sub">${E.cats().length} categories</p></div></div><div class="card"><div class="tw"><table class="t"><thead><tr><th>Category</th><th>Hindi</th><th class="r">Products</th><th class="r">Stock value</th><th>Sales, 30 days</th><th class="r">Non-moving</th></tr></thead><tbody>${rows.map(r=>`<tr class="click" data-act="cat-open" data-c="${r.c.id}"><td><span class="swatch" style="background:${r.c.col}"></span>${esc(r.c.name)}</td><td class="hi">${esc(r.c.hi)}</td><td class="r">${r.n}</td><td class="r num">${UI.money(r.val)}</td><td><div class="mix">${UI.hbar(r.sales,maxS)}<b>${UI.money(r.sales)}</b></div></td><td class="r">${r.dead||''}</td></tr>`).join('')}</tbody></table></div></div></div>`;
};
A['cat-open']=el=>{ UI.state.cat.cat=el.dataset.c; UI.state.cat.q=''; UI.go('catalogue'); };

V.priceLists=function(){
  const disc=E.catDisc(); const custs=E.customers(); const own=E.can('prices_edit')&&E.can('customers_view');
  const sp=custs.map(c=>({c,n:Object.keys(E.specials(c.id)).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n);
  return `<div class="page"><div class="ph"><div><h1>Price lists</h1><p class="sub">How a customer's price is chosen</p></div></div>
  <div class="card"><ol class="rule"><li><b>Special price</b> agreed with that customer for that product</li><li>Otherwise the <b>category rate</b> for the customer type, applied to the list price</li><li>Otherwise the <b>list price</b></li></ol><p class="muted small">Every channel (staff desk, handwritten upload, portal) uses this same rule. Prices are before GST, which is added per line.</p></div>
  <div class="grid2"><div class="card"><div class="card-h"><h2>Category rates</h2></div><table class="t"><thead><tr><th>Customer type</th><th class="r">Customers</th><th class="r">Rate vs list</th></tr></thead><tbody>${Object.keys(disc).map(k=>`<tr><td>${esc(k)}</td><td class="r">${custs.filter(c=>c.cat===k).length}</td><td class="r">${own?`<input class="num-in" type="number" step="0.5" value="${disc[k]}" data-on="disc" data-k="${esc(k)}" aria-label="Rate for ${esc(k)}">%`:disc[k]+'%'}</td></tr>`).join('')}</tbody></table><p class="muted small">Negative is a discount. Changes apply to new orders.</p></div>
  <div class="card"><div class="card-h"><h2>Customers with special prices</h2><span class="chip">${sp.length}</span></div><table class="t compact"><tbody>${sp.map(x=>`<tr class="click" data-act="go" data-h="customer-pricing-${x.c.id}"><td>${esc(x.c.name)}</td><td class="muted">${esc(x.c.cat)}</td><td class="r">${x.n} products</td></tr>`).join('')}</tbody></table></div></div></div>`;
};
ON['disc']=el=>{ E.setCatDisc(el.dataset.k, +el.value); UI.toast('Rate for '+el.dataset.k+' saved','ok'); };

/* =================== CUSTOMERS =================== */
V.customers=function(){
  return `<div class="page"><div class="ph"><div><h1>Customer profiles</h1><p class="sub">${E.customers().length} customers</p></div><div class="ph-a"><a class="btn primary" href="#customer-new">${UI.icon('plus')}Add customer</a></div></div>
  <div class="toolbar"><input type="search" id="cu-q" placeholder="Search name, contact or area" value="${esc(UI.state.cu.q)}" data-on="cu-q" data-live><select data-on="cu-cat"><option value="">All types</option>${Object.keys(LS.CAT_DISC).map(k=>`<option ${UI.state.cu.cat===k?'selected':''}>${esc(k)}</option>`).join('')}</select></div>
  <div id="cu-list">${custTable()}</div></div>`;
};
function custTable(){
  const q=UI.state.cu.q.toLowerCase(); const t0=E.today0(); const stat={};
  E.orders().forEach(o=>{ const s=stat[o.cust]=stat[o.cust]||{last:0,n:0,v:0}; s.last=Math.max(s.last,o.ts); if(o.ts>=t0-30*DAY&&!['Draft','Pending approval','Cancelled'].includes(o.st)){ s.n++; s.v+=E.orderTotals(o).taxable; } });
  const list=E.customers().filter(c=>(!UI.state.cu.cat||c.cat===UI.state.cu.cat)&&(!q||(c.name+' '+c.contact+' '+c.area).toLowerCase().includes(q)));
  return `<div class="tw"><table class="t"><thead><tr><th>Customer</th><th>Type</th><th>Area</th><th class="r">Orders, 30 days</th><th class="r">Sales, 30 days</th><th>Credit used</th><th>Portal</th><th>Last order</th></tr></thead><tbody>${list.map(c=>{const s=stat[c.id]||{};return `<tr class="click" data-act="go" data-h="customer-${c.id}"><td><b>${esc(c.name)}</b><div class="muted small">${esc(c.contact)}</div></td><td>${esc(c.cat)}</td><td>${esc(c.area)}</td><td class="r">${s.n||0}</td><td class="r num">${UI.money(s.v||0)}</td><td>${c.credit?`<div class="mix">${UI.hbar(c.outstanding,c.credit,c.outstanding>c.credit?'bad':'')}<span class="small">${Math.round(c.outstanding/c.credit*100)}%</span></div>`:'<span class="muted small">Cash</span>'}</td><td>${c.portal?'<span class="chip ok">On</span>':''}</td><td>${s.last?UI.dt(s.last):''}</td></tr>`}).join('')}</tbody></table></div>`;
}
ON['cu-q']=UI.debounce(el=>{ UI.state.cu.q=el.value; part('cu-list',custTable()); });
ON['cu-cat']=el=>{ UI.state.cu.cat=el.value; part('cu-list',custTable()); };
V.customer=function(id){
  const c=E.customer(id); if(!c) return '<div class="page"><div class="empty"><h2>Customer not found</h2></div></div>';
  const orders=E.orders().filter(o=>o.cust===id).sort((a,b)=>b.ts-a.ts);
  const sp=E.specials(id); const top={}; orders.filter(o=>o.ts>Date.now()-90*DAY).forEach(o=>o.lines.forEach(l=>{ top[l.sku]=(top[l.sku]||0)+l.q; }));
  const topL=Object.entries(top).sort((a,b)=>b[1]-a[1]).slice(0,8);
  return `<div class="page"><div class="ph"><div><a class="crumb" href="#customers">${UI.icon('back')}Customers</a><h1>${esc(c.name)}</h1><p class="sub">${esc(c.cat)} · ${esc(c.area)} · ${c.id}</p></div><div class="ph-a"><button class="btn" data-act="cust-edit" data-id="${id}">${UI.icon('edit')}Edit</button><a class="btn" href="#customer-pricing-${id}">Prices</a><button class="btn primary" data-act="cust-order" data-id="${id}">${UI.icon('plus')}New order</button></div></div>
  <div class="kpis">${UI.kpi('Credit limit',c.credit?UI.money(c.credit):'Cash only','')}${UI.kpi('Outstanding',UI.money(c.outstanding),c.credit?Math.round(c.outstanding/c.credit*100)+'% of limit':'',null,c.credit&&c.outstanding>c.credit?'bad':'')}${UI.kpi('Orders',orders.length,'in the last 120 days')}${UI.kpi('Special prices',Object.keys(sp).length,'products')}</div>
  <div class="grid2"><div class="card"><div class="card-h"><h2>Profile</h2></div><dl class="dl"><dt>Contact</dt><dd>${esc(c.contact)}</dd><dt>Phone</dt><dd>${esc(c.phone)||'—'}</dd><dt>Email</dt><dd>${esc(c.email)||'—'}</dd><dt>GSTIN</dt><dd>${esc(c.gstin)||'Unregistered'}</dd><dt>Billing</dt><dd>${esc(c.bill)}</dd><dt>Delivery</dt><dd>${esc(c.ship)}</dd><dt>Portal access</dt><dd>${c.portal?'Yes':'No'}</dd><dt>Category rate</dt><dd>${E.catDisc()[c.cat]||0}% vs list</dd></dl></div>
  <div class="card"><div class="card-h"><h2>Buys most, 90 days</h2></div><table class="t compact"><tbody>${topL.map(([sku,q])=>{const p=E.product(sku);const pr=E.priceFor(id,sku);return `<tr><td>${UI.thumb(p,28)}</td><td>${esc(p.name)}<div class="muted small">${UI.m2(pr.price)} · ${esc(pr.source)}</div></td><td class="r num">${UI.q(q)}</td></tr>`}).join('')}</tbody></table></div></div>
  <div class="card"><div class="card-h"><h2>Recent orders</h2></div><div class="tw"><table class="t"><thead><tr><th>Order</th><th>Date</th><th>Channel</th><th class="r">Value</th><th>Status</th></tr></thead><tbody>${orders.slice(0,15).map(o=>`<tr class="click" data-act="go" data-h="order-${o.id}"><td class="mono">${o.id}</td><td>${UI.dt(o.ts)}</td><td>${UI.chChip(o.ch)}</td><td class="r num">${UI.money(E.orderTotals(o).total)}</td><td>${UI.stChip(o.st)}</td></tr>`).join('')}</tbody></table></div></div></div>`;
};
A['cust-order']=el=>{ UI.state.ed={key:'new',cust:el.dataset.id,lines:[],note:'',q:'',cat:''}; UI.go('order-new'); };
A['cust-edit']=el=>custForm(E.customer(el.dataset.id));
V.customerEdit=function(){ UI.after=()=>custForm(null); return V.customers(); };
function custForm(c){
  const isNew=!c; c=c||Object.assign({}, LS.ED.customerDefaults);
  UI.modal(isNew?'Add customer':'Edit '+c.name, `<form id="cf" data-submit="cust-save" class="form-grid">
   <label class="f wide">Business name<input name="name" value="${esc(c.name)}" required></label>
   <label class="f">Type<select name="cat">${Object.keys(LS.CAT_DISC).map(k=>`<option ${k===c.cat?'selected':''}>${esc(k)}</option>`).join('')}</select></label>
   <label class="f">Area<input name="area" value="${esc(c.area)}"></label>
   <label class="f">Contact person<input name="contact" value="${esc(c.contact)}"></label>
   <label class="f">Phone<input name="phone" value="${esc(c.phone)}"></label>
   <label class="f">Email<input name="email" type="email" value="${esc(c.email)}"></label>
   <label class="f">GSTIN<input name="gstin" value="${esc(c.gstin)}" pattern="[0-9A-Z]{15}" title="15 characters"></label>
   <label class="f wide">Billing address<input name="bill" value="${esc(c.bill)}"></label>
   <label class="f wide">Delivery address<input name="ship" value="${esc(c.ship)}"></label>
   <label class="f">Credit limit (₹)<input name="credit" type="number" value="${c.credit}"></label>
   <label class="tick"><input type="checkbox" name="portal" ${c.portal?'checked':''}>Portal access</label>
   <label class="tick"><input type="checkbox" name="active" ${c.active?'checked':''}>Active</label>
  </form>`, `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="cf">${isNew?'Add customer':'Save'}</button>`);
  UI.state.cfId=isNew?null:c.id;
}
A['cust-save']=f=>{ const d=UI.formData(f); const c={name:d.name.trim(),cat:d.cat,area:d.area,contact:d.contact,phone:d.phone,email:d.email,gstin:d.gstin.toUpperCase(),bill:d.bill,ship:d.ship||'Same as billing',credit:+d.credit||0,portal:!!d.portal,active:!!d.active};
  if(!c.name) throw new Error('Business name is required');
  const id=UI.state.cfId? E.saveCustomer(Object.assign(c,{id:UI.state.cfId})) : E.saveCustomer(c,true);
  UI.closeModal(); UI.toast('Customer saved','ok'); UI.go('customer-'+id); UI.rerender(); };

V.customerPricing=function(param){
  const cid=param||UI.state.cpCust||''; UI.state.cpCust=cid;
  const sel=`<select data-on="cp-cust"><option value="">Choose a customer</option>${E.customers().map(c=>`<option value="${c.id}" ${c.id===cid?'selected':''}>${esc(c.name)} (${esc(c.cat)})</option>`).join('')}</select>`;
  return `<div class="page"><div class="ph"><div><h1>Customer pricing</h1><p class="sub">Set special prices for one customer. Each one applies to every channel.</p></div></div>
  <div class="toolbar">${sel}${cid?`<input type="search" id="cp-q" placeholder="Search products" value="${esc(UI.state.cp.q)}" data-on="cp-q" data-live><label class="tick"><input type="checkbox" data-on="cp-only" ${UI.state.cp.only?'checked':''}>Special prices only</label>`:''}</div>
  <div id="cp-list">${cid?cpTable(cid):'<div class="empty"><p>Choose a customer to see and set their prices.</p></div>'}</div></div>`;
};
function cpTable(cid){
  const c=E.customer(cid); const sp=E.specials(cid); const d=E.catDisc()[c.cat]||0;
  let list=UI.searchProducts(UI.state.cp.q); if(UI.state.cp.only) list=list.filter(p=>sp[p.sku]!=null);
  list=list.slice(0,80);
  return `<div class="tw"><table class="t"><thead><tr><th></th><th>Product</th><th class="r">List price</th><th class="r">${esc(c.cat)} rate (${d}%)</th><th class="r">Special price</th><th class="r">Charged</th></tr></thead><tbody>${list.map(p=>{const pr=E.priceFor(cid,p.sku);const cr=Math.round(p.price*(1+d/100)*100)/100;return `<tr><td>${UI.thumb(p,28)}</td><td>${esc(p.name)}<div class="muted small sku">${p.sku}</div></td><td class="r num">${UI.m2(p.price)}<div class="muted small">min ${UI.m2(E.basePrice(p.sku))}</div></td><td class="r num">${UI.m2(cr)}</td><td class="r"><input class="num-in" type="number" step="0.01" placeholder="—" value="${sp[p.sku]!=null?sp[p.sku]:''}" data-on="cp-set" data-sku="${p.sku}" aria-label="Special price">${sp[p.sku]!=null?`<button class="icon-btn" data-act="cp-clear" data-sku="${p.sku}" title="Remove special price">${UI.icon('x')}</button>`:''}</td><td class="r num"><b>${UI.m2(pr.price)}</b></td></tr>`}).join('')}</tbody></table></div>`;
}
ON['cp-cust']=el=>UI.go(el.value?'customer-pricing-'+el.value:'customer-pricing');
ON['cp-q']=UI.debounce(el=>{ UI.state.cp.q=el.value; part('cp-list',cpTable(UI.state.cpCust)); });
ON['cp-only']=el=>{ UI.state.cp.only=el.checked; part('cp-list',cpTable(UI.state.cpCust)); };
ON['cp-set']=el=>{ const v=el.value; try{ E.setSpecial(UI.state.cpCust, el.dataset.sku, v===''?null:+v); }catch(e){ UI.toast(e.message,'bad'); part('cp-list',cpTable(UI.state.cpCust)); return; } if(0) E.setSpecial(UI.state.cpCust, el.dataset.sku, v===''?null:+v); UI.toast(v===''?'Special price removed':'Special price saved','ok'); part('cp-list',cpTable(UI.state.cpCust)); };
A['cp-clear']=el=>{ E.setSpecial(UI.state.cpCust, el.dataset.sku, null); part('cp-list',cpTable(UI.state.cpCust)); };

/* =================== INVENTORY =================== */
V.stock=function(){
  const I=E.intelAll(); const rows=I.rows; const val=rows.reduce((s,r)=>s+r.value,0);
  return `<div class="page"><div class="ph"><div><h1>Stock overview</h1><p class="sub">Available = physical − reserved. Stock only changes through ledger entries.</p></div><div class="ph-a"><button class="btn" data-act="stock-csv">${UI.icon('download')}Export</button></div></div>
  <div class="kpis">${UI.kpi('Stock value',UI.money(val),'At estimated cost')}${UI.kpi('Out of stock',rows.filter(r=>r.A<=0&&r.add>0).length,'Selling products with nothing available',null,'bad')}${UI.kpi('At or below reorder point',rows.filter(r=>r.add>0&&r.A<=r.rop).length,'','replenishment','warn')}${UI.kpi('Reserved units',UI.q(rows.reduce((s,r)=>s+r.R,0)),'Held for confirmed orders','reservations')}</div>
  <div class="toolbar"><input type="search" id="so-q" placeholder="Search products" value="${esc(UI.state.so.q)}" data-on="so-q" data-live><select data-on="so-cat"><option value="">All categories</option>${E.cats().map(c=>`<option value="${c.id}" ${UI.state.so.cat===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select><select data-on="so-f">${[['','All stock'],['low','At or below reorder point'],['out','Out of stock'],['res','Has reservations'],['excess','More than '+E.cfg().excessDays+' days of cover']].map(([k,l])=>`<option value="${k}" ${UI.state.so.flt===k?'selected':''}>${l}</option>`).join('')}</select></div>
  <div id="so-list">${stockTable()}</div></div>`;
};
function stockRows(){ const f=UI.state.so; const I=E.intelAll().map; return UI.searchProducts(f.q,{cat:f.cat,all:true}).map(p=>I[p.sku]).filter(r=>{ if(f.flt==='low') return r.add>0&&r.A<=r.rop; if(f.flt==='out') return r.A<=0; if(f.flt==='res') return r.R>0; if(f.flt==='excess') return r.daysLeft!=null&&r.daysLeft>E.cfg().excessDays; return true; }); }
function stockTable(){
  const rows=stockRows(); const n=UI.state.so.n;
  return `<div class="tw"><table class="t"><thead><tr><th></th><th>Product</th><th class="r">Physical</th><th class="r">Reserved</th><th class="r">Available</th><th class="r">Reorder point</th><th class="r">Days of stock</th><th>Class</th><th>Status</th></tr></thead><tbody>${rows.slice(0,n).map(r=>{const p=E.product(r.sku);const status=r.A<=0&&r.add>0?['bad','Out of stock']:r.add>0&&r.A<=r.ss?['bad','Below safety']:r.add>0&&r.A<=r.rop?['warn','Reorder']:r.daysLeft!=null&&r.daysLeft>E.cfg().excessDays?['warn','Excess']:r.cls==='Non-moving'&&r.P>0?['muted','Not moving']:['ok','OK'];return `<tr class="click" data-act="go" data-h="product-${r.sku}"><td>${UI.thumb(p,28)}</td><td>${esc(p.name)}<div class="muted small sku">${r.sku}</div></td><td class="r num">${UI.q(r.P)}</td><td class="r num">${r.R?UI.q(r.R):''}</td><td class="r num"><b>${UI.q(r.A)}</b></td><td class="r num">${r.add>0?UI.q(Math.ceil(r.rop)):''}</td><td class="r num">${daysTxt(r.daysLeft)}</td><td>${UI.clsChip(r.cls)}</td><td><span class="chip ${status[0]}">${status[1]}</span></td></tr>`}).join('')}</tbody></table></div>${rows.length>n?`<div class="more"><button class="btn" data-act="so-more">Show more (${rows.length-n} left)</button></div>`:''}`;
}
ON['so-q']=UI.debounce(el=>{ UI.state.so.q=el.value; part('so-list',stockTable()); });
ON['so-cat']=el=>{ UI.state.so.cat=el.value; part('so-list',stockTable()); };
ON['so-f']=el=>{ UI.state.so.flt=el.value; part('so-list',stockTable()); };
A['so-more']=()=>{ UI.state.so.n+=200; part('so-list',stockTable()); };
A['stock-csv']=()=>UI.csv('stock',[['sku','product','physical','reserved','available','reorder_point','days_of_stock','class']].concat(stockRows().map(r=>[r.sku,E.product(r.sku).name,r.P,r.R,r.A,Math.ceil(r.rop),r.daysLeft==null?'':Math.round(r.daysLeft),r.cls])));

V.adjustments=function(param){
  const sku=param&&E.product(param)?param:(UI.state.adjSku||''); UI.state.adjSku=sku; const p=sku?E.product(sku):null; const b=p?E.bal(sku):null;
  const recent=E.txns().filter(t=>t.type==='ADJUST'||t.type==='RECEIPT').slice(-25).reverse();
  if(!editInv()) return `<div class="page"><div class="ph"><div><h1>Adjustments and receipts</h1></div></div><div class="card"><div class="card-h"><h2>Recent</h2></div>${ledgerTable(recent,true)}</div></div>`;
  return `<div class="page"><div class="ph"><div><h1>Adjustments and receipts</h1><p class="sub">Every change is a ledger entry with a reason and a name</p></div></div>
  <div class="card"><div class="card-h"><h2>Product</h2></div>${p?`<div class="cust-pick"><div class="ph-t">${UI.thumb(p,40)}<div><b>${esc(p.name)}</b><div class="muted small">${p.sku} · physical ${UI.q(b.P)} · reserved ${UI.q(b.R)} · available ${UI.q(b.A)}</div></div></div><button class="btn sm" data-act="adj-pick">Change</button></div>`:`<button class="btn" data-act="adj-pick">${UI.icon('search')}Choose a product</button>`}</div>
  ${p?`<div class="grid2"><form class="card" data-submit="adj-save"><div class="card-h"><h2>Adjust stock</h2></div>
    <div class="form-grid"><label class="f">Change<select name="dir"><option value="-1">Remove</option><option value="1">Add</option></select></label><label class="f">Quantity (${esc(p.sellUnit)}s)<input name="q" type="number" step="any" min="0" required></label>
    <label class="f wide">Reason<select name="reason">${['Damaged in storage','Torn or leaking pack','Expired','Count correction','Found during count','Sample or internal use','Returned by customer'].map(r=>`<option>${r}</option>`).join('')}</select></label><label class="f wide">Note<input name="note" placeholder="Optional"></label></div>
    <button class="btn primary" type="submit">Record adjustment</button></form>
   <form class="card" data-submit="rcv-save"><div class="card-h"><h2>Receive goods</h2></div>
    <div class="form-grid"><label class="f">Quantity (${esc(p.sellUnit)}s)<input name="q" type="number" step="any" min="0" required></label><label class="f">Supplier<input name="sup" list="sups" placeholder="Supplier name"><datalist id="sups">${LS.SUPPLIERS.map(s=>`<option>${s}</option>`).join('')}</datalist></label><label class="f wide">Supplier invoice or note<input name="note"></label></div>
    <button class="btn primary" type="submit">Record receipt</button><p class="muted small">There is no purchase-order module in this phase, so receipts are entered directly.</p></form></div>
   <div class="card"><div class="card-h"><h2>Ledger for this product</h2></div>${ledgerTable(E.txns(sku).slice(-12).reverse(),false)}</div>`:''}
  <div class="card"><div class="card-h"><h2>Recent adjustments and receipts</h2></div>${ledgerTable(recent,true)}</div></div>`;
};
A['adj-pick']=()=>UI.pickProduct(sku=>UI.go('adjustments-'+sku));
A['adj-save']=f=>{ const d=UI.formData(f); const ref=E.adjust(UI.state.adjSku, +d.dir*(+d.q), d.reason+(d.note?' · '+d.note:'')); UI.toast(ref+' recorded','ok'); UI.rerender(); };
A['rcv-save']=f=>{ const d=UI.formData(f); const ref=E.receive(UI.state.adjSku, +d.q, d.sup, d.note); UI.toast(ref+' received','ok'); UI.rerender(); };

V.movements=function(param){
  const sku=param&&E.product(param)?param:''; UI.state.mvSku=sku;
  return `<div class="page"><div class="ph"><div><h1>Stock movements</h1><p class="sub">${sku?esc(E.product(sku).name):'The inventory ledger. Entries are never edited, only added.'}</p></div>${sku?`<div class="ph-a"><a class="btn" href="#movements">All products</a></div>`:''}</div>
  <div class="toolbar">${['','RECEIPT','ISSUE','RESERVE','RELEASE','ADJUST','OPENING'].map(t=>`<button class="tab ${UI.state.mv.type===t?'on':''}" data-act="mv-type" data-v="${t}">${t?t.charAt(0)+t.slice(1).toLowerCase():'All'}</button>`).join('')}<select data-on="mv-days">${[[1,'Today'],[7,'7 days'],[30,'30 days'],[120,'120 days']].map(([v,l])=>`<option value="${v}" ${UI.state.mv.days==v?'selected':''}>${l}</option>`).join('')}</select></div>
  <div class="card">${mvTable()}</div></div>`;
};
function mvTable(){
  const f=UI.state.mv; const from=E.today0()-(f.days-1)*DAY; const src=UI.state.mvSku?E.txns(UI.state.mvSku):E.txns();
  const list=[]; for(let i=src.length-1;i>=0&&list.length<f.n;i--){ const t=src[i]; if(t.ts<from) { if(src===E.txns()) break; else continue; } if(f.type&&t.type!==f.type) continue; list.push(t); }
  return ledgerTable(list,!UI.state.mvSku)+(list.length>=f.n?`<div class="more"><button class="btn" data-act="mv-more">Show more</button></div>`:'');
}
A['mv-type']=el=>{ UI.state.mv.type=el.dataset.v; UI.state.mv.n=150; UI.rerender(); };
ON['mv-days']=el=>{ UI.state.mv.days=+el.value; UI.rerender(); };
A['mv-more']=()=>{ UI.state.mv.n+=300; UI.rerender(); };

V.reservations=function(){
  const cfg=E.cfg(); const live=E.orders().filter(o=>E.LIVE.has(o.st)).sort((a,b)=>a.ts-b.ts);
  const bySku={}; live.forEach(o=>o.lines.forEach(l=>{ const r=E.resOf(o,l); if(r>0||l.short){ const x=bySku[l.sku]=bySku[l.sku]||{r:0,short:0,n:0}; x.r+=r; x.short+=l.short||0; x.n++; } }));
  return `<div class="page"><div class="ph"><div><h1>Reservations</h1><p class="sub">Stock held for confirmed orders until dispatch. Older than ${cfg.reservationHours} hours is flagged.</p></div></div>
  <div class="card"><div class="card-h"><h2>Orders holding stock</h2><span class="chip">${live.length}</span></div><div class="tw"><table class="t"><thead><tr><th>Order</th><th>Customer</th><th>Status</th><th class="r">Lines</th><th class="r">Units reserved</th><th>Short</th><th>Held for</th><th></th></tr></thead><tbody>${live.map(o=>{const age=E.reservationAgeH(o);const units=o.lines.reduce((s,l)=>s+E.resOf(o,l),0);const sh=o.lines.filter(l=>l.short).length;return `<tr class="${age>cfg.reservationHours?'row-warn':''}"><td><a class="mono" href="#order-${o.id}">${o.id}</a></td><td>${esc(E.customer(o.cust).name)}</td><td>${UI.stChip(o.st)}</td><td class="r">${o.lines.length}</td><td class="r num">${UI.q(units)}</td><td>${sh?`<span class="chip bad">${sh} line${sh>1?'s':''}</span>`:''}</td><td>${UI.ago(o.confirmedAt||o.ts)}${age>cfg.reservationHours?' <span class="chip warn">Old</span>':''}</td><td class="r">${E.can('orders_cancel')&&['Confirmed','Picking','Picked'].includes(o.st)?`<button class="btn sm danger-ghost" data-act="ord-cancel" data-id="${o.id}">Release</button>`:''}</td></tr>`}).join('')}</tbody></table></div></div>
  <div class="card"><div class="card-h"><h2>Reserved by product</h2></div><div class="tw"><table class="t compact"><thead><tr><th>Product</th><th class="r">Orders</th><th class="r">Reserved</th><th class="r">Short</th><th class="r">Physical</th><th class="r">Available</th></tr></thead><tbody>${Object.entries(bySku).sort((a,b)=>b[1].short-a[1].short||b[1].r-a[1].r).map(([sku,x])=>{const b=E.bal(sku);return `<tr class="${x.short?'row-bad':''}"><td><a href="#product-${sku}">${esc(E.product(sku).name)}</a></td><td class="r">${x.n}</td><td class="r num">${UI.q(x.r)}</td><td class="r num">${x.short?UI.q(x.short):''}</td><td class="r num">${UI.q(b.P)}</td><td class="r num">${UI.q(b.A)}</td></tr>`}).join('')}</tbody></table></div></div></div>`;
};

/* =================== INVENTORY INTELLIGENCE =================== */
const CLS=['Fast','Medium','Slow','Non-moving'];
V.classification=function(){
  const cfg=E.cfg(); const rows=E.intelAll().rows; const cnt={}; const val={}; CLS.forEach(c=>{cnt[c]=0;val[c]=0;}); rows.forEach(r=>{cnt[r.cls]++; val[r.cls]+=r.value;});
  return `<div class="page"><div class="ph"><div><h1>Movement classification</h1><p class="sub">By share of days with fulfilled sales over the last ${cfg.reviewDays} days. ${E.can('config')?'<a href="#config">Change thresholds</a>':''}</p></div><div class="ph-a"><button class="btn" data-act="cl-csv">${UI.icon('download')}Export</button></div></div>
  <div class="kpis">${CLS.map(c=>`<a class="kpi cls-k cls-${c==='Non-moving'?'none':c.toLowerCase()} ${UI.state.cl.c===c?'on':''}" data-act="cl-f" data-v="${c}"><span class="kpi-l">${c}</span><span class="kpi-v">${cnt[c]}</span><span class="kpi-s">${UI.money(val[c])} stock · ${c==='Fast'?'sold on '+cfg.fastPct+'%+ of days':c==='Medium'?cfg.mediumPct+'–'+cfg.fastPct+'% of days':c==='Slow'?'under '+cfg.mediumPct+'% of days':'no sales'}</span></a>`).join('')}</div>
  <div class="toolbar"><input type="search" id="cl-q" placeholder="Search products" value="${esc(UI.state.cl.q)}" data-on="cl-q" data-live>${UI.state.cl.c?`<button class="btn sm" data-act="cl-f" data-v="">Show all classes</button>`:''}</div>
  <div class="card" id="cl-list">${clTable()}</div></div>`;
};
function clRows(){ const I=E.intelAll().map; return UI.searchProducts(UI.state.cl.q,{all:true}).map(p=>I[p.sku]).filter(r=>!UI.state.cl.c||r.cls===UI.state.cl.c).sort((a,b)=>b.pct-a.pct||b.sold-a.sold); }
function clTable(){ const rows=clRows(); const cfg=E.cfg();
  return `<div class="tw"><table class="t"><thead><tr><th>Product</th><th>Class</th><th class="r">Days with sales</th><th>30-day demand</th><th class="r">Sold</th><th class="r">Avg a day</th><th class="r">Available</th><th>Last sale</th></tr></thead><tbody>${rows.slice(0,150).map(r=>{const p=E.product(r.sku);return `<tr class="click" data-act="go" data-h="product-${r.sku}"><td>${esc(p.name)}${r.insufficient?' <span class="chip info">New</span>':''}<div class="muted small sku">${r.sku}</div></td><td>${UI.clsChip(r.cls)}</td><td class="r">${r.saleDays} (${Math.round(r.pct)}%)</td><td>${UI.spark(E.series(r.sku,cfg.reviewDays),90,22)}</td><td class="r num">${UI.q(r.sold)}</td><td class="r num">${UI.q(Math.round(r.add*100)/100)}</td><td class="r num">${UI.q(r.A)}</td><td>${r.lastSale?UI.dt(r.lastSale):'Never'}</td></tr>`}).join('')}</tbody></table></div>${rows.length>150?`<p class="muted small">Showing 150 of ${rows.length}. Search to narrow.</p>`:''}`; }
A['cl-f']=el=>{ UI.state.cl.c=UI.state.cl.c===el.dataset.v?'':el.dataset.v; UI.rerender(); };
ON['cl-q']=UI.debounce(el=>{ UI.state.cl.q=el.value; part('cl-list',clTable()); });
A['cl-csv']=()=>UI.csv('movement-classification',[['sku','product','class','days_with_sales','pct_days','sold_30d','avg_daily','available','last_sale']].concat(clRows().map(r=>[r.sku,E.product(r.sku).name,r.cls,r.saleDays,Math.round(r.pct),r.sold,r.add.toFixed(2),r.A,r.lastSale?new Date(r.lastSale).toISOString().slice(0,10):''])));

V.ageing=function(){
  const rows=E.intelAll().rows.filter(r=>r.P>0); const tot=[0,0,0,0];
  rows.forEach(r=>r.ageing.buckets.forEach((q,i)=>tot[i]+=q*E.product(r.sku).price*0.82));
  const all=tot.reduce((a,b)=>a+b,0)||1;
  const old=rows.filter(r=>r.ageing.buckets[2]+r.ageing.buckets[3]>0).sort((a,b)=>(b.ageing.buckets[3]*2+b.ageing.buckets[2])*E.product(b.sku).price-(a.ageing.buckets[3]*2+a.ageing.buckets[2])*E.product(a.sku).price);
  const lbl=['0–30 days','31–60 days','61–90 days','Over 90 days'];
  return `<div class="page"><div class="ph"><div><h1>Inventory ageing</h1><p class="sub">How long current stock has been in the warehouse, oldest stock used first</p></div></div>
  <div class="card"><div class="stack">${tot.map((v,i)=>`<span class="age-${i}" style="width:${(v/all*100).toFixed(2)}%" title="${lbl[i]}: ${UI.money(v)}"></span>`).join('')}</div><div class="legend">${tot.map((v,i)=>`<span><i class="age-${i}"></i>${lbl[i]} <b>${UI.money(v)}</b> (${Math.round(v/all*100)}%)</span>`).join('')}</div></div>
  <div class="card"><div class="card-h"><h2>Stock older than 60 days</h2><span class="chip">${old.length} products</span></div><div class="tw"><table class="t"><thead><tr><th>Product</th><th>Class</th>${lbl.map(l=>`<th class="r">${l}</th>`).join('')}<th class="r">Oldest</th><th>Suggested action</th></tr></thead><tbody>${old.map(r=>{const p=E.product(r.sku);const a=r.actions.find(x=>/promotion|Reduce/.test(x.k));return `<tr class="click" data-act="go" data-h="product-${r.sku}"><td>${esc(p.name)}<div class="muted small sku">${r.sku}</div></td><td>${UI.clsChip(r.cls)}</td>${r.ageing.buckets.map((q,i)=>`<td class="r num ${i>=2&&q?'warn-t':''}">${q?UI.q(q):''}</td>`).join('')}<td class="r">${r.ageing.oldestDays} days</td><td>${a?UI.actChip(a):''}</td></tr>`}).join('')||'<tr><td colspan="8" class="muted">No stock older than 60 days.</td></tr>'}</tbody></table></div></div></div>`;
};

const ACTIONS=['Raise replenishment alert','Replenish','Review commitments','Reassess safety stock','Reduce future buying','Review promotion or liquidation','Monitor new item'];
V.replenishment=function(){
  const rows=E.intelAll().rows; const cnt={}; ACTIONS.forEach(a=>cnt[a]=0); rows.forEach(r=>r.actions.forEach(a=>cnt[a.k]=(cnt[a.k]||0)+1));
  const cur=UI.state.rp.a||'Raise replenishment alert';
  const list=rows.filter(r=>r.actions.some(a=>a.k===cur)).sort((a,b)=>(a.daysLeft==null?1e9:a.daysLeft)-(b.daysLeft==null?1e9:b.daysLeft));
  const buy=cur==='Raise replenishment alert'||cur==='Replenish';
  return `<div class="page"><div class="ph"><div><h1>Replenishment and actions</h1><p class="sub">Recommendations from demand, lead time, safety stock and reservations. Nothing is ordered automatically.</p></div><div class="ph-a"><button class="btn" data-act="rp-csv">${UI.icon('download')}Export buying list</button></div></div>
  <div class="toolbar wrap">${ACTIONS.map(a=>`<button class="tab ${cur===a?'on':''}" data-act="rp-a" data-v="${esc(a)}">${esc(a)} <span class="badge">${cnt[a]||0}</span></button>`).join('')}</div>
  <div class="card"><div class="tw"><table class="t"><thead><tr><th>Product</th><th class="r">Available</th><th class="r">Reserved</th><th class="r">Avg a day</th><th class="r">Lead time</th><th class="r">Safety stock</th><th class="r">Reorder point</th><th class="r">Days left</th>${buy?'<th class="r">Suggested qty</th>':''}<th>Why</th></tr></thead><tbody>${list.map(r=>{const p=E.product(r.sku);const a=r.actions.find(x=>x.k===cur);return `<tr class="click" data-act="go" data-h="product-${r.sku}"><td>${esc(p.name)}<div class="muted small sku">${r.sku} · ${UI.clsChip(r.cls)}</div></td><td class="r num ${r.A<=r.ss?'bad-t':''}">${UI.q(r.A)}</td><td class="r num">${r.R?UI.q(r.R):''}</td><td class="r num">${UI.q(Math.round(r.add*10)/10)}</td><td class="r">${p.lead} d</td><td class="r num">${UI.q(Math.ceil(r.ss))}</td><td class="r num">${UI.q(Math.ceil(r.rop))}</td><td class="r num">${daysTxt(r.daysLeft)}</td>${buy?`<td class="r num"><b>${UI.q(r.suggest)}</b> ${esc(p.sellUnit)}s</td>`:''}<td class="small">${esc(a.why)}</td></tr>`}).join('')||`<tr><td colspan="10" class="muted">Nothing here right now.</td></tr>`}</tbody></table></div></div>
  <p class="muted small">Suggested quantity = reorder point + ${E.cfg().reviewCycleDays} days of demand − available. Purchase orders are created outside the system in this phase.</p></div>`;
};
A['rp-a']=el=>{ UI.state.rp.a=el.dataset.v; UI.rerender(); };
A['rp-csv']=()=>UI.csv('buying-list',[['sku','product','available','avg_daily','lead_days','reorder_point','days_left','suggested_qty','selling_unit','action']].concat(E.intelAll().rows.filter(r=>r.suggest>0&&r.actions.some(a=>/Replenish|replenishment/.test(a.k))).map(r=>{const p=E.product(r.sku);return [r.sku,p.name,r.A,r.add.toFixed(2),p.lead,Math.ceil(r.rop),r.daysLeft==null?'':Math.round(r.daysLeft),r.suggest,p.sellUnit,r.actions.map(a=>a.k).join('; ')]})));

/* =================== WAREHOUSE =================== */
V.picking=function(){
  const conf=E.orders().filter(o=>o.st==='Confirmed').sort((a,b)=>a.ts-b.ts); const pick=E.orders().filter(o=>o.st==='Picking').sort((a,b)=>a.ts-b.ts);
  const row=o=>{const c=E.customer(o.cust);const sh=o.lines.filter(l=>l.short).length;return `<tr><td><a class="mono" href="#pick-${o.id}">${o.id}</a></td><td>${esc(c.name)}<div class="muted small">${esc(c.area)}</div></td><td class="r">${o.lines.length}</td><td>${UI.dt(o.ts)}</td><td>${sh?`<span class="chip bad">${sh} short</span>`:''}${o.note?` <span class="chip" title="${esc(o.note)}">Note</span>`:''}</td><td class="r">${o.st==='Confirmed'?`<button class="btn sm primary" data-act="pick-start" data-id="${o.id}">Start picking</button>`:`<a class="btn sm primary" href="#pick-${o.id}">Continue</a>`}</td></tr>`;};
  return `<div class="page"><div class="ph"><div><h1>Picking sheets</h1><p class="sub">Visual sheets for confirmed orders, for print or tablet</p></div><div class="ph-a"><button class="btn" data-act="pick-print-all" ${conf.length+pick.length?'':'disabled'}>${UI.icon('print')}Print all open sheets</button></div></div>
  <div class="card"><div class="card-h"><h2>Picking in progress</h2><span class="chip">${pick.length}</span></div>${pick.length?`<div class="tw"><table class="t">${pick.map(row).join('')}</table></div>`:'<p class="muted">None.</p>'}</div>
  <div class="card"><div class="card-h"><h2>Ready to pick</h2><span class="chip">${conf.length}</span></div>${conf.length?`<div class="tw"><table class="t">${conf.map(row).join('')}</table></div>`:'<p class="muted">No confirmed orders waiting.</p>'}</div>
  <div id="print-area" class="print-only"></div></div>`;
};
A['pick-start']=el=>{ E.startPicking(el.dataset.id); UI.go('pick-'+el.dataset.id); };
A['pick-print-all']=()=>{ const list=E.orders().filter(o=>o.st==='Confirmed'||o.st==='Picking'); part('print-area', list.map(o=>sheet(o,true)).join('<div class="pb"></div>')); window.print(); };
function totalQty(p,q){ const t=q*p.packSize; if(p.packUnit==='g'&&t>=1000) return UI.q(t/1000)+' kg'; if(p.packUnit==='ml'&&t>=1000) return UI.q(t/1000)+' L'; return UI.q(t)+' '+p.packUnit; }
function sheet(o, printOnly){
  const c=E.customer(o.cust); const issues=o.st==='Picking'?E.pickCheck(o):[]; const isu={}; issues.forEach(x=>{ (isu[x.i]=isu[x.i]||[]).push(x); });
  const edit=o.st==='Picking'&&!printOnly&&E.can('warehouse_pick');
  const lines=o.lines.map((l,i)=>{ const p=E.product(l.sku); const pl=(o.pick&&o.pick.lines[i])||{}; const iss=isu[i]||[]; const bad=iss.some(x=>x.kind==='short'||x.kind==='over'||x.kind==='stock'); const shortStock=l.short>0;
    const cls=shortStock||bad?'ps-bad':pl.ok&&!iss.length?'ps-ok':pl.picked==null?'':'ps-warn';
    return `<tr class="${cls}"><td>${UI.thumb(p,printOnly?40:52)}</td><td><b>${esc(p.name)}</b><div class="hi small">${esc(p.hi)}</div></td><td class="sku">${p.sku}</td><td class="r big-n">${UI.q(l.q)}</td><td class="r">${p.packSize}</td><td>${p.packUnit}</td><td>${esc(p.sellUnit)}</td><td class="r">${totalQty(p,l.q)}</td>
      <td class="r">${edit?`<input class="pick-in" type="number" inputmode="decimal" min="0" step="any" value="${pl.picked==null?'':pl.picked}" data-on="pk-q" data-id="${o.id}" data-i="${i}" aria-label="Picked quantity">`:`<span class="box">${pl.picked==null?'':UI.q(pl.picked)}</span>`}</td>
      <td class="c">${edit?`<label class="big-tick"><input type="checkbox" data-on="pk-ok" data-id="${o.id}" data-i="${i}" ${pl.ok?'checked':''} aria-label="Verified"><span></span></label>`:`<span class="box sq">${pl.ok?'✓':''}</span>`}</td></tr>
      ${shortStock||iss.length&&!printOnly?`<tr class="ps-msg ${cls}"><td></td><td colspan="9">${shortStock?`<span class="chip bad">Stock short: only ${UI.q(E.resOf(o,l))} reserved</span> `:''}${iss.filter(x=>x.kind!=='incomplete').map(x=>`<span class="chip ${x.kind==='unchecked'?'warn':'bad'}">${esc(x.msg)}</span>`).join(' ')}</td></tr>`:''}`; }).join('');
  const done=o.pick?o.pick.lines.filter((x,i)=>x.picked!=null&&x.ok).length:0;
  return `<div class="sheet"><div class="sheet-h"><div><div class="sheet-brand"><img class="logo-light" src="${UI.asset('loopshift-commerce-lockup.svg')}" alt="LoopShift Commerce"><img class="logo-dark" src="${UI.asset('loopshift-commerce-lockup-white.svg')}" alt="LoopShift Commerce"><span class="sheet-kind">Picking sheet</span></div><h2>${o.id}</h2><div><b>${esc(c.name)}</b> · ${esc(c.area)}</div><div class="small">${esc(c.ship==='Same as billing'?c.bill:c.ship)}</div></div>
   <div class="sheet-meta"><div>Ordered <b>${UI.dt(o.ts)}</b></div><div>Lines <b>${o.lines.length}</b></div><div>Picker <b>${esc((o.pick&&o.pick.by)||'________')}</b></div>${o.note?`<div class="sheet-note">Note: ${esc(o.note)}</div>`:''}${!printOnly&&o.st==='Picking'?`<div>Checked <b>${done} of ${o.lines.length}</b></div>`:''}</div></div>
   <table class="t sheet-t"><thead><tr><th></th><th>Product</th><th>SKU</th><th class="r">Order qty</th><th class="r">Pack size</th><th>Unit</th><th>Selling unit</th><th class="r">Total qty</th><th class="r">Picked</th><th class="c">Verified</th></tr></thead><tbody>${lines}</tbody></table>
   <div class="sheet-f print-only"><span>Picked by ________________</span><span>Verified by ________________</span><span>Packed: ____ bags / boxes</span></div></div>`;
}
V.pick=function(id){
  const o=E.order(id); if(!o) return '<div class="page"><div class="empty"><h2>Order not found</h2></div></div>';
  const issues=o.st==='Picking'?E.pickCheck(o):[];
  const shortL=issues.filter(x=>x.kind==='short').length; const blocking=issues.filter(x=>x.kind!=='short').length;
  return `<div class="page wide"><div class="ph no-print"><div><a class="crumb" href="#picking">${UI.icon('back')}Picking sheets</a><h1>Picking ${o.id} ${UI.stChip(o.st)}</h1></div><div class="ph-a"><button class="btn" data-act="print">${UI.icon('print')}Print</button>${o.st==='Confirmed'?`<button class="btn primary" data-act="pick-start" data-id="${o.id}">Start picking</button>`:''}${o.st==='Picking'?`<button class="btn" data-act="pk-fill" data-id="${o.id}">Fill ordered quantities</button><button class="btn primary" data-act="pk-done" data-id="${o.id}" ${blocking?'disabled':''}>${UI.icon('check')}Complete verification</button>`:''}${o.st!=='Confirmed'&&o.st!=='Picking'?`<a class="btn" href="#order-${o.id}">Open order</a>`:''}</div></div>
  ${o.st==='Picking'?`<div class="note ${blocking?'warn':shortL?'bad':'ok'} no-print">${UI.icon(blocking||shortL?'alert':'check')}<span>${blocking?`${blocking} line${blocking>1?'s':''} still to count, tick or fix.`:shortL?`${shortL} line${shortL>1?'s are':' is'} short. You can complete and ship short.`:'All lines counted and verified.'}</span></div>`:''}
  <div id="sheet">${sheet(o,false)}</div></div>`;
};
ON['pk-q']=el=>{ E.setPick(el.dataset.id,+el.dataset.i,el.value,undefined); const o=E.order(el.dataset.id); const pl=o.pick.lines[+el.dataset.i]; if(pl.picked!=null && Math.abs(pl.picked-o.lines[+el.dataset.i].q)<1e-9 && !pl.ok) E.setPick(el.dataset.id,+el.dataset.i,undefined,true); UI.rerender(); };
ON['pk-ok']=el=>{ const o=E.order(el.dataset.id); const i=+el.dataset.i; const pl=o.pick.lines[i]; if(el.checked&&pl.picked==null) E.setPick(o.id,i,o.lines[i].q,true); else E.setPick(o.id,i,undefined,el.checked); UI.rerender(); };
A['pk-fill']=el=>{ const o=E.order(el.dataset.id); o.lines.forEach((l,i)=>{ if(o.pick.lines[i].picked==null) E.setPick(o.id,i,l.q,undefined); }); UI.toast('Ordered quantities filled in. Tick each line as you check it.'); UI.rerender(); };
A['pk-done']=el=>{ const id=el.dataset.id; try{ E.completePicking(id,false); UI.toast('Picking verified','ok'); UI.go('packing'); }catch(e){ if(e.message!=='SHORT') throw e; const o=E.order(id); const sh=E.pickCheck(o).filter(x=>x.kind==='short');
  UI.modal('Ship '+id+' short?', `<p>${sh.length} line${sh.length>1?'s are':' is'} short:</p><ul>${sh.map(x=>`<li>${esc(E.product(o.lines[x.i].sku).name)}: ${esc(x.msg.toLowerCase())}</li>`).join('')}</ul><p class="muted small">The order will be invoiced for what was picked, and the rest of the reservation is released.</p>`, `<button class="btn" data-act="close-modal">Go back</button><button class="btn primary" data-act="pk-short" data-id="${id}">Complete and ship short</button>`); } };
A['pk-short']=el=>{ E.completePicking(el.dataset.id,true); UI.closeModal(); UI.toast('Verified with short lines','warn'); UI.go('packing'); };

V.verification=function(){
  const pick=E.orders().filter(o=>o.st==='Picking'); const recent=E.orders().filter(o=>o.pick&&o.pick.verifiedBy).sort((a,b)=>b.pick.ts-a.pick.ts).slice(0,12);
  return `<div class="page"><div class="ph"><div><h1>Picking verification</h1><p class="sub">Each line is counted and ticked. Short, extra and unchecked lines are flagged before packing.</p></div></div>
  <div class="card"><div class="card-h"><h2>Being picked</h2></div>${pick.length?`<div class="tw"><table class="t"><thead><tr><th>Order</th><th>Customer</th><th>Progress</th><th>Problems</th><th></th></tr></thead><tbody>${pick.map(o=>{const iss=E.pickCheck(o);const done=o.lines.length-iss.filter(x=>x.kind==='incomplete'||x.kind==='unchecked').length;const bad=iss.filter(x=>x.kind==='short'||x.kind==='over'||x.kind==='stock').length;return `<tr><td class="mono">${o.id}</td><td>${esc(E.customer(o.cust).name)}</td><td><div class="mix">${UI.hbar(done,o.lines.length,'ok')}<span class="small">${done}/${o.lines.length}</span></div></td><td>${bad?`<span class="chip bad">${bad} line${bad>1?'s':''}</span>`:''}${o.lines.some(l=>l.short)?' <span class="chip bad">Stock short</span>':''}</td><td class="r"><a class="btn sm primary" href="#pick-${o.id}">Open sheet</a></td></tr>`}).join('')}</tbody></table></div>`:'<p class="muted">No orders are being picked.</p>'}</div>
  <div class="card"><div class="card-h"><h2>Recently verified</h2></div><div class="tw"><table class="t compact">${recent.map(o=>{const sh=o.lines.filter(l=>l.ship!=null&&l.ship<l.q).length;return `<tr><td class="mono"><a href="#order-${o.id}">${o.id}</a></td><td>${esc(E.customer(o.cust).name)}</td><td>${UI.dt(o.pick.ts)} · ${esc(o.pick.verifiedBy)}</td><td>${sh?`<span class="chip warn">${sh} shipped short</span>`:'<span class="chip ok">All correct</span>'}</td></tr>`}).join('')||'<tr><td class="muted">None yet in this session.</td></tr>'}</table></div></div></div>`;
};
V.packing=function(){
  const ready=E.orders().filter(o=>o.st==='Picked'); const recent=E.orders().filter(o=>o.pack).sort((a,b)=>b.pack.ts-a.pack.ts).slice(0,15);
  return `<div class="page"><div class="ph"><div><h1>Packing</h1><p class="sub">Record packing completion for verified orders</p></div></div>
  <div class="card"><div class="card-h"><h2>Ready to pack</h2><span class="chip">${ready.length}</span></div>${ready.length?`<div class="tw"><table class="t">${ready.map(o=>`<tr><td class="mono"><a href="#order-${o.id}">${o.id}</a></td><td>${esc(E.customer(o.cust).name)}</td><td class="r">${o.lines.length} lines · ${UI.q(E.orderTotals(o).qty)} units</td><td class="r"><button class="btn sm primary" data-act="pack-open" data-id="${o.id}">${UI.icon('package')}Record packing</button></td></tr>`).join('')}</table></div>`:'<p class="muted">Nothing waiting. Orders appear here after picking is verified.</p>'}</div>
  <div class="card"><div class="card-h"><h2>Packing records</h2></div><div class="tw"><table class="t compact"><thead><tr><th>Order</th><th>Customer</th><th>Packages</th><th>Packed by</th><th>When</th><th>Status</th></tr></thead><tbody>${recent.map(o=>`<tr><td class="mono"><a href="#order-${o.id}">${o.id}</a></td><td>${esc(E.customer(o.cust).name)}</td><td>${esc(o.pack.pkgs)}</td><td>${esc(o.pack.by)}</td><td>${UI.dt(o.pack.ts)}</td><td>${UI.stChip(o.st)}</td></tr>`).join('')}</tbody></table></div></div></div>`;
};
A['pack-open']=el=>{ const o=E.order(el.dataset.id); let wh=E.users().filter(u=>u.role!=='Owner'&&E.permsOf(u).includes('warehouse_dispatch')); if(!wh.length) wh=[E.user()];
  UI.modal('Pack '+o.id, `<form id="pkf" data-submit="pack-save" class="form-grid"><label class="f">Bags<input name="bags" type="number" min="0" value="${Math.max(1,Math.ceil(o.lines.length/4))}"></label><label class="f">Boxes<input name="boxes" type="number" min="0" value="0"></label><label class="f wide">Packed by<select name="by">${wh.map(u=>`<option>${esc(u.name)}</option>`).join('')}</select></label><label class="f wide">Note<input name="note" placeholder="Optional, for example: oil tins packed separately"></label><input type="hidden" name="id" value="${o.id}"></form>`, `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="pkf">Packing complete</button>`); };
A['pack-save']=f=>{ const d=UI.formData(f); const parts=[]; if(+d.bags) parts.push(d.bags+' bag'+(+d.bags>1?'s':'')); if(+d.boxes) parts.push(d.boxes+' box'+(+d.boxes>1?'es':'')); if(!parts.length) throw new Error('Enter at least one bag or box'); E.pack(d.id,{pkgs:parts.join(', '),by:d.by,note:d.note}); UI.closeModal(); UI.toast(d.id+' packed','ok'); UI.rerender(); };
V.dispatch=function(){
  const ready=E.orders().filter(o=>o.st==='Packed'); const out=E.orders().filter(o=>o.st==='Dispatched').sort((a,b)=>b.ts-a.ts);
  return `<div class="page"><div class="ph"><div><h1>Dispatch</h1><p class="sub">Dispatch issues stock from the ledger and adds the invoice to the customer's balance</p></div></div>
  <div class="card"><div class="card-h"><h2>Packed and ready</h2><span class="chip">${ready.length}</span></div>${ready.length?`<div class="tw"><table class="t">${ready.map(o=>{const c=E.customer(o.cust);return `<tr><td class="mono"><a href="#order-${o.id}">${o.id}</a></td><td>${esc(c.name)}<div class="muted small">${esc(c.area)}</div></td><td>${esc(o.pack?o.pack.pkgs:'')}</td><td class="r num">${UI.money(E.orderTotals(o).total)}</td><td class="r"><button class="btn sm primary" data-act="disp-open" data-id="${o.id}">${UI.icon('truck')}Dispatch</button></td></tr>`}).join('')}</table></div>`:'<p class="muted">Nothing packed and waiting.</p>'}</div>
  <div class="card"><div class="card-h"><h2>Out for delivery</h2><span class="chip">${out.length}</span></div>${out.length?`<div class="tw"><table class="t">${out.map(o=>`<tr><td class="mono"><a href="#order-${o.id}">${o.id}</a></td><td>${esc(E.customer(o.cust).name)}</td><td>${o.disp?esc(o.disp.vehicle)+' · '+esc(o.disp.driver):''}</td><td>${o.disp?UI.dt(o.disp.ts):UI.dt(o.ts)}</td><td class="r"><button class="btn sm" data-act="ord-deliver" data-id="${o.id}">Mark delivered</button></td></tr>`).join('')}</table></div>`:'<p class="muted">None.</p>'}</div></div>`;
};
A['disp-open']=el=>{ const o=E.order(el.dataset.id);
  UI.modal('Dispatch '+o.id, `<form id="dpf" data-submit="disp-save" class="form-grid"><label class="f">Vehicle number<input name="vehicle" value="JH01 AB 4521" required></label><label class="f">Driver<select name="driver"><option>Mukesh</option><option>Bablu</option><option>Raju</option></select></label><input type="hidden" name="id" value="${o.id}"></form><p class="muted small">This posts an issue for ${o.lines.length} lines and releases their reservations.</p>`, `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="dpf">${UI.icon('truck')}Dispatch</button>`); };
A['disp-save']=f=>{ const d=UI.formData(f); E.dispatch(d.id,{vehicle:d.vehicle,driver:d.driver}); UI.closeModal(); UI.toast(d.id+' dispatched','ok'); UI.rerender(); };

/* =================== REPORTS =================== */
const counted=o=>!['Draft','Pending approval','Cancelled'].includes(o.st);
function inRange(days){ const from=E.today0()-(days-1)*DAY; return E.orders().filter(o=>o.ts>=from); }
const rangeSel=(key)=>`<select data-on="r-days" data-k="${key}">${[[7,'7 days'],[30,'30 days'],[90,'90 days']].map(([v,l])=>`<option value="${v}" ${UI.state.rs.days==v?'selected':''}>${l}</option>`).join('')}</select>`;
ON['r-days']=el=>{ UI.state.rs.days=+el.value; UI.rerender(); };
V.reportSales=function(){
  const days=UI.state.rs.days; const os=inRange(days).filter(counted); const byDay=E.salesByDay(days);
  const tot=os.reduce((s,o)=>{const T=E.orderTotals(o);s.t+=T.taxable;s.g+=T.tax;return s},{t:0,g:0});
  const cat={}, prod={}, ch={}; os.forEach(o=>{ ch[o.ch]=(ch[o.ch]||0)+E.orderTotals(o).taxable; o.lines.forEach(l=>{ const v=E.shipQty(o,l)*l.price; const p=E.product(l.sku); cat[p.cat]=(cat[p.cat]||0)+v; prod[l.sku]=(prod[l.sku]||0)+v; }); });
  const catR=Object.entries(cat).sort((a,b)=>b[1]-a[1]); const prodR=Object.entries(prod).sort((a,b)=>b[1]-a[1]).slice(0,15); const maxC=catR.length?catR[0][1]:1;
  UI.state.rsExport=[['category','sales']].concat(catR.map(([k,v])=>[catName(k),v.toFixed(2)]));
  return `<div class="page"><div class="ph"><div><h1>Sales report</h1><p class="sub">Confirmed orders, before GST</p></div><div class="ph-a">${rangeSel('s')}<button class="btn" data-act="r-csv" data-n="sales-by-category">${UI.icon('download')}Export</button></div></div>
  <div class="kpis">${UI.kpi('Sales',UI.money(tot.t),days+' days')}${UI.kpi('GST collected',UI.money(tot.g),'CGST + SGST')}${UI.kpi('Orders',os.length,'Average '+UI.money(os.length?tot.t/os.length:0))}${UI.kpi('Per day',UI.money(tot.t/days),'Average')}</div>
  <div class="card"><div class="card-h"><h2>By day</h2></div>${UI.bars(byDay.map(d=>({v:d.v,t:UI.date(d.d0),l:days<=31?String(new Date(d.d0).getDate()):(new Date(d.d0).getDate()===1?UI.date(d.d0):'')})),{h:180,fmt:v=>UI.money(v),short:v=>v>=1e5?(v/1e5).toFixed(1)+'L':Math.round(v/1e3)+'k'})}</div>
  <div class="grid2"><div class="card"><div class="card-h"><h2>By category</h2></div><table class="t compact"><tbody>${catR.map(([k,v])=>`<tr><td>${esc(catName(k))}</td><td style="width:40%">${UI.hbar(v,maxC)}</td><td class="r num">${UI.money(v)}</td></tr>`).join('')}</tbody></table></div>
  <div class="card"><div class="card-h"><h2>By channel</h2></div><table class="t compact"><tbody>${Object.entries(ch).map(([k,v])=>`<tr><td>${UI.chChip(k)}</td><td class="r num">${UI.money(v)}</td><td class="r">${Math.round(v/(tot.t||1)*100)}%</td></tr>`).join('')}</tbody></table>
  <div class="card-h"><h2>Top products</h2></div><table class="t compact"><tbody>${prodR.map(([sku,v])=>`<tr><td><a href="#product-${sku}">${esc(E.product(sku).name)}</a></td><td class="r num">${UI.money(v)}</td></tr>`).join('')}</tbody></table></div></div></div>`;
};
A['r-csv']=el=>UI.csv(el.dataset.n, UI.state.rsExport||[]);
V.reportOrders=function(){
  const days=UI.state.rs.days; const os=inRange(days); const st={}, ch={}; os.forEach(o=>{ st[o.st]=(st[o.st]||0)+1; ch[o.ch]=(ch[o.ch]||0)+1; });
  const hw=os.filter(o=>o.ch==='handwritten'&&o.ai); const L=hw.reduce((s,o)=>s+o.ai.lines,0), Au=hw.reduce((s,o)=>s+o.ai.auto,0), Co=hw.reduce((s,o)=>s+o.ai.corrected,0);
  const shipped=os.filter(o=>o.lines.some(l=>l.ship!=null)); const shortShip=shipped.filter(o=>o.lines.some(l=>l.ship!=null&&l.ship<l.q)).length;
  const avgL=os.length?os.reduce((s,o)=>s+o.lines.length,0)/os.length:0;
  UI.state.rsExport=[['status','orders']].concat(Object.entries(st));
  return `<div class="page"><div class="ph"><div><h1>Orders report</h1></div><div class="ph-a">${rangeSel('o')}<button class="btn" data-act="r-csv" data-n="orders-by-status">${UI.icon('download')}Export</button></div></div>
  <div class="kpis">${UI.kpi('Orders',os.length,days+' days')}${UI.kpi('Lines per order',avgL.toFixed(1),'Average')}${UI.kpi('Handwritten lines matched',L?Math.round(Au/L*100)+'%':'–',`${Co} of ${L} corrected by staff`)}${UI.kpi('Cancelled',st['Cancelled']||0,'')}</div>
  <div class="grid2"><div class="card"><div class="card-h"><h2>By status</h2></div><table class="t compact"><tbody>${E.STATUSES.filter(s=>st[s]).map(s=>`<tr><td>${UI.stChip(s)}</td><td class="r">${st[s]}</td></tr>`).join('')}</tbody></table></div>
  <div class="card"><div class="card-h"><h2>By channel</h2></div><table class="t compact"><tbody>${Object.entries(ch).map(([k,v])=>`<tr><td>${UI.chChip(k)}</td><td style="width:45%">${UI.hbar(v,os.length)}</td><td class="r">${v}</td></tr>`).join('')}</tbody></table>
  ${shipped.length?`<p class="small">${shortShip} of ${shipped.length} verified orders in this period shipped short.</p>`:''}</div></div></div>`;
};
V.reportInventory=function(){
  const rows=E.intelAll().rows; const byCat={}, byCls={}; rows.forEach(r=>{ const c=E.product(r.sku).cat; byCat[c]=(byCat[c]||0)+r.value; byCls[r.cls]=(byCls[r.cls]||0)+r.value; });
  const tot=rows.reduce((s,r)=>s+r.value,0); const catR=Object.entries(byCat).sort((a,b)=>b[1]-a[1]);
  const adj=E.txns().filter(t=>t.type==='ADJUST'&&t.ts>E.today0()-30*DAY); const adjLoss=adj.filter(t=>t.dP<0).reduce((s,t)=>s-t.dP*E.product(t.sku).price*0.82,0);
  UI.state.rsExport=[['category','stock_value']].concat(catR.map(([k,v])=>[catName(k),v.toFixed(0)]));
  return `<div class="page"><div class="ph"><div><h1>Inventory report</h1></div><div class="ph-a"><button class="btn" data-act="r-csv" data-n="stock-value-by-category">${UI.icon('download')}Export</button></div></div>
  <div class="kpis">${UI.kpi('Stock value',UI.money(tot),'At estimated cost')}${CLS.map(c=>UI.kpi(c,UI.money(byCls[c]||0),Math.round((byCls[c]||0)/(tot||1)*100)+'% of value','classification')).join('')}${UI.kpi('Write-offs, 30 days',UI.money(adjLoss),adj.length+' adjustments','movements')}</div>
  <div class="card"><div class="card-h"><h2>Stock value by category</h2></div><table class="t compact"><tbody>${catR.map(([k,v])=>`<tr><td>${esc(catName(k))}</td><td style="width:45%">${UI.hbar(v,catR[0][1])}</td><td class="r num">${UI.money(v)}</td></tr>`).join('')}</tbody></table></div></div>`;
};
V.reportCustomers=function(){
  const days=UI.state.rs.days; const os=inRange(days).filter(counted); const v={}, n={};
  os.forEach(o=>{ v[o.cust]=(v[o.cust]||0)+E.orderTotals(o).taxable; n[o.cust]=(n[o.cust]||0)+1; });
  const top=Object.entries(v).sort((a,b)=>b[1]-a[1]).slice(0,20); const max=top.length?top[0][1]:1;
  const over=E.customers().filter(c=>c.credit&&c.outstanding>c.credit*0.85).sort((a,b)=>b.outstanding/b.credit-a.outstanding/a.credit);
  const quiet=E.customers().filter(c=>c.id!=='C000'&&!n[c.id]);
  UI.state.rsExport=[['customer','type','orders','sales']].concat(top.map(([id,x])=>[E.customer(id).name,E.customer(id).cat,n[id],x.toFixed(2)]));
  return `<div class="page"><div class="ph"><div><h1>Customer report</h1></div><div class="ph-a">${rangeSel('c')}<button class="btn" data-act="r-csv" data-n="top-customers">${UI.icon('download')}Export</button></div></div>
  <div class="grid2"><div class="card"><div class="card-h"><h2>Top customers</h2></div><table class="t compact"><tbody>${top.map(([id,x])=>`<tr class="click" data-act="go" data-h="customer-${id}"><td>${esc(E.customer(id).name)}<div class="muted small">${esc(E.customer(id).cat)} · ${n[id]} orders</div></td><td style="width:35%">${UI.hbar(x,max)}</td><td class="r num">${UI.money(x)}</td></tr>`).join('')}</tbody></table></div>
  <div><div class="card"><div class="card-h"><h2>Near or over credit limit</h2><span class="chip">${over.length}</span></div><table class="t compact"><tbody>${over.map(c=>`<tr class="click" data-act="go" data-h="customer-${c.id}"><td>${esc(c.name)}</td><td style="width:35%">${UI.hbar(c.outstanding,c.credit,c.outstanding>c.credit?'bad':'warn')}</td><td class="r num">${UI.money(c.outstanding)} / ${UI.money(c.credit)}</td></tr>`).join('')||'<tr><td class="muted">None</td></tr>'}</tbody></table></div>
  <div class="card"><div class="card-h"><h2>No orders in ${days} days</h2><span class="chip">${quiet.length}</span></div><p class="small">${quiet.map(c=>`<a href="#customer-${c.id}">${esc(c.name)}</a>`).join(', ')||'Everyone ordered.'}</p></div></div></div></div>`;
};

/* =================== FUTURE =================== */
V.future=function(p,key){
  const m=key==='marketing';
  return `<div class="page narrow"><div class="ph"><div><h1>${m?'Marketing':'Integrations'}</h1><p class="sub">Planned for a later phase. Not part of this MVP.</p></div></div><div class="card future-card">${UI.icon(m?'marketing':'integrations','xl')}<ul>${(m?['Customer segments from order history','WhatsApp broadcasts and offers','Win-back for customers who stopped ordering','Promotion of slow and non-moving stock']:['TallyPrime sync for customers, items, sales vouchers and GST','WhatsApp order intake','Barcode scanning in the warehouse','Supplier purchase orders']).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div></div>`;
};

/* =================== ADMINISTRATION =================== */
/* Permission ticks grouped by area. Used by the Users and Roles screens, in the demo and when signed in. */
UI.permGrid = function(checked, opt){
  opt=opt||{}; const on=new Set(checked||[]); const groups=[];
  E.PERMS.forEach(p=>{ let g=groups.find(x=>x.g===p.g); if(!g){ g={g:p.g,items:[]}; groups.push(g); } g.items.push(p); });
  return `<div class="perm-grid">${groups.map(g=>`<fieldset class="perm-g"><legend>${esc(g.g)}</legend>${g.items.map(p=>`<label class="tick"><input type="checkbox" name="perm" value="${p.k}" ${on.has(p.k)?'checked':''} ${opt.disabled?'disabled':''}>${esc(p.l)}</label>`).join('')}</fieldset>`).join('')}</div>`;
};
UI.permsFromForm = f=>[...f.querySelectorAll('input[name=perm]:checked')].map(x=>x.value);
/* The "who can do what" part of an add-or-change-user form: role, then the role's list or their own. */
UI.userPermFields = function(role, perms){
  const names=E.roleNames(); const own=Array.isArray(perms);
  return `<label class="f wide">Role<select name="role" data-on="uf-role">${names.map(r=>`<option ${r===role?'selected':''}>${esc(r)}</option>`).join('')}</select></label>
  <div class="wide" id="uf-perms">${UI.userPermBody(role, own, own?perms:E.rolePerms(role))}</div>`;
};
UI.userPermBody = function(role, own, perms){
  if(role==='Owner') return `<p class="small muted">An owner can do everything, including adding people and setting what each person can do.</p>`;
  return `<label class="tick"><input type="radio" name="pmode" value="role" data-on="uf-mode" ${own?'':'checked'}>Use the ${esc(role)} role's permissions</label><br>
  <label class="tick"><input type="radio" name="pmode" value="own" data-on="uf-mode" ${own?'checked':''}>Choose permissions for this person</label>
  <div class="perm-wrap ${own?'':'is-off'}">${UI.permGrid(perms, {disabled:!own})}</div>`;
};
UI.on['uf-role'] = el=>{ const f=el.form; const own=f.querySelector('input[name=pmode][value=own]'); const keep=own&&own.checked; const box=f.querySelector('#uf-perms'); box.innerHTML=UI.userPermBody(el.value, keep, keep?UI.permsFromForm(f):E.rolePerms(el.value)); };
UI.on['uf-mode'] = el=>{ const f=el.form; const role=f.querySelector('select[name=role]').value; const own=el.value==='own'; f.querySelector('#uf-perms').innerHTML=UI.userPermBody(role, own, own?UI.permsFromForm(f).length?UI.permsFromForm(f):E.rolePerms(role):E.rolePerms(role)); };
UI.permsChosen = f=>{ const role=f.querySelector('select[name=role]').value; const m=f.querySelector('input[name=pmode]:checked'); return role!=='Owner' && m && m.value==='own' ? UI.permsFromForm(f) : null; };
const permSummary = u=>u.role==='Owner' ? 'Everything' : Array.isArray(u.perms) ? `Own list · ${E.cleanPerms(u.perms).length} of ${E.ALL_PERMS.length}` : `Role's list · ${E.rolePerms(u.role).length} of ${E.ALL_PERMS.length}`;
UI.permSummary = permSummary;

V.users=function(){
  const owner=E.isOwner();
  return `<div class="page"><div class="ph"><div><h1>Users</h1><p class="sub">Demo users. The owner adds people and sets what each one can do. Use “Viewing as” at the top to try each one.</p></div>${owner?`<div class="ph-a"><a class="btn" href="#roles">${UI.icon('users')}Roles</a><button class="btn primary" data-act="user-add">${UI.icon('plus')}Add user</button></div>`:''}</div>
  <div class="card"><div class="tw"><table class="t"><thead><tr><th>Name</th><th>Role</th><th>Permissions</th>${owner?'<th></th>':''}</tr></thead><tbody>${E.users().map(u=>`<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.role)}</td><td class="small">${esc(permSummary(u))}</td>${owner?`<td class="r nowrap"><button class="btn sm" data-act="user-edit" data-id="${esc(u.id)}">Change</button></td>`:''}</tr>`).join('')}</tbody></table></div></div></div>`;
};
function userForm(u){
  u=u||{role:'Sales desk'};
  return `<form id="uf" data-submit="user-save" class="form-grid">${u.id?`<input type="hidden" name="id" value="${esc(u.id)}">`:''}<label class="f wide">Name<input name="name" required value="${esc(u.name||'')}"></label>${UI.userPermFields(u.role, u.perms)}</form>`;
}
A['user-add']=()=>UI.modal('Add user', userForm(), `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="uf">Add user</button>`);
A['user-edit']=el=>{ const u=E.users().find(x=>x.id===el.dataset.id); if(!u) return;
  UI.modal('Change '+u.name, userForm(u), `${u.id!==E.session().user?`<button class="btn danger-ghost" data-act="user-remove" data-id="${esc(u.id)}">Remove</button>`:''}<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="uf">Save</button>`); };
A['user-save']=f=>{ const d=UI.formData(f); E.saveUser({id:d.id||undefined, name:d.name, role:d.role, perms:UI.permsChosen(f)}); UI.closeModal(); UI.toast('Saved','ok'); UI.render(true); };
A['user-remove']=el=>{ const u=E.users().find(x=>x.id===el.dataset.id); if(!u) return;
  UI.modal('Remove '+u.name+'?', `<p>${esc(u.name)} will no longer appear as a user. Orders and history they made stay.</p>`, `<button class="btn" data-act="close-modal">Keep</button><button class="btn danger" data-act="user-remove-go" data-id="${esc(u.id)}">Remove</button>`); };
A['user-remove-go']=el=>{ E.removeUser(el.dataset.id); UI.closeModal(); UI.toast('Removed','ok'); UI.render(true); };

V.noAccess=function(){
  return `<div class="page narrow"><div class="empty"><h2>Nothing to open yet</h2><p>Your account doesn't have any permissions in this business yet. The owner can give you some under Administration &gt; Users.</p></div></div>`;
};
V.roles=function(){
  const owner=E.isOwner(); const defs=E.roles(); const names=Object.keys(defs);
  const groups=[]; E.PERMS.forEach(p=>{ let g=groups.find(x=>x.g===p.g); if(!g){ g={g:p.g,items:[]}; groups.push(g); } g.items.push(p); });
  const used=n=>E.users().filter(u=>u.role===n).length;
  return `<div class="page"><div class="ph"><div><h1>Roles</h1><p class="sub">What each role can do. ${owner?'Change a role to change it for everyone who has it. You can also give one person their own list under Users.':'Only the owner can change roles.'}</p></div>${owner?`<div class="ph-a"><button class="btn primary" data-act="role-add">${UI.icon('plus')}Add role</button></div>`:''}</div>
  <div class="card"><div class="tw"><table class="t perm-t"><thead><tr><th>Permission</th><th class="c">Owner</th>${names.map(n=>`<th class="c">${esc(n)}${owner?`<br><button class="btn sm" data-act="role-edit" data-role="${esc(n)}">Change</button>`:''}</th>`).join('')}</tr></thead>
  <tbody>${groups.map(g=>`<tr class="perm-gh"><td colspan="${names.length+2}"><b>${esc(g.g)}</b></td></tr>`+g.items.map(p=>`<tr><td>${esc(p.l)}</td><td class="c">${UI.icon('check','ok-t')}</td>${names.map(n=>`<td class="c">${defs[n].perms.includes(p.k)?UI.icon('check','ok-t'):''}</td>`).join('')}</tr>`).join('')).join('')}
  <tr class="perm-gh"><td colspan="${names.length+2}"><b>Administration</b></td></tr><tr><td>Add people and set what each person can do</td><td class="c">${UI.icon('check','ok-t')}</td>${names.map(()=>'<td></td>').join('')}</tr>
  <tr><td class="muted small">People with this role</td><td class="c small">${used('Owner')}</td>${names.map(n=>`<td class="c small">${used(n)}${defs[n].builtin?'':' · custom'}</td>`).join('')}</tr></tbody></table></div></div>
  <p class="small muted">The customer portal is separate: a customer only sees their own account, prices and orders.</p></div>`;
};
function roleForm(name){
  const r=name?E.roles()[name]:{desc:'',perms:[]};
  return `<form id="rf" data-submit="role-save" class="form-grid">${name?`<input type="hidden" name="old" value="${esc(name)}">`:''}
   <label class="f">Name<input name="name" required maxlength="40" value="${esc(name||'')}" ${name?'readonly':''}></label>
   <label class="f">Description<input name="desc" value="${esc(r.desc||'')}"></label>
   <div class="wide">${UI.permGrid(r.perms)}</div></form>`;
}
A['role-add']=()=>UI.modal('Add role', roleForm(), `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="rf">Add role</button>`);
A['role-edit']=el=>{ const n=el.dataset.role; const r=E.roles()[n]; if(!r) return;
  const extra = r.builtin ? `<button class="btn" data-act="role-reset" data-role="${esc(n)}">Back to the standard list</button>` : `<button class="btn danger-ghost" data-act="role-del" data-role="${esc(n)}">Remove role</button>`;
  UI.modal('Change '+n, roleForm(n), `${extra}<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="rf">Save</button>`); };
A['role-save']=f=>{ const d=UI.formData(f); if(!d.old && E.roles()[d.name.trim()]) throw new Error('There is already a role called '+d.name.trim()); E.saveRole(d.old||d.name, UI.permsFromForm(f), d.desc); UI.closeModal(); UI.toast('Saved','ok'); UI.render(true); };
A['role-reset']=el=>{ E.resetRole(el.dataset.role); UI.closeModal(); UI.toast('Back to the standard list','ok'); UI.render(true); };
A['role-del']=el=>{ E.deleteRole(el.dataset.role); UI.closeModal(); UI.toast('Removed','ok'); UI.render(true); };
V.config=function(){
  const c=E.cfg(); const key=UI.aiKey();
  const num=(k,l,h,step)=>`<label class="f">${l}<input type="number" step="${step||1}" name="${k}" value="${c[k]}">${h?`<span class="hint">${h}</span>`:''}</label>`;
  return `<div class="page narrow"><div class="ph"><div><h1>Configuration</h1></div></div>
  <form class="card" data-submit="cfg-save"><div class="card-h"><h2>Orders</h2></div><div class="form-grid">
   <label class="tick wide"><input type="checkbox" name="staffAutoConfirm" ${c.staffAutoConfirm?'checked':''}>Staff orders confirm straight away</label>
   <label class="tick wide"><input type="checkbox" name="portalApproval" ${c.portalApproval?'checked':''}>Portal orders need approval</label>
   <label class="f">Credit limit check<select name="creditCheck"><option value="warn" ${c.creditCheck==='warn'?'selected':''}>Warn only</option><option value="block" ${c.creditCheck==='block'?'selected':''}>Hold for owner approval</option></select></label>
   ${num('reservationHours','Flag reservations older than (hours)')}</div>
   <div class="card-h"><h2>Inventory intelligence</h2></div><div class="form-grid">
   ${num('reviewDays','Review period (days)')}${num('fastPct','Fast: sold on at least (% of days)')}${num('mediumPct','Medium: sold on at least (% of days)')}${num('safetyDays','Safety stock (days of demand)')}${num('reviewCycleDays','Buying cycle (days)','Added to suggested quantities')}${num('excessDays','Excess when cover is over (days)')}${num('risingFactor','Rising demand factor','Recent vs previous period',0.1)}${num('minHistoryDays','Minimum history (days)','Newer items are marked as new')}</div>
   <div class="card-h"><h2>Handwritten orders</h2></div><div class="form-grid">
   ${num('confHigh','High confidence from','Matched without review',0.01)}${num('confLow','Low confidence below','Must be checked',0.01)}
   <label class="tick wide"><input type="checkbox" name="learnOn" ${c.learnOn!==false?'checked':''}>Learn from fixes made in review</label>
   ${num('learnAuto','Fixes before writing links itself','Same writing, same product')}${num('learnSimilar','Similar writing counts from (%)','100 means exact match only')}</div>
   <button class="btn primary" type="submit">Save settings</button></form>
  <div class="card"><div class="card-h"><h2>${UI.icon('sparkles')} Claude API key</h2></div>
   <p class="small">With a key, uploaded photos are read by Claude (${esc(c.aiModel)}). The key is kept only in this browser's storage and sent only to Anthropic's API. Use a key with a spending limit, because anyone using this browser can use it.</p>
   <div class="toolbar"><input type="password" id="ai-key" placeholder="${key?'Key saved: ••••'+esc(key.slice(-4)):'sk-ant-…'}" autocomplete="off"><button class="btn primary" data-act="key-save">Save key</button>${key?'<button class="btn danger-ghost" data-act="key-clear">Remove key</button>':''}</div></div>
  ${E.isLive() ? (UI.liveDataCard ? UI.liveDataCard() : '') : `<div class="card"><div class="card-h"><h2>Demo data</h2></div><p class="small">All data is made up and stored in this browser. Refreshing rebuilds 120 days of history up to today.</p><button class="btn danger-ghost" data-act="reset-data">Refresh demo data</button></div>`}</div>`;
};
A['cfg-save']=f=>{ const d=UI.formData(f); const c=E.cfg(); const patch={};
  ['reviewDays','fastPct','mediumPct','safetyDays','reviewCycleDays','excessDays','risingFactor','minHistoryDays','confHigh','confLow','reservationHours','learnAuto','learnSimilar'].forEach(k=>{ const v=+d[k]; if(!isNaN(v)&&v!==c[k]) patch[k]=v; });
  ['staffAutoConfirm','portalApproval','learnOn'].forEach(k=>{ const v=!!d[k]; if(v!==c[k]) patch[k]=v; });
  if(d.creditCheck!==c.creditCheck) patch.creditCheck=d.creditCheck;
  const m=Object.assign({},c,patch); if(m.mediumPct>=m.fastPct) throw new Error('Medium threshold must be below fast'); if(m.confLow>=m.confHigh) throw new Error('Low confidence must be below high');
  if(!(Number.isInteger(m.learnAuto)&&m.learnAuto>=1&&m.learnAuto<=20)) throw new Error('Fixes before writing links itself must be a whole number from 1 to 20');
  if(!(m.learnSimilar>=50&&m.learnSimilar<=100)) throw new Error('Similar writing must be between 50% and 100%');
  if(Object.keys(patch).length) E.setCfg(patch); UI.toast(Object.keys(patch).length?'Settings saved':'Nothing changed','ok'); UI.rerender(); };
A['key-save']=()=>{ const v=document.getElementById('ai-key').value.trim(); if(!v) throw new Error('Paste a key first'); localStorage.setItem('loopshift-ai-key',v); E.log('Saved Claude API key','Stored in this browser'); UI.toast('Key saved in this browser','ok'); UI.rerender(); };
A['key-clear']=()=>{ localStorage.removeItem('loopshift-ai-key'); E.log('Removed Claude API key',''); UI.toast('Key removed'); UI.rerender(); };
/* ---------- handwriting learning ---------- */
V.learning=function(){
  const cfg=E.cfg(); const all=E.learnList(); const S=UI.state.lr; const q=S.q.toLowerCase();
  const status=e=>!E.product(e.sku)||!E.product(e.sku).active?'paused':E.isAuto(e)?'auto':(e.count-2*e.rejects)>0?'learning':'rejected';
  const list=all.filter(e=>(!S.f||status(e)===S.f) && (!q||(e.key+' '+e.examples.join(' ')+' '+e.sku+' '+((E.product(e.sku)||{}).name||'')).toLowerCase().includes(q)));
  const nAuto=all.filter(e=>status(e)==='auto').length, used=all.reduce((t,e)=>t+e.uses,0);
  const st_=e=>{ const k=status(e); const need=E.learnAutoAt()-(e.count-2*e.rejects);
    return k==='auto'?`<span class="chip learn">${UI.icon('sparkles')}${e.kind==='replace'?'Swaps when out of stock':'Links itself'}</span>`:k==='learning'?`<span class="chip muted">Learning · ${need} more fix${need>1?'es':''}</span>`:k==='paused'?'<span class="chip warn">Product inactive</span>':'<span class="chip bad">Overruled</span>'; };
  const canEdit=E.can('orders_review');
  return `<div class="page"><div class="ph"><div><h1>Handwriting learning</h1><p class="sub">Writing that reviewers fixed, and the product it now points to</p></div></div>
   ${cfg.learnOn===false?`<div class="note warn">${UI.icon('alert')}<span>Learning is switched off, so nothing here is used. ${E.can('config')?'<a href="#config">Turn it on in Configuration</a>.':''}</span></div>`:''}
   <div class="kpis">${UI.kpi('Learned writings', all.length)}${UI.kpi('Link themselves', nAuto, 'after '+E.learnAutoAt()+' matching fix'+(E.learnAutoAt()>1?'es':''))}${UI.kpi('Lines linked automatically', used)}</div>
   <div class="card"><p class="small">When someone changes a line in review, the written text is remembered against the product they chose. Writing that is the same, or at least ${cfg.learnSimilar}% similar, is then linked to that product before review once it has been fixed the same way ${E.learnAutoAt()} time${E.learnAutoAt()>1?'s':''}. If a reviewer later changes a learned link, it counts against it. Mark a change as a replacement and the engine learns the usual substitute instead: after the same number of swaps, it sends that product whenever the written one is short of stock.</p></div>
   <div class="toolbar"><input type="search" placeholder="Search writing or product" value="${esc(S.q)}" data-on="lr-q" id="lr-q"><select data-on="lr-f" aria-label="Status"><option value="">All</option><option value="auto" ${S.f==='auto'?'selected':''}>Links itself</option><option value="learning" ${S.f==='learning'?'selected':''}>Still learning</option><option value="rejected" ${S.f==='rejected'?'selected':''}>Overruled</option><option value="paused" ${S.f==='paused'?'selected':''}>Product inactive</option></select></div>
   <div class="card"><div class="tw"><table class="t"><thead><tr><th>Written as</th><th>Links to</th><th>Type</th><th class="r">Fixes</th><th>Status</th><th>Last fixed</th>${canEdit?'<th></th>':''}</tr></thead><tbody>${list.map(e=>{ const p=E.product(e.sku)||{name:e.sku}; const f=e.from&&E.product(e.from);
     return `<tr><td><span class="hand">${esc(e.examples[0]||e.key)}</span>${e.examples.length>1?`<div class="muted small">also ${e.examples.slice(1,3).map(esc).join(', ')}</div>`:''}</td><td><a href="#product-${e.sku}">${esc(p.name)}</a><div class="muted small mono">${e.sku}</div></td><td>${e.kind==='replace'?`Sent instead of ${f?`<a href="#product-${e.from}">${esc(f.name)}</a>`:'the written item'}`:'Misread'}</td><td class="r num">${e.count}${e.rejects?`<div class="muted small">${e.rejects} against</div>`:''}</td><td>${st_(e)}</td><td>${UI.dt(e.last)}</td>${canEdit?`<td class="r nowrap">${status(e)==='learning'?`<button class="btn sm" data-act="learn-ok" data-id="${e.id}">Link now</button> `:''}<button class="btn sm danger-ghost" data-act="learn-del" data-id="${e.id}">Forget</button></td>`:''}</tr>`; }).join('')||`<tr><td colspan="7" class="muted">${all.length?'Nothing matches.':'Nothing learned yet. Change a line while reviewing a handwritten order and it shows here.'}</td></tr>`}</tbody></table></div></div></div>`;
};
ON['lr-q']=el=>{ UI.state.lr.q=el.value; UI.rerender(); };
ON['lr-f']=el=>{ UI.state.lr.f=el.value; UI.rerender(); };
A['learn-del']=el=>{ E.learnRemove(el.dataset.id); UI.toast('Forgotten. That writing goes back to normal matching'); UI.rerender(true); };
A['learn-ok']=el=>{ E.learnPromote(el.dataset.id); UI.toast('This writing now links itself','ok'); UI.rerender(true); };
V.audit=function(){
  const q=UI.state.au.q.toLowerCase(); const list=E.audit().filter(a=>!q||(a.action+' '+a.detail+' '+a.who).toLowerCase().includes(q));
  return `<div class="page"><div class="ph"><div><h1>Audit log</h1><p class="sub">Every change made in this browser, newest first</p></div></div><div class="toolbar"><input type="search" placeholder="Search" value="${esc(UI.state.au.q)}" data-on="au-q" id="au-q"></div>
  <div class="card"><div class="tw"><table class="t compact"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead><tbody>${list.map(a=>`<tr><td>${UI.dt(a.ts)}</td><td>${esc(a.who)}</td><td>${esc(a.action)}</td><td>${/^ORD-/.test(a.ref)?`<a href="#order-${a.ref}">${esc(a.detail)}</a>`:esc(a.detail)}</td></tr>`).join('')||'<tr><td colspan="4" class="muted">Nothing yet. Create an order, adjust stock or change a price and it shows here.</td></tr>'}</tbody></table></div></div></div>`;
};
ON['au-q']=el=>{ UI.state.au.q=el.value; UI.rerender(); };
})();
