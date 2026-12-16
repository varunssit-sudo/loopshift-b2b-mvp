/* LoopShift Commerce sign-in and data service (Cloudflare Worker, free plan).

   It sits between the web app (GitHub Pages) and a PRIVATE GitHub repository that holds the data:
     access/users.json            accounts (passwords stored only as salted PBKDF2 hashes) and businesses
     businesses/<id>.xlsx         one Excel workbook per business
   The GitHub token never leaves this service. Every save is a commit, so GitHub keeps the full history.
   Two people saving at once can't overwrite each other: a save names the version it started from and
   is refused (409) if someone else saved in between.

   Settings (Cloudflare dashboard > the worker > Settings > Variables and secrets):
     GITHUB_TOKEN    secret  fine-grained token with Contents: read and write on the data repository only
     GITHUB_REPO     text    owner/name of the data repository, for example varunssit-sudo/loopshift-commerce-data
     SESSION_SECRET  secret  any long random text; signs sign-in sessions
     SETUP_CODE      secret  a one-time code you choose; needed once to create the first admin account
     ALLOWED_ORIGIN  text    where the app runs, for example https://varunssit-sudo.github.io (comma separate several)
     GITHUB_BRANCH   text    optional, defaults to the repository's default branch
*/
const USERS_PATH = 'access/users.json';
const ROLES = ['Owner', 'Sales desk', 'Inventory manager', 'Warehouse'];
const EDITIONS = ['grocery', 'lab'];
const SESSION_HOURS = 12;
const PBKDF2_ITER = 100000; // the most Workers allow
const enc = new TextEncoder();

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : (allowed[0] || ''),
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (origin && !allowed.includes(origin)) throw httpError(403, 'This web address is not allowed to use the service');
      for (const k of ['GITHUB_TOKEN', 'GITHUB_REPO', 'SESSION_SECRET', 'SETUP_CODE']) if (!env[k]) throw httpError(500, 'The service is missing its ' + k + ' setting');
      const res = await route(req, env, new URL(req.url));
      return json(res.body, res.status || 200, cors);
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e && e.stack || e);
      return json({ error: e.status ? e.message : 'Something went wrong on the server', code: e.code || undefined }, status, cors);
    }
  }
};

