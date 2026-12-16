#!/usr/bin/env node
/* LoopShift Tally Connector
   Runs on the computer where TallyPrime is open. It lets the LoopShift Commerce web app read customers,
   stock items and sales vouchers from Tally, and send orders to Tally as vouchers.

   Why it is needed: TallyPrime answers only plain http on this computer (usually port 9000) and does not
   let web pages call it. The connector sits in between. It answers only a fixed list of requests, asks for
   a secret key on every call, accepts calls only from the LoopShift web address, and builds the Tally XML
   itself, so a caller can never send Tally anything else.

   Needs Node.js 18 or newer (free, from nodejs.org). No other installs.
   Start:  node loopshift-tally-connector.js            (same computer only: http://127.0.0.1:9100)
           node loopshift-tally-connector.js --tunnel   (also opens a secure https address with cloudflared)
   First start writes connector-config.json next to this file, with a new random key. */
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const VERSION = '1.0.0';
const DIR = process.env.LOOPSHIFT_CONNECTOR_DIR || __dirname;
const CONFIG_FILE = path.join(DIR, 'connector-config.json');
const JOURNAL_FILE = path.join(DIR, 'sent-vouchers.json');
const LOG_FILE = path.join(DIR, 'connector-log.txt');
const MAX_BODY = 256 * 1024;
const TALLY_TIMEOUT = 60000;

/* ---------- settings ---------- */
const DEFAULTS = {
  tallyUrl: 'http://127.0.0.1:9000',      // where TallyPrime listens (Help > Settings > Connectivity)
  listen: '127.0.0.1',                     // keep 127.0.0.1: only this computer and the tunnel can reach it
  port: 9100,
  key: '',                                 // made on first start; paste it into LoopShift
  allowedOrigins: ['https://varunssit-sudo.github.io'],
  allowSending: true,                      // false = read-only: LoopShift can read Tally but not send vouchers
  maxDays: 366                             // longest date range for one voucher request
};
function loadConfig(){
  let c = {};
  if(fs.existsSync(CONFIG_FILE)){
    try{ c = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); }
    catch(e){ console.error('connector-config.json could not be read: '+e.message); process.exit(1); }
  }
  const cfg = Object.assign({}, DEFAULTS, c);
  let wrote = false;
  if(!cfg.key || String(cfg.key).length < 24){ cfg.key = crypto.randomBytes(24).toString('base64url'); wrote = true; }
  if(!Array.isArray(cfg.allowedOrigins)) cfg.allowedOrigins = DEFAULTS.allowedOrigins;
  if(wrote || !fs.existsSync(CONFIG_FILE)) fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
  return cfg;
}

