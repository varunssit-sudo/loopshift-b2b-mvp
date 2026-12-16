/* LoopShift Commerce: sign-in and the shared Excel database.
   Turned on by config.js (LS_CONFIG.api = the sign-in service's address). Without it the app is the
   plain demo, exactly as before. With it, people sign in; each business's data is loaded from and
   saved to its Excel workbook in a private GitHub repository, through the sign-in service.
   The demo with sample data stays one click away and still lives only in the browser. */
(function(){
'use strict';
const LS = window.LS, E = LS.E, UI = LS.UI, esc = UI.esc || (s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
const C = LS.Cloud = {};
const CFG = window.LS_CONFIG || {};
const API = String(CFG.api||'').replace(/\/+$/,'');
const ED = LS.ED.id;
const TOKEN_KEY = 'loopshift-session', MODE_KEY = 'loopshift-mode-'+ED, BIZ_KEY = 'loopshift-biz-'+ED;
C.enabled = !!API;

let token = null, me = null, businesses = [], biz = null, sha = null, team = [];
let lastSig = null, dirty = false, saving = false, again = false, timer = null, status = 'saved', blocked = false;

/* ---------- service calls ---------- */
async function call(method, path, payload){
  let r;
  try{
    r = await fetch(API+path, {method, headers: Object.assign({'Content-Type':'application/json'}, token?{'Authorization':'Bearer '+token}:{}), body: payload?JSON.stringify(payload):undefined});
  }catch(e){ const err=new Error('Can\'t reach the sign-in service. Check your internet connection.'); err.offline=true; throw err; }
  let data = {}; try{ data = await r.json(); }catch(e){}
  if(!r.ok){ const err = new Error(data.error || ('The service answered '+r.status)); err.status=r.status; err.code=data.code; throw err; }
  return data;
}
C.call = call;

/* ---------- start ---------- */
C.start = function(){
  if(!C.enabled){ UI.start(); return; }
  if(localStorage.getItem(MODE_KEY)==='demo'){ startDemo(); return; }
  token = localStorage.getItem(TOKEN_KEY);
  gate('<p class="muted">Loading…</p>');
  (token ? call('GET','/me').then(afterSignIn) : Promise.reject({code:'signin'}))
    .catch(e=>{ if(e && e.status && e.status!==401) UI.err(e); token=null; localStorage.removeItem(TOKEN_KEY); showSignIn(); });
};
function startDemo(){
  localStorage.setItem(MODE_KEY,'demo');
  UI.whoHtml = null; setTag(LS.ED.tag);
  UI.start();
  const who=document.getElementById('who');
  if(who && !document.getElementById('to-signin')){ const b=document.createElement('button'); b.className='btn sm'; b.id='to-signin'; b.dataset.act='cloud-to-signin'; b.textContent='Sign in'; who.after(b); }
}
UI.A['cloud-demo'] = ()=>{ closeGate(); startDemo(); };
UI.A['cloud-to-signin'] = ()=>{ localStorage.removeItem(MODE_KEY); location.hash=''; location.reload(); };

/* ---------- the sign-in screen ---------- */
function gate(html){
  let g=document.getElementById('gate');
  if(!g){ g=document.createElement('div'); g.id='gate'; document.body.appendChild(g); }
  document.body.classList.add('gated');
  g.innerHTML = `<div class="gate-card"><img class="gate-logo logo-light" src="${esc(logo(false))}" alt="LoopShift Commerce"><img class="gate-logo logo-dark" src="${esc(logo(true))}" alt="LoopShift Commerce">${LS.ED.titleSuffix?`<div class="gate-ed">${esc(LS.ED.name)}</div>`:''}${html}</div>`;
  const f=g.querySelector('input'); if(f) setTimeout(()=>f.focus(),30);
}
function logo(dark){ const img=document.querySelector('.top .brand img.'+(dark?'logo-dark':'logo-light')); return img?img.getAttribute('src'):''; }
function closeGate(){ const g=document.getElementById('gate'); if(g) g.remove(); document.body.classList.remove('gated'); }
const demoLink = ()=>`<p class="gate-alt"><button class="link" data-act="cloud-demo">Try the demo with sample data</button><br><span class="small muted">The demo keeps everything in this browser only.</span></p>`;

async function showSignIn(msg){
  let ready = true;
  try{ ready = (await call('GET','/status')).ready; }catch(e){ gate(`<h1>Sign in</h1><p class="bad-t small">${esc(e.message)}</p>${demoLink()}`); return; }
  if(!ready){ showSetup(); return; }
  gate(`<h1>Sign in</h1>${msg?`<p class="small bad-t">${esc(msg)}</p>`:''}
    <form data-submit="cloud-signin" class="gate-form">
      <label class="f">Email<input name="email" type="email" autocomplete="username" required></label>
      <label class="f">Password<input name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn primary wide" type="submit">Sign in</button>
    </form>
    <p class="small muted">No account yet? Ask the business owner to add you.</p>${demoLink()}`);
}
UI.A['cloud-signin'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{ const r=await call('POST','/login',{email:d.email,password:d.password}); token=r.token; localStorage.setItem(TOKEN_KEY,token); await afterSignIn(r); }
  catch(e){ busy(f,false); showSignIn(e.message); }
};
function showSetup(msg){
  gate(`<h1>First-time setup</h1><p class="small">This creates the first business and your admin account. You need the setup code you chose for the sign-in service.</p>${msg?`<p class="small bad-t">${esc(msg)}</p>`:''}
    <form data-submit="cloud-setup" class="gate-form">
      <label class="f">Setup code<input name="code" type="password" autocomplete="off" required></label>
      <label class="f">Business name<input name="business" required placeholder="${esc(LS.ED.id==='lab'?'For example: Sharma Scientific':'For example: Sharma Traders')}"></label>
      <label class="f">Your name<input name="name" autocomplete="name" required></label>
      <label class="f">Email<input name="email" type="email" autocomplete="username" required></label>
      <label class="f">Password<input name="password" type="password" autocomplete="new-password" minlength="8" required><span class="hint">At least 8 characters</span></label>
      <button class="btn primary wide" type="submit">Create account</button>
    </form>${demoLink()}`);
}
UI.A['cloud-setup'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{ const r=await call('POST','/setup',Object.assign({edition:ED}, d)); token=r.token; localStorage.setItem(TOKEN_KEY,token); await afterSignIn(r); }
  catch(e){ busy(f,false); showSetup(e.message); }
};
function busy(f,on){ f.querySelectorAll('button,input').forEach(x=>x.disabled=on); }

async function afterSignIn(r){
  me = r.user; businesses = (r.businesses||[]).filter(b=>(b.edition||'grocery')===ED);
  if(me.mustChange){ showPasswordChange(true); return; }
  if(!businesses.length){ showNoBusiness(); return; }
  const remembered = localStorage.getItem(BIZ_KEY);
  const pick = businesses.find(b=>b.id===remembered) || (businesses.length===1 ? businesses[0] : null);
  if(pick) await openBusiness(pick.id); else showPicker();
}
function showPicker(){
  gate(`<h1>Open a business</h1><div class="gate-list">${businesses.map(b=>`<button class="btn wide" data-act="cloud-open" data-id="${esc(b.id)}">${esc(b.name)}</button>`).join('')}</div>
    ${me.admin?`<form data-submit="cloud-new-biz" class="gate-form"><label class="f">Add a ${esc(LS.ED.name.toLowerCase())} business<input name="name" required placeholder="Business name"></label><button class="btn" type="submit">Add business</button></form>`:''}
    <p class="gate-alt"><button class="link" data-act="cloud-signout">Sign out</button></p>`);
}
function showNoBusiness(){
  if(me.admin){ businesses=[]; showPicker(); return; }
  gate(`<h1>Nothing to open here</h1><p class="small">Your account belongs to a business that uses the other edition of LoopShift Commerce. Open the address the owner sent you.</p><p class="gate-alt"><button class="link" data-act="cloud-signout">Sign out</button></p>`);
}
UI.A['cloud-open'] = el=>openBusiness(el.dataset.id).catch(UI.err);
UI.A['cloud-new-biz'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{ const r=await call('POST','/businesses',{name:d.name, edition:ED}); businesses.push(r.biz); showPicker(); UI.toast('Business added','ok'); }
  catch(e){ busy(f,false); UI.err(e); }
};
function showPasswordChange(forced){
  const body = `<form data-submit="cloud-pw" class="gate-form" id="pwf">
      <label class="f">Current password<input name="current" type="password" autocomplete="current-password" required></label>
      <label class="f">New password<input name="next" type="password" autocomplete="new-password" minlength="8" required><span class="hint">At least 8 characters</span></label>
      <label class="f">New password again<input name="next2" type="password" autocomplete="new-password" minlength="8" required></label>
      ${forced?'<button class="btn primary wide" type="submit">Save new password</button>':''}
    </form>`;
  if(forced) gate(`<h1>Choose your own password</h1><p class="small">You signed in with a temporary password. Pick a new one to carry on.</p>${body}`);
  else UI.modal('Change password', body, `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="pwf">Save new password</button>`);
}
UI.A['cloud-pw-open'] = ()=>showPasswordChange(false);
UI.A['cloud-pw'] = async f=>{
  const d=UI.formData(f);
  if(d.next!==d.next2){ UI.toast('The two new passwords are different','bad'); return; }
  busy(f,true);
  try{
    await call('POST','/password',{current:d.current,next:d.next}); UI.toast('Password changed','ok');
    if(me && me.mustChange){ me.mustChange=false; const r=await call('GET','/me'); await afterSignIn(r); } else UI.closeModal();
  }catch(e){ busy(f,false); UI.err(e); }
};
UI.A['cloud-signout'] = async ()=>{
  if(dirty && !confirm('Some changes are not saved yet. Sign out anyway?')) return;
  token=null; localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(BIZ_KEY); dirty=false; location.hash=''; location.reload();
};
UI.A['cloud-switch'] = ()=>{ if(dirty){ UI.toast('Wait until your changes are saved','bad'); return; } localStorage.removeItem(BIZ_KEY); closeGate(); showPicker(); };

/* ---------- open a business ---------- */
async function readBook(b64){
  const bytes = Uint8Array.from(atob(b64), c=>c.charCodeAt(0));
  const wb = new window.ExcelJS.Workbook(); await wb.xlsx.load(bytes.buffer);
  return LS.Book.fromWorkbook(wb);
}
async function writeBook(st){
  const wb = LS.Book.toWorkbook(window.ExcelJS, st, {business:biz.name, bizId:biz.id, by:me.name, team});
  const buf = new Uint8Array(await wb.xlsx.writeBuffer());
  let s=''; for(let i=0;i<buf.length;i+=0x8000) s+=String.fromCharCode.apply(null, buf.subarray(i,i+0x8000));
  return btoa(s);
}
async function openBusiness(id){
  gate('<p class="muted">Opening your data…</p>');
  const d = await call('GET','/data?biz='+encodeURIComponent(id));
  biz = d.biz; sha = d.sha; localStorage.setItem(BIZ_KEY, biz.id);
  team = [{name:me.name, email:me.email, role:me.admin?'Owner':me.role}];
  if(me.admin || me.role==='Owner'){ try{ team = (await call('GET','/users?biz='+encodeURIComponent(biz.id))).users; }catch(e){} }
  const state = d.content ? await readBook(d.content) : E.liveBlank({company:biz.name});
  const role = me.admin ? 'Owner' : me.role;
  E.loadLive(state, {user:me.email, role, users:team.map(u=>({id:u.email, name:u.name, role:u.role}))});
  if(!E.users().some(u=>u.id===me.email)) E.users().push({id:me.email, name:me.name, role});
  lastSig = sig(); dirty = !d.content; blocked = false;
  E.onSave = schedule;
  closeGate();
  UI.whoHtml = whoHtml;
  if(!d.content){ location.hash = 'dashboard'; }
  UI.state = UI.state||{};
  UI.start(true);
  setStatus('saved');
  if(!d.content){ E.log('Started the business', biz.name); schedule(); }
}
C.biz = ()=>biz; C.me = ()=>me;

function whoHtml(){
  const role = E.session().role;
  return `<span class="who-biz" title="${esc(biz?biz.name:'')}">${esc(biz?biz.name:'')}</span><span class="who-n">${esc(me?me.name:'')} · ${esc(role)}</span>
    <details class="who-menu"><summary class="btn sm" aria-label="Account">${UI.icon('users')}</summary><div class="who-pop">
      <button class="link" data-act="cloud-pw-open">Change password</button>
      ${businesses.length>1||me&&me.admin?'<button class="link" data-act="cloud-switch">Switch business</button>':''}
      <button class="link" data-act="cloud-signout">Sign out</button></div></details>`;
}

/* ---------- saving ---------- */
function sig(){ return JSON.stringify(E.state(), (k,v)=>k==='session'?undefined:v); }
function schedule(){
  if(blocked) return;
  const s = sig(); if(s===lastSig && !dirty) return;
  dirty = true; setStatus('pending');
  clearTimeout(timer); timer = setTimeout(flush, 1500);
}
async function flush(){
  clearTimeout(timer);
  if(saving){ again = true; return; }
  if(!dirty || blocked) return;
  saving = true; setStatus('saving');
  const s = sig();
  try{
    const content = await writeBook(E.state());
    const r = await call('PUT','/data?biz='+encodeURIComponent(biz.id), {sha, content, message:'Save '+biz.name});
    sha = r.sha; lastSig = s; dirty = (sig()!==s); setStatus(dirty?'pending':'saved');
  }catch(e){
    if(e.status===409){ blocked = true; setStatus('conflict'); conflict(); }
    else if(e.status===401){ blocked = true; setStatus('error'); UI.modal('Please sign in again', `<p>${esc(e.message)} Your last changes are not saved.</p>`, `<button class="btn primary" data-act="cloud-signout">Sign in again</button>`); }
    else { setStatus('error', e.message); clearTimeout(timer); timer = setTimeout(flush, e.offline?8000:5000); }
  }finally{
    saving = false;
    if(again && !blocked){ again = false; if(dirty) flush(); }
  }
}
C.flush = flush;
C.isDirty = ()=>dirty;
function conflict(){
  UI.modal('Someone else saved a moment ago', `<p>Another person saved changes to ${esc(biz.name)} after you opened it. Your last change could not be saved, so nothing of theirs was overwritten.</p><p>Reload to see the latest data, then make your change again.</p>`, `<button class="btn primary" data-act="cloud-reload">Reload the latest data</button>`);
}
UI.A['cloud-reload'] = ()=>{ UI.closeModal(); dirty=false; openBusiness(biz.id).catch(UI.err); };
function setStatus(s, detail){
  status = s;
  const map = {saved:['Saved','ok'], pending:['Unsaved changes',''], saving:['Saving…',''], error:['Not saved yet, trying again','bad'], conflict:['Not saved','bad']};
  const [t,tone] = map[s]||['',''];
  setTag(t, tone, detail);
}
function setTag(text, tone, title){
  const tag=document.querySelector('.top .tag'); if(!tag) return;
  tag.textContent = text; tag.className = 'tag'+(tone?' tag-'+tone:''); if(title) tag.title=title; else tag.removeAttribute('title');
}
window.addEventListener('beforeunload', e=>{ if(C.enabled && dirty){ flush(); e.preventDefault(); e.returnValue=''; } });
document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='hidden' && dirty) flush(); });

