/* LoopShift Commerce: each customer's item list (staff) and Order again on the customer portal. */
(function(){
'use strict';
const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V, A=UI.A, ON=UI.on, esc=UI.esc;
const part=(id,html)=>{ const el=document.getElementById(id); if(el) el.innerHTML=html; };
const short=ts=>ts?new Date(ts).toLocaleDateString('en-IN',{day:'numeric',month:'short'}):'';
const qtxt=(q,p)=>UI.q(q)+' '+esc(p.sellUnit||'');

/* ---------- staff: the customer's items ---------- */
UI.custItemsCard = function(cid){
  const list=E.custItems(cid); const can=UI.can('customers');
  const hist=E.custHistory(cid, 90); const notIn=Object.keys(hist).filter(s=>E.product(s) && E.product(s).active!==false && !E.inCustItems(cid,s));
  return `<div class="card" id="cust-items"><div class="card-h"><h2>Items for this customer <span class="muted small">(${list.length})</span></h2><div class="card-a">${can&&notIn.length?`<button class="btn sm" data-act="ci-add-hist" data-id="${cid}" title="Items they ordered in the last 90 days">Add ${notIn.length} ordered item${notIn.length===1?'':'s'}</button>`:''}${can?`<button class="btn sm primary" data-act="ci-pick" data-id="${cid}">${UI.icon('plus')}Add items</button>`:''}<a class="btn sm" href="#customer-pricing-${cid}">Set prices</a></div></div>
   ${list.length?`<div class="tw"><table class="t compact"><thead><tr><th></th><th>Item</th><th class="r">Selling price</th><th class="r">Their price</th><th>Last ordered</th><th></th></tr></thead><tbody>${list.map(x=>{const p=E.product(x.sku), pr=E.priceFor(cid,x.sku);
     return `<tr><td>${UI.thumb(p,28)}</td><td><a href="#product-${p.sku}">${esc(p.name)}</a><div class="muted small sku">${p.sku}${p.active===false?' · inactive':''}</div></td><td class="r num">${UI.m2(p.price)}</td><td class="r num"><b>${UI.m2(pr.price)}</b><div class="small ${pr.floored?'warn-t':'muted'}">${esc(pr.floored?'Minimum price':pr.source)}</div></td><td class="small">${x.count?`${short(x.lastTs)} · ${qtxt(x.lastQty,p)}<div class="muted">${x.count} order${x.count===1?'':'s'}</div>`:'<span class="muted">Not yet</span>'}</td><td>${can?`<button class="icon-btn" data-act="ci-rm" data-id="${cid}" data-sku="${p.sku}" title="Remove from this customer's items">${UI.icon('x')}</button>`:''}</td></tr>`;}).join('')}</tbody></table></div>`
   :`<p class="muted">No items yet. Add the items this customer buys, from the full item list. They show first on the customer's portal, and you can give each one its own price.</p>`}
   <p class="small muted">An item with its own price for this customer is always on this list. Removing an item also removes its own price.</p></div>`;
};
const baseCustomer=V.customer;
V.customer=function(id){ const h=baseCustomer(id); if(!E.customer(id)||id==='C000') return h; return h.replace(/<\/div>\s*$/, UI.custItemsCard(id)+'</div>'); };

A['ci-add-hist']=el=>{ const cid=el.dataset.id; const hist=E.custHistory(cid,90); const n=E.addCustItems(cid, Object.keys(hist).filter(s=>E.product(s) && E.product(s).active!==false)); UI.toast(n+' item'+(n===1?'':'s')+' added','ok'); UI.rerender(); };
A['ci-rm']=el=>{ const cid=el.dataset.id, sku=el.dataset.sku, p=E.product(sku); const own=E.specials(cid)[sku]!=null||E.specialPcts(cid)[sku]!=null;
  UI.modal('Remove '+p.name+'?', `<p>${esc(p.name)} comes off ${esc(E.customer(cid).name)}'s item list.${own?' Its own price for this customer is removed too, so they pay their usual rate.':''} They can still order it from the full catalogue.</p>`,
   `<button class="btn" data-act="close-modal">Keep it</button><button class="btn danger" data-act="ci-rm-ok" data-id="${cid}" data-sku="${sku}">Remove</button>`); };
A['ci-rm-ok']=el=>{ E.removeCustItem(el.dataset.id, el.dataset.sku); UI.closeModal(); UI.toast('Item removed','ok'); UI.rerender(); };

/* picker: search the item list and tick several */
UI.state.ci={q:'',cat:'',sel:[],cid:''};
A['ci-pick']=el=>{ const cid=el.dataset.id; UI.state.ci={q:'',cat:'',sel:[],cid};
  UI.modal('Add items for '+E.customer(cid).name, `<div class="toolbar"><input type="search" placeholder="Search by name or SKU" data-on="ci-q" data-live autofocus><select data-on="ci-cat"><option value="">All categories</option>${E.cats().map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>${E.groups&&E.groups().length?`<select data-on="ci-grp"><option value="">All item groups</option>${E.groups().map(g=>`<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select>`:''}</div><div id="ci-res" class="pick-list">${ciList()}</div>`,
   `<span class="muted small" id="ci-n">Nothing ticked</span><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="ci-add">Add ticked items</button>`); };
function ciList(){ const s=UI.state.ci; let list=UI.searchProducts(s.q,{cat:s.cat}).filter(p=>p.active!==false && (!s.grp || p.group===s.grp)); const have=list.filter(p=>E.inCustItems(s.cid,p.sku)).length;
  list=list.slice(0,100);
  return list.length?`<table class="t compact"><tbody>${list.map(p=>{const inL=E.inCustItems(s.cid,p.sku);return `<tr><td><input type="checkbox" data-on="ci-tick" data-sku="${p.sku}" ${inL?'checked disabled':s.sel.includes(p.sku)?'checked':''} aria-label="${esc(p.name)}"></td><td>${UI.thumb(p,28)}</td><td>${esc(p.name)}<div class="muted small sku">${p.sku} · ${esc(p.sellUnit)}${p.brand?' · '+esc(p.brand):''}</div></td><td class="r num">${UI.m2(p.price)}</td><td class="small muted">${inL?'Already on the list':''}</td></tr>`;}).join('')}</tbody></table>${have?'':''}`:'<p class="muted">No items match.</p>'; }
const ciRedraw=()=>part('ci-res',ciList());
ON['ci-q']=UI.debounce(el=>{ UI.state.ci.q=el.value; ciRedraw(); },150);
ON['ci-cat']=el=>{ UI.state.ci.cat=el.value; ciRedraw(); };
ON['ci-grp']=el=>{ UI.state.ci.grp=el.value; ciRedraw(); };
ON['ci-tick']=el=>{ const s=UI.state.ci.sel, i=s.indexOf(el.dataset.sku); if(el.checked&&i<0) s.push(el.dataset.sku); if(!el.checked&&i>=0) s.splice(i,1); const n=document.getElementById('ci-n'); if(n) n.textContent=s.length?s.length+' ticked':'Nothing ticked'; };
A['ci-add']=()=>{ const s=UI.state.ci; if(!s.sel.length){ UI.toast('Tick at least one item','bad'); return; } const n=E.addCustItems(s.cid, s.sel); UI.closeModal(); UI.toast(n+' item'+(n===1?'':'s')+' added','ok'); UI.rerender(); };

/* ---------- portal: Order again on the landing page ---------- */
const inCart=sku=>UI.state.cart.find(l=>l.sku===sku);
function addToCart(lines){ let n=0; lines.forEach(l=>{ const ex=inCart(l.sku); if(ex) ex.q=Math.max(ex.q, l.q); else { UI.state.cart.push({sku:l.sku, q:l.q}); n++; } }); return n; }
UI.reorderStrip = function(c){
  if(UI.state.shop.q || UI.state.shop.cat) return '';
  const past=E.orders().filter(o=>o.cust===c.id && o.st!=='Cancelled' && o.st!=='Draft').sort((a,b)=>b.ts-a.ts).slice(0,3);
  const hist=E.custHistory(c.id); const listed=E.custItems(c.id);
  const seen=new Set(); const items=[];
  listed.concat(Object.values(hist).sort((a,b)=>b.count-a.count || b.lastTs-a.lastTs)).forEach(x=>{ const p=E.product(x.sku); if(!p || p.active===false || seen.has(x.sku)) return; seen.add(x.sku); items.push(Object.assign({}, hist[x.sku]||{}, {sku:x.sku})); });
  const top=items.slice(0,12);
  if(!past.length && !top.length) return '';
  const withQty=top.filter(x=>x.lastQty>0);
  return `${past.length?`<div class="card reorder"><div class="card-h"><h2>Order again</h2><div class="card-a"><a class="btn sm" href="#my-orders">All my orders</a></div></div>
    <div class="ro-list">${past.map(o=>{const t=E.orderTotals(o);const names=o.lines.slice(0,3).map(l=>{const p=E.product(l.sku);return p?p.name:l.sku;});return `<div class="ro-row"><div class="ro-main"><b>${short(o.ts)} · ${o.lines.length} item${o.lines.length===1?'':'s'}</b><div class="small muted">${esc(names.join(', '))}${o.lines.length>3?' and '+(o.lines.length-3)+' more':''}</div></div><span class="num">${UI.money(t.total)}</span>${UI.stChip(o.st)}<a class="btn sm" href="#my-order-${o.id}">View</a><button class="btn sm primary" data-act="reorder" data-id="${o.id}">${UI.icon('plus')}Reorder</button></div>`;}).join('')}</div></div>`:''}
   ${top.length?`<div class="card"><div class="card-h"><h2>Your items</h2><div class="card-a">${withQty.length?`<button class="btn sm" data-act="ro-all">Add all at last quantities</button>`:''}</div></div><div class="ro-items">${top.map(x=>roItem(c.id,x)).join('')}</div></div>`:''}
   <h2 class="sec-h">All products</h2>`;
};
function roItem(cid,x){ const p=E.product(x.sku), pr=E.priceFor(cid,x.sku), l=inCart(x.sku), A_=E.bal(p.sku).A;
  return `<div class="ro-item">${UI.thumb(p,48)}<div class="ro-main"><b>${esc(p.name)}</b><div class="small"><b class="num">${UI.m2(pr.price)}</b> <span class="muted">/ ${esc(p.sellUnit)}</span>${pr.list>pr.price+0.004?` <span class="strike muted">${UI.m2(pr.list)}</span>`:''}</div><div class="small muted">${x.lastTs?'Last ordered '+short(x.lastTs)+' · '+qtxt(x.lastQty,p):'On your list'}${A_>0?'':' · <span class="bad-t">Out of stock</span>'}</div></div>
   ${l?`<div class="stepper"><button data-act="cart-dec" data-sku="${p.sku}" aria-label="Less">${UI.icon('minus')}</button><input type="number" value="${l.q}" min="0" data-on="cart-q" data-sku="${p.sku}" aria-label="Quantity"><button data-act="cart-inc" data-sku="${p.sku}" aria-label="More">${UI.icon('plus')}</button></div>`:`<button class="btn sm primary" data-act="ro-add" data-sku="${p.sku}" data-q="${x.lastQty||1}">${UI.icon('plus')}Add${x.lastQty>1?' '+UI.q(x.lastQty):''}</button>`}</div>`; }
A['reorder']=el=>{ const r=E.reorderLines(el.dataset.id); const n=addToCart(r.lines); UI.toast((r.lines.length?r.lines.length+' item'+(r.lines.length===1?'':'s')+' in your cart':'Nothing to add')+(r.skipped.length?'. No longer sold: '+r.skipped.join(', '):''), r.skipped.length?'warn':'ok'); UI.go('cart'); };
A['ro-add']=el=>{ addToCart([{sku:el.dataset.sku, q:+el.dataset.q||1}]); UI.rerender(); };
A['ro-all']=()=>{ const c=E.customer(E.session().cust); const hist=E.custHistory(c.id); const lines=Object.values(hist).filter(x=>x.lastQty>0 && E.product(x.sku) && E.product(x.sku).active!==false).sort((a,b)=>b.count-a.count).slice(0,12).map(x=>({sku:x.sku,q:x.lastQty}));
  const n=addToCart(lines); UI.toast(lines.length+' item'+(lines.length===1?'':'s')+' in your cart','ok'); UI.rerender(); };

/* a Reorder button on the customer's own order page */
const baseOrder=V.order;
V.order=function(id){ let h=baseOrder(id); if(E.session().role!=='Customer portal') return h; const o=E.order(id); if(!o || o.cust!==E.session().cust) return h;
  const b=`<button class="btn primary" data-act="reorder" data-id="${o.id}">${UI.icon('plus')}Reorder</button>`;
  return h.includes('<div class="ph-a">')?h.replace('<div class="ph-a">','<div class="ph-a">'+b):h.replace(/(<div class="ph">[\s\S]*?<\/div>)/, '$1<div class="ph-a">'+b+'</div>'); };
})();