async function route(req, env, url) {
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const m = req.method;
  const gh = github(env);

  if (p === '/' || p === '/status') {
    const db = await loadUsers(gh);
    return { body: { ok: true, ready: !!db } };
  }

  if (p === '/setup' && m === 'POST') {
    const b = await body(req);
    if (!safeEqual(String(b.code || ''), String(env.SETUP_CODE))) { await slow(); throw httpError(403, 'That setup code is not right'); }
    if (await loadUsers(gh)) throw httpError(409, 'Setup is already done. Sign in instead.');
    const email = cleanEmail(b.email); checkPassword(b.password);
    const edition = EDITIONS.includes(b.edition) ? b.edition : 'grocery';
    const biz = { id: bizId(b.business || 'My business'), name: cleanText(b.business || 'My business', 80), edition, created: Date.now() };
    const user = { email, name: cleanText(b.name || email, 80), biz: biz.id, role: 'Owner', admin: true, active: true, created: Date.now(), hash: await hashPassword(b.password) };
    const db = { version: 1, businesses: [biz], users: [user] };
    await gh.put(USERS_PATH, b64encode(enc.encode(JSON.stringify(db, null, 2))), null, 'Set up LoopShift Commerce access');
    usersCache = null;
    return { body: await session(env, db, user) };
  }

  if (p === '/login' && m === 'POST') {
    const b = await body(req);
    const email = String(b.email || '').trim().toLowerCase();
    const key = email + '|' + (req.headers.get('CF-Connecting-IP') || '');
    if (tooMany(key)) throw httpError(429, 'Too many tries. Wait 15 minutes and try again.');
    const db = await loadUsers(gh, true);
    const user = db && db.users.find(u => u.email === email);
    const ok = user && user.active !== false && await checkHash(String(b.password || ''), user.hash);
    if (!ok) { failed(key); await slow(); throw httpError(401, 'Email or password is not right'); }
    cleared(key);
    return { body: await session(env, db, user) };
  }

  // everything below needs a signed-in user
  const { db, user } = await authed(req, env, gh);

  if (p === '/me' && m === 'GET') return { body: profile(db, user) };

  if (p === '/password' && m === 'POST') {
    const b = await body(req);
    if (!await checkHash(String(b.current || ''), user.hash)) { await slow(); throw httpError(401, 'Your current password is not right'); }
    checkPassword(b.next);
    const hash = await hashPassword(b.next);
    await updateUsers(gh, d => { const u = d.users.find(x => x.email === user.email); u.hash = hash; u.mustChange = false; }, 'Password changed for ' + user.email);
    return { body: { ok: true } };
  }

  if (p === '/data') {
    const biz = canOpen(db, user, url.searchParams.get('biz'));
    const path = 'businesses/' + biz.id + '.xlsx';
    if (m === 'GET') {
      const f = await gh.get(path);
      return { body: { biz, sha: f ? f.sha : null, content: f ? f.content : null } };
    }
    if (m === 'PUT') {
      const b = await body(req, 60 * 1024 * 1024);
      if (typeof b.content !== 'string' || !b.content) throw httpError(400, 'Nothing to save');
      const msg = cleanText(b.message || 'Save', 120) + ' (' + user.name + ')';
      const sha = await gh.put(path, b.content, b.sha || null, msg);
      return { body: { sha } };
    }
  }

  if (p === '/users') {
    if (m === 'GET') {
      const biz = canManage(db, user, url.searchParams.get('biz'));
      return { body: { users: db.users.filter(u => u.biz === biz.id).map(publicUser) } };
    }
    if (m === 'POST') {
      const b = await body(req);
      const biz = canManage(db, user, b.biz);
      const email = cleanEmail(b.email); checkPassword(b.password);
      const role = ROLES.includes(b.role) ? b.role : null; if (!role) throw httpError(400, 'Pick a role');
      const hash = await hashPassword(b.password);
      let made;
      await updateUsers(gh, d => {
        if (d.users.some(u => u.email === email)) throw httpError(409, 'That email already has an account');
        made = { email, name: cleanText(b.name || email, 80), biz: biz.id, role, admin: false, active: true, mustChange: true, created: Date.now(), by: user.email, hash };
        d.users.push(made);
      }, 'Added ' + email + ' to ' + biz.name);
      return { body: { user: publicUser(made) } };
    }
    if (m === 'PATCH') {
      const b = await body(req);
      const email = String(b.email || '').trim().toLowerCase();
      const target = db.users.find(u => u.email === email); if (!target) throw httpError(404, 'No account with that email');
      canManage(db, user, target.biz);
      if (target.admin && !user.admin) throw httpError(403, 'Only an admin can change an admin account');
      if (email === user.email && (b.active === false || (b.role && b.role !== 'Owner'))) throw httpError(400, 'You can\'t switch off or downgrade your own account');
      const patch = {};
      if (b.name != null) patch.name = cleanText(b.name, 80);
      if (b.role != null) { if (!ROLES.includes(b.role)) throw httpError(400, 'Pick a role'); patch.role = b.role; }
      if (b.active != null) patch.active = !!b.active;
      if (b.password != null) { checkPassword(b.password); patch.hash = await hashPassword(b.password); patch.mustChange = true; }
      await updateUsers(gh, d => { Object.assign(d.users.find(u => u.email === email), patch); }, 'Changed account ' + email);
      return { body: { ok: true } };
    }
  }

  if (p === '/businesses') {
    if (!user.admin) throw httpError(403, 'Only an admin can do that');
    if (m === 'GET') return { body: { businesses: db.businesses } };
    if (m === 'POST') {
      const b = await body(req);
      const edition = EDITIONS.includes(b.edition) ? b.edition : 'grocery';
      const biz = { id: bizId(b.name || 'Business'), name: cleanText(b.name || 'Business', 80), edition, created: Date.now(), by: user.email };
      await updateUsers(gh, d => { d.businesses.push(biz); }, 'Added business ' + biz.name);
      return { body: { biz } };
    }
  }

  throw httpError(404, 'Not found');
}

