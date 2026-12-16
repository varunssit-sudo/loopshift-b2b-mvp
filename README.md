# LoopShift Commerce: B2B Commerce and Inventory Intelligence (MVP)

A working demo of the MVP scope in the *LoopShift B2B Commerce, Order Processing & Inventory Intelligence* blueprint v1.0 (14 Dec 2026). It runs entirely in the browser with realistic sample data for an Indian grocery and food-service wholesaler: 246 products, 63 customers and 120 days of orders and stock movements.

No server and no build step. Open `index.html` through any static host (GitHub Pages here). Everything you change is kept in your browser's local storage, and **Configuration → Refresh demo data** rebuilds the sample data up to today.

## What's in it

| Area | Screens |
| --- | --- |
| Dashboard | KPIs, order pipeline, 14-day sales, items needing attention, channel mix, handwritten-order accuracy, top movers |
| Orders | All orders, create order (staff desk), review queue (handwritten drafts and portal approvals), order detail with status tracker, GST split and history |
| Handwritten orders | Upload a photo or pick one of three sample notes (English, Hindi and mixed), read by Claude, review every line with confidence bands, correct and learn local names |
| Products | Catalogue (cards or table, CSV import and export), product detail with stock, demand chart, intelligence and ledger, categories, price lists |
| Customers | Profiles, credit, special prices per customer |
| Inventory | Stock overview (available = physical − reserved), adjustments and goods receipts, movements ledger, reservations |
| Inventory intelligence | Fast / Medium / Slow / Non-moving classification, ageing, replenishment and action list |
| Warehouse | Visual picking sheets (print or tablet), picking verification with short / extra / unchecked flags, packing records, dispatch and delivery |
| Reports | Sales, orders, inventory and customers, each with CSV export |
| Administration | Users, roles, configuration, audit log |
| Customer portal | Switch "Viewing as" to *Customer portal* to browse, order and upload as a customer |

Marketing and the TallyPrime integration are shown as later-phase items only.

## Handwritten orders and the Claude API

- The three sample notes work without any key: they use a prepared reading so the review flow can be tried straight away.
- Typed order lines are matched in the browser against product names, Hindi names, aliases and learned local names.
- **Customer pricing rules:** the customer portal shows the list price and the customer's own price, with the saving. Each product has a **minimum selling price** (product form, CSV column `min_price`); no special price, manual order price or category rate can go below it. When staff change a line price and the order is confirmed or approved, that price is saved as the customer's special price for the product. The order page shows each line's discount against list and the total discount given.
- **Learning loop:** every fix made in review is remembered against the written text. Once the same or similar-looking writing (80% similar by default, sizes must match) has been fixed to the same product twice (configurable), it links itself before review and shows as *Learned*. A reviewer who changes a learned link counts against it. Changes marked *Replacement* teach the usual substitute instead, which is sent automatically when the written product is short of stock. **Orders → Handwriting learning** lists everything learned, with *Link now* and *Forget*; the product page shows its learned writing too. Learning survives *Refresh demo data*.
- To read your own photos, add a Claude API key under **Administration → Configuration**. The key is stored only in that browser and sent only to Anthropic's API. The photo and the catalogue are sent to `claude-opus-5-5` with structured JSON output; refusals fall back to another model automatically. Use a key with a spending limit.

## Defaults chosen for open decisions (blueprint section 13)

- A *Cash / Walk-in* customer exists for counter sales.
- GST is per product and split equally into CGST and SGST (intra-state).
- Price: customer special price, else category rate for the customer type, else list price.
- Staff orders confirm straight away; portal orders wait for approval; handwritten orders always go through review.
- Credit limit check warns but does not block (can be changed to "hold for owner approval").
- Confirming reserves what is available and marks the rest short. Reservations older than 48 hours are flagged, not released automatically.
- Lead time is set per product; there is no purchase-order module yet, so receipts are entered directly.
- A *Picked* status sits between picking and packing so verification is recorded.
- Thresholds (review period 30 days, Fast ≥ 60 % of days with sales, Medium ≥ 25 %, safety stock 3 days, buying cycle 7 days) are all editable.

## Not in this MVP

TallyPrime, WhatsApp, marketing automation, automatic purchase orders, advanced forecasting, barcode scanning, multi-warehouse, batch and expiry tracking, real sign-in and a shared server database (data lives in each browser).

## Files

- `index.html` – page shell
- `tokens.css` – LoopShift brand tokens (single source for colours, fonts, radii)
- `manifest.webmanifest`, `assets/` – LoopShift logo lockups (navy and white), app icons and favicon from the brand guide
- `app.css` – layout and components
- `data.js` – sample data generator (seeded, so the same day gives the same data)
- `engine.js` – ordering engine, pricing, inventory ledger and intelligence
- `ui-core.js`, `ui-orders.js`, `ui-ops.js` – screens
