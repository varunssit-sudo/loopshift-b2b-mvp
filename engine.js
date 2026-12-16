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
  aiModel:'claude-opus-5-5',
  expiryWarnDays:30                                 // flag batches expiring within this many days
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
  ['customers_edit','Customers','Add and edit customers'],
  ['credit','Customers','Change payment terms and credit limits'],
  ['inventory_view','Inventory','See stock, movements and reservations'],
  ['inventory_adjust','Inventory','Adjust stock and record goods received'],
  ['purchase','Purchases','Manage vendors and purchase orders, and receive goods against them'],
  ['intel','Inventory','Inventory intelligence'],
  ['reports','Reports','See reports'],
  ['import','Data','Bulk import products, customers, stock and orders'],
  ['export','Data','Download data as Excel or CSV files'],
  ['tally','Data','Set up the Tally connection, and pull from and send to Tally'],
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
    perms:['dashboard','products_view','products_edit','prices_edit','inventory_view','inventory_adjust','purchase','intel','reports','import','export']},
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
function changed(){ return st.newOrderIds.length || Object.keys(st.orders).length || st.txns.length || Object.keys(st.prodOv).length || st.newProducts.length || Object.keys(st.custOv).length || Object.keys(st.special).length || (st.vendors||[]).length || (st.pos||[]).length || Object.keys(st.specialPct||{}).length || Object.keys(st.custItems||{}).length; }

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
  W.products.forEach(p=>{ if(p.isNew===false && p.shelf==null && LS.SHELF && LS.SHELF[p.cat]) p.shelf=LS.SHELF[p.cat]; if(p.isNew===false && p.cost==null && p.price) p.cost=Math.round(p.price*0.8*100)/100; }); // demo items: typical shelf life by category and a sample cost price
  W.customers = W.customers.concat(st.newCustomers.map(c=>Object.assign({},c)));
  W.customers.forEach(c=>{ if(st.custOv[c.id]) Object.assign(c, st.custOv[c.id]); });
  for(const cid in st.special){ W.special[cid]=W.special[cid]||{}; for(const sku in st.special[cid]){ const v=st.special[cid][sku]; if(v==null) delete W.special[cid][sku]; else W.special[cid][sku]=v; } }
  pmap = Object.fromEntries(W.products.map(p=>[p.sku,p]));
  cmap = Object.fromEntries(W.customers.map(c=>[c.id,c]));
  omap = {};
  W.orders.forEach(o=>{ omap[o.id] = st.orders[o.id] ? st.orders[o.id] : o; });
  st.newOrderIds.forEach(id=>{ omap[id]=st.orders[id]; });
  W.orders = Object.values(omap).sort((a,b)=>a.ts-b.ts);
  W.orders.forEach(o=>{ if(!o.disp && o.seed && (o.st==='Delivered'||o.st==='Dispatched')) o.disp={ts:o.ts+5*36e5, vehicle:'', driver:'', invoice:'INV-'+o.id.slice(4), seed:true}; }); // sample orders: their invoice, so dues and documents work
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
  const sold = t.type==='ISSUE' && t.dP<0 ? -t.dP : t.type==='SALE' ? (+t.q||0) : 0; // SALE: a sale recorded in Tally before LoopShift, demand only
  if(sold>0){ const d=dayOf(t.ts); (demandIdx[t.sku]=demandIdx[t.sku]||{}); demandIdx[t.sku][d]=(demandIdx[t.sku][d]||0)+sold; }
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
    const keep = ['name','hi','cat','aliases','packSize','packUnit','sellUnit','price','gst','active','lead','zone','base','floor','hsn','brand','mfr','cost','img','shelf','group'];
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
    if(!E.canCredit()){ c=Object.assign({}, c); delete c.credit; delete c.terms; }
    const nc = Object.assign({id, outstanding:0, active:true, portal:false, credit:50000, ship:'Same as billing'}, c, {id});
    st.newCustomers.push(nc); W.customers.push(Object.assign({},nc)); cmap[id]=W.customers[W.customers.length-1];
    log('Added customer', nc.name, id); save(); return id;
  }
  const keep=['name','cat','contact','phone','email','gstin','area','bill','ship','credit','portal','active','tally','terms','disc'];
  const was=cmap[c.id]; if(!was) throw new Error('Unknown customer');
  if(((c.credit!==undefined && +c.credit!==+(was.credit||0)) || (c.terms!==undefined && E.termsDays(Object.assign({},was,{terms:c.terms}))!==E.termsDays(was))) && !E.canCredit()) throw new Error('Only the owner can change credit limits and payment terms');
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
  if(price!=null && st.specialPct && st.specialPct[cid]) delete st.specialPct[cid][sku];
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
E.priceFor = function(cid, sku){ return priceFor2(cid, sku); };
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
  else { const rv=E.receivable(c.id); if(rv && rv.overdue>0) o.creditFlag = '₹'+Math.round(rv.overdue).toLocaleString('en-IN')+' overdue, oldest '+rv.oldestLate+' day'+(rv.oldestLate===1?'':'s')+' late'; }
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
/* ---------------- company profile (the wholesaler's own business) ----------------
   Kept in settings (st.cfg.org and st.cfg.orgLogo), so it travels with the rest of the settings: in this browser,
   in the Excel download and, with sign-in, in each business's own settings row. The logo is a small picture
   stored as a data URL, kept under 30,000 characters so it fits one Excel cell. */
const ORG_FIELDS = ['name','legal','tagline','addr1','addr2','city','state','pin','phones','email','website','gstin','pan','licences',
  'bankName','bankAcc','bankIfsc','bankBranch','upi','invPrefix','poPrefix','terms','footer'];
const GST_STATES = {'01':'Jammu and Kashmir','02':'Himachal Pradesh','03':'Punjab','04':'Chandigarh','05':'Uttarakhand','06':'Haryana','07':'Delhi','08':'Rajasthan','09':'Uttar Pradesh','10':'Bihar','11':'Sikkim','12':'Arunachal Pradesh','13':'Nagaland','14':'Manipur','15':'Mizoram','16':'Tripura','17':'Meghalaya','18':'Assam','19':'West Bengal','20':'Jharkhand','21':'Odisha','22':'Chhattisgarh','23':'Madhya Pradesh','24':'Gujarat','26':'Dadra and Nagar Haveli and Daman and Diu','27':'Maharashtra','29':'Karnataka','30':'Goa','31':'Lakshadweep','32':'Kerala','33':'Tamil Nadu','34':'Puducherry','35':'Andaman and Nicobar Islands','36':'Telangana','37':'Andhra Pradesh','38':'Ladakh','97':'Other Territory'};
E.GST_STATES = GST_STATES;
E.stateCode = name=>{ const n=String(name||'').trim().toLowerCase(); return Object.keys(GST_STATES).find(k=>GST_STATES[k].toLowerCase()===n)||''; };
E.org = function(){
  const c = st.cfg||{}, o = c.org||{};
  const out = {name: c.company||DEFAULT_CFG.company, state: c.gstState||DEFAULT_CFG.gstState, invPrefix:'INV-'};
  ORG_FIELDS.forEach(k=>{ if(o[k]!=null && o[k]!=='') out[k]=o[k]; });
  out.logo = c.orgLogo||'';
  const fromGstin = out.gstin && /^\d{2}/.test(out.gstin) ? out.gstin.slice(0,2) : '';
  out.stateCode = fromGstin || E.stateCode(out.state);
  if(fromGstin && GST_STATES[fromGstin]) out.state = GST_STATES[fromGstin];
  out.phoneList = String(out.phones||'').split(/[,;\/\n]+/).map(s=>s.trim()).filter(Boolean);
  out.isSet = !!(o.name || c.orgLogo);
  return out;
};
E.setOrg = function(patch, logo){ need('org');
  const o = Object.assign({}, (st.cfg.org||{}));
  ORG_FIELDS.forEach(k=>{ if(patch[k]!==undefined) o[k]=String(patch[k]==null?'':patch[k]).trim(); });
  if(!o.name) throw new Error('Enter the company name');
  if(o.gstin){ o.gstin=o.gstin.toUpperCase().replace(/\s+/g,''); if(!/^\d{2}[A-Z0-9]{13}$/.test(o.gstin)) throw new Error('GSTIN should be 15 letters and numbers, starting with the 2-digit state code'); if(!GST_STATES[o.gstin.slice(0,2)]) throw new Error('The first two digits of the GSTIN are not a state code'); }
  if(o.pan){ o.pan=o.pan.toUpperCase(); if(!/^[A-Z]{5}\d{4}[A-Z]$/.test(o.pan)) throw new Error('PAN should look like ABCDE1234F'); }
  if(o.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)) throw new Error('Check the email address');
  if(o.website && !/^https?:\/\//i.test(o.website)) o.website='https://'+o.website;
  if(o.pin && !/^\d{6}$/.test(o.pin)) throw new Error('PIN code should be 6 digits');
  if(o.bankIfsc){ o.bankIfsc=o.bankIfsc.toUpperCase(); if(!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(o.bankIfsc)) throw new Error('IFSC should look like SBIN0001234'); }
  if(o.invPrefix && !/^[A-Za-z0-9\/\-]{1,12}$/.test(o.invPrefix)) throw new Error('Invoice number prefix can use letters, numbers, - and /, up to 12 characters');
  st.cfg.org = o;
  if(logo!==undefined){
    if(logo && (typeof logo!=='string' || !/^data:image\/(png|jpeg|webp|svg\+xml|gif);/.test(logo))) throw new Error('The logo must be a PNG, JPG, WebP or SVG picture');
    if(logo && logo.length>30000) throw new Error('The logo is still too large after resizing. Try a simpler or smaller picture');
    if(logo) st.cfg.orgLogo = logo; else delete st.cfg.orgLogo;
  }
  st.cfg.company = o.name;
  log('Updated company profile', o.name+(logo!==undefined?(logo?' (logo changed)':' (logo removed)'):''));
  save();
  return E.org();
};
/* intra-state supply (same state code) is CGST + SGST, inter-state is IGST */
E.placeOfSupply = function(o){
  const c = cmap[o.cust]||{}; const g = String(c.gstin||'');
  const code = /^\d{2}/.test(g) ? g.slice(0,2) : (c.stateCode || E.org().stateCode);
  return {code, state: GST_STATES[code]||'', inter: !!code && code!==E.org().stateCode};
};
E.invoiceNo = o=> o.disp && o.disp.invoice ? o.disp.invoice : '';

/* ---------------- TallyPrime sync ----------------
   The wholesaler runs the LoopShift Tally Connector (tally-connector/) on the computer with TallyPrime. The app talks
   to the connector, never to Tally itself. Settings are shared (st.tally, saved as their own setting, so they need the
   tally permission); the connector key stays in each browser. An order waiting for Tally carries
   o.tallyOut = {so:{st,...}, inv:{st,...}}: 'so' is the Sales Order sent when it is confirmed, 'inv' the Sales invoice
   sent when it is dispatched. st is queued, sent, failed or skipped. The screen (ui-tally.js) does the sending. */
const TALLY_DEFAULT = {url:'', company:'', send:'off', orderType:'Sales Order', invoiceType:'Sales', salesLedger:'Sales', salesLedgerInter:'',
  cgst:'CGST', sgst:'SGST', igst:'IGST', roundOff:'', partyGroup:'Sundry Debtors', godown:'Main Location', custType:''};
