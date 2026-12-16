/* LoopShift Commerce: the company profile (the wholesaler's own business) and the documents that carry it:
   sales orders, tax invoices, the header and picking sheets. Also product pictures. */
(function(){
'use strict';
const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V, A=UI.A, ON=UI.on, esc=UI.esc;
const DAY=864e5;

/* ---------- pictures: shrink to fit one stored cell (logo and product pictures) ---------- */
UI.readFile = (file, as)=>new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=()=>rej(new Error('Could not read '+file.name)); if(as==='buffer') r.readAsArrayBuffer(file); else if(as==='text') r.readAsText(file); else r.readAsDataURL(file); });
/* returns a data URL under max characters: SVGs as they are if small, other pictures redrawn smaller */
UI.shrinkImage = async function(file, opt){
  opt=Object.assign({w:480, h:240, max:30000}, opt||{});
  if(!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) throw new Error('Choose a PNG, JPG, WebP or SVG picture');
  if(file.size>8*1024*1024) throw new Error('That picture is over 8 MB. Choose a smaller one');
  const url=await UI.readFile(file);
  if(file.type==='image/svg+xml'){
    if(/<script|on\w+\s*=|javascript:/i.test(atob(url.split(',')[1]||''))) throw new Error('That SVG has scripts in it. Save it as PNG instead');
    if(url.length<=opt.max) return url;
  }
  const img=await new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=()=>rej(new Error('Could not open that picture')); i.src=url; });
  let w=img.naturalWidth||img.width, h=img.naturalHeight||img.height; if(!w||!h) throw new Error('Could not open that picture');
  for(const scale of [1,0.8,0.65,0.5,0.4,0.3]){
    const k=Math.min(1, opt.w*scale/w, opt.h*scale/h); const cw=Math.max(1,Math.round(w*k)), ch=Math.max(1,Math.round(h*k));
    const cv=document.createElement('canvas'); cv.width=cw; cv.height=ch; const cx=cv.getContext('2d'); cx.drawImage(img,0,0,cw,ch);
    for(const [type,q] of [['image/png'],['image/webp',0.85],['image/jpeg',0.82]]){
      if(type==='image/jpeg' && opt.keepAlpha) continue;
      const d=cv.toDataURL(type,q); if(d.startsWith('data:'+type) && d.length<=opt.max) return d;
    }
  }
  throw new Error('The picture is too detailed to store. Try a simpler or smaller picture');
};

/* product pictures replace the drawn icon wherever one is set */
const thumb0=UI.thumb;
UI.thumb=function(p,size){ if(p && p.img){ size=size||40; return `<img class="thumb pimg" src="${esc(p.img)}" width="${size}" height="${size}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createRange().createContextualFragment(this.dataset.fb))" data-fb="${esc(thumb0(Object.assign({},p,{img:''}),size))}">`; } return thumb0(p,size); };

/* ---------- header: the company's logo and name beside LoopShift ---------- */
function brand(){
  const top=document.querySelector('.top'); if(!top) return;
  let el=document.getElementById('org-brand');
  if(!el){ el=document.createElement('a'); el.id='org-brand'; el.className='org-brand'; const b=top.querySelector('.brand'); if(b) b.after(el); else top.prepend(el); }
  const o=E.org();
  el.href=UI.can&&(UI.canRoute?UI.canRoute('org'):UI.can('admin'))?'#org':'#';
  el.title=o.name;
  el.innerHTML=(o.logo?`<img src="${esc(o.logo)}" alt="">`:'')+`<span>${esc(o.name)}</span>`;
}
UI.brand=brand;
const start0=UI.start; UI.start=function(){ const r=start0.apply(this,arguments); try{ brand(); }catch(e){ console.warn(e); } return r; };
const render0=UI.render; UI.render=function(){ const r=render0.apply(this,arguments); try{ brand(); }catch(e){} return r; };