/* ---------- small helpers ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]))
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const amt = n => (Math.round((+n || 0) * 100) / 100).toFixed(2);
const qtyTxt = n => String(Math.round((+n || 0) * 1000) / 1000);
const isDate = s => /^\d{8}$/.test(String(s || ''));
function log(line){ try{ fs.appendFileSync(LOG_FILE, new Date().toISOString()+' '+line+'\n'); }catch(e){} }
function safeEqual(a, b){ const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); }
class Problem extends Error { constructor(status, msg){ super(msg); this.status = status; } }

/* ---------- talking to TallyPrime ---------- */
let busy = 0; const waiting = [];
function slot(){ return new Promise(res => { if(busy < 2){ busy++; res(); } else waiting.push(res); }); }
function free(){ const n = waiting.shift(); if(n) n(); else busy--; }
async function tally(cfg, xml){
  await slot();
  try{
    return await new Promise((resolve, reject) => {
      let u; try{ u = new URL(cfg.tallyUrl); }catch(e){ return reject(new Problem(500, 'tallyUrl in connector-config.json is not a web address')); }
      const lib = u.protocol === 'https:' ? https : http;
      const body = Buffer.from(xml, 'utf8');
      const req = lib.request({ hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname || '/', method: 'POST',
        headers: { 'Content-Type': 'text/xml; charset=utf-8', 'Content-Length': body.length }, timeout: TALLY_TIMEOUT }, res => {
        const chunks = []; let size = 0;
        res.on('data', d => { size += d.length; if(size > 80 * 1024 * 1024){ req.destroy(); reject(new Problem(502, 'Tally sent more than 80 MB. Ask for a shorter date range')); } else chunks.push(d); });
        res.on('end', () => resolve(decode(Buffer.concat(chunks))));
      });
      req.on('timeout', () => { req.destroy(); reject(new Problem(504, 'Tally took too long to answer. It may be busy, or showing a message on screen')); });
      req.on('error', e => reject(new Problem(502, e.code === 'ECONNREFUSED'
        ? 'Tally is not answering at '+cfg.tallyUrl+'. Open TallyPrime, and in Help > Settings > Connectivity set it to act as Server on port '+(u.port || 9000)
        : 'Could not reach Tally: '+e.message)));
      req.end(body);
    });
  } finally { free(); }
}
// Tally answers in UTF-8, or UTF-16 when the request asked for Unicode
function decode(b){
  if(b[0] === 0xFF && b[1] === 0xFE) return b.subarray(2).toString('utf16le');
  let z = 0; for(let i = 1; i < Math.min(b.length, 200); i += 2) if(b[i] === 0) z++;
  if(z > 40) return b.toString('utf16le');
  return b.toString('utf8');
}
// characters Tally sometimes puts in XML that no parser accepts
const clean = x => String(x).replace(/&#(\d+);/g, (m, n) => { n = +n; return (n < 32 && n !== 9 && n !== 10 && n !== 13) ? '' : m; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const tag = (x, t) => { const m = new RegExp('<'+t+'>([\\s\\S]*?)</'+t+'>', 'i').exec(x); return m ? m[1].trim() : ''; };
const unesc = s => String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(+n)).replace(/&amp;/g,'&');

/* ---------- the requests the connector knows (nothing else is ever sent to Tally) ---------- */
function envelope(id, company, tdl, extra){
  return '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>'+(tdl ? 'Collection' : 'Data')+'</TYPE><ID>'+esc(id)+'</ID></HEADER>'
    + '<BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>'
    + (company ? '<SVCURRENTCOMPANY>'+esc(company)+'</SVCURRENTCOMPANY>' : '') + (extra || '')
    + '</STATICVARIABLES>' + (tdl ? '<TDL><TDLMESSAGE>'+tdl+'</TDLMESSAGE></TDL>' : '') + '</DESC></BODY></ENVELOPE>';
}
const REQ = {
  companies: () => envelope('LoopShift Companies', '', '<COLLECTION NAME="LoopShift Companies" ISMODIFY="No"><TYPE>Company</TYPE><FETCH>NAME, STARTINGFROM, BOOKSFROM, STATENAME, GSTREGISTRATIONNUMBER</FETCH></COLLECTION>'),
  ledgers: (company, group) => envelope('LoopShift Parties', company,
    '<COLLECTION NAME="LoopShift Parties" ISMODIFY="No"><TYPE>Ledger</TYPE><CHILDOF>'+esc(group)+'</CHILDOF><BELONGSTO>Yes</BELONGSTO>'
    + '<FETCH>NAME, PARENT, ADDRESS, LEDGERMOBILE, LEDGERPHONE, LEDGERCONTACT, EMAIL, PINCODE, LEDSTATENAME, STATENAME, PARTYGSTIN, LEDGSTREGDETAILS, CLOSINGBALANCE, OPENINGBALANCE, CREDITLIMIT, BILLCREDITPERIOD, ISDELETED</FETCH></COLLECTION>'),
  stockItems: company => envelope('LoopShift Stock Items', company,
    '<COLLECTION NAME="LoopShift Stock Items" ISMODIFY="No"><TYPE>StockItem</TYPE>'
    + '<FETCH>NAME, PARENT, CATEGORY, BASEUNITS, ALTERNATEUNITS, OPENINGBALANCE, CLOSINGBALANCE, CLOSINGRATE, GSTDETAILS, HSNDETAILS, STANDARDPRICELIST, MRPDETAILS, LANGUAGENAME, ISDELETED</FETCH></COLLECTION>'),
  // the Day Book holds every voucher of the period, with its stock items; LoopShift keeps the sales ones
  vouchers: (company, from, to, type) => envelope('Day Book', company, '',
    '<SVFROMDATE>'+esc(from)+'</SVFROMDATE><SVTODATE>'+esc(to)+'</SVTODATE>' + (type ? '<VOUCHERTYPENAME>'+esc(type)+'</VOUCHERTYPENAME>' : ''))
};

