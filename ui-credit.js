/* LoopShift Commerce: customer payment terms, credit limits, invoices due and overdue, payments received,
   and customer pricing with a discount % for all items or per item. */
(function(){
'use strict';
const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V, A=UI.A, ON=UI.on, esc=UI.esc;
const part=(id,html)=>{ const el=document.getElementById(id); if(el) el.innerHTML=html; };
const day=ts=>ts?new Date(ts).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'';
const iso=ts=>{ const d=new Date(ts||Date.now()); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const fromIso=s=>{ if(!s) return null; const [y,m,d]=s.split('-').map(Number); return new Date(y,m-1,d,12).getTime(); };
UI.isoDate=iso; UI.fromIso=fromIso; UI.longDate=day;

/* one line for order screens: terms, used of limit, overdue */
UI.creditLine = function(c){
  if(!c || c.id==='C000') return '';
  const r=E.receivable(c.id); const bits=[E.termsLabel(r.terms)];
  bits.push(c.credit?'credit '+UI.money(r.outstanding)+' of '+UI.money(c.credit)+' used':'cash only');
  if(r.overdue>0) bits.push('<b class="bad-t">'+UI.money(r.overdue)+' overdue</b>');
  return bits.join(' · ');
};
/* the side card on an order */
UI.creditBox = function(cid, value){
  const c=E.customer(cid); if(!c || c.id==='C000') return '';
  const r=E.receivable(cid); const after=r.outstanding+(value||0); const pct=c.credit?Math.min(100,Math.round(Math.max(0,after)/c.credit*100)):0;
  return `<div class="credit-box"><div class="cb-row"><span>Payment terms</span><b>${esc(E.termsLabel(r.terms))}</b></div>
   <div class="cb-row"><span>Outstanding</span><b>${UI.money(r.outstanding)}</b></div>
   ${c.credit?`<div class="cb-row"><span>Credit limit</span><b>${UI.money(c.credit)}</b></div><div class="meter ${after>c.credit?'bad':pct>80?'warn':''}"><i style="width:${pct}%"></i></div>${value?`<div class="small muted">${UI.money(after)} after this order${after>c.credit?', over the limit by '+UI.money(after-c.credit):''}</div>`:''}`:'<div class="small muted">Cash only, no credit</div>'}
   ${r.overdue>0?`<div class="cb-row bad-t"><span>Overdue</span><b>${UI.money(r.overdue)}</b></div><div class="small muted">Oldest ${r.oldestLate} day${r.oldestLate===1?'':'s'} late</div>`:''}</div>`;
};

/* ---------- customer page: dues and payments ---------- */
UI.duesCard = function(cid){
  const r=E.receivable(cid); if(!r || cid==='C000') return '';
  const canPay=!!UI.can('customers');
  return `<div class="card" id="dues"><div class="card-h"><h2>Invoices due</h2><div class="card-a">${canPay?`<button class="btn sm primary" data-act="pay-open" data-id="${cid}">Record payment</button>`:''}</div></div>
   <div class="kpis small">${UI.kpi('Outstanding',UI.money(r.outstanding),r.advance?'Advance of '+UI.money(r.advance):r.items.length+' open')}${UI.kpi('Overdue',UI.money(r.overdue),r.overdue?'Oldest '+r.oldestLate+' days late':'Nothing overdue',null,r.overdue?'bad':'good')}${UI.kpi('Due in 7 days',UI.money(r.dueWeek),r.nextDue?'Next '+day(r.nextDue):'')}${UI.kpi('Credit left',r.limit?UI.money(Math.max(0,r.headroom)):'Cash only',r.limit?'of '+UI.money(r.limit):'',null,r.limit&&r.headroom<0?'bad':'')}</div>
   ${r.items.length?`<div class="tw"><table class="t compact"><thead><tr><th>Invoice</th><th>Date</th><th>Due</th><th class="r">Amount</th><th class="r">Open</th><th>Status</th></tr></thead><tbody>${r.items.map(i=>`<tr>${i.opening?'<td>Opening balance</td>':`<td><a class="mono" href="#order-${i.id}">${esc(i.no)}</a></td>`}<td>${day(i.date)}</td><td>${day(i.due)}</td><td class="r num">${UI.m2(i.amount)}</td><td class="r num"><b>${UI.m2(i.open)}</b></td><td>${i.overdue?`<span class="chip bad">${i.late} day${i.late===1?'':'s'} late</span>`:i.daysToDue<=0?'<span class="chip warn">Due today</span>':`<span class="chip muted">Due in ${i.daysToDue} day${i.daysToDue===1?'':'s'}</span>`}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Nothing is owed.</p>'}
   ${r.payments.length?`<details><summary>Payments received (${r.payments.length})</summary><table class="t compact"><tbody>${r.payments.slice(0,20).map(p=>`<tr><td>${day(p.ts)}</td><td>${esc(p.mode)}${p.ref?' · '+esc(p.ref):''}</td><td class="r num">${UI.m2(p.amount)}</td><td class="small muted">${esc(p.by||'')}</td></tr>`).join('')}</tbody></table></details>`:''}
   <p class="small muted">Each invoice is due ${esc(E.termsLabel(r.terms).toLowerCase())}${r.terms?' after delivery':''}. Payments clear the oldest invoices first.</p></div>`;
};
A['pay-open']=el=>{
  const cid=el.dataset.id, c=E.customer(cid), r=E.receivable(cid);
  UI.modal('Record payment from '+c.name, `<form id="payf" data-submit="pay-save" class="form-grid">
   <label class="f">Amount (₹)<input name="amount" type="number" step="0.01" min="0.01" required value="${r.overdue>0?r.overdue.toFixed(2):''}"></label>
   <label class="f">Date<input name="date" type="date" value="${iso()}" max="${iso()}" required></label>
   <label class="f">Mode<select name="mode">${E.PAY_MODES.map(m=>`<option>${esc(m)}</option>`).join('')}</select></label>
   <label class="f">Reference<input name="ref" placeholder="UTR, cheque no."></label>
   <label class="f wide">Note<input name="note"></label>
   <p class="small muted wide">Outstanding ${UI.money(r.outstanding)}${r.overdue?', of which '+UI.money(r.overdue)+' is overdue':''}.</p></form>`,
   `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="payf">Record payment</button>`);
  UI.state.payCust=cid;
};
A['pay-save']=f=>{ const d=UI.formData(f); E.recordPayment(UI.state.payCust,{amount:+d.amount, date:fromIso(d.date), mode:d.mode, ref:d.ref, note:d.note}); UI.closeModal(); UI.toast('Payment recorded','ok'); UI.rerender(); };

/* customer page: terms in the KPIs and the dues card */
const baseCustomer=V.customer;
V.customer=function(id){
  let h=baseCustomer(id); const c=E.customer(id); if(!c) return h;
  const r=E.receivable(id); const nsp=Object.keys(E.specials(id)).length+Object.keys(E.specialPcts(id)).length;
  h=h.replace(/<div class="kpis">[\s\S]*?<\/div>\s*<div class="grid2">/, `<div class="kpis">${UI.kpi('Credit limit',c.credit?UI.money(c.credit):'Cash only',E.termsLabel(r.terms)+' payment terms')}${UI.kpi('Outstanding',UI.money(r.outstanding),c.credit?Math.round(Math.max(0,r.outstanding)/c.credit*100)+'% of limit':'',null,c.credit&&r.outstanding>c.credit?'bad':'')}${UI.kpi('Overdue',UI.money(r.overdue),r.overdue?'Oldest '+r.oldestLate+' days late':'Nothing overdue','#dues',r.overdue?'bad':'')}${UI.kpi('Customer prices',c.disc?c.disc+'% off all items':nsp+' item'+(nsp===1?'':'s'),c.disc&&nsp?nsp+' item prices too':'', 'customer-pricing-'+id)}</div>
  <div class="grid2">`);
  h=h.replace('<dt>Category rate</dt>', `<dt>Payment terms</dt><dd>${esc(E.termsLabel(r.terms))}${c.terms==null?' (usual for '+esc(c.cat)+')':''}</dd>${c.tally?`<dt>Tally ledger</dt><dd>${esc(c.tally)}</dd>`:''}<dt>Discount on all items</dt><dd>${c.disc?c.disc+'% off selling price':'None'}</dd><dt>Category rate</dt>`);
  return h.replace(/<\/div>\s*$/, UI.duesCard(id)+'</div>');
};

/* ---------- customer form (adds payment terms, Tally ledger and discount) ---------- */
function custForm(c){
  const isNew=!c; const own=E.canCredit();
  c=c||(LS.ED&&LS.ED.customerDefaults?Object.assign({}, LS.ED.customerDefaults):{name:'',cat:'Restaurant',contact:'',phone:'',email:'',gstin:'',area:'',bill:'',ship:'Same as billing',credit:50000,portal:false,active:true});
  const tdays=isNew?null:E.termsDays(c);
  const req='<span class="req" aria-hidden="true">*</span>';
  UI.modal(isNew?'Add customer':'Edit '+c.name, `<form id="cf" data-submit="cust-save" class="form-grid">
   <label class="f wide">Business name ${req}<input name="name" value="${esc(c.name)}" required></label>
   <label class="f">Customer type ${req}<select name="cat">${Object.keys(LS.CAT_DISC).map(k=>`<option ${k===c.cat?'selected':''}>${esc(k)}</option>`).join('')}</select></label>
   <label class="f">Mobile number ${req}<input name="phone" value="${esc(c.phone)}" inputmode="tel" ${isNew?'required':''}></label>
   <label class="f">Contact person<input name="contact" value="${esc(c.contact)}"></label>
   <label class="f">Area<input name="area" value="${esc(c.area)}"></label>
   <label class="f">Email<input name="email" type="email" value="${esc(c.email)}"></label>
   <label class="f">GSTIN<input name="gstin" value="${esc(c.gstin)}" pattern="[0-9A-Za-z]{15}" title="15 characters"></label>
   <label class="f wide">Billing address<input name="bill" value="${esc(c.bill)}"></label>
   <label class="f wide">Delivery address<input name="ship" value="${esc(c.ship)}"></label>
   <fieldset class="wide fs"><legend>Credit and payment terms${own?'':' (set by the owner)'}</legend><div class="form-grid">
    <label class="f">Credit limit (₹)<input name="credit" type="number" min="0" step="1" value="${c.credit}" ${own?'':'disabled'}><span class="hint">0 means cash only</span></label>
    <label class="f">Payment terms<select name="terms" ${own?'':'disabled'}><option value="">Usual for the customer type</option>${E.TERMS.map(([d,l])=>`<option value="${d}" ${tdays===d&&c.terms!=null?'selected':''}>${esc(l)}</option>`).join('')}${c.terms!=null&&!E.TERMS.some(([d])=>d===+c.terms)?`<option value="${c.terms}" selected>${c.terms} days</option>`:''}</select><span class="hint">Sets each invoice's due date</span></label>
   </div></fieldset>
   <label class="f">Discount % on all items<input name="disc" type="number" min="0" max="90" step="0.01" value="${c.disc!=null?c.disc:''}" placeholder="None"><span class="hint">Off each item's selling price</span></label>
   <label class="f">Tally ledger name<input name="tally" value="${esc(c.tally||'')}" placeholder="If it differs in Tally"></label>
   <label class="tick"><input type="checkbox" name="portal" ${c.portal?'checked':''}>Portal access</label>
   <label class="tick"><input type="checkbox" name="active" ${c.active!==false?'checked':''}>Active</label>
   <p class="small muted wide"><span class="req">*</span> required</p>
  </form>`, `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="cf">${isNew?'Add customer':'Save'}</button>`);
  UI.state.cfId=isNew?null:c.id;
}
A['cust-edit']=el=>custForm(E.customer(el.dataset.id));
V.customerEdit=function(){ UI.after=()=>custForm(null); return V.customers(); };
A['cust-save']=f=>{ const d=UI.formData(f);
  const c={name:d.name.trim(),cat:d.cat,area:d.area,contact:d.contact,phone:d.phone.replace(/[\s\-]/g,''),email:d.email.trim(),gstin:d.gstin.toUpperCase().trim(),bill:d.bill,ship:d.ship||'Same as billing',portal:!!d.portal,active:!!d.active,tally:d.tally.trim()};
  if(!c.name) throw new Error('Business name is required');
  if(!UI.state.cfId && !c.phone) throw new Error('Mobile number is required');
  if(c.phone && !/^(\+?91|0)?[6-9]\d{9}$/.test(c.phone)) throw new Error('Enter a 10-digit mobile number');
  if(c.gstin && !/^\d{2}[A-Z0-9]{13}$/.test(c.gstin)) throw new Error('GSTIN should be 15 characters');
  if(d.credit!==undefined){ c.credit=+d.credit||0; c.terms=d.terms===''?null:+d.terms; }
  const disc=d.disc===''?null:+d.disc; if(disc!=null && (isNaN(disc)||disc<0||disc>90)) throw new Error('Discount must be between 0% and 90%');
  let id; if(UI.state.cfId){ id=UI.state.cfId; E.saveCustomer(Object.assign(c,{id})); } else id=E.saveCustomer(c,true);
  const cur=(E.customer(id)||{}).disc; let floored=0; if((cur==null?null:+cur)!==disc) floored=E.setCustDisc(id, disc).floored;
  UI.closeModal(); UI.toast('Customer saved'+(floored?'. '+floored+' item'+(floored===1?' stays':'s stay')+' at the minimum selling price':''),'ok'); UI.go('customer-'+id); UI.rerender(); };

/* ---------- receivables: everyone's dues ---------- */
UI.state.rcv={q:'',f:''}; UI.stateInit.push(()=>{ UI.state.rcv={q:'',f:''}; });
V.receivables=function(){
  const all=E.receivables().filter(r=>r.outstanding>0.004||r.advance); const T={o:0,od:0,w:0,b:{current:0,d30:0,d60:0,d90:0,d90p:0}};
  all.forEach(r=>{ T.o+=Math.max(0,r.outstanding); T.od+=r.overdue; T.w+=r.dueWeek; Object.keys(T.b).forEach(k=>T.b[k]+=r.buckets[k]); });
  const over=all.filter(r=>r.limit && r.outstanding>r.limit).length;
  const tot=Object.values(T.b).reduce((s,x)=>s+x,0)||1;
  return `<div class="page"><div class="ph"><div><h1>Dues and payments</h1><p class="sub">What customers owe, when it is due and what is overdue. Due dates come from each customer's payment terms.</p></div><div class="ph-a"><button class="btn" data-act="rcv-csv">${UI.icon('download')}Export</button></div></div>
   <div class="kpis">${UI.kpi('Outstanding',UI.money(T.o),all.length+' customers')}${UI.kpi('Overdue',UI.money(T.od),all.filter(r=>r.overdue>0).length+' customers',null,T.od?'bad':'good')}${UI.kpi('Due in 7 days',UI.money(T.w),'Not yet overdue')}${UI.kpi('Over credit limit',over,'customers',null,over?'warn':'')}</div>
   <div class="card"><div class="card-h"><h2>By age</h2></div><div class="aging">${[['current','Not yet due'],['d30','1–30 days late'],['d60','31–60 days late'],['d90','61–90 days late'],['d90p','Over 90 days late']].map(([k,l],i)=>`<div class="ag-${i}"><span class="muted small">${l}</span><b>${UI.money(T.b[k])}</b><i style="width:${Math.round(T.b[k]/tot*100)}%"></i></div>`).join('')}</div></div>
   <div class="toolbar"><input type="search" placeholder="Search customers" value="${esc(UI.state.rcv.q)}" data-on="rcv-q" data-live><select data-on="rcv-f">${[['','Everyone who owes'],['od','Overdue only'],['week','Due in 7 days'],['over','Over credit limit']].map(([k,l])=>`<option value="${k}" ${UI.state.rcv.f===k?'selected':''}>${l}</option>`).join('')}</select></div>
   <div id="rcv-list">${rcvTable(all)}</div></div>`;
};
function rcvRows(all){ const f=UI.state.rcv, q=f.q.toLowerCase();
  return (all||E.receivables().filter(r=>r.outstanding>0.004||r.advance)).filter(r=>(!q||(r.c.name+' '+r.c.area).toLowerCase().includes(q)) && (f.f!=='od'||r.overdue>0) && (f.f!=='week'||r.dueWeek>0) && (f.f!=='over'||(r.limit&&r.outstanding>r.limit))).sort((a,b)=>b.overdue-a.overdue||b.outstanding-a.outstanding); }
function rcvTable(all){ const rows=rcvRows(all);
  return rows.length?`<div class="tw"><table class="t"><thead><tr><th>Customer</th><th>Terms</th><th class="r">Outstanding</th><th class="r">Overdue</th><th>Oldest late</th><th class="r">Due in 7 days</th><th>Credit used</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td><a href="#customer-${r.c.id}"><b>${esc(r.c.name)}</b></a><div class="small muted">${esc(r.c.phone||'')}</div></td><td>${esc(E.termsLabel(r.terms))}</td><td class="r num">${r.advance?'<span class="good-t">Advance '+UI.money(r.advance)+'</span>':UI.money(r.outstanding)}</td><td class="r num">${r.overdue?`<b class="bad-t">${UI.money(r.overdue)}</b>`:'—'}</td><td>${r.overdue?r.oldestLate+' days':''}</td><td class="r num">${r.dueWeek?UI.money(r.dueWeek):''}</td><td>${r.limit?`<div class="meter ${r.outstanding>r.limit?'bad':''}"><i style="width:${Math.min(100,Math.max(0,Math.round(r.outstanding/r.limit*100)))}%"></i></div><span class="small muted">${Math.round(Math.max(0,r.outstanding)/r.limit*100)}% of ${UI.money(r.limit)}</span>`:'<span class="small muted">Cash only</span>'}</td><td>${UI.can('customers')?`<button class="btn sm" data-act="pay-open" data-id="${r.c.id}">Payment</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty"><p>No customers match.</p></div>'; }
ON['rcv-q']=UI.debounce(el=>{ UI.state.rcv.q=el.value; part('rcv-list',rcvTable()); });
ON['rcv-f']=el=>{ UI.state.rcv.f=el.value; part('rcv-list',rcvTable()); };
A['rcv-csv']=()=>{ const rows=[['Customer','Code','Phone','Invoice','Invoice date','Due date','Days late','Open amount','Payment terms (days)','Credit limit']];
  E.receivables().forEach(r=>r.items.forEach(i=>rows.push([r.c.name, r.c.id, r.c.phone||'', i.no, iso(i.date), iso(i.due), i.late, i.open.toFixed(2), r.terms, r.limit])));
  UI.csv('loopshift-dues', rows); };

/* ---------- customer pricing: fixed price or % off, and a % for all items ---------- */
V.customerPricing=function(param){
  const cid=param||UI.state.cpCust||''; UI.state.cpCust=cid; const c=cid&&E.customer(cid);
  const sel=`<select data-on="cp-cust"><option value="">Choose a customer</option>${E.customers().map(x=>`<option value="${x.id}" ${x.id===cid?'selected':''}>${esc(x.name)} (${esc(x.cat)})</option>`).join('')}</select>`;
  return `<div class="page"><div class="ph"><div><h1>Customer pricing</h1><p class="sub">A customer's price for an item: the item price set here (fixed ₹ or % off), else their discount on all items, else their customer type's rate, else the selling price. Never below the minimum selling price.</p></div></div>
  <div class="toolbar">${sel}${cid?`<input type="search" id="cp-q" placeholder="Search products" value="${esc(UI.state.cp.q)}" data-on="cp-q" data-live><label class="tick"><input type="checkbox" data-on="cp-only" ${UI.state.cp.only?'checked':''}>This customer's items only</label>`:''}</div>
  ${c?`<div class="card cp-all"><div><b>Discount on all items</b><div class="small muted">Off each item's selling price, for every channel and on invoices. Item prices below come first.</div></div><div class="cp-all-in"><input class="num-in" type="number" min="0" max="90" step="0.01" value="${c.disc!=null?c.disc:''}" placeholder="None" data-on="cp-disc" aria-label="Discount percent on all items"><span>% off</span></div></div>`:''}
  <div id="cp-list">${cid?cpTable(cid):'<div class="empty"><p>Choose a customer to see and set their prices.</p></div>'}</div></div>`;
};
function cpTable(cid){
  const c=E.customer(cid); const sp=E.specials(cid), pc=E.specialPcts(cid); const d=E.catDisc()[c.cat]||0;
  let list=UI.searchProducts(UI.state.cp.q); if(UI.state.cp.only) list=list.filter(p=>E.inCustItems(cid,p.sku));
  list=list.slice(0,80);
  return `<div class="tw"><table class="t"><thead><tr><th></th><th>Product</th><th class="r">Selling price</th><th class="r">${c.disc?'All items '+c.disc+'% off':esc(c.cat)+' rate ('+d+'%)'}</th><th class="r">Item price ₹</th><th class="r">or % off</th><th class="r">Charged</th></tr></thead><tbody>${list.map(p=>{const pr=E.priceFor(cid,p.sku);const cr=c.disc?E.pctPrice(p.sku,c.disc):Math.round(p.price*(1+d/100)*100)/100;const has=sp[p.sku]!=null||pc[p.sku]!=null;
   return `<tr><td>${UI.thumb(p,28)}</td><td>${esc(p.name)}<div class="muted small sku">${p.sku}</div></td><td class="r num">${UI.m2(p.price)}<div class="muted small">min ${UI.m2(E.basePrice(p.sku))}</div></td><td class="r num">${UI.m2(Math.max(cr,E.basePrice(p.sku)))}</td>
   <td class="r"><input class="num-in" type="number" step="0.01" placeholder="—" value="${sp[p.sku]!=null?sp[p.sku]:''}" data-on="cp-set" data-sku="${p.sku}" aria-label="Fixed price for ${esc(p.name)}"></td>
   <td class="r"><input class="num-in pct" type="number" step="0.01" min="0" max="90" placeholder="—" value="${pc[p.sku]!=null?pc[p.sku]:''}" data-on="cp-pct" data-sku="${p.sku}" aria-label="Percent off for ${esc(p.name)}">${has?`<button class="icon-btn" data-act="cp-clear" data-sku="${p.sku}" title="Remove item price">${UI.icon('x')}</button>`:''}</td>
   <td class="r num"><b>${UI.m2(pr.price)}</b><div class="small ${pr.floored?'warn-t':'muted'}">${esc(pr.floored?'Minimum price; '+(pr.rule||'discount')+' would be '+UI.m2(pr.wanted||0):pr.source)}</div></td></tr>`}).join('')}</tbody></table></div>`;
}
const redraw=()=>part('cp-list',cpTable(UI.state.cpCust));
ON['cp-cust']=el=>UI.go(el.value?'customer-pricing-'+el.value:'customer-pricing');
ON['cp-q']=UI.debounce(el=>{ UI.state.cp.q=el.value; redraw(); });
ON['cp-only']=el=>{ UI.state.cp.only=el.checked; redraw(); };
ON['cp-set']=el=>{ const v=el.value; try{ if(v==='' && E.specialPcts(UI.state.cpCust)[el.dataset.sku]!=null) return; E.setSpecial(UI.state.cpCust, el.dataset.sku, v===''?null:+v); UI.toast(v===''?'Item price removed':'Item price saved','ok'); }catch(e){ UI.toast(e.message,'bad'); } redraw(); };
ON['cp-pct']=el=>{ const v=el.value; try{ if(v===''){ if(E.specialPcts(UI.state.cpCust)[el.dataset.sku]==null) return; E.setSpecialPct(UI.state.cpCust, el.dataset.sku, null); UI.toast('Item discount removed','ok'); } else { E.setSpecialPct(UI.state.cpCust, el.dataset.sku, +v); UI.toast(v+'% off saved','ok'); } }catch(e){ UI.toast(e.message,'bad'); } redraw(); };
ON['cp-disc']=el=>{ const v=el.value; try{ const r=E.setCustDisc(UI.state.cpCust, v===''?null:+v); UI.toast(v===''?'Discount on all items removed':v+'% off all items saved'+(r.floored?'. '+r.floored+' item'+(r.floored===1?' stays':'s stay')+' at the minimum selling price':''),'ok'); }catch(e){ UI.toast(e.message,'bad'); } redraw(); };
A['cp-clear']=el=>{ const cid=UI.state.cpCust, sku=el.dataset.sku; if(E.specials(cid)[sku]!=null) E.setSpecial(cid, sku, null); if(E.specialPcts(cid)[sku]!=null) E.setSpecialPct(cid, sku, null); redraw(); };
})();
