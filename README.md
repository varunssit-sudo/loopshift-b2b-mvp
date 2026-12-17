# LoopShift Commerce: B2B Commerce and Inventory Intelligence (MVP)

A working demo of the MVP scope in the *LoopShift B2B Commerce, Order Processing & Inventory Intelligence* blueprint v1.0 (14 Dec 2026). One codebase serves two editions:

- **Grocery and food service** at the site root (`index.html`): 246 products, 63 customers and 120 days of sample orders and stock movements.
- **School lab supplies** at `/lab/` (`lab/index.html`): chemistry and physics lab supplies for schools.

Each edition is a small profile (`editions/grocery.js`, `editions/lab.js`) plus its own sample data (`data/grocery.js`, `data/lab.js`). Every screen, rule and fix is shared, so a change made once applies to both.

No build step. Open `index.html` through any static host (GitHub Pages here). It works two ways:

- **Demo** (the default, and always one click away): sample data, kept in the browser's local storage. **Configuration → Refresh demo data** rebuilds it up to today. A link ending in `?demo` (`/?demo` for grocery, `/lab/?demo` for lab) opens straight into the demo with no sign-in screen; **Sign in** in the demo's header goes back to the sign-in screen.
- **Signed in with a shared database** (once `config.js` has a Supabase project): people sign in with their email, each business starts empty, and its data is saved to the database where only its members can read it. See [Sign-in and the shared database](#sign-in-and-the-shared-database).

## What's in it

| Area | Screens |
| --- | --- |
| Dashboard | KPIs, order pipeline, 14-day sales, items needing attention, channel mix, handwritten-order accuracy, top movers |
| Orders | All orders, create order (staff desk), review queue (handwritten drafts and portal approvals), order detail with status tracker, GST split and history |
| Handwritten orders | Upload a photo or pick one of three sample notes (English, Hindi and mixed), read by Claude, review every line with confidence bands, correct and learn local names |
| Products | Catalogue (cards or table, CSV import and export), product detail with stock, demand chart, intelligence and ledger, categories, price lists |
| Customers | Profiles with payment terms, credit limit and dues; each customer's own item list (add from the catalogue, remove); pricing with a discount on all items, per-item fixed price or % off; dues and payments with ageing |
| Inventory | Stock overview (available = physical − reserved), adjustments and goods receipts with batch and expiry, movements ledger, reservations, expiry watch |
| Purchases | Vendors, purchase orders built from SKUs (filter by brand and manufacturer, prefilled with cost price, low-stock suggestions), statuses Draft → Sent → Partly received → Received or Cancelled, print / PDF and Excel, receiving adds stock |
| Inventory intelligence | Fast / Medium / Slow / Non-moving classification, ageing, replenishment and action list |
| Warehouse | Visual picking sheets (print or tablet), picking verification with short / extra / unchecked flags, packing records, dispatch and delivery |
| Reports | Sales, orders, inventory and customers, each with CSV export |
| Administration | Company profile (logo, address, phones, email, website, GSTIN, bank details), users, roles, configuration, import data, audit log |
| Documents | Sales order and tax invoice for print or PDF, with the company profile, GST split (CGST + SGST or IGST) and amount in words |
| Customer portal | Switch "Viewing as" to *Customer portal*. The landing page opens with *Order again* (recent orders, one-tap reorder) and *Your items* (added items and past purchases at their last quantities), then the full catalogue |

Marketing and a live TallyPrime connection are later-phase items. Tally data can already be brought in by file (see below).

## Bulk import (Administration → Import data)

Download a template for items, item groups, customers, vendors or Tally orders. Required columns are marked with * and coloured; the second sheet explains every column. Every row is checked before anything is saved: the preview shows which rows are new, which update an existing record and which have errors, and nothing is created until the errors are fixed or those rows are left out.

**Tally assumptions** (please check against your own Tally data):
- Orders come from **sales vouchers**. Best: export the Day Book or Sales Register as **XML** (Alt+E → XML). We read `VOUCHER` entries of type Sales / Sales Order, with `DATE`, `VOUCHERNUMBER`, `PARTYLEDGERNAME`, `NARRATION` and each `ALLINVENTORYENTRIES` line's `STOCKITEMNAME`, `BILLEDQTY` (or `ACTUALQTY`), `RATE` and `AMOUNT`. Cancelled vouchers, credit notes and purchase vouchers are skipped.
- An **Excel** sales register works too, one row per item line, with the voucher number repeated on every line.
- The **ledger name** is matched to a customer by customer code, exact name or the customer's *Tally ledger name*. The **stock item name** is matched by SKU, product name, alias or Hindi name; a close spelling is accepted only when one item clearly fits, and is shown as a warning. Unmatched names are listed as errors so they can be fixed in the file or on the customer / item.
- Quantities like "10 bag" or "25 kg" are understood; a quantity in kg or L is converted to packs. Rates are before GST; an empty rate uses the customer's current price.
- Choose **history** (past invoices: saved as delivered orders, counted as demand, stock not changed) or **open orders** (saved as confirmed orders that reserve stock, at the Tally rate). A voucher already imported is skipped.

**Item pictures in bulk:** either put a picture web address in the *Image URL* column of the items file, or use *Item pictures* and upload image files named by SKU (for example `RIC-003.jpg`). Pictures are made smaller in the browser (at most 400 × 400 pixels) and stored with the item.

## Company profile, credit, items, purchases and pricing

- **Company profile:** name, legal name, logo, address, phones, email, website, GSTIN, PAN, licences, bank and UPI details, invoice and PO prefixes and terms. It shows in the header and on sales orders, invoices and purchase orders. The logo is resized in the browser and kept as an image inside the profile (about 22 KB at most), so it needs no separate file storage; with sign-in it is saved with that business's data.
- **Credit:** each customer has payment terms (due on delivery, or 7 to 90 days) and a credit limit. Dispatch makes the invoice and stores its due date. Outstanding, limit and overdue show on the customer page, on orders and when placing or approving them, with a warning when the limit is crossed. Payments are recorded against the customer and settle the oldest invoices first. Only the owner (or a role given *Credit*) can change terms and limits.
- **Items:** name, SKU, unit, picture, brand, manufacturer, selling price, cost price, minimum selling price, GST, HSN and shelf life; required fields are marked. **Item groups** fill in defaults (unit, GST, HSN, brand, shelf life) and number SKUs from a prefix (for example `TG-001`).
- **Expiry:** each receipt or opening stock can carry a batch and an expiry date; without one, the item's shelf life is used. The *Expiry* screen and the dashboard flag expired stock and stock close to expiry (default 30 days, shorter for short-life items).
- **Opening stock:** quantity, as-of date, batch and expiry on the new item form and in the items template.
- **Pricing order:** fixed price for this customer and item → % off for this item → % off all items for this customer → category rate → selling price. A % price follows the selling price when it changes. No price goes below the minimum selling price: it is held at the minimum and flagged.
- **Purchase orders** are never sent from the app. Print, save as PDF or download Excel, then send it yourself (the *Email vendor* link opens your own mail app).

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
- Lead time is set per product. Receipts can be entered directly or by receiving a purchase order.
- A *Picked* status sits between picking and packing so verification is recorded.
- Thresholds (review period 30 days, Fast ≥ 60 % of days with sales, Medium ≥ 25 %, safety stock 3 days, buying cycle 7 days) are all editable.

## Not in this MVP

A live TallyPrime connection, WhatsApp, marketing automation, automatic purchase orders, advanced forecasting, barcode scanning, multi-warehouse. Tally data comes in by Excel or XML import.

## Sign-in and the shared database

Turned on by filling in `config.js` with a Supabase project's URL and its public key (the publishable key `sb_publishable_...`, or the older *anon* key). With `config.js` empty the site is the plain demo.

**How it works**

- Sign-in is Supabase Auth (email and password). Anyone can create an account, but an account opens nothing on its own.
- The first time, only the email named in `supabase/schema.sql` can set up: it names the first business and becomes the admin, who can add more businesses for either edition.
- An owner adds people on **Users** with a role and gets a one-time **join code** for each (valid 7 days, for that email only, stored only as a fingerprint). The person creates an account with that email and enters the code. Switching someone off or removing them takes effect at once.
- Each business starts empty. The dashboard offers CSV imports for products, customers and opening stock, or loading a LoopShift Excel file.
- Everything a business holds is in the `records` table, one row per product, customer, order, stock movement, special price, learning entry, audit entry and setting. Saves send only the rows that changed. Each save carries the version it started from; if someone else saved in between, nothing is overwritten and the app asks that person to reload.
- Row level security is on for every table. Browsers can only read businesses they belong to, and every change goes through database functions that check membership. Every saved row is also checked against the person's permissions (see below), so a limit holds even if someone gets round the screen.
- Views for reports in Supabase: `v_products`, `v_customers`, `v_orders`, `v_order_lines`, `v_stock_movements`, `v_special_prices`, `v_stock`.
- **Configuration → Download as Excel** saves a copy of everything as a workbook with one sheet per table. Claude API keys stay in each browser and photos of handwritten notes are not stored.

## Users, roles and permissions

The **Owner** is the super user: every permission, and the only one who adds people, changes roles and sets what each person can do. There can be more than one owner.

Everyone else gets what their role allows, or a list of their own. The owner sets both under **Administration**:

- **Users**: add, change or remove a person; pick their role; tick "Choose permissions for this person" to give them their own list.
- **Roles**: see every permission against every role; change a role (it changes for everyone with that role); add a role such as Accountant; put a built-in role back to its standard list; remove a custom role nobody has.

Permissions: dashboard; see orders; create orders and upload handwritten notes; review handwritten orders; change a line price; confirm and approve orders; approve over a credit limit; cancel or reject orders; pick and verify; pack, dispatch and mark delivered; see products; add and edit products; change prices (list, minimum, category rates, customer prices); see customers; add and edit customers and credit limits; see stock; adjust stock and receive goods; inventory intelligence; reports; bulk import; download data; organization profile; configuration; audit logs.

Standard roles (the owner can change them): **Sales desk** – orders end to end except approving over a credit limit, products and prices, customers, seeing stock, reports, import and download. **Inventory manager** – products and prices, stock changes, inventory intelligence, reports, import and download. **Warehouse** – picking, packing and dispatch, seeing stock, download. The customer portal is separate and only ever sees that customer's own account.

Where it is enforced: the menu and buttons hide what a person can't use; the app refuses the action; and, when signed in, the database checks every saved row against the person's permissions (`change_problem` in `supabase/schema.sql`) and refuses anything outside them. Without "confirm and approve", a person's new orders wait in the review queue for someone who has it.

Not covered: every member of a business can read all of that business's data (the screens hide what they don't need). The database checks a credit-limit approval against the credit flag set when the order was made.

