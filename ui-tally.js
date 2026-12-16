/* LoopShift Commerce: TallyPrime sync (Integrations > TallyPrime).
   TallyPrime answers XML on port 9000 of the computer it runs on, and a web page can't call it directly (no CORS, and the
   browser blocks a public site from calling a local program that doesn't allow it). So the wholesaler runs the small
   LoopShift Tally Connector (tally-connector/) on that computer: it holds a key, accepts only this site, builds every
   Tally request itself, and sends each order to Tally only once. This page:
   - keeps the connection settings (shared) and the connector key (this browser only),
   - pulls customers, stock items and sales vouchers from Tally into the usual import preview,
   - sends confirmed or dispatched orders to Tally, with a log and retry. */
(function(){
'use strict';
const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V, A=UI.A, ON=UI.on, esc=UI.esc;
const BASE=(document.currentScript&&document.currentScript.src||'').replace(/[^\/]*$/,'');
const KEY_NAME='loopshift-tally-key-'+((LS.ED&&LS.ED.id)||'app');
const getKey=()=>{ try{ return localStorage.getItem(KEY_NAME)||''; }catch(e){ return ''; } };
const setKey=v=>{ try{ if(v) localStorage.setItem(KEY_NAME, v); else localStorage.removeItem(KEY_NAME); }catch(e){} };
UI.state.tly={}; UI.stateInit.push(()=>{ UI.state.tly={}; });

/* ---------- talking to the connector ---------- */
const OFFLINE=[401,403,429,500,502,503,504];
async function call(path, opt){
  opt=opt||{}; const base=(opt.url||E.tallyCfg().url||'').replace(/\/+$/,''), key=opt.key!=null?opt.key:getKey();
  if(!base) throw new Error('Paste the connector address first');
  if(!key) throw Object.assign(new Error('Paste the connector key first. It is in connector-config.json on the Tally computer'), {offline:true});
  const ctl=typeof AbortController!=='undefined'?new AbortController():null; const timer=setTimeout(()=>ctl&&ctl.abort(), opt.timeout||75000);
  let r;
  try{ r=await fetch(base+path, {method:opt.body?'POST':'GET', headers:Object.assign({'X-LoopShift-Key':key}, opt.body?{'Content-Type':'application/json'}:{}), body:opt.body?JSON.stringify(opt.body):undefined, signal:ctl?ctl.signal:undefined, cache:'no-store'}); }
  catch(e){ throw Object.assign(new Error('Could not reach the connector at '+base+'. Check that it is running on the Tally computer and the address is right. In Chrome or Edge, allow this site to reach devices on your network if asked'), {offline:true}); }
  finally{ clearTimeout(timer); }
  let j={}; try{ j=await r.json(); }catch(e){}
  if(!r.ok) throw Object.assign(new Error(j.error||('The connector answered '+r.status)), {status:r.status, offline:OFFLINE.includes(r.status)});
  return j;
}
UI.tallyCall=call;
const canSendHere=()=>E.can('tally') && E.tallyReady() && !!getKey() && !E.isPortal();

/* ---------- reading Tally's XML ---------- */
function xmlDoc(text){ const d=new DOMParser().parseFromString(String(text||''),'application/xml'); if(d.getElementsByTagName('parsererror').length) throw new Error('Tally\'s answer could not be read'); return d; }
const kid=(el,t)=>{ for(const c of el.children) if(c.tagName===t) return c; return null; };
const tx=(el,t)=>{ const c=kid(el,t)||el.getElementsByTagName(t)[0]; return c?c.textContent.trim():''; };
const num=s=>{ const m=String(s||'').replace(/,/g,'').match(/-?\d+(\.\d+)?/); return m?+m[0]:0; };
function partiesFrom(xml){
  return [...xmlDoc(xml).getElementsByTagName('LEDGER')].map(l=>{
    const name=(l.getAttribute('NAME')||tx(l,'NAME')).trim(); if(!name || /^yes$/i.test(tx(l,'ISDELETED'))) return null;
    const gstin=(tx(l,'PARTYGSTIN')||[...l.getElementsByTagName('LEDGSTREGDETAILS.LIST')].map(g=>tx(g,'GSTIN')).filter(Boolean).pop()||'').toUpperCase();
    const addr=[...l.getElementsByTagName('ADDRESS')].map(a=>a.textContent.trim()).filter(Boolean);
    return {name, parent:tx(l,'PARENT'), gstin, mobile:tx(l,'LEDGERMOBILE')||'', phone:tx(l,'LEDGERPHONE'), contact:tx(l,'LEDGERCONTACT'), email:tx(l,'EMAIL'),
      state:tx(l,'LEDSTATENAME')||tx(l,'STATENAME'), pin:tx(l,'PINCODE'), addr:addr.join(', '),
      owes:Math.round(-num(tx(l,'CLOSINGBALANCE'))*100)/100, credit:Math.abs(num(tx(l,'CREDITLIMIT'))), days:tx(l,'BILLCREDITPERIOD')?Math.round(num(tx(l,'BILLCREDITPERIOD'))):null};
  }).filter(Boolean);
}
function itemsFrom(xml){
  return [...xmlDoc(xml).getElementsByTagName('STOCKITEM')].map(s=>{
    const name=(s.getAttribute('NAME')||tx(s,'NAME')).trim(); if(!name || /^yes$/i.test(tx(s,'ISDELETED'))) return null;
    let gst=null; [...s.getElementsByTagName('RATEDETAILS.LIST')].forEach(r=>{ if(/^IGST$/i.test(tx(r,'GSTRATEDUTYHEAD'))) gst=num(tx(r,'GSTRATE')); });
    const hsn=[...s.getElementsByTagName('GSTDETAILS.LIST')].map(g=>tx(g,'HSNCODE')).filter(Boolean).pop()||'';
    const prices=[...s.getElementsByTagName('STANDARDPRICELIST.LIST')].map(p=>({d:tx(p,'DATE'), r:num(tx(p,'RATE'))})).filter(p=>p.r>0).sort((a,b)=>a.d<b.d?-1:1);
    return {name, group:tx(s,'PARENT'), unit:tx(s,'BASEUNITS')||'', stock:num(tx(s,'CLOSINGBALANCE')), gst, hsn:hsn.replace(/\s+/g,''), price:prices.length?prices[prices.length-1].r:null};
  }).filter(Boolean);
}
UI.tallyParse={partiesFrom, itemsFrom};

/* ---------- matching Tally records to LoopShift ---------- */
const flat=s=>E.norm(s).replace(/\s+/g,'');
const bare=s=>E.norm(String(s||'').replace(/\([^)]*\)/g,' '));
function matchParties(list){
  const cs=E.customers().filter(c=>c.id!=='C000');
  return list.map(p=>{
    let c=cs.find(c=>c.tally && c.tally===p.name), how='linked';
    if(!c){ c=cs.find(c=>!c.tally && c.name===p.name); }
    if(!c){ how='match'; c=cs.find(c=>flat(c.name)===flat(p.name)) || (p.gstin && cs.find(c=>c.gstin && c.gstin.toUpperCase()===p.gstin)) || cs.find(c=>bare(c.name) && bare(c.name)===bare(p.name)); }
    if(!c) how='new';
    return Object.assign({}, p, {how, cid:c?c.id:'', cname:c?c.name:''});
  });
}
const sameUnit=(a,b)=>String(a||'').toLowerCase().replace(/s$/,'')===String(b||'').toLowerCase().replace(/s$/,'');
function matchItems(list){
  const ps=E.products();
  return list.map(t=>{
    let p=ps.find(p=>p.tallyItem && p.tallyItem===t.name), how='linked';
    if(!p){ p=ps.find(p=>!p.tallyItem && p.name===t.name && sameUnit(p.sellUnit, t.unit)); }
    if(!p){ how='match'; p=ps.find(p=>flat(p.name)===flat(t.name)); }
    if(!p) how='new';
    const unitOk = !p || !t.unit || sameUnit(p.tallyUnit||p.sellUnit, t.unit);
    return Object.assign({}, t, {how, sku:p?p.sku:'', pname:p?p.name:'', sellUnit:p?p.sellUnit:'', appStock:p?E.bal(p.sku).P:null, unitOk});
  });
}
const custType=()=>{ const t=E.tallyCfg().custType; const types=Object.keys(LS.CAT_DISC||{}); return t||types[0]||''; };
function customerRows(list){
  return list.filter(p=>p.how==='new').map((p,i)=>{ const r={_row:'Tally ledger '+(i+1), name:p.name, cat:custType(), phone:p.mobile||'', contact:p.contact, email:p.email, gstin:p.gstin, area:p.state, bill:[p.addr, p.pin].filter(Boolean).join(' '), tally:''};
    if(E.canCredit()){ if(p.credit) r.credit=p.credit; if(p.days!=null) r.terms=p.days; }
    if(p.owes>0) r.opening=p.owes; return r; });
}
function itemRows(list){
  return list.filter(t=>t.how==='new').map((t,i)=>({_row:'Tally item '+(i+1), sku:'', name:t.name, sellUnit:(t.unit||'').toLowerCase(), price:t.price==null?'':t.price, gst:t.gst==null?'':t.gst, hsn:t.hsn, cat:'', packSize:'', packUnit:''}));
}
const rawOf=rows=>({rows, missing:[], unknown:[], notes:['Pulled from TallyPrime. Rows with problems need details Tally does not hold: download them, fill them in, and load the file here']});

/* ---------- sending orders ---------- */
let running=false, again=false;
async function sendAll(withFailed, manual){
  if(running){ again=true; return null; }
  if(!canSendHere()){ if(manual) throw new Error(!E.tallyReady()?'Set up the Tally connection first':!getKey()?'Paste the connector key on this page first. It is kept only in this browser':'You don\'t have permission to send to Tally'); return null; }
  running=true; const out={sent:0, failed:0, waiting:0, offline:''};
  try{
    const list=E.tallyPending(withFailed); const company=E.tallyCfg().company;
    for(let i=0;i<list.length;i++){ const {id,kind}=list[i]; const o=E.order(id); if(!o) continue;
      let v; try{ v=E.tallyVoucher(o, kind); }catch(e){ E.tallyResult(id, kind, null, {err:e.message}); out.failed++; continue; }
      try{ const res=await call('/api/vouchers', {body:{company, voucher:v}}); E.tallyResult(id, kind, v, res); if(res.ok) out.sent++; else out.failed++; }
      catch(e){ if(e.offline){ E.tallyResult(id, kind, v, {offline:true, err:e.message}); out.offline=e.message; out.waiting=list.length-i; break; }
        E.tallyResult(id, kind, v, {err:e.message}); out.failed++; }
    }
  } finally { running=false; }
  const h=location.hash; if(/^#(tally|integrations|order-)/.test(h) && !document.getElementById('modal')) UI.rerender();
  if(manual || out.sent || out.failed){
    const msg=[out.sent?out.sent+' sent to Tally':'', out.failed?out.failed+' refused by Tally':'', out.waiting?out.waiting+' waiting: '+out.offline:''].filter(Boolean).join(' · ')||'Nothing waiting to send';
    UI.toast(msg, out.failed||out.waiting?'bad':'ok');
  }
  if(again){ again=false; setTimeout(()=>sendAll(false,false), 500); }
  return out;
}
UI.tallySendAll=sendAll;
const soon=UI.debounce?UI.debounce(()=>{ sendAll(false,false).catch(()=>{}); }, 1200):()=>sendAll(false,false);
E.onTallyQueue=()=>{ if(canSendHere()) soon(); };
setInterval(()=>{ if(canSendHere() && E.tallyPending(false).length) sendAll(false,false).catch(()=>{}); }, 120000);

/* ---------- page ---------- */
const chipOf=st=>({queued:'<span class="chip warn">Waiting to send</span>', sent:'<span class="chip ok">In Tally</span>', failed:'<span class="chip bad">Refused by Tally</span>', skipped:'<span class="chip muted">Not sent</span>'})[st]||'';
const req=' <span class="req">*</span>';
const ymdIn=d=>d.toISOString().slice(0,10);
V.tally=function(){
  const t=E.tallyCfg(), S=UI.state.tly, key=getKey(), n=E.tallyCounts();
  const D=S.draft||{}, val=k=>D[k]!=null?D[k]:(t[k]||'');   // what was typed before Test connection redrew the page
  const f=(k,l,opt)=>{ opt=opt||{}; return `<label class="f ${opt.wide?'wide':''}">${l}${opt.req?req:''}<input name="${k}" value="${esc(val(k))}" ${opt.ph?`placeholder="${esc(opt.ph)}"`:''} ${opt.req?'required':''} autocomplete="off">${opt.h?`<span class="hint">${opt.h}</span>`:''}</label>`; };
  const comps=(S.test&&S.test.tally&&S.test.tally.companies)||[];
  const compOpts=[...new Set([t.company].concat(comps).filter(Boolean))];
  const testNote = S.test ? (S.test.err ? `<div class="note bad">${UI.icon('alert')}<span>${esc(S.test.err)}</span></div>`
     : S.test.tally.reachable ? `<div class="note ok">${UI.icon('check')}<span>Connector ${esc(S.test.connector)} is running and Tally answered. ${comps.length?'Open companies: <b>'+comps.map(esc).join('</b>, <b>')+'</b>.':''} ${S.test.tally.problem?esc(S.test.tally.problem):''} ${S.test.allowSending?'':'The connector is set to read-only, so orders can\'t be sent.'}</span></div>`
     : `<div class="note warn">${UI.icon('alert')}<span>The connector is running, but Tally did not answer: ${esc(S.test.tally.problem)}</span></div>`) : '';
  const types=Object.keys(LS.CAT_DISC||{});
  const pending=E.orders().filter(o=>o.tallyOut && Object.values(o.tallyOut).some(x=>x && (x.st==='queued'||x.st==='failed'))).slice(-40).reverse();
  const log=E.tallyLog().slice(0,60);
  return `<div class="page narrow"><div class="ph"><div><h1>TallyPrime</h1><p class="sub">Bring customers, items and sales from Tally, and send orders made here to Tally</p></div>
   <div class="ph-a">${E.tallyReady()?`<span class="chip ok">Set up</span>`:`<span class="chip muted">Not set up</span>`}</div></div>
  <div class="kpis">${UI.kpi('Waiting to send', n.queued)}${UI.kpi('In Tally', n.sent)}${UI.kpi('Refused by Tally', n.failed, '', '', n.failed?'bad':'')}</div>

  <div class="card"><div class="card-h"><h2>1. On the computer with TallyPrime</h2></div>
   <ol class="small steps-list">
    <li>In TallyPrime, open <b>Help &gt; Settings &gt; Connectivity</b>, set <b>TallyPrime acts as</b> to <b>Server</b> (or Both) on port <b>9000</b>, and keep the company open.</li>
    <li>Install <b>Node.js LTS</b> from nodejs.org, then download these files into one folder on the Tally computer: ${['loopshift-tally-connector.js','Start LoopShift Tally Connector.bat','Start with internet link.bat'].map(f=>`<a href="${esc(BASE+'tally-connector/'+encodeURIComponent(f))}" download="${esc(f)}">${esc(f)}</a>`).join(', ')} (<a href="${esc(BASE)}tally-connector/README.md" target="_blank" rel="noopener">full guide</a>). In TallyPrime, turn on Help &gt; Settings &gt; Connectivity on port 9000, then double-click <b>Start LoopShift Tally Connector.bat</b>.</li>
    <li>The window shows the <b>connector address</b> and <b>key</b>. Paste both below. Using LoopShift on another computer or phone? Start it with <b>Start with internet link.bat</b> and paste the https address it shows.</li>
   </ol>
   <p class="small muted">The connector only accepts this website and the key, and only does the fixed things this page asks for. It never changes or deletes anything already in Tally.</p></div>

  <form class="card" data-submit="tly-save" id="tly-f"><div class="card-h"><h2>2. Connection</h2><span class="muted small"><span class="req">*</span> required</span></div><div class="form-grid">
   ${f('url','Connector address',{req:true, ph:'http://127.0.0.1:9100', h:'Same computer as Tally: http://127.0.0.1:9100. Another computer: the https address from the internet link'})}
   <label class="f">Connector key${req}<input name="key" type="password" autocomplete="off" placeholder="${key?'Saved in this browser: ••••'+esc(key.slice(-4)):'From connector-config.json'}"><span class="hint">Kept only in this browser. Each computer that sends orders needs it once</span></label>
   <label class="f">Tally company${req}<input name="company" list="tly-comps" value="${esc(val('company'))}" required autocomplete="off"><datalist id="tly-comps">${compOpts.map(c=>`<option value="${esc(c)}">`).join('')}</datalist><span class="hint">Exactly as in Tally. Press Test connection to see the open companies</span></label>
   <label class="f">Send to Tally${req}<select name="send">${Object.entries(E.TALLY_SEND).map(([k,l])=>`<option value="${k}" ${val('send')===k?'selected':''}>${esc(l)}</option>`).join('')}</select><span class="hint">Orders that came from Tally are never sent back</span></label>
  </div>
  <div class="card-h"><h2>Names in Tally</h2><span class="muted small">Must match your Tally masters</span></div><div class="form-grid">
   ${f('orderType','Sales Order voucher type',{req:true})}${f('invoiceType','Sales voucher type',{req:true})}
   ${f('salesLedger','Sales ledger',{req:true})}${f('salesLedgerInter','Interstate sales ledger',{h:'Optional. Empty uses the sales ledger'})}
   ${f('cgst','CGST ledger',{req:true, h:'Write {rate} for ledgers per rate, for example Output CGST {rate}%'})}${f('sgst','SGST ledger',{req:true})}${f('igst','IGST ledger',{req:true})}
   ${f('roundOff','Round off ledger',{h:'Optional. With it, invoice totals are rounded to the rupee'})}
   ${f('partyGroup','Customer group',{req:true, h:'Tally group holding your customers, usually Sundry Debtors'})}${f('godown','Godown',{req:true, h:'Usually Main Location'})}
   <label class="f">Type for new customers<select name="custType"><option value="">${esc(types[0]||'')} (first in the list)</option>${types.map(x=>`<option ${val('custType')===x?'selected':''}>${esc(x)}</option>`).join('')}</select><span class="hint">Customers brought from Tally get this price category</span></label>
  </div>${testNote}
  <div class="toolbar"><button class="btn" type="button" data-act="tly-test">${UI.icon('check')}Test connection</button><button class="btn primary" type="submit">Save</button>${key?'<button class="btn danger-ghost" type="button" data-act="tly-key-clear">Remove key from this browser</button>':''}</div></form>

  <div class="card"><div class="card-h"><h2>3. Bring in from Tally</h2></div>
   ${E.tallyReady()?'':'<p class="small muted">Save the connection first.</p>'}
   <div class="toolbar"><button class="btn" data-act="tly-pull" data-k="parties" ${E.tallyReady()?'':'disabled'}>${UI.icon('customers')}Customers</button>
    <button class="btn" data-act="tly-pull" data-k="items" ${E.tallyReady()?'':'disabled'}>${UI.icon('products')}Stock items</button>
    <span class="sep"></span><label class="small">Sales from <input type="date" id="tly-from" value="${esc(S.from||ymdIn(new Date(Date.now()-6*864e5)))}"></label><label class="small">to <input type="date" id="tly-to" value="${esc(S.to||ymdIn(new Date()))}"></label>
    <button class="btn" data-act="tly-pull" data-k="vouchers" ${E.tallyReady()?'':'disabled'}>${UI.icon('orders')}Sales vouchers</button></div>
   ${S.busy?`<p class="small muted">${esc(S.busy)}</p>`:''}
   ${S.parties?pullTable('parties', S.parties):''}${S.items?pullTable('items', S.items):''}
   <p class="small muted">New records open in the import preview, where every row is checked before anything is saved. Sales vouchers that LoopShift sent are left out.</p></div>

  <div class="card"><div class="card-h"><h2>4. Orders going to Tally</h2>${key?'':'<span class="chip warn">No key in this browser</span>'}</div>
   <p class="small">${esc(E.TALLY_SEND[t.send])}. ${key?'This browser sends them as soon as they are ready, and tries again every 2 minutes while the connector is off.':'Orders wait until someone opens LoopShift in a browser that has the connector key.'} Orders confirmed on other computers show here after the page is reloaded.</p>
   ${pending.length?`<div class="tw"><table class="t compact"><thead><tr><th>Order</th><th>Customer</th><th>Voucher</th><th>Status</th><th>Problem</th></tr></thead><tbody>${pending.map(o=>Object.keys(E.TALLY_KINDS).filter(k=>o.tallyOut[k]&&['queued','failed'].includes(o.tallyOut[k].st)).map(k=>{ const x=o.tallyOut[k];
     return `<tr><td><a href="#order-${esc(o.id)}">${esc(o.id)}</a></td><td>${esc((E.customer(o.cust)||{}).name||'')}</td><td>${esc(E.TALLY_KINDS[k])}</td><td>${chipOf(x.st)}</td><td class="small">${esc(x.err||'')}</td></tr>`; }).join('')).join('')}</tbody></table></div>`:'<p class="small muted">Nothing waiting.</p>'}
   <div class="toolbar"><button class="btn primary" data-act="tly-send">Send now</button>${n.failed?`<button class="btn" data-act="tly-retry-all">Try refused ones again (${n.failed})</button>`:''}</div></div>

  <div class="card"><div class="card-h"><h2>Sync log</h2>${log.length?'<button class="btn sm" data-act="tly-log-csv">Download</button>':''}</div>
   ${log.length?`<div class="tw"><table class="t compact"><thead><tr><th>When</th><th>What</th><th>Details</th><th>By</th></tr></thead><tbody>${log.map(l=>`<tr><td class="small">${UI.dt(l.ts)}</td><td>${l.ok?'':UI.icon('alert')} ${esc(l.what)}</td><td class="small">${l.ref?`<a href="#order-${esc(l.ref)}">${esc(l.detail)}</a>`:esc(l.detail)}</td><td class="small">${esc(l.who)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="small muted">Nothing yet.</p>'}</div>
  </div>`;
};
function pullTable(k, list){
  const cust=k==='parties';
  const linked=list.filter(x=>x.how==='linked').length, match=list.filter(x=>x.how==='match').length, fresh=list.filter(x=>x.how==='new').length;
  const how=x=>x.how==='linked'?'<span class="chip ok">Linked</span>':x.how==='match'?`<span class="chip info">Same as ${esc(cust?x.cname:x.sku)}</span>`:'<span class="chip warn">New</span>';
  const rows=list.slice(0,200).map(x=>cust
    ? `<tr><td>${esc(x.name)}</td><td class="small">${esc(x.gstin)}</td><td class="small">${esc(x.mobile)}</td><td class="r num">${x.owes?UI.money(x.owes):''}</td><td>${how(x)}${x.how==='new'&&!x.mobile?' <span class="chip muted">No mobile</span>':''}</td></tr>`
    : `<tr><td>${esc(x.name)}</td><td class="small">${esc(x.unit)}${x.unitOk?'':` <span class="chip bad" title="LoopShift sells it by ${esc(x.sellUnit)}">Unit differs</span>`}</td><td class="r num">${UI.q?UI.q(x.stock):x.stock}</td><td class="r num">${x.appStock==null?'':(UI.q?UI.q(x.appStock):x.appStock)}</td><td>${how(x)}</td></tr>`).join('');
  return `<div class="card-h"><h2>${cust?'Customers in Tally':'Stock items in Tally'}</h2><span class="muted small">${list.length} · ${linked} linked · ${match} to link · ${fresh} new</span></div>
   <div class="tw"><table class="t compact"><thead><tr>${cust?'<th>Ledger</th><th>GSTIN</th><th>Mobile</th><th class="r">Owes</th><th></th>':'<th>Stock item</th><th>Unit</th><th class="r">Tally stock</th><th class="r">LoopShift stock</th><th></th>'}</tr></thead><tbody>${rows}</tbody></table></div>
   ${list.length>200?`<p class="small muted">Showing 200 of ${list.length}.</p>`:''}
   ${!cust&&list.some(x=>!x.unitOk&&x.how!=='new')?'<p class="small">Some items use another unit in Tally. Orders send quantities in LoopShift\'s selling unit, so set the same unit in Tally (or an alternate unit) before sending them.</p>':''}
   <div class="toolbar">${match?`<button class="btn primary" data-act="tly-link" data-k="${k}">Link ${match} to Tally</button>`:''}
    ${fresh?`<button class="btn" data-act="tly-review" data-k="${k}">Review ${fresh} new in import</button><button class="btn" data-act="tly-fill" data-k="${k}">Download ${fresh} new to fill in</button>`:''}</div>`;
}

/* ---------- actions ---------- */
const busy=(msg)=>{ UI.state.tly.busy=msg; UI.rerender(); };
A['tly-test']=async()=>{
  const fm=document.getElementById('tly-f'); const d=UI.formData(fm); const url=String(d.url||'').trim().replace(/\/+$/,''); const key=String(d.key||'').trim()||getKey();
  const S=UI.state.tly; S.draft=Object.assign({}, d); delete S.draft.key; const p=E.tallyUrlProblem(url||'x'); if(!url) return UI.err(new Error('Paste the connector address first')); if(p) return UI.err(new Error(p));
  if(!key) return UI.err(new Error('Paste the connector key first'));
  try{ S.test=await call('/api/status', {url, key, timeout:30000}); if(d.key) setKey(String(d.key).trim()); }
  catch(e){ S.test={err:e.message}; }
  UI.rerender(); const c=document.querySelector('[name=company]'); if(c && !c.value && S.test.tally && S.test.tally.companies && S.test.tally.companies.length===1) c.value=S.test.tally.companies[0];
};
A['tly-save']=f=>{ const d=UI.formData(f); const k=String(d.key||'').trim(); delete d.key;
  const was=E.tallyReady(); E.setTally(d); if(k) setKey(k); UI.state.tly.draft=null;
  UI.toast('Tally settings saved'+(k?', key kept in this browser':''),'ok'); UI.rerender();
  if(!was && E.tallyReady() && canSendHere()) soon(); };
A['tly-key-clear']=()=>{ setKey(''); UI.toast('Key removed from this browser'); UI.rerender(); };
A['tly-pull']=async el=>{
  const k=el.dataset.k, S=UI.state.tly, t=E.tallyCfg(); const company=encodeURIComponent(t.company);
  try{
    if(k==='vouchers'){
      if(!E.can('import')) throw new Error('Bringing in sales needs permission to bulk import');
      const from=(document.getElementById('tly-from')||{}).value, to=(document.getElementById('tly-to')||{}).value; S.from=from; S.to=to;
      if(!from||!to) throw new Error('Choose the dates');
      busy('Asking Tally for sales vouchers…');
      const j=await call('/api/vouchers?company='+company+'&from='+from.replace(/-/g,'')+'&to='+to.replace(/-/g,''));
      S.busy=''; const raw=UI.rowsFromTallyXml(j.xml);
      E.tallyNote('Pulled sales vouchers', from+' to '+to+': '+new Set(raw.rows.map(r=>r.voucher)).size+' vouchers', true);
      UI.importPreview('orders', raw, 'TallyPrime · '+t.company+' · '+from+' to '+to); return;
    }
    busy(k==='parties'?'Asking Tally for customers…':'Asking Tally for stock items…');
    if(k==='parties'){ const j=await call('/api/ledgers?company='+company+'&group='+encodeURIComponent(t.partyGroup)); S.parties=matchParties(partiesFrom(j.xml)); S.items=null; E.tallyNote('Pulled customers', S.parties.length+' ledgers under '+t.partyGroup, true); }
    else { const j=await call('/api/stock-items?company='+company); S.items=matchItems(itemsFrom(j.xml)); S.parties=null; E.tallyNote('Pulled stock items', S.items.length+' items', true); }
    S.busy=''; UI.rerender();
  }catch(e){ S.busy=''; UI.rerender(); UI.err(e); }
};
A['tly-link']=el=>{ const k=el.dataset.k, S=UI.state.tly;
  const r = k==='parties' ? E.tallyLink({customers:S.parties.filter(x=>x.how==='match').map(x=>[x.cid, x.name])})
    : E.tallyLink({items:S.items.filter(x=>x.how==='match').map(x=>[x.sku, x.name, x.unit||''])});
  if(k==='parties') S.parties=matchParties(S.parties); else S.items=matchItems(S.items);
  UI.toast((r.customers||r.items)+' linked to Tally','ok'); UI.rerender(); };
A['tly-review']=el=>{ const k=el.dataset.k, S=UI.state.tly; if(!E.can('import')) throw new Error('Adding records needs permission to bulk import');
  if(k==='parties') UI.importPreview('customers', rawOf(customerRows(S.parties)), 'TallyPrime · new customers');
  else UI.importPreview('items', rawOf(itemRows(S.items)), 'TallyPrime · new stock items'); };
A['tly-fill']=el=>{ const k=el.dataset.k, S=UI.state.tly;
  const p = k==='parties' ? UI.importTemplate('customers', customerRows(S.parties), 'loopshift-customers-from-tally') : UI.importTemplate('items', itemRows(S.items), 'loopshift-items-from-tally');
  Promise.resolve(p).catch(UI.err); };
A['tly-send']=el=>{ const id=el.dataset.id, k=el.dataset.k; if(id){ const o=E.order(id); const x=o&&o.tallyOut&&o.tallyOut[k]; if(!x || x.st!=='queued') E.tallyQueue(id, k); }
  sendAll(!id, true).catch(UI.err); };
A['tly-retry-all']=()=>{ sendAll(true, true).catch(UI.err); };
A['tly-queue']=el=>{ E.tallyQueue(el.dataset.id, el.dataset.k); sendAll(false, true).catch(UI.err); };
A['tly-log-csv']=()=>UI.csv('loopshift-tally-log', [['When','What','Details','Order','By','OK']].concat(E.tallyLog().map(l=>[new Date(l.ts).toLocaleString('en-IN'), l.what, l.detail, l.ref, l.who, l.ok?'Yes':'No'])));

/* ---------- on the order page ---------- */
function orderCard(o){
  if(E.isPortal() || !E.can('tally','orders_view')) return '';
  if(o.tally || o.ch==='tally') return o.tally?`<div class="card"><div class="card-h"><h2>TallyPrime</h2></div><p class="small">Came from Tally voucher <b>${esc(o.tally)}</b>, so it is not sent back.</p></div>`:'';
  const t=o.tallyOut||{}; const canT=E.can('tally'), ready=E.tallyReady();
  const rows=Object.keys(E.TALLY_KINDS).map(k=>{ const x=t[k];
    const eligible = o.st!=='Cancelled' && (k==='so' ? ['Confirmed','Picking','Picked','Packed','Dispatched','Delivered'].includes(o.st) : !!o.disp);
    if(!x){ return canT && ready && eligible && o.cust!=='C000' ? `<li><span>${esc(E.TALLY_KINDS[k])}: not sent</span><button class="btn sm" data-act="tly-queue" data-id="${esc(o.id)}" data-k="${k}">Send to Tally</button></li>` : ''; }
    const changed=E.tallyChanged(o,k);
    return `<li><span>${esc(E.TALLY_KINDS[k])}${x.vno?' '+esc(x.vno):''} ${chipOf(x.st)}${x.st==='sent'&&changed?' <span class="chip warn">Changed since</span>':''}${x.at?`<span class="muted small"> · ${UI.dt(x.at)}</span>`:''}
      ${x.err?`<br><span class="small">${esc(x.err)}</span>`:''}${x.cancelInTally?`<br><span class="small"><b>Cancelled here after it went to Tally. Cancel or delete it in Tally too.</b></span>`:''}</span>
      ${canT&&(x.st==='queued'||x.st==='failed')?`<button class="btn sm" data-act="tly-send" data-id="${esc(o.id)}" data-k="${k}">${x.st==='failed'?'Try again':'Send now'}</button>`:''}
      ${canT&&x.st==='sent'&&changed&&o.st!=='Cancelled'?`<button class="btn sm" data-act="tly-queue" data-id="${esc(o.id)}" data-k="${k}">Send changes</button>`:''}</li>`; }).join('');
  if(!rows) return '';
  return `<div class="card"><div class="card-h"><h2>TallyPrime</h2></div><ul class="hist">${rows}</ul></div>`;
}
const order0=V.order;
V.order=function(id, key){ const h=order0.apply(this, arguments); const o=E.order(id); if(!o || typeof h!=='string') return h; const c=orderCard(o); if(!c) return h;
  const i=h.indexOf('<div class="card"><div class="card-h"><h2>History</h2>'); if(i>=0) return h.slice(0,i)+c+h.slice(i);
  return h.replace('<div class="side">', '<div class="side">'+c); };

/* send anything waiting once the app has started */
const start0=UI.start; UI.start=function(){ const r=start0.apply(this, arguments); setTimeout(()=>{ if(canSendHere() && E.tallyPending(false).length) sendAll(false,false).catch(()=>{}); }, 3000); return r; };
})();
