/* LoopShift B2B Commerce MVP: the one engine behind every ordering channel.
   Orders from the staff desk, handwritten uploads and the customer portal all go
   through E.createOrder, the same pricing, the same reservations and the same
   fulfilment steps. Inventory is a transaction ledger; stock is never edited directly. */
(function(){
'use strict';
const LS = window.LS;
const E = LS.E = {};
const KEY = LS.ED.stateKey; // each edition keeps its own browser data, so both can share one web address
const DAY = 864e5;

/* ---------------- configuration defaults ---------------- */
const DEFAULT_CFG = {
  company:LS.ED.company, gstState:'Jharkhand',
  reviewDays:30, fastPct:60, mediumPct:25,          // movement classes by % of days with sales
  safetyDays:3, reviewCycleDays:7, excessDays:60, risingFactor:1.5, risingWindow:14,
  minHistoryDays:21,
  staffAutoConfirm:true, portalApproval:true, uploadNeedsReview:true,
  creditCheck:'warn',                               // warn | block
  reservationHours:48,
  confHigh:0.85, confLow:0.6,                       // AI confidence bands
  learnOn:true, learnAuto:2, learnSimilar:80,       // handwriting learning: fixes before it links itself, % similarity
  aiModel:'claude-opus-5-5'
};
const DEFAULT_USERS = [
  {id:'U1',name:'Varun',role:'Owner'},
  {id:'U2',name:'Anita Verma',role:'Sales desk'},
  {id:'U3',name:'Ramesh Oraon',role:'Warehouse'},
  {id:'U4',name:'Sunil Mahato',role:'Warehouse'},
  {id:'U5',name:'Priya Jha',role:'Inventory manager'}
];
/* ---------------- permissions ----------------
   The owner is the super user: every permission, plus users and roles, which only owners manage.
   Every other role is a set of the permissions below, which the owner can change, and the owner
   can also give one person their own set. The same list is checked by the database
   (supabase/schema.sql), so keep the two in step. */
E.PERMS = [
  ['dashboard','Dashboard','See the dashboard'],
  ['orders_view','Orders','See orders'],
  ['orders_create','Orders','Create orders and upload handwritten notes'],
  ['orders_review','Orders','Review handwritten orders and teach the reader'],
  ['orders_price','Orders','Change the price on an order line'],
  ['orders_approve','Orders','Confirm and approve orders'],
  ['orders_credit','Orders','Approve orders over a credit limit'],
  ['orders_cancel','Orders','Cancel or reject orders and release stock'],
  ['warehouse_pick','Warehouse','Pick and verify orders'],
  ['warehouse_dispatch','Warehouse','Pack, dispatch and mark delivered'],
  ['products_view','Products and prices','See products and price lists'],
  ['products_edit','Products and prices','Add and edit products'],
  ['prices_edit','Products and prices','Change list prices, minimum prices, category rates and customer prices'],
  ['customers_view','Customers','See customers'],
  ['customers_edit','Customers','Add and edit customers and credit limits'],
  ['inventory_view','Inventory','See stock, movements and reservations'],
  ['inventory_adjust','Inventory','Adjust stock and record goods received'],
  ['intel','Inventory','Inventory intelligence'],
  ['reports','Reports','See reports'],
  ['import','Data','Bulk import products, customers, stock and orders'],
  ['export','Data','Download data as Excel or CSV files'],
  ['org','Administration','Edit the organization profile'],
  ['config','Administration','Change configuration'],
  ['audit','Administration','See audit logs']
].map(([k,g,l])=>({k,g,l}));
const ALL_PERMS = E.PERMS.map(p=>p.k);
E.ALL_PERMS = ALL_PERMS;
const BUILTIN_ROLES = {
  'Sales desk':{desc:'Orders, customers, prices and the review queue',
    perms:['dashboard','orders_view','orders_create','orders_review','orders_price','orders_approve','orders_cancel','products_view','products_edit','prices_edit','customers_view','customers_edit','inventory_view','reports','import','export']},
  'Inventory manager':{desc:'Stock, adjustments, receipts and inventory intelligence',
    perms:['dashboard','products_view','products_edit','prices_edit','inventory_view','inventory_adjust','intel','reports','import','export']},
  'Warehouse':{desc:'Picking, verification, packing and dispatch',
    perms:['warehouse_pick','warehouse_dispatch','inventory_view','export']}
};
E.BUILTIN_ROLES = BUILTIN_ROLES;
E.ROLES = { // kept for older screens: descriptions only
  'Owner':{desc:'Everything, including configuration, users and roles'},
  'Sales desk':{desc:BUILTIN_ROLES['Sales desk'].desc},
  'Inventory manager':{desc:BUILTIN_ROLES['Inventory manager'].desc},
  'Warehouse':{desc:BUILTIN_ROLES['Warehouse'].desc},
  'Customer portal':{desc:'A customer browsing, ordering and uploading for their own account'}
};
E.STATUSES = ['Draft','Pending approval','Confirmed','Picking','Picked','Packed','Dispatched','Delivered','Cancelled'];
const LIVE = new Set(['Confirmed','Picking','Picked','Packed']);
E.LIVE = LIVE;

let st, W, pmap, cmap, omap, bal, bySku, demandIdx, intelCache, nowFn = ()=>Date.now();

/* ---------------- persistence ---------------- */
function blankState(anchor){
  return {v:1, anchor, orders:{}, newOrderIds:[], txns:[], prodOv:{}, newProducts:[], custOv:{}, newCustomers:[],
    special:{}, aliases:{}, cfg:{}, audit:[], seq:null, grn:null, adj:1000, users:null, session:{user:'U1',role:'Owner',cust:'C001'}};
}
function save(){
  if(st && st.mode==='live'){ if(E.onSave) try{ E.onSave(); }catch(e){ console.warn('save hook failed',e); } return; }
  try{ localStorage.setItem(KEY, JSON.stringify(st)); }catch(e){ console.warn('save failed',e); }
}
E.save = save;
function changed(){ return st.newOrderIds.length || Object.keys(st.orders).length || st.txns.length || Object.keys(st.prodOv).length || st.newProducts.length || Object.keys(st.custOv).length || Object.keys(st.special).length; }

E.load = function(){
  const today = LS.dayKey(new Date());
  try{ st = JSON.parse(localStorage.getItem(KEY)||'null'); }catch(e){ st = null; }
  if(!st || st.v!==1) st = blankState(today);
  if(st.anchor!==today && !changed()){ const s=st.session, c=st.cfg, l=st.learn, us=st.users, ro=st.roles; st = blankState(today); st.session=s; st.cfg=c; st.learn=l; st.users=us; if(ro) st.roles=ro; }
  build();
  save();
};
/* Live mode: a real business signed in to the shared database. No sample data, no demo refresh;
   everything is kept in st (new* lists, orders, txns) and saved through E.onSave. */
E.liveBlank = function(meta){
  const today = LS.dayKey(new Date());
  const st0 = blankState(today); st0.mode='live'; st0.t0 = Date.now(); st0.seq=10001; st0.grn=1;
  st0.newCustomers=[{id:'C000',name:'Cash / Walk-in Customer',cat:'Walk-in',contact:'Counter sale',phone:'',email:'',gstin:'',area:'Counter',bill:'Counter sale, no address',ship:'Collected at warehouse',credit:0,outstanding:0,portal:false,active:true}];
  st0.cfg = {company:(meta&&meta.company)||''}; st0.learn=[];
  return st0;
};
E.loadLive = function(state, session){
  st = state; st.mode='live'; st.v=1; st.anchor = LS.dayKey(new Date());
  ['orders','special','prodOv','custOv','aliases','cfg'].forEach(k=>{ if(!st[k]||typeof st[k]!=='object') st[k]={}; });
  ['newOrderIds','txns','newProducts','newCustomers','audit'].forEach(k=>{ if(!Array.isArray(st[k])) st[k]=[]; });
  if(!st.learn) st.learn=[];
  if(st.seq==null) st.seq=10001; if(st.grn==null) st.grn=1; if(st.adj==null) st.adj=1000;
  if(!st.t0) st.t0 = Math.min(Date.now(), ...st.txns.map(t=>t.ts), ...Object.values(st.orders).map(o=>o.ts));
  st.newOrderIds = Object.keys(st.orders);
  st.session = Object.assign({cust:'C000'}, session||{});
  if(session && session.users) { st.users = session.users; delete st.session.users; }
  build();
};
E.isLive = ()=> !!(st && st.mode==='live');
E.state = ()=>st;
E.reset = function(){
  if(st.mode==='live') throw new Error('Refresh is only for the demo'); const s=st.session, c=st.cfg, l=st.learn, us=st.users, ro=st.roles; st = blankState(LS.dayKey(new Date())); st.session=s; st.cfg=c; st.learn=l; st.users=us; if(ro) st.roles=ro; build(); log('Reset demo data','All demo orders, stock and edits regenerated'); save(); };
E.isStale = ()=> st.mode!=='live' && st.anchor!==LS.dayKey(new Date());
E.anchor = ()=>st.anchor;

function build(){
  W = st.mode==='live'
    ? {anchor:st.anchor, products:[], customers:[], orders:[], txns:[], special:{}, days:0, t0:st.t0, nextSeq:st.seq, nextGrn:st.grn}
    : LS.generate(st.anchor);
  W.products = W.products.concat(st.newProducts.map(p=>Object.assign({},p)));
  W.products.forEach(p=>{ if(st.prodOv[p.sku]) Object.assign(p, st.prodOv[p.sku]); });
  W.customers = W.customers.concat(st.newCustomers.map(c=>Object.assign({},c)));
  W.customers.forEach(c=>{ if(st.custOv[c.id]) Object.assign(c, st.custOv[c.id]); });
  for(const cid in st.special){ W.special[cid]=W.special[cid]||{}; for(const sku in st.special[cid]){ const v=st.special[cid][sku]; if(v==null) delete W.special[cid][sku]; else W.special[cid][sku]=v; } }
  pmap = Object.fromEntries(W.products.map(p=>[p.sku,p]));
  cmap = Object.fromEntries(W.customers.map(c=>[c.id,c]));
  omap = {};
  W.orders.forEach(o=>{ omap[o.id] = st.orders[o.id] ? st.orders[o.id] : o; });
  st.newOrderIds.forEach(id=>{ omap[id]=st.orders[id]; });
  W.orders = Object.values(omap).sort((a,b)=>a.ts-b.ts);
  if(st.seq==null) st.seq = W.nextSeq;
  if(st.grn==null) st.grn = W.nextGrn;
  if(!st.users) st.users = DEFAULT_USERS.slice();
  const lastId = W.txns.length;
  st.txns.forEach((t,i)=>{ t.id = lastId+i+1; });
  W.txns = W.txns.concat(st.txns);
  indexLedger();
}

/* ---------------- ledger ---------------- */
function indexLedger(){
  bal = {}; bySku = {}; demandIdx = {};
  W.products.forEach(p=>{ bal[p.sku]={P:0,R:0}; bySku[p.sku]=[]; });
  W.txns.forEach(addToIndex);
  intelCache = null;
}
function dayOf(ts){ return Math.floor((ts - W.t0)/DAY); }
function addToIndex(t){
  if(!bal[t.sku]){ bal[t.sku]={P:0,R:0}; bySku[t.sku]=[]; }
  bal[t.sku].P += t.dP; bal[t.sku].R += t.dR; bySku[t.sku].push(t);
  if(t.type==='ISSUE' && t.dP<0){ const d=dayOf(t.ts); (demandIdx[t.sku]=demandIdx[t.sku]||{}); demandIdx[t.sku][d]=(demandIdx[t.sku][d]||0)-t.dP; }
}
function post(sku,type,dP,dR,ref,note,ts){
  const t = {id:W.txns.length+1, ts:ts||nowFn(), sku, type, dP, dR, ref:ref||'', note:note||'', by:user().name};
  W.txns.push(t); st.txns.push(t); addToIndex(t); intelCache=null; return t;
}
E.bal = sku=>{ const b=bal[sku]||{P:0,R:0}; return {P:b.P, R:b.R, A:b.P-b.R}; };
E.txns = sku=> sku ? (bySku[sku]||[]) : W.txns;

/* ---------------- getters ---------------- */
E.cfg = ()=>Object.assign({}, DEFAULT_CFG, st.cfg);
E.setCfg = (patch)=>{ need('config'); Object.assign(st.cfg, patch); intelCache=null; log('Changed configuration', Object.keys(patch).join(', ')); save(); };
E.products = ()=>W.products;
E.product = sku=>pmap[sku];
E.customers = ()=>W.customers;
E.customer = id=>cmap[id];
E.orders = ()=>W.orders;
E.order = id=>omap[id];
E.cats = ()=>LS.CATS;
E.cat = id=>LS.CATS.find(c=>c.id===id);
E.t0 = ()=>W.t0;
E.users = ()=>st.users;
E.session = ()=>st.session;
E.setSession = (patch)=>{ Object.assign(st.session, patch); save(); };
function user(){ return st.users.find(u=>u.id===st.session.user)||st.users[0]; }
E.user = user;

/* ---------------- roles and who can do what ---------------- */
const PERM_TEXT = Object.fromEntries(E.PERMS.map(p=>[p.k,p.l])); PERM_TEXT.owner='Manage users and roles';
function cleanPerms(a){ return Array.isArray(a) ? ALL_PERMS.filter(k=>a.includes(k)) : []; }
E.cleanPerms = cleanPerms;
function roleDefs(){ // every role except Owner: name -> {desc, perms, builtin}
  const out = {};
  Object.keys(BUILTIN_ROLES).forEach(n=>{ out[n]={desc:BUILTIN_ROLES[n].desc, perms:BUILTIN_ROLES[n].perms.slice(), builtin:true}; });
  const own = (st && st.roles) || {};
  Object.keys(own).forEach(n=>{ if(n==='Owner'||n==='Customer portal'||!own[n]) return; const r=own[n];
    out[n]={desc:r.desc!=null?String(r.desc):(out[n]?out[n].desc:''), perms:cleanPerms(r.perms), builtin:!!BUILTIN_ROLES[n]}; });
  return out;
}
E.roles = roleDefs;
E.roleNames = ()=>['Owner'].concat(Object.keys(roleDefs()));
E.rolePerms = name=> name==='Owner' ? ALL_PERMS.slice() : ((roleDefs()[name]||{}).perms||[]).slice();
E.permsOf = u=>{ if(!u) return []; if(u.role==='Owner') return ALL_PERMS.slice(); if(u.role==='Customer portal') return [];
  return Array.isArray(u.perms) ? cleanPerms(u.perms) : E.rolePerms(u.role); };
function myPerms(){
  const s=st.session;
  if(s.role==='Owner') return ALL_PERMS;
  if(s.role==='Customer portal') return [];
  if(st.mode==='live' && Array.isArray(s.perms)) return s.perms;
  const u=(st.users||[]).find(x=>x.id===s.user);
  return E.permsOf(u && u.role===s.role ? u : {role:s.role});
}
E.myPerms = ()=>myPerms().slice();
E.isOwner = ()=>st.session.role==='Owner';
E.isPortal = ()=>st.session.role==='Customer portal';
E.can = (...ks)=> ks.some(k=> k==='owner' ? st.session.role==='Owner' : myPerms().includes(k));
LS.can = E.can; // for screens added later: LS.can('import'), LS.can('org')
function need(...ks){
  if(E.can(...ks)) return;
  const what = ks.map(k=>(PERM_TEXT[k]||k).toLowerCase()).join(' or ');
  throw new Error('You don\'t have permission to '+what+'. The owner can change this under Administration > Users.');
}
E.need = need;
E.permText = k=>PERM_TEXT[k]||k;
/* owner only: change a role's permissions, add a role, remove an unused one */
E.saveRole = function(name, perms, desc){
  need('owner'); name=String(name||'').replace(/\s+/g,' ').trim();
  if(!name) throw new Error('Give the role a name');
  if(name.length>40) throw new Error('Keep the role name under 40 characters');
  if(/^(owner|customer portal)$/i.test(name)) throw new Error('"'+name+'" is kept for the app. Choose another name.');
  const ex = Object.keys(roleDefs()).find(n=>n.toLowerCase()===name.toLowerCase()); if(ex) name = ex;
  st.roles = st.roles||{};
  const before = roleDefs()[name];
  st.roles[name] = {desc: desc!=null ? String(desc).trim() : (before?before.desc:''), perms: cleanPerms(perms)};
  log(before?'Changed role':'Added role', name+' · '+st.roles[name].perms.length+' permissions'); save();
};
E.resetRole = function(name){ need('owner'); if(!BUILTIN_ROLES[name]) return; if(st.roles) delete st.roles[name]; log('Reset role', name); save(); };
E.deleteRole = function(name){
  need('owner'); if(BUILTIN_ROLES[name]) throw new Error('Built-in roles can be changed but not removed');
  const users = (st.users||[]).filter(u=>u.role===name); if(users.length) throw new Error(users.length+' user'+(users.length>1?'s have':' has')+' this role. Give them another role first.');
  if(st.roles) delete st.roles[name]; log('Removed role', name); save();
};
/* owner only, demo mode: in live mode people are added through the Users screen and the database */
E.saveUser = function(u){
  need('owner');
  const name=String(u.name||'').trim(); if(!name) throw new Error('Enter a name');
  if(u.role!=='Owner' && !roleDefs()[u.role]) throw new Error('Choose a role');
  const perms = u.role==='Owner' || !Array.isArray(u.perms) ? null : cleanPerms(u.perms);
  if(u.id){
    const x=st.users.find(v=>v.id===u.id); if(!x) throw new Error('User not found');
    if(x.id===st.session.user && x.role==='Owner' && u.role!=='Owner') throw new Error('You can\'t remove your own owner access');
    x.name=name; x.role=u.role; if(perms) x.perms=perms; else delete x.perms;
    log('Changed user', name+' · '+u.role+(perms?' · own permissions':'')); save(); return x.id;
  }
  const id='U'+(Date.now().toString(36));
  const nu={id, name, role:u.role}; if(perms) nu.perms=perms; st.users.push(nu);
  log('Added user', name+' · '+u.role+(perms?' · own permissions':'')); save(); return id;
};
E.removeUser = function(id){
  need('owner'); if(id===st.session.user) throw new Error('You can\'t remove yourself');
  const i=st.users.findIndex(u=>u.id===id); if(i<0) return; const u=st.users[i]; st.users.splice(i,1); log('Removed user', u.name); save();
};
E.audit = ()=>st.audit;
function log(action, detail, ref){ st.audit.unshift({ts:nowFn(), who: st.session.role==='Customer portal' ? (cmap[st.session.cust]||{}).name+' (portal)' : user().name, action, detail:detail||'', ref:ref||''}); if(st.audit.length>500) st.audit.length=500; }
E.log = (a,d,r)=>{ log(a,d,r); save(); };

/* ---------------- masters ---------------- */
E.saveProduct = function(p, isNew){
  if(isNew) need('products_edit');
  else { const b=pmap[p.sku]||{}; const priceKeys=['price','floor'];
    const ch=Object.keys(p).filter(k=>k!=='sku' && p[k]!==undefined && JSON.stringify(p[k])!==JSON.stringify(b[k]));
    if(ch.some(k=>priceKeys.includes(k))) need('prices_edit');
    if(ch.some(k=>!priceKeys.includes(k))) need('products_edit'); }
  if(isNew){
    if(pmap[p.sku]) throw new Error('That SKU already exists');
    const np = Object.assign({aliases:[],active:true,isNew:true,lead:5,zone:'Rack A'}, p);
    st.newProducts.push(np); W.products.push(Object.assign({},np)); pmap[np.sku]=W.products[W.products.length-1];
    bal[np.sku]={P:0,R:0}; bySku[np.sku]=[];
    log('Added product', np.sku+' '+np.name, np.sku);
  } else {
    const keep = ['name','hi','cat','aliases','packSize','packUnit','sellUnit','price','gst','active','lead','zone','base','floor'];
    const ov = st.prodOv[p.sku] = st.prodOv[p.sku]||{};
    const before = pmap[p.sku];
    keep.forEach(k=>{ if(p[k]!==undefined){ ov[k]=p[k]; before[k]=p[k]; } });
    const np = st.newProducts.find(x=>x.sku===p.sku); if(np) Object.assign(np, ov);
    log('Edited product', p.sku+' '+before.name, p.sku);
  }
  intelCache=null; save();
};
E.saveCustomer = function(c, isNew){
  need('customers_edit');
  if(isNew){
    const id = 'C'+String(W.customers.length).padStart(3,'0');
    const nc = Object.assign({id, outstanding:0, active:true, portal:false, credit:50000, ship:'Same as billing'}, c, {id});
    st.newCustomers.push(nc); W.customers.push(Object.assign({},nc)); cmap[id]=W.customers[W.customers.length-1];
    log('Added customer', nc.name, id); save(); return id;
  }
  const keep=['name','cat','contact','phone','email','gstin','area','bill','ship','credit','portal','active'];
  const ov = st.custOv[c.id] = st.custOv[c.id]||{};
  keep.forEach(k=>{ if(c[k]!==undefined){ ov[k]=c[k]; cmap[c.id][k]=c[k]; } });
  const nc = st.newCustomers.find(x=>x.id===c.id); if(nc) Object.assign(nc, ov);
  log('Edited customer', cmap[c.id].name, c.id); save(); return c.id;
};
/* minimum selling price: the lowest price any customer can be charged for a product. Set per product (floor);
   a product without one falls back to cfg.floorPct % (default 88%) of its list price. */
E.basePrice = function(sku){
  const p=pmap[sku]; if(!p) return 0;
  if(p.floor!=null && p.floor!=='' && +p.floor>0) return +p.floor;
  const pct = (st.cfg && st.cfg.floorPct!=null) ? +st.cfg.floorPct : 88;
  return Math.round(p.price*pct)/100;
};
E.baseIsDefault = sku=>{ const p=pmap[sku]; return !(p && p.floor!=null && p.floor!=='' && +p.floor>0); };
function checkFloor(sku, price){
  const b=E.basePrice(sku), p=pmap[sku];
  if(price!=null && +price < b-0.004) throw new Error((p?p.name:sku)+': ₹'+(+price).toFixed(2)+' is below the minimum selling price of ₹'+b.toFixed(2)+'. Customer prices cannot go below it.');
}
E.checkFloor = checkFloor;
E.setSpecial = function(cid, sku, price){ need('prices_edit'); setSpecial(cid, sku, price); };
function setSpecial(cid, sku, price){
  checkFloor(sku, price);
  st.special[cid]=st.special[cid]||{}; st.special[cid][sku]= price==null?null:+price;
  W.special[cid]=W.special[cid]||{};
  if(price==null) delete W.special[cid][sku]; else W.special[cid][sku]=+price;
  log(price==null?'Removed special price':'Set special price', (cmap[cid]||{}).name+' · '+sku+(price==null?'':' · ₹'+price), cid); save();
}
E.specials = cid=>W.special[cid]||{};
/* ---------------- handwriting learning loop ----------------
   Every time someone fixes a line on a handwritten order, the written text is remembered against the product
   they chose (a misread) or the product they sent instead (a replacement). Once the same or similar-looking
   text has been fixed the same way enough times (Configuration → learnAuto), the engine links it itself
   before review and shows the line as "Learned". Admins see and remove learned text in Handwriting learning. */
function learnKey(raw){
  let s = norm(raw).replace(/(\d+(?:\.\d+)?)\s*(kg|kilo|किलो|केजी|gm|gram|g|ग्राम|ltr|liter|litre|लीटर|ली|l|ml)(?![a-z])/g, (m,n,u)=>' '+n+(/^(kg|kilo|किलो|केजी)$/.test(u)?'kg':/^(g|gm|gram|ग्राम)$/.test(u)?'g':/^(ml)$/.test(u)?'ml':'l')+' ');
  return s.split(' ').filter(w=>w && !/^\d+(\.\d+)?$/.test(w) && !/^(x|nos|no|qty)$/.test(w)).join(' ').trim();   // the ordered quantity is not part of the key
}
E.learnKey = learnKey;
function grams(s){ s=' '+s+' '; const m=new Map(); for(let i=0;i<s.length-1;i++){ const g=s.slice(i,i+2); m.set(g,(m.get(g)||0)+1); } return m; }
function similar(a,b){
  if(a===b) return 1; if(!a||!b) return 0;
  const sa=(a.match(/\d+(?:\.\d+)?(kg|g|ml|l)\b/g)||[]).join(), sb=(b.match(/\d+(?:\.\d+)?(kg|g|ml|l)\b/g)||[]).join();
  if(sa!==sb) return 0;                                   // "25kg" never counts as similar to "5kg"
  const A=grams(a), B=grams(b); let x=0,na=0,nb=0; A.forEach(v=>na+=v); B.forEach(v=>nb+=v); A.forEach((v,k)=>{ if(B.has(k)) x+=Math.min(v,B.get(k)); });
  return 2*x/(na+nb);
}
E.similar = similar;
function learnStore(){ if(!st.learn){ st.learn=[]; Object.entries(st.aliases||{}).forEach(([sku,arr])=>arr.forEach(t=>st.learn.push(newEntry(learnKey(t),sku,'correct',t)))); st.aliases={}; } return st.learn; }
function newEntry(key, sku, kind, raw){ return {id:'L'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), key, sku, kind, from:null, count:0, rejects:0, uses:0, custs:[], examples:raw?[raw]:[], first:nowFn(), last:nowFn(), autoSince:null}; }
const strength = e=>e.count - 2*e.rejects;
E.learnAutoAt = ()=>Math.max(1, +E.cfg().learnAuto||2);
E.isAuto = e=>E.cfg().learnOn!==false && strength(e)>=E.learnAutoAt() && !!pmap[e.sku] && pmap[e.sku].active;
/* best learned product for a written line, or null */
E.learnLookup = function(raw, cust){
  const cfg=E.cfg(); if(cfg.learnOn===false) return null;
  const k=learnKey(raw); if(!k) return null; const minSim=(+cfg.learnSimilar||80)/100;
  const bySku={};
  for(const e of learnStore()){
    if(e.kind==='replace' || strength(e)<=0 || !pmap[e.sku] || !pmap[e.sku].active) continue;
    const s=similar(k,e.key); if(s<minSim) continue;
    const w = strength(e)*s + (cust&&e.custs.includes(cust)?0.5:0);
    const cur=bySku[e.sku]; if(!cur || w>cur.w) bySku[e.sku]={e, sim:s, w};
  }
  const ranked=Object.values(bySku).sort((a,b)=>b.w-a.w); if(!ranked.length) return null;
  const top=ranked[0], second=ranked[1];
  const contested = !!second && second.w >= top.w*0.75;   // the same writing has been fixed to different products
  const auto = E.isAuto(top.e) && !contested;
  return {id:top.e.id, sku:top.e.sku, kind:top.e.kind, from:top.e.from, count:top.e.count, sim:Math.round(top.sim*100)/100, auto, contested, need:Math.max(0,E.learnAutoAt()-strength(top.e)),
          conf: auto ? Math.round(Math.min(0.98, 0.86+0.12*top.sim)*100)/100 : null};
};
/* record a fix made in review: kind is 'correct' (misread), 'replace' (sent a different product) or 'confirm' (ticked an unsure line as right) */
E.learnFrom = function(raw, sku, opt){
  if(!E.isPortal()) need('orders_create','orders_review');
  opt=opt||{}; const k=learnKey(raw); if(!k || k.length<2 || !pmap[sku]) return null;
  const L=learnStore(); const minSim=(+E.cfg().learnSimilar||80)/100;
  if(opt.kind!=='replace' && opt.from && opt.from!==sku){  // the old link was wrong for this writing (a replacement says nothing about the reading)
    L.filter(e=>e.sku===opt.from && similar(k,e.key)>=minSim).forEach(e=>{ e.rejects++; e.last=nowFn(); });
  }
  const kind = opt.kind==='replace'?'replace':'correct';
  let e = L.find(x=>x.sku===sku && x.kind===kind && (kind!=='replace'||x.from===opt.from) && (x.key===k || similar(k,x.key)>=Math.max(minSim,0.9)));
  if(!e){ e=newEntry(k, sku, kind, raw); if(kind==='replace') e.from=opt.from||null; L.push(e); }
  const wasAuto=E.isAuto(e);
  e.count++; e.last=nowFn();
  if(raw && !e.examples.includes(raw)){ e.examples.unshift(raw); e.examples=e.examples.slice(0,5); }
  if(opt.cust && !e.custs.includes(opt.cust)) e.custs.push(opt.cust);
  log(opt.kind==='replace'?'Learned handwriting replacement':'Learned handwriting', '"'+raw+'" → '+sku+' ('+e.count+'×)', sku);
  if(!wasAuto && E.isAuto(e)){ e.autoSince=nowFn(); log(kind==='replace'?'Replacement now applied itself':'Handwriting now links itself', kind==='replace'?(opt.from+' → '+sku+' when out of stock, after '+e.count+' replacements'):('"'+e.key+'" → '+sku+' after '+e.count+' fixes'), sku); }
  save(); return e;
};
E.learnUsed = function(id){ const e=learnStore().find(x=>x.id===id); if(e){ e.uses++; e.last=nowFn(); save(); } };
E.learnList = ()=>learnStore().slice().sort((a,b)=>b.last-a.last);
E.learnRemove = function(id){ need('orders_review'); const L=learnStore(); const i=L.findIndex(x=>x.id===id); if(i<0) return; const e=L[i]; L.splice(i,1); log('Removed learned handwriting', '"'+e.key+'" → '+e.sku, e.sku); save(); };
E.learnPromote = function(id){ need('orders_review'); const e=learnStore().find(x=>x.id===id); if(!e) return; e.rejects=0; e.count=Math.max(e.count, E.learnAutoAt()); e.autoSince=nowFn(); log('Approved learned handwriting', '"'+e.key+'" → '+e.sku+' now links itself', e.sku); save(); };
E.learned = sku=>learnStore().filter(e=>e.sku===sku && e.kind!=='replace' && strength(e)>0);
E.allLearned = ()=>{ const m={}; learnStore().forEach(e=>{ if(e.kind!=='replace' && E.isAuto(e)) (m[e.sku]=m[e.sku]||[]).push(e.key); }); return m; };
/* usual replacements for a product, learned from 'replace' fixes */
E.subsFor = function(sku){ const m={}; learnStore().filter(e=>e.kind==='replace' && e.from===sku && strength(e)>0 && pmap[e.sku] && pmap[e.sku].active).forEach(e=>{ const x=m[e.sku]=m[e.sku]||{sku:e.sku,count:0,ids:[]}; x.count+=e.count; x.ids.push(e.id); });
  return Object.values(m).map(x=>Object.assign(x,{auto:E.cfg().learnOn!==false && x.count>=E.learnAutoAt()})).sort((a,b)=>b.count-a.count); };


/* ---------------- pricing ---------------- */
E.catDisc = ()=>Object.assign({}, LS.CAT_DISC, (st.cfg&&st.cfg.catDisc)||{});
E.setCatDisc = (cat, pct)=>{ need('prices_edit'); st.cfg.catDisc=Object.assign({}, st.cfg.catDisc||{}, {[cat]:+pct}); log('Changed category rate', cat+' '+(pct>0?'+':'')+pct+'%'); save(); };
E.priceFor = function(cid, sku){
  const p = pmap[sku], c = cmap[cid];
  if(!p) return {price:0, source:'none', list:0};
  const sp = W.special[cid] && W.special[cid][sku];
  if(sp!=null) return {price:sp, source:'Special price', list:p.price};
  const d = c ? (E.catDisc()[c.cat]||0) : 0;
  if(d){ const cp=Math.round(p.price*(1+d/100)*100)/100, b=E.basePrice(sku); if(cp<b) return {price:b, source:'Minimum selling price', list:p.price}; return {price:cp, source:(d<0?'Category discount ':'Category rate +')+Math.abs(d)+'%', list:p.price}; }
  return {price:p.price, source:'List price', list:p.price};
};
E.lineTotals = function(l){
  const taxable = l.q*l.price; const tax = taxable*l.gst/100;
  return {taxable, tax, total:taxable+tax};
};
E.orderTotals = function(o){
  let taxable=0,tax=0,qty=0;
  (o.lines||[]).forEach(l=>{ const q = shipQty(o,l); taxable+=q*l.price; tax+=q*l.price*l.gst/100; qty+=q; });
  return {taxable, tax, cgst:tax/2, sgst:tax/2, total:taxable+tax, qty, lines:(o.lines||[]).length};
};
function shipQty(o,l){ return (l.ship!=null && ['Picked','Packed','Dispatched','Delivered'].includes(o.st)) ? l.ship : l.q; }
E.shipQty = shipQty;

/* ---------------- product matching (handwriting, search, typed orders) ---------------- */
function norm(s){ return String(s||'').toLowerCase().normalize('NFC').replace(/[।,.;:()\-–—_/\\'"`!?*#×]+/g,' ').replace(/\s+/g,' ').trim(); }
E.norm = norm;
const UNIT_RX = /(\d+(?:\.\d+)?)\s*(kg|kilo|किलो|केजी|gm|gram|g|ग्राम|ltr|liter|litre|लीटर|ली|l|ml|pcs|pc)(?![a-z])/i;
function sizeOf(text){
  const m = String(text).toLowerCase().replace(/(\d)\s*(?=kg|ltr|l\b|ml|gm|g\b)/g,'$1').match(UNIT_RX);
  if(!m) return null;
  let n=+m[1], u=m[2];
  if(/^(kg|kilo|किलो|केजी)$/.test(u)) u='kg'; else if(/^(g|gm|gram|ग्राम)$/.test(u)) u='g'; else if(/^(l|ltr|liter|litre|ली|लीटर)$/.test(u)) u='L'; else if(u==='ml') u='ml'; else u='pc';
  return {n,u};
}
const UNIT_WORDS = new RegExp('^('+LS.ED.unitWords+')$');
function tokens(s){ return norm(s).split(' ').filter(w=>w && !/^\d+(\.\d+)?$/.test(w) && !UNIT_WORDS.test(w)); }
function textOf(p, auto){ return norm([p.name,p.base,p.hi,(p.aliases||[]).join(' '),((auto||{})[p.sku]||[]).join(' ')].join(' ')); }
E.match = function(text, limit){
  const t = norm(text); if(!t) return [];
  const toks = tokens(text); const size = sizeOf(text);
  const out = []; const lk = E.learnLookup(text); const autoKeys = E.allLearned();
  for(const p of W.products){
    if(!p.active) continue;
    const learned = autoKeys[p.sku]||[];
    if(lk && lk.sku===p.sku){ out.push({sku:p.sku, score:lk.auto?1.5:1.05, learned:lk.auto, hint:!lk.auto, lk}); continue; }
    const hay = textOf(p, autoKeys);
    let hit=0, partial=0;
    for(const w of toks){ if(hay.split(' ').includes(w)) hit++; else if(w.length>=3 && hay.includes(w)) partial++; }
    if(!hit && !partial) continue;
    let score = (hit + partial*0.5)/Math.max(1,toks.length);
    // alias phrase bonus
    for(const a of (p.aliases||[]).concat(learned)) if(a && t.includes(norm(a))) score += 0.35;
    if(/(बोरी|बोरा|bori|bora|sack|bag)/.test(t)) score += p.sellUnit==='bag' ? 0.25 + Math.min(0.25,p.packSize/200) : -0.1;
    if(/(टीन|tin|can)/.test(t)) score += (p.sellUnit==='tin'||p.sellUnit==='can') ? 0.25 : 0;
    if(/(पैकेट|pkt|packet|pouch)/.test(t)) score += (p.sellUnit==='pack'||p.sellUnit==='pouch') ? 0.15 : 0;
    if(LS.ED.scoreBoost) score += LS.ED.scoreBoost(t,p);
    if(size){
      const same = (size.u===p.packUnit && Math.abs(size.n-p.packSize)<1e-6) || (size.u==='kg'&&p.packUnit==='g'&&size.n*1000===p.packSize) || (size.u==='L'&&p.packUnit==='ml'&&size.n*1000===p.packSize);
      score += same ? 0.6 : -0.25;
    }
    out.push({sku:p.sku, score});
  }
  out.sort((a,b)=>b.score-a.score);
  return out.slice(0, limit||8);
};
/* turns a typed or pasted line (see LS.ED.uploadHint for examples) into qty + candidates */
E.parseLine = function(raw){
  const s = String(raw).trim(); if(!s) return null;
  let qty = null;
  const tail = s.match(/(?:x|×|-|—|–|:|=)\s*(\d+(?:\.\d+)?)\s*[^\d]*$/i) || s.match(/\s(\d+)\s*(?:pkt|packet|bag|bags|bori|बोरी|बोरा|पैकेट|tin|टीन|can|nos|pcs|roll|box)?\s*$/i);
  if(tail) qty = +tail[1];
  const cands = E.match(s, 6);
  const top = cands[0];
  let conf = 0;
  if(top){ conf = top.learned?top.lk.conf:top.hint?Math.min(0.8, 0.6+0.2*top.lk.sim):Math.max(0.3, Math.min(0.96, 0.45 + top.score*0.35 - (cands[1] && cands[1].score>top.score-0.15 ? 0.2 : 0))); }
  if(qty==null){ qty=1; conf=Math.min(conf,0.55); }
  return {raw:s, qty, cands, sku: top?top.sku:null, conf:Math.round(conf*100)/100, learn: top&&top.lk?top.lk:null};
};

/* ---------------- orders ---------------- */
function nextId(){ return 'ORD-'+(st.seq++); }
function persistOrder(o){ st.orders[o.id]=o; if(!omap[o.id]){ W.orders.push(o); st.newOrderIds.push(o.id); } omap[o.id]=o; }
E.creditCheck = function(cid, value){
  const c = cmap[cid]; if(!c || !c.credit) return {ok:true};
  const after = (c.outstanding||0)+value;
  return {ok: after<=c.credit, after, limit:c.credit, over: after-c.credit};
};
/* single entry point for every channel */
E.createOrder = function(spec){
  const cfg = E.cfg();
  const portalUser = E.isPortal();
  if(portalUser){ if(spec.cust!==st.session.cust) throw new Error('A customer can only order for their own account'); }
  else need('orders_create');
  const c = cmap[spec.cust]; if(!c) throw new Error('Choose a customer');
  if(!portalUser && (spec.lines||[]).some(l=>l.priceOverride!=null && l.priceOverride!=='')) need('orders_price');
  const lines = [];
  for(const l of spec.lines||[]){
    const p = pmap[l.sku]; if(!p) throw new Error('Unknown product '+l.sku);
    if(!p.active) throw new Error(p.name+' is inactive');
    const q = Math.round(+l.q*1000)/1000; if(!(q>0)) throw new Error('Quantity must be more than zero for '+p.name);
    const pr = E.priceFor(c.id, p.sku);
    const price = (l.priceOverride!=null && l.priceOverride!=='') ? +l.priceOverride : pr.price;
    if(l.priceOverride!=null && l.priceOverride!=='') checkFloor(p.sku, price);
    const ex = lines.find(x=>x.sku===p.sku && x.price===price);
    if(ex) ex.q += q; else lines.push({sku:p.sku, q, price, gst:p.gst, src: l.priceOverride!=null&&l.priceOverride!==''?'Manual price':pr.source, raw:l.raw, conf:l.conf});
  }
  if(!lines.length) throw new Error('Add at least one product');
  const o = {id:nextId(), cust:c.id, ch:spec.ch||'staff', ts:nowFn(), lines, st:'Draft', note:spec.note||'', ref:spec.ref||'',
             by: st.session.role==='Customer portal' ? c.name+' (portal)' : user().name, hist:[]};
  if(spec.ai) o.ai = spec.ai;
  if(spec.image) o.image = spec.image;
  const val = E.orderTotals(o).total;
  const cc = E.creditCheck(c.id, val);
  if(!cc.ok) o.creditFlag = 'Over credit limit by ₹'+Math.round(cc.over).toLocaleString('en-IN');
  hist(o,'Created via '+chName(o.ch));
  persistOrder(o);
  log('Created order', o.id+' for '+c.name+' via '+chName(o.ch), o.id);
  let target = spec.status;
  if(!target){
    if(o.ch==='portal') target = cfg.portalApproval ? 'Pending approval' : 'Confirmed';
    else if(o.ch==='handwritten') target = spec.reviewed ? (spec.fromPortal && cfg.portalApproval ? 'Pending approval' : 'Confirmed') : 'Draft';
    else target = cfg.staffAutoConfirm ? 'Confirmed' : 'Draft';
  }
  if(target==='Confirmed' && !portalUser && !E.can('orders_approve')){ o.st='Pending approval'; hist(o,'Waiting for approval'); target=null; }
  if(target==='Confirmed'){
    if(cc.ok===false && cfg.creditCheck==='block' && (portalUser || !E.can('orders_credit'))){ o.st='Pending approval'; hist(o,'Held for approval: over credit limit'); }
    else confirm(o);
  } else if(target){ o.st = target; if(target==='Pending approval') hist(o,'Waiting for approval'); }
  save();
  return o;
};
function chName(ch){ return ch==='staff'?'staff desk':ch==='portal'?'customer portal':ch==='handwritten'?'handwritten upload':ch; }
E.chName = chName;
function hist(o,msg){ (o.hist=o.hist||[]).push({ts:nowFn(), who:st.session.role==='Customer portal'?'Customer':user().name, msg}); }
function resOf(o,l){ return l.res!=null ? l.res : (LIVE.has(o.st) ? l.q : 0); }
E.resOf = resOf;
function confirm(o){
  const shorts=[];
  learnPrices(o);
  o.lines.forEach(l=>{
    const a = E.bal(l.sku).A;
    const r = Math.max(0, Math.min(l.q, a));
    l.res = r; if(r>0) post(l.sku,'RESERVE',0,r,o.id,'Reserved for order');
    if(r<l.q){ l.short = Math.round((l.q-r)*1000)/1000; shorts.push(pmap[l.sku].name+' short by '+l.short); } else delete l.short;
  });
  o.st='Confirmed'; o.confirmedAt=nowFn();
  hist(o, 'Confirmed and stock reserved'+(shorts.length?' ('+shorts.length+' line'+(shorts.length>1?'s':'')+' short)':''));
  return shorts;
}
function touch(o){ if(o.seed){ st.orders[o.id]=o; } else st.orders[o.id]=o; }
function release(o, why){
  o.lines.forEach(l=>{ const r=resOf(o,l); if(r>0) post(l.sku,'RELEASE',0,-r,o.id,why||'Reservation released'); l.res=0; });
}
/* when staff change a line price and the order is confirmed or approved, that price becomes the customer's
   special price for the product, so the next order is priced the same way */
function learnPrices(o){
  const saved=[];
  (o.lines||[]).forEach(l=>{
    if(l.src!=='Manual price') return;
    const cur=E.priceFor(o.cust,l.sku);
    if(Math.abs(cur.price-l.price)<0.005) return;
    if(l.price < E.basePrice(l.sku)-0.004) return;
    setSpecial(o.cust, l.sku, l.price); saved.push((pmap[l.sku]||{}).name+' ₹'+(+l.price).toFixed(2));
  });
  if(saved.length){ o.pricesSaved=saved.length; hist(o,'Saved '+saved.length+' changed price'+(saved.length>1?'s':'')+' to customer pricing: '+saved.join(', ')); }
  return saved;
}
E.updateDraft = function(id, lines, note){
  need('orders_create','orders_review','orders_approve');
  const o=omap[id];
  if(lines.some(l=>l.src==='Manual price' && l.q>0 && !(o.lines||[]).some(x=>x.sku===l.sku && x.src==='Manual price' && Math.abs(x.price-l.price)<0.005))) need('orders_price'); if(!['Draft','Pending approval'].includes(o.st)) throw new Error('Only draft or pending orders can be edited');
  const c=cmap[o.cust];
  lines.forEach(l=>{ if(l.price!=null && l.q>0 && l.src==='Manual price') checkFloor(l.sku, l.price); });
  o.lines = lines.map(l=>{ const p=pmap[l.sku]; const pr=E.priceFor(c.id,p.sku); return {sku:p.sku,q:+l.q,price:l.price!=null?+l.price:pr.price,gst:p.gst,src:l.src||pr.source,raw:l.raw,conf:l.conf}; }).filter(l=>l.q>0);
  if(note!=null) o.note=note;
  hist(o,'Edited ('+o.lines.length+' lines)'); touch(o); log('Edited order', o.id, o.id); save();
};
E.confirm = function(id){
  need('orders_approve');
  const o=omap[id]; if(!['Draft','Pending approval'].includes(o.st)) throw new Error('Order is already '+o.st);
  if(!o.lines.length) throw new Error('This order has no lines');
  const cfg=E.cfg(); const cc=E.creditCheck(o.cust, E.orderTotals(o).total);
  if(!cc.ok && cfg.creditCheck==='block' && !E.can('orders_credit')) throw new Error('Over credit limit. Only the owner, or someone allowed to approve orders over a credit limit, can approve it.');
  const shorts = confirm(o); touch(o);
  log(o.ch==='portal'?'Approved portal order':'Confirmed order', o.id+' · '+cmap[o.cust].name, o.id); save(); return shorts;
};
E.cancel = function(id, reason){
  need('orders_cancel');
  const o=omap[id]; if(['Dispatched','Delivered','Cancelled'].includes(o.st)) throw new Error('Order is already '+o.st);
  if(LIVE.has(o.st)) release(o,'Order cancelled');
  o.st='Cancelled'; o.cancelReason=reason||''; hist(o,'Cancelled'+(reason?': '+reason:'')); touch(o);
  log('Cancelled order', o.id+(reason?' · '+reason:''), o.id); save();
};
E.startPicking = function(id, by){
  need('warehouse_pick');
  const o=omap[id]; if(o.st!=='Confirmed') throw new Error('Only confirmed orders can be picked');
  o.st='Picking'; o.pick={ts:null, started:nowFn(), by:by||user().name, lines:o.lines.map(()=>({picked:null, ok:false}))};
  hist(o,'Picking started by '+o.pick.by); touch(o); log('Started picking', o.id, o.id); save();
};
E.setPick = function(id, i, picked, ok){
  need('warehouse_pick');
  const o=omap[id]; if(o.st!=='Picking') return;
  if(!o.pick||!o.pick.lines) o.pick={ts:null,by:user().name,lines:o.lines.map(()=>({picked:null,ok:false}))};
  const pl=o.pick.lines[i];
  if(picked!==undefined) pl.picked = picked===''||picked==null?null:+picked;
  if(ok!==undefined) pl.ok = !!ok;
  touch(o); save();
};
/* verification: every line ticked and counted; mismatches need a decision */
E.pickCheck = function(o){
  const issues=[];
  o.lines.forEach((l,i)=>{
    const pl=(o.pick&&o.pick.lines[i])||{};
    if(pl.picked==null) issues.push({i,kind:'incomplete',msg:'Not counted yet'});
    else if(Math.abs(pl.picked-l.q)>1e-9) issues.push({i,kind:pl.picked<l.q?'short':'over',msg:pl.picked<l.q?'Short by '+fmtQ(l.q-pl.picked):'Over by '+fmtQ(pl.picked-l.q)});
    else if(!pl.ok) issues.push({i,kind:'unchecked',msg:'Not ticked as verified'});
    if(pl.picked!=null && pl.picked>resOf(o,l)+Math.max(0,E.bal(l.sku).A)+1e-9) issues.push({i,kind:'stock',msg:'Only '+fmtQ(resOf(o,l)+Math.max(0,E.bal(l.sku).A))+' in stock for this order'});
  });
  return issues;
};
function fmtQ(n){ return Math.round(n*1000)/1000; }
E.completePicking = function(id, acceptShort){
  need('warehouse_pick');
  const o=omap[id]; if(o.st!=='Picking') throw new Error('Order is not being picked');
  const issues = E.pickCheck(o);
  const blocking = issues.filter(x=>x.kind!=='short');
  if(blocking.length) throw new Error(blocking.length+' line'+(blocking.length>1?'s':'')+' still need checking');
  const shortL = issues.filter(x=>x.kind==='short');
  if(shortL.length && !acceptShort) throw new Error('SHORT');
  o.lines.forEach((l,i)=>{
    const picked = o.pick.lines[i].picked; l.ship = picked;
    const r = resOf(o,l);
    if(r>picked){ post(l.sku,'RELEASE',0,-(r-picked),o.id,'Released after short pick'); l.res=picked; }
    else if(picked>r){ // picked more than reserved (stock found): reserve the extra if available
      const extra = Math.min(picked-r, Math.max(0,E.bal(l.sku).A)); if(extra>0){ post(l.sku,'RESERVE',0,extra,o.id,'Reserved at picking'); l.res=r+extra; }
    }
  });
  o.st='Picked'; o.pick.ts=nowFn(); o.pick.verifiedBy=user().name;
  hist(o,'Picking verified'+(shortL.length?' with '+shortL.length+' short line'+(shortL.length>1?'s':''):''));
  touch(o); log('Verified picking', o.id+(shortL.length?' · '+shortL.length+' short':''), o.id); save();
};
E.pack = function(id, rec){
  need('warehouse_dispatch');
  const o=omap[id]; if(o.st!=='Picked') throw new Error('Verify picking before packing');
  o.pack = {ts:nowFn(), by:rec.by||user().name, pkgs:rec.pkgs||'', note:rec.note||''};
  o.st='Packed'; hist(o,'Packed: '+(rec.pkgs||'')); touch(o); log('Packed order', o.id+' · '+(rec.pkgs||''), o.id); save();
};
E.dispatch = function(id, rec){
  need('warehouse_dispatch');
  const o=omap[id]; if(o.st!=='Packed') throw new Error('Pack the order before dispatch');
  o.lines.forEach(l=>{ const q = shipQty(o,l); const r=resOf(o,l); if(q>0||r>0) post(l.sku,'ISSUE',-q,-r,o.id,'Dispatched to customer'); l.res=0; });
  o.disp = {ts:nowFn(), vehicle:rec.vehicle||'', driver:rec.driver||'', invoice:'INV-'+o.id.slice(4)};
  o.st='Dispatched'; hist(o,'Dispatched'+(rec.vehicle?' in '+rec.vehicle:''));
  const c=cmap[o.cust]; if(c && c.id!=='C000'){ c.outstanding=(c.outstanding||0)+E.orderTotals(o).total; (st.custOv[c.id]=st.custOv[c.id]||{}).outstanding=c.outstanding; }
  touch(o); log('Dispatched order', o.id+' · '+(rec.vehicle||''), o.id); save();
};
E.deliver = function(id){
  need('warehouse_dispatch','orders_approve');
  const o=omap[id]; if(o.st!=='Dispatched') throw new Error('Order is not dispatched');
  o.st='Delivered'; o.deliveredAt=nowFn(); hist(o,'Delivered'); touch(o); log('Marked delivered', o.id, o.id); save();
};
E.reservationAgeH = o=> o.confirmedAt ? (nowFn()-o.confirmedAt)/36e5 : (nowFn()-o.ts)/36e5;

/* ---------------- inventory actions ---------------- */
E.adjust = function(sku, delta, reason){
  need('inventory_adjust');
  delta=+delta; if(!delta) throw new Error('Enter a quantity to add or remove');
  if(!reason) throw new Error('A reason is required for every adjustment');
  const b=E.bal(sku); if(b.P+delta<0) throw new Error('That would make physical stock negative');
  const ref='ADJ-'+(st.adj++);
  post(sku,'ADJUST',delta,0,ref,reason); log('Stock adjustment', sku+' '+(delta>0?'+':'')+delta+' · '+reason, sku); save(); return ref;
};
E.receive = function(sku, qty, supplier, note){
  need('inventory_adjust');
  qty=+qty; if(!(qty>0)) throw new Error('Enter the quantity received');
  const ref='GRN-'+(st.grn++);
  post(sku,'RECEIPT',qty,0,ref,(supplier||'Supplier')+(note?' · '+note:'')); log('Goods received', sku+' +'+qty+' · '+(supplier||''), sku); save(); return ref;
};

/* ---------------- inventory intelligence ---------------- */
E.today0 = ()=>{ const d=new Date(nowFn()); d.setHours(0,0,0,0); return d.getTime(); };
function dailySeries(sku, days){
  const idx = demandIdx[sku]||{}; const end = dayOf(nowFn()); const arr=[];
  for(let d=end-days+1; d<=end; d++) arr.push(idx[d]||0);
  return arr;
}
E.series = dailySeries;
function firstActivity(sku){ const t=(bySku[sku]||[]).find(x=>x.dP>0); return t?t.ts:null; }
function ageing(sku){
  const layers=[]; // FIFO
  for(const t of (bySku[sku]||[])){
    if(t.dP>0) layers.push({ts:t.ts, q:t.dP});
    else if(t.dP<0){ let need=-t.dP; while(need>1e-9 && layers.length){ const L=layers[0]; const u=Math.min(L.q,need); L.q-=u; need-=u; if(L.q<=1e-9) layers.shift(); } }
  }
  const now=nowFn(); const b=[0,0,0,0]; let oldest=null;
  for(const L of layers){ if(L.q<=1e-9) continue; const age=(now-L.ts)/DAY; b[age<=30?0:age<=60?1:age<=90?2:3]+=L.q; if(oldest==null) oldest=age; }
  return {buckets:b, oldestDays: oldest==null?null:Math.floor(oldest)};
}
E.intel = function(sku){ return E.intelAll().map[sku]; };
E.intelAll = function(){
  if(intelCache) return intelCache;
  const cfg=E.cfg(); const N=cfg.reviewDays; const rows=[]; const map={};
  const now=nowFn();
  for(const p of W.products){
    const b=E.bal(p.sku);
    const ser=dailySeries(p.sku, Math.max(N, cfg.risingWindow*2, 90));
    const win=ser.slice(-N);
    const sold=win.reduce((a,x)=>a+x,0); const saleDays=win.filter(x=>x>0).length;
    const first=firstActivity(p.sku); const histDays = first==null?0:Math.floor((now-first)/DAY);
    const insufficient = histDays < cfg.minHistoryDays;
    const effDays = insufficient ? Math.max(1, Math.min(N, histDays||1)) : N;
    const add = sold/effDays;
    const pct = saleDays/effDays*100;
    let cls = sold===0 ? 'Non-moving' : pct>=cfg.fastPct ? 'Fast' : pct>=cfg.mediumPct ? 'Medium' : 'Slow';
    const ss = add*cfg.safetyDays;
    const rop = add*p.lead + ss;
    const daysLeft = add>0 ? b.A/add : null;
    const recent = ser.slice(-cfg.risingWindow).reduce((a,x)=>a+x,0)/cfg.risingWindow;
    const prev = ser.slice(-cfg.risingWindow*2,-cfg.risingWindow).reduce((a,x)=>a+x,0)/cfg.risingWindow;
    const rising = !insufficient && prev>0 && recent > prev*cfg.risingFactor;
    let lastSale=null; const iss=(bySku[p.sku]||[]).filter(t=>t.type==='ISSUE'); if(iss.length) lastSale=iss[iss.length-1].ts;
    const ag = ageing(p.sku);
    const suggest = add>0 ? Math.max(0, Math.ceil(rop + add*cfg.reviewCycleDays - b.A)) : 0;
    const actions=[];
    if(insufficient) actions.push({k:'Monitor new item',why:'Only '+histDays+' days of history',tone:'info'});
    if(b.A<0 || (b.R>0 && b.A<=ss && b.R>=b.P*0.5)) actions.push({k:'Review commitments',why:'Reservations take most of the stock',tone:'warn'});
    if(add>0 && b.A<=ss) actions.push({k:'Raise replenishment alert',why:'Below safety stock',tone:'bad'});
    else if(add>0 && b.A<=rop) actions.push({k:'Replenish',why:'At or below reorder point',tone:'warn'});
    if(rising) actions.push({k:'Reassess safety stock',why:'Demand up '+Math.round((recent/prev-1)*100)+'% in '+cfg.risingWindow+' days',tone:'info'});
    if(cls==='Non-moving' && b.P>0 && !insufficient) actions.push({k:'Review promotion or liquidation',why:'No sales in '+N+' days',tone:'bad'});
    else if(add>0 && daysLeft>cfg.excessDays) actions.push({k:'Reduce future buying',why:Math.round(daysLeft)+' days of cover',tone:'warn'});
    const value = b.P*p.price*0.82; // stock value at estimated cost
    const r = {sku:p.sku, cls, pct, sold, saleDays, add, ss, rop, daysLeft, rising, insufficient, histDays, lastSale, ageing:ag, suggest, actions, value, P:b.P, R:b.R, A:b.A, recent, prev};
    rows.push(r); map[p.sku]=r;
  }
  intelCache={rows,map};
  return intelCache;
};

/* ---------------- reporting helpers ---------------- */
E.salesByDay = function(days){
  const end=E.today0(); const out=[];
  for(let i=days-1;i>=0;i--){ const d0=end-i*DAY; out.push({d0, v:0, n:0}); }
  const from=out[0].d0;
  for(const o of W.orders){
    if(o.ts<from || ['Draft','Pending approval','Cancelled'].includes(o.st)) continue;
    const k=Math.floor((o.ts-from)/DAY); if(k<0||k>=days) continue;
    out[k].v+=E.orderTotals(o).taxable; out[k].n++;
  }
  return out;
};
E.setNow = f=>{ nowFn=f; intelCache=null; };
E.money = (n, dp)=> '₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:dp==null?0:dp, maximumFractionDigits:dp==null?0:dp});
E.qtyFmt = q=> (Math.round(q*1000)/1000).toLocaleString('en-IN');
})();