**Setting it up**

1. Create a free Supabase project.
2. Open `supabase/schema.sql`, replace `you@example.com` with the owner's email, and run the whole file in the Supabase SQL Editor. It can be run again safely, and should be run again after an update that changes it.
3. In Authentication, switch off **Confirm email** (Supabase's built-in mail only reaches the project's own team and 2 messages an hour; the join code is what proves someone belongs). Turn it back on once you add your own mail service under Authentication → SMTP.
4. In Authentication → URL Configuration, set the Site URL to the site's address and add `<site address>**` to the Redirect URLs.
5. Put the Project URL and the publishable key (or the older anon public key) into `config.js`. Never put the secret or service_role key in the site.

**Limits worth knowing**

- The free plan pauses a project after a week without use; it is restored from the Supabase dashboard with nothing lost.
- Two people saving within the same second means the second one reloads and redoes their last change.
- Password-reset emails reach only the project's team until your own mail service is set up under Authentication → SMTP.

## Files

- `index.html` – page shell
- `tokens.css` – LoopShift brand tokens (single source for colours, fonts, radii)
- `manifest.webmanifest`, `assets/` – LoopShift logo lockups (navy and white), app icons and favicon from the brand guide
- `app.css` – layout and components
- `lab/index.html` – the lab supplies edition (same code, its own profile and sample data)
- `editions/` – what differs per edition: names, examples, units, defaults, the Claude reading prompt
- `data/` – sample data generators per edition (seeded, so the same day gives the same data)
- `config.js` – Supabase project URL and publishable key (empty = demo only)
- `cloud.js` – sign-in, businesses, team and join codes, saving to the database
- `store-records.js` – turns the app's data into database rows and back, and works out what changed
- `store-xlsx.js` – Excel download and loading a LoopShift Excel file
- `supabase/schema.sql` – tables, access rules, functions and report views
- `vendor/` – supabase-js and ExcelJS (MIT), loaded only when sign-in is on
- `engine.js` – ordering engine, pricing, inventory ledger and intelligence
- `ui-core.js`, `ui-orders.js`, `ui-ops.js` – screens
- `ui-org.js` (company profile and documents), `ui-credit.js` (terms, dues, pricing), `ui-items.js` (item form, groups, expiry), `ui-reorder.js` (customer item list and reorder), `ui-po.js` (vendors and purchase orders), `ui-import.js` (bulk import)
- `vendor/exceljs.min.js` – Excel reading and writing (MIT licence), loaded only when needed