/* An order from LoopShift, as a Tally voucher. Amounts follow Tally's rule: the customer's debit is negative,
   sales and taxes are positive, and the whole voucher adds up to zero. */
function voucherXml(company, v){
  const isOrder = /order/i.test(v.voucherType);
  const date = v.date, num = v.number;
  const lines = [];
  lines.push('<DATE>'+date+'</DATE><EFFECTIVEDATE>'+date+'</EFFECTIVEDATE>');
  lines.push('<VOUCHERTYPENAME>'+esc(v.voucherType)+'</VOUCHERTYPENAME>');
  if(num) lines.push('<VOUCHERNUMBER>'+esc(num)+'</VOUCHERNUMBER>');
  if(v.reference) lines.push('<REFERENCE>'+esc(v.reference)+'</REFERENCE><REFERENCEDATE>'+date+'</REFERENCEDATE>');
  lines.push('<PARTYLEDGERNAME>'+esc(v.party)+'</PARTYLEDGERNAME><PARTYNAME>'+esc(v.party)+'</PARTYNAME>');
  if(v.partyGstin) lines.push('<PARTYGSTIN>'+esc(v.partyGstin)+'</PARTYGSTIN>');
  if(v.placeOfSupply) lines.push('<PLACEOFSUPPLY>'+esc(v.placeOfSupply)+'</PLACEOFSUPPLY><STATENAME>'+esc(v.placeOfSupply)+'</STATENAME>');
  if(v.narration) lines.push('<NARRATION>'+esc(v.narration)+'</NARRATION>');
  lines.push('<PERSISTEDVIEW>Invoice Voucher View</PERSISTEDVIEW><ISINVOICE>Yes</ISINVOICE><VCHENTRYMODE>Item Invoice</VCHENTRYMODE>');
  const total = v.total;
  lines.push('<LEDGERENTRIES.LIST><LEDGERNAME>'+esc(v.party)+'</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><ISPARTYLEDGER>Yes</ISPARTYLEDGER><AMOUNT>'+amt(-total)+'</AMOUNT>'
    + (!isOrder && num ? '<BILLALLOCATIONS.LIST><NAME>'+esc(num)+'</NAME><BILLTYPE>New Ref</BILLTYPE>'+(v.creditDays ? '<BILLCREDITPERIOD>'+(+v.creditDays)+' Days</BILLCREDITPERIOD>' : '')+'<AMOUNT>'+amt(-total)+'</AMOUNT></BILLALLOCATIONS.LIST>' : '')
    + '</LEDGERENTRIES.LIST>');
  (v.ledgers || []).forEach(l => {
    const a = +l.amount; if(!a) return;
    lines.push('<LEDGERENTRIES.LIST><LEDGERNAME>'+esc(l.name)+'</LEDGERNAME><ISDEEMEDPOSITIVE>'+(a < 0 ? 'Yes' : 'No')+'</ISDEEMEDPOSITIVE><AMOUNT>'+amt(a)+'</AMOUNT></LEDGERENTRIES.LIST>');
  });
  (v.items || []).forEach(it => {
    const q = qtyTxt(it.qty)+' '+esc(it.unit);
    lines.push('<ALLINVENTORYENTRIES.LIST><STOCKITEMNAME>'+esc(it.name)+'</STOCKITEMNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>'
      + '<RATE>'+amt(it.rate)+'/'+esc(it.unit)+'</RATE><AMOUNT>'+amt(it.amount)+'</AMOUNT><ACTUALQTY>'+q+'</ACTUALQTY><BILLEDQTY>'+q+'</BILLEDQTY>'
      + (it.gstRate != null ? '<GSTOVRDNTAXABILITY>Taxable</GSTOVRDNTAXABILITY>' : '')
      + '<BATCHALLOCATIONS.LIST><GODOWNNAME>'+esc(v.godown || 'Main Location')+'</GODOWNNAME><BATCHNAME>Primary Batch</BATCHNAME>'
      + (isOrder && num ? '<ORDERNO>'+esc(num)+'</ORDERNO>' : '')
      + '<AMOUNT>'+amt(it.amount)+'</AMOUNT><ACTUALQTY>'+q+'</ACTUALQTY><BILLEDQTY>'+q+'</BILLEDQTY>'
      + (isOrder && v.dueDate ? '<ORDERDUEDATE>'+v.dueDate+'</ORDERDUEDATE>' : '') + '</BATCHALLOCATIONS.LIST>'
      + '<ACCOUNTINGALLOCATIONS.LIST><LEDGERNAME>'+esc(it.ledger)+'</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>'+amt(it.amount)+'</AMOUNT></ACCOUNTINGALLOCATIONS.LIST>'
      + '</ALLINVENTORYENTRIES.LIST>');
  });
  return '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE><ID>Vouchers</ID></HEADER>'
    + '<BODY><DESC><STATICVARIABLES><SVCURRENTCOMPANY>'+esc(company)+'</SVCURRENTCOMPANY></STATICVARIABLES></DESC><DATA><TALLYMESSAGE xmlns:UDF="TallyUDF">'
    + '<VOUCHER REMOTEID="'+esc(v.remoteId)+'" VCHTYPE="'+esc(v.voucherType)+'" ACTION="'+(v.action === 'Alter' ? 'Alter' : 'Create')+'" OBJVIEW="Invoice Voucher View">'
    + lines.join('') + '</VOUCHER></TALLYMESSAGE></DATA></BODY></ENVELOPE>';
}

