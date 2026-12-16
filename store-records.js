/* LoopShift Commerce: turns the app's data into database rows and back.
   Each row is [kind, id, data]. Kinds: product, customer, order, movement, special, specialPct, custItems,
   vendor, po, learning, audit, setting (cfg, roles, org, groups, tally, tallyLog, counters). The app keeps the company profile, logo and item groups
   in cfg; here they are saved as the org and groups settings. Saving only sends the rows that changed since the last save.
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
  for(const cid in (st.specialPct||{})) for(const sku in st.specialPct[cid]){ const v=st.specialPct[cid][sku]; if(v!=null) add('specialPct', cid+'|'+sku, {cust:cid, sku, pct:v}); }
  for(const cid in (st.custItems||{})) add('custItems', cid, {cust:cid, items:st.custItems[cid]||{}});
  (st.vendors||[]).forEach(v=>add('vendor', v.id, v));
  (st.pos||[]).forEach(p=>add('po', p.id, p));
  (st.learn||[]).forEach((l,i)=>add('learning', 'l'+pad(i+1, 6), l));
  // audit is newest first and capped, so key it by time to keep ids stable
  const seen = {};
  (st.audit||[]).slice().reverse().forEach(a=>{ const k=pad(a.ts||0, 14); seen[k]=(seen[k]||0)+1; add('audit', k+'-'+seen[k], a); });
  // company profile and logo go in the 'org' setting, item groups in 'groups', so each needs its own permission
  const cfg=Object.assign({}, st.cfg||{}); const org=Object.assign({}, st.org||{});
  if(cfg.org!==undefined){ org.profile=cfg.org; delete cfg.org; } if(cfg.orgLogo!==undefined){ org.logo=cfg.orgLogo; delete cfg.orgLogo; }
  const groups=cfg.groups; delete cfg.groups;
  add('setting', 'cfg', cfg);
  add('setting', 'roles', Object.assign({}, st.roles||{}));
  if(Object.keys(org).length) add('setting', 'org', org);
  if(groups) add('setting', 'groups', {list:groups});
  // Tally connection settings and its sync log need the tally permission, so they are settings of their own
  if(st.tally) add('setting', 'tally', Object.assign({}, st.tally));
  if(st.tallyLog && st.tallyLog.length) add('setting', 'tallyLog', {list:st.tallyLog});
  add('setting', 'counters', {nextOrderNumber:st.seq, nextReceiptNumber:st.grn, nextAdjustmentNumber:st.adj, startedAt:st.t0, aliases:st.aliases||{}, nextVendor:st.venSeq, nextPO:st.poSeq, nextPayment:st.paySeq, nextGroup:st.groupSeq});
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
  list('specialPct').forEach(s=>{ st.specialPct=st.specialPct||{}; (st.specialPct[s.cust]=st.specialPct[s.cust]||{})[s.sku]=s.pct; });
  list('custItems').forEach(c=>{ st.custItems=st.custItems||{}; st.custItems[c.cust]=c.items||{}; });
  st.vendors = list('vendor'); st.pos = list('po');
  st.learn = list('learning');
  st.audit = list('audit').reverse();
  const set = {}; (by.setting||[]).forEach(([id,d])=>set[id]=d);
  st.cfg = set.cfg||{};
  st.roles = set.roles||{};
  if(set.org){ const o=Object.assign({}, set.org); if(o.profile!==undefined){ st.cfg.org=o.profile; delete o.profile; } if(o.logo!==undefined){ st.cfg.orgLogo=o.logo; delete o.logo; } if(Object.keys(o).length) st.org=o; }
  if(set.groups && Array.isArray(set.groups.list)) st.cfg.groups=set.groups.list;
  if(set.tally) st.tally=set.tally;
  if(set.tallyLog && Array.isArray(set.tallyLog.list)) st.tallyLog=set.tallyLog.list;
  const k = set.counters||{};
  st.seq = +k.nextOrderNumber||null; st.grn = +k.nextReceiptNumber||null; st.adj = +k.nextAdjustmentNumber||null; st.t0 = +k.startedAt||null; st.aliases = k.aliases||{};
  ['venSeq','nextVendor','poSeq','nextPO','paySeq','nextPayment','groupSeq','nextGroup'].reduce((a,x,i,arr)=>{ if(i%2===0 && k[arr[i+1]]!=null) st[x]=+k[arr[i+1]]; return a; }, 0);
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
