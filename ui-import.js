/* LoopShift Commerce: bulk import of items, item groups, customers, vendors and Tally sales vouchers,
   with templates (Excel and CSV), row-by-row checks before anything is created, and item pictures by SKU. */
(function(){
'use strict';
const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V, A=UI.A, ON=UI.on, esc=UI.esc;
const BASE=(document.currentScript&&document.currentScript.src||'').replace(/[^\/]*$/,'');

/* ---------- ExcelJS, loaded only when needed ---------- */
let xlP=null;
UI.loadExcel = function(){
  if(window.ExcelJS) return Promise.resolve(window.ExcelJS);
  if(!xlP) xlP=new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=BASE+'vendor/exceljs.min.js'; s.onload=()=>window.ExcelJS?res(window.ExcelJS):rej(new Error('Excel support did not load')); s.onerror=()=>{ xlP=null; rej(new Error('Could not load Excel support. Check the connection, or use the CSV template')); }; document.head.appendChild(s); });
  return xlP;
};
UI.saveBlob = function(blob, name){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),3000); };
const NAVY='FF224084', MINT='FF1FD1A5';

/* ---------- what can be imported ---------- */
const KINDS = {
  items:{label:'Items', area:'products', spec:()=>E.IMPORT.products, check:r=>E.checkProducts(r), run:p=>E.importProducts(p), file:'items',
    intro:'Add new items or update existing ones. A row whose SKU already exists updates that item. Pick an item group to fill its unit, GST, category and other details, and to number new SKUs.',
    current:()=>E.products().map(p=>({sku:p.sku, group:(E.group(p.group)||{}).name||'', name:p.name, cat:p.cat+' · '+((E.cat(p.cat)||{}).name||''), sellUnit:p.sellUnit, packSize:p.packSize, packUnit:p.packUnit, price:p.price, gst:p.gst, cost:p.cost, brand:p.brand, mfr:p.mfr, img:/^https:/.test(p.img||'')?p.img:'', hi:p.hi, floor:p.floor, hsn:p.hsn, aliases:(p.aliases||[]).join('; '), lead:p.lead, zone:p.zone, shelf:p.shelf, active:p.active===false?'No':'Yes'})),
    example:{sku:'', group:'', name:'Kitchen King Masala 500g', cat:'', sellUnit:'pack', packSize:500, packUnit:'g', price:245, gst:5, cost:212, brand:'MDH', mfr:'Mahashian Di Hatti Pvt Ltd', hsn:'0910', shelf:300, opening:24, openBatch:'KK2611', openExp:'30-09-2027', openDate:''}},
  groups:{label:'Item groups', area:'products', spec:()=>E.IMPORT.groups, check:r=>E.checkGroups(r), run:p=>E.importGroups(p), file:'item-groups',
    intro:'Item groups collect items of one type. Each detail you set on a group fills the same detail on items made in it, and a SKU prefix numbers new items.',
    current:()=>E.groups().map(g=>Object.assign({}, g, {cat:g.cat?g.cat+' · '+((E.cat(g.cat)||{}).name||''):''})),
    example:{name:'Basmati rice', basis:'Product type', prefix:'RIC-B', cat:'', sellUnit:'bag', packSize:25, packUnit:'kg', gst:5, hsn:'1006', shelf:540}},
  customers:{label:'Customers', area:'customers', spec:()=>E.IMPORT.customers, check:r=>E.checkCustomers(r), run:p=>E.importCustomers(p), file:'customers',
    intro:'Add new customers or update existing ones, matched by customer code or by name. Credit limit and payment terms can be set only by the owner.',
    current:()=>E.customers().filter(c=>c.id!=='C000').map(c=>({name:c.name, cat:c.cat, phone:c.phone, code:c.id, contact:c.contact, email:c.email, gstin:c.gstin, area:c.area, bill:c.bill, ship:c.ship, credit:c.credit, terms:E.termsDays(c), portal:c.portal?'Yes':'No', tally:c.tally, active:c.active===false?'No':'Yes'})),
    example:{name:'Arihant Caterers', cat:'Caterer', phone:'9876543210', contact:'Rakesh Jain', gstin:'20ABCDE1234F1Z5', area:'Lalpur', credit:80000, terms:15, opening:12500, tally:'Arihant Caterers (Ranchi)'}},
  vendors:{label:'Vendors', area:'purchase', spec:()=>E.IMPORT.vendors, check:r=>E.checkVendors(r), run:p=>E.importVendors(p), file:'vendors',
    intro:'Add the suppliers you buy from. The brands and manufacturers you list for a vendor decide which items are offered on its purchase orders.',
    current:()=>E.vendors().map(v=>Object.assign({}, v, {brands:(v.brands||[]).join('; '), mfrs:(v.mfrs||[]).join('; ')})),
    example:{name:'KRBL Distributors', phone:'9876500000', email:'orders@example.com', gstin:'07ABCDE1234F1Z5', brands:'India Gate; Unity', terms:30}},
  orders:{label:'Tally orders', area:'orders', spec:()=>E.IMPORT.orders, check:r=>E.checkOrders(r, UI.state.imp.mode), run:p=>E.importOrders(p), file:'tally-orders', xml:true,
    intro:'Bring in sales vouchers from TallyPrime: an XML export of vouchers, or an Excel or CSV file with one row per item. Ledger names are matched to customers and stock item names to items.',
    current:null,
    example:{date:'12-12-2026', voucher:'S/1042', party:'Arihant Caterers', item:'Basmati Rice Classic 25kg', qty:'4 bag', rate:'2450', unit:'', amount:'', narration:'Wedding order'}}
};
const ORDER = ['items','groups','customers','vendors','orders','pictures'];
const kindOk = k=>k==='pictures' ? UI.can('products')===true : !!UI.can(KINDS[k].area) && (k!=='vendors' || E.canPurchase());
UI.state.imp = {kind:'items', plan:null, file:'', mode:'history', pics:null};
UI.stateInit.push(()=>{ UI.state.imp={kind:'items', plan:null, file:'', mode:'history', pics:null}; });

