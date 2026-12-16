/* LoopShift Commerce: the Excel workbook format of a business's data.
   One workbook per business, one sheet per table, readable in Excel.
   toWorkbook(ExcelJS, state, meta) builds it from the app state; fromWorkbook(wb) reads it back.
   Columns the app doesn't know about are ignored on reading; fields Excel has no column for
   go in an "More (JSON)" column so nothing is lost. The Claude API key is never part of this. */
(function(root){
'use strict';
const FORMAT = 1;
const MAX_CELL = 32000; // Excel's limit is 32,767 characters per cell

// [key, header, type]  type: s text, n number, b yes/no, d date, l list (separated by ;), j JSON
const SHEETS = {
  Products: [['sku','SKU'],['name','Name'],['hi','Hindi name'],['base','Base name'],['cat','Category code'],['aliases','Other names','l'],
    ['packSize','Pack size','n'],['packUnit','Pack unit'],['sellUnit','Selling unit'],['price','List price','n'],['gst','GST %','n'],['floor','Minimum selling price','n'],
    ['active','Active','b'],['lead','Lead time (days)','n'],['zone','Store zone'],['isNew','Added here','b']],
  Customers: [['id','Customer ID'],['name','Name'],['cat','Type'],['contact','Contact person'],['phone','Phone'],['email','Email'],['gstin','GSTIN'],
    ['area','Area'],['bill','Billing address'],['ship','Shipping address'],['credit','Credit limit','n'],['outstanding','Outstanding','n'],
    ['portal','Portal access','b'],['active','Active','b']],
  SpecialPrices: [['cust','Customer ID'],['sku','SKU'],['price','Special price','n']],
  Orders: [['id','Order'],['ts','Created','d'],['cust','Customer ID'],['ch','Channel'],['st','Status'],['by','Created by'],['note','Note'],['ref','Reference'],['creditFlag','Credit flag']],
  OrderLines: [['order','Order'],['n','Line','n'],['sku','SKU'],['q','Quantity','n'],['price','Unit price','n'],['gst','GST %','n'],['floor','Minimum selling price','n'],['src','Price source'],['raw','Written as'],['conf','AI confidence','n']],
  OrderHistory: [['order','Order'],['ts','When','d'],['who','Who'],['msg','What happened']],
  StockMovements: [['ts','When','d'],['sku','SKU'],['type','Type'],['dP','Physical change','n'],['dR','Reserved change','n'],['ref','Reference'],['note','Note'],['by','By']],
  Learning: [['key','Written text'],['sku','Product SKU'],['kind','Kind'],['from','Instead of SKU'],['count','Fixes','n'],['rejects','Against','n']],
  Roles: [['name','Role'],['desc','Description'],['perms','Permissions','l']],
  Audit: [['ts','When','d'],['who','Who'],['action','Action'],['detail','Detail'],['ref','Reference']]
};
const DROP = {Orders:['lines','hist','image']}; // kept elsewhere (lines, history) or not kept (photos)

function cellOut(v, type){
  if(v==null || v==='') return null;
  if(type==='d') return new Date(+v);
  if(type==='b') return v ? 'yes' : 'no';
  if(type==='l') return Array.isArray(v) ? v.join('; ') : String(v);
  if(type==='j') return fit(JSON.stringify(v));
  if(type==='n') return typeof v==='number' ? v : (isFinite(+v) ? +v : String(v));
  return typeof v==='string' ? fit(v) : (typeof v==='number' || typeof v==='boolean' ? v : fit(JSON.stringify(v)));
}
function fit(s){ if(s.length>MAX_CELL) throw new Error('A value is too long for one Excel cell ('+s.length+' characters)'); return s; }
function cellVal(c){
  let v = c && c.value; if(v==null) return null;
  if(typeof v==='object' && !(v instanceof Date)){
    if(v.richText) v = v.richText.map(r=>r.text).join('');
    else if(v.text!=null) v = v.text;               // hyperlinks
    else if('result' in v) v = v.result;            // formulas: use the last calculated value
  }
  return v;
}
function cellIn(v, type){
  if(v==null || v==='') return undefined;
  if(type==='d'){ if(v instanceof Date) return v.getTime(); const t=Date.parse(v); return isNaN(t)?+v:t; }
  if(type==='b'){ if(typeof v==='boolean') return v; return /^(yes|y|true|1)$/i.test(String(v).trim()); }
  if(type==='l') return String(v).split(/\s*;\s*/).filter(Boolean);
  if(type==='j'){ try{ return JSON.parse(v); }catch(e){ return undefined; } }
  if(type==='n'){ const n = typeof v==='number' ? v : +String(v).replace(/[,₹\s]/g,''); return isFinite(n) ? n : undefined; }
  if(v instanceof Date) return v.toISOString().slice(0,10);
  return typeof v==='string' ? v : String(v);
}

function addTable(wb, name, rows, cols, opts){
  opts = opts||{};
  const ws = wb.addWorksheet(name, {views:[{state:'frozen', ySplit:1}]});
  const known = new Set(cols.map(c=>c[0]).concat(opts.drop||[]));
  const withExtra = !opts.noExtra;
  const header = cols.map(c=>c[1]).concat(withExtra?['More (JSON)']:[]);
  ws.addRow(header);
  rows.forEach(r=>{
    const out = cols.map(([k,,t])=>cellOut(r[k], t));
    if(withExtra){
      const extra = {}; let any=false;
      for(const k in r){ if(!known.has(k) && r[k]!==undefined){ extra[k]=r[k]; any=true; } }
      out.push(any ? fit(JSON.stringify(extra)) : null);
    }
    ws.addRow(out);
  });
  ws.getRow(1).font = {bold:true};
  header.forEach((h,i)=>{ const col=ws.getColumn(i+1), c=cols[i]; col.width = c ? (c[2]==='d'?18:Math.min(40, Math.max(10, c[1].length+2))) : 30; if(c&&c[2]==='d') col.numFmt='dd-mmm-yyyy hh:mm'; });
  return ws;
}
function readTable(wb, name, cols){
  const ws = wb.getWorksheet(name); if(!ws) return [];
  const head = []; ws.getRow(1).eachCell({includeEmpty:true}, (c,i)=>{ head[i] = String(cellVal(c)||'').trim().toLowerCase(); });
  const idx = {}; cols.forEach(([k,h])=>{ const i=head.indexOf(h.toLowerCase()); if(i<0) { const j=head.indexOf(k.toLowerCase()); if(j>=0) idx[k]=j; } else idx[k]=i; });
  const extraIdx = head.indexOf('more (json)');
  const out = [];
  ws.eachRow((row, rn)=>{
    if(rn===1) return;
    const r = {}; let any=false;
    if(extraIdx>0){ const ev=cellVal(row.getCell(extraIdx)); if(ev){ try{ Object.assign(r, JSON.parse(ev)); any=true; }catch(e){} } }
    cols.forEach(([k,,t])=>{ if(idx[k]==null) return; const v=cellIn(cellVal(row.getCell(idx[k])), t); if(v!==undefined){ r[k]=v; any=true; } });
    if(any) out.push(r);
  });
  return out;
}

function keyValue(wb, name, obj, title){
  const ws = wb.addWorksheet(name);
  ws.addRow(['Setting','Value (JSON)']); ws.getRow(1).font={bold:true};
  Object.keys(obj).forEach(k=>{ if(obj[k]!==undefined) ws.addRow([k, fit(JSON.stringify(obj[k]))]); });
  ws.getColumn(1).width=24; ws.getColumn(2).width=60;
}
function readKeyValue(wb, name){
  const ws = wb.getWorksheet(name); const o={}; if(!ws) return o;
  ws.eachRow((row,rn)=>{ if(rn===1) return; const k=cellVal(row.getCell(1)); const v=cellVal(row.getCell(2)); if(!k) return; try{ o[k]=JSON.parse(v); }catch(e){ o[k]=v; } });
  return o;
}

function toWorkbook(ExcelJS, st, meta){
  meta = meta||{};
  const wb = new ExcelJS.Workbook();
  wb.creator = 'LoopShift Commerce'; wb.created = new Date(st.t0||Date.now()); wb.modified = new Date();
  const about = wb.addWorksheet('About');
  [['LoopShift Commerce data'],[],['Business', meta.business||''],['Business ID', meta.bizId||''],['Saved at', new Date()],['Saved by', meta.by||''],['Format', FORMAT],[],
   ['Each sheet is one table. You can read it in Excel. If you edit it, keep the column headers as they are and upload it back to the same place.'],
   ['Photos of handwritten notes and Claude API keys are never stored here.']].forEach(r=>about.addRow(r));
  about.getColumn(1).width=16; about.getColumn(2).width=40; about.getRow(1).font={bold:true,size:14}; about.getCell('B5').numFmt='dd-mmm-yyyy hh:mm';

  const products = st.newProducts.map(p=>Object.assign({}, p, st.prodOv[p.sku]||{}));
  const customers = st.newCustomers.map(c=>Object.assign({}, c, st.custOv[c.id]||{}));
  const special = []; for(const cid in st.special) for(const sku in st.special[cid]){ const v=st.special[cid][sku]; if(v!=null) special.push({cust:cid, sku, price:v}); }
  const orders = Object.values(st.orders).sort((a,b)=>a.ts-b.ts);
  const lines = [], hist = [];
  orders.forEach(o=>{ (o.lines||[]).forEach((l,i)=>lines.push(Object.assign({order:o.id, n:i+1}, l))); (o.hist||[]).forEach(h=>hist.push(Object.assign({order:o.id}, h))); });
  const txns = st.txns.map(t=>{ const c=Object.assign({}, t); delete c.id; return c; });

  addTable(wb, 'Products', products, SHEETS.Products);
  addTable(wb, 'Customers', customers, SHEETS.Customers);
  addTable(wb, 'SpecialPrices', special, SHEETS.SpecialPrices, {noExtra:true});
  addTable(wb, 'Orders', orders, SHEETS.Orders, {drop:DROP.Orders});
  addTable(wb, 'OrderLines', lines, SHEETS.OrderLines);
  addTable(wb, 'OrderHistory', hist, SHEETS.OrderHistory);
  addTable(wb, 'StockMovements', txns, SHEETS.StockMovements);
  addTable(wb, 'Learning', st.learn||[], SHEETS.Learning);
  keyValue(wb, 'Settings', Object.assign({}, st.cfg||{}));
  keyValue(wb, 'Counters', {nextOrderNumber:st.seq, nextReceiptNumber:st.grn, nextAdjustmentNumber:st.adj, startedAt:st.t0, aliases:st.aliases||{}});
  addTable(wb, 'Roles', Object.keys(st.roles||{}).map(n=>({name:n, desc:st.roles[n].desc||'', perms:st.roles[n].perms||[]})), SHEETS.Roles, {noExtra:true});
  addTable(wb, 'Audit', st.audit||[], SHEETS.Audit);
  addTable(wb, 'Team', (meta.team||[]).map(u=>({name:u.name, email:u.email, role:u.role, perms:Array.isArray(u.perms)?u.perms:null, active:u.active!==false})), [['name','Name'],['email','Email'],['role','Role'],['perms','Own permissions','l'],['active','Active','b']], {noExtra:true});
  return wb;
}

function fromWorkbook(wb){
  const st = {v:1, mode:'live', orders:{}, newOrderIds:[], txns:[], prodOv:{}, newProducts:[], custOv:{}, newCustomers:[], special:{}, aliases:{}, cfg:{}, audit:[], learn:[]};
  st.newProducts = readTable(wb,'Products',SHEETS.Products).filter(p=>p.sku).map(p=>Object.assign({aliases:[],active:true,lead:5,zone:'Rack A',gst:0,packSize:1,packUnit:'pc',sellUnit:'pc'}, p, {sku:String(p.sku).trim()}));
  st.newCustomers = readTable(wb,'Customers',SHEETS.Customers).filter(c=>c.id).map(c=>Object.assign({outstanding:0,active:true,portal:false,credit:0}, c, {id:String(c.id).trim()}));
  readTable(wb,'SpecialPrices',SHEETS.SpecialPrices).forEach(r=>{ if(r.cust&&r.sku&&r.price!=null){ (st.special[r.cust]=st.special[r.cust]||{})[r.sku]=r.price; } });
  readTable(wb,'Orders',SHEETS.Orders).forEach(o=>{ if(!o.id) return; o.lines=[]; o.hist=[]; st.orders[o.id]=o; });
  readTable(wb,'OrderLines',SHEETS.OrderLines).sort((a,b)=>(a.n||0)-(b.n||0)).forEach(l=>{ const o=st.orders[l.order]; if(!o) return; delete l.order; delete l.n; o.lines.push(l); });
  readTable(wb,'OrderHistory',SHEETS.OrderHistory).forEach(h=>{ const o=st.orders[h.order]; if(!o) return; delete h.order; o.hist.push(h); });
  st.newOrderIds = Object.keys(st.orders);
  st.txns = readTable(wb,'StockMovements',SHEETS.StockMovements).filter(t=>t.sku).sort((a,b)=>a.ts-b.ts);
  st.learn = readTable(wb,'Learning',SHEETS.Learning);
  st.cfg = readKeyValue(wb,'Settings');
  st.roles = {}; readTable(wb,'Roles',SHEETS.Roles).forEach(r=>{ if(r.name) st.roles[String(r.name).trim()] = {desc:r.desc||'', perms:r.perms||[]}; });
  const k = readKeyValue(wb,'Counters');
  st.seq = +k.nextOrderNumber||null; st.grn = +k.nextReceiptNumber||null; st.adj = +k.nextAdjustmentNumber||null; st.t0 = +k.startedAt||null; st.aliases = k.aliases||{};
  // never reuse a number that's already in the data
  const maxNum = (arr, re)=>arr.reduce((m,x)=>{ const r=re.exec(x||''); return r?Math.max(m,+r[1]+1):m; }, 0);
  st.seq = Math.max(st.seq||10001, maxNum(st.newOrderIds, /^ORD-(\d+)$/));
  st.grn = Math.max(st.grn||1, maxNum(st.txns.map(t=>t.ref), /^GRN-(\d+)$/));
  st.adj = Math.max(st.adj||1000, maxNum(st.txns.map(t=>t.ref), /^ADJ-(\d+)$/));
  st.audit = readTable(wb,'Audit',SHEETS.Audit).sort((a,b)=>b.ts-a.ts);
  return st;
}

const api = {FORMAT, SHEETS, toWorkbook, fromWorkbook};
if(typeof module!=='undefined' && module.exports) module.exports = api;
else { root.LS = root.LS || {}; root.LS.Book = api; }
})(typeof window!=='undefined' ? window : globalThis);