/* ---------- accounts screen (signed-in mode) ---------- */
const V = UI.V, A = UI.A;
const demoUsers = V.users;
const ROLES = ['Owner','Sales desk','Inventory manager','Warehouse'];
V.users = function(){
  if(!E.isLive()) return demoUsers.apply(this, arguments);
  const canManage = me.admin || me.role==='Owner';
  if(canManage && !UI.state.acctLoaded){ UI.state.acctLoaded=true; call('GET','/users?biz='+encodeURIComponent(biz.id)).then(r=>{ team=r.users; UI.rerender(); }).catch(UI.err); }
  return `<div class="page"><div class="ph"><div><h1>Users</h1><p class="sub">People who can sign in to ${esc(biz.name)}</p></div>${canManage?`<div class="ph-a"><button class="btn primary" data-act="acct-add">${UI.icon('plus')}Add user</button></div>`:''}</div>
  <div class="card"><div class="tw"><table class="t"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th>${canManage?'<th></th>':''}</tr></thead><tbody>${team.map(u=>`<tr><td><b>${esc(u.name)}</b>${u.admin?' <span class="chip">Admin</span>':''}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${u.active===false?'<span class="muted">Switched off</span>':u.mustChange?'<span class="muted">Temporary password</span>':'Active'}</td>${canManage?`<td class="r nowrap">${u.email===me.email||(u.admin&&!me.admin)?'':`<button class="btn sm" data-act="acct-edit" data-e="${esc(u.email)}">Change</button>`}</td>`:''}</tr>`).join('')||'<tr><td colspan="5" class="muted">Loading…</td></tr>'}</tbody></table></div>
  <p class="small muted">Everyone in this business sees the same data. What each role can open is shown under Roles.</p></div>
  ${me.admin?adminCard():''}</div>`;
};
function adminCard(){
  return `<div class="card"><div class="card-h"><h2>Businesses (admin)</h2></div><p class="small">You can open every business. Each one has its own Excel file in the data repository.</p>
    <ul class="small">${businesses.map(b=>`<li>${esc(b.name)} <span class="muted mono">businesses/${esc(b.id)}.xlsx</span></li>`).join('')}</ul>
    <button class="btn" data-act="cloud-switch">Switch business</button></div>`;
}
function tempPassword(){ const a='abcdefghjkmnpqrstuvwxyz23456789'; const r=crypto.getRandomValues(new Uint8Array(10)); return Array.from(r,x=>a[x%a.length]).join(''); }
A['acct-add'] = ()=>UI.modal('Add user', `<form id="af" data-submit="acct-save" class="form-grid">
  <label class="f wide">Name<input name="name" required></label>
  <label class="f wide">Email<input name="email" type="email" required></label>
  <label class="f wide">Role<select name="role">${ROLES.map(r=>`<option>${esc(r)}</option>`).join('')}</select></label>
  <label class="f wide">Temporary password<input name="password" value="${tempPassword()}" minlength="8" required><span class="hint">Send it to them yourself. They choose their own password when they first sign in.</span></label></form>`,
  `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="af">Add user</button>`);