/* ---------- accounts and sessions ---------- */
function publicUser(u) { return { email: u.email, name: u.name, role: u.role, biz: u.biz, admin: !!u.admin, active: u.active !== false, mustChange: !!u.mustChange, created: u.created }; }
function profile(db, user) {
  const list = user.admin ? db.businesses : db.businesses.filter(b => b.id === user.biz);
  return { user: publicUser(user), businesses: list };
}
async function session(env, db, user) {
  const payload = { e: user.email, exp: Date.now() + SESSION_HOURS * 3600e3 };
  const p64 = b64url(enc.encode(JSON.stringify(payload)));
  const sig = b64url(await hmac(env.SESSION_SECRET, p64));
  return Object.assign({ token: p64 + '.' + sig }, profile(db, user));
}
async function authed(req, env, gh) {
  const h = req.headers.get('Authorization') || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [p64, sig] = t.split('.');
  if (!p64 || !sig) throw httpError(401, 'Please sign in', 'signin');
  const good = b64url(await hmac(env.SESSION_SECRET, p64));
  if (!safeEqual(sig, good)) throw httpError(401, 'Please sign in again', 'signin');
  let payload; try { payload = JSON.parse(new TextDecoder().decode(b64decode(p64.replace(/-/g, '+').replace(/_/g, '/')))); } catch (e) { throw httpError(401, 'Please sign in again', 'signin'); }
  if (!payload.exp || payload.exp < Date.now()) throw httpError(401, 'Your session ended. Please sign in again.', 'signin');
  const db = await loadUsers(gh);
  const user = db && db.users.find(u => u.email === payload.e);
  if (!user || user.active === false) throw httpError(401, 'This account is switched off', 'signin');
  return { db, user };
}
function canOpen(db, user, id) {
  const biz = db.businesses.find(b => b.id === (id || user.biz));
  if (!biz) throw httpError(404, 'No such business');
  if (!user.admin && biz.id !== user.biz) throw httpError(403, 'You don\'t have access to that business');
  return biz;
}
function canManage(db, user, id) {
  const biz = canOpen(db, user, id);
  if (!user.admin && user.role !== 'Owner') throw httpError(403, 'Only the owner can manage accounts');
  return biz;
}

let usersCache = null; // {at, db, sha} per worker instance, kept briefly so each click isn't a GitHub read
async function loadUsers(gh, fresh) {
  if (!fresh && usersCache && Date.now() - usersCache.at < 15000) return usersCache.db;
  const f = await gh.get(USERS_PATH);
  if (!f) { usersCache = null; return null; }
  const db = JSON.parse(new TextDecoder().decode(b64decode(f.content)));
  usersCache = { at: Date.now(), db, sha: f.sha };
  return db;
}
async function updateUsers(gh, change, message) {
  for (let i = 0; i < 4; i++) {
    const f = await gh.get(USERS_PATH);
    if (!f) throw httpError(409, 'Setup is not done yet');
    const db = JSON.parse(new TextDecoder().decode(b64decode(f.content)));
    change(db);
    try {
      const sha = await gh.put(USERS_PATH, b64encode(enc.encode(JSON.stringify(db, null, 2))), f.sha, message);
      usersCache = { at: Date.now(), db, sha };
      return db;
    } catch (e) { if (e.code !== 'conflict') throw e; }
  }
  throw httpError(503, 'The account list is busy. Try again.');
}

