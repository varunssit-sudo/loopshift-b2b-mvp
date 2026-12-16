# LoopShift Tally Connector

This small program lets LoopShift Commerce read from TallyPrime and send orders to it.
It runs on the Windows computer where TallyPrime is open.

**Why it's needed:** TallyPrime only answers on the computer it runs on (plain http, port 9000)
and doesn't let web pages talk to it. The connector sits in between, answers a short fixed list of
requests, and asks for a secret key on every call.

## What it does

- **Reads** companies, customer ledgers (Sundry Debtors), stock items and sales vouchers.
- **Sends** confirmed LoopShift orders as Sales Orders and dispatched orders as Sales invoices,
  with CGST and SGST (same state) or IGST (other state).
- **Never** changes or deletes anything else in Tally. Each order has its own LoopShift reference,
  so sending it twice changes the same voucher instead of making a second one.

## Install (once)

1. Install **Node.js LTS** from https://nodejs.org (the green LTS button, default options).
2. Copy this whole `tally-connector` folder to the Tally computer, for example to `C:\LoopShift`.
3. In TallyPrime: **Help > Settings > Connectivity**. Set **TallyPrime acts as** to *Both* (or *Server*),
   **Port** to `9000`, and save. Keep the company you sell from open.

## Start it

Double-click **Start LoopShift Tally Connector.bat**. A window opens and shows:

- **Address:** `http://127.0.0.1:9100`
- **Key:** a long random code

Keep the window open while LoopShift talks to Tally.

In LoopShift, open **Integrations > TallyPrime**, paste the address and the key, press
**Test connection**, pick the company, then **Save**. The key is kept only in that browser.

Use Chrome or Edge on the Tally computer. Chrome may ask once whether the site may reach devices
on your network: choose **Allow**. Safari may block it.

## Using LoopShift from other computers or phones

Sending and reading happen from the browser that has the key. To use another device:

1. Download `cloudflared-windows-amd64.exe` from Cloudflare's official cloudflared releases page,
   rename it to `cloudflared.exe` and put it in this folder.
2. Double-click **Start with internet link.bat**. The window shows an `https://...trycloudflare.com`
   address. Paste that address and the key into LoopShift on the other device.

That quick address changes every time the connector starts. For an address that stays the same,
set up a named Cloudflare Tunnel on your own domain (free Cloudflare account) pointing to
`http://127.0.0.1:9100`, and paste that address instead.

## Security

- Every call needs the key. Ten wrong keys in a minute and the connector stops answering for a while.
- It only accepts calls from the LoopShift web address (`allowedOrigins` in `connector-config.json`).
- It only listens on this computer (`127.0.0.1`). Nothing on your network can reach it except through
  the internet link, which still needs the key.
- Anyone with the key can read your customers, items and sales vouchers and add vouchers.
  Treat it like a password. To change it, delete the `"key"` line in `connector-config.json` and
  restart; a new key is made.
- **Read-only:** set `"allowSending": false` in `connector-config.json` and restart. LoopShift can
  then read from Tally but not send anything.

## Files it makes here

- `connector-config.json`: settings and the key. Don't share it.
- `sent-vouchers.json`: which LoopShift orders were sent, so nothing is sent twice.
- `connector-log.txt`: errors, for troubleshooting.

## Settings in connector-config.json

| Setting | Default | Meaning |
|---|---|---|
| `tallyUrl` | `http://127.0.0.1:9000` | Where TallyPrime listens |
| `port` | `9100` | The connector's own port |
| `allowedOrigins` | the LoopShift site | Web addresses allowed to call it |
| `allowSending` | `true` | `false` makes it read-only |
| `maxDays` | `366` | Longest date range for one voucher pull |

Restart the connector after changing any setting.

## Testing without Tally

`node mock-tally.js` starts a stand-in Tally on port 9000 with a sample company,
for trying the connector before it touches real books.