// every field checked before anything reaches Tally
function checkVoucher(v){
  if(!v || typeof v !== 'object') throw new Problem(400, 'No voucher was sent');
  const s = (x, n, max) => { if(typeof x !== 'string' || !x.trim() || x.length > (max || 200)) throw new Problem(400, n+' is missing or too long'); };
  s(v.voucherType, 'Voucher type', 60); s(v.party, 'Party ledger'); s(v.remoteId, 'Order reference', 120);
  if(!isDate(v.date)) throw new Problem(400, 'Voucher date must be YYYYMMDD');
  if(v.dueDate != null && v.dueDate !== '' && !isDate(v.dueDate)) throw new Problem(400, 'Due date must be YYYYMMDD');
  if(v.action != null && !['Create','Alter'].includes(v.action)) throw new Problem(400, 'Action must be Create or Alter');
  ['number','reference','partyGstin','placeOfSupply','godown'].forEach(k => { if(v[k] != null && (typeof v[k] !== 'string' || v[k].length > 200)) throw new Problem(400, k+' is not valid'); });
  if(v.narration != null && (typeof v.narration !== 'string' || v.narration.length > 2000)) throw new Problem(400, 'Narration is too long');
  if(!Array.isArray(v.items) || !v.items.length || v.items.length > 500) throw new Problem(400, 'A voucher needs 1 to 500 stock items');
  v.items.forEach((it, i) => {
    s(it.name, 'Stock item on line '+(i+1)); s(it.unit, 'Unit on line '+(i+1), 30); s(it.ledger, 'Sales ledger on line '+(i+1));
    if(!(+it.qty > 0) || !isFinite(+it.rate) || +it.rate < 0 || !isFinite(+it.amount)) throw new Problem(400, 'Quantity, rate or amount on line '+(i+1)+' is not a number');
  });
  if(!Array.isArray(v.ledgers || []) || (v.ledgers || []).length > 40) throw new Problem(400, 'Too many tax ledgers');
  (v.ledgers || []).forEach(l => { s(l.name, 'Tax or round-off ledger'); if(!isFinite(+l.amount)) throw new Problem(400, 'Ledger amount is not a number'); });
  const sum = v.items.reduce((a, it) => a + Math.round(+it.amount * 100), 0) + (v.ledgers || []).reduce((a, l) => a + Math.round(+l.amount * 100), 0);
  if(Math.abs(sum - Math.round(+v.total * 100)) > 1) throw new Problem(400, 'Voucher total ('+amt(v.total)+') is not the sum of items, taxes and round off ('+amt(sum / 100)+')');
}