/* ---------- templates ---------- */
const headerOf = f=>f.l+(f.req?' *':'');
async function xlsxTemplate(k, withData, given, fileName){
  const K=KINDS[k], F=K.spec(), X=await UI.loadExcel(); const wb=new X.Workbook(); wb.creator='LoopShift Commerce';
  const ws=wb.addWorksheet('Data', {views:[{state:'frozen', ySplit:1}]});
  ws.columns=F.map(f=>({header:headerOf(f), key:f.k, width:Math.max(12, Math.min(36, f.l.length+4))}));
  ws.getRow(1).eachCell((c,i)=>{ const f=F[i-1]; c.font={bold:true, color:{argb:f.req?'FFFFFFFF':'FF1B2433'}}; c.fill={type:'pattern', pattern:'solid', fgColor:{argb:f.req?NAVY:'FFE6EAF2'}}; c.alignment={vertical:'middle', wrapText:true}; c.note=(f.req?'Required. ':'Optional. ')+(f.h||''); });
  ws.getRow(1).height=32;
  const rows = given ? given : withData && K.current ? K.current() : [];
  rows.forEach(r=>ws.addRow(F.map(f=>r[f.k]==null?'':r[f.k])));
  // lists and drop-downs
  const L=E.importLists(); const ls=wb.addWorksheet('Lists'); let col=1;
  const ref={};
  Object.keys(L).forEach(name=>{ if(!F.some(f=>f.list===name)) return; const vals=L[name];
    ls.getCell(1,col).value=name==='cats'?'Categories':name==='units'?'Selling units':name==='packUnits'?'Pack units':name==='gst'?'GST %':name==='custTypes'?'Customer types':name==='groups'?'Item groups':'Yes / No';
    ls.getCell(1,col).font={bold:true}; vals.forEach((v,i)=>ls.getCell(i+2,col).value=v);
    const letter=ls.getColumn(col).letter; ls.getColumn(col).width=30; ref[name]=vals.length?`Lists!$${letter}$2:$${letter}$${vals.length+1}`:null; col++; });
  const last=Math.max(500, rows.length+200);
  F.forEach((f,i)=>{ if(!f.list || !ref[f.list]) return; const strict=!['units','groups'].includes(f.list);
    for(let r=2;r<=last;r++) ws.getCell(r,i+1).dataValidation={type:'list', allowBlank:true, formulae:[ref[f.list]], showErrorMessage:strict, errorStyle:'warning', errorTitle:f.l, error:'Pick a value from the list'}; });
  // instructions
  const ins=wb.addWorksheet('Instructions'); ins.columns=[{header:'Column',width:28},{header:'Required',width:12},{header:'What to enter',width:80},{header:'Example',width:28}];
  ins.getRow(1).font={bold:true, color:{argb:'FFFFFFFF'}}; ins.getRow(1).eachCell(c=>c.fill={type:'pattern',pattern:'solid',fgColor:{argb:NAVY}});
  F.forEach(f=>{ const r=ins.addRow([f.l, f.req?'Required':'Optional', f.h||'', K.example[f.k]==null?'':String(K.example[f.k])]); if(f.req) r.getCell(2).font={bold:true, color:{argb:NAVY}}; r.alignment={wrapText:true, vertical:'top'}; });
  ins.addRow([]); ins.addRow(['Fill the Data sheet, one row each. Columns marked * are required. Keep the header row as it is; you can leave optional columns empty or delete them.']);
  ins.addRow(['Upload the file on the Bulk import page. Nothing is created until every row passes the checks, or you choose to skip the rows with problems.']);
  wb.views=[{activeTab:0}];
  const buf=await wb.xlsx.writeBuffer();
  UI.saveBlob(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), (fileName||('loopshift-'+K.file+(withData?'-current':'-template')))+'.xlsx');
}
function csvTemplate(k){ const F=KINDS[k].spec(); UI.csv('loopshift-'+KINDS[k].file+'-template', [F.map(headerOf), F.map(f=>KINDS[k].example[f.k]==null?'':KINDS[k].example[f.k])]); }