A['acct-save'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{ await call('POST','/users',Object.assign({biz:biz.id}, d)); E.log('Added user', d.name+' · '+d.role); UI.closeModal(); UI.toast(d.name+' can now sign in','ok'); UI.state.acctLoaded=false; UI.rerender(); }
  catch(e){ busy(f,false); UI.err(e); }
};
A['acct-edit'] = el=>{
  const u=team.find(x=>x.email===el.dataset.e); if(!u) return;
  UI.modal('Change '+u.name, `<form id="ef" data-submit="acct-update" class="form-grid"><input type="hidden" name="email" value="${esc(u.email)}">
    <label class="f wide">Role<select name="role">${ROLES.map(r=>`<option ${r===u.role?'selected':''}>${esc(r)}</option>`).join('')}</select></label>
    <label class="tick wide"><input type="checkbox" name="active" ${u.active!==false?'checked':''}>Can sign in</label>
    <label class="f wide">New temporary password<input name="password" minlength="8" placeholder="Leave empty to keep their password"></label></form>`,
    `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="ef">Save</button>`);
};
A['acct-update'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  const patch={email:d.email, role:d.role, active:!!d.active}; if(d.password) patch.password=d.password;
  try{ await call('PATCH','/users',patch); E.log('Changed user', d.email+' · '+d.role+(d.active?'':' · switched off')); UI.closeModal(); UI.toast('Saved','ok'); UI.state.acctLoaded=false; UI.rerender(); }
  catch(e){ busy(f,false); UI.err(e); }
};