// what Tally said about an import
function readImport(xml){
  const x = clean(xml);
  const n = t => +tag(x, t) || 0;
  const errs = []; const re = /<LINEERROR>([\s\S]*?)<\/LINEERROR>/gi; let m; while((m = re.exec(x))) errs.push(unesc(m[1].trim()));
  const out = { created: n('CREATED'), altered: n('ALTERED'), errors: n('ERRORS'), exceptions: n('EXCEPTIONS'), lastVchId: tag(x, 'LASTVCHID'), messages: errs };
  if(!/<CREATED>|<ALTERED>|<ERRORS>|<LINEERROR>/i.test(x)){ out.errors = 1; out.messages.push('Tally gave an answer the connector does not understand: '+x.replace(/\s+/g, ' ').slice(0, 300)); }
  out.ok = (out.created + out.altered) > 0 && !out.errors && !out.exceptions;
  if(!out.ok && !out.messages.length) out.messages.push(out.exceptions ? 'Tally could not save the voucher (exception). Check that the ledgers, stock items and units exist in Tally' : 'Tally did not save the voucher');
  return out;
}
function tallyError(xml){ const e = /<LINEERROR>([\s\S]*?)<\/LINEERROR>/i.exec(clean(xml)); return e ? unesc(e[1].trim()) : ''; }

/* ---------- journal: each order is sent once, even if several browsers try at the same moment ---------- */
let journal = {};
try{ journal = JSON.parse(fs.readFileSync(JOURNAL_FILE, 'utf8')); }catch(e){ journal = {}; }
const inFlight = new Map();
function saveJournal(){ try{ fs.writeFileSync(JOURNAL_FILE, JSON.stringify(journal, null, 1)); }catch(e){ log('journal not saved: '+e.message); } }
const hashOf = v => crypto.createHash('sha256').update(JSON.stringify([v.voucherType, v.date, v.number, v.party, v.items, v.ledgers, v.total])).digest('hex').slice(0, 16);

async function sendVoucher(cfg, company, v){
  if(!cfg.allowSending) throw new Problem(403, 'This connector is set to read-only. To send orders, set "allowSending": true in connector-config.json and restart it');
  checkVoucher(v);
  const id = company+'|'+v.remoteId, h = hashOf(v), action = v.action === 'Alter' ? 'Alter' : 'Create';
  const done = journal[id];
  if(done && done.hash === h) return Object.assign({ ok: true, duplicate: true, created: 0, altered: 0, errors: 0, messages: ['Already in Tally from an earlier send on '+done.at] }, { lastVchId: done.lastVchId });
  if(done && action === 'Create') throw new Problem(409, 'This order was already sent to Tally on '+done.at+' with different details. Send it as a change instead');
  if(!done && action === 'Alter') v = Object.assign({}, v, { action: 'Create' });
  if(inFlight.has(id)) return inFlight.get(id);
  const p = (async () => {
    const res = readImport(await tally(cfg, voucherXml(company, v)));
    if(res.ok){ journal[id] = { hash: h, at: new Date().toISOString(), lastVchId: res.lastVchId, type: v.voucherType, number: v.number || '' }; saveJournal(); }
    log('voucher '+v.remoteId+' '+action+': '+(res.ok ? 'saved' : 'refused: '+res.messages.join(' | ')));
    return res;
  })();
  inFlight.set(id, p);
  try{ return await p; } finally { inFlight.delete(id); }
}