/* ---------- reading files ---------- */
const nk = s=>String(s==null?'':s).toLowerCase().replace(/\(.*?\)|\*|₹/g,'').replace(/[^a-z0-9]+/g,'');
const ALIASES = {
  orders:{date:['date','vchdate','voucherdate','invoicedate','billdate','orderdate'], voucher:['vchno','voucherno','vouchernumber','invoiceno','billno','orderno','vchnumber','refno'],
    party:['particulars','party','partyname','partyledger','partyledgername','partyacname','buyer','customer','customername','ledger','ledgername','buyername'],
    item:['nameofitem','itemname','stockitem','stockitemname','item','product','productname','sku','description'],
    qty:['quantity','qty','billedqty','actualqty','billedquantity'], rate:['rate','price','unitprice'], unit:['per','unit','uom'], amount:['value','amount','grossamount','taxablevalue'], narration:['narration','remarks','note']},
  items:{sku:['sku','itemcode','productcode','partno','code'], name:['productname','itemname','name','nameofitem','stockitem'], price:['sellingprice','mrp','price','salesprice','listprice','rate'], cost:['costprice','purchaseprice','cost'],
    sellUnit:['sellingunit','unit','uom','unitofmeasure'], mfr:['manufacturer','mfr','make'], group:['itemgroup','group','stockgroup'], gst:['gst','gstrate','taxrate'], hsn:['hsn','hsncode','hsnsac'], img:['imageurl','image','picture','pictureurl'], opening:['openingstock','openingqty','openingbalance']},
  customers:{phone:['mobilenumber','mobile','phone','phonenumber','contactnumber'], cat:['customertype','type','category'], credit:['creditlimit','credit'], terms:['paymentterms','paymenttermsdays','creditdays','creditperiod'], opening:['openingbalance','outstanding','balance'], tally:['tallyledgername','ledgername','tallyledger']},
  vendors:{name:['vendorname','suppliername','name','vendor','supplier'], brands:['brandssupplied','brands','brand'], mfrs:['manufacturerssupplied','manufacturers','manufacturer'], terms:['paymenttermsdays','paymentterms','creditdays']},
  groups:{name:['groupname','name','itemgroup','group'], basis:['groupedby','basis','type'], prefix:['skuprefix','prefix']}
};
function mapHeaders(k, header){
  const F=KINDS[k].spec(), al=ALIASES[k]||{}, map={}, used=new Set();
  header.forEach((h,i)=>{ const n=nk(h); if(!n) return;
    let f=F.find(f=>!used.has(f.k) && (nk(f.l)===n || nk(f.k)===n));
    if(!f) f=F.find(f=>!used.has(f.k) && (al[f.k]||[]).includes(n));
    if(f){ map[i]=f.k; used.add(f.k); } });
  return map;
}
function rowsFromGrid(k, grid){
  // the header row is the one, among the first 15, that matches the most columns
  let best=-1, bi=0, bmap={};
  grid.slice(0,15).forEach((r,i)=>{ const m=mapHeaders(k,r); const n=Object.keys(m).length; if(n>best){ best=n; bi=i; bmap=m; } });
  const F=KINDS[k].spec(); const got=new Set(Object.values(bmap));
  if(best<2) throw new Error('Could not find the header row. Use the template, keeping its first row of column names');
  const missing=F.filter(f=>f.req && !got.has(f.k) && !(k==='items' && ['sku','cat','sellUnit','packSize','packUnit','gst'].includes(f.k) && got.has('group')));
  const unknown=grid[bi].filter((h,i)=>String(h==null?'':h).trim() && bmap[i]==null).map(String);
  const rows=[];
  for(let i=bi+1;i<grid.length;i++){ const r=grid[i]; if(!r || r.every(v=>v==null||String(v).trim()==='')) continue;
    const o={_row:i+1}; Object.keys(bmap).forEach(c=>{ o[bmap[c]]=r[c]; });
    if(k==='orders' && /^\s*(grand\s*)?total\b/i.test(String(o.party||o.item||''))) continue; // totals rows in Tally reports
    rows.push(o); }
  return {rows, missing, unknown, headerRow:bi+1};
}
function cellVal(v){
  if(v==null) return '';
  if(v instanceof Date) return v;
  if(typeof v==='object'){ if(v.result!==undefined) return cellVal(v.result); if(v.richText) return v.richText.map(t=>t.text).join(''); if(v.text!==undefined) return cellVal(v.text); if(v.hyperlink) return v.hyperlink; if(v.error) return ''; return ''; }
  return v;
}
async function gridFromXlsx(buf){
  const X=await UI.loadExcel(); const wb=new X.Workbook();
  try{ await wb.xlsx.load(buf); }catch(e){ throw new Error('Could not read that Excel file. Save it as .xlsx (Excel 2007 or later) and try again'); }
  const ws=wb.getWorksheet('Data')||wb.worksheets.find(w=>w.state!=='hidden'&&w.rowCount>0)||wb.worksheets[0]; if(!ws) throw new Error('The file has no sheets');
  const grid=[]; ws.eachRow({includeEmpty:true},(row,rn)=>{ const a=[]; row.eachCell({includeEmpty:true},(c,cn)=>{ a[cn-1]=cellVal(c.value); }); grid[rn-1]=a; });
  for(let i=0;i<grid.length;i++) if(!grid[i]) grid[i]=[];
  return grid;
}
function parseCsv(text){
  text=text.replace(/^﻿/,''); const first=text.split(/\r?\n/)[0]||'';
  const d=[',',';','\t'].map(c=>[c,first.split(c).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const out=[]; let row=[], f='', q=false;
  for(let i=0;i<text.length;i++){ const ch=text[i];
    if(q){ if(ch==='"'){ if(text[i+1]==='"'){ f+='"'; i++; } else q=false; } else f+=ch; }
    else if(ch==='"') q=true; else if(ch===d){ row.push(f); f=''; } else if(ch==='\n'||ch==='\r'){ if(ch==='\r'&&text[i+1]==='\n') i++; row.push(f); out.push(row); row=[]; f=''; } else f+=ch; }
  if(f!==''||row.length){ row.push(f); out.push(row); }
  return out;
}
function decodeText(buf){
  const b=new Uint8Array(buf);
  if(b[0]===0xFF&&b[1]===0xFE) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if(b[0]===0xFE&&b[1]===0xFF) return new TextDecoder('utf-16be').decode(b.subarray(2));
  let z=0; for(let i=1;i<Math.min(b.length,400);i+=2) if(b[i]===0) z++;
  if(z>50) return new TextDecoder('utf-16le').decode(b);
  return new TextDecoder('utf-8').decode(b);
}
/* TallyPrime XML export of vouchers (Export > Transactions, or the Day Book / Sales Register exported as XML) */
const tx = (el,tag)=>{ const n=el.getElementsByTagName(tag)[0]; return n?n.textContent.trim():''; };
function rowsFromTallyXml(text){
  text=text.replace(/&#(\d+);/g,(m,n)=>{ n=+n; return (n<32 && n!==9 && n!==10 && n!==13)?'':m; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.getElementsByTagName('parsererror').length) throw new Error('That XML file could not be read. Export it again from TallyPrime');
  const vs=[...doc.getElementsByTagName('VOUCHER')]; if(!vs.length) throw new Error('No vouchers found. In TallyPrime, export the Sales vouchers (Day Book or Sales Register) as XML');
  const rows=[]; let skipType=0, skipCancel=0, noItems=0, n=0, ours=0;
  vs.forEach(v=>{ const type=tx(v,'VOUCHERTYPENAME')||v.getAttribute('VCHTYPE')||'';
    if(!/sale/i.test(type) || /purchase/i.test(type) || /credit\s*note|return/i.test(type)){ skipType++; return; }
    if(/^yes$/i.test(tx(v,'ISCANCELLED')) || /^yes$/i.test(tx(v,'ISDELETED'))){ skipCancel++; return; }
    if(/^LoopShift-/.test(v.getAttribute('REMOTEID')||'')){ ours++; return; }   // sent from LoopShift, so the order is already here
    const date=tx(v,'DATE'), vno=tx(v,'VOUCHERNUMBER')||tx(v,'REFERENCE'), party=tx(v,'PARTYLEDGERNAME')||tx(v,'PARTYNAME'), nar=tx(v,'NARRATION');
    let items=[...v.getElementsByTagName('ALLINVENTORYENTRIES.LIST')]; if(!items.length) items=[...v.getElementsByTagName('INVENTORYENTRIES.LIST')];
    items=items.filter(e=>tx(e,'STOCKITEMNAME'));
    if(!items.length){ noItems++; return; } n++;
    items.forEach((e,i)=>{ const q=tx(e,'BILLEDQTY')||tx(e,'ACTUALQTY'); const rate=tx(e,'RATE'); const amt=tx(e,'AMOUNT');
      rows.push({_row:'Voucher '+(vno||n)+(items.length>1?' line '+(i+1):''), date, voucher:vno, party, item:tx(e,'STOCKITEMNAME'), qty:q, rate:rate.split('/')[0], unit:(rate.split('/')[1]||'').trim(), amount:amt?Math.abs(+amt.replace(/[^\d.\-]/g,'')||0):'', narration:nar}); }); });
  const notes=[]; if(skipType) notes.push(skipType+' voucher'+(skipType===1?' is not a sale':'s are not sales')+' and were left out'); if(skipCancel) notes.push(skipCancel+' cancelled voucher'+(skipCancel===1?' was':'s were')+' left out'); if(noItems) notes.push(noItems+' voucher'+(noItems===1?' has':'s have')+' no stock items (accounting invoices) and were left out');
  if(ours) notes.push(ours+' voucher'+(ours===1?' was':'s were')+' sent from LoopShift and '+(ours===1?'is':'are')+' already here');
  if(!rows.length) throw new Error('No sales vouchers with stock items were found'+(notes.length?'. '+notes.join('. '):''));
  return {rows, missing:[], unknown:[], notes};
}
async function readFile(k, file){
  const name=file.name.toLowerCase();
  if(file.size>15*1024*1024) throw new Error('That file is over 15 MB. Split it into smaller files');
  const buf=await UI.readFile(file,'buffer');
  if(/\.xml$/.test(name)){ if(k!=='orders') throw new Error('XML files are only for Tally orders. Use the Excel or CSV template'); return rowsFromTallyXml(decodeText(buf)); }
  if(/\.xls$/.test(name)) throw new Error('This is an old .xls file. Open it in Excel and save it as .xlsx, or as CSV');
  let grid;
  if(/\.(xlsx|xlsm)$/.test(name)) grid=await gridFromXlsx(buf);
  else if(/\.(csv|txt|tsv)$/.test(name)){ const t=decodeText(buf); if(k==='orders' && /^\s*<\?xml|<ENVELOPE/i.test(t)) return rowsFromTallyXml(t); grid=parseCsv(t); }
  else throw new Error('Choose an .xlsx, .csv'+(k==='orders'?' or .xml':'')+' file');
  const r=rowsFromGrid(k, grid); if(!r.rows.length) throw new Error('The file has a header row but no data rows');
  return r;
}

/* ---------- page ---------- */
V.importData = function(param){
  const st=UI.state.imp; if(param && ORDER.includes(param) && param!==st.kind){ st.kind=param; st.plan=null; st.pics=null; }
  const kinds=ORDER.filter(kindOk); if(!kinds.length) return '<div class="page"><div class="empty"><h2>Your role cannot import data</h2></div></div>';
  if(!kinds.includes(st.kind)){ st.kind=kinds[0]; st.plan=null; }
  const k=st.kind;
  return `<div class="page"><div class="ph"><div><h1>Bulk import</h1><p class="sub">Create or update many records from one file. Rows are checked before anything is saved.</p></div></div>
   <div class="tabs">${kinds.map(x=>`<a class="tab ${x===k?'on':''}" href="#import-${x}">${x==='pictures'?'Item pictures':esc(KINDS[x].label)}</a>`).join('')}</div>
   ${k==='pictures'?picturesHtml():kindHtml(k)}</div>`;
};
function kindHtml(k){
  const K=KINDS[k], F=K.spec(), st=UI.state.imp;
  const req=F.filter(f=>f.req), opt=F.filter(f=>!f.req);
  return `<div class="grid2 imp">
   <div class="card"><div class="card-h"><h2>1. Get the template</h2></div><p>${esc(K.intro)}</p>
    <div class="btn-row"><button class="btn primary" data-act="imp-xlsx" data-k="${k}">${UI.icon('download')}Excel template</button><button class="btn" data-act="imp-csv" data-k="${k}">${UI.icon('download')}CSV template</button>${K.current?`<button class="btn" data-act="imp-current" data-k="${k}">${UI.icon('download')}Current ${esc(K.label.toLowerCase())} in this format</button>`:''}</div>
    ${k==='orders'?tallyHelp():''}
    <details class="fields" ${st.plan?'':'open'}><summary>Columns: ${req.length} required, ${opt.length} optional</summary>
     <div class="tw"><table class="t compact"><thead><tr><th>Column</th><th></th><th>What to enter</th></tr></thead><tbody>${F.map(f=>`<tr><td><b>${esc(f.l)}</b></td><td>${f.req?'<span class="chip req">Required</span>':'<span class="chip muted">Optional</span>'}</td><td class="small">${esc(f.h||'')}</td></tr>`).join('')}</tbody></table></div></details>
   </div>
   <div class="card"><div class="card-h"><h2>2. Upload the filled file</h2></div>
    ${k==='orders'?`<fieldset class="radio-row"><legend>How should these orders come in?</legend>
      <label class="tick"><input type="radio" name="imp-mode" value="history" data-on="imp-mode" ${st.mode==='history'?'checked':''}>Past sales, already delivered and billed in Tally. Saved as delivered with the Tally voucher number as the invoice number. Stock is not changed; the sales count as demand for reorder suggestions.</label>
      <label class="tick"><input type="radio" name="imp-mode" value="open" data-on="imp-mode" ${st.mode==='open'?'checked':''}>Open orders to fulfil here. Saved as confirmed, with stock reserved, and sent for picking. Tally rates are kept as the order price.</label></fieldset>`:''}
    <label class="drop"><input type="file" accept=".xlsx,.csv${k==='orders'?',.xml':''}" data-on="imp-file" data-k="${k}">${UI.icon('upload')}<span><b>Choose a file</b><br><span class="muted small">.xlsx or .csv${k==='orders'?', or Tally .xml':''}</span></span></label>
    ${st.file?`<p class="small muted">${esc(st.file)}</p>`:''}
   </div></div>
   <div id="imp-res">${st.plan?resultHtml(k):''}</div>`;
}
function tallyHelp(){
  return `<div class="note small"><b>From TallyPrime</b>
   <ol><li><b>XML (best):</b> open the Day Book or Sales Register for the period, press Alt+E (Export), choose XML (data interchange), and upload the .xml file. Sales vouchers with stock items are read; cancelled vouchers and other voucher types are left out.</li>
   <li><b>Excel or CSV:</b> one row per item, with the voucher date, voucher number, party and stock item. Date, number and party can appear on the first row of each voucher only. Quantities like "10 bag" and rates like "120/bag" are fine.</li></ol>
   Party ledger names are matched to the customer name, code or Tally ledger name. Stock item names are matched to the SKU, item name or other names. A voucher already imported is skipped.</div>`;
}
function resultHtml(k){
  const st=UI.state.imp, P=st.plan; const K=KINDS[k];
  const rows=P.rows; const flt=st.flt||'';
  const shown=rows.filter(r=>flt==='bad'?r.errors.length:flt==='warn'?r.warnings.length&&!r.errors.length:true).slice(0,400);
  const good=rows.filter(r=>!r.errors.length && r.action!=='skip').length;
  const unit=k==='orders'?'voucher':'row';
  const what = k==='orders'?(st.mode==='history'?'past sales':'open orders'):K.label.toLowerCase();
  return `<div class="card"><div class="card-h"><h2>3. Check and import</h2><div class="card-a">${P.bad?`<button class="btn" data-act="imp-errs">${UI.icon('download')}Problems as CSV</button>`:''}</div></div>
   ${(P.notes||[]).map(n=>`<p class="small muted">${esc(n)}</p>`).join('')}
   ${P.missing&&P.missing.length?`<p class="bad-t">The file is missing required columns: ${P.missing.map(f=>esc(f.l)).join(', ')}.</p>`:''}
   ${P.unknown&&P.unknown.length?`<p class="small muted">Columns not used: ${P.unknown.map(esc).join(', ')}.</p>`:''}
   <div class="kpis small">${UI.kpi(k==='orders'?'Vouchers':'Rows', P.total)}${UI.kpi('Ready', good, P.fresh+' new, '+P.upd+' updates', null, 'good')}${UI.kpi('With problems', P.bad, P.bad?'Fix these or skip them':'None', null, P.bad?'bad':'')}${P.skip?UI.kpi('Already imported', P.skip, 'Will be skipped'):''}${P.warn?UI.kpi('Warnings', P.warn, 'Will import; worth a look', null, 'warn'):''}</div>
   <div class="toolbar">${['','bad','warn'].map(f=>`<button class="tab ${flt===f?'on':''}" data-act="imp-flt" data-f="${f}">${f===''?'All':f==='bad'?'Problems':'Warnings'}</button>`).join('')}</div>
   <div class="tw"><table class="t compact imp-t"><thead><tr><th>${k==='orders'?'Voucher':'Row'}</th><th>${k==='orders'?'Party':'Record'}</th><th>Action</th><th>Checks</th></tr></thead><tbody>
   ${shown.map(r=>`<tr class="${r.errors.length?'row-bad':r.warnings.length?'row-warn':''}"><td class="num">${esc(k==='orders'?r.key:r.n)}</td><td><b>${esc(k==='orders'?r.label:r.key)}</b>${k!=='orders'&&r.label?`<div class="small muted">${esc(r.label)}</div>`:''}${k==='orders'&&r.item?`<div class="small muted">${r.item.lines.length} item${r.item.lines.length===1?'':'s'} · ${UI.money(r.item.value||0)}</div>`:''}</td>
    <td>${r.errors.length?'<span class="chip bad">Not imported</span>':r.action==='skip'?'<span class="chip muted">Skip</span>':r.action==='update'?'<span class="chip">Update</span>':'<span class="chip good">New</span>'}</td>
    <td class="small">${r.errors.map(e=>`<div class="bad-t">${esc(e)}</div>`).join('')}${r.warnings.map(e=>`<div class="warn-t">${esc(e)}</div>`).join('')}${!r.errors.length&&!r.warnings.length?'<span class="muted">OK</span>':''}</td></tr>`).join('')}
   ${rows.length>shown.length&&!flt?`<tr><td colspan="4" class="muted small">${rows.length-shown.length} more rows not shown</td></tr>`:''}</tbody></table></div>
   <div class="btn-row">${P.bad?`<button class="btn primary" disabled>Fix ${P.bad} ${unit}${P.bad===1?'':'s'} to import all</button>${good?`<button class="btn" data-act="imp-run" data-skip="1">Import the ${good} ready ${unit}${good===1?'':'s'}, skip the rest</button>`:''}`
     :good?`<button class="btn primary" data-act="imp-run">Import ${good} ${what}</button>`:'<span class="muted">Nothing to import</span>'}
    <button class="btn" data-act="imp-clear">Start again</button></div></div>`;
}

/* ---------- item pictures, matched to SKUs by file name ---------- */
function picturesHtml(){
  const P=UI.state.imp.pics;
  return `<div class="grid2 imp"><div class="card"><div class="card-h"><h2>Upload item pictures</h2></div>
   <p>Name each picture file by its SKU, for example <span class="sku">PKD-950.jpg</span>, and choose them all at once. Each picture is resized to fit and saved on the item. You can also give an https link in the Image URL column of the items template.</p>
   <label class="drop"><input type="file" accept="image/png,image/jpeg,image/webp" multiple data-on="imp-pics">${UI.icon('upload')}<span><b>Choose pictures</b><br><span class="muted small">PNG, JPG or WebP, named by SKU</span></span></label></div>
   <div class="card">${P?`<div class="card-h"><h2>${P.ok.length} matched, ${P.bad.length} not matched</h2></div>
    <div class="pic-grid">${P.ok.map(x=>`<figure><img src="${x.img}" alt=""><figcaption><span class="sku">${esc(x.sku)}</span><br><span class="small muted">${esc((E.product(x.sku)||{}).name||'')}</span></figcaption></figure>`).join('')}</div>
    ${P.bad.length?`<div class="small">${P.bad.map(b=>`<div class="bad-t">${esc(b.name)}: ${esc(b.why)}</div>`).join('')}</div>`:''}
    <div class="btn-row">${P.ok.length?`<button class="btn primary" data-act="imp-pics-save">Save ${P.ok.length} picture${P.ok.length===1?'':'s'}</button>`:''}<button class="btn" data-act="imp-clear">Start again</button></div>`
    :'<div class="empty small"><p>Matched pictures show here before they are saved.</p></div>'}</div></div>`;
}
ON['imp-pics']=async el=>{
  const files=[...el.files]; if(!files.length) return; const ok=[], bad=[];
  const bySku={}; E.products().forEach(p=>bySku[p.sku.toUpperCase()]=p.sku);
  UI.toast('Reading '+files.length+' picture'+(files.length===1?'':'s')+'…');
  for(const f of files.slice(0,300)){ const base=f.name.replace(/\.[^.]+$/,'').trim().toUpperCase().replace(/\s+/g,'');
    const sku=bySku[base]||bySku[base.replace(/[_ ]\d+$/,'')];
    if(!sku){ bad.push({name:f.name, why:'no item has this SKU'}); continue; }
    try{ ok.push({sku, img:await UI.shrinkImage(f,{w:360,h:360,max:30000})}); }catch(e){ bad.push({name:f.name, why:e.message}); } }
  if(files.length>300) bad.push({name:(files.length-300)+' more files', why:'up to 300 pictures at a time'});
  UI.state.imp.pics={ok, bad}; UI.rerender();
};
A['imp-pics-save']=()=>{ const P=UI.state.imp.pics; E.setProductImages(P.ok); UI.toast(P.ok.length+' picture'+(P.ok.length===1?'':'s')+' saved','ok'); UI.state.imp.pics=null; UI.rerender(); };

/* ---------- actions ---------- */
async function guard(fn){ try{ await fn(); }catch(e){ UI.err(e); } }
A['imp-xlsx']=el=>guard(()=>xlsxTemplate(el.dataset.k,false));
A['imp-current']=el=>guard(()=>xlsxTemplate(el.dataset.k,true));
A['imp-csv']=el=>csvTemplate(el.dataset.k);
ON['imp-mode']=el=>{ const st=UI.state.imp; st.mode=el.value; if(st.raw){ st.plan=build('orders', st.raw); } UI.rerender(); };
function build(k, raw){ const P=KINDS[k].check(raw.rows); P.missing=raw.missing; P.unknown=raw.unknown; P.notes=raw.notes||[]; if(raw.missing.length){ P.bad=P.total; P.rows.forEach(r=>{ if(!r.errors.length) r.errors.push('Missing columns'); }); P.ok=0; P.fresh=0; P.upd=0; } return P; }
ON['imp-file']=async el=>{
  const f=el.files[0]; if(!f) return; const k=el.dataset.k, st=UI.state.imp;
  try{ const raw=await readFile(k,f); if(raw.rows.length>5000) throw new Error('Up to 5,000 rows at a time. Split the file');
    st.raw=raw; st.file=f.name+' · '+raw.rows.length+' row'+(raw.rows.length===1?'':'s')+(raw.headerRow>1?' · header on row '+raw.headerRow:'');
    st.plan=build(k, raw); st.flt=''; UI.rerender();
    const r=document.getElementById('imp-res'); if(r && r.scrollIntoView) r.scrollIntoView({behavior:'smooth', block:'start'});
  }catch(e){ UI.err(e); } finally{ el.value=''; }
};
A['imp-flt']=el=>{ UI.state.imp.flt=el.dataset.f; const r=document.getElementById('imp-res'); if(r) r.innerHTML=resultHtml(UI.state.imp.kind); };
A['imp-clear']=()=>{ Object.assign(UI.state.imp,{plan:null, raw:null, file:'', pics:null, flt:''}); UI.rerender(); };
A['imp-errs']=()=>{ const st=UI.state.imp; UI.csv('loopshift-import-problems', [['Row','Record','Problem']].concat(...st.plan.rows.filter(r=>r.errors.length).map(r=>r.errors.map(e=>[r.n, r.key, e])))); };
A['imp-run']=el=>{
  const st=UI.state.imp, k=st.kind; let P=st.plan; if(!P) return;
  if(P.bad && !el.dataset.skip) throw new Error('Fix the rows with problems first');
  if(k==='orders') P=Object.assign({}, P, {mode:st.mode});
  const res=KINDS[k].run(P);
  const msg = k==='orders' ? (res.made.length+' order'+(res.made.length===1?'':'s')+' imported') : ((res.made||0)+' added, '+(res.upd||0)+' updated'+(res.stock?', opening stock for '+res.stock:''));
  UI.toast(msg,'ok'); Object.assign(st,{plan:null, raw:null, file:'', flt:''});
  UI.go(k==='items'?'catalogue':k==='groups'?'item-groups':k==='customers'?'customers':k==='vendors'?'vendors':'orders');
};
/* for the Tally page: open the import preview with rows pulled from Tally, or download them to fill in */
UI.rowsFromTallyXml = rowsFromTallyXml;
UI.importPreview = function(k, raw, label){ const st=UI.state.imp; Object.assign(st, {kind:k, raw, plan:build(k, raw), file:label, flt:'', pics:null}); UI.go('import-'+k); };
UI.importTemplate = (k, rows, name)=>xlsxTemplate(k, false, rows, name);
})();

/* Import buttons on the lists they fill */
(function(){ const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V;
function addBtn(name, kind, area, label){ const base=V[name]; if(!base) return; V[name]=function(){ const h=base.apply(this,arguments); if(!UI.can(area)||!UI.can('import')||(area==='products'&&UI.can('products')!==true)) return h; const b=`<a class="btn" href="#import-${kind}">${UI.icon('upload')}${label}</a>`; return h.includes('<div class="ph-a">')?h.replace('<div class="ph-a">','<div class="ph-a">'+b):h; }; }
addBtn('catalogue','items','products','Import items');
addBtn('customers','customers','customers','Import customers');
addBtn('orders','orders','orders','Import from Tally');
})();
