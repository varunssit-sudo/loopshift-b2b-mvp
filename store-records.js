/* LoopShift Commerce: turns the app's data into database rows and back.
   Each row is [kind, id, data]. Kinds: product, customer, order, movement, special, learning,
   audit, setting (cfg, roles, org, counters). Saving only sends the rows that changed since the last save.
   Photos of handwritten notes are not stored. */
(function(root){
'use strict';
const pad = (n, w)=>String(n).padStart(w, '0');

function fromState(st){
  const rows = [];
  const add = (kind, id, data)=>rows.push([kind, String(id), data]);
  (st.newProducts||[]).forEach(p=>{ const d=Object.assign({}, p, (st.prodOv||{})[p.sku]||{}); add('product', p.sku, d); });
  (st.newCustomers||[]).forEach(c=>{ const d=Object.assign({}, c, (st.custOv||{})[c.id]||{}); add('customer', c.id, d); });
  Object.values(st.orders||{}).forEach(o=>{ const d=Object.assign({}, o); delete d.image; add('order', o.id, d); });
  (st.txns||[]).forEach((t,i)=>{ const d=Object.assign({}, t); delete d.id; add('movement', 'm'+pad(i+1, 7), d); });
  for(const cid in (st.special||{})) for(const sku in st.special[cid]){ const v=st.special[cid][sku]; if(v!=null) add('special', cid+'|'+sku, {cust:cid, sku, price:v}); }
  (st.learn||[]).forEach((l,i)=>add('learning', 'l'+pad(i+1, 6), l));
  // audit is newest first and capped, so key it by time to keep ids stable
  const seen = {};
  (st.audit||[]).slice().reverse().forEach(a=>{ const k=pad(a.ts||0, 14); seen[k]=(seen[k]||0)+1; add('audit', k+'-'+seen[k], a); });
  add('setting', 'cfg', Object.assign({}, st.cfg||{}));
  add('setting', 'roles', Object.assign({}, st.roles||{}));
  if(st.org) add('setting', 'org', Object.assign({}, st.org));
  add('setting', 'counters', {nextOrderNumber:st.seq, nextReceiptNumber:st.grn, nextAdjustmentNumber:st.adj, startedAt:st.t0, aliases:st.aliases||{}});
  return rows;
}

function toState(rows){
  const st = {v:1, mode:'live', orders:{}, newOrderIds:[], txns:[], prodOv:{}, newProducts:[], custOv:{}, newCustomers:[], special:{}, aliases:{}, cfg:{}, audit:[], learn:[]};
  const by = {};
  rows.forEach(([k,id,d])=>{ (by[k]=by[k]||[]).push([id,d]); });
  const list = k=>(by[k]||[]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(x=>x[1]);
  st.newProducts = list('product');
  st.newCustomers = list('customer');
  list('order').forEach(o=>{ if(!o.lines) o.lines=[]; if(!o.hist) o.hist=[]; st.orders[o.id]=o; });
  st.newOrderIds = Object.keys(st.orders);
  st.txns = list('movement');
  list('special').forEach(s=>{ (st.special[s.cust]=st.special[s.cust]||{})[s.sku]=s.price; });
  st.learn = list('learning');
  st.audit = list('audit').reverse();
  const set = {}; (by.setting||[]).forEach(([id,d])=>set[id]=d);
  st.cfg = set.cfg||{};
  st.roles = set.roles||{};
  if(set.org) st.org = set.org;
  const k = set.counters||{};
  st.seq = +k.nextOrderNumber||null; st.grn = +k.nextReceiptNumber||null; st.adj = +k.nextAdjustmentNumber||null; st.t0 = +k.startedAt||null; st.aliases = k.aliases||{};
  const maxNum = (arr, re)=>arr.reduce((m,x)=>{ const r=re.exec(x||''); return r?Math.max(m,+r[1]+1):m; }, 0);
  st.seq = Math.max(st.seq||10001, maxNum(st.newOrderIds, /^ORD-(\d+)$/));
  st.grn = Math.max(st.grn||1, maxNum(st.txns.map(t=>t.ref), /^GRN-(\d+)$/));
  st.adj = Math.max(st.adj||1000, maxNum(st.txns.map(t=>t.ref), /^ADJ-(\d+)$/));
  return st;
}

/* What changed between two snapshots: last = Map of "kind|id" -> JSON text. */
function snapshot(rows){ const m = new Map(); rows.forEach(([k,id,d])=>m.set(k+'\u0000'+id, JSON.stringify(d))); return m; }
function diff(last, rows){
  const now = snapshot(rows), upserts = [], deletes = [];
  rows.forEach(r=>{ const key=r[0]+'\u0000'+r[1]; if(last.get(key)!==now.get(key)) upserts.push(r); });
  last.forEach((v,key)=>{ if(!now.has(key)){ const i=key.indexOf('\u0000'); deletes.push([key.slice(0,i), key.slice(i+1)]); } });
  return {upserts, deletes, next: now};
}

const api = {fromState, toState, snapshot, diff};
if(typeof module!=='undefined' && module.exports) module.exports = api;
else { root.LS = root.LS || {}; root.LS.Records = api; }
})(typeof window!=='undefined' ? window : globalThis);
