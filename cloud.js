/* LoopShift Commerce: sign-in and the shared database (Supabase).
   Turned on by config.js (supabaseUrl + supabaseAnonKey). Without them the app is the plain demo,
   exactly as before. With them, people sign in with their email; each business's data is loaded from
   and saved to the database, and only members of that business can read or change it.
   The demo with sample data stays one click away and still lives only in the browser. */
(function(){
'use strict';
const LS = window.LS, E = LS.E, UI = LS.UI, esc = UI.esc || (s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
const C = LS.Cloud = {};
const CFG = window.LS_CONFIG || {};
const ED = LS.ED.id;
const MODE_KEY = 'loopshift-mode-'+ED, BIZ_KEY = 'loopshift-biz-'+ED;
const BASE = (document.currentScript && document.currentScript.src || '').replace(/cloud\.js(\?.*)?$/, '');
C.enabled = !!(CFG.supabaseUrl && CFG.supabaseAnonKey);

let sb = null, me = null, setup = null, businesses = [], biz = null, version = 0, team = [], last = new Map(), access = null;
let dirty = false, saving = false, again = false, timer = null, status = 'saved', blocked = false, recovering = false;

/* ---------- database calls ---------- */
function friendly(err){
  const m = String(err && err.message || err || '');
  if(/Failed to fetch|NetworkError|Load failed|network/i.test(m)){ const e=new Error('Can\'t reach the database. Check your internet connection.'); e.offline=true; return e; }
  const e = new Error(m.replace(/^conflict: /,'')); e.code = err && err.code;
  if((err && err.code)==='40001' || /^conflict/.test(m)) e.conflict = true;
  if(/JWT|jwt|not authenticated|PGRST30/.test(m) || (err && /^PGRST30/.test(err.code||''))) e.auth = true;
  return e;
}
async function rpc(name, args){
  let r; try{ r = await sb.rpc(name, args||{}); }catch(e){ throw friendly(e); }
  if(r.error) throw friendly(r.error);
  return r.data;
}
C.rpc = rpc;
function redirectTo(){ return location.origin + location.pathname; }

/* ---------- start ---------- */
/* A link with ?demo (for example …/loopshift-b2b-mvp/?demo or …/lab/?demo) opens straight into the demo with sample data, no sign-in screen. */
function demoAsked(){ try{ return new URLSearchParams(location.search).has('demo'); }catch(e){ return false; } }
function withoutDemo(){ let q=''; try{ const p=new URLSearchParams(location.search); p.delete('demo'); q=p.toString(); }catch(e){} return location.pathname+(q?'?'+q:''); }
C.start = async function(){
  if(!C.enabled){ UI.start(); return; }
  if(demoAsked() || localStorage.getItem(MODE_KEY)==='demo'){ startDemo(); return; }
  if(!window.supabase || !window.supabase.createClient){ gate(`<h1>Sign in</h1><p class="small bad-t">The sign-in code didn't load. Check your internet connection and reload the page.</p>${demoLink()}`); return; }
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {auth:{storageKey:'loopshift-auth', persistSession:true, autoRefreshToken:true, detectSessionInUrl:true, flowType:'pkce'}});
  sb.auth.onAuthStateChange((ev)=>{ if(ev==='PASSWORD_RECOVERY'){ recovering = true; setTimeout(showNewPassword, 0); } });
  gate('<p class="muted">Loading…</p>');
  try{
    const {data} = await sb.auth.getSession();
    if(recovering) return;
    if(data && data.session) await afterSignIn(data.session); else showSignIn();
  }catch(e){ showSignIn(friendly(e).message); }
};
function startDemo(){
  localStorage.setItem(MODE_KEY,'demo');
  UI.whoHtml = null; setTag(LS.ED.tag);
  UI.start();
  const who=document.getElementById('who');
  if(who && !document.getElementById('to-signin')){ const b=document.createElement('button'); b.className='btn sm'; b.id='to-signin'; b.dataset.act='cloud-to-signin'; b.textContent='Sign in'; who.after(b); }
}
UI.A['cloud-demo'] = ()=>{ closeGate(); startDemo(); };
UI.A['cloud-to-signin'] = ()=>{ localStorage.removeItem(MODE_KEY); location.replace(withoutDemo()); };

/* ---------- sign-in screens ---------- */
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
const note = (msg, good)=>msg?`<p class="small ${good?'ok-t':'bad-t'}">${esc(msg)}</p>`:'';
function busy(f,on){ f.querySelectorAll('button,input,select').forEach(x=>x.disabled=on); }

function showSignIn(msg, good){
  gate(`<h1>Sign in</h1>${note(msg, good)}
    <form data-submit="cloud-signin" class="gate-form">
      <label class="f">Email<input name="email" type="email" autocomplete="username" required></label>
      <label class="f">Password<input name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn primary wide" type="submit">Sign in</button>
    </form>
    <p class="small"><button class="link" data-act="cloud-forgot">Forgot your password?</button></p>
    <p class="small muted">New here? <button class="link" data-act="cloud-signup-open">Create an account</button> with the email your business owner added.</p>${demoLink()}`);
}
UI.A['cloud-signin'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{
    const r = await sb.auth.signInWithPassword({email:String(d.email).trim(), password:d.password});
    if(r.error){ const m = /not confirmed/i.test(r.error.message) ? 'Please confirm your email first: open the link we sent you, then sign in.' : /invalid/i.test(r.error.message) ? 'That email and password don\'t match.' : friendly(r.error).message; showSignIn(m); return; }
    await afterSignIn(r.data.session);
  }catch(e){ showSignIn(friendly(e).message); }
};
UI.A['cloud-signup-open'] = ()=>showSignUp();
function showSignUp(msg){
  gate(`<h1>Create an account</h1><p class="small">Use the email address your business owner added in LoopShift Commerce. We'll send you a link to confirm it.</p>${note(msg)}
    <form data-submit="cloud-signup" class="gate-form">
      <label class="f">Your name<input name="name" autocomplete="name" required></label>
      <label class="f">Email<input name="email" type="email" autocomplete="username" required></label>
      <label class="f">Password<input name="password" type="password" autocomplete="new-password" minlength="8" required><span class="hint">At least 8 characters</span></label>
      <button class="btn primary wide" type="submit">Create account</button>
    </form>
    <p class="gate-alt"><button class="link" data-act="cloud-back">Back to sign in</button></p>`);
}
UI.A['cloud-back'] = ()=>showSignIn();
UI.A['cloud-signup'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{
    const r = await sb.auth.signUp({email:String(d.email).trim(), password:d.password, options:{data:{name:String(d.name).trim()}, emailRedirectTo:redirectTo()}});
    if(r.error){ showSignUp(friendly(r.error).message); return; }
    if(r.data && r.data.user && Array.isArray(r.data.user.identities) && !r.data.user.identities.length){ showSignIn('An account with this email already exists. Sign in, or use "Forgot your password?".'); return; }
    if(r.data && r.data.session){ await afterSignIn(r.data.session); return; }
    showSignIn('Check your email and open the link to confirm your account. Then sign in here.', true);
  }catch(e){ showSignUp(friendly(e).message); }
};
UI.A['cloud-forgot'] = ()=>gate(`<h1>Reset your password</h1><p class="small">We'll email you a link. Open it on this device to choose a new password.</p>
  <form data-submit="cloud-forgot-send" class="gate-form"><label class="f">Email<input name="email" type="email" autocomplete="username" required></label><button class="btn primary wide" type="submit">Send the link</button></form>
  <p class="gate-alt"><button class="link" data-act="cloud-back">Back to sign in</button></p>`);
UI.A['cloud-forgot-send'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{ const r = await sb.auth.resetPasswordForEmail(String(d.email).trim(), {redirectTo:redirectTo()}); if(r.error) throw r.error; showSignIn('If there is an account for that email, a reset link is on its way.', true); }
  catch(e){ busy(f,false); UI.err(friendly(e)); }
};
function showNewPassword(msg){
  gate(`<h1>Choose a new password</h1>${note(msg)}<form data-submit="cloud-newpw" class="gate-form">
    <label class="f">New password<input name="next" type="password" autocomplete="new-password" minlength="8" required><span class="hint">At least 8 characters</span></label>
    <label class="f">New password again<input name="next2" type="password" autocomplete="new-password" minlength="8" required></label>
    <button class="btn primary wide" type="submit">Save new password</button></form>`);
}
UI.A['cloud-newpw'] = async f=>{
  const d=UI.formData(f); if(d.next!==d.next2){ showNewPassword('The two passwords are different.'); return; }
  busy(f,true);
  try{ const r = await sb.auth.updateUser({password:d.next}); if(r.error) throw r.error; recovering=false; UI.toast('Password changed','ok'); const s=await sb.auth.getSession(); await afterSignIn(s.data.session); }
  catch(e){ showNewPassword(friendly(e).message); }
};

/* ---------- after sign-in: pick a business ---------- */
async function afterSignIn(session){
  if(!session){ showSignIn(); return; }
  const u = session.user||{};
  me = {id:u.id, email:String(u.email||'').toLowerCase(), name:(u.user_metadata&&u.user_metadata.name)||String(u.email||'').split('@')[0]};
  setup = await rpc('setup_state');
  if(!setup.has_admin){ setup.can_setup ? showSetup() : gate(`<h1>Not set up yet</h1><p class="small">This LoopShift Commerce hasn't been set up by its owner yet. You're signed in as ${esc(me.email)}.</p><p class="gate-alt"><button class="link" data-act="cloud-signout">Sign out</button></p>`); return; }
  businesses = await rpc('my_businesses', {p_edition:ED});
  if(!businesses.length){ showNoBusiness(); return; }
  const remembered = localStorage.getItem(BIZ_KEY);
  const pick = businesses.find(b=>b.id===remembered) || (businesses.length===1 && !setup.is_admin ? businesses[0] : null);
  if(pick) await openBusiness(pick.id); else showPicker();
}
function showSetup(msg){
  gate(`<h1>Set up LoopShift Commerce</h1><p class="small">Welcome. Name your first ${esc(LS.ED.name.toLowerCase())} business. You'll be its owner and the admin who can add more businesses.</p>${note(msg)}
    <form data-submit="cloud-setup" class="gate-form">
      <label class="f">Business name<input name="business" required maxlength="120" placeholder="${esc(ED==='lab'?'For example: Sharma Scientific':'For example: Sharma Traders')}"></label>
      <label class="f">Your name<input name="name" autocomplete="name" required value="${esc(me.name)}"></label>
      <button class="btn primary wide" type="submit">Create the business</button>
    </form><p class="gate-alt"><button class="link" data-act="cloud-signout">Sign out</button></p>`);
}
UI.A['cloud-setup'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{ const id = await rpc('create_business', {p_name:d.business, p_edition:ED, p_my_name:d.name}); localStorage.setItem(BIZ_KEY, id); const s=await sb.auth.getSession(); await afterSignIn(s.data.session); }
  catch(e){ showSetup(e.message); }
};
function showPicker(msg){
  gate(`<h1>Open a business</h1>${note(msg)}<div class="gate-list">${businesses.map(b=>`<button class="btn wide" data-act="cloud-open" data-id="${esc(b.id)}">${esc(b.name)}</button>`).join('')||'<p class="small muted">No '+esc(LS.ED.name.toLowerCase())+' businesses yet.</p>'}</div>
    ${setup&&setup.is_admin?`<form data-submit="cloud-new-biz" class="gate-form"><label class="f">Add a ${esc(LS.ED.name.toLowerCase())} business<input name="name" required maxlength="120" placeholder="Business name"></label><button class="btn" type="submit">Add business</button></form>`:''}
    <p class="gate-alt"><button class="link" data-act="cloud-signout">Sign out</button></p>`);
}
function showNoBusiness(){
  if(setup.is_admin){ showPicker(); return; }
  showJoin();
}
function showJoin(msg){
  gate(`<h1>Join your business</h1><p class="small">You're signed in as <b>${esc(me.email)}</b>. Enter the join code your business owner gave you.</p>${note(msg)}
    <form data-submit="cloud-join" class="gate-form"><label class="f">Join code<input name="code" autocomplete="off" required maxlength="20" placeholder="For example: 7F3A9C21"></label><button class="btn primary wide" type="submit">Join</button></form>
    <p class="small muted">No code? Ask the owner to add ${esc(me.email)} on their Users page. If your business uses the other edition of LoopShift Commerce, open the address the owner sent you.</p>
    <p class="gate-alt"><button class="link" data-act="cloud-signout">Sign out</button></p>`);
}
UI.A['cloud-join'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{ await rpc('claim_invite', {p_code:d.code}); const s=await sb.auth.getSession(); await afterSignIn(s.data.session); if(!businesses.length) showJoin('You joined, but that business uses the other edition of LoopShift Commerce. Open the address the owner sent you.'); }
  catch(e){ showJoin(e.message); }
};
UI.A['cloud-retry'] = async ()=>{ const s=await sb.auth.getSession(); afterSignIn(s.data.session).catch(e=>UI.err(e)); };
UI.A['cloud-open'] = el=>openBusiness(el.dataset.id).catch(e=>showPicker(e.message));
UI.A['cloud-new-biz'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{ await rpc('create_business', {p_name:d.name, p_edition:ED, p_my_name:me.name}); businesses = await rpc('my_businesses', {p_edition:ED}); showPicker(); UI.toast('Business added','ok'); }
  catch(e){ busy(f,false); UI.err(e); }
};
UI.A['cloud-pw-open'] = ()=>UI.modal('Change password', `<form data-submit="cloud-pw" class="form-grid" id="pwf">
      <label class="f wide">New password<input name="next" type="password" autocomplete="new-password" minlength="8" required><span class="hint">At least 8 characters</span></label>
      <label class="f wide">New password again<input name="next2" type="password" autocomplete="new-password" minlength="8" required></label></form>`,
  `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="pwf">Save new password</button>`);
UI.A['cloud-pw'] = async f=>{
  const d=UI.formData(f); if(d.next!==d.next2){ UI.toast('The two new passwords are different','bad'); return; }
  busy(f,true);
  try{ const r = await sb.auth.updateUser({password:d.next}); if(r.error) throw r.error; UI.closeModal(); UI.toast('Password changed','ok'); }
  catch(e){ busy(f,false); UI.err(friendly(e)); }
};
UI.A['cloud-signout'] = async ()=>{
  if(dirty && !confirm('Some changes are not saved yet. Sign out anyway?')) return;
  dirty=false; localStorage.removeItem(BIZ_KEY);
  try{ await sb.auth.signOut(); }catch(e){}
  location.hash=''; location.reload();
};
UI.A['cloud-switch'] = async ()=>{
  if(dirty){ UI.toast('Wait until your changes are saved','bad'); return; }
  localStorage.removeItem(BIZ_KEY); UI.closeModal();
  try{ businesses = await rpc('my_businesses', {p_edition:ED}); }catch(e){}
  showPicker();
};

/* ---------- open a business ---------- */
async function loadAll(id){
  for(let attempt=0; attempt<3; attempt++){
    let rows = [], v = null, name = '', changed = false;
    for(let off=0;; off+=5000){
      const p = await rpc('load_records', {p_biz:id, p_offset:off, p_limit:5000});
      if(v===null){ v = p.version; name = p.name; } else if(p.version!==v){ changed = true; break; }
      rows = rows.concat(p.rows);
      if(p.rows.length<5000) break;
    }
    if(!changed) return {rows, version:v, name};
  }
  throw new Error('The data kept changing while it loaded. Please try again.');
}
async function openBusiness(id){
  gate('<p class="muted">Opening your data…</p>');
  const found = businesses.find(b=>b.id===id);
  const d = await loadAll(id);
  biz = {id, name:d.name, role:(found&&found.role)||'Owner'}; version = d.version;
  localStorage.setItem(BIZ_KEY, id);
  // what this person may do comes from the database, which also checks every save against it
  access = await rpc('my_access', {p_biz:id}); if(!access) throw new Error('You are not a member of this business');
  biz.role = access.role;
  try{ team = await rpc('list_members', {p_biz:id}); }catch(e){ team = [{email:me.email, name:me.name, role:biz.role, active:true}]; }
  const mine = team.find(u=>u.email===me.email); if(mine && mine.name) me.name = mine.name;
  const empty = !d.rows.length;
  const state = empty ? E.liveBlank({company:biz.name}) : LS.Records.toState(d.rows);
  startLive(state, empty);
}
function sessionFor(){ return {user:me.email, role:biz.role, perms:(access&&access.perms)||[], users:team.filter(u=>u.active!==false).map(u=>{ const x={id:u.email, name:u.name||u.email, role:u.role}; if(Array.isArray(u.perms)) x.perms=u.perms; return x; })}; }
function startLive(state, isNew){
  E.loadLive(state, sessionFor());
  if(!E.users().some(u=>u.id===me.email)) E.users().push({id:me.email, name:me.name, role:biz.role});
  last = isNew ? new Map() : LS.Records.snapshot(LS.Records.fromState(E.state()));
  dirty = false; blocked = false;
  E.onSave = schedule;
  closeGate();
  UI.whoHtml = whoHtml;
  if(isNew) location.hash = 'dashboard';
  UI.state = UI.state||{};
  UI.start(true);
  setStatus('saved');
  if(isNew){ E.log('Started the business', biz.name); schedule(); }
}
C.biz = ()=>biz; C.me = ()=>me;

function whoHtml(){
  const role = E.session().role;
  return `<span class="who-biz" title="${esc(biz?biz.name:'')}">${esc(biz?biz.name:'')}</span><span class="who-n">${esc(me?me.name:'')} · ${esc(role)}</span>
    <details class="who-menu"><summary class="btn sm" aria-label="Account">${UI.icon('users')}</summary><div class="who-pop">
      <button class="link" data-act="cloud-pw-open">Change password</button>
      ${businesses.length>1||(setup&&setup.is_admin)?'<button class="link" data-act="cloud-switch">Switch business</button>':''}
      <button class="link" data-act="cloud-signout">Sign out</button></div></details>`;
}

/* ---------- saving: only what changed, never over someone else's newer save ---------- */
function schedule(){
  if(blocked) return;
  dirty = true; setStatus('pending');
  clearTimeout(timer); timer = setTimeout(flush, 1500);
}
const KEYSEP = '\u0000';
async function flush(){
  clearTimeout(timer);
  if(saving){ again = true; return; }
  if(!dirty || blocked) return;
  saving = true; setStatus('saving');
  try{
    const ch = LS.Records.diff(last, LS.Records.fromState(E.state()));
    if(!E.isOwner()){ const kept=ch.deletes.filter(d=>d[0]!=='audit'); ch.deletes.filter(d=>d[0]==='audit').forEach(d=>last.delete(d[0]+KEYSEP+d[1])); ch.deletes=kept; }
    const batches = []; for(let i=0;i<ch.upserts.length;i+=3000) batches.push(ch.upserts.slice(i,i+3000));
    if(!batches.length && ch.deletes.length) batches.push([]);
    dirty = false;
    for(let i=0;i<batches.length;i++){
      const dels = i===0 ? ch.deletes : [];
      version = await rpc('save_changes', {p_biz:biz.id, p_base:version, p_rows:batches[i], p_deletes:dels});
      batches[i].forEach(r=>last.set(r[0]+KEYSEP+r[1], JSON.stringify(r[2])));
      dels.forEach(k=>last.delete(k[0]+KEYSEP+k[1]));
    }
    setStatus(dirty?'pending':'saved');
  }catch(e){
    dirty = true;
    if(e.conflict){ blocked = true; setStatus('conflict'); conflict(); }
    else if(e.auth){ blocked = true; setStatus('error'); UI.modal('Please sign in again', `<p>Your sign-in has run out. Your last changes are not saved.</p>`, `<button class="btn primary" data-act="cloud-signout">Sign in again</button>`); }
    else if(/not a member/i.test(e.message)){ blocked = true; setStatus('error'); UI.modal('You no longer have access', `<p>The owner of ${esc(biz.name)} has switched off your access, so your last changes were not saved.</p>`, `<button class="btn primary" data-act="cloud-signout">Sign out</button>`); }
    else if(e.code==='42501'){ blocked = true; setStatus('conflict'); UI.modal('That change was not saved', `<p>${esc(e.message)}</p><p>The owner may have changed what you can do. Reload to see the latest data and your current permissions.</p>`, `<button class="btn primary" data-act="cloud-reload">Reload the latest data</button>`); }
    else { setStatus('error', e.message); clearTimeout(timer); timer = setTimeout(flush, e.offline?8000:5000); }
  }finally{
    saving = false;
    if(again && !blocked){ again = false; if(dirty) flush(); }
  }
}
C.flush = flush;
C.isDirty = ()=>dirty || saving;
function conflict(){
  UI.modal('Someone else saved a moment ago', `<p>Another person saved changes to ${esc(biz.name)} after you opened it. Your last change could not be saved, so nothing of theirs was overwritten.</p><p>Reload to see the latest data, then make your change again.</p>`, `<button class="btn primary" data-act="cloud-reload">Reload the latest data</button>`);
}
UI.A['cloud-reload'] = ()=>{ UI.closeModal(); dirty=false; openBusiness(biz.id).catch(e=>UI.err(e)); };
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

/* ---------- team screen (signed-in mode) ---------- */
const V = UI.V, A = UI.A;
const demoUsers = V.users;
async function reloadTeam(){ team = await rpc('list_members', {p_biz:biz.id}); E.state().users = sessionFor().users; UI.rerender(); }
async function reloadAccess(){ access = await rpc('my_access', {p_biz:biz.id}); if(access){ biz.role=access.role; E.setSession({role:access.role, perms:access.perms}); } UI.rerender(); }
C.reloadAccess = reloadAccess;
V.users = function(){
  if(!E.isLive()) return demoUsers.apply(this, arguments);
  const canManage = E.isOwner();
  return `<div class="page"><div class="ph"><div><h1>Users</h1><p class="sub">People who can open ${esc(biz.name)}</p></div>${canManage?`<div class="ph-a"><button class="btn primary" data-act="acct-add">${UI.icon('plus')}Add user</button></div>`:''}</div>
  <div class="card"><div class="tw"><table class="t"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Permissions</th><th>Status</th>${canManage?'<th></th>':''}</tr></thead><tbody>${team.map(u=>`<tr><td><b>${esc(u.name||'')}</b>${u.admin?' <span class="chip">Admin</span>':''}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td class="small">${esc(UI.permSummary({role:u.role, perms:u.perms}))}</td><td>${u.active===false?'<span class="muted">Switched off</span>':u.joined?'Can open':'<span class="muted">Waiting to join</span>'}</td>${canManage?`<td class="r nowrap">${u.email===me.email?'':`<button class="btn sm" data-act="acct-edit" data-e="${esc(u.email)}">Change</button>`}</td>`:''}</tr>`).join('')}</tbody></table></div>
  <p class="small muted">Everyone here sees the same data. Someone you add creates their own account with the same email, then enters the join code you send them. The owner can do everything. What every other role can do is set under <a href="#roles">Roles</a>, and you can give one person their own list.</p></div>
  ${setup&&setup.is_admin?adminCard():''}</div>`;
};
function adminCard(){
  return `<div class="card"><div class="card-h"><h2>Businesses (admin)</h2></div><p class="small">As the admin you can open every business and add new ones. Each business's data is kept apart from the others.</p>
    <ul class="small">${businesses.map(b=>`<li>${esc(b.name)}</li>`).join('')}</ul>
    <button class="btn" data-act="cloud-switch">Switch or add a business</button></div>`;
}
A['acct-add'] = ()=>UI.modal('Add user', `<form id="af" data-submit="acct-save" class="form-grid">
  <label class="f wide">Name<input name="name" required></label>
  <label class="f wide">Email<input name="email" type="email" required></label>
  ${UI.userPermFields('Sales desk', null)}</form>
  <p class="small muted">Next you'll get a join code to send them with this page's address. They create an account with this email, then enter the code.</p>`,
  `<button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="af">Add user</button>`);
A['acct-save'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{ const code = await rpc('set_member', {p_biz:biz.id, p_email:d.email, p_name:d.name, p_role:d.role, p_active:true, p_new_code:false, p_perms:UI.permsChosen(f)}); E.log('Added user', d.name+' · '+d.role); await reloadTeam(); showCode(d.name, d.email, code); }
  catch(e){ busy(f,false); UI.err(e); }
};
function showCode(name, email, code){
  if(!code){ UI.closeModal(); UI.toast('Saved','ok'); return; }
  const addr = location.origin + location.pathname;
  UI.modal('Join code for '+name, `<p class="small">Send ${esc(name)} these three things. The code works once, for 7 days, and only for an account with this email.</p>
    <div class="code-box"><div><span class="muted small">Address</span><br><b class="mono">${esc(addr)}</b></div><div><span class="muted small">Email</span><br><b>${esc(email)}</b></div><div><span class="muted small">Join code</span><br><b class="mono code-big">${esc(code)}</b></div></div>
    <p class="small muted">They open the address, choose "Create an account", then enter the code. This code is shown only now. You can make a new one later from the Users page.</p>`,
    `<button class="btn primary" data-act="close-modal">Done</button>`);
}
A['acct-edit'] = el=>{
  const u=team.find(x=>x.email===el.dataset.e); if(!u) return;
  UI.modal('Change '+(u.name||u.email), `<form id="ef" data-submit="acct-update" class="form-grid"><input type="hidden" name="email" value="${esc(u.email)}">
    ${UI.userPermFields(u.role, Array.isArray(u.perms)?u.perms:null)}
    <label class="tick wide"><input type="checkbox" name="active" ${u.active!==false?'checked':''}>Can open this business</label>
    ${u.joined?'':`<label class="tick wide"><input type="checkbox" name="newcode">Make a new join code (they haven't joined yet)</label>`}</form>`,
    `<button class="btn danger-ghost" data-act="acct-remove" data-e="${esc(u.email)}">Remove</button><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" type="submit" form="ef">Save</button>`);
};
A['acct-update'] = async f=>{
  const d=UI.formData(f); busy(f,true);
  try{ const code = await rpc('set_member', {p_biz:biz.id, p_email:d.email, p_name:'', p_role:d.role, p_active:!!d.active, p_new_code:!!d.newcode, p_perms:UI.permsChosen(f)}); E.log('Changed user', d.email+' · '+d.role+(d.active?'':' · switched off')); await reloadTeam(); const u=team.find(x=>x.email===d.email)||{}; showCode(u.name||d.email, d.email, code); }
  catch(e){ busy(f,false); UI.err(e); }
};
A['acct-remove'] = async el=>{
  if(!confirm('Remove '+el.dataset.e+' from '+biz.name+'? They will no longer be able to open it.')) return;
  try{ await rpc('remove_member', {p_biz:biz.id, p_email:el.dataset.e}); E.log('Removed user', el.dataset.e); UI.closeModal(); UI.toast('Removed','ok'); await reloadTeam(); }
  catch(e){ UI.err(e); }
};

/* ---------- Excel: download a copy, or start a business from a LoopShift Excel file ---------- */
let excelLoading = null;
function needExcel(){
  if(window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return excelLoading = excelLoading || new Promise((res, rej)=>{ const s=document.createElement('script'); s.src=BASE+'vendor/exceljs.min.js'; s.onload=()=>res(window.ExcelJS); s.onerror=()=>{ excelLoading=null; rej(new Error('Couldn\'t load the Excel tool. Check your internet connection.')); }; document.head.appendChild(s); });
}
C.needExcel = needExcel;
UI.liveDataCard = ()=>`<div class="card"><div class="card-h"><h2>Your data</h2></div><p class="small">Saved in your LoopShift Commerce database. Only people on the Users page can open it. Photos of handwritten notes and Claude API keys are not stored there.</p>
  <div class="btn-row"><button class="btn" data-act="cloud-download">${UI.icon('download')}Download as Excel</button><button class="btn" data-act="imp-open">${UI.icon('upload')}Import from CSV</button></div></div>`;
A['cloud-download'] = async ()=>{
  try{
    const X = await needExcel();
    const wb = LS.Book.toWorkbook(X, E.state(), {business:biz.name, bizId:biz.id, by:me.name, team});
    const buf = await wb.xlsx.writeBuffer();
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download=(biz.name||'data').replace(/[^\w\- ]+/g,'')+' '+LS.dayKey(new Date())+'.xlsx'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }catch(e){ UI.err(e); }
};
A['cloud-xlsx-open'] = ()=>UI.modal('Start from an Excel file', `<p class="small">Choose an Excel file that was downloaded from LoopShift Commerce (Configuration > Download as Excel). Everything in it is loaded into ${esc(biz.name)}.</p><input type="file" accept=".xlsx" data-on="cloud-xlsx-file"><div id="xlsx-out"></div>`, `<button class="btn" data-act="close-modal">Cancel</button>`);
UI.on['cloud-xlsx-file'] = async el=>{
  const f=el.files&&el.files[0]; if(!f) return;
  const out=document.getElementById('xlsx-out'); out.innerHTML='<p class="small muted">Reading…</p>';
  try{
    if(E.products().length) throw new Error('This business already has products. An Excel file can only be loaded into an empty business.');
    const X = await needExcel(); const wb = new X.Workbook(); await wb.xlsx.load(await f.arrayBuffer());
    if(!wb.getWorksheet('Products')) throw new Error('This doesn\'t look like a LoopShift Commerce Excel file: it has no Products sheet.');
    const st = LS.Book.fromWorkbook(wb); st.cfg = Object.assign({}, st.cfg, {company:biz.name});
    E.loadLive(st, sessionFor());
    UI.closeModal(); UI.toast('Loaded '+E.products().length+' products, '+E.customers().length+' customers and '+E.orders().length+' orders','ok');
    E.log('Loaded an Excel file', f.name); schedule(); UI.rerender();
  }catch(e){ out.innerHTML = `<p class="small bad-t">${esc(e.message)}</p>`; }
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
      <li><b>Moving from Excel?</b> <button class="link" data-act="cloud-xlsx-open">Load a LoopShift Excel file</button> instead.</li>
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