/* ---------- GitHub contents API ---------- */
function github(env) {
  const base = 'https://api.github.com/repos/' + env.GITHUB_REPO;
  const headers = { 'Authorization': 'Bearer ' + env.GITHUB_TOKEN, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'loopshift-commerce-worker' };
  const ref = env.GITHUB_BRANCH ? '?ref=' + encodeURIComponent(env.GITHUB_BRANCH) : '';
  async function call(method, path, payload) {
    const r = await fetch(base + path, { method, headers: payload ? Object.assign({ 'Content-Type': 'application/json' }, headers) : headers, body: payload ? JSON.stringify(payload) : undefined });
    if (r.status === 404) return null;
    if (r.status === 409 || (r.status === 422 && method === 'PUT')) throw httpError(409, 'Someone else saved changes a moment ago', 'conflict');
    if (r.status === 401 || r.status === 403) { const t = await r.text(); console.error('GitHub refused', r.status, t.slice(0, 300)); throw httpError(502, 'GitHub refused the request. Check the token and repository settings.'); }
    if (!r.ok) { const t = await r.text(); console.error('GitHub error', r.status, t.slice(0, 300)); throw httpError(502, 'GitHub is not answering right now. Try again.'); }
    return r.json();
  }
  return {
    async get(path) {
      const f = await call('GET', '/contents/' + path + ref);
      if (!f) return null;
      let content = (f.content || '').replace(/\n/g, '');
      if (!content && f.sha) { const blob = await call('GET', '/git/blobs/' + f.sha); content = (blob.content || '').replace(/\n/g, ''); } // files over 1 MB
      return { sha: f.sha, content };
    },
    async put(path, content, sha, message) {
      const payload = { message, content };
      if (sha) payload.sha = sha;
      if (env.GITHUB_BRANCH) payload.branch = env.GITHUB_BRANCH;
      const r = await call('PUT', '/contents/' + path, payload);
      if (!r) throw httpError(502, 'The data repository was not found. Check GITHUB_REPO.');
      return r.content.sha;
    }
  };
}

/* ---------- passwords ---------- */
async function hashPassword(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await pbkdf2(pw, salt, PBKDF2_ITER);
  return 'pbkdf2$' + PBKDF2_ITER + '$' + b64encode(salt) + '$' + b64encode(new Uint8Array(bits));
}
async function checkHash(pw, stored) {
  if (!stored) return false;
  const [kind, iter, s, h] = stored.split('$'); if (kind !== 'pbkdf2') return false;
  const bits = await pbkdf2(pw, b64decode(s), +iter);
  return safeEqual(b64encode(new Uint8Array(bits)), h);
}
async function pbkdf2(pw, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
}
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
function checkPassword(pw) { if (typeof pw !== 'string' || pw.length < 8) throw httpError(400, 'Use a password of at least 8 characters'); if (pw.length > 200) throw httpError(400, 'That password is too long'); }

/* sign-in attempt limits (per worker instance; enough to slow guessing) */
const attempts = new Map();
function tooMany(k) { const a = attempts.get(k); return a && a.n >= 8 && Date.now() - a.at < 15 * 60e3; }
function failed(k) { const a = attempts.get(k) || { n: 0, at: Date.now() }; if (Date.now() - a.at > 15 * 60e3) { a.n = 0; } a.n++; a.at = Date.now(); attempts.set(k, a); if (attempts.size > 5000) attempts.clear(); }
function cleared(k) { attempts.delete(k); }
const slow = () => new Promise(r => setTimeout(r, 400));

/* ---------- helpers ---------- */
function httpError(status, message, code) { const e = new Error(message); e.status = status; if (code) e.code = code; return e; }
function json(obj, status, headers) { return new Response(JSON.stringify(obj), { status, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers) }); }
async function body(req, limit) {
  const t = await req.text();
  if (t.length > (limit || 64 * 1024)) throw httpError(413, 'That is too large to send');
  try { return t ? JSON.parse(t) : {}; } catch (e) { throw httpError(400, 'Could not read the request'); }
}
function cleanEmail(e) { e = String(e || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) throw httpError(400, 'Enter a valid email address'); return e; }
function cleanText(s, n) { return String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); }
function bizId(name) { const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'business'; return slug + '-' + Math.random().toString(36).slice(2, 6); }
function safeEqual(a, b) { a = String(a); b = String(b); let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; }
function b64encode(bytes) { let s = ''; const ch = 0x8000; for (let i = 0; i < bytes.length; i += ch) s += String.fromCharCode.apply(null, bytes.subarray(i, i + ch)); return btoa(s); }
function b64decode(s) { const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
function b64url(bytes) { return b64encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