/* ---------- the web server ---------- */
function corsHeaders(cfg, origin){
  const h = { 'Vary': 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if(origin && cfg.allowedOrigins.includes(origin)){
    Object.assign(h, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-LoopShift-Key', 'Access-Control-Max-Age': '600',
      'Access-Control-Allow-Private-Network': 'true' }); // lets an https page reach this computer in Chrome and Edge
  }
  return h;
}
function send(res, status, headers, obj){ res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, headers)); res.end(JSON.stringify(obj)); }
function readBody(req){
  return new Promise((resolve, reject) => { const chunks = []; let n = 0;
    req.on('data', d => { n += d.length; if(n > MAX_BODY){ reject(new Problem(413, 'Request too large')); req.destroy(); } else chunks.push(d); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8'))); req.on('error', reject); });
}
const companyOf = (q, need) => { const c = (q.get('company') || '').trim(); if(need && !c) throw new Problem(400, 'Choose the Tally company'); if(c.length > 200) throw new Problem(400, 'Company name is too long'); return c; };

function companiesFrom(xml){
  const x = clean(xml), out = []; const re = /<COMPANY\b[^>]*?(?:NAME="([^"]*)")?[^>]*>([\s\S]*?)<\/COMPANY>/gi; let m;
  while((m = re.exec(x))){ const name = unesc(m[1] || tag(m[2], 'NAME')); if(name && !out.includes(name)) out.push(name); }
  return out;
}

function makeServer(cfg){
  const badKeys = new Map(); // wrong keys per caller, to slow down guessing
  return http.createServer(async (req, res) => {
    const origin = req.headers.origin || '';
    const H = corsHeaders(cfg, origin);
    const ip = req.socket.remoteAddress || '';
    try{
      if(origin && !cfg.allowedOrigins.includes(origin)) throw new Problem(403, 'This connector does not accept calls from '+origin+'. Add it to allowedOrigins in connector-config.json');
      if(req.method === 'OPTIONS'){ res.writeHead(204, H); return res.end(); }
      const u = new URL(req.url, 'http://connector');
      if(req.method === 'GET' && u.pathname === '/'){
        res.writeHead(200, Object.assign({}, H, { 'Content-Type': 'text/plain; charset=utf-8' }));
        return res.end('LoopShift Tally Connector '+VERSION+' is running. Paste this address and the key from connector-config.json into LoopShift > Integrations > TallyPrime.\n');
      }
      if(!u.pathname.startsWith('/api/')) throw new Problem(404, 'Not found');
      const b = badKeys.get(ip); if(b && b.n >= 10 && Date.now() - b.t < 60000) throw new Problem(429, 'Too many wrong keys. Wait a minute');
      if(!safeEqual(req.headers['x-loopshift-key'], cfg.key)){
        const r = badKeys.get(ip) || { n: 0, t: Date.now() }; if(Date.now() - r.t > 60000){ r.n = 0; r.t = Date.now(); } r.n++; badKeys.set(ip, r);
        throw new Problem(401, 'The connector key is wrong. Copy it again from connector-config.json on the Tally computer');
      }
      const q = u.searchParams;
      let out;
      if(req.method === 'GET' && u.pathname === '/api/status'){
        let t = { reachable: false, companies: [], problem: '' };
        try{ const x = await tally(cfg, REQ.companies()); t.reachable = true; t.companies = companiesFrom(x); if(!t.companies.length) t.problem = 'Tally is open but no company is loaded. Open the company in TallyPrime'; }
        catch(e){ t.problem = e.message; }
        out = { ok: true, connector: VERSION, allowSending: !!cfg.allowSending, tally: t };
      } else if(req.method === 'GET' && u.pathname === '/api/companies'){
        out = { ok: true, companies: companiesFrom(await tally(cfg, REQ.companies())) };
      } else if(req.method === 'GET' && u.pathname === '/api/ledgers'){
        const group = (q.get('group') || 'Sundry Debtors').trim(); if(group.length > 100) throw new Problem(400, 'Group name is too long');
        const x = await tally(cfg, REQ.ledgers(companyOf(q, true), group)); const e = tallyError(x); if(e && !/<LEDGER\b/i.test(x)) throw new Problem(502, 'Tally: '+e);
        out = { ok: true, xml: clean(x) };
      } else if(req.method === 'GET' && u.pathname === '/api/stock-items'){
        const x = await tally(cfg, REQ.stockItems(companyOf(q, true))); const e = tallyError(x); if(e && !/<STOCKITEM\b/i.test(x)) throw new Problem(502, 'Tally: '+e);
        out = { ok: true, xml: clean(x) };
      } else if(req.method === 'GET' && u.pathname === '/api/vouchers'){
        const from = q.get('from'), to = q.get('to'), type = (q.get('type') || '').trim();
        if(!isDate(from) || !isDate(to)) throw new Problem(400, 'Dates must be YYYYMMDD');
        const d = s => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
        if(d(to) < d(from)) throw new Problem(400, 'The end date is before the start date');
        if((d(to) - d(from)) / 864e5 > cfg.maxDays) throw new Problem(400, 'Ask for '+cfg.maxDays+' days or fewer at a time');
        if(type.length > 60) throw new Problem(400, 'Voucher type is too long');
        const x = await tally(cfg, REQ.vouchers(companyOf(q, true), from, to, type)); const e = tallyError(x); if(e && !/<VOUCHER\b/i.test(x)) throw new Problem(502, 'Tally: '+e);
        out = { ok: true, xml: clean(x) };
      } else if(req.method === 'POST' && u.pathname === '/api/vouchers'){
        if(!/^application\/json/i.test(req.headers['content-type'] || '')) throw new Problem(415, 'Send JSON');
        let body; try{ body = JSON.parse(await readBody(req)); }catch(e){ if(e instanceof Problem) throw e; throw new Problem(400, 'The request is not valid JSON'); }
        const company = String(body.company || '').trim(); if(!company || company.length > 200) throw new Problem(400, 'Choose the Tally company');
        out = await sendVoucher(cfg, company, body.voucher);
      } else throw new Problem(404, 'Not found');
      send(res, 200, H, out);
    }catch(e){
      const status = e.status || 500;
      if(status >= 500) log(req.method+' '+req.url.split('?')[0]+' '+status+' '+e.message);
      send(res, status, H, { ok: false, error: e.message || 'Something went wrong' });
    }
  });
}

/* ---------- optional secure internet address (Cloudflare quick tunnel) ---------- */
function startTunnel(cfg){
  const exe = ['cloudflared.exe', 'cloudflared'].map(f => path.join(DIR, f)).find(f => fs.existsSync(f)) || 'cloudflared';
  const p = spawn(exe, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:'+cfg.port], { windowsHide: true });
  let shown = false;
  const look = d => { const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(String(d)); if(m && !shown){ shown = true;
    console.log('\n  Internet address (paste into LoopShift as the connector address):\n    '+m[0]+'\n  It changes each time the connector starts. For a fixed address, see README.md.\n'); } };
  p.stdout.on('data', look); p.stderr.on('data', look);
  p.on('error', () => console.log('\n  cloudflared was not found. Put cloudflared.exe in this folder for an internet address, or use the app on this computer only.\n'));
  p.on('exit', c => { if(c) console.log('  The internet link stopped (code '+c+'). The connector still works on this computer.'); });
  process.on('exit', () => { try{ p.kill(); }catch(e){} });
}

if(require.main === module){
  const cfg = loadConfig();
  const server = makeServer(cfg);
  server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'Port '+cfg.port+' is in use. Is the connector already running? Or change "port" in connector-config.json' : e.message); process.exit(1); });
  server.listen(cfg.port, cfg.listen, () => {
    console.log('LoopShift Tally Connector '+VERSION);
    console.log('  Tally:            '+cfg.tallyUrl+(cfg.allowSending ? '' : '  (read-only)'));
    console.log('  Address:          http://127.0.0.1:'+cfg.port+'   (for LoopShift on this computer)');
    console.log('  Key:              '+cfg.key);
    console.log('  Accepts calls from: '+cfg.allowedOrigins.join(', '));
    console.log('Keep this window open while LoopShift talks to Tally. Close it to stop.');
    if(process.argv.includes('--tunnel')) startTunnel(cfg);
  });
}
module.exports = { makeServer, voucherXml, readImport, checkVoucher, companiesFrom, REQ, loadConfig, DEFAULTS };