/* ---------- configuration: data card ---------- */
UI.liveDataCard = ()=>`<div class="card"><div class="card-h"><h2>Your data</h2></div><p class="small">Saved as an Excel file in your private GitHub data repository (<span class="mono">businesses/${esc(biz.id)}.xlsx</span>). Every save is kept in the file's history on GitHub. Photos of handwritten notes and Claude API keys are not stored there.</p>
  <div class="btn-row"><button class="btn" data-act="cloud-download">${UI.icon('download')}Download as Excel</button><button class="btn" data-act="imp-open">${UI.icon('upload')}Import from CSV</button></div></div>`;
A['cloud-download'] = async ()=>{
  const b64 = await writeBook(E.state());
  const bytes = Uint8Array.from(atob(b64), c=>c.charCodeAt(0));
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=(biz.name||'data').replace(/[^\w\- ]+/g,'')+' '+LS.dayKey(new Date())+'.xlsx'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};

/* ---------- empty start: getting started and CSV imports ---------- */
const dash = V.dashboard;
V.dashboard = function(){
  const html = dash.apply(this, arguments);
  if(!E.isLive() || E.products().length) return html;
  return html.replace('<div class="page">', `<div class="page"><div class="card start-card"><div class="card-h"><h2>Set up ${esc(biz.name)}</h2></div>
    <p class="small">Your business starts empty, with no sample data. Add your own in any order:</p>
    <ol class="small start-steps">
      <li><b>Products.</b> <button class="link" data-act="csv-import">Import a CSV</button> or <a href="#product-new">add one by one</a>.</li>
      <li><b>Customers.</b> <button class="link" data-act="imp-open" data-k="customers">Import a CSV</button> or <a href="#customer-new">add one by one</a>.</li>
      <li><b>Opening stock.</b> <button class="link" data-act="imp-open" data-k="stock">Import a CSV</button> of what you hold today.</li>
      <li><b>Your team.</b> <a href="#users">Add users</a> so they can sign in.</li>
    </ol></div>`);
};
const IMPORTS = {
  customers: {title:'Import customers', cols:'name,type,contact,phone,email,gstin,area,billing_address,credit_limit',
    example:LS.ED.id==='lab'?'Shanti Niketan School,CBSE school,Mrs Rao,9800000000,,,Ranchi,Main Road Ranchi,50000':'Hotel Sunrise,Hotel,Mr Gupta,9800000000,,,Ranchi,Main Road Ranchi,50000',
    check(r){ const [name,type]=r; const errs=[]; if(!name) errs.push('name missing'); if(type && !Object.keys(LS.CAT_DISC).includes(type)) errs.push('type must be one of '+Object.keys(LS.CAT_DISC).join(', ')); return errs; },
    apply(r){ const [name,type,contact,phone,email,gstin,area,bill,credit]=r; E.saveCustomer({name, cat:type||Object.keys(LS.CAT_DISC)[1]||'Walk-in', contact:contact||'', phone:phone||'', email:email||'', gstin:gstin||'', area:area||'', bill:bill||'', ship:'Same as billing', credit:+credit||0}, true); }},
  stock: {title:'Import opening stock', cols:'sku,quantity,note', example:'RIC-001,40,Counted on 16 Dec',
    check(r){ const [sku,q]=r; const errs=[]; if(!E.product(sku)) errs.push('unknown SKU '+sku+' (import products first)'); if(!(+q>0)) errs.push('quantity must be more than zero'); return errs; },
    apply(r){ const [sku,q,note]=r; E.receive(sku, +q, 'Opening stock', note||'Opening stock'); }}
};
function csvRows(txt){
  const rows=String(txt||'').trim().split(/\r?\n/).filter(l=>l.trim()).map(l=>{ const out=[]; let cur='',q=false; for(const ch of l){ if(ch==='"'){q=!q;continue} if(ch===','&&!q){out.push(cur.trim());cur='';continue} cur+=ch; } out.push(cur.trim()); return out; });
  if(rows.length && /^(name|sku)$/i.test(rows[0][0])) rows.shift();
  return rows;
}
A['imp-open'] = el=>{
  const k = el.dataset.k;
  if(!k){ UI.modal('Import from CSV', `<p class="small">What would you like to import?</p><div class="btn-row"><button class="btn" data-act="csv-import">Products</button><button class="btn" data-act="imp-open" data-k="customers">Customers</button><button class="btn" data-act="imp-open" data-k="stock">Opening stock</button></div>`, `<button class="btn" data-act="close-modal">Close</button>`); return; }
  const I = IMPORTS[k];
  UI.modal(I.title, `<p class="small">Columns: <code>${esc(I.cols)}</code>. Paste rows below or choose a CSV file.</p><input type="file" accept=".csv,text/csv" data-on="imp-file"><textarea id="imp-in" rows="8" placeholder="${esc(I.cols+'\n'+I.example)}"></textarea><div id="imp-out"></div>`,
    `<button class="btn" data-act="close-modal">Cancel</button><button class="btn" data-act="imp-check" data-k="${k}">Check</button><button class="btn primary" data-act="imp-go" data-k="${k}">Import</button>`);
};
UI.on['imp-file'] = el=>{ const f=el.files&&el.files[0]; if(!f) return; f.text().then(t=>{ document.getElementById('imp-in').value=t; }); };
function impCheck(k){ const I=IMPORTS[k]; return csvRows(document.getElementById('imp-in').value).map((r,i)=>({line:i+1, r, errs:I.check(r)})); }
A['imp-check'] = el=>{ const res=impCheck(el.dataset.k); document.getElementById('imp-out').innerHTML = `<p class="small">${res.filter(x=>!x.errs.length).length} ready · <span class="${res.some(x=>x.errs.length)?'bad-t':''}">${res.filter(x=>x.errs.length).length} with problems</span></p>`+res.filter(x=>x.errs.length).map(x=>`<div class="small bad-t">Line ${x.line}: ${esc(x.errs.join(', '))}</div>`).join(''); };
A['imp-go'] = el=>{ const k=el.dataset.k; const res=impCheck(k); const ok=res.filter(x=>!x.errs.length); if(!ok.length){ A['imp-check'](el); return; } ok.forEach(x=>IMPORTS[k].apply(x.r)); UI.closeModal(); UI.toast(ok.length+' imported'+(res.length>ok.length?', '+(res.length-ok.length)+' skipped':''),'ok'); UI.rerender(); };

})();
