/* LoopShift B2B Commerce MVP: dashboard, orders, cart, handwritten upload, customer portal */
(function(){
'use strict';
const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V, A=UI.A, ON=UI.on, esc=UI.esc;
const DAY=864e5;
const part=(id,html)=>{ const el=document.getElementById(id); if(el) el.innerHTML=html; };

/* =================== DASHBOARD =================== */
V.dashboard = function(){
  const t0=E.today0(); const orders=E.orders(); const cfg=E.cfg();
  const today=orders.filter(o=>o.ts>=t0);
  const counted=o=>!['Draft','Pending approval','Cancelled'].includes(o.st);
  const salesToday=today.filter(counted).reduce((s,o)=>s+E.orderTotals(o).taxable,0);
  const yest=orders.filter(o=>o.ts>=t0-DAY&&o.ts<t0&&counted(o)).reduce((s,o)=>s+E.orderTotals(o).taxable,0);
  const by=s=>orders.filter(o=>o.st===s);
  const review=orders.filter(o=>o.st==='Draft'&&o.ch==='handwritten'), pend=by('Pending approval');
  const wh={Confirmed:by('Confirmed').length,Picking:by('Picking').length,Picked:by('Picked').length,Packed:by('Packed').length};
  const dispToday=orders.filter(o=>o.disp&&o.disp.ts>=t0 || (o.st==='Dispatched'&&o.ts>=t0)).length;
  const I=E.intelAll();
  const alerts=I.rows.filter(r=>r.actions.some(a=>a.k==='Raise replenishment alert'));
  const repl=I.rows.filter(r=>r.actions.some(a=>a.k==='Replenish'));
  const dead=I.rows.filter(r=>r.cls==='Non-moving'&&r.P>0&&!r.insufficient);
  const deadVal=dead.reduce((s,r)=>s+r.value,0);
  const live=orders.filter(o=>E.LIVE.has(o.st));
  const oldRes=live.filter(o=>E.reservationAgeH(o)>cfg.reservationHours);
  const shortOrders=live.filter(o=>o.lines.some(l=>l.short));
  const overCredit=E.customers().filter(c=>c.credit&&c.outstanding>c.credit);
  const s14=E.salesByDay(14).map(d=>({v:d.v,l:new Date(d.d0).getDate(),t:UI.date(d.d0),hl:d.d0===t0}));
  const hw=orders.filter(o=>o.ch==='handwritten'&&o.ai&&o.ts>=t0-30*DAY); const hwL=hw.reduce((s,o)=>s+o.ai.lines,0), hwA=hw.reduce((s,o)=>s+o.ai.auto,0);
  const ch30={staff:0,handwritten:0,portal:0}; orders.filter(o=>o.ts>=t0-30*DAY&&counted(o)).forEach(o=>ch30[o.ch]=(ch30[o.ch]||0)+1);
  const chT=Object.values(ch30).reduce((a,b)=>a+b,0)||1;
  const pipe=['Pending approval','Confirmed','Picking','Picked','Packed','Dispatched'];
  const pipeHref={'Pending approval':'review','Confirmed':'picking','Picking':'verification','Picked':'packing','Packed':'dispatch','Dispatched':'dispatch'};
  const attention=[];
  review.length&&attention.push(['upload',`${review.length} handwritten order${review.length>1?'s':''} waiting for review`,'review','warn']);
  pend.length&&attention.push(['customers',`${pend.length} portal order${pend.length>1?'s':''} waiting for approval`,'review','warn']);
  alerts.length&&attention.push(['alert',`${alerts.length} product${alerts.length>1?'s are':' is'} below safety stock`,'replenishment','bad']);
  shortOrders.length&&attention.push(['package',`${shortOrders.length} live order${shortOrders.length>1?'s have':' has'} lines short of stock`,'reservations','bad']);
  oldRes.length&&attention.push(['lock',`${oldRes.length} reservation${oldRes.length>1?'s are':' is'} older than ${cfg.reservationHours} hours`,'reservations','warn']);
  overCredit.length&&attention.push(['customers',`${overCredit.length} customer${overCredit.length>1?'s are':' is'} over their credit limit`,'report-customers','warn']);
  { const od=E.receivables?E.receivables().filter(r=>r&&r.overdue>0):[]; od.length&&attention.push(['wallet',`${od.length} customer${od.length>1?'s have':' has'} overdue invoices, ${UI.money(od.reduce((t,r)=>t+r.overdue,0))} in all`,'receivables','warn']); }
  { const ex=E.expiring?E.expiring().rows:[]; const bad=ex.filter(b=>b.status==='expired').length, near=ex.filter(b=>b.status==='near').length; (bad||near)&&attention.push(['alert',`${bad?bad+' batch'+(bad>1?'es':'')+' expired':''}${bad&&near?', ':''}${near?near+' batch'+(near>1?'es':'')+' close to expiry':''}`,'expiry',bad?'bad':'warn']); }
  const fastTop=I.rows.filter(r=>r.add>0).sort((a,b)=>b.add*E.product(b.sku).price-a.add*E.product(a.sku).price).slice(0,6);
  const u=E.user(); const hr=new Date().getHours();
  return `<div class="page">
  <div class="ph"><div><h1>${hr<12?'Good morning':hr<17?'Good afternoon':'Good evening'}, ${esc(u.name.split(' ')[0])}</h1><p class="sub">${new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})} · ${esc(cfg.company)}</p></div>
   <div class="ph-a"><a class="btn" href="#upload">${UI.icon('upload')}Upload handwritten order</a><a class="btn primary" href="#order-new">${UI.icon('plus')}Create order</a></div></div>
  <div class="kpis">
   ${UI.kpi("Today's sales", UI.money(salesToday), `${today.filter(counted).length} orders · yesterday ${UI.money(yest)}`, 'report-sales')}
   ${UI.kpi('Waiting for review', review.length+pend.length, `${review.length} handwritten · ${pend.length} portal`, 'review', review.length+pend.length?'warn':'')}
   ${UI.kpi('In the warehouse', wh.Confirmed+wh.Picking+wh.Picked+wh.Packed, `${wh.Confirmed} to pick · ${wh.Picking} picking · ${wh.Packed} packed`, 'picking')}
   ${UI.kpi('Dispatched today', dispToday, 'Out for delivery', 'dispatch')}
   ${UI.kpi('Stock alerts', alerts.length+repl.length, `${alerts.length} below safety · ${repl.length} at reorder point`, 'replenishment', alerts.length?'bad':'')}
   ${UI.kpi('Non-moving stock', UI.money(deadVal), `${dead.length} SKUs with no sales in ${cfg.reviewDays} days`, 'classification')}
  </div>
  <div class="card"><div class="card-h"><h2>Order pipeline</h2><a class="link" href="#orders">All orders</a></div>
   <div class="pipe">${pipe.map(s=>`<a class="pipe-s" href="#${pipeHref[s]}"><span class="pipe-n">${by(s).length}</span><span class="pipe-l">${esc(s)}</span></a>`).join(`<span class="pipe-arrow">${UI.icon('chev')}</span>`)}</div></div>
  <div class="grid2">
   <div class="card"><div class="card-h"><h2>Sales, last 14 days</h2><span class="muted">Taxable value of confirmed orders</span></div>${UI.bars(s14,{h:170,fmt:v=>UI.money(v),short:v=>v>=1e5?(v/1e5).toFixed(1)+'L':Math.round(v/1e3)+'k',label:'Sales by day'})}</div>
   <div class="card"><div class="card-h"><h2>Needs attention</h2></div>
    ${attention.length?`<ul class="att">${attention.map(([ic,t,h,tone])=>`<li><a href="#${h}" class="${tone}">${UI.icon(ic)}<span>${esc(t)}</span>${UI.icon('chev','end')}</a></li>`).join('')}</ul>`:'<p class="muted">Nothing needs you right now.</p>'}
   </div>
  </div>
  <div class="grid3">
   <div class="card"><div class="card-h"><h2>Order channels, 30 days</h2></div>
    ${[['staff','Staff desk'],['handwritten','Handwritten upload'],['portal','Customer portal']].map(([k,l])=>`<div class="mix"><span>${l}</span>${UI.hbar(ch30[k],chT)}<b>${Math.round(ch30[k]/chT*100)}%</b></div>`).join('')}
    <p class="muted small">All three channels use the same order, pricing and stock engine.</p></div>
   <div class="card ai-card"><div class="card-h"><h2>${UI.icon('sparkles')} Handwritten orders, 30 days</h2></div>
    <div class="big">${hwL?Math.round(hwA/hwL*100):0}%</div><p class="muted">of ${hwL.toLocaleString('en-IN')} lines from ${hw.length} notes were matched without a correction.</p>
    <a class="btn sm" href="#upload">Try a sample note</a></div>
   <div class="card"><div class="card-h"><h2>Top movers by value</h2><a class="link" href="#classification">Classes</a></div>
    <table class="t compact"><tbody>${fastTop.map(r=>{const p=E.product(r.sku);return `<tr><td>${UI.thumb(p,28)}</td><td><a href="#product-${p.sku}">${esc(p.name)}</a><div class="muted small">${UI.q(Math.round(r.add*10)/10)} a day · ${r.daysLeft==null?'':Math.round(r.daysLeft)+' days left'}</div></td><td>${UI.spark(E.series(r.sku,30),70,22)}</td></tr>`}).join('')}</tbody></table></div>
  </div></div>`;
};

/* =================== ORDERS LIST =================== */
UI.stateInit.push(()=>{ UI.state.of = {st:'Open', ch:'', q:'', n:60}; }); UI.state.of = {st:'Open', ch:'', q:'', n:60};
V.orders = function(){
  return `<div class="page"><div class="ph"><div><h1>Orders</h1><p class="sub">Every channel in one list</p></div><div class="ph-a"><button class="btn" data-act="orders-csv">${UI.icon('download')}Export</button><a class="btn primary" href="#order-new">${UI.icon('plus')}Create order</a></div></div>
  <div class="toolbar">${['Open','Draft','Pending approval','Confirmed','Picking','Picked','Packed','Dispatched','Delivered','Cancelled','All'].map(s=>`<button class="tab ${UI.state.of.st===s?'on':''}" data-act="of-st" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>
  <div class="toolbar"><input type="search" placeholder="Search order number or customer" value="${esc(UI.state.of.q)}" data-on="of-q" data-live id="of-q"><select data-on="of-ch"><option value="">All channels</option>${[['staff','Staff desk'],['handwritten','Handwritten'],['portal','Portal']].map(([k,l])=>`<option value="${k}" ${UI.state.of.ch===k?'selected':''}>${l}</option>`).join('')}</select></div>
  <div id="of-list">${ordersTable()}</div></div>`;
};
function filteredOrders(){
  const f=UI.state.of; const q=f.q.trim().toLowerCase();
  return E.orders().filter(o=>{
    if(f.st==='Open'){ if(['Delivered','Cancelled'].includes(o.st)) return false; }
    else if(f.st!=='All' && o.st!==f.st) return false;
    if(f.ch && o.ch!==f.ch) return false;
    if(q){ const c=E.customer(o.cust); if(!o.id.toLowerCase().includes(q) && !(c&&c.name.toLowerCase().includes(q))) return false; }
    return true;
  }).sort((a,b)=>b.ts-a.ts);
}
function ordersTable(){
  const list=filteredOrders(); const n=UI.state.of.n;
  if(!list.length) return '<div class="empty"><p>No orders match.</p></div>';
  return `<div class="tw"><table class="t"><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Channel</th><th class="r">Lines</th><th class="r">Value</th><th>Status</th></tr></thead><tbody>
  ${list.slice(0,n).map(o=>{const c=E.customer(o.cust)||{};const T=E.orderTotals(o);return `<tr class="click" data-act="go" data-h="order-${o.id}"><td><a href="#order-${o.id}" class="mono">${o.id}</a></td><td>${UI.dt(o.ts)}</td><td>${esc(c.name)}${o.creditFlag?` <span class="chip warn" title="${esc(o.creditFlag)}">Credit</span>`:''}${o.lines.some(l=>l.short)&&E.LIVE.has(o.st)?' <span class="chip bad">Short</span>':''}</td><td>${UI.chChip(o.ch)}</td><td class="r">${o.lines.length}</td><td class="r num">${UI.money(T.total)}</td><td>${UI.stChip(o.st)}</td></tr>`}).join('')}
  </tbody></table></div>${list.length>n?`<div class="more"><button class="btn" data-act="of-more">Show more (${list.length-n} left)</button></div>`:''}`;
}
A['of-st']=el=>{ UI.state.of.st=el.dataset.v; UI.state.of.n=60; UI.rerender(); };
A['of-more']=()=>{ UI.state.of.n+=100; part('of-list', ordersTable()); };
ON['of-q']=UI.debounce(el=>{ UI.state.of.q=el.value; UI.state.of.n=60; part('of-list', ordersTable()); });
ON['of-ch']=el=>{ UI.state.of.ch=el.value; part('of-list', ordersTable()); };
A['go']=el=>UI.go(el.dataset.h);
A['orders-csv']=()=>{ UI.csv('orders', [['Order','Date','Customer','Channel','Status','Lines','Taxable','GST','Total']].concat(filteredOrders().map(o=>{const T=E.orderTotals(o);return [o.id,new Date(o.ts).toISOString(),(E.customer(o.cust)||{}).name,o.ch,o.st,o.lines.length,T.taxable.toFixed(2),T.tax.toFixed(2),T.total.toFixed(2)]}))); };

/* =================== ORDER DETAIL =================== */
const FLOW=['Confirmed','Picking','Picked','Packed','Dispatched','Delivered'];
V.order = function(id, key){
  const o=E.order(id); if(!o) return `<div class="page"><div class="empty"><h2>Order not found</h2></div></div>`;
  const portal = key==='my-order';
  if(portal && o.cust!==E.session().cust) return `<div class="page"><div class="empty"><h2>This order belongs to another account</h2></div></div>`;
  const c=E.customer(o.cust)||{}; const T=E.orderTotals(o); const role=E.session().role; const cfg=E.cfg();
  const idx=FLOW.indexOf(o.st);
  const shipCols = ['Picked','Packed','Dispatched','Delivered'].includes(o.st);
  const hasAi = o.lines.some(l=>l.conf!=null);
  let actions='';
  if(!portal){
    const desk = role==='Owner'||role==='Sales desk', wh = role==='Owner'||role==='Warehouse';
    if(o.st==='Draft' && desk) actions+=`<a class="btn" href="#order-edit-${o.id}">${UI.icon('edit')}Review and edit</a><button class="btn primary" data-act="ord-confirm" data-id="${o.id}">${UI.icon('check')}Confirm order</button>`;
    if(o.st==='Pending approval' && desk) actions+=`<a class="btn" href="#order-edit-${o.id}">${UI.icon('edit')}Edit</a><button class="btn primary" data-act="ord-confirm" data-id="${o.id}">${UI.icon('check')}Approve order</button>`;
    if(o.st==='Confirmed' && wh) actions+=`<button class="btn primary" data-act="pick-start" data-id="${o.id}">${UI.icon('warehouse')}Start picking</button>`;
    if(o.st==='Picking' && wh) actions+=`<a class="btn primary" href="#pick-${o.id}">${UI.icon('warehouse')}Open picking sheet</a>`;
    if(o.st==='Picked' && wh) actions+=`<button class="btn primary" data-act="pack-open" data-id="${o.id}">${UI.icon('package')}Record packing</button>`;
    if(o.st==='Packed' && wh) actions+=`<button class="btn primary" data-act="disp-open" data-id="${o.id}">${UI.icon('truck')}Dispatch</button>`;
    if(o.st==='Dispatched' && (desk||wh)) actions+=`<button class="btn primary" data-act="ord-deliver" data-id="${o.id}">${UI.icon('check')}Mark delivered</button>`;
    if(['Confirmed','Picking','Picked'].includes(o.st)||['Draft','Pending approval'].includes(o.st)) if(desk) actions+=`<button class="btn danger-ghost" data-act="ord-cancel" data-id="${o.id}">${o.st==='Pending approval'?'Reject':'Cancel order'}</button>`;
    if(['Confirmed','Picking'].includes(o.st)) actions+=`<a class="btn" href="#pick-${o.id}">${UI.icon('print')}Picking sheet</a>`;
  }
  return `<div class="page">
  <div class="ph"><div><a class="crumb" href="#${portal?'my-orders':'orders'}">${UI.icon('back')}${portal?'My orders':'Orders'}</a><h1>${o.id} ${UI.stChip(o.st)}</h1>
   <p class="sub">${portal?'':`<a href="#customer-${c.id}">${esc(c.name)}</a> · `}${UI.chChip(o.ch)} · ${UI.dt(o.ts)}${o.by?' · by '+esc(o.by):''}</p></div><div class="ph-a">${actions}</div></div>
  ${o.st!=='Cancelled'&&o.st!=='Draft'&&o.st!=='Pending approval'?`<div class="steps">${FLOW.map((s,i)=>`<div class="step ${i<idx?'done':i===idx?'cur':''}"><span class="dot">${i<idx?UI.icon('check'):i+1}</span><span>${s}</span></div>`).join('')}</div>`:''}
  ${o.creditFlag&&!portal?`<div class="note warn">${UI.icon('alert')}<span>${esc(o.creditFlag)} (limit ${UI.money(c.credit)}, outstanding ${UI.money(c.outstanding)}).</span></div>`:''}
  ${o.lines.some(l=>l.short)&&E.LIVE.has(o.st)?`<div class="note bad">${UI.icon('alert')}<span>Some lines could not be fully reserved. They are marked short on the picking sheet.</span></div>`:''}
  ${o.st==='Pending approval'&&portal?`<div class="note info">${UI.icon('lock')}<span>The team will check and confirm this order.</span></div>`:''}
  <div class="grid-od">
  <div class="card"><div class="card-h"><h2>Items</h2><span class="muted">${T.lines} lines · ${UI.q(T.qty)} units</span></div>
   <div class="tw"><table class="t"><thead><tr><th></th><th>Product</th>${hasAi?'<th>Written as</th>':''}<th class="r">Qty</th>${E.LIVE.has(o.st)&&!portal?'<th class="r">Reserved</th>':''}${shipCols?'<th class="r">Shipped</th>':''}<th class="r">List</th><th class="r">Price</th><th class="r">Discount</th><th class="r">GST</th><th class="r">Amount</th></tr></thead><tbody>
   ${o.lines.map(l=>{const p=E.product(l.sku)||{name:l.sku};const q=E.shipQty(o,l);return `<tr class="${l.short&&E.LIVE.has(o.st)?'row-bad':''}"><td>${UI.thumb(p,34)}</td><td>${portal?esc(p.name):`<a href="#product-${l.sku}">${esc(p.name)}</a>`}<div class="muted small"><span class="sku">${l.sku}</span> · ${esc(p.sellUnit||'')}${!portal&&l.src?' · '+esc(l.src):''}</div></td>
     ${hasAi?`<td>${l.raw?`<span class="hand">${esc(l.raw)}</span>`:''}${l.conf!=null?'<br>'+UI.confChip(l.conf):''}</td>`:''}
     <td class="r num">${UI.q(l.q)}</td>${E.LIVE.has(o.st)&&!portal?`<td class="r num">${UI.q(E.resOf(o,l))}${l.short?` <span class="chip bad">−${UI.q(l.short)}</span>`:''}</td>`:''}${shipCols?`<td class="r num ${l.ship!=null&&l.ship<l.q?'bad-t':''}">${UI.q(q)}</td>`:''}
     <td class="r num muted">${p.price!=null?UI.m2(p.price):'—'}</td><td class="r num">${UI.m2(l.price)}</td><td class="r">${discChip(p.price,l.price)}</td><td class="r">${l.gst}%</td><td class="r num">${UI.m2(q*l.price)}</td></tr>`}).join('')}
   </tbody></table></div>
   ${discSummary(o)}
   <div class="totals"><div><span>Taxable value</span><b>${UI.m2(T.taxable)}</b></div>${E.placeOfSupply&&E.placeOfSupply(o).inter?`<div><span>IGST</span><b>${UI.m2(T.cgst+T.sgst)}</b></div>`:`<div><span>CGST</span><b>${UI.m2(T.cgst)}</b></div><div><span>SGST</span><b>${UI.m2(T.sgst)}</b></div>`}<div class="grand"><span>Total</span><b>${UI.m2(T.total)}</b></div></div>
   ${o.note?`<p class="muted"><b>Note:</b> ${esc(o.note)}</p>`:''}
  </div>
  <div class="side">
   ${o.image?`<div class="card"><div class="card-h"><h2>Original note</h2></div><img class="note-img" src="${o.image}" alt="Uploaded handwritten order"></div>`:''}
   ${o.ai?`<div class="card ai-card"><div class="card-h"><h2>${UI.icon('sparkles')} Reading</h2></div><p>${o.ai.auto} of ${o.ai.lines} lines matched without changes${o.ai.learned?`, ${o.ai.learned} of them linked from earlier fixes`:''}${o.ai.corrected?`, ${o.ai.corrected} corrected`:''}.</p>${o.ai.mode?`<p class="muted small">${o.ai.mode==='claude'?'Read by Claude ('+esc(o.ai.model||'')+')':o.ai.mode==='demo'?'Sample reading (no API key)':'Typed text matched in the browser'}</p>`:''}</div>`:''}
   ${!portal?`<div class="card"><div class="card-h"><h2>Customer</h2></div><p><b>${esc(c.name)}</b><br><span class="muted">${esc(c.contact||'')} ${c.phone?'· '+esc(c.phone):''}</span></p><p class="small">${esc(c.ship==='Same as billing'?c.bill:c.ship)}</p>${c.gstin?`<p class="small muted">GSTIN ${esc(c.gstin)}</p>`:''}${UI.creditBox?UI.creditBox(c.id, !['Dispatched','Delivered','Cancelled'].includes(o.st)?T.total:0):c.credit?`<div class="small">Credit used ${UI.money(c.outstanding)} of ${UI.money(c.credit)}</div>${UI.hbar(c.outstanding,c.credit,c.outstanding>c.credit?'bad':'')}`:''}</div>`:''}
   ${o.pack?`<div class="card"><div class="card-h"><h2>Packing record</h2></div><p class="small">${esc(o.pack.pkgs)} · packed by ${esc(o.pack.by)} · ${UI.dt(o.pack.ts)}${o.pack.note?'<br>'+esc(o.pack.note):''}</p></div>`:''}
   ${o.disp?`<div class="card"><div class="card-h"><h2>Dispatch</h2></div><p class="small">${esc(o.disp.vehicle)} ${o.disp.driver?'· '+esc(o.disp.driver):''} · ${UI.dt(o.disp.ts)}${o.disp.invoice?'<br>Invoice '+esc(o.disp.invoice):''}</p></div>`:''}
   ${(o.hist||[]).length?`<div class="card"><div class="card-h"><h2>History</h2></div><ul class="hist">${o.hist.slice().reverse().map(h=>`<li><span>${esc(h.msg)}</span><span class="muted small">${UI.dt(h.ts)} · ${esc(h.who)}</span></li>`).join('')}</ul></div>`:''}
  </div></div></div>`;
};
function discChip(list,price){
  if(!(list>0)) return '';
  const d=Math.round((list-price)/list*1000)/10;
  if(Math.abs(d)<0.05) return '<span class="muted small">None</span>';
  return d>0?`<span class="chip disc">−${d}%</span>`:`<span class="chip warn">+${Math.abs(d)}%</span>`;
}
function discSummary(o){
  let listV=0,v=0; (o.lines||[]).forEach(l=>{ const p=E.product(l.sku); const q=E.shipQty(o,l); if(p){ listV+=q*p.price; v+=q*l.price; } });
  const diff=listV-v; if(!(listV>0)||Math.abs(diff)<0.005) return '';
  const pct=Math.round(Math.abs(diff)/listV*1000)/10;
  return `<div class="disc-sum ${diff>0?'':'up'}">${UI.icon('tag')}<span>${diff>0?`Discount given to this customer: <b>${UI.m2(diff)}</b> (${pct}%) below list prices of ${UI.m2(listV)}`:`Charged <b>${UI.m2(-diff)}</b> (${pct}%) above list prices of ${UI.m2(listV)}`}, before GST.${o.pricesSaved?` ${o.pricesSaved} changed price${o.pricesSaved>1?'s were':' was'} saved to this customer's pricing.`:''}</span></div>`;
}
A['ord-confirm']=el=>{ const shorts=E.confirm(el.dataset.id); UI.toast(shorts&&shorts.length?'Confirmed. '+shorts.length+' line(s) short of stock':'Order confirmed and stock reserved', shorts&&shorts.length?'warn':'ok'); UI.rerender(); };
A['ord-deliver']=el=>{ E.deliver(el.dataset.id); UI.toast('Marked delivered','ok'); UI.rerender(); };
A['ord-cancel']=el=>{ const o=E.order(el.dataset.id); UI.modal(o.st==='Pending approval'?'Reject '+o.id:'Cancel '+o.id, `<label class="f">Reason<input name="reason" id="cancel-reason" placeholder="For example: customer changed the order"></label><p class="muted small">${E.LIVE.has(o.st)?'Reserved stock goes back to available.':''}</p>`, `<button class="btn" data-act="close-modal">Keep order</button><button class="btn danger" data-act="ord-cancel-go" data-id="${o.id}">${o.st==='Pending approval'?'Reject order':'Cancel order'}</button>`); };
A['ord-cancel-go']=el=>{ E.cancel(el.dataset.id, document.getElementById('cancel-reason').value); UI.closeModal(); UI.toast('Order cancelled'); UI.rerender(); };

/* =================== CREATE / EDIT ORDER (staff desk) =================== */
function edState(key){
  const s=UI.state.ed;
  if(s && s.key===key) return s;
  if(key==='new') return UI.state.ed={key, cust:'', lines:[], note:'', q:'', cat:''};
  const o=E.order(key);
  return UI.state.ed={key, cust:o.cust, lines:o.lines.map(l=>({sku:l.sku,q:l.q,raw:l.raw,conf:l.conf,priceOverride:l.src==='Manual price'?l.price:null})), note:o.note||'', q:'', cat:''};
}
V.orderEdit = function(param, key){
  const k = key==='order-new' ? 'new' : param;
  if(k!=='new'){ const o=E.order(k); if(!o) return '<div class="page"><div class="empty"><h2>Order not found</h2></div></div>'; if(!['Draft','Pending approval'].includes(o.st)) return `<div class="page"><div class="empty"><h2>${o.id} is ${esc(o.st)}</h2><p>Only draft or pending orders can be edited.</p><a class="btn" href="#order-${o.id}">Open order</a></div></div>`; }
  const s=edState(k);
  UI.after=()=>{ if(!s.cust) UI.refocus('#ed-cust-q'); };
  return `<div class="page"><div class="ph"><div><a class="crumb" href="#${k==='new'?'orders':'order-'+k}">${UI.icon('back')}${k==='new'?'Orders':k}</a><h1>${k==='new'?'Create order':'Edit '+k}</h1><p class="sub">Staff desk · prices come from the customer's price list</p></div></div>
  <div class="grid-ed">
   <div>
    <div class="card"><div class="card-h"><h2>Customer</h2></div><div id="ed-cust">${edCust(s)}</div></div>
    <div class="card"><div class="card-h"><h2>Add products</h2></div>
     <div class="toolbar"><input type="search" id="ed-q" placeholder="Search in English or Hindi, for example: basmati 25kg or हल्दी" value="${esc(s.q)}" data-on="ed-q" data-live><select data-on="ed-cat"><option value="">All categories</option>${E.cats().map(c=>`<option value="${c.id}" ${s.cat===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></div>
     <div id="ed-res">${edResults(s)}</div></div>
   </div>
   <div class="card sticky"><div class="card-h"><h2>Order</h2></div><div id="ed-cart">${edCart(s)}</div></div>
  </div></div>`;
};
function edCust(s){
  if(s.cust){ const c=E.customer(s.cust); return `<div class="cust-pick"><div><b>${esc(c.name)}</b><div class="muted small">${esc(c.cat)} · ${esc(c.area)}${UI.creditLine?' · '+UI.creditLine(c):c.credit?` · credit ${UI.money(c.outstanding)} of ${UI.money(c.credit)} used`:''}</div></div>${s.key==='new'?'<button class="btn sm" data-act="ed-cust-clear">Change</button>':''}</div>`; }
  return `<input type="search" id="ed-cust-q" placeholder="Search customer name or area" data-on="ed-cust-q" data-live><div id="ed-cust-res" class="pick-list">${custResults('')}</div>`;
}
function custResults(q){
  q=q.toLowerCase();
  const list=E.customers().filter(c=>c.active&&(!q||c.name.toLowerCase().includes(q)||c.area.toLowerCase().includes(q)||c.id.toLowerCase()===q)).slice(0,8);
  return list.map(c=>`<button class="pick-i" data-act="ed-cust" data-id="${c.id}"><b>${esc(c.name)}</b><span class="muted small">${esc(c.cat)} · ${esc(c.area)}</span></button>`).join('')||'<p class="muted">No customer found</p>';
}
ON['ed-cust-q']=UI.debounce(el=>part('ed-cust-res', custResults(el.value)),120);
A['ed-cust']=el=>{ UI.state.ed.cust=el.dataset.id; part('ed-cust', edCust(UI.state.ed)); part('ed-res', edResults(UI.state.ed)); part('ed-cart', edCart(UI.state.ed)); UI.refocus('#ed-q'); };
A['ed-cust-clear']=()=>{ UI.state.ed.cust=''; part('ed-cust', edCust(UI.state.ed)); part('ed-res', edResults(UI.state.ed)); part('ed-cart', edCart(UI.state.ed)); UI.refocus('#ed-cust-q'); };
function edResults(s){
  const list=UI.searchProducts(s.q,{cat:s.cat}).slice(0,24);
  return `<div class="prod-list">${list.map(p=>{ const b=E.bal(p.sku); const pr=s.cust?E.priceFor(s.cust,p.sku):{price:p.price,source:'List price'}; const inCart=s.lines.find(l=>l.sku===p.sku);
    return `<div class="prod-row">${UI.thumb(p,40)}<div class="pr-main"><b>${esc(p.name)}</b> <span class="hi">${esc(p.hi)}</span><div class="muted small"><span class="sku">${p.sku}</span> · ${esc(p.sellUnit)} · <span class="${b.A<=0?'bad-t':''}">${UI.q(b.A)} available</span></div></div>
      <div class="pr-price"><b>${UI.m2(pr.price)}</b><div class="muted small">${esc(pr.source)}</div></div>
      <button class="btn sm ${inCart?'':'primary'}" data-act="ed-add" data-sku="${p.sku}">${inCart?UI.q(inCart.q)+' added · +1':UI.icon('plus')+'Add'}</button></div>`; }).join('')||'<p class="muted">No products match.</p>'}</div>`;
}
ON['ed-q']=UI.debounce(el=>{ UI.state.ed.q=el.value; part('ed-res', edResults(UI.state.ed)); },150);
ON['ed-cat']=el=>{ UI.state.ed.cat=el.value; part('ed-res', edResults(UI.state.ed)); };
A['ed-add']=el=>{ const s=UI.state.ed; const l=s.lines.find(x=>x.sku===el.dataset.sku); if(l) l.q+=1; else s.lines.push({sku:el.dataset.sku,q:1}); part('ed-res', edResults(s)); part('ed-cart', edCart(s)); };
function edCart(s){
  if(!s.lines.length) return '<p class="muted">No products yet. Search and add them on the left.</p>';
  let taxable=0,tax=0; const warn=[];
  const rows=s.lines.map((l,i)=>{ const p=E.product(l.sku); const pr=s.cust?E.priceFor(s.cust,l.sku):{price:p.price,source:'List price'}; const price=l.priceOverride!=null&&l.priceOverride!==''?+l.priceOverride:pr.price; const b=E.bal(l.sku);
    taxable+=price*l.q; tax+=price*l.q*p.gst/100; const short=l.q>b.A; if(short) warn.push(p.name);
    return `<div class="cart-l ${short?'row-warn':''}">${UI.thumb(p,32)}<div class="cl-main"><b>${esc(p.name)}</b><div class="muted small">${UI.m2(price)} · ${esc(l.priceOverride!=null&&l.priceOverride!==''?'Manual price':pr.source)}${short?` · <span class="warn-t">only ${UI.q(Math.max(0,b.A))} available</span>`:''}${l.raw?` · written "${esc(l.raw)}"`:''}</div></div>
     <div class="stepper"><button data-act="ed-q-dec" data-i="${i}" aria-label="Less">${UI.icon('minus')}</button><input type="number" min="0" step="any" value="${l.q}" data-on="ed-qty" data-i="${i}" aria-label="Quantity"><button data-act="ed-q-inc" data-i="${i}" aria-label="More">${UI.icon('plus')}</button></div>
     <button class="icon-btn" data-act="ed-price" data-i="${i}" title="Change price">${UI.icon('edit')}</button><button class="icon-btn" data-act="ed-del" data-i="${i}" aria-label="Remove">${UI.icon('x')}</button></div>`; }).join('');
  const total=taxable+tax; const cc=s.cust?E.creditCheck(s.cust,total):{ok:true};
  const editing=s.key!=='new'; const o=editing?E.order(s.key):null;
  return `${rows}<label class="f">Note for the warehouse<input value="${esc(s.note)}" data-on="ed-note" placeholder="Optional"></label>
   <div class="totals"><div><span>Taxable value</span><b>${UI.m2(taxable)}</b></div><div><span>GST (CGST + SGST)</span><b>${UI.m2(tax)}</b></div><div class="grand"><span>Total</span><b>${UI.m2(total)}</b></div></div>
   ${warn.length?`<div class="note warn">${UI.icon('alert')}<span>${warn.length} line${warn.length>1?'s':''} above available stock. The order will reserve what is available and mark the rest short.</span></div>`:''}
   ${!cc.ok?`<div class="note warn">${UI.icon('alert')}<span>This takes the customer ${UI.money(cc.over)} over their credit limit.${E.cfg().creditCheck==='block'?' The owner must approve it.':''}</span></div>`:''}
   ${!s.cust?'<p class="muted small">Choose a customer to see their prices.</p>':''}
   <div class="btn-row"><button class="btn" data-act="ed-save" data-v="draft" ${s.cust?'':'disabled'}>${editing?'Save changes':'Save as draft'}</button><button class="btn primary" data-act="ed-save" data-v="confirm" ${s.cust?'':'disabled'}>${UI.icon('check')}${editing&&o.st==='Pending approval'?'Save and approve':'Confirm order'}</button></div>`;
}
A['ed-q-inc']=el=>{ const l=UI.state.ed.lines[+el.dataset.i]; l.q=Math.round((+l.q+1)*1000)/1000; part('ed-cart', edCart(UI.state.ed)); };
A['ed-q-dec']=el=>{ const l=UI.state.ed.lines[+el.dataset.i]; l.q=Math.max(0,Math.round((+l.q-1)*1000)/1000); if(!l.q) UI.state.ed.lines.splice(+el.dataset.i,1); part('ed-cart', edCart(UI.state.ed)); part('ed-res', edResults(UI.state.ed)); };
ON['ed-qty']=el=>{ const l=UI.state.ed.lines[+el.dataset.i]; l.q=Math.max(0,+el.value||0); if(!l.q) UI.state.ed.lines.splice(+el.dataset.i,1); part('ed-cart', edCart(UI.state.ed)); };
ON['ed-note']=el=>{ UI.state.ed.note=el.value; };
A['ed-del']=el=>{ UI.state.ed.lines.splice(+el.dataset.i,1); part('ed-cart', edCart(UI.state.ed)); part('ed-res', edResults(UI.state.ed)); };
A['ed-price']=el=>{ const s=UI.state.ed; const l=s.lines[+el.dataset.i]; const p=E.product(l.sku); const pr=s.cust?E.priceFor(s.cust,l.sku):{price:p.price,source:'List price'};
  UI.modal('Price for '+p.name, `<p class="muted">${esc(pr.source)}: ${UI.m2(pr.price)} · list ${UI.m2(p.price)}</p><label class="f">Price for this order (₹)<input type="number" step="0.01" id="ed-price-v" value="${l.priceOverride!=null&&l.priceOverride!==''?l.priceOverride:pr.price}"></label><p class="muted small">Minimum selling price ${UI.m2(E.basePrice(l.sku))}${E.baseIsDefault(l.sku)?' (not set, so 88% of list)':''}: the price cannot go lower. When the order is confirmed or approved, this price is saved as the customer's price for this product.</p>`,
  `<button class="btn" data-act="ed-price-reset" data-i="${el.dataset.i}">Use price list</button><button class="btn primary" data-act="ed-price-set" data-i="${el.dataset.i}">Use this price</button>`); };
A['ed-price-set']=el=>{ const l=UI.state.ed.lines[+el.dataset.i]; const v=+document.getElementById('ed-price-v').value; if(!(v>0)) throw new Error('Enter a price'); E.checkFloor(l.sku, v); l.priceOverride=v; UI.closeModal(); part('ed-cart', edCart(UI.state.ed)); };
A['ed-price-reset']=el=>{ UI.state.ed.lines[+el.dataset.i].priceOverride=null; UI.closeModal(); part('ed-cart', edCart(UI.state.ed)); };
A['ed-save']=el=>{
  const s=UI.state.ed; const confirm=el.dataset.v==='confirm';
  if(s.key==='new'){
    const o=E.createOrder({cust:s.cust, ch:'staff', lines:s.lines, note:s.note, status: confirm?'Confirmed':'Draft'});
    s.lines.filter(l=>l.priceOverride!=null&&l.priceOverride!=='').forEach(l=>E.log('Manual price', o.id+' · '+l.sku+' ₹'+l.priceOverride, o.id));
    UI.state.ed=null; UI.toast(confirm?o.id+' confirmed and stock reserved':o.id+' saved as draft','ok'); UI.go('order-'+o.id);
  } else {
    const o=E.order(s.key);
    E.updateDraft(s.key, s.lines.map(l=>{ const p=E.priceFor(o.cust,l.sku); const man=l.priceOverride!=null&&l.priceOverride!==''; return {sku:l.sku,q:l.q,price:man?+l.priceOverride:p.price,src:man?'Manual price':p.source,raw:l.raw,conf:l.conf}; }), s.note);
    if(confirm) E.confirm(s.key);
    UI.state.ed=null; UI.toast(confirm?s.key+' confirmed':'Changes saved','ok'); UI.go('order-'+s.key);
  }
};

/* =================== REVIEW QUEUE =================== */
V.review = function(){
  const hw=E.orders().filter(o=>o.st==='Draft'&&o.ch==='handwritten').sort((a,b)=>b.ts-a.ts);
  const pend=E.orders().filter(o=>o.st==='Pending approval').sort((a,b)=>b.ts-a.ts);
  const other=E.orders().filter(o=>o.st==='Draft'&&o.ch!=='handwritten').sort((a,b)=>b.ts-a.ts);
  const tbl=(list,empty)=>list.length?`<div class="tw"><table class="t"><thead><tr><th>Order</th><th>Received</th><th>Customer</th><th class="r">Lines</th><th class="r">Value</th><th></th></tr></thead><tbody>${list.map(o=>{const c=E.customer(o.cust)||{};const low=o.lines.filter(l=>l.conf!=null&&l.conf<E.cfg().confHigh).length;return `<tr><td><a class="mono" href="#order-${o.id}">${o.id}</a></td><td>${UI.dt(o.ts)}</td><td>${esc(c.name)}${o.creditFlag?' <span class="chip warn">Credit</span>':''}${low?` <span class="chip conf conf-medium">${low} to check</span>`:''}</td><td class="r">${o.lines.length}</td><td class="r num">${UI.money(E.orderTotals(o).total)}</td><td class="r"><a class="btn sm" href="#order-${o.id}">Review</a></td></tr>`}).join('')}</tbody></table></div>`:`<p class="muted">${empty}</p>`;
  return `<div class="page"><div class="ph"><div><h1>Review queue</h1><p class="sub">Orders that need a person before stock is reserved</p></div><div class="ph-a"><a class="btn primary" href="#upload">${UI.icon('upload')}Upload handwritten order</a></div></div>
  <div class="card"><div class="card-h"><h2>Handwritten orders to review</h2><span class="chip">${hw.length}</span></div>${tbl(hw,'Nothing to review.')}</div>
  <div class="card"><div class="card-h"><h2>Portal orders to approve</h2><span class="chip">${pend.length}</span></div>${tbl(pend,'No portal orders waiting.')}</div>
  ${other.length?`<div class="card"><div class="card-h"><h2>Other drafts</h2></div>${tbl(other,'')}</div>`:''}</div>`;
};

/* =================== HANDWRITTEN UPLOAD + AI =================== */
const KEYNAME='loopshift-ai-key';
UI.aiKey = ()=>localStorage.getItem(KEYNAME)||'';
function upState(portal){
  const k=portal?'upP':'up';
  if(!UI.state[k]) UI.state[k]={src:'', image:'', text:'', cust: portal?E.session().cust:'', lines:null, mode:'', status:'idle', msg:''};
  if(portal) UI.state[k].cust=E.session().cust;
  return UI.state[k];
}
V.upload = function(param, key){
  const portal = key==='portal-upload'; const s=upState(portal);
  UI.after=()=>drawSamples();
  const key_ = UI.aiKey();
  return `<div class="page"><div class="ph"><div><h1>${portal?'Upload a handwritten order':'Handwritten order upload'}</h1><p class="sub">Photo of a note in Hindi, English or both. The reading is checked against the catalogue${portal?'':' and the customer\'s prices'} before anything is reserved.</p></div></div>
  ${!key_?`<div class="note info">${UI.icon('sparkles')}<span>${portal?'Sample notes use a prepared reading in this demo.':'No Claude API key is set, so the three sample notes use a prepared reading and typed text is matched in the browser. '+(UI.can('admin')?'<a href="#config">Add a key in Configuration</a> to read your own photos with Claude.':'')}</span></div>`:`<div class="note ok">${UI.icon('sparkles')}<span>Photos are read by Claude (${esc(E.cfg().aiModel)}) using the API key saved in this browser.</span></div>`}
  <div class="grid-up">
   <div class="card"><div class="card-h"><h2>1. Choose the note</h2></div>
    <div class="samples">${LS.SAMPLE_NOTES.map(n=>`<button class="sample ${s.src===n.id?'on':''}" data-act="up-sample" data-id="${n.id}" data-portal="${portal?1:''}"><canvas id="mini-${n.id}" width="224" height="176" aria-label="${esc(n.title)}"></canvas><span>${esc(n.title)}</span></button>`).join('')}</div>
    <div class="up-or"><label class="btn ${s.src==='file'?'primary':''}">${UI.icon('upload')}Upload a photo<input type="file" accept="image/*" capture="environment" data-on="up-file" data-portal="${portal?1:''}" hidden></label><button class="btn ${s.src==='text'?'primary':''}" data-act="up-text" data-portal="${portal?1:''}">Type or paste the lines</button></div>
    ${s.src==='text'?`<label class="f">One product per line<textarea id="up-text" rows="8" placeholder="Basmati rice 25kg x 2&#10;अरहर दाल 30 किलो - 1&#10;Refined oil 15 ltr tin x 3" data-on="up-textv" data-live>${esc(s.text)}</textarea></label>`:''}
    ${s.image?`<img class="note-img" src="${s.image}" alt="Selected note">`:''}
    ${!portal?`<label class="f">Customer<select data-on="up-cust"><option value="">${s.lines?'Choose the customer':'Detect from the note'}</option>${E.customers().filter(c=>c.active).map(c=>`<option value="${c.id}" ${s.cust===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>`:''}
    <button class="btn primary wide" data-act="up-read" data-portal="${portal?1:''}" ${(s.image||s.text)&&s.status!=='reading'?'':'disabled'}>${UI.icon('sparkles')}${s.status==='reading'?'Reading the note…':'Read the order'}</button>
    ${s.msg?`<p class="small ${s.status==='error'?'bad-t':'muted'}">${esc(s.msg)}</p>`:''}
   </div>
   <div class="card"><div class="card-h"><h2>2. Check and correct</h2>${s.lines?`<span class="muted small">${modeLabel(s.mode)}</span>`:''}</div><div id="up-review">${s.status==='reading'?readingSkel():upReview(s,portal)}</div></div>
  </div></div>`;
};
function modeLabel(m){ return m==='claude'?'Read by Claude':m==='demo'?'Prepared sample reading':m==='text'?'Matched in the browser':''; }
function readingSkel(){ return `<div class="reading"><div class="pulse">${UI.icon('sparkles')}</div><p>Reading handwriting, matching products and checking prices and stock…</p>${'<div class="skel"></div>'.repeat(5)}</div>`; }
function drawNote(cv, n, scale){
  const ctx=cv.getContext('2d'); const W=cv.width, H=cv.height; const sc=scale||1;
  ctx.fillStyle='#fffdf4'; ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='#bcd3f2'; ctx.lineWidth=1*sc; for(let y=70*sc;y<H;y+=38*sc){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); }
  ctx.strokeStyle='#f2a7a7'; ctx.beginPath(); ctx.moveTo(48*sc,0); ctx.lineTo(48*sc,H); ctx.stroke();
  const r=LS.rng(n.id.charCodeAt(1)*97);
  ctx.fillStyle='#1d2b6b'; ctx.font=`${26*sc}px Kalam, cursive`; ctx.save(); ctx.translate(58*sc,50*sc); ctx.rotate(-0.02); ctx.fillText(n.head,0,0); ctx.restore();
  ctx.font=`${23*sc}px Kalam, cursive`;
  n.lines.forEach((t,i)=>{ ctx.save(); ctx.translate((60+r()*14)*sc, (100+i*38)*sc+ (r()*4-2)*sc); ctx.rotate((r()-0.5)*0.035); ctx.fillStyle=r()<0.3?'#2b3a8a':'#1d2b6b'; ctx.fillText(t,0,0); ctx.restore(); });
  ctx.font=`${20*sc}px Kalam, cursive`; ctx.fillStyle='#1d2b6b'; ctx.fillText('— '+n.cust, W-300*sc, H-30*sc);
}
function drawSamples(){
  const go=()=>LS.SAMPLE_NOTES.forEach(n=>{ const c=document.getElementById('mini-'+n.id); if(!c) return; const big=document.createElement('canvas'); big.width=560; big.height=440; drawNote(big,n,1); c.getContext('2d').drawImage(big,0,0,c.width,c.height); });
  if(document.fonts && document.fonts.load) Promise.all([document.fonts.load('24px Kalam'),document.fonts.load('24px Kalam','अ')]).then(go,go); else go();
}
function noteImage(n){ const c=document.createElement('canvas'); c.width=900; c.height=Math.round(900*440/560); drawNote(c,n,900/560); return c.toDataURL('image/jpeg',0.88); }
function selectSample(id, portal, silent){
  const s=upState(portal); const n=LS.SAMPLE_NOTES.find(x=>x.id===id);
  const doIt=()=>{ s.src=id; s.image=noteImage(n); s.text=''; s.lines=null; s.status='idle'; s.msg=''; if(!portal) s.cust=''; UI.rerender(); };
  if(document.fonts && document.fonts.load) Promise.all([document.fonts.load('24px Kalam'),document.fonts.load('24px Kalam','अ')]).then(doIt,doIt); else doIt();
}
A['up-sample']=el=>selectSample(el.dataset.id, !!el.dataset.portal);
A['up-text']=el=>{ const s=upState(!!el.dataset.portal); s.src='text'; s.image=''; s.lines=null; s.status='idle'; s.msg=''; UI.rerender(); UI.refocus('#up-text'); };
ON['up-textv']=el=>{ const s=upState(location.hash.includes('portal')); s.text=el.value; const b=document.querySelector('[data-act=up-read]'); if(b) b.disabled=!el.value.trim(); };
ON['up-cust']=el=>{ const s=upState(false); s.cust=el.value; if(s.lines) part('up-review', upReview(s,false)); };
ON['up-file']=el=>{
  const f=el.files[0]; if(!f) return; const s=upState(!!el.dataset.portal);
  const img=new Image(); const rd=new FileReader();
  rd.onload=()=>{ img.onload=()=>{ const max=1600; const k=Math.min(1,max/Math.max(img.width,img.height)); const c=document.createElement('canvas'); c.width=Math.round(img.width*k); c.height=Math.round(img.height*k); c.getContext('2d').drawImage(img,0,0,c.width,c.height); s.src='file'; s.image=c.toDataURL('image/jpeg',0.85); s.lines=null; s.status='idle'; s.msg=''; UI.rerender(); }; img.onerror=()=>UI.err('That file could not be opened as an image'); img.src=rd.result; };
  rd.readAsDataURL(f);
};
function guessCustomer(name){
  if(!name) return '';
  const t=E.norm(name).split(' ').filter(w=>w.length>2);
  let best='',bs=0; E.customers().forEach(c=>{ const h=E.norm(c.name); const sc=t.filter(w=>h.includes(w)).length/Math.max(1,t.length); if(sc>bs){bs=sc;best=c.id;} });
  return bs>=0.5?best:'';
}
A['up-read']=async el=>{
  const portal=!!el.dataset.portal; const s=upState(portal); s.status='reading'; s.msg=''; UI.rerender();
  try{
    let lines, cust='', mode;
    const key=UI.aiKey();
    if(s.src==='text'){
      mode='text';
      lines=s.text.split(/\n+/).map(x=>x.trim()).filter(Boolean).map(raw=>{ const r=E.parseLine(raw); return {raw, sku:r.sku, q:r.qty, conf:r.conf, cands:r.cands.map(c=>c.sku)}; });
    } else if(key && !portal){
      mode='claude';
      const res=await aiRead(s.image, key);
      cust=guessCustomer(res.customer_name);
      lines=res.lines.map(l=>{ const raw=l.raw_text||l.reading; let sku=E.product(l.sku)&&E.product(l.sku).active?l.sku:null; const m=E.match((l.reading||'')+' '+raw,6).map(c=>c.sku);
        let conf=+l.confidence||0; if(!sku){ sku=m[0]||null; conf=Math.min(conf,0.5); } if(!(+l.quantity>0)) conf=Math.min(conf,0.4);
        return {raw, reading:l.reading, sku, q:+l.quantity||1, conf:Math.round(Math.max(0,Math.min(1,conf))*100)/100, cands:[...new Set([sku].concat(m))].filter(Boolean), note:l.note}; });
    } else if(s.src && s.src.startsWith('s')){
      mode='demo'; await new Promise(r=>setTimeout(r,1400));
      const n=LS.SAMPLE_NOTES.find(x=>x.id===s.src); cust=(E.customers().find(c=>c.name===n.cust)||{}).id||'';
      lines=n.expect.map(([hint,q,conf],i)=>{ const raw=n.lines[i]; const m=E.match(raw,6); const sku=(E.match(hint,1)[0]||{}).sku, cf=conf;
        return {raw, sku, q, conf:cf, cands:[...new Set([sku].concat(m.map(x=>x.sku)))]}; });
    } else {
      throw new Error(portal?'In this demo, try one of the three sample notes or type the lines.':'Reading your own photos needs a Claude API key. Add one in Configuration, or type the lines instead.');
    }
    if(!portal && !s.cust) s.cust=cust;
    applyLearning(lines, portal?E.session().cust:s.cust);
    lines.forEach(l=>{ l.orig=l.sku; l.ok=false; });
    s.lines=lines; s.mode=mode; s.status='done';
    const nl=lines.filter(l=>l.learn&&l.learn.auto).length;
    s.msg = `${lines.length} lines read.`+(nl?` ${nl} linked from earlier fixes.`:'');
  }catch(e){ console.error(e); s.status='error'; s.msg=e.message||String(e); }
  UI.rerender();
};
/* the learning loop: writing that admins have fixed the same way enough times links itself before review */
function applyLearning(lines, cust){
  lines.forEach(l=>{
    if(l.manual) return; const lk=E.learnLookup(l.raw, cust); l.learn=lk||null; if(!lk) return;
    if(lk.auto){ if(l.sku && l.sku!==lk.sku) l.aiSku=l.sku; l.sku=lk.sku; l.conf=Math.max(lk.conf, l.aiSku?0:l.conf); }
    l.cands=[...new Set([l.sku, lk.sku].concat(l.cands||[]))].filter(Boolean);
  });
  // usual replacements: when the written product is short and the same swap has been made often enough, send the usual one
  lines.forEach(l=>{
    if(l.manual || !l.sku) return; if(E.bal(l.sku).A>=l.q) return;
    const sub=E.subsFor(l.sku).find(x=>x.auto && E.bal(x.sku).A>=l.q); if(!sub) return;
    l.subFor=l.sku; l.subCount=sub.count; l.subIds=sub.ids; l.sku=sub.sku; l.cands=[...new Set([l.sku, l.subFor].concat(l.cands||[]))];
  });
}
UI.applyLearning=applyLearning;
async function aiRead(dataUrl, key){
  const mod=await import('https://esm.sh/@anthropic-ai/sdk@1.14.0');
  const Anthropic=mod.default||mod.Anthropic;
  const client=new Anthropic({apiKey:key, dangerouslyAllowBrowser:true});
  const learned=E.allLearned();
  const catalogue=E.products().filter(p=>p.active).map(p=>[p.sku,p.name,p.hi,(p.aliases||[]).concat(learned[p.sku]||[]).join(', '),p.sellUnit].join(' | ')).join('\n');
  const schema={type:'object',additionalProperties:false,required:['customer_name','language','lines'],properties:{
    customer_name:{type:'string',description:'Business name written on the note, or empty'},
    language:{type:'string',description:'Hindi, English or Mixed'},
    lines:{type:'array',items:{type:'object',additionalProperties:false,required:['raw_text','reading','sku','quantity','unit_written','confidence','note'],properties:{
      raw_text:{type:'string',description:'The line exactly as written, in its original script'},
      reading:{type:'string',description:'What the line means in English'},
      sku:{type:'string',description:'Best matching SKU from the catalogue, or empty if nothing fits'},
      quantity:{type:'number',description:'Number of selling units ordered (bags, tins, packs...)'},
      unit_written:{type:'string'},
      confidence:{type:'number',description:'0 to 1: how sure you are of both the reading and the SKU match'},
      note:{type:'string',description:'Short reason when confidence is below 0.85, else empty'}}}}}};
  const m=dataUrl.match(/^data:(image\/[a-z+]+);base64,(.*)$/);
  const stream=client.beta.messages.stream({
    model:E.cfg().aiModel, max_tokens:16000,
    betas:['server-side-fallback-2026-07-01'], fallbacks:'default',
    output_config:{effort:'medium', format:{type:'json_schema', schema}},
    system:'You read handwritten purchase orders sent to an Indian grocery wholesaler. Notes may be in Hindi (Devanagari), English or a mix, often with Hinglish words (chawal, dal, tel, bori). Transcribe each order line, then match it to exactly one SKU from the catalogue, choosing the pack size the customer means (for example "2 बोरी" of rice usually means 25kg or 50kg bags; a tin of oil is 15L or 15kg). Quantity is the number of selling units. Be honest in confidence: lower it when handwriting is unclear, the size is ambiguous, or several SKUs fit.',
    messages:[{role:'user',content:[{type:'image',source:{type:'base64',media_type:m[1],data:m[2]}},{type:'text',text:'Catalogue (SKU | name | Hindi name | aliases | selling unit):\n'+catalogue+'\n\nRead the order in the image.'}]}]
  });
  const msg=await stream.finalMessage();
  if(msg.stop_reason==='refusal') throw new Error('Claude declined to read this image.');
  const tb=msg.content.find(b=>b.type==='text'); if(!tb) throw new Error('No reading came back. Try again.');
  return JSON.parse(tb.text);
}
function upReview(s, portal){
  if(s.status==='error') return `<div class="empty"><p>${esc(s.msg)}</p></div>`;
  if(!s.lines) return `<div class="empty"><p>Choose a sample note, upload a photo or type the lines, then read the order.</p></div>`;
  const cfg=E.cfg(); const cust=s.cust; let taxable=0,tax=0; let need=0;
  const rows=s.lines.map((l,i)=>{
    const p=l.sku?E.product(l.sku):null; const pr=p&&cust?E.priceFor(cust,l.sku):p?{price:p.price,source:'List price'}:null; const b=p?E.bal(l.sku):null;
    const band=l.conf>=cfg.confHigh?'high':l.conf>=cfg.confLow?'medium':'low';
    const changed=l.sku!==l.orig; const resolved=band==='high'||l.ok||changed;
    if(!p || !(l.q>0) || (band==='low'&&!resolved)) need++;
    if(p){ taxable+=pr.price*l.q; tax+=pr.price*l.q*p.gst/100; }
    const lk=l.learn; const auto=lk&&lk.auto&&lk.sku===l.sku&&!changed;
    const lp=lk?E.product(lk.sku):null;
    const subs=p&&b.A<l.q?E.subsFor(l.sku).filter(x=>x.sku!==l.sku&&E.bal(x.sku).A>=l.q).slice(0,1):[];
    const issues=[]; if(!p) issues.push('No product matched'); if(p&&b.A<l.q) issues.push(b.A<=0?'Out of stock':'Only '+UI.q(b.A)+' available'); if(!(l.q>0)) issues.push('Quantity missing');
    return `<div class="rv-l rv-${changed?'fixed':band} ${resolved?'':'unres'}">
      <div class="rv-raw"><span class="hand">${esc(l.raw)}</span>${l.reading&&l.reading!==l.raw?`<span class="muted small">${esc(l.reading)}</span>`:''}${changed?'<span class="chip ok">Corrected</span>':auto?`<span class="chip learn" title="Fixed to this product ${lk.count} time${lk.count>1?'s':''} before${lk.sim<1?', similar writing ('+Math.round(lk.sim*100)+'%)':''}">${UI.icon('sparkles')}Learned · ${lk.count}×</span>`:UI.confChip(l.conf)}${l.note&&!auto?`<span class="muted small">${esc(l.note)}</span>`:''}
      ${l.subFor&&l.sku!==l.subFor&&!changed&&E.product(l.subFor)?`<span class="chip learn">${UI.icon('sparkles')}Usual replacement · ${l.subCount}×</span><span class="muted small">${esc(E.product(l.subFor).name)} is short, so the usual replacement is chosen</span>`:''}
      ${auto&&l.aiSku&&E.product(l.aiSku)?`<span class="muted small">The reading suggested ${esc(E.product(l.aiSku).name)}</span>`:''}
      ${lk&&!lk.auto&&lp&&!changed?`<span class="learn-hint small">${UI.icon('sparkles')}${lk.contested?'This writing was fixed to different products before, last to ':'Fixed to '}${esc(lp.name)}${lk.contested?'':' '+lk.count+'× before'}${lk.need&&!lk.contested?`. ${lk.need} more fix${lk.need>1?'es':''} and it links itself`:''}.${l.sku!==lk.sku?` <button class="lnk" data-act="rv-hint" data-i="${i}">Use it</button>`:''}</span>`:''}</div>
      <div class="rv-match">${p?UI.thumb(p,36):'<span class="thumb-empty">?</span>'}<select data-on="rv-sku" data-i="${i}" aria-label="Product">${p?'':'<option value="">Choose a product</option>'}${[...new Set((l.cands||[]).concat(l.sku?[l.sku]:[]))].map(sku=>{const x=E.product(sku);return x?`<option value="${sku}" ${sku===l.sku?'selected':''}>${esc(x.name)} · ${sku}</option>`:''}).join('')}<option value="__search">Search the catalogue…</option></select></div>
      <div class="rv-q"><input type="number" min="0" step="any" value="${l.q}" data-on="rv-q" data-i="${i}" aria-label="Quantity"><span class="muted small">${p?esc(p.sellUnit):''}</span></div>
      <div class="rv-p r">${p?`<b>${UI.m2(pr.price*l.q)}</b><div class="muted small">${UI.m2(pr.price)} · ${esc(pr.source)}</div>`:''}</div>
      <div class="rv-a">${band!=='high'&&!changed&&p?`<label class="tick"><input type="checkbox" data-on="rv-ok" data-i="${i}" ${l.ok?'checked':''}>Correct</label>`:''}<button class="icon-btn" data-act="rv-del" data-i="${i}" aria-label="Remove line">${UI.icon('x')}</button></div>
      ${changed&&l.orig?`<div class="rv-why"><label class="small">Why the change<select data-on="rv-why" data-i="${i}"><option value="correct" ${l.why!=='replace'?'selected':''}>Misread or wrong match</option><option value="replace" ${l.why==='replace'?'selected':''}>Replacement for ${esc((E.product(l.orig)||{}).name||'the written item')}</option></select></label></div>`:''}
      ${issues.length?`<div class="rv-iss">${UI.icon('alert')}${esc(issues.join(' · '))}${subs.length?` <button class="lnk" data-act="rv-sub" data-i="${i}" data-sku="${subs[0].sku}">Send ${esc(E.product(subs[0].sku).name)} instead</button> <span class="muted">(usual replacement, ${subs[0].count}×)</span>`:''}</div>`:''}
    </div>`; }).join('');
  const auto=s.lines.filter(l=>l.conf>=cfg.confHigh&&l.sku===l.orig).length;
  const cc=cust?E.creditCheck(cust,taxable+tax):{ok:true};
  return `<div class="rv-sum"><span class="chip conf conf-high">${auto} matched</span><span class="chip conf conf-medium">${s.lines.filter(l=>l.conf>=cfg.confLow&&l.conf<cfg.confHigh&&l.sku===l.orig).length} to check</span><span class="chip conf conf-low">${s.lines.filter(l=>l.conf<cfg.confLow&&l.sku===l.orig).length} low</span><span class="chip ok">${s.lines.filter(l=>l.sku!==l.orig).length} corrected</span>${(n=>n?`<span class="chip learn">${UI.icon('sparkles')}${n} learned</span>`:'')(s.lines.filter(l=>l.learn&&l.learn.auto&&l.sku===l.orig).length)}</div>
   <div class="rv">${rows}</div>
   <button class="btn sm" data-act="rv-add">${UI.icon('plus')}Add a line the reading missed</button>
   <div class="totals"><div><span>Taxable value</span><b>${UI.m2(taxable)}</b></div><div><span>GST</span><b>${UI.m2(tax)}</b></div><div class="grand"><span>Total</span><b>${UI.m2(taxable+tax)}</b></div></div>
   ${!cust?'<div class="note warn">'+UI.icon('alert')+'<span>Choose the customer so their prices apply.</span></div>':''}
   ${!cc.ok&&!portal?`<div class="note warn">${UI.icon('alert')}<span>This takes the customer ${UI.money(cc.over)} over their credit limit.</span></div>`:''}
   ${need?`<div class="note warn">${UI.icon('alert')}<span>${need} line${need>1?'s need':' needs'} a product, a quantity or a check before the order can go ahead.</span></div>`:''}
   <div class="btn-row">${portal?'':`<button class="btn" data-act="rv-save" data-v="draft" ${cust?'':'disabled'}>Save as draft</button>`}<button class="btn primary" data-act="rv-save" data-v="go" data-portal="${portal?1:''}" ${cust&&!need?'':'disabled'}>${UI.icon('check')}${portal?'Send order for approval':'Create and confirm order'}</button></div>
   <p class="muted small">${cfg.learnOn===false?'Learning from fixes is switched off in Configuration.':`Every fix is remembered. After ${E.learnAutoAt()} matching fix${E.learnAutoAt()>1?'es':''}, the same or similar writing links itself. <a href="#learning">See what has been learned</a>`}</p>`;
}
function curUp(){ return upState(location.hash.includes('portal-upload')); }
const rerev=()=>{ const s=curUp(); part('up-review', upReview(s, location.hash.includes('portal-upload'))); };
ON['rv-sku']=el=>{ const s=curUp(); const i=+el.dataset.i; if(el.value==='__search'){ pickProduct(sku=>{ s.lines[i].sku=sku; if(!s.lines[i].cands.includes(sku)) s.lines[i].cands.unshift(sku); rerev(); }); el.value=s.lines[i].sku||''; return; } s.lines[i].sku=el.value||null; rerev(); };
ON['rv-q']=el=>{ curUp().lines[+el.dataset.i].q=+el.value||0; rerev(); };
ON['rv-why']=el=>{ curUp().lines[+el.dataset.i].why=el.value; };
A['rv-hint']=el=>{ const l=curUp().lines[+el.dataset.i]; if(l.learn){ l.sku=l.learn.sku; l.why='correct'; } rerev(); };
A['rv-sub']=el=>{ const l=curUp().lines[+el.dataset.i]; l.sku=el.dataset.sku; l.why='replace'; if(!l.cands.includes(l.sku)) l.cands.unshift(l.sku); rerev(); };
ON['rv-ok']=el=>{ curUp().lines[+el.dataset.i].ok=el.checked; rerev(); };
A['rv-del']=el=>{ curUp().lines.splice(+el.dataset.i,1); rerev(); };
A['rv-add']=()=>pickProduct(sku=>{ curUp().lines.push({raw:'(added by hand)',sku,orig:null,q:1,conf:1,cands:[sku],ok:true,manual:true}); rerev(); });
A['rv-save']=el=>{
  const portal=!!el.dataset.portal; const s=curUp(); const cfg=E.cfg();
  const lines=s.lines.filter(l=>l.sku&&l.q>0);
  const auto=s.lines.filter(l=>!l.manual&&l.conf>=cfg.confHigh&&l.sku===l.orig).length;
  const corrected=s.lines.filter(l=>!l.manual&&l.sku!==l.orig).length;
  const o=E.createOrder({cust:s.cust, ch:'handwritten', lines:lines.map(l=>({sku:l.sku,q:l.q,raw:l.raw,conf:l.sku===l.orig?l.conf:1})), reviewed: el.dataset.v==='go', fromPortal:portal, status: el.dataset.v==='draft'?'Draft':undefined,
    image:s.image||undefined, ai:{lines:s.lines.filter(l=>!l.manual).length, auto, corrected, learned:s.lines.filter(l=>l.learn&&l.learn.auto&&l.sku===l.orig).length, mode:s.mode, model:s.mode==='claude'?cfg.aiModel:''}});
  if(cfg.learnOn!==false) s.lines.filter(l=>!l.manual && l.sku).forEach(l=>{
    if(l.sku!==l.orig && l.subFor && l.sku===l.subFor) return;            // put back the product they wrote
    if(l.sku!==l.orig) E.learnFrom(l.raw, l.sku, {from:l.subFor||l.orig, kind:l.why==='replace'?'replace':'correct', cust:s.cust});
    else if((l.ok && l.conf<cfg.confHigh) || (el.dataset.v==='go' && l.learn && !l.learn.auto && l.learn.sku===l.sku)) E.learnFrom(l.raw, l.sku, {kind:'confirm', cust:s.cust});   // a ticked line, or a learned suggestion kept on a confirmed order
    else if(l.subFor && l.subIds) l.subIds.forEach(id=>E.learnUsed(id));
    else if(l.learn && l.learn.auto && l.learn.sku===l.sku) E.learnUsed(l.learn.id);
  });
  UI.state[portal?'upP':'up']=null;
  UI.toast(o.st==='Confirmed'?o.id+' confirmed and stock reserved':o.st==='Pending approval'?'Order '+o.id+' sent for approval':o.id+' saved as draft','ok');
  UI.go((portal?'my-order-':'order-')+o.id);
};
function pickProduct(cb){
  UI.modal('Choose a product', `<input type="search" id="pp-q" placeholder="Search in English or Hindi" data-on="pp-q" data-live><div id="pp-res" class="pick-list">${ppList('')}</div>`, '<button class="btn" data-act="close-modal">Cancel</button>');
  UI.state.ppCb=cb;
}
function ppList(q){ return UI.searchProducts(q).slice(0,12).map(p=>`<button class="pick-i row" data-act="pp-pick" data-sku="${p.sku}">${UI.thumb(p,32)}<span><b>${esc(p.name)}</b> <span class="hi">${esc(p.hi)}</span><br><span class="muted small">${p.sku} · ${UI.q(E.bal(p.sku).A)} available</span></span></button>`).join('')||'<p class="muted">No match</p>'; }
ON['pp-q']=UI.debounce(el=>part('pp-res', ppList(el.value)),120);
A['pp-pick']=el=>{ const cb=UI.state.ppCb; UI.closeModal(); if(cb) cb(el.dataset.sku); };
UI.pickProduct=pickProduct;

/* =================== CUSTOMER PORTAL =================== */
const shopInit=()=>{ UI.state.cart=[]; UI.state.shop={q:'',cat:''}; }; shopInit(); UI.stateInit.push(shopInit);
V.shop=function(){
  const c=E.customer(E.session().cust);
  return `<div class="page"><div class="ph"><div><h1>Shop</h1><p class="sub">${esc(c.name)} · list price and your price shown</p></div><div class="ph-a"><a class="btn" href="#portal-upload">${UI.icon('upload')}Upload a handwritten order</a><a class="btn primary" href="#cart">${UI.icon('shop')}Cart (${UI.state.cart.length})</a></div></div>
   <div class="toolbar"><input type="search" placeholder="Search products" value="${esc(UI.state.shop.q)}" data-on="shop-q" data-live id="shop-q"></div>
   <div class="toolbar cats"><button class="tab ${!UI.state.shop.cat?'on':''}" data-act="shop-cat" data-v="">All</button>${E.cats().map(k=>`<button class="tab ${UI.state.shop.cat===k.id?'on':''}" data-act="shop-cat" data-v="${k.id}">${esc(k.name)}</button>`).join('')}</div>
   ${favStrip(c)}
   <div id="shop-grid">${shopGrid()}</div></div>`;
};
function favStrip(c){ if(UI.reorderStrip) return UI.reorderStrip(c);
  const cnt={}; E.orders().filter(o=>o.cust===c.id&&o.ts>Date.now()-60*DAY).forEach(o=>o.lines.forEach(l=>cnt[l.sku]=(cnt[l.sku]||0)+1));
  const top=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,8).map(x=>E.product(x[0])).filter(p=>p&&p.active);
  if(!top.length||UI.state.shop.q||UI.state.shop.cat) return '';
  return `<div class="card"><div class="card-h"><h2>You often order</h2></div><div class="shop-grid small">${top.map(shopCard).join('')}</div></div>`;
}
function priceBox(pr,p){
  const list=pr.list!=null?pr.list:p.price, diff=Math.round((list-pr.price)*100)/100, pct=list?Math.round(Math.abs(diff)/list*1000)/10:0;
  const why=pr.source==='Special price'?'Your special price':pr.source==='List price'?'Your price':'Your price ('+esc(pr.source.toLowerCase())+')';
  return `<span class="pbox"><span class="pb-row"><span class="muted small">List price</span><span class="num ${diff>0?'strike':''}">${UI.m2(list)}</span></span><span class="pb-row price"><span class="small">${why}</span><b class="num">${UI.m2(pr.price)} <span class="muted small">/ ${esc(p.sellUnit)}</span></b></span>${diff>0?`<span class="pb-save small">You save ${UI.m2(diff)} (${pct}%)</span>`:diff<0?`<span class="muted small">${pct}% above list for your account type</span>`:''}</span>`;
}
function shopCard(p){
  const cid=E.session().cust; const pr=E.priceFor(cid,p.sku); const inC=UI.state.cart.find(l=>l.sku===p.sku); const A_=E.bal(p.sku).A;
  return `<div class="shop-c">${UI.thumb(p,64)}<b>${esc(p.name)}</b><span class="hi small">${esc(p.hi)}</span>${priceBox(pr,p)}<span class="small ${A_>0?'ok-t':'bad-t'}">${A_>0?'In stock':'Out of stock'}</span>
   ${inC?`<div class="stepper"><button data-act="cart-dec" data-sku="${p.sku}" aria-label="Less">${UI.icon('minus')}</button><input type="number" value="${inC.q}" min="0" data-on="cart-q" data-sku="${p.sku}" aria-label="Quantity"><button data-act="cart-inc" data-sku="${p.sku}" aria-label="More">${UI.icon('plus')}</button></div>`:`<button class="btn sm primary" data-act="cart-inc" data-sku="${p.sku}">${UI.icon('plus')}Add</button>`}</div>`;
}
function shopGrid(){ const list=UI.searchProducts(UI.state.shop.q,{cat:UI.state.shop.cat}).slice(0,60); return `<div class="shop-grid">${list.map(shopCard).join('')||'<p class="muted">No products match.</p>'}</div>`; }
ON['shop-q']=UI.debounce(el=>{ UI.state.shop.q=el.value; part('shop-grid', shopGrid()); },150);
A['shop-cat']=el=>{ UI.state.shop.cat=el.dataset.v; UI.rerender(); };
function cartChange(){ UI.rerender(); }
A['cart-inc']=el=>{ const l=UI.state.cart.find(x=>x.sku===el.dataset.sku); if(l) l.q++; else UI.state.cart.push({sku:el.dataset.sku,q:1}); cartChange(); };
A['cart-dec']=el=>{ const i=UI.state.cart.findIndex(x=>x.sku===el.dataset.sku); if(i<0) return; UI.state.cart[i].q--; if(UI.state.cart[i].q<=0) UI.state.cart.splice(i,1); cartChange(); };
ON['cart-q']=el=>{ const i=UI.state.cart.findIndex(x=>x.sku===el.dataset.sku); if(i<0) return; const q=+el.value||0; if(q<=0) UI.state.cart.splice(i,1); else UI.state.cart[i].q=q; cartChange(); };
V.cart=function(){
  const cid=E.session().cust; const c=E.customer(cid); let taxable=0,tax=0,listTot=0;
  const rows=UI.state.cart.map(l=>{ const p=E.product(l.sku); const pr=E.priceFor(cid,l.sku); taxable+=pr.price*l.q; tax+=pr.price*l.q*p.gst/100; listTot+=(pr.list!=null?pr.list:p.price)*l.q;
    return `<div class="cart-l">${UI.thumb(p,40)}<div class="cl-main"><b>${esc(p.name)}</b><div class="muted small">${pr.list!=null&&pr.list!==pr.price?`<span class="strike">${UI.m2(pr.list)}</span> `:''}${UI.m2(pr.price)} / ${esc(p.sellUnit)} · GST ${p.gst}%</div></div><div class="stepper"><button data-act="cart-dec" data-sku="${p.sku}" aria-label="Less">${UI.icon('minus')}</button><input type="number" value="${l.q}" min="0" data-on="cart-q" data-sku="${p.sku}" aria-label="Quantity"><button data-act="cart-inc" data-sku="${p.sku}" aria-label="More">${UI.icon('plus')}</button></div><b class="num">${UI.m2(pr.price*l.q)}</b></div>`; }).join('');
  return `<div class="page narrow"><div class="ph"><div><a class="crumb" href="#shop">${UI.icon('back')}Shop</a><h1>Cart</h1><p class="sub">${esc(c.name)}</p></div></div>
   <div class="card">${rows||'<p class="muted">Your cart is empty.</p>'}
   ${rows?`<label class="f">Note for the warehouse<input id="cart-note" placeholder="Optional, for example: deliver before 10 am"></label>
   <div class="totals">${listTot>taxable+0.004?`<div><span>At list prices</span><b class="strike muted">${UI.m2(listTot)}</b></div><div class="pb-save"><span>Your prices save you</span><b>${UI.m2(listTot-taxable)}</b></div>`:''}<div><span>Taxable value</span><b>${UI.m2(taxable)}</b></div><div><span>GST</span><b>${UI.m2(tax)}</b></div><div class="grand"><span>Total</span><b>${UI.m2(taxable+tax)}</b></div></div>
   <div class="btn-row"><button class="btn primary" data-act="cart-place">${UI.icon('check')}Place order</button></div><p class="muted small">${E.cfg().portalApproval?'The team confirms portal orders before stock is reserved.':'Stock is reserved as soon as you place the order.'}</p>`:'<a class="btn" href="#shop">Browse products</a>'}</div></div>`;
};
A['cart-place']=()=>{ const o=E.createOrder({cust:E.session().cust, ch:'portal', lines:UI.state.cart, note:(document.getElementById('cart-note')||{}).value||''}); UI.state.cart=[]; UI.toast('Order '+o.id+' placed','ok'); UI.go('my-order-'+o.id); };
V.myOrders=function(){
  const cid=E.session().cust; const list=E.orders().filter(o=>o.cust===cid).sort((a,b)=>b.ts-a.ts).slice(0,60);
  return `<div class="page"><div class="ph"><div><h1>My orders</h1><p class="sub">${esc(E.customer(cid).name)}</p></div><div class="ph-a"><a class="btn primary" href="#shop">${UI.icon('shop')}New order</a></div></div>
   <div class="card"><div class="tw"><table class="t"><thead><tr><th>Order</th><th>Date</th><th>How</th><th class="r">Items</th><th class="r">Total</th><th>Status</th></tr></thead><tbody>${list.map(o=>`<tr class="click" data-act="go" data-h="my-order-${o.id}"><td class="mono">${o.id}</td><td>${UI.dt(o.ts)}</td><td>${UI.chChip(o.ch)}</td><td class="r">${o.lines.length}</td><td class="r num">${UI.money(E.orderTotals(o).total)}</td><td>${UI.stChip(o.st)}</td></tr>`).join('')}</tbody></table></div></div></div>`;
};
})();