E.TALLY_DEFAULT = TALLY_DEFAULT;
E.TALLY_SEND = {off:'Don\'t send', orders:'Confirmed orders, as Sales Orders', invoices:'Dispatched orders, as Sales invoices', both:'Both: a Sales Order when confirmed and a Sales invoice when dispatched'};
E.tallyCfg = ()=>Object.assign({}, TALLY_DEFAULT, (st && st.tally)||{});
E.tallyReady = ()=>{ const t=E.tallyCfg(); return !!(t.url && t.company); };
function tallyUrlOk(u){
  let x; try{ x=new URL(u); }catch(e){ return 'Connector address should look like http://127.0.0.1:9100 or https://something.trycloudflare.com'; }
  if(!/^https?:$/.test(x.protocol) || x.username || x.password || x.search || x.hash) return 'Connector address should be just the address, like http://127.0.0.1:9100';
  if(x.protocol==='http:' && !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(x.hostname)) return 'A plain http address works only on the same computer (127.0.0.1). For another computer, use the https address the connector prints when started with the internet link';
  return '';
}
E.tallyUrlProblem = tallyUrlOk;
E.setTally = function(patch){ need('tally');
  const t = E.tallyCfg(), ch=[];
  Object.keys(TALLY_DEFAULT).forEach(k=>{ if(patch[k]===undefined) return; let v=String(patch[k]==null?'':patch[k]).replace(/\s+/g,' ').trim(); if(v.length>200) throw new Error('Keep Tally names under 200 characters'); if(k==='url') v=v.replace(/\/+$/,''); if(v!==t[k]){ t[k]=v; ch.push(k); } });
  if(!t.url) throw new Error('Paste the connector address. It is shown when the LoopShift Tally Connector starts');
  const up = tallyUrlOk(t.url); if(up) throw new Error(up);
  if(!t.company) throw new Error('Choose the Tally company. Press Test connection to see the companies open in Tally');
  if(!E.TALLY_SEND[t.send]) throw new Error('Choose what to send to Tally');
  ['orderType','invoiceType','salesLedger','cgst','sgst','igst','partyGroup','godown'].forEach(k=>{ if(!t[k]) throw new Error('Fill in every required Tally name'); });
  if(t.custType && !(LS.CAT_DISC||{}).hasOwnProperty(t.custType)) throw new Error('Choose a customer type from the list');
  st.tally = t; if(ch.length) tallyNote('Settings changed', ch.join(', '), true);
  log('Changed Tally settings', ch.join(', ')||'no change'); save(); return E.tallyCfg();
};
E.tallyLog = ()=>(st && st.tallyLog)||[];
function tallyNote(what, detail, ok, ref){
  st.tallyLog = st.tallyLog||[];
  st.tallyLog.unshift({ts:nowFn(), who: st.session.role==='Customer portal' ? 'Portal' : user().name, what, detail:String(detail||'').slice(0,600), ok:!!ok, ref:ref||''});
  if(st.tallyLog.length>150) st.tallyLog.length=150;
}
E.tallyNote = function(what, detail, ok, ref){ need('tally'); tallyNote(what, detail, ok, ref); save(); };
const TALLY_KINDS = {so:'Sales Order', inv:'Sales invoice'};
E.TALLY_KINDS = TALLY_KINDS;
function tallyWants(kind){ const s=E.tallyCfg().send; return E.tallyReady() && (s==='both' || (kind==='so' && s==='orders') || (kind==='inv' && s==='invoices')); }
function tallyQueue(o, kind){
  if(o.tally || o.ch==='tally' || !tallyWants(kind)) return;   // orders that came from Tally are already there
  const t = (o.tallyOut = o.tallyOut||{});
  if(t[kind] && t[kind].st==='sent') return;
  t[kind] = {st:'queued', at:nowFn(), tries:(t[kind]&&t[kind].tries)||0};
  if(E.onTallyQueue) setTimeout(()=>{ try{ E.onTallyQueue(o.id, kind); }catch(e){} }, 0);
}
E.tallyQueue = function(id, kind){ need('tally'); const o=omap[id]; if(!o) throw new Error('Unknown order');
  if(!TALLY_KINDS[kind]) throw new Error('Unknown Tally voucher');
  if(o.tally || o.ch==='tally') throw new Error('This order came from Tally, so it is already there');
  if(o.st==='Cancelled') throw new Error('This order is cancelled');
  if(kind==='so' && !['Confirmed','Picking','Picked','Packed','Dispatched','Delivered'].includes(o.st)) throw new Error('Confirm the order first');
  if(kind==='inv' && !o.disp) throw new Error('Dispatch the order first. The invoice is made at dispatch');
  if(!E.tallyReady()) throw new Error('Set up the Tally connection first');
  const t=(o.tallyOut=o.tallyOut||{}); const was=t[kind]||{};
  t[kind]=Object.assign({}, was, {st:'queued', at:nowFn(), err:''}); touch(o); save(); return t[kind];
};
const ymd = ts=>{ const d=new Date(ts); return d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0'); };
E.tallyDate = ymd;
/* The voucher the connector turns into Tally XML. Every amount is rounded to paise, taxes are summed by ledger,
   and the total is the sum of the parts, so Tally's debit and credit match. */
E.tallyVoucher = function(o, kind){
  const t=E.tallyCfg(), c=cmap[o.cust]; if(!c) throw new Error('The customer of '+o.id+' is missing');
  if(c.id==='C000') throw new Error('Walk-in counter sales are not sent to Tally. Record them in Tally as cash sales');
  const isInv = kind==='inv'; if(isInv && !o.disp) throw new Error(o.id+' has not been dispatched, so it has no invoice yet');
  const pos = E.placeOfSupply(o), inter = pos.inter;
  const salesL = inter && t.salesLedgerInter ? t.salesLedgerInter : t.salesLedger;
  const items=[], tax={};
  (o.lines||[]).forEach(l=>{ const p=pmap[l.sku]; const q = isInv ? shipQty(o,l) : l.q; if(!(q>0)) return;
    if(!p) throw new Error('Item '+l.sku+' on '+o.id+' is missing');
    const amount = r2(q*l.price);
    items.push({name:p.tallyItem||p.name, qty:Math.round(q*1000)/1000, unit:p.tallyUnit||p.sellUnit||'nos', rate:r2(l.price), amount, ledger:salesL, gstRate:+l.gst||0, sku:p.sku});
    const g=+l.gst||0; if(!g) return;
    const put=(name, rate)=>{ const n=String(name).replace(/\{rate\}/g, String(rate)); tax[n]=(tax[n]||0)+amount*rate/100; };
    if(inter) put(t.igst, g); else { put(t.cgst, g/2); put(t.sgst, g/2); }
  });
  if(!items.length) throw new Error(o.id+' has no quantities to send');
  const ledgers = Object.keys(tax).map(n=>({name:n, amount:r2(tax[n])})).filter(x=>x.amount);
  let total = r2(items.reduce((a,i)=>a+i.amount,0) + ledgers.reduce((a,l)=>a+l.amount,0));
  if(t.roundOff){ const rr=Math.round(total), d=r2(rr-total); if(d){ ledgers.push({name:t.roundOff, amount:d}); total=rr; } }
  const v = {voucherType: isInv ? t.invoiceType : t.orderType, action:'Create',
    remoteId:'LoopShift-'+((LS.ED&&LS.ED.id)||'app')+'-'+o.id+'-'+kind,
    date: ymd(isInv ? o.disp.ts : (o.confirmedAt||o.ts)), number: isInv ? (o.disp.invoice||o.id) : o.id,
    reference: o.ref || o.id, party: c.tally||c.name, partyGstin: c.gstin||'', placeOfSupply: pos.state||'',
    narration: ('LoopShift '+o.id+(o.note?' · '+o.note:'')).slice(0,500), godown: t.godown,
    items: items.map(i=>{ const x=Object.assign({}, i); delete x.sku; return x; }), ledgers, total};
  if(isInv){ v.dueDate = o.disp.due ? ymd(o.disp.due) : ''; v.creditDays = o.disp.terms!=null ? +o.disp.terms : E.termsDays(c); if(!v.dueDate) delete v.dueDate; }
  const prev = o.tallyOut && o.tallyOut[kind];
  if(prev && prev.sig) v.action = 'Alter';   // already in Tally: a later send changes that voucher
  return v;
};
const tallySig = v=>JSON.stringify([v.voucherType, v.date, v.number, v.party, v.items, v.ledgers, v.total]);
E.tallySig = tallySig;
/* has the order changed since it went to Tally? */
E.tallyChanged = function(o, kind){ const x=o.tallyOut&&o.tallyOut[kind]; if(!x || x.st!=='sent' || !x.sig) return false; try{ return tallySig(E.tallyVoucher(o,kind))!==x.sig; }catch(e){ return false; } };
/* what to send now: queued vouchers (and failed ones, when retrying) */
E.tallyPending = function(withFailed){ const out=[];
  W.orders.forEach(o=>{ const t=o.tallyOut; if(!t) return; Object.keys(TALLY_KINDS).forEach(k=>{ const x=t[k]; if(x && (x.st==='queued' || (withFailed && x.st==='failed'))) out.push({id:o.id, kind:k}); }); });
  return out;
};
E.tallyCounts = function(){ const n={queued:0, sent:0, failed:0}; W.orders.forEach(o=>{ const t=o.tallyOut; if(t) Object.keys(TALLY_KINDS).forEach(k=>{ if(t[k] && n[t[k].st]!=null) n[t[k].st]++; }); }); return n; };
/* record what happened to one send. res is the connector's answer, or {offline:true, err} when it could not be reached */
E.tallyResult = function(id, kind, v, res){ need('tally');
  const o=omap[id]; if(!o) return; const t=(o.tallyOut=o.tallyOut||{}); const was=t[kind]||{};
  const x = {st:'queued', at:nowFn(), tries:(was.tries||0)+1, vt:v&&v.voucherType||was.vt||'', vno:v&&v.number||was.vno||''};
  if(res && res.ok){ x.st='sent'; x.sig=tallySig(v); x.vchId=res.lastVchId||was.vchId||''; x.err=''; x.tries=0;
    tallyNote((res.duplicate?'Already in Tally: ':(v.action==='Alter'?'Changed in Tally: ':'Sent to Tally: '))+x.vt+' '+x.vno, o.id+' · '+(cmap[o.cust]||{}).name+' · ₹'+v.total, true, o.id);
  } else if(res && res.offline){ x.st='queued'; x.err=String(res.err||'Connector not reachable').slice(0,300); if(was.sig) x.sig=was.sig;
    if(!was.err || was.st!=='queued') tallyNote('Waiting for the connector: '+x.vt+' '+x.vno, x.err, false, o.id);
  } else { x.st='failed'; x.err=((res&&res.messages&&res.messages.join(' · '))||(res&&res.err)||'Tally refused it').slice(0,600); if(was.sig) x.sig=was.sig;
    tallyNote('Tally refused '+x.vt+' '+x.vno, x.err, false, o.id); }
  t[kind]=x; touch(o); save(); return x;
};
/* link LoopShift customers and items to Tally ledgers and stock items (names that differ) */
E.tallyLink = function(spec){ need('tally'); let nc=0, ni=0;
  batch(()=>{
    (spec.customers||[]).forEach(([cid, ledger])=>{ const c=cmap[cid]; if(!c || !ledger) return; ledger=String(ledger).slice(0,200);
      const ov=st.custOv[cid]=st.custOv[cid]||{}; ov.tally = ledger===c.name ? '' : ledger; c.tally=ov.tally;
      const n=st.newCustomers.find(x=>x.id===cid); if(n) n.tally=ov.tally; nc++; });
    (spec.items||[]).forEach(([sku, name, unit])=>{ const p=pmap[sku]; if(!p || !name) return;
      const ov=st.prodOv[sku]=st.prodOv[sku]||{}; ov.tallyItem = String(name).slice(0,200); ov.tallyUnit = String(unit||'').slice(0,30);
      p.tallyItem=ov.tallyItem; p.tallyUnit=ov.tallyUnit; const n=st.newProducts.find(x=>x.sku===sku); if(n){ n.tallyItem=ov.tallyItem; n.tallyUnit=ov.tallyUnit; } ni++; });
    if(nc||ni){ tallyNote('Linked to Tally', (nc?nc+' customer'+(nc===1?'':'s'):'')+(nc&&ni?' and ':'')+(ni?ni+' item'+(ni===1?'':'s'):''), true); log('Linked records to Tally', nc+' customers, '+ni+' items'); }
  });
  return {customers:nc, items:ni};
};

/* ---------------- bulk import: products, customers and sales orders from Tally ----------------
   Every import is two steps. check*() reads the rows and returns, row by row, what would happen and what is wrong,
   without changing anything. import*() then applies a checked plan in one batch with one save at the end. */
const _saveNow = save; let saveHold = 0;
save = function(){ if(saveHold) return; _saveNow(); };
E.save = save;
function batch(fn){ saveHold++; try{ return fn(); } finally { saveHold--; if(!saveHold){ intelCache=null; _saveNow(); } } }

const yn = v=>{ const s=String(v==null?'':v).trim().toLowerCase(); if(s==='') return null; if(['yes','y','true','1','active'].includes(s)) return true; if(['no','n','false','0','inactive'].includes(s)) return false; return undefined; };
const numv = v=>{ if(v==null || v==='') return null; if(typeof v==='number') return v; const s=String(v).replace(/[₹,\s]/g,'').replace(/^rs\.?/i,''); if(s==='') return null; const n=+s; return isNaN(n)?NaN:n; };
const txt = v=>v==null?'':String(v).trim();
E.IMPORT = {
  products:[
    {k:'sku', l:'SKU', req:true, h:'Unique product code. A SKU that already exists updates that product. Leave empty to number a new product from its item group\'s SKU prefix.', ex:'PKD-950'},
    {k:'group', l:'Item group', h:'Name of an item group, from the Lists sheet. Its unit, GST, category and other details fill any empty column on this row.', list:'groups'},
    {k:'name', l:'Product name', req:true, h:'Full name, with pack size.'},
    {k:'cat', l:'Category', req:true, h:'Category code or name, from the Lists sheet.', list:'cats'},
    {k:'sellUnit', l:'Selling unit', req:true, h:'How one unit is sold, for example bag, pack, tin or jar.', list:'units'},
    {k:'packSize', l:'Pack size', req:true, n:true, h:'Quantity in one selling unit, for example 25.'},
    {k:'packUnit', l:'Pack unit', req:true, h:'kg, g, L, ml or pc.', list:'packUnits'},
    {k:'price', l:'Selling price (₹)', req:true, n:true, h:'List price of one selling unit, before GST. Customer prices start from it.'},
    {k:'gst', l:'GST %', req:true, n:true, h:'0, 5, 12, 18 or 28.', list:'gst'},
    {k:'cost', l:'Cost price (₹)', n:true, h:'What one selling unit costs you, before GST. Shown to staff only, for margins.'},
    {k:'brand', l:'Brand', h:'For example Fortune or Borosil.'},
    {k:'mfr', l:'Manufacturer', h:'Company that makes it.'},
    {k:'img', l:'Image URL', h:'Optional https link to a picture. You can also upload pictures named by SKU on the import page.'},
    {k:'hi', l:'Hindi name', h:'Helps the search and handwritten orders.'},
    {k:'floor', l:'Minimum selling price (₹)', n:true, h:'Lowest price any customer can be charged. Empty means 88% of the list price.'},
    {k:'hsn', l:'HSN code', h:'4, 6 or 8 digits. Printed on invoices.'},
    {k:'aliases', l:'Other names', h:'Other names customers use, separated by ;'},
    {k:'lead', l:'Supplier lead time (days)', n:true, h:'Used for reorder suggestions. Empty means 5.'},
    {k:'zone', l:'Storage zone', h:'Where it is kept, for example Rack A.'},
    {k:'shelf', l:'Shelf life (days)', n:true, h:'Days from receipt to expiry. Used when a batch has no expiry date. Empty means no expiry tracking.'},
    {k:'opening', l:'Opening stock', n:true, h:'Stock in hand, in selling units. Only for new SKUs; recorded as an opening stock entry in inventory.'},
    {k:'openBatch', l:'Opening stock batch no.', h:'Batch or lot number of the opening stock.'},
    {k:'openExp', l:'Opening stock expiry date', h:'DD-MM-YYYY. Empty uses the as-of date plus the shelf life.'},
    {k:'openDate', l:'Opening stock as of', h:'DD-MM-YYYY, the date the stock was counted. Empty means today.'},
    {k:'active', l:'Active', yn:true, h:'Yes or No. Empty means Yes.', list:'yn'}
  ],
  groups:[
    {k:'name', l:'Group name', req:true, h:'For example Basmati rice or Glassware. A name that already exists updates that group.'},
    {k:'basis', l:'Grouped by', h:'The type or basis of the group, for example Product type, Brand, Category or Storage.'},
    {k:'prefix', l:'SKU prefix', h:'New items in the group get the next number after this prefix, for example RIC-B gives RIC-B001.'},
    {k:'cat', l:'Category', h:'Category code or name, from the Lists sheet.', list:'cats'},
    {k:'sellUnit', l:'Selling unit', h:'For example bag, pack or jar.', list:'units'},
    {k:'packSize', l:'Pack size', n:true, h:''},
    {k:'packUnit', l:'Pack unit', h:'kg, g, L, ml or pc.', list:'packUnits'},
    {k:'gst', l:'GST %', n:true, h:'0, 5, 12, 18 or 28.', list:'gst'},
    {k:'hsn', l:'HSN code', h:'4, 6 or 8 digits.'},
    {k:'brand', l:'Brand', h:''},
    {k:'mfr', l:'Manufacturer', h:''},
    {k:'shelf', l:'Shelf life (days)', n:true, h:''},
    {k:'lead', l:'Supplier lead time (days)', n:true, h:''},
    {k:'zone', l:'Storage zone', h:''},
    {k:'note', l:'Description', h:''}
  ],
  customers:[
    {k:'name', l:'Customer name', req:true, h:'Business name. A name or code that already exists updates that customer.'},
    {k:'cat', l:'Customer type', req:true, h:'Sets the price category, from the Lists sheet.', list:'custTypes'},
    {k:'phone', l:'Mobile number', req:true, h:'10-digit mobile number. +91 or a leading 0 is fine.'},
    {k:'code', l:'Customer code', h:'Leave empty for a new customer. Use the code (for example C014) to update one.'},
    {k:'contact', l:'Contact person', h:''},
    {k:'email', l:'Email', h:''},
    {k:'gstin', l:'GSTIN', h:'15 characters. Its first two digits decide CGST and SGST, or IGST, on invoices.'},
    {k:'area', l:'Area', h:'Locality, used on delivery lists.'},
    {k:'bill', l:'Billing address', h:''},
    {k:'ship', l:'Shipping address', h:'Empty means same as billing.'},
    {k:'credit', l:'Credit limit (₹)', n:true, h:'Most the customer can owe at once. Empty means ₹50,000. 0 means cash only.'},
    {k:'terms', l:'Payment terms (days)', n:true, h:'Days to pay after delivery; sets each invoice\'s due date. 0 means due on delivery. Empty uses the usual terms for the customer type.'},
    {k:'disc', l:'Discount % on all items', n:true, h:'Percent off each item\'s selling price for this customer, for example 5. Item prices set for the customer come first. Never below an item\'s minimum selling price.'},
    {k:'opening', l:'Opening balance (₹)', n:true, h:'What a new customer owes today, for example the closing balance in Tally. Due from today, by the payment terms.'},
    {k:'portal', l:'Portal access', yn:true, h:'Yes lets the customer order online. Empty means No.', list:'yn'},
    {k:'tally', l:'Tally ledger name', h:'The party ledger name in Tally, if it differs. Used to match Tally orders.'},
    {k:'active', l:'Active', yn:true, h:'Yes or No. Empty means Yes.', list:'yn'}
  ],
  orders:[
    {k:'date', l:'Voucher date', req:true, h:'Date of the sales order or invoice in Tally, as DD-MM-YYYY.'},
    {k:'voucher', l:'Voucher number', req:true, h:'Tally voucher number. Every row of the same voucher repeats it.'},
    {k:'party', l:'Party name', req:true, h:'Customer name, customer code or Tally ledger name.'},
    {k:'item', l:'Stock item', req:true, h:'SKU, product name or Tally stock item name.'},
    {k:'qty', l:'Quantity', req:true, h:'Number of selling units. "10 bag" is fine. A quantity in kg or L is converted to packs.'},
    {k:'rate', l:'Rate (₹)', h:'Price of one unit before GST. Empty means the customer\'s current price.'},
    {k:'unit', l:'Unit', h:'Tally unit, if the quantity is not in selling units.'},
    {k:'amount', l:'Amount (₹)', h:'Line value before GST. Used only when the rate is empty.'},
    {k:'narration', l:'Narration', h:'Saved as the order note.'}
  ]
};
E.importLists = function(){
  return {cats: LS.CATS.map(c=>c.id+' · '+c.name), units:[...new Set(W.products.map(p=>p.sellUnit))].sort(), packUnits:['kg','g','L','ml','pc'],
    gst:[0,5,12,18,28], custTypes:Object.keys(LS.CAT_DISC||{}), yn:['Yes','No'], groups:E.groups().map(g=>g.name)};
};
function catId(v){ const s=txt(v); if(!s) return ''; const id=s.split('·')[0].trim().toUpperCase(); const c=LS.CATS.find(c=>c.id===id) || LS.CATS.find(c=>c.name.toLowerCase()===s.toLowerCase()); return c?c.id:null; }
function cleanPhone(v){ let s=txt(v).replace(/[\s\-()]/g,''); if(typeof v==='number') s=String(v); s=s.replace(/^\+?91(?=\d{10}$)/,'').replace(/^0(?=\d{10}$)/,''); return s; }

E.checkProducts = function(rows){
  const F=E.IMPORT.products, seen={}, out=[], taken={};
  rows.forEach((r,i)=>{
    const e=[], w=[], n=r._row||i+2;
    let g=null; if(txt(r.group)){ g=E.groupByName(r.group); if(!g) e.push('Item group "'+txt(r.group)+'" does not exist. Add it on the Item groups page or the groups template first'); }
    if(g){ r=Object.assign({}, r); GROUP_FILL.forEach(k=>{ if(txt(r[k])==='' && g[k]!=null && g[k]!=='') r[k]=g[k]; }); }
    let sku=txt(r.sku).toUpperCase().replace(/\s+/g,'');
    if(!sku && g && g.prefix){ sku=E.nextSku(g.id, taken); taken[sku]=1; w.push('New SKU '+sku+' from the item group'); }
    F.forEach(f=>{ if(f.req && f.k!=='sku' && txt(r[f.k])==='') e.push(f.l+' is required'+(f.k!=='name'&&f.k!=='price'?' (or set it on the item group)':'')); });
    if(!sku) e.push('SKU is required, unless the item group has a SKU prefix');
    if(sku && !/^[A-Z0-9][A-Z0-9\-_/.]{0,29}$/.test(sku)) e.push('SKU can use letters, numbers, - _ / and ., up to 30 characters');
    if(sku){ if(seen[sku]) e.push('SKU '+sku+' is also on row '+seen[sku]); else seen[sku]=n; }
    const ex = sku && pmap[sku];
    const p = {sku}; if(g) p.group=g.id;
    if(txt(r.name)) p.name=txt(r.name);
    if(txt(r.cat)){ const c=catId(r.cat); if(c) p.cat=c; else e.push('Category "'+txt(r.cat)+'" is not in the list'); }
    if(txt(r.sellUnit)) p.sellUnit=txt(r.sellUnit).toLowerCase();
    const pu=txt(r.packUnit); if(pu){ const m={kg:'kg',kgs:'kg',kilo:'kg',g:'g',gm:'g',gms:'g',gram:'g',l:'L',ltr:'L',litre:'L',liter:'L',ml:'ml',pc:'pc',pcs:'pc',piece:'pc',nos:'pc',no:'pc'}[pu.toLowerCase()]; if(m) p.packUnit=m; else e.push('Pack unit must be kg, g, L, ml or pc'); }
    [['packSize','Pack size'],['price','Selling price'],['cost','Cost price'],['gst','GST %'],['floor','Minimum selling price'],['lead','Supplier lead time'],['opening','Opening stock'],['shelf','Shelf life']].forEach(([k,l])=>{
      const v=numv(r[k]); if(v===null) return; if(isNaN(v)) e.push(l+' must be a number'); else if(v<0) e.push(l+' cannot be negative'); else p[k]=v; });
    if(p.packSize===0) e.push('Pack size must be more than zero');
    if(p.price===0) e.push('Selling price must be more than zero');
    ['brand','mfr'].forEach(k=>{ if(txt(r[k])) p[k]=txt(r[k]).slice(0,80); });
    if(txt(r.img)){ const u=txt(r.img); if(/^https:\/\/[^\s"'<>]+$/i.test(u) && u.length<=1000) p.img=u; else e.push('Image URL must be an https link'); }
    if(p.gst!=null && ![0,5,12,18,28].includes(p.gst)) e.push('GST % must be 0, 5, 12, 18 or 28');
    const price = p.price!=null?p.price:(ex&&ex.price);
    const cst=p.cost!=null?p.cost:(ex&&ex.cost); if(cst && price && cst>price) w.push('Cost price is above the selling price');
    if(p.floor!=null && p.floor>0 && price && p.floor>price) e.push('Minimum selling price is above the selling price');
    if(p.floor===0) delete p.floor;
    if(txt(r.hi)) p.hi=txt(r.hi);
    if(txt(r.hsn)){ const h=txt(r.hsn).replace(/\s+/g,''); if(/^\d{4}(\d{2}){0,2}$/.test(h)) p.hsn=h; else e.push('HSN code should be 4, 6 or 8 digits'); }
    if(txt(r.aliases)) p.aliases=txt(r.aliases).split(/[;|]+/).map(s=>s.trim()).filter(Boolean);
    if(txt(r.zone)) p.zone=txt(r.zone);
    const a=yn(r.active); if(a===undefined) e.push('Active must be Yes or No'); else if(a!==null) p.active=a;
    if(p.shelf!=null && (p.shelf%1 || p.shelf>3650)) e.push('Shelf life must be whole days, up to 3650');
    if(txt(r.openBatch)) p.openBatch=txt(r.openBatch).slice(0,40);
    ['openExp','openDate'].forEach(k=>{ if(txt(r[k])!==''){ const d=parseDate(r[k]); if(d==null) e.push((k==='openExp'?'Opening stock expiry date':'Opening stock as-of date')+' "'+txt(r[k])+'" is not a date. Use DD-MM-YYYY'); else p[k]=d; } });
    if(p.openDate!=null && p.openDate>nowFn()) e.push('The opening stock as-of date is in the future');
    if((p.openBatch||p.openExp!=null||p.openDate!=null) && !(p.opening>0)) w.push('Batch, expiry and as-of date are used only with an opening stock quantity');
    if(p.openExp!=null && p.openExp<E.today0()) w.push('The opening stock has already expired');
    if(p.opening!=null && ex){ w.push('Opening stock is only for new products, so it is ignored. Use Adjustments and receipts for this SKU'); ['opening','openBatch','openExp','openDate'].forEach(k=>delete p[k]); }
    if(ex && p.floor==null && p.price!=null && ex.floor && ex.floor>p.price) e.push('The new selling price is below this product\'s minimum selling price of ₹'+ex.floor);
    out.push({n, key:sku||'(no SKU)', label:p.name||(ex&&ex.name)||'', action: ex?'update':'new', errors:e, warnings:w, item:p});
  });
  return summary(out);
};
E.importProducts = function(plan){ need('import');
  let made=0, upd=0, stock=0;
  batch(()=>{ plan.rows.filter(r=>!r.errors.length).forEach(r=>{
    const p=Object.assign({}, r.item); const open=p.opening, ob={batch:p.openBatch, exp:p.openExp, date:p.openDate}; ['opening','openBatch','openExp','openDate'].forEach(k=>delete p[k]);
    if(r.action==='new'){
      E.saveProduct(Object.assign({hi:'', aliases:[], lead:5, zone:'Rack A', active:true, base:p.name}, p), true); made++;
      if(open>0){ E.addOpening(p.sku, open, Object.assign(ob,{ref:'IMPORT', note:'Opening stock from bulk import'})); stock++; }
    } else { E.saveProduct(p,false); upd++; }
  }); log('Bulk imported products', made+' added, '+upd+' updated'+(stock?', opening stock for '+stock:'')); });
  return {made, upd, stock};
};

E.setProductImage = function(sku, img){ need('products_edit');
  if(!pmap[sku]) throw new Error('Unknown product '+sku);
  if(img && !(/^data:image\/(png|jpeg|webp|gif|svg\+xml);/.test(img) || /^https:\/\//i.test(img))) throw new Error('Not a picture');
  if(img && img.length>30000) throw new Error('The picture is too large');
  E.saveProduct({sku, img:img||''}, false);
};
E.setProductImages = function(list){ batch(()=>{ list.forEach(x=>E.setProductImage(x.sku, x.img)); log('Uploaded product pictures', list.length+' products'); }); };
E.checkCustomers = function(rows){
  const seen={}, out=[], types=Object.keys(LS.CAT_DISC||{});
  const byName = {}; W.customers.forEach(c=>{ byName[norm(c.name)]=c; });
  rows.forEach((r,i)=>{
    const e=[], w=[], n=r._row||i+2;
    E.IMPORT.customers.forEach(f=>{ if(f.req && txt(r[f.k])==='') e.push(f.l+' is required'); });
    const code=txt(r.code).toUpperCase();
    let ex=null;
    if(code){ ex=cmap[code]; if(!ex) e.push('No customer has the code '+code+'. Leave the code empty to add a new customer'); }
    if(!ex && txt(r.name)) ex=byName[norm(r.name)]||null;
    if(ex && ex.id==='C000') e.push('The walk-in customer cannot be changed by import');
    const c = {};
    if(txt(r.name)){ c.name=txt(r.name); const k=norm(c.name); if(seen[k]) e.push('This customer is also on row '+seen[k]); else seen[k]=n; }
    if(txt(r.cat)){ const t=types.find(x=>x.toLowerCase()===txt(r.cat).toLowerCase()); if(t) c.cat=t; else e.push('Customer type must be one of: '+types.join(', ')); }
    if(txt(r.phone)!==''){ const ph=cleanPhone(r.phone); if(/^[6-9]\d{9}$/.test(ph)) c.phone=ph; else if(/^\d{10,12}$/.test(ph)){ c.phone=ph; w.push('Phone '+ph+' does not look like a mobile number'); } else e.push('Mobile number should be 10 digits'); }
    ['contact','area','bill','tally'].forEach(k=>{ if(txt(r[k])) c[k]=txt(r[k]); });
    if(txt(r.ship)) c.ship=txt(r.ship);
    if(txt(r.email)){ if(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(txt(r.email))) c.email=txt(r.email); else e.push('Email "'+txt(r.email)+'" is not valid'); }
    if(txt(r.gstin)){ const g=txt(r.gstin).toUpperCase().replace(/\s+/g,''); if(/^\d{2}[A-Z0-9]{13}$/.test(g) && GST_STATES[g.slice(0,2)]) c.gstin=g; else e.push('GSTIN should be 15 characters starting with a 2-digit state code'); }
    const cr=numv(r.credit); if(cr!==null){ if(isNaN(cr)||cr<0) e.push('Credit limit must be a number, 0 or more'); else c.credit=cr; }
    const dc=numv(r.disc); if(dc!==null){ if(isNaN(dc)||dc<0||dc>90) e.push('Discount % must be between 0 and 90'); else c.disc=dc||null; }
    const tm=numv(r.terms); if(tm!==null){ if(isNaN(tm)||tm<0||tm>365||tm!==Math.round(tm)) e.push('Payment terms must be whole days from 0 to 365'); else c.terms=tm; }
    const ob=numv(r.opening); if(ob!==null){ if(isNaN(ob)) e.push('Opening balance must be a number'); else if(ex) w.push('Opening balance is only for new customers, so it is ignored. Record payments on the customer page'); else if(ob!==0){ c.outstanding=r2(ob); c.openingAt=nowFn(); } }
    const po=yn(r.portal); if(po===undefined) e.push('Portal access must be Yes or No'); else if(po!==null) c.portal=po;
    const a=yn(r.active); if(a===undefined) e.push('Active must be Yes or No'); else if(a!==null) c.active=a;
    if(ex && !code) w.push('Updates the existing customer '+ex.id+' with the same name');
    if(!E.canCredit() && (c.credit!=null || c.terms!=null) && (!ex || (c.credit!=null && +c.credit!==+(ex.credit||0)) || (c.terms!=null && E.termsDays(Object.assign({},ex,{terms:c.terms}))!==E.termsDays(ex)))) e.push('Only the owner can set credit limits and payment terms. Clear those two columns, or ask the owner to import this file');
    out.push({n, key: ex?ex.id:'New', label:c.name||(ex&&ex.name)||'', action: ex?'update':'new', id: ex&&ex.id, errors:e, warnings:w, item:c});
  });
  return summary(out);
};
E.importCustomers = function(plan){ need('import');
  let made=0, upd=0;
  batch(()=>{ plan.rows.filter(r=>!r.errors.length).forEach(r=>{
    if(r.action==='new'){ E.saveCustomer(Object.assign({contact:'',phone:'',email:'',gstin:'',area:'',bill:'',ship:'Same as billing',credit:50000,portal:false,active:true}, r.item), true); made++; }
    else { E.saveCustomer(Object.assign({id:r.id}, r.item), false); upd++; }
  }); log('Bulk imported customers', made+' added, '+upd+' updated'); });
  return {made, upd};
};

/* dates: DD-MM-YYYY, DD/MM/YY, YYYY-MM-DD, YYYYMMDD (Tally XML), 1-Apr-2025 (Tally reports), Excel dates */
const MON={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
function parseDate(v){
  if(v instanceof Date && !isNaN(v)) return new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate(), 12).getTime();
  if(typeof v==='number' && v>1e11) return v; // already a time stamp
  if(typeof v==='number' && v>20000 && v<80000){ const d=new Date(Date.UTC(1899,11,30)+v*864e5); return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),12).getTime(); } // Excel serial date
  const s=txt(v); let m, y, mo, d;
  if((m=/^(\d{4})(\d{2})(\d{2})$/.exec(s))){ y=+m[1]; mo=+m[2]-1; d=+m[3]; }
  else if((m=/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s))){ y=+m[1]; mo=+m[2]-1; d=+m[3]; }
  else if((m=/^(\d{1,2})[-\/. ](\d{1,2})[-\/. ](\d{2,4})$/.exec(s))){ d=+m[1]; mo=+m[2]-1; y=+m[3]; }
  else if((m=/^(\d{1,2})[-\/ ]([A-Za-z]{3})[A-Za-z]*[-\/ ,]+(\d{2,4})$/.exec(s))){ d=+m[1]; mo=MON[m[2].toLowerCase()]; y=+m[3]; }
  else return null;
  if(y<100) y+=2000;
  if(mo==null || mo<0 || mo>11 || d<1 || d>31) return null;
  const t=new Date(y,mo,d,12); if(t.getMonth()!==mo) return null; return t.getTime();
}
E.parseDate = parseDate;
/* "10 bag", "10 bag = 250 kg", "120.00/bag" */
function qtyUnit(v){ if(typeof v==='number') return {q:v, u:''}; const m=/(-?[\d,]*\.?\d+)\s*([A-Za-z.]*)/.exec(txt(v)); return m?{q:Math.abs(+m[1].replace(/,/g,'')), u:m[2].replace(/\.$/,'').toLowerCase()}:{q:NaN,u:''}; }
E.qtyUnit = qtyUnit;
const UNIT_EQ={kg:'kg',kgs:'kg',kilo:'kg',kilogram:'kg',g:'g',gm:'g',gms:'g',gram:'g',grams:'g',l:'L',ltr:'L',ltrs:'L',litre:'L',liter:'L',litres:'L',ml:'ml',mls:'ml'};
function findCustomer(v){
  const s=txt(v); if(!s) return null; if(cmap[s.toUpperCase()]) return cmap[s.toUpperCase()];
  const k=norm(s); return W.customers.find(c=>norm(c.name)===k) || W.customers.find(c=>c.tally && norm(c.tally)===k) || null;
}
function findProduct(v){
  const s=txt(v); if(!s) return {p:null};
  const sku=s.toUpperCase().replace(/\s+/g,''); if(pmap[sku]) return {p:pmap[sku]};
  const k=norm(s);
  const exact = W.products.find(p=>norm(p.name)===k) || W.products.find(p=>(p.aliases||[]).some(a=>norm(a)===k)) || W.products.find(p=>p.hi && norm(p.hi)===k);
  if(exact) return {p:exact};
  const m=E.match(s,2); if(m[0] && m[0].score>=0.8 && (!m[1] || m[0].score-m[1].score>=0.15)) return {p:pmap[m[0].sku], guess:true};
  return {p:null, sugg: m[0] && pmap[m[0].sku]};
}
const tallyRef = vno=>'Tally '+vno;
E.checkOrders = function(rows, mode){
  mode = mode==='history'?'history':'open';
  const groups=new Map(), out=[], done=new Set(W.orders.filter(o=>o.tally).map(o=>o.tally));
  let last={};
  rows.forEach((r,i)=>{
    // Tally reports often show date, number and party only on a voucher's first row
    const g={date:txt(r.date)!==''?r.date:last.date, voucher:txt(r.voucher)||last.voucher, party:txt(r.party)||last.party};
    if(txt(r.voucher)) last=g; else if(txt(r.item)) last=g;
    const vno=txt(g.voucher), key=vno||('row '+(r._row||i+2));
    if(!groups.has(key)) groups.set(key,{vno, date:g.date, party:g.party, narration:txt(r.narration), lines:[], rows:[]});
    const G=groups.get(key); G.rows.push(r._row||i+2); if(txt(r.narration)&&!G.narration) G.narration=txt(r.narration);
    if(txt(g.party) && txt(G.party) && norm(g.party)!==norm(G.party)) G.partyClash=txt(g.party);
    G.lines.push({r, n:r._row||i+2});
  });
  const now=nowFn();
  groups.forEach(G=>{
    const e=[], w=[];
    if(!G.vno) e.push('Voucher number is required');
    const ts=parseDate(G.date);
    if(txt(G.date)==='') e.push('Voucher date is required'); else if(ts==null) e.push('Voucher date "'+txt(G.date)+'" is not a date. Use DD-MM-YYYY');
    else if(ts>now+864e5) e.push('Voucher date is in the future');
    if(G.partyClash) e.push('Rows of this voucher name two parties: '+txt(G.party)+' and '+G.partyClash);
    const c=findCustomer(G.party);
    if(!txt(G.party)) e.push('Party name is required'); else if(!c) e.push('No customer matches "'+txt(G.party)+'". Import the customer first, or put this name in its Tally ledger name');
    else if(!c.active) e.push(c.name+' is inactive');
    if(G.vno && done.has(G.vno)) w.push('Voucher '+G.vno+' was imported before, so it is skipped');
    const lines=[];
    G.lines.forEach(({r,n})=>{
      const pre='Row '+n+': ';
      if(!txt(r.item)) { if(txt(r.qty)!=='' || txt(r.rate)!=='') e.push(pre+'Stock item is required'); return; }
      const f=findProduct(r.item);
      if(!f.p){ e.push(pre+'No product matches "'+txt(r.item)+'"'+(f.sugg?'. Did you mean '+f.sugg.sku+' '+f.sugg.name+'?':'')); return; }
      const p=f.p; if(f.guess) w.push(pre+'"'+txt(r.item)+'" was matched to '+p.sku+' '+p.name+'. Check it');
      if(!p.active) e.push(pre+p.name+' is inactive');
      const qu=qtyUnit(r.qty); let q=qu.q, unit=(txt(r.unit)||qu.u||'').toLowerCase();
      if(txt(r.qty)===''){ e.push(pre+'Quantity is required'); return; }
      if(!(q>0)){ e.push(pre+'Quantity must be a number more than zero'); return; }
      let rate=null; const rr=txt(r.rate);
      if(rr!==''){ const ru=qtyUnit(String(r.rate).split('/')[0]); rate=ru.q; if(isNaN(rate)||rate<=0){ e.push(pre+'Rate must be a number more than zero'); return; } const rper=(String(r.rate).split('/')[1]||'').trim().toLowerCase(); if(rper && !unit) unit=rper; }
      else if(numv(r.amount)>0) rate=Math.round(numv(r.amount)/q*100)/100;
      const eq=UNIT_EQ[unit];
      if(eq && eq===p.packUnit && p.sellUnit!==p.packUnit && p.packSize>0 && !(p.sellUnit==='kg'||p.sellUnit==='g')){
        const q2=Math.round(q/p.packSize*1000)/1000; w.push(pre+'Converted '+q+' '+unit+' to '+q2+' '+p.sellUnit+(q2===1?'':'s')+' of '+p.packSize+' '+p.packUnit);
        if(rate!=null && rr!=='') rate=Math.round(rate*p.packSize*100)/100; q=q2;
      } else if(eq && eq!==p.packUnit){ e.push(pre+'The quantity is in '+unit+' but '+p.name+' is sold in '+p.packSize+' '+p.packUnit+' '+p.sellUnit+'s'); return; }
      if(rate!=null && c){ const b=E.basePrice(p.sku); if(rate<b){ if(mode==='open') e.push(pre+'Rate ₹'+rate+' is below the minimum selling price of ₹'+b+' for '+p.name); else w.push(pre+'Rate ₹'+rate+' is below today\'s minimum selling price of ₹'+b); } }
      lines.push({sku:p.sku, q, rate, n});
    });
    if(!lines.length && !e.length) e.push('No item lines found for this voucher');
    const val = lines.reduce((s,l)=>s+l.q*(l.rate!=null?l.rate:(c?E.priceFor(c.id,l.sku).price:0)),0);
    out.push({n:G.rows[0], rows:G.rows, key:G.vno||'(no number)', label:(c?c.name:txt(G.party)), date:ts, action: done.has(G.vno)?'skip':'new', errors:e, warnings:w,
      item:{vno:G.vno, ts, cust:c&&c.id, narration:G.narration, lines}, value:val});
  });
  const s=summary(out); s.mode=mode; return s;
};
E.importOrders = function(plan){ need('import');
  const mode=plan.mode, made=[];
  batch(()=>{ plan.rows.filter(r=>!r.errors.length && r.action!=='skip').forEach(r=>{
    const it=r.item, c=cmap[it.cust];
    if(W.orders.some(o=>o.tally===it.vno)) return;
    const lines=it.lines.map(l=>({sku:l.sku, q:l.q, price: l.rate!=null?l.rate:E.priceFor(c.id,l.sku).price, gst:pmap[l.sku].gst, src: l.rate!=null?'Tally rate':E.priceFor(c.id,l.sku).source}));
    const merged=[]; lines.forEach(l=>{ const x=merged.find(m=>m.sku===l.sku&&m.price===l.price); if(x) x.q=Math.round((x.q+l.q)*1000)/1000; else merged.push(l); });
    const o={id:nextId(), cust:c.id, ch:'tally', ts:it.ts, lines:merged, st:'Draft', note:it.narration||'', ref:tallyRef(it.vno), tally:it.vno, by:user().name, hist:[]};
    hist(o,'Imported from Tally voucher '+it.vno+' dated '+new Date(it.ts).toLocaleDateString('en-IN'));
    persistOrder(o);
    if(mode==='history'){
      o.st='Delivered'; o.deliveredAt=it.ts; o.lines.forEach(l=>{ l.ship=l.q; l.res=0; });
      o.disp={ts:it.ts, vehicle:'Recorded in Tally', driver:'', invoice:it.vno};
      o.lines.forEach(l=>{ const t={id:W.txns.length+1, ts:it.ts, sku:l.sku, type:'SALE', dP:0, dR:0, q:l.q, ref:o.id, note:'Sold in Tally, voucher '+it.vno+' (history only, stock unchanged)', by:user().name}; W.txns.push(t); st.txns.push(t); addToIndex(t); });
      hist(o,'Recorded as delivered in Tally. Stock was not changed');
    } else {
      const cc=E.creditCheck(c.id, E.orderTotals(o).total);
      if(!cc.ok) o.creditFlag='Over credit limit by ₹'+Math.round(cc.over).toLocaleString('en-IN');
      if(!cc.ok && E.cfg().creditCheck==='block'){ o.st='Pending approval'; hist(o,'Held for approval: over credit limit'); }
      else confirm(o);
    }
    made.push(o.id);
  }); log('Imported orders from Tally', made.length+' '+(mode==='history'?'completed (history)':'open')+' orders'); });
  return {made};
};
function summary(rows){
  const bad=rows.filter(r=>r.errors.length).length;
  return {rows, total:rows.length, bad, ok:rows.length-bad, fresh:rows.filter(r=>!r.errors.length&&r.action==='new').length,
    upd:rows.filter(r=>!r.errors.length&&r.action==='update').length, skip:rows.filter(r=>r.action==='skip').length, warn:rows.filter(r=>r.warnings.length).length};
}

/* ---------------- payment terms, invoices, payments and overdue amounts ----------------
   Each customer has a credit limit (0 = cash only) and payment terms in days (0 = due on delivery).
   Dispatch makes the invoice and stores its due date. The balance owed (outstanding) is matched to the newest
   invoices first, so the unpaid part of each invoice, and how late it is, can be shown and used for reminders. */
const TERMS_DEFAULT = {'Walk-in':0,'Restaurant':15,'Hotel':30,'Caterer':7,'Institution':30,'Retailer':15,'CBSE school':30,'ICSE school':30,'Govt school':45,'Junior college':30,'Coaching centre':15};
E.TERMS = [[0,'Due on delivery'],[7,'7 days'],[15,'15 days'],[21,'21 days'],[30,'30 days'],[45,'45 days'],[60,'60 days'],[90,'90 days']];
E.termsDays = c=>{ if(!c) return 0; if(c.terms!=null && c.terms!=='' && !isNaN(+c.terms)) return +c.terms; if(!c.credit) return 0; const d=TERMS_DEFAULT[c.cat]; return d!=null?d:15; };
E.termsLabel = d=> +d===0 ? 'Due on delivery' : (+d)+' days';
E.canCredit = ()=>E.can('credit');
const endOfDay = ts=>{ const d=new Date(ts); d.setHours(23,59,59,999); return d.getTime(); };
E.dueDate = (ts, days)=>endOfDay(ts + (+days||0)*DAY);
const r2 = n=>Math.round(n*100)/100;
E.receivable = function(cid, at){
  const c=cmap[cid]; if(!c) return null;
  const now=at||nowFn(), t=E.termsDays(c);
  let left=r2(c.outstanding||0);
  const inv=W.orders.filter(o=>o.cust===cid && o.disp && o.st!=='Cancelled').map(o=>({id:o.id, no:o.disp.invoice||o.id, date:o.disp.ts, due:o.disp.due||E.dueDate(o.disp.ts, o.disp.terms!=null?o.disp.terms:t), amount:r2(E.orderTotals(o).total)})).sort((a,b)=>b.date-a.date);
  inv.forEach(i=>{ i.open=Math.max(0, Math.min(left, i.amount)); left=r2(left-i.open); });
  const items=inv.filter(i=>i.open>0.004);
  if(left>0.004){ const at0=c.openingAt||W.t0; items.push({id:'', no:'Opening balance', date:at0, due:E.dueDate(at0,t), amount:left, open:left, opening:true}); }
  const d0=new Date(now); d0.setHours(0,0,0,0);
  items.forEach(i=>{ i.late=Math.max(0, Math.ceil((d0.getTime()-i.due)/DAY)); i.overdue=i.due<d0.getTime(); i.daysToDue=Math.ceil((i.due-now)/DAY); });
  items.sort((a,b)=>a.due-b.due);
  const b={current:0,d30:0,d60:0,d90:0,d90p:0};
  items.forEach(i=>{ if(!i.overdue) b.current+=i.open; else if(i.late<=30) b.d30+=i.open; else if(i.late<=60) b.d60+=i.open; else if(i.late<=90) b.d90+=i.open; else b.d90p+=i.open; });
  const overdue=r2(items.filter(i=>i.overdue).reduce((s,i)=>s+i.open,0));
  const dueWeek=r2(items.filter(i=>!i.overdue && i.daysToDue<=7).reduce((s,i)=>s+i.open,0));
  const first=items.find(i=>i.overdue);
  return {c, terms:t, outstanding:r2(c.outstanding||0), advance: c.outstanding<0?r2(-c.outstanding):0, items, overdue, dueWeek, buckets:b,
    oldestLate: first?first.late:0, nextDue: (items.find(i=>!i.overdue)||{}).due||null, limit:c.credit||0,
    headroom: c.credit? r2(c.credit-(c.outstanding||0)) : 0, payments:(c.payments||[]).slice().sort((a,b)=>b.ts-a.ts)};
};
E.receivables = at=>W.customers.filter(c=>c.id!=='C000').map(c=>E.receivable(c.id, at));
E.PAY_MODES = ['UPI','NEFT / RTGS / IMPS','Cheque','Cash','Card','Adjustment'];
E.recordPayment = function(cid, p){ need('credit','customers_edit');
  const c=cmap[cid]; if(!c || cid==='C000') throw new Error('Choose a customer');
  const amt=r2(+p.amount); if(!(amt>0)) throw new Error('Enter the amount received');
  const ts=p.date?parseDate(p.date):nowFn(); if(ts==null) throw new Error('Check the date');
  if(ts>nowFn()+DAY) throw new Error('The payment date is in the future');
  const mode=E.PAY_MODES.includes(p.mode)?p.mode:'UPI';
  const pay={id:'PAY-'+(st.paySeq=(st.paySeq||5001)+1), ts, amount:amt, mode, ref:txt(p.ref).slice(0,60), note:txt(p.note).slice(0,200), by:user().name};
  c.payments=(c.payments||[]).concat([pay]); c.outstanding=r2((c.outstanding||0)-amt);
  const ov=st.custOv[cid]=st.custOv[cid]||{}; ov.payments=c.payments; ov.outstanding=c.outstanding;
  const nc=st.newCustomers.find(x=>x.id===cid); if(nc){ nc.payments=c.payments; nc.outstanding=c.outstanding; }
  log('Recorded payment', '₹'+amt.toLocaleString('en-IN')+' from '+c.name+' by '+mode+(pay.ref?' ('+pay.ref+')':''), cid);
  save(); return pay;
};
E.creditInfo = function(cid, value){
  const r=E.receivable(cid); if(!r) return null; const cc=E.creditCheck(cid, value||0);
  return Object.assign({}, cc, {terms:r.terms, overdue:r.overdue, oldestLate:r.oldestLate, outstanding:r.outstanding});
};

/* ---------------- item groups ----------------
   Kept in st.cfg.groups, so they travel with the configuration (and the per-business 'cfg' setting on the sign-in branch).
   A group fills empty details of items made in it and can number their SKUs. */
const GROUP_FILL = ['cat','sellUnit','packSize','packUnit','gst','hsn','brand','mfr','shelf','lead','zone'];
E.GROUP_FILL = GROUP_FILL;
E.groups = ()=>(st.cfg.groups||[]).slice();
E.group = id=>(st.cfg.groups||[]).find(g=>g.id===id)||null;
E.groupByName = v=>{ const k=norm(txt(v)); return (st.cfg.groups||[]).find(g=>norm(g.name)===k || g.id===txt(v))||null; };
E.groupCount = id=>W.products.filter(p=>p.group===id).length;
function cleanGroup(g){
  const o={name:txt(g.name).slice(0,60)};
  if(!o.name) throw new Error('Give the group a name');
  ['basis','hsn','brand','mfr','zone','note','sellUnit'].forEach(k=>{ if(txt(g[k])) o[k]=txt(g[k]).slice(0, k==='note'?200:60); });
  if(o.sellUnit) o.sellUnit=o.sellUnit.toLowerCase();
  if(txt(g.prefix)){ o.prefix=txt(g.prefix).toUpperCase().replace(/\s+/g,''); if(!/^[A-Z0-9][A-Z0-9\-_/.]{0,19}$/.test(o.prefix)) throw new Error('SKU prefix can use letters, numbers, - _ / and ., up to 20 characters'); }
  if(txt(g.cat)){ const c=catId(g.cat); if(!c) throw new Error('Category "'+txt(g.cat)+'" is not in the list'); o.cat=c; }
  if(txt(g.packUnit)){ const m={kg:'kg',g:'g',l:'L',ml:'ml',pc:'pc'}[txt(g.packUnit).toLowerCase()]; if(!m) throw new Error('Pack unit must be kg, g, L, ml or pc'); o.packUnit=m; }
  [['packSize','Pack size'],['gst','GST %'],['shelf','Shelf life'],['lead','Lead time']].forEach(([k,l])=>{ const v=numv(g[k]); if(v===null) return; if(isNaN(v)||v<0) throw new Error(l+' must be a number, 0 or more'); o[k]=v; });
  if(o.gst!=null && ![0,5,12,18,28].includes(o.gst)) throw new Error('GST % must be 0, 5, 12, 18 or 28');
  if(o.hsn && !/^\d{4}(\d{2}){0,2}$/.test(o.hsn)) throw new Error('HSN code should be 4, 6 or 8 digits');
  if(o.packSize===0) delete o.packSize;
  return o;
}
E.saveGroup = function(g, id){ need('products_edit');
  const list = st.cfg.groups = (st.cfg.groups||[]).slice();
  const o = cleanGroup(g);
  const dup = list.find(x=>norm(x.name)===norm(o.name) && x.id!==id); if(dup) throw new Error('There is already a group called '+dup.name);
  if(o.prefix){ const pd=list.find(x=>x.prefix===o.prefix && x.id!==id); if(pd) throw new Error('The group '+pd.name+' already uses the SKU prefix '+o.prefix); }
  if(id){ const i=list.findIndex(x=>x.id===id); if(i<0) throw new Error('Unknown group'); list[i]=Object.assign({id}, o); log('Edited item group', o.name); }
  else { st.groupSeq=(st.groupSeq||0)+1; id='G'+String(st.groupSeq).padStart(3,'0'); while(list.some(x=>x.id===id)){ st.groupSeq++; id='G'+String(st.groupSeq).padStart(3,'0'); } list.push(Object.assign({id}, o)); log('Added item group', o.name); }
  save(); return id;
};
E.deleteGroup = function(id){ need('products_edit');
  const g=E.group(id); if(!g) throw new Error('Unknown group');
  const n=E.groupCount(id); if(n) throw new Error(n+' item'+(n===1?' is':'s are')+' in this group. Move them to another group first');
  st.cfg.groups=(st.cfg.groups||[]).filter(x=>x.id!==id); log('Deleted item group', g.name); save();
};
/* next free SKU for a group: prefix + 3-digit number above the highest used */
E.nextSku = function(id, taken){
  const g=E.group(id); if(!g||!g.prefix) return '';
  const re=new RegExp('^'+g.prefix.replace(/[.*+?^${}()|[\]\\\/]/g,'\\$&')+'(\\d+)$'); let max=0;
  W.products.forEach(p=>{ const m=re.exec(p.sku); if(m) max=Math.max(max,+m[1]); });
  Object.keys(taken||{}).forEach(s=>{ const m=re.exec(s); if(m) max=Math.max(max,+m[1]); });
  return g.prefix+String(max+1).padStart(3,'0');
};
/* fills a product's empty fields from its group */
E.groupDefaults = function(id){ const g=E.group(id); const o={}; if(g) GROUP_FILL.forEach(k=>{ if(g[k]!=null && g[k]!=='') o[k]=g[k]; }); return o; };
E.checkGroups = function(rows){
  const out=[], seen={};
  rows.forEach((r,i)=>{ const e=[], w=[], n=r._row||i+2; let item=null;
    if(!txt(r.name)) e.push('Group name is required');
    else { const k=norm(r.name); if(seen[k]) e.push('This group is also on row '+seen[k]); else seen[k]=n; }
    try{ if(txt(r.name)) item=cleanGroup(r); }catch(err){ e.push(err.message); }
    const ex = txt(r.name) && E.groupByName(r.name);
    if(item && item.prefix){ const pd=E.groups().find(x=>x.prefix===item.prefix && (!ex || x.id!==ex.id)); if(pd) e.push('The group '+pd.name+' already uses the SKU prefix '+item.prefix); }
    out.push({n, key:txt(r.name)||'(no name)', label:item&&item.basis||'', action: ex?'update':'new', errors:e, warnings:w, item, id: ex?ex.id:null});
  });
  return summary(out);
};
E.importGroups = function(plan){ need('import'); let made=0, upd=0;
  batch(()=>{ plan.rows.filter(r=>!r.errors.length).forEach(r=>{ if(r.id){ E.saveGroup(Object.assign({}, E.group(r.id), r.item), r.id); upd++; } else { E.saveGroup(r.item); made++; } });
    log('Bulk imported item groups', made+' added, '+upd+' updated'); });
  return {made, upd};
};

/* ---------------- batches and expiry ----------------
   Each stock-in movement (opening stock, goods receipt) can carry a batch no. and an expiry date.
   With no date, expiry = receipt date + the item's shelf life. Stock in hand is matched to the newest
   stock-ins first (older stock is taken as sold first), which gives what is left of each batch. */
E.expiryWarnDays = ()=>Math.max(1, +E.cfg().expiryWarnDays||30);
function stampIn(t, o){ if(o.batch) t.batch=txt(o.batch).slice(0,40); if(o.exp!=null && o.exp!=='') t.exp=+o.exp; return t; }
/* short-life items get a shorter warning: a quarter of the shelf life, at most the configured window */
E.nearDays = p=>{ const w=E.expiryWarnDays(); return p && p.shelf>0 ? Math.min(w, Math.max(2, Math.round(p.shelf/4))) : w; };
E.addOpening = function(sku, qty, o){ need('inventory_adjust');
  o=o||{}; qty=+qty; if(!(qty>0)) throw new Error('Enter the opening stock quantity');
  if(!pmap[sku]) throw new Error('Unknown product '+sku);
  let ts=o.date!=null&&o.date!==''?+o.date:nowFn(); if(ts>nowFn()) throw new Error('The as-of date is in the future');
  if(o.date!=null&&o.date!==''){ const d=new Date(ts); d.setHours(12,0,0,0); ts=Math.min(d.getTime(), nowFn()); }
  if(o.exp!=null && o.exp!=='' && isNaN(+o.exp)) throw new Error('The expiry date is not valid');
  const t=post(sku,'OPENING',qty,0,o.ref||'OPENING',o.note||'Opening stock',ts); stampIn(t,o);
  if(!o.ref) log('Opening stock', sku+' +'+qty+(o.batch?' · batch '+o.batch:''), sku);
  save(); return t;
};
E.batches = function(sku){
  const p=pmap[sku]; if(!p) return [];
  const ins=(bySku[sku]||[]).filter(t=>t.dP>0 && (t.type==='RECEIPT'||t.type==='OPENING'||t.type==='ADJUST')).slice().sort((a,b)=>b.ts-a.ts);
  let left=Math.max(0, E.bal(sku).P); const out=[]; const warn=E.nearDays(p); const today=E.today0();
  for(const t of ins){ if(left<=1e-9) break; const q=Math.min(left, t.dP); left-=q;
    let exp = t.exp!=null ? t.exp : (p.shelf>0 && t.type!=='ADJUST' ? t.ts + p.shelf*DAY : null);
    if(exp!=null){ const d=new Date(exp); d.setHours(23,59,59,999); exp=d.getTime(); }
    const days = exp==null?null:Math.floor((exp-today)/DAY);
    out.push({ts:t.ts, ref:t.ref, type:t.type, batch:t.batch||'', exp, setExp:t.exp!=null, qty:Math.round(q*1000)/1000, inQty:t.dP, days,
      status: exp==null?'none': days<0?'expired': days<=warn?'near':'ok'});
  }
  if(left>1e-9) out.push({ts:null, ref:'', type:'UNTRACKED', batch:'', exp:null, qty:Math.round(left*1000)/1000, days:null, status:'none'});
  return out;
};
E.expiring = function(){
  const rows=[]; let expiredQty=0, nearQty=0, expiredVal=0, nearVal=0;
  W.products.forEach(p=>{ if(!(E.bal(p.sku).P>0)) return; E.batches(p.sku).forEach(b=>{ if(b.status!=='expired'&&b.status!=='near') return;
    const val=b.qty*(p.cost||p.price||0);
    if(b.status==='expired'){ expiredQty+=b.qty; expiredVal+=val; } else { nearQty+=b.qty; nearVal+=val; }
    rows.push(Object.assign({sku:p.sku, name:p.name, unit:p.sellUnit, value:val, costBasis:!!p.cost}, b)); }); });
  rows.sort((a,b)=>a.exp-b.exp);
  return {rows, expiredQty, nearQty, expiredVal, nearVal, warn:E.expiryWarnDays()};
};
E.receiveBatch = function(sku, qty, supplier, note, o){ need('inventory_adjust');
  o=o||{}; const ref=E.receive(sku, qty, supplier, note);
  const t=(bySku[sku]||[]).filter(x=>x.ref===ref).pop(); if(t && (o.batch||o.exp!=null)){ stampIn(t,o); save(); }
  return ref;
};

/* ---------------- vendors and purchase orders ----------------
   Kept simple: a vendor list, POs built from SKUs (filtered by the vendor's brands and manufacturers),
   statuses Draft > Sent > Partly received > Received (or Cancelled). Receiving adds stock with batch and expiry.
   Nothing is sent from the app; staff print or download the PO and send it themselves. */
E.PO_STATUSES = ['Draft','Sent','Partly received','Received','Cancelled'];
E.canPurchase = ()=>E.can('purchase');
function needPurchase(){ if(!E.canPurchase()) throw new Error('Your role cannot change vendors or purchase orders'); }
const vlist = ()=>st.vendors||(st.vendors=[]);
const plist = ()=>st.pos||(st.pos=[]);
E.vendors = ()=>vlist().slice();
E.vendor = id=>vlist().find(v=>v.id===id)||null;
const splitList = v=>Array.isArray(v)?v.map(txt).filter(Boolean):txt(v).split(/[,;|]+/).map(s=>s.trim()).filter(Boolean);
E.saveVendor = function(v, id){
  needPurchase();
  const o={name:txt(v.name).slice(0,80)}; if(!o.name) throw new Error('Give the vendor a name');
  ['contact','addr','city','state','pin','note'].forEach(k=>{ if(txt(v[k])) o[k]=txt(v[k]).slice(0,200); });
  if(txt(v.phone)){ const ph=cleanPhone(v.phone); if(!/^\d{10,12}$/.test(ph)) throw new Error('Phone number should be 10 digits'); o.phone=ph; }
  if(txt(v.email)){ if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(txt(v.email))) throw new Error('Email is not valid'); o.email=txt(v.email); }
  if(txt(v.gstin)){ const g=txt(v.gstin).toUpperCase().replace(/\s+/g,''); if(!(/^\d{2}[A-Z0-9]{13}$/.test(g) && GST_STATES[g.slice(0,2)])) throw new Error('GSTIN should be 15 characters starting with a valid state code'); o.gstin=g; }
  o.brands=splitList(v.brands); o.mfrs=splitList(v.mfrs);
  const t=numv(v.terms); if(t!==null){ if(isNaN(t)||t<0||t>365) throw new Error('Payment terms must be 0 to 365 days'); o.terms=Math.round(t); }
  const list=vlist(); const dup=list.find(x=>norm(x.name)===norm(o.name) && x.id!==id); if(dup) throw new Error('There is already a vendor called '+dup.name);
  if(id){ const i=list.findIndex(x=>x.id===id); if(i<0) throw new Error('Unknown vendor'); list[i]=Object.assign({id, active:list[i].active!==false}, o); log('Edited vendor', o.name); }
  else { st.venSeq=(st.venSeq||0)+1; id='V'+String(st.venSeq).padStart(3,'0'); while(list.some(x=>x.id===id)){ st.venSeq++; id='V'+String(st.venSeq).padStart(3,'0'); } list.push(Object.assign({id, active:true}, o)); log('Added vendor', o.name); }
  save(); return id;
};
/* SKUs a vendor supplies: products whose brand or manufacturer is on the vendor's list */
E.vendorProducts = function(vid){
  const v=E.vendor(vid); if(!v) return [];
  const B=new Set((v.brands||[]).map(norm)), M=new Set((v.mfrs||[]).map(norm));
  if(!B.size && !M.size) return [];
  return W.products.filter(p=>p.active!==false && ((p.brand && B.has(norm(p.brand))) || (p.mfr && M.has(norm(p.mfr)))));
};
E.pos = ()=>plist().slice().sort((a,b)=>b.ts-a.ts);
E.po = id=>plist().find(p=>p.id===id)||null;
E.poTotals = function(po){
  const v=E.vendor(po.vendor)||{}; const org=E.org();
  const inter = !!(v.gstin && org.stateCode && v.gstin.slice(0,2)!==org.stateCode);
  let taxable=0, tax=0, qty=0, recv=0; const byRate={};
  po.lines.forEach(l=>{ const amt=r2(l.qty*l.rate); const t=r2(amt*(l.gst||0)/100); taxable+=amt; tax+=t; qty+=l.qty; recv+=Math.min(l.recv||0,l.qty);
    const k=l.gst||0; const b=byRate[k]=byRate[k]||{rate:k,taxable:0,tax:0}; b.taxable+=amt; b.tax+=t; });
  taxable=r2(taxable); tax=r2(tax);
  return {taxable, tax, total:r2(taxable+tax), qty, recv, inter, cgst:inter?0:r2(tax/2), sgst:inter?0:r2(tax/2), igst:inter?tax:0, byRate:Object.values(byRate)};
};
function cleanPoLines(lines){
  const out=[], seen={};
  (lines||[]).forEach(l=>{ const p=pmap[l.sku]; if(!p) throw new Error('Unknown product '+l.sku);
    const q=+l.qty; if(!(q>0)) return; const rate=l.rate===''||l.rate==null?(p.cost||0):+l.rate;
    if(isNaN(rate)||rate<0) throw new Error('Rate for '+p.name+' must be a number');
    if(seen[p.sku]){ seen[p.sku].qty+=q; return; }
    const ln={sku:p.sku, name:p.name, unit:p.sellUnit, hsn:p.hsn||'', gst:p.gst||0, qty:q, rate:r2(rate), recv:0}; seen[p.sku]=ln; out.push(ln); });
  if(!out.length) throw new Error('Add at least one item with a quantity');
  return out;
}
E.savePO = function(spec, id){
  needPurchase();
  const v=E.vendor(spec.vendor); if(!v) throw new Error('Pick a vendor');
  const lines=cleanPoLines(spec.lines);
  const exp = spec.expected!=null && spec.expected!=='' ? +spec.expected : null; if(exp!=null && isNaN(exp)) throw new Error('Expected date is not valid');
  const list=plist(); let po;
  if(id){ po=E.po(id); if(!po) throw new Error('Unknown purchase order'); if(po.st!=='Draft') throw new Error('Only a draft can be edited. This one is '+po.st);
    Object.assign(po,{vendor:v.id, vname:v.name, lines, expected:exp, note:txt(spec.note).slice(0,500), terms:v.terms!=null?v.terms:null}); po.hist.push({ts:nowFn(), by:user().name, msg:'Edited'}); log('Edited purchase order', id); }
  else { st.poSeq=(st.poSeq||0)+1; id=(E.org().poPrefix||'PO-')+String(st.poSeq).padStart(4,'0'); while(list.some(x=>x.id===id)){ st.poSeq++; id=(E.org().poPrefix||'PO-')+String(st.poSeq).padStart(4,'0'); }
    po={id, ts:nowFn(), st:'Draft', vendor:v.id, vname:v.name, lines, expected:exp, note:txt(spec.note).slice(0,500), terms:v.terms!=null?v.terms:null, by:user().name, hist:[{ts:nowFn(), by:user().name, msg:'Created'}]};
    list.push(po); log('Created purchase order', id+' · '+v.name); }
  save(); return id;
};
E.setPOStatus = function(id, to){
  needPurchase(); const po=E.po(id); if(!po) throw new Error('Unknown purchase order');
  const ok = {Draft:['Sent','Cancelled'], Sent:['Draft','Cancelled'], 'Partly received':['Received'], Received:[], Cancelled:['Draft']}[po.st]||[];
  if(!ok.includes(to)) throw new Error('A '+po.st.toLowerCase()+' order cannot be marked '+to.toLowerCase());
  if(to==='Received' && po.st==='Partly received') po.closedShort=true;
  po.st=to; if(to==='Sent') po.sentAt=nowFn(); po.hist.push({ts:nowFn(), by:user().name, msg: to==='Received'?'Closed with items still to come':'Marked '+to.toLowerCase()}); log('Purchase order '+to.toLowerCase(), id); save();
};
/* rec: [{sku, qty, batch, exp}] */
E.receivePO = function(id, rec, note){
  needPurchase(); const po=E.po(id); if(!po) throw new Error('Unknown purchase order');
  if(!['Sent','Partly received','Draft'].includes(po.st)) throw new Error('A '+po.st.toLowerCase()+' order cannot be received');
  const todo=(rec||[]).filter(r=>+r.qty>0); if(!todo.length) throw new Error('Enter the quantity received for at least one item');
  const refs=[];
  batch(()=>{ todo.forEach(r=>{ const l=po.lines.find(x=>x.sku===r.sku); if(!l) throw new Error(r.sku+' is not on this order');
      const q=+r.qty; const ref='GRN-'+(st.grn++);
      const t=post(l.sku,'RECEIPT',q,0,ref,'PO '+po.id+' · '+po.vname+(note?' · '+txt(note):'')); t.po=po.id; stampIn(t,{batch:r.batch, exp:r.exp});
      l.recv=r2((l.recv||0)+q); refs.push(ref); });
    const all=po.lines.every(l=>(l.recv||0)>=l.qty-1e-9);
    po.st = all?'Received':'Partly received'; if(!po.sentAt) po.sentAt=nowFn();
    po.hist.push({ts:nowFn(), by:user().name, msg:'Received '+todo.length+' item'+(todo.length===1?'':'s')+' ('+refs.join(', ')+')'});
    log('Received against purchase order', po.id+' · '+refs.join(', ')); });
  return refs;
};
/* reorder suggestions from inventory intelligence, for a vendor's SKUs (or all) */
E.poSuggest = function(vid){
  const prods = vid ? E.vendorProducts(vid) : W.products.filter(p=>p.active!==false);
  const open={}; plist().filter(p=>p.st==='Sent'||p.st==='Partly received'||p.st==='Draft').forEach(p=>p.lines.forEach(l=>{ open[l.sku]=(open[l.sku]||0)+Math.max(0,l.qty-(l.recv||0)); }));
  return prods.map(p=>{ const i=E.intel(p.sku)||{}; const want=Math.max(0, Math.ceil((i.suggest||0)-(open[p.sku]||0))); return {sku:p.sku, name:p.name, qty:want, onOrder:open[p.sku]||0, avail:E.bal(p.sku).A, rate:p.cost||0}; }).filter(x=>x.qty>0);
};
E.IMPORT.vendors = [
  {k:'name', l:'Vendor name', req:true, h:'Business name. A name that already exists updates that vendor.'},
  {k:'phone', l:'Mobile number', h:'10-digit number.'},
  {k:'email', l:'Email', h:'Where you send purchase orders.'},
  {k:'contact', l:'Contact person', h:''},
  {k:'gstin', l:'GSTIN', h:'15 characters. Decides CGST and SGST, or IGST, on the PO.'},
  {k:'addr', l:'Address', h:''},
  {k:'brands', l:'Brands supplied', h:'Separated by ; . Items of these brands are offered when you make a PO for this vendor.'},
  {k:'mfrs', l:'Manufacturers supplied', h:'Separated by ; .'},
  {k:'terms', l:'Payment terms (days)', n:true, h:'Days you have to pay the vendor. Printed on the PO.'},
  {k:'note', l:'Note', h:''}
];
E.checkVendors = function(rows){
  const out=[], seen={};
  rows.forEach((r,i)=>{ const e=[], w=[], n=r._row||i+2;
    if(!txt(r.name)) e.push('Vendor name is required'); else { const k=norm(r.name); if(seen[k]) e.push('This vendor is also on row '+seen[k]); else seen[k]=n; }
    if(txt(r.phone)){ const ph=cleanPhone(r.phone); if(!/^\d{10,12}$/.test(ph)) e.push('Mobile number "'+txt(r.phone)+'" should be 10 digits'); }
    if(txt(r.email) && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(txt(r.email))) e.push('Email "'+txt(r.email)+'" is not valid');
    if(txt(r.gstin)){ const g=txt(r.gstin).toUpperCase().replace(/\s+/g,''); if(!(/^\d{2}[A-Z0-9]{13}$/.test(g) && GST_STATES[g.slice(0,2)])) e.push('GSTIN should be 15 characters starting with a valid state code'); }
    const t=numv(r.terms); if(t!==null && (isNaN(t)||t<0||t>365)) e.push('Payment terms must be 0 to 365 days');
    const ex=txt(r.name) && vlist().find(v=>norm(v.name)===norm(r.name));
    const item={}; E.IMPORT.vendors.forEach(f=>{ if(txt(r[f.k])!=='') item[f.k]=r[f.k]; });
    const bs=splitList(r.brands); if(bs.length){ const known=new Set(W.products.map(p=>norm(p.brand||'')).filter(Boolean)); const unk=bs.filter(b=>!known.has(norm(b))); if(unk.length) w.push('No item has the brand '+unk.join(', ')+' yet'); }
    out.push({n, key:txt(r.name)||'(no name)', label:txt(r.contact), action:ex?'update':'new', errors:e, warnings:w, item, id:ex?ex.id:null});
  });
  return summary(out);
};
E.importVendors = function(plan){ needPurchase(); let made=0, upd=0;
  batch(()=>{ plan.rows.filter(r=>!r.errors.length).forEach(r=>{ if(r.id){ E.saveVendor(Object.assign({}, E.vendor(r.id), r.item), r.id); upd++; } else { E.saveVendor(r.item); made++; } });
    log('Bulk imported vendors', made+' added, '+upd+' updated'); });
  return {made, upd};
};

/* ---------------- customer discounts as a percentage ----------------
   Order of precedence for a customer's price of an item:
   1. an item price set for this customer, either a fixed ₹ price or a % off the selling price;
   2. the customer's discount % on all items (customer.disc), off each item's selling price;
   3. the customer type's rate (category discount); 4. the selling (list) price.
   A % is worked out from the current selling price each time, so it follows price changes.
   No result goes below the item's minimum selling price; when it would, the minimum is used and flagged. */
const spct = ()=>st.specialPct||(st.specialPct={});
E.specialPcts = cid=>Object.assign({}, spct()[cid]||{});
const pctPrice = (p, pct)=>Math.round(p.price*(1-pct/100)*100)/100;
E.pctPrice = (sku, pct)=>pmap[sku]?pctPrice(pmap[sku], +pct):0;
E.setSpecialPct = function(cid, sku, pct){ need('prices_edit');
  const p=pmap[sku]; if(!p) throw new Error('Unknown product'); if(!cmap[cid]) throw new Error('Unknown customer');
  const m=spct()[cid]=spct()[cid]||{};
  if(pct==null || pct===''){ delete m[sku]; log('Removed item discount', cmap[cid].name+' · '+sku, cid); save(); return; }
  pct=+pct; if(isNaN(pct) || pct<0 || pct>90) throw new Error('Discount must be between 0% and 90%');
  checkFloor(sku, pctPrice(p,pct));
  m[sku]=Math.round(pct*100)/100;
  if(st.special[cid] && st.special[cid][sku]!=null){ st.special[cid][sku]=null; } if(W.special[cid]) delete W.special[cid][sku];
  log('Set item discount', cmap[cid].name+' · '+sku+' · '+m[sku]+'% off', cid); save();
};
E.setCustDisc = function(cid, pct){ need('prices_edit');
  const c=cmap[cid]; if(!c) throw new Error('Unknown customer');
  if(pct==null || pct===''){ E.saveCustomer({id:cid, disc:null}, false); return {floored:0}; }
  pct=+pct; if(isNaN(pct) || pct<0 || pct>90) throw new Error('Discount must be between 0% and 90%');
  E.saveCustomer({id:cid, disc:Math.round(pct*100)/100}, false);
  const floored=W.products.filter(p=>p.active!==false && pctPrice(p,pct)<E.basePrice(p.sku)-0.004).length;
  return {floored};
};
function priceFor2(cid, sku){
  const p = pmap[sku], c = cmap[cid];
  if(!p) return {price:0, source:'none', list:0};
  const b=E.basePrice(sku);
  const floor=(price, src, pct)=>price<b-0.004 ? {price:b, source:'Minimum selling price', list:p.price, wanted:price, pct, floored:true, rule:src} : {price, source:src, list:p.price, pct};
  const sp = W.special[cid] && W.special[cid][sku];
  if(sp!=null) return {price:sp, source:'Special price', list:p.price};
  const ip = spct()[cid] && spct()[cid][sku];
  if(ip!=null) return floor(pctPrice(p, ip), 'Item discount '+ip+'%', ip);
  if(c && c.disc!=null && c.disc!=='' && +c.disc>0) return floor(pctPrice(p, +c.disc), 'Customer discount '+(+c.disc)+'%', +c.disc);
  const d = c ? (E.catDisc()[c.cat]||0) : 0;
  if(d){ const cp=Math.round(p.price*(1+d/100)*100)/100; if(cp<b) return {price:b, source:'Minimum selling price', list:p.price, floored:true, rule:'Category'}; return {price:cp, source:(d<0?'Category discount ':'Category rate +')+Math.abs(d)+'%', list:p.price}; }
  return {price:p.price, source:'List price', list:p.price};
}

/* ---------- each customer's item list, and what they ordered before ---------- */
const citems = ()=>st.custItems||(st.custItems={});
E.custHistory = function(cid, days){
  const since = days ? nowFn()-days*DAY : 0; const m={};
  W.orders.filter(o=>o.cust===cid && o.st!=='Cancelled' && o.st!=='Draft' && o.ts>=since).sort((a,b)=>a.ts-b.ts).forEach(o=>o.lines.forEach(l=>{
    const q=l.q!=null?l.q:l.qty; const h=m[l.sku]||(m[l.sku]={sku:l.sku, count:0, qty:0, lastTs:0, lastQty:0, lastOrder:''});
    h.count++; h.qty+=+q||0; h.lastTs=o.ts; h.lastQty=+q||0; h.lastOrder=o.id; }));
  return m;
};
/* the list: items added to it, plus items with their own price; each with what they last ordered */
E.custItems = function(cid){
  const hist=E.custHistory(cid); const add=citems()[cid]||{}; const sp=W.special[cid]||{}, pc=(st.specialPct||{})[cid]||{};
  const skus=new Set(Object.keys(add).filter(k=>add[k]).concat(Object.keys(sp), Object.keys(pc)));
  return [...skus].filter(s=>pmap[s]).map(s=>Object.assign({sku:s, added:!!add[s], ts:add[s]||0, priced:sp[s]!=null||pc[s]!=null, count:0, lastTs:0, lastQty:0}, hist[s]||{}, {sku:s}))
    .sort((a,b)=>b.count-a.count || pmap[a.sku].name.localeCompare(pmap[b.sku].name));
};
E.inCustItems = (cid, sku)=>!!((citems()[cid]||{})[sku] || (W.special[cid]||{})[sku]!=null || ((st.specialPct||{})[cid]||{})[sku]!=null);
E.addCustItems = function(cid, skus){ need('customers_edit');
  if(!cmap[cid]) throw new Error('Unknown customer');
  const m=citems()[cid]=citems()[cid]||{}; let n=0;
  (skus||[]).forEach(s=>{ if(pmap[s] && !m[s]){ m[s]=nowFn(); n++; } });
  if(n){ log('Added items to customer list', cmap[cid].name+' · '+n+' item'+(n===1?'':'s'), cid); save(); }
  return n;
};
/* removes the item from the list and drops its own price for this customer */
E.removeCustItem = function(cid, sku){ need('customers_edit');
  const m=citems()[cid]; if(m) delete m[sku];
  if((W.special[cid]||{})[sku]!=null) E.setSpecial(cid, sku, null);
  if(((st.specialPct||{})[cid]||{})[sku]!=null) E.setSpecialPct(cid, sku, null);
  log('Removed item from customer list', cmap[cid].name+' · '+sku, cid); save();
};
/* portal: the lines of a past order as they would be ordered today */
E.reorderLines = function(oid){
  const o=omap[oid]||W.orders.find(x=>x.id===oid); if(!o) throw new Error('Unknown order');
  const lines=[], skipped=[];
  o.lines.forEach(l=>{ const p=pmap[l.sku]; const q=l.q!=null?l.q:l.qty; if(!p || p.active===false) skipped.push(l.name||l.sku); else lines.push({sku:l.sku, q:+q||1}); });
  return {lines, skipped};
};

function chName(ch){ return ch==='staff'?'staff desk':ch==='portal'?'customer portal':ch==='handwritten'?'handwritten upload':ch==='tally'?'Tally import':ch; }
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
  tallyQueue(o,'so');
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
  o.st='Cancelled'; o.cancelReason=reason||''; hist(o,'Cancelled'+(reason?': '+reason:''));
  if(o.tallyOut) Object.keys(o.tallyOut).forEach(k=>{ const x=o.tallyOut[k]; if(!x) return; if(x.st==='sent') x.cancelInTally=true; else if(x.st==='queued'||x.st==='failed') x.st='skipped'; });
  touch(o);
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
  o.disp = {ts:nowFn(), vehicle:rec.vehicle||'', driver:rec.driver||'', invoice:(E.org().invPrefix||'INV-')+o.id.slice(4)};
  o.st='Dispatched'; hist(o,'Dispatched'+(rec.vehicle?' in '+rec.vehicle:''));
  const c=cmap[o.cust]; if(c){ o.disp.terms=E.termsDays(c); o.disp.due=E.dueDate(o.disp.ts, o.disp.terms); }
  tallyQueue(o,'inv');
  if(c && c.id!=='C000'){ c.outstanding=(c.outstanding||0)+E.orderTotals(o).total; (st.custOv[c.id]=st.custOv[c.id]||{}).outstanding=c.outstanding; }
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
    let lastSale=null; const iss=(bySku[p.sku]||[]).filter(t=>t.type==='ISSUE'||t.type==='SALE'); if(iss.length) lastSale=Math.max(...iss.map(t=>t.ts));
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
