#!/usr/bin/env node
/* A stand-in for TallyPrime, for trying the connector and LoopShift without Tally.
   It answers the same XML requests on port 9000 with a small sample company, checks vouchers the way Tally does
   (ledgers and stock items must exist, units must match, the voucher must add up to zero) and keeps what it saves
   until it stops. It is not Tally: a real TallyPrime company must still be tested before going live.
   Start: node mock-tally.js [port] */
'use strict';
const http = require('http');

const COMPANY = 'LoopShift Wholesale';
const STATE = 'Jharkhand';
const LEDGERS = [
  { name: 'Sharma Bhojnalaya', parent: 'Sundry Debtors', mobile: '9584220067', gstin: '20AAAPL5774MZ1Z5', state: 'Jharkhand', addr: ['Main Road', 'Ranchi'], closing: -18450, credit: 60000, days: 15 },
  { name: 'Spice Route Restaurant (Ranchi)', parent: 'Sundry Debtors', mobile: '', gstin: '20DAAPL6241MZ1Z1', state: 'Jharkhand', addr: ['Lalpur', 'Ranchi'], closing: -5200, credit: 0, days: 0, newGst: true },
  { name: 'Hotel Shanti Palace', parent: 'Hotels (Debtors)', mobile: '9835012345', gstin: '20AABCH1234K1Z2', state: 'Jharkhand', addr: ['Station Road', 'Ranchi', '834001'], closing: -32000, credit: 100000, days: 30, email: 'accounts@shantipalace.example' },
  { name: 'Mahavir Kirana Store', parent: 'Sundry Debtors', mobile: '', gstin: '', state: 'Bihar', addr: ['Gandhi Maidan', 'Patna'], closing: 0, credit: 0, days: 0 },
  { name: 'Ranchi Tiffin Centre', parent: 'Sundry Debtors', mobile: '', gstin: '', state: 'Jharkhand', addr: ['Main Road', 'Ranchi'], closing: -2400, credit: 0, days: 0 },
  { name: 'Sales', parent: 'Sales Accounts' }, { name: 'Sales - Interstate', parent: 'Sales Accounts' },
  { name: 'CGST', parent: 'Duties & Taxes' }, { name: 'SGST', parent: 'Duties & Taxes' }, { name: 'IGST', parent: 'Duties & Taxes' },
  { name: 'Round Off', parent: 'Indirect Expenses' }, { name: 'Cash', parent: 'Cash-in-Hand' }
];
const GROUPS = { 'Hotels (Debtors)': 'Sundry Debtors' };
const ITEMS = [
  { name: 'Basmati Rice Premium 25kg', unit: 'bag', gst: 5, hsn: '1006', price: 2738, closing: 42 },
  { name: 'Basmati Rice Classic 5 KG', unit: 'bag', gst: 5, hsn: '1006', price: 448, closing: 120 },
  { name: 'Basmati Rice Premium 1kg', unit: 'pack', gst: 5, hsn: '1006', price: 115, closing: 300 },
  { name: 'India Gate Basmati Rice 1kg', unit: 'pack', gst: 5, hsn: '1006', price: 140, closing: 80 },
  { name: 'Fortune Refined Soyabean Oil 15L Tin', unit: 'tin', gst: 5, hsn: '1507', price: 2150, closing: 15 }
];
const vouchers = []; // {remoteId, type, date, number, party, items:[{name,qty,unit,rate,amount}], cancelled, xml}
const seed = () => {
  const d = new Date(); const ymd = x => x.getFullYear() + String(x.getMonth() + 1).padStart(2, '0') + String(x.getDate()).padStart(2, '0');
  const ago = n => { const x = new Date(d); x.setDate(x.getDate() - n); return ymd(x); };
  vouchers.push({ type: 'Sales', date: ago(9), number: 'S/101', party: 'Sharma Bhojnalaya', narration: 'Weekly supply', items: [{ name: 'Basmati Rice Premium 25kg', qty: 4, unit: 'bag', rate: 2700 }, { name: 'Basmati Rice Premium 1kg', qty: 20, unit: 'pack', rate: 112 }] });
  vouchers.push({ type: 'Sales', date: ago(6), number: 'S/102', party: 'Spice Route Restaurant (Ranchi)', items: [{ name: 'Basmati Rice Classic 5 KG', qty: 10, unit: 'bag', rate: 440 }] });
  vouchers.push({ type: 'Sales', date: ago(5), number: 'S/103', party: 'Sharma Bhojnalaya', cancelled: true, items: [{ name: 'Basmati Rice Premium 1kg', qty: 5, unit: 'pack', rate: 115 }] });
  vouchers.push({ type: 'Purchase', date: ago(4), number: 'P/55', party: 'Cash', items: [{ name: 'Basmati Rice Premium 25kg', qty: 50, unit: 'bag', rate: 2400 }] });
  vouchers.push({ type: 'Sales', date: ago(2), number: 'S/104', party: 'Hotel Shanti Palace', items: [{ name: 'India Gate Basmati Rice 1kg', qty: 30, unit: 'pack', rate: 138 }] });
};
seed();

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tag = (x, t) => { const m = new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>', 'i').exec(x); return m ? unesc(m[1].trim()) : ''; };
const all = (x, t) => { const re = new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>', 'gi'); const out = []; let m; while ((m = re.exec(x))) out.push(m[1]); return out; };
const wrap = body => '<ENVELOPE><HEADER><VERSION>1</VERSION><STATUS>1</STATUS></HEADER><BODY><DESC></DESC><DATA>' + body + '</DATA></BODY></ENVELOPE>';
const err = msg => '<ENVELOPE><HEADER><VERSION>1</VERSION><STATUS>0</STATUS></HEADER><BODY><DATA><LINEERROR>' + esc(msg) + '</LINEERROR></DATA></BODY></ENVELOPE>';
const amt = n => (Math.round(n * 100) / 100).toFixed(2);
const under = (g, top) => g === top || (GROUPS[g] && under(GROUPS[g], top));

function voucherOut(v) {
  const total = v.items.reduce((a, i) => a + i.qty * i.rate, 0);
  const gst = Math.round(total * 5) / 100;
  return '<TALLYMESSAGE vchtype="' + esc(v.type) + '"><VOUCHER VCHTYPE="' + esc(v.type) + '" ACTION="Create"' + (v.remoteId ? ' REMOTEID="' + esc(v.remoteId) + '"' : '') + '>'
    + '<DATE>' + v.date + '</DATE><VOUCHERTYPENAME>' + esc(v.type) + '</VOUCHERTYPENAME><VOUCHERNUMBER>' + esc(v.number || '') + '</VOUCHERNUMBER>'
    + (v.reference ? '<REFERENCE>' + esc(v.reference) + '</REFERENCE>' : '')
    + '<PARTYLEDGERNAME>' + esc(v.party) + '</PARTYLEDGERNAME><NARRATION>' + esc(v.narration || '') + '</NARRATION><ISCANCELLED>' + (v.cancelled ? 'Yes' : 'No') + '</ISCANCELLED>'
    + '<LEDGERENTRIES.LIST><LEDGERNAME>' + esc(v.party) + '</LEDGERNAME><AMOUNT>' + amt(-(total + gst)) + '</AMOUNT></LEDGERENTRIES.LIST>'
    + v.items.map(i => '<ALLINVENTORYENTRIES.LIST><STOCKITEMNAME>' + esc(i.name) + '</STOCKITEMNAME><RATE>' + amt(i.rate) + '/' + esc(i.unit) + '</RATE><AMOUNT>' + amt(i.qty * i.rate) + '</AMOUNT>'
      + '<ACTUALQTY> ' + i.qty + ' ' + esc(i.unit) + '</ACTUALQTY><BILLEDQTY> ' + i.qty + ' ' + esc(i.unit) + '</BILLEDQTY></ALLINVENTORYENTRIES.LIST>').join('')
    + '</VOUCHER></TALLYMESSAGE>';
}

function exportReq(x) {
  const id = tag(x, 'ID'), company = tag(x, 'SVCURRENTCOMPANY');
  if (/Companies/i.test(id)) return wrap('<COLLECTION><COMPANY NAME="' + esc(COMPANY) + '"><NAME>' + esc(COMPANY) + '</NAME><STATENAME>' + STATE + '</STATENAME></COMPANY></COLLECTION>');
  if (company && company !== COMPANY) return err("Could not set 'SVCurrentCompany' to '" + company + "'");
  if (/Parties/i.test(id)) {
    const group = tag(x, 'CHILDOF') || 'Sundry Debtors';
    return wrap('<COLLECTION>' + LEDGERS.filter(l => l.parent && under(l.parent, group)).map(l => '<LEDGER NAME="' + esc(l.name) + '" RESERVEDNAME="">'
      + '<ADDRESS.LIST TYPE="String">' + (l.addr || []).map(a => '<ADDRESS>' + esc(a) + '</ADDRESS>').join('') + '</ADDRESS.LIST>'
      + '<PARENT>' + esc(l.parent) + '</PARENT>' + (l.mobile ? '<LEDGERMOBILE>' + l.mobile + '</LEDGERMOBILE>' : '') + (l.email ? '<EMAIL>' + esc(l.email) + '</EMAIL>' : '')
      + (l.gstin && !l.newGst ? '<PARTYGSTIN>' + l.gstin + '</PARTYGSTIN>' : '')
      + (l.gstin && l.newGst ? '<LEDGSTREGDETAILS.LIST><APPLICABLEFROM>20240401</APPLICABLEFROM><GSTREGISTRATIONTYPE>Regular</GSTREGISTRATIONTYPE><GSTIN>' + l.gstin + '</GSTIN></LEDGSTREGDETAILS.LIST>' : '')
      + '<LEDSTATENAME>' + esc(l.state || '') + '</LEDSTATENAME><CLOSINGBALANCE>' + amt(l.closing || 0) + '</CLOSINGBALANCE>'
      + (l.credit ? '<CREDITLIMIT>' + amt(-l.credit) + '</CREDITLIMIT>' : '') + (l.days ? '<BILLCREDITPERIOD>' + l.days + ' Days</BILLCREDITPERIOD>' : '') + '</LEDGER>').join('') + '</COLLECTION>');
  }
  if (/Stock Items/i.test(id)) {
    return wrap('<COLLECTION>' + ITEMS.map(i => '<STOCKITEM NAME="' + esc(i.name) + '" RESERVEDNAME=""><PARENT>Rice</PARENT><BASEUNITS>' + esc(i.unit) + '</BASEUNITS>'
      + '<CLOSINGBALANCE> ' + i.closing + ' ' + esc(i.unit) + '</CLOSINGBALANCE>'
      + '<GSTDETAILS.LIST><APPLICABLEFROM>20240401</APPLICABLEFROM><HSNCODE>' + i.hsn + '</HSNCODE><TAXABILITY>Taxable</TAXABILITY><STATEWISEDETAILS.LIST><STATENAME>&#4; Any</STATENAME>'
      + '<RATEDETAILS.LIST><GSTRATEDUTYHEAD>CGST</GSTRATEDUTYHEAD><GSTRATE>' + i.gst / 2 + '</GSTRATE></RATEDETAILS.LIST>'
      + '<RATEDETAILS.LIST><GSTRATEDUTYHEAD>SGST/UTGST</GSTRATEDUTYHEAD><GSTRATE>' + i.gst / 2 + '</GSTRATE></RATEDETAILS.LIST>'
      + '<RATEDETAILS.LIST><GSTRATEDUTYHEAD>IGST</GSTRATEDUTYHEAD><GSTRATE>' + i.gst + '</GSTRATE></RATEDETAILS.LIST></STATEWISEDETAILS.LIST></GSTDETAILS.LIST>'
      + '<STANDARDPRICELIST.LIST><DATE>20240401</DATE><RATE>' + amt(i.price) + '/' + esc(i.unit) + '</RATE></STANDARDPRICELIST.LIST></STOCKITEM>').join('') + '</COLLECTION>');
  }
  if (/Day Book/i.test(id)) {
    const from = tag(x, 'SVFROMDATE'), to = tag(x, 'SVTODATE'), type = tag(x, 'VOUCHERTYPENAME');
    return '<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC><REQUESTDATA>'
      + vouchers.filter(v => v.date >= from && v.date <= to && (!type || v.type === type)).map(voucherOut).join('') + '</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>';
  }
  return '<RESPONSE>Unknown Request, cannot be processed</RESPONSE>';
}

function importReq(x) {
  const company = tag(x, 'SVCURRENTCOMPANY');
  if (company && company !== COMPANY) return err("Could not set 'SVCurrentCompany' to '" + company + "'");
  const m = /<VOUCHER\b([^>]*)>([\s\S]*?)<\/VOUCHER>/i.exec(x); if (!m) return err('No vouchers');
  const attr = k => { const r = new RegExp(k + '="([^"]*)"', 'i').exec(m[1]); return r ? unesc(r[1]) : ''; };
  const v = m[2], action = attr('ACTION'), remoteId = attr('REMOTEID');
  const fail = msg => '<RESPONSE><CREATED>0</CREATED><ALTERED>0</ALTERED><DELETED>0</DELETED><LASTVCHID>0</LASTVCHID><LASTMID>0</LASTMID><COMBINED>0</COMBINED><IGNORED>0</IGNORED><ERRORS>1</ERRORS><CANCELLED>0</CANCELLED><EXCEPTIONS>0</EXCEPTIONS><LINEERROR>' + esc(msg) + '</LINEERROR></RESPONSE>';
  const type = tag(v, 'VOUCHERTYPENAME'); if (!['Sales', 'Sales Order'].includes(type)) return fail("Voucher type '" + type + "' does not exist!");
  const date = tag(v, 'DATE'); if (!/^\d{8}$/.test(date)) return fail('Invalid date');
  const ledgerOk = n => LEDGERS.some(l => l.name === n);
  let sum = 0; const items = [];
  for (const e of all(v, 'LEDGERENTRIES.LIST')) { const n = tag(e, 'LEDGERNAME'); if (!ledgerOk(n)) return fail("Ledger '" + n + "' does not exist!"); sum += Math.round(+tag(e, 'AMOUNT') * 100); }
  for (const e of all(v, 'ALLINVENTORYENTRIES.LIST')) {
    const n = tag(e, 'STOCKITEMNAME'); const it = ITEMS.find(i => i.name === n); if (!it) return fail("Stock Item '" + n + "' does not exist!");
    const q = tag(e, 'BILLEDQTY').trim().split(/\s+/); if (q[1] !== it.unit) return fail("Unit '" + q[1] + "' does not exist for '" + n + "'. Its unit is '" + it.unit + "'");
    const a = Math.round(+tag(e, 'AMOUNT') * 100); sum += a;
    const al = all(e, 'ACCOUNTINGALLOCATIONS.LIST')[0]; if (!al || !ledgerOk(tag(al, 'LEDGERNAME'))) return fail("Ledger '" + (al ? tag(al, 'LEDGERNAME') : '') + "' does not exist!");
    items.push({ name: n, qty: +q[0], unit: q[1], rate: +tag(e, 'RATE').split('/')[0] });
  }
  if (!items.length) return fail('No stock items');
  if (sum !== 0) return '<RESPONSE><CREATED>0</CREATED><ALTERED>0</ALTERED><ERRORS>1</ERRORS><EXCEPTIONS>0</EXCEPTIONS><LINEERROR>Voucher totals do not match! Dr: ' + amt(-sum / 100) + ' Cr: 0.00 </LINEERROR></RESPONSE>';
  const rec = { remoteId, type, date, number: tag(v, 'VOUCHERNUMBER'), reference: tag(v, 'REFERENCE'), party: tag(v, 'PARTYLEDGERNAME'), narration: tag(v, 'NARRATION'), items, xml: x };
  const i = remoteId ? vouchers.findIndex(o => o.remoteId === remoteId) : -1;
  if (action === 'Alter') { if (i < 0) return fail('Voucher does not exist for alteration'); vouchers[i] = rec; return ok(0, 1); }
  if (i >= 0) return fail('A voucher with this remote ID already exists');
  vouchers.push(rec); return ok(1, 0);
  function ok(c, a) { return '<RESPONSE><CREATED>' + c + '</CREATED><ALTERED>' + a + '</ALTERED><DELETED>0</DELETED><LASTVCHID>' + (1000 + vouchers.length) + '</LASTVCHID><LASTMID>0</LASTMID><COMBINED>0</COMBINED><IGNORED>0</IGNORED><ERRORS>0</ERRORS><CANCELLED>0</CANCELLED><EXCEPTIONS>0</EXCEPTIONS></RESPONSE>'; }
}

function makeMock() {
  const server = http.createServer((req, res) => {
    // like Tally: no CORS headers, any path, XML in the body
    if (req.method !== 'POST') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('<RESPONSE>TallyPrime Server is Running</RESPONSE>'); }
    const chunks = []; req.on('data', d => chunks.push(d)); req.on('end', () => {
      const x = Buffer.concat(chunks).toString('utf8');
      const r = /<TALLYREQUEST>\s*Import/i.test(x) ? importReq(x) : /<TALLYREQUEST>\s*Export/i.test(x) ? exportReq(x) : '<RESPONSE>Unknown Request, cannot be processed</RESPONSE>';
      res.writeHead(200, { 'Content-Type': 'text/xml; charset=utf-8' }); res.end(r);
    });
  });
  server.vouchers = vouchers;
  return server;
}
if (require.main === module) {
  const port = +process.argv[2] || 9000;
  makeMock().listen(port, '127.0.0.1', () => console.log('Sample Tally (not TallyPrime) on http://127.0.0.1:' + port + ', company "' + COMPANY + '". Ctrl+C to stop.'));
}
module.exports = { makeMock, COMPANY, vouchers };