/* the company block printed at the top of documents and picking sheets */
UI.orgHead=function(compact){
  const o=E.org();
  const addr=[o.addr1,o.addr2,[o.city,o.state].filter(Boolean).join(', ')+(o.pin?' '+o.pin:'')].filter(x=>x&&x.trim());
  const contact=[o.phoneList.join(', '), o.email, (o.website||'').replace(/^https?:\/\//,'')].filter(Boolean);
  return `<div class="org-head ${compact?'compact':''}">${o.logo?`<img class="org-logo" src="${esc(o.logo)}" alt="${esc(o.name)} logo">`:''}<div><div class="org-name">${esc(o.legal||o.name)}</div>${o.tagline&&!compact?`<div class="org-tag">${esc(o.tagline)}</div>`:''}
   ${addr.length?`<div class="small">${addr.map(esc).join(', ')}</div>`:''}${contact.length?`<div class="small">${contact.map(esc).join(' · ')}</div>`:''}
   ${!compact&&(o.gstin||o.pan||o.licences)?`<div class="small">${o.gstin?'GSTIN <b>'+esc(o.gstin)+'</b>':''}${o.pan?' · PAN '+esc(o.pan):''}${o.state?' · State '+esc(o.state)+(o.stateCode?' ('+o.stateCode+')':''):''}${o.licences?' · '+esc(o.licences):''}</div>`:''}</div></div>`;
};

/* ---------- company profile page ---------- */
V.org=function(){
  const o=E.org(); const raw=(E.cfg().org)||{};
  const f=(k,l,opt)=>{ opt=opt||{}; return `<label class="f ${opt.wide?'wide':''}">${l}${opt.req?' <span class="req">*</span>':''}<input name="${k}" value="${esc(raw[k]!=null?raw[k]:(opt.dflt||''))}" ${opt.ph?`placeholder="${esc(opt.ph)}"`:''} ${opt.req?'required':''} ${opt.type?`type="${opt.type}"`:''} ${opt.attr||''}>${opt.h?`<span class="hint">${opt.h}</span>`:''}</label>`; };
  const logo=UI.state.orgLogo!==undefined?UI.state.orgLogo:o.logo;
  return `<div class="page narrow"><div class="ph"><div><h1>Company profile</h1><p class="sub">Your business details. They appear in the header, on sales orders, tax invoices and picking sheets</p></div></div>
  <form class="card" data-submit="org-save" id="org-f"><div class="card-h"><h2>Business</h2></div><div class="form-grid">
   <div class="f wide"><span>Logo</span><div class="logo-pick">${logo?`<img src="${esc(logo)}" alt="Current logo">`:'<span class="muted small">No logo yet</span>'}
    <label class="btn sm">${UI.icon('upload')}${logo?'Change logo':'Upload logo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-on="org-logo" hidden></label>${logo?'<button class="btn sm danger-ghost" type="button" data-act="org-logo-del">Remove</button>':''}</div>
    <span class="hint">PNG, JPG, WebP or SVG. It is resized to fit, up to 480 × 240 pixels. A wide logo on a clear background prints best.</span></div>
   ${f('name','Business name',{req:true,dflt:o.name,h:'As customers know you, for example Arihant Catering Supplies'})}
   ${f('legal','Legal name',{h:'If different, for example Arihant Traders Pvt Ltd. Printed on invoices'})}
   ${f('tagline','Tagline',{wide:true,ph:'For example Wholesale catering supplies since 1998'})}
   ${f('phones','Mobile numbers',{req:true,ph:'98xxxxxx01, 0651-xxxxxxx',h:'Separate numbers with commas'})}
   ${f('email','Email',{type:'email'})}
   ${f('website','Website',{ph:'www.example.in'})}
   ${f('addr1','Address line 1',{req:true,wide:true})}${f('addr2','Address line 2',{wide:true})}
   ${f('city','City',{req:true})}
   <label class="f">State <span class="req">*</span><select name="state">${Object.entries(E.GST_STATES).map(([k,v])=>`<option value="${esc(v)}" ${v===(raw.state||o.state)?'selected':''}>${esc(v)} (${k})</option>`).join('')}</select><span class="hint">With your GSTIN, the state comes from its first two digits</span></label>
   ${f('pin','PIN code',{attr:'inputmode="numeric" maxlength="6"'})}
  </div>
  <div class="card-h"><h2>Tax and licences</h2></div><div class="form-grid">
   ${f('gstin','GSTIN',{attr:'maxlength="15" style="text-transform:uppercase"',h:'Needed for tax invoices. Decides CGST and SGST, or IGST'})}
   ${f('pan','PAN',{attr:'maxlength="10" style="text-transform:uppercase"'})}
   ${f('licences','Other licence numbers',{wide:true,ph:'For example FSSAI 1xxxxxxxxxxxxx',h:'Printed under your address on invoices'})}
  </div>
  <div class="card-h"><h2>Payment details on invoices</h2></div><div class="form-grid">
   ${f('bankName','Bank')}${f('bankBranch','Branch')}${f('bankAcc','Account number',{attr:'inputmode="numeric"'})}${f('bankIfsc','IFSC',{attr:'maxlength="11" style="text-transform:uppercase"'})}${f('upi','UPI ID',{ph:'name@bank'})}
  </div>
  <div class="card-h"><h2>Invoices and purchase orders</h2></div><div class="form-grid">
   ${f('invPrefix','Invoice number prefix',{dflt:o.invPrefix,h:'Used for invoices made from now on, for example AR/25-26/'})}
   ${f('poPrefix','Purchase order prefix',{dflt:o.poPrefix||'PO-',h:'For example AR/PO/. A number follows it'})}
   <label class="f wide">Terms printed on invoices<textarea name="terms" rows="3" placeholder="Goods once sold will not be taken back. Interest at 18% a year after the due date.">${esc(raw.terms||'')}</textarea></label>
   ${f('footer','Footer line',{wide:true,ph:'Thank you for your business'})}
  </div>
  <div class="row-end"><button class="btn primary" type="submit">Save company profile</button></div></form>
  <div class="card"><div class="card-h"><h2>How it looks on documents</h2></div><div class="doc-preview">${UI.orgHead()}</div></div></div>`;
};
ON['org-logo']=async el=>{ const file=el.files&&el.files[0]; if(!file) return; try{ UI.state.orgLogo=await UI.shrinkImage(file,{w:480,h:240,max:30000,keepAlpha:true}); keepForm(); UI.rerender(true); restoreForm(); UI.toast('Logo ready. Save the profile to keep it'); }catch(e){ UI.toast(e.message,'bad'); } };
A['org-logo-del']=()=>{ keepForm(); UI.state.orgLogo=''; UI.rerender(true); restoreForm(); };
let draft=null;
function keepForm(){ const f=document.getElementById('org-f'); draft=f?UI.formData(f):null; }
function restoreForm(){ const f=document.getElementById('org-f'); if(!f||!draft) return; Object.entries(draft).forEach(([k,v])=>{ const i=f.elements[k]; if(i && i.type!=='file') i.value=v; }); draft=null; }
A['org-save']=f=>{
  const d=UI.formData(f); delete d['']; 
  if(d.phones){ const bad=d.phones.split(/[,;\/\n]+/).map(s=>s.trim()).filter(Boolean).filter(s=>!/^[+\d][\d\s\-()]{6,16}$/.test(s)); if(bad.length) throw new Error('Check the phone number '+bad[0]); }
  E.setOrg(d, UI.state.orgLogo);
  UI.state.orgLogo=undefined; brand(); UI.toast('Company profile saved','ok'); UI.rerender(true);
};

/* ---------- documents: sales order and tax invoice ---------- */
const ONES=['','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function w99(n){ return n<20?ONES[n]:TENS[Math.floor(n/10)]+(n%10?'-'+ONES[n%10]:''); }
function w999(n){ return (n>=100?ONES[Math.floor(n/100)]+' hundred'+(n%100?' and ':''):'')+(n%100?w99(n%100):''); }
function words(n){ // Indian system: crore, lakh, thousand
  n=Math.floor(n); if(n===0) return 'zero'; const parts=[];
  const cr=Math.floor(n/1e7); n%=1e7; const lk=Math.floor(n/1e5); n%=1e5; const th=Math.floor(n/1000); n%=1000;
  if(cr) parts.push((cr>999?words(cr):w999(cr))+' crore'); if(lk) parts.push(w99(lk)+' lakh'); if(th) parts.push(w99(th)+' thousand'); if(n) parts.push(w999(n));
  return parts.join(' ');
}
UI.rupeesInWords=function(v){ const r=Math.round(v*100); const rs=Math.floor(r/100), p=r%100; const s='Rupees '+words(rs)+(p?' and '+w99(p)+' paise':'')+' only'; return s.charAt(0).toUpperCase()+s.slice(1); };

UI.docButtons=function(o, portal){
  if(o.st==='Cancelled') return '';
  const pre=portal?'my-doc':'doc';
  let b=`<a class="btn" href="#${pre}-so-${o.id}">${UI.icon('print')}Sales order</a>`;
  if(o.disp) b+=`<a class="btn" href="#${pre}-inv-${o.id}">${UI.icon('print')}Tax invoice</a>`;
  return b;
};
V.doc=function(param, key){
  const m=/^(so|inv)-(.+)$/.exec(param||''); const o=m&&E.order(m[2]);
  if(!o) return '<div class="page"><div class="empty"><h2>Document not found</h2></div></div>';
  const portal=key==='my-doc';
  if(portal && o.cust!==E.session().cust) return '<div class="page"><div class="empty"><h2>This order belongs to another account</h2></div></div>';
  const inv=m[1]==='inv';
  if(inv && !o.disp) return `<div class="page"><div class="empty"><h2>No invoice yet</h2><p>The tax invoice is made when the order is dispatched.</p></div></div>`;
  const back=portal?'my-order-'+o.id:(key==='wh-doc'?'dispatch':'order-'+o.id);
  return `<div class="page wide"><div class="ph no-print"><div><a class="crumb" href="#${back}">${UI.icon('back')}${portal?'My order':key==='wh-doc'?'Dispatch':'Order'} ${o.id}</a><h1>${inv?'Tax invoice '+esc(o.disp.invoice):'Sales order '+o.id}</h1></div>
   <div class="ph-a">${inv?`<a class="btn" href="#${portal?'my-doc':'doc'}-so-${o.id}">Sales order</a>`:(o.disp?`<a class="btn" href="#${portal?'my-doc':'doc'}-inv-${o.id}">Tax invoice</a>`:'')}<button class="btn primary" data-act="print">${UI.icon('print')}Print or save as PDF</button></div></div>
   ${!E.org().isSet&&!portal&&(UI.canRoute?UI.canRoute('org'):UI.can('admin'))?`<div class="note info no-print">${UI.icon('alert')}<span>These documents use your company profile. <a href="#org">Add your logo, address and GSTIN</a>.</span></div>`:''}
   ${UI.docHtml(o, inv)}</div>`;
};
UI.docHtml=function(o, inv){
  const org=E.org(), c=E.customer(o.cust)||{}, T=E.orderTotals(o), pos=E.placeOfSupply(o);
  const lines=o.lines.map(l=>{ const p=E.product(l.sku)||{name:l.sku}; const q=E.shipQty(o,l); return {p,l,q,tax:q*l.price, gstAmt:q*l.price*l.gst/100}; }).filter(x=>x.q>0||!inv);
  const rates={}; lines.forEach(x=>{ const r=rates[x.l.gst]=rates[x.l.gst]||{tax:0,g:0}; r.tax+=x.tax; r.g+=x.gstAmt; });
  const ship=c.ship&&c.ship!=='Same as billing'?c.ship:c.bill;
  const terms=o.disp&&o.disp.terms!=null?o.disp.terms:E.termsDays(c);
  const due=o.disp&&o.disp.due;
  const meta=inv?[['Invoice no.',o.disp.invoice],['Invoice date',UI.date(o.disp.ts)],['Order no.',o.id+(o.tally?' (Tally '+o.tally+')':'')],['Order date',UI.date(o.ts)],['Payment terms',E.termsLabel(terms)],['Due date',due?UI.date(due):'—'],['Place of supply',pos.state?pos.state+' ('+pos.code+')':'—'],['Vehicle',o.disp.vehicle||'—']]
                :[['Order no.',o.id],['Order date',UI.date(o.ts)],['Status',o.st],['Payment terms',E.termsLabel(terms)],['Place of supply',pos.state?pos.state+' ('+pos.code+')':'—'],['Reference',o.tally?'Tally '+o.tally:(o.ref||'—')]];
  return `<article class="doc">
   <header class="doc-h">${UI.orgHead()}<div class="doc-title"><h2>${inv?'Tax invoice':'Sales order'}</h2>${inv?'<div class="small muted">Original for recipient</div>':''}</div></header>
   <section class="doc-parties"><div><div class="lbl">${inv?'Billed to':'Customer'}</div><b>${esc(c.name)}</b><div class="small">${esc(c.bill||'')}</div>${c.gstin?`<div class="small">GSTIN <b>${esc(c.gstin)}</b></div>`:'<div class="small muted">Unregistered</div>'}${c.phone?`<div class="small">${esc(c.phone)}</div>`:''}</div>
    <div><div class="lbl">Ship to</div><b>${esc(c.name)}</b><div class="small">${esc(ship||'')}</div>${c.contact?`<div class="small">${esc(c.contact)}</div>`:''}</div>
    <dl class="doc-meta">${meta.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>
   <table class="doc-t"><thead><tr><th>#</th><th>Item</th><th>HSN</th><th class="r">Qty</th><th>Unit</th><th class="r">Rate</th><th class="r">Taxable value</th><th class="r">GST</th>${pos.inter?'<th class="r">IGST</th>':'<th class="r">CGST</th><th class="r">SGST</th>'}<th class="r">Amount</th></tr></thead>
    <tbody>${lines.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.p.name)}<div class="small muted">${esc(x.l.sku)}${x.p.brand?' · '+esc(x.p.brand):''}</div></td><td>${esc(x.p.hsn||'')}</td><td class="r">${UI.q(x.q)}</td><td>${esc(x.p.sellUnit||'')}</td><td class="r">${UI.m2(x.l.price)}</td><td class="r">${UI.m2(x.tax)}</td><td class="r">${x.l.gst}%</td>${pos.inter?`<td class="r">${UI.m2(x.gstAmt)}</td>`:`<td class="r">${UI.m2(x.gstAmt/2)}</td><td class="r">${UI.m2(x.gstAmt/2)}</td>`}<td class="r">${UI.m2(x.tax+x.gstAmt)}</td></tr>`).join('')}</tbody></table>
   <section class="doc-sum"><div>
     <table class="doc-tax"><thead><tr><th>GST rate</th><th class="r">Taxable</th>${pos.inter?'<th class="r">IGST</th>':'<th class="r">CGST</th><th class="r">SGST</th>'}</tr></thead><tbody>${Object.keys(rates).sort((a,b)=>a-b).map(k=>`<tr><td>${k}%</td><td class="r">${UI.m2(rates[k].tax)}</td>${pos.inter?`<td class="r">${UI.m2(rates[k].g)}</td>`:`<td class="r">${UI.m2(rates[k].g/2)}</td><td class="r">${UI.m2(rates[k].g/2)}</td>`}</tr>`).join('')}</tbody></table>
     <p class="small"><b>Amount in words:</b> ${esc(UI.rupeesInWords(Math.round(T.total)))}</p>
     ${o.note?`<p class="small"><b>Note:</b> ${esc(o.note)}</p>`:''}
    </div><div class="totals"><div><span>Taxable value</span><b>${UI.m2(T.taxable)}</b></div>${pos.inter?`<div><span>IGST</span><b>${UI.m2(T.tax)}</b></div>`:`<div><span>CGST</span><b>${UI.m2(T.tax/2)}</b></div><div><span>SGST</span><b>${UI.m2(T.tax/2)}</b></div>`}${Math.abs(Math.round(T.total)-T.total)>0.004?`<div><span>Rounding</span><b>${UI.m2(Math.round(T.total)-T.total)}</b></div>`:''}<div class="grand"><span>Total</span><b>${UI.money(Math.round(T.total))}</b></div></div></section>
   <footer class="doc-f"><div>${inv&&(org.bankAcc||org.upi)?`<div class="lbl">Pay to</div><div class="small">${org.bankName?esc(org.bankName)+(org.bankBranch?', '+esc(org.bankBranch):'')+'<br>':''}${org.bankAcc?'A/c '+esc(org.bankAcc)+(org.bankIfsc?' · IFSC '+esc(org.bankIfsc):'')+'<br>':''}${org.upi?'UPI '+esc(org.upi):''}</div>`:''}
     ${org.terms?`<div class="lbl">Terms</div><div class="small pre">${esc(org.terms)}</div>`:''}</div>
    <div class="sign"><div class="small">For ${esc(org.legal||org.name)}</div><div class="sign-line"></div><div class="small">Authorised signatory</div></div></footer>
   ${org.footer?`<div class="doc-foot small">${esc(org.footer)}</div>`:''}
   ${inv?'<div class="doc-foot small muted">This is a computer generated invoice.</div>':''}
  </article>`;
};
})();

/* Print and download buttons on the order page */
(function(){ const LS=window.LS, E=LS.E, UI=LS.UI, V=UI.V;
const baseOrder=V.order; V.order=function(id,key){ let h=baseOrder(id,key); const o=E.order(id); if(!o) return h; const portal=E.session().role==='Customer portal'; if(portal&&o.cust!==E.session().cust) return h; const b=UI.docButtons(o,portal); return b&&h.includes('<div class="ph-a">')?h.replace('<div class="ph-a">','<div class="ph-a">'+b):h; };
})();
