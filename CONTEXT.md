# JD Sales Dashboard - Full Context

> **New session? Read `HANDOFF.md` first** (updated 1/2/27) - current state, how Dominic works, hard rules, file map. This file is the feature-by-feature reference.

- **Live site:** https://jd-sales-consulting.vercel.app/ (dashboard, password-gated) and `/order` (public ordering site)
- **Repo:** `itsjohndoe559/jd-sales-consulting`, auto-deploys to Vercel on push to `main`
- **Stack:** Next.js 14 (App Router, TypeScript), Tailwind, Recharts, Supabase (Postgres + Storage), Resend, Vercel
- **Client:** Jonathan "Johnny" Diaz, JD Sales and Consulting L.L.C. (New Mexico single-member LLC). Customer-facing text says "JD Sales", never "Johnny".
- **Consultant:** Dominic McClelland, MOB Strategies L.L.C. - LLC formation, bookkeeping, and this build. No MOB Strategies branding in the app itself.

---

## 1. Dashboard (internal, behind the login)

Sidebar order: Dashboard, Order Admin, Customer Admin, Transactions, Inventory, P&L, Invoices, Reports, Deductions, Files, JD Sales Bot, then a FINANCIALS button.

- **Login** - one shared passcode (`SITE_PASSCODE`), signed JWT cookie `jd_session` (`lib/session.ts`), enforced by `middleware.ts`.
- **Dashboard** (`/`) - KPI tiles, daily revenue chart, top products, live order card with the open/closed toggle.
- **Add Sale** - header button on every page (`AddSaleContext`), logs a Cash / Digital / Other sale and prints a receipt PDF.
- **Transactions** - full sale log, search (SKU-first), payment-method chips, date range. Edits reverse + re-apply inventory as new audit rows; voids are a soft flag, never a delete.
- **Inventory** - stock levels, inline cost/price edit, "+ Stock", add new SKUs, rename SKU or name (relinks all history), and the per-item **Order Page** panel (see section 3).
- **P&L** - Weekly / Monthly / YTD, all sections on one shared date range, Margin Analysis (By Product / Day of Week / Sales Channel: Cash / Digital / Other).
- **Invoices** - auto-numbered from `JD-0100`, manual Create Invoice, day folders, ZIP export of a day's PDFs.
- **Reports** - daily snapshot (KPIs, P&L table, inventory changes, low stock), PDF download, emailed daily: cron-job.org hits `/api/reports/auto-generate` (exempt from login, authenticated by `REPORTS_CRON_SECRET`), sent through Resend from `jdconsultingllc.org`.
- **Deductions** - recurring + one-time deductions, auto-pulled COGS, month nav. Kept separate from P&L / Reports / Dashboard on purpose.
- **Files** - private document storage (`business-files` bucket, 120s signed URLs).
- **JD Sales Bot** (`/chat`) - Claude Haiku answers sales / inventory / profit questions from a server-built data summary; declines everything else. No saved history. Needs `ANTHROPIC_API_KEY`.
- **Order Admin** (`/order-adminJD`) and **Customer Admin** (`/customer-adminJD`) - see sections 4 and 5.
- **Dark mode** throughout; `.doc-card` stays light so receipts / reports print clean.

## 2. Financials (`/financials`, behind the same login)

Its own shell (`components/financials/FinancialsShell.tsx`) with Dashboard / Ledger / Deductions plus a list of weeks. Math in `lib/financials.ts`, data in `lib/financialsData.ts`. Mirrors the Google Sheet the books started on, so numbers line up with it.

- **Dashboard** - account balances, balance history chart, quick stats, sales totals by week.
- **Weeks** (`/financials/week/<start>`) - same layout as the sheet's tabs: 9/8-9/12 first, then Sun-Sat. Pulls sales from transactions; the "Voided" count per day is typed in by hand (`financial_day_manual`).
- **Ledger** - manual bank ledger (`ledger_entries`), every row typed in, running balances calculated by the site. Accounts are managed in-page (`ledger_accounts`: checking / savings / credit / debit, with a color); falls back to the 4 original accounts if that table is missing.
- **Deductions** - the same tracker as the main site, same data.
- Read-only against transactions / products / inventory; only writes its own tables.
- SQL: `supabase/financials.sql`, `supabase/financials-accounts.sql`.

## 3. Public ordering site (`/order`)

No login. Progress bar MENU / CONTACT / PAYMENT / DELIVERY (the 4th fills when delivered).

- **Menu** - centered "JD Sales Menu" title (search left, OPEN/CLOSED sign right), chips DEALS + 3 categories (`CATEGORY_NAMES` in lib/orders.ts = PENS / VAPES / OTHER; each product picks slot 1-3 via `products.category`), pinned sort button (A-Z, price low-high, high-low). Grid shows photo, tag, price, stepper capped at 10 or stock left. PRICE DROP (deal items, `SALE_BADGE_LABEL`) / "2 FOR $X" badges - both show under the DEALS chip; sold-out items last, greyed.
- **Flavors** - `products.flavors` (one per line) share the SKU's stock and 10 cap. SEE FLAVORS opens a sheet of flavor steppers. Cart keys are `sku::flavor`; sales get one merged line per SKU (`mergeForSale`).
- **Cart** - header icon or bottom View Cart bar opens a cart sheet. Under Checkout: PEOPLE ALSO GET - 3 small photos with prices (no names); tap adds one (or opens flavors). Picks items most often bought in the same orders as the cart (`getAlsoGet()` in lib/ordersData.ts, cached 5 min), topped up with the highest-stock items so it never pushes things that are running low.
- **Personal menu order (12/16/26, `lib/menuRank.ts`, server side in `personalMenu()` in lib/ordersData.ts, sent as `account.menuOrder`)** - one hidden, blended order per logged-in customer, no "For You" sections. Only **delivered** orders count (cancelled, new, accepted and on-the-way orders are ignored). Order: (1) **favorite item** pinned first and glowing yellow = most delivered orders containing it, 30-day fade, ties to the one bought last (`favoriteSku`); (2) **their history**, scored 65% by how often they order it with a 7-day half-life + 35% all-time order frequency (extra units in one order add only 10% each, max +50%, so one big haul can't take over); (3) **everything else** = 80% "customers like you" (item-item cosine similarity over every customer's delivered orders, cached 10 min) + 20% the business order (profit + slow movers). History items that faded below 0.2 drop into group 3 with a strong floor. Deals get no boost of their own. Locked for the visit. Tuning constants at the top of `lib/menuRank.ts`. Customer Admin's "Favorite Item" still uses its own rule (most units, non-cancelled).
- **Browsing signals (12/21/26)** - logged-in customers' cart adds, removals, flavor opens and adds-while-searching go to `menu_events` (`/api/order/events`, batched with sendBeacon, 90-day cleanup, max 400/hr per customer). They feed the ranking with the same 7-day fade (add 3, search 3.5, flavors 1.5, remove -2): discovery = 50% "customers like you" + 50% what they've been browsing; items they keep taking out sink. An account with no delivered orders but browsing still gets a personal order (no favorite glow). **Silent explore slot**: the 4th spot is one in-stock item they've never bought or touched (best 5 candidates, rotates daily), no badge. Constants in `lib/menuRank.ts`.
- **People Also Get (12/21/26)** - related items = 50% bought in the same order + 50% bought by the same customers (the similarity model), nudged toward the customer's personal order, topped up from it, then the most-stocked items.
- **Search (12/21/26)** - item names only (never flavors), typo-friendly (`rankMenuSearch` in lib/search.ts: "frid" finds Fryd, "geekbar" Geek Bar, swapped letters OK); ties follow their personal order. The search box itself looks the same as always (no expand animation - Dominic preferred the original look).
- **2 FOR nudge** - in the cart, an item on a 2 FOR deal with an odd count shows "+ ADD 1 MORE · 2 FOR $X" under it (one tap adds the same flavor).
- **No delivered orders / logged out** - the business order (`getFeaturedOrder()` in lib/ordersData.ts): 60% profit per unit (price - cost) + 40% slow movers (stock vs. units sold in the last 30 days), ranked by percentile; no cost entered = middle profit score. Weights are `FEATURED_PROFIT_WEIGHT` / `FEATURED_SLOW_WEIGHT`. Only SKU order goes to the customer, never cost or stock.
- **Chips, search, sort** - always plain A-Z / search rank / price (no personalization), sold out last.
- **Contact step** - "Where Are We Delivering To?" with a dark mini map. Name + City (dropdown reads "Visalia (FREE)", "Hanford ($25)", cheapest first, always built from `DELIVERY_AREAS`), Address, one contact box (`ContactInput`: Snapchat / Phone / Instagram, Snapchat selected by default; logged-in customers get their own type + contact filled in), Notes (Optional). No ZIP / apt. The disabled button spells out what's missing.
- **Payment step** - emblem tiles; Cash, Zelle, Apple Pay free; Cash App, PayPal, Card +$1 (Card = `Square` in transactions). Green "PAYMENT IS ACCEPTED AT DELIVERY!" notice. Delivering To + Cart summaries with Edit, totals, Confirm Order.
- **Idempotency (12/21/26)** - Confirm Order sends one key per checkout attempt (sessionStorage `jd-order-attempt`); the server returns the same order for a repeat or simultaneous request (`orders.idempotency_key`, unique). Needs `supabase/order-upgrades.sql`; without it ordering still works, just without the guard.
- **Feel (12/21/26)** - sheets slide with interruptible CSS transitions and swipe down from the grabber/header to close; red pill glides between DEALS / category chips; ↓$↑ opens a sort menu that grows from the button (A - Z / PRICE LOW - HIGH / PRICE HIGH - LOW); menu cards rise in after the skeleton; Menu -> Contact -> Payment slide (View Transitions, skipped on iPhone swipe-back); Confirm Order fills as it sends and turns green ORDER PLACED ✓; tabular numbers, larger stepper tap areas, safe-area padding (`viewport-fit=cover` on /order only).
- **Status page** (`/order/<token>`) - "Thanks, <first name>!", polls every 10s, status in green caps, "We Will Text You At <contact> To Confirm!", ANY QUESTIONS + Snapchat. Status-change pop-up + vibrate; "Turn On Order Alerts" gives background notifications while the page is open (`public/order/sw.js`). Not true push. Red BACK TO MENU button, receipt, review card once delivered.
- **Delivery areas** (`DELIVERY_AREAS` in lib/orders.ts, dropdown order): Visalia Free, Goshen Free, Farmersville $10, Tulare $10, Exeter $10, Ivanhoe $10, Lemon Cove $15, Dinuba $20, Orosi $20, Woodlake $20, Hanford $25. Nothing else is deliverable.
- **Open / Closed sign** - `store_status` table, swinging neon sign with "CLICK HERE / FOR HOURS". Open pop-up: "We're Open! / OPEN EVERYDAY / SERVING THE 559" + CUSTOMER SERVICE (Snapchat jd_resellz, (559) 306-6338). Closed: "JD Sales Will Be Back <time>". **Closed does NOT block ordering** - Johnny stacks orders while out. Toggled from the dashboard card or Order Admin with an optional back-at time; reopens itself after it. /order polls `/api/order/store` every 15s.
- **Shop contact** - Snapchat `jd_resellz` + (559) 306-6338 (`SHOP_SNAPCHAT` / `SHOP_PHONE`). The shop has no Instagram; Instagram exists only as a customer contact option.
- **Seasonal theme** - `HOLIDAY_THEME` in lib/orders.ts (currently `'newyear'`, which has switched itself off after Jan 1 2027 - no theme shows now): `'newyear'` (12/27/26 - 1/1/27: gold twinkling stars strip, gold party hat on the J, shimmering gold progress bar; canvas fireworks BEHIND the page content (`Fireworks.tsx`) that only start once the menu has loaded (`jd-menu-ready` event) and sleep when the tab is hidden; a countdown panel at the top of the menu (`NewYearCountdown.tsx`: NEW YEAR 2027 + red LED DAYS/HRS/MIN/SEC to midnight Jan 1 Pacific, pulses the last minute, shakes the last 10s, then HAPPY NEW YEAR 2027 + a 12s fireworks finale); no confetti; switches itself off after Jan 1 Pacific via `NEW_YEAR_THEME_ENDS`), `'christmas'` (lights, snow, Santa hat, candy-cane bar - kept for next year), or `null`. Code in `components/order/Holiday.tsx` + `NewYearCountdown.tsx`.
- **Copy rules** - Title Case or ALL CAPS (bottom-button prompts like ADD ITEMS TO GET STARTED, NEED ..., CHOOSE PAYMENT are ALL CAPS), no filler subtext.
- **Security** - middleware exempts only `/order`, `/order/...`, `/api/order`, `/api/order/...` (exact). The server recomputes every price, fee and total. The menu never exposes cost, internal names or real stock (capped at 10). Honeypot + per-phone and global rate limits.

### Product order-page fields (Inventory > item > Order Page)
`tag` (menu name, falls back to `name`), `image_url` (public `product-images` bucket, resized to 1000px in the browser), `deal` + `old_price` (crossed-out price when deal is on and higher), `show_on_order`, `category` (1-3), `flavors`, `bundle_price` (2 For). Component: `components/OrderPageForm.tsx` -> PATCH `/api/products`.

### Pricing and 2 For bundles
- `priceCart(lines)` (lib/orders.ts) is the one pricing function, shared by client and server.
- Original = full price (`old_price` if on sale). **Holiday Sale** = (old - price) x qty. **Bundle Deal** = per SKU, floor(qty/2) x (2 x price - bundle_price), only when the bundle beats 2x price (`validBundle`). Pairs count across flavors; an odd one out is normal / sale price.
- `quoteOrder(items, city, method, bundleDiscount)` adds delivery + $1 payment fee.
- Orders store `discounts` jsonb. Cart, payment step, receipt, email and admin card show Subtotal (full), each discount, then Delivery / Fee / Total. Labels: `SALE_DISCOUNT_LABEL` / `BUNDLE_DISCOUNT_LABEL`.
- Logged sales split bundled pairs into their own line at bundle price / 2 so the transaction total equals what was paid.

## 4. Order Admin and accounting

- **`/order-adminJD`** - header: "Orders" + Live + Order Page link on the left, store switch on the right (compact on phones). Pipeline strip: Needs Action / Accepted / On The Way / Delivered Today with "$X DAILY SALES" (items subtotal of orders delivered today). Tabs "Active Orders" / "Completed". Active orders are grouped by status (Needs Action first).
- **Order card** (compact on purpose - Dominic checks it on iPhone), top to bottom: red NEW CUSTOMER banner for first-timers; **tier chip + name + contact-app icon + number/@handle** on one line (SOLD chip on the right once logged), address under it, Call / Text / Snap / Instagram / Directions buttons, notes callout; **order details** (dark receipt box: items, subtotal, discounts, delivery, fee, Total, then `Order #` + payment emblem + method at the bottom of the box); **status flow** tracker (Received -> Accepted -> On The Way -> Delivered with times) with the waiting timer centered under it (amber 20m, red 45m); **actions**. No status pill on the card (the tracker shows it). Actions: new orders = **Accept Order** (3/4 width) + **CANCEL** (1/4); accepted = I'm On The Way + Delivered shortcut; on the way = Mark Delivered. ⋯ menu = Copy Customer Link, Cancel Order (only when not new), Delete Order (removes the order record only; a logged sale stays).
- **Completed tab** - compact rows: customer name + tier, status, contact (+ review stars), date with a city bubble under it, total; tap a row to expand the full card.
- **Live updates** - `hooks/useLiveOrders.ts` polls every 8s while visible and instantly on focus / return. `/api/orders` (open) and `?scope=all`.
- **Becomes a sale** on I'm On The Way (or Delivered straight from Accepted) via `recordSale()` (lib/sales.ts, shared with Add Sale): transaction + stock deduction + paid invoice. Cancelling after that voids the transaction and returns the stock.
- **Fees** - transaction total is product-only; delivery + payment fees go on the invoice as `shipping`, so they never hit P&L / Reports / Financials revenue.
- **Stock** - available = on hand (`getOnHand()`, sum of `inventory_adjustments.change`) minus units in open orders not yet logged.
- **NEW CUSTOMER** (big red) on admin cards, the dashboard card and the new-order email when the customer has never had an order delivered (`markNewCustomers()`).
- **Cancel reasons** - Changed Item / Not Verified / Other (`CANCEL_REASONS`); Not Verified is pre-selected for new customers. Customer sees "YOU ARE NOT VERIFIED / Please Have Whoever Sent You The Website Message JD Sales ASAP!" for Not Verified, otherwise "YOUR ORDER HAS BEEN CANCELLED" + PLACE ANOTHER ORDER.
- **New-order email** - `lib/orderEmail.ts`, branded HTML + plain text, to `ORDER_NOTIFY_EMAILS` (falls back to `REPORT_EMAIL_RECIPIENTS`).

## 5. Customer accounts and Customer Admin

- **Accounts** = contact + name, no passwords. Key is `customers (contact_type, contact)`: phone = 10 digits, handles = lowercase without @. Created on a contact's first order (`upsertCustomerForOrder`), which also logs them in.
- **Login** - pulsing red LOG IN pill in the header -> pick Phone / Instagram / Snap. Not found -> "NO ACCOUNT FOUND / Place An Order To Make One!". Logged in = httpOnly `jd_customer` cookie (1 year, separate key/audience from `jd_session`). Red LOG OUT at the bottom of the menu. Max 10 failed lookups per IP per hour (`login_attempts`).
- **Profile card** - avatar (upload, 400px crop, `customer-avatars` bucket) or initial, name, contact, order count + VIEW PAST ORDERS (up to 50, each with ORDER AGAIN). Card shows the latest order only.
- **Privacy** - account view returns only name, contact, count and orders (total, tags, status, date, link). Addresses are never pre-filled. Opening an order from the account (`?a=1`) on another device shows city only.
- **`orders.phone`** stores `5595551234`, `ig: name` or `snap: name` (`contactString` / `parseContactString` / `contactLabel`).
- **Customer Admin** (`/customer-adminJD`, `lib/customerStats.ts`, `components/CustomersClient.tsx`) - tabs Customers / Trends. Customers tab: metrics bar (Customers, Repeat Customers, Avg Order, Customer Sales), How They Reach Us, Top Items + Top Cities (top 3 with a "See Top 10" button; stats send 10), Reviews (overall rating + count, cards collapsed behind "View Reviews", newest 20), then the directory: tier filter pills with counts, search, sort (Top Spenders / Most Orders / Last Ordered / Newest), rows that expand into details, contact buttons and recent orders.
- **Tiers** (`lib/tiers.ts`, assigned in `lib/customerStats.ts`): VIP = top 5 spenders + top 5 by orders (customers with a delivered order), REGULAR = 3+ orders, NEW = no delivered order, NOT VERIFIED = cancelled as Not Verified and never delivered. Everyone else has no tier. Chip next to each name; tier chips with counts above the list filter it. Also shown on Order Admin cards and the dashboard order card (`markTiers()` in lib/ordersData.ts, cached 60s, same rule via `computeTiers()`); the NEW chip is skipped there when the red NEW CUSTOMER flag is already showing. Chip component: `components/TierChip.tsx`.
- **Trends tab** (`components/CustomerTrends.tsx`, data `lib/customerTrends.ts`, math `lib/trendsMath.ts`): range Today / 7 / 30 / 90 Days / All Time, grouped Hourly / Daily / Weekly / Monthly, filter by tier. KPI tiles with change vs the previous same-length period (revenue, profit + margin, orders, avg order, customers + new, returning revenue %, delivery + fees, cancel rate, typical delivery time, rating, per customer), Highlights (best day, biggest order, peak hour, best weekday, hottest item, top customer, order streak, repeat within 30 days), metrics bar (click a metric to chart it) with an area chart + dashed previous-period line, new vs returning revenue, day x hour heatmap, by hour, by day of week, revenue by tier, Most Profitable Customers, Items (profit, margin, rebuy rate), Cities, How They Pay, Loyalty, Delivery Speed. All computed in the browser from one compact row per order (no addresses). Profit = items paid minus current item cost; items with no cost are left out. Delivery + payment fees are shown on their own, not in revenue.
  - **Custom window (1/2/27, `components/TrendsWindow.tsx`):** a "Custom" tab after All Time opens a Choose Dates sheet (bottom sheet on iPhone): pick a length (1 / 7 / 30 / 90 Days: tap the first day) or "Start + End" (tap the first then the last day), plus "Whole Month". The toolbar date control `‹ Dec 1 – Dec 7 ›` slides any window one length earlier or later; tapping the dates opens the sheet. Clamped to 9/8/2026 (`EARLIEST_DATE`) through today, Pacific days only. The comparison is always `previousDates()` (same-length window right before); an amber note shows when that window starts before the first order. Picking dates that equal a preset (last N days ending today) switches back to that preset tab. Groupings follow length via `groupsForDays()` (same answers as `GROUPS_FOR` for 1/7/30/90). Presets and the default (30 Days vs the 30 before) work exactly as before.
  - **Pick what it's compared to (1/2/27):** a second toolbar pill `‹ vs Nov 24 – Nov 30 › ✕` sets the compare window on its own. It's always the same length as the main dates (so the chart lines up day by day), but it can be any past dates. The arrows slide it one length at a time; tapping it opens a blue "Compare To" sheet (quick picks Right Before / 2, 4, 8 Weeks Before / Year Before, or tap the first day; the main dates have red dots); ✕ goes back to right before. A hand-picked compare window sticks while you slide the main dates, and resets to right before when the length changes (or on All Time, which has no compare). When it's hand-picked, the chart's dashed line is labeled with those dates and a **Side By Side** table shows both windows' numbers (revenue, profit, margin, orders, customers, new customers, avg + median order, items, discounts, delivery + fees, cancel rate) with ▲▼. Every ▲▼ on the page uses the picked window. State: `compare` in `CustomerTrends.tsx`; UI in `TrendsWindow.tsx` (`WindowBar`, `WindowPicker` with `compareFor`, `CompareTable`).
  - **Deeper panels (1/2/27, `components/TrendsDepth.tsx`, math at the bottom of `lib/trendsMath.ts`):** Repeat Customers (repeat rate, avg days between orders, new-customer share, new who came back, cohort retention table by first-order month, all-time), per-order tables under When They Order (orders per day, avg order, items per order by time of day and weekday), Order Size (median vs average, 2+ items, attach rate = 2+ different items, size histogram, most bought together pair), Revenue Concentration (top 10% share, customers making up half, top 10 / next 40 / bottom 50), Items + Cities rows get a ▲▼ revenue vs previous pill, a tiny revenue line and (items) "In X% Of Orders", plus "Sold Last Period, Not This One", Cancel Reasons (Changed Item / Not Verified / Other, count, share, item $, previous count), Discounts + Fees (Holiday Sale and Bundle Deal $ and % of revenue, discounted order share, avg with/without discount, delivery and payment fees split). Per Customer, Rating and Items Per Order tiles now have ▲▼ too. `TrendOrder` gained `cancelReason`, `saleDiscount`, `bundleDiscount` (from existing columns - no SQL).

## 6. Reviews

- Delivered orders show "How Was Your Order?" - 1-5 stars + optional feedback. One per order (`order_reviews`), only through the order's private link, only once delivered.
- 1-2 stars email ORDER_NOTIFY_EMAILS right away ("LOW REVIEW").
- Shown on Order Admin delivered cards and in Customer Admin. `lib/reviews.ts`, `components/order/ReviewCard.tsx`.

---

## 6b. Admin look (12/15/26, whole dashboard 12/16/26)

- **Every internal page now uses one UI kit:** `components/admin/ui.tsx` + the `.panel` surface in `globals.css`. That covers the sidebar/top bar, login, Add Sale, Dashboard, Order Admin, Customer Admin (+ Trends), Transactions, Inventory, P&L, Invoices, Reports, Deductions, Files, JD Sales Bot and all of Financials. Reuse the kit for any new admin UI; don't hand-roll buttons, inputs, modals or tables. Printable docs (`.doc-card`, Receipt, ReportView, lib/pdf.ts) stay light and are not part of the kit.
- **Kit pieces:** Icon (inline SVG set), Panel, PanelHeader, PageHeader, LiveDot, Segmented, Tabs, Switch, Menu/MenuItem, DeltaPill, Sparkline, MeterBar, Avatar, EmptyState, plus (12/16) Button / IconButton, Input / Select / Textarea / Field, SearchInput, Chip (filter pill), StatPill (tones green/red/amber/blue/gray/purple), MetricsBar + Metric (one-row stats split by hairlines; `KpiTile` renders as a Metric cell inside a MetricsBar, or as its own small panel), TableWrap, SectionTitle, ShowMore, Notice (callout), Modal (bottom sheet on phones, centered on desktop), LegendDot, Toolbar (sticky bar under the 57px top bar).
- **`components/admin/styles.ts`** holds the plain constants: `btnCls()`, `inputCls` / `inputSmCls`, table classes `tableCls` / `thCls` / `tdCls` / `trCls`, chart styling `CHART` (red money, green profit, blue/orange comparisons, grid/axis), `chartTip`, `barCursor`, `axisProps`. ui.tsx re-exports them for client files. **Server components (app/**/page.tsx without 'use client') must import these from `styles.ts`, not `ui.tsx`** - a constant imported from a 'use client' module into a server file arrives as a client reference and renders as "[object Object]".
- Shared bits restyled on the kit: `SearchBar` (SearchInput), `FilterChips` (Chip), `KpiTile` (Metric), `MonthSelect` (Select), `GranularityTabs` (Segmented), `Sidebar` (grouped nav with icons, exports the `JdMark` logo), `AppShell` (57px blurred top bar), `FinancialsShell`.
- Status colors live in `STATUS_STYLE` (components/OrdersClient.tsx): new red, accepted amber, on the way blue, delivered green. Order cards have a Received -> Accepted -> On The Way -> Delivered tracker with times, a waiting timer (amber at 20m, red at 45m), a red NEW CUSTOMER banner, a colored main button per step and a ⋯ menu. See section 4 for the current card layout.
- Store open/closed (`components/StoreStatusToggle.tsx`, props `compact` for the dashboard card, `header` for the Orders title row) is an iOS-style switch; closing opens a picker with Back In 30 Min / 1 Hour / 2 Hours / Tomorrow 10 AM / No Time or a custom time.
- Trends uses a Shopify-style metrics bar (click a metric to chart it, sparklines, % vs previous period) with a dashed previous-period line on the main chart. Comparisons are hidden when the previous window had no orders. New Trends panels (TrendsDepth.tsx, TrendsWindow.tsx) use the same kit: Panel/PanelHeader, DeltaPill, MeterBar, Chip, Modal, CHART/chartTip.
- Small layout changes from the 12/16 restyle (same data): Invoices day folders open in place (`?day=` = the open folder) with the ZIP button on the open day's header; ledger row edits open in a Modal; Add SKU, Create Invoice, Add Deduction and Upload File are Modals; Inventory "Order Page" checkboxes are Switches and category is a Segmented control.

## 7. Architecture rules (learned the hard way)

- **`force-dynamic`** - every API route / page reading Supabase needs `export const dynamic = 'force-dynamic'` and `revalidate = 0`, or Next caches empty responses forever. `lib/supabase.ts` also forces `cache: 'no-store'`.
- **Timezone** - everything is `America/Los_Angeles` (`BUSINESS_TIMEZONE`). Day boundaries go through `businessDayRange()`, `businessDateStr()`, `todayInBusinessTz()` in `lib/format.ts`. Never raw `new Date(y, m, d)`; every past date bug came from reimplementing this.
- **One date range per page** - multiple sections on one page share one range computation.
- **Channels** - `channelFor3()` (lib/format.ts) is the only Cash / Digital / Other classifier. Chart colors are keyed by name (`CHANNEL_COLORS`), never by array position.
- **Search** - any search / autocomplete uses `matchScore()` / `rankBySkuThenName()` from `lib/search.ts` (exact SKU > SKU starts-with > SKU contains > name starts-with > name contains).
- **SKU renames** - `inventory_adjustments.sku` has an FK with `ON UPDATE CASCADE`; `transactions.items` / `invoices.items` are JSONB, so renames also call `relinkHistoricalItems()`.
- **Partial PATCH** - guard against empty updates (`.update({}).single()` throws).
- **Mobile new tabs** - open the tab synchronously on click, then fill it in after the `await`, or it gets popup-blocked.
- **Supabase** - service-role key, server-side only; RLS on with no public policies (intentional).
- **PDFs** - client-side `lib/pdf.ts` (html2canvas + jsPDF) with px->pt conversion.
- **Env var check** - `lib/supabase.ts` rejects non-ASCII characters in env vars (a pasted smart quote once crashed `fetch`).
- **Separation** - JD Sales numbers never mix with Dominic's other businesses (House Junkies, Ulloa Investment Group, Quick Cars, etc.), and MOB Strategies' billing to Johnny is tracked separately from JD Sales' P&L.

## 8. Business background

- **Books start 9/8/2026** - earliest valid date anywhere (reports, date pickers, Financials weeks).
- **Banking:** Bank of America "The Vault" (savings, owner draws only), Tucoemas Credit Union "The Sweep" (operating), Chase "The Digital Wallet" (Zelle / Cash App / PayPal / Apple Pay landing, swept to the Vault weekly).
- **Sales decode** (from Johnny's texts): one code + one total -> qty = total / unit price; several codes on one line -> one of each, checked by summing.
- **Supplier flow:** Alibaba (sourcing), WhatsApp (communication / invoices), business PayPal tied to the Tucoemas Sweep account.
- **MOB Strategies documents** (not the dashboard): letterhead, navy / orange, memo block (To / Date / From / Re), KPI tiles, numbered sections, no em dashes.

## 9. Not built yet (ask Dominic before starting)

- Permanent in-site **Consultant Report** date-range generator. A one-off version was delivered as a PDF for 9/8-9/25/26 (Python / pandas / weasyprint from exported CSVs); Dominic wants it in the site eventually.
- **Square invoice integration** - send a Square invoice on Accept / On The Way, mark paid via webhook.
- **Customer text-message updates** (true push isn't possible on iPhone outside home-screen web apps).

## 10. SQL files (`supabase/`, all safe to re-run)

| File | Adds |
|---|---|
| `schema.sql` | Products, transactions, inventory, invoices, reports, deductions, files, SKU FK with `ON UPDATE CASCADE` |
| `orders.sql` | Orders |
| `products-order-page.sql` | Product tag / photo / deal / old price / show on order / category / flavors, store status |
| `customers.sql` | Customer accounts, avatars, login attempts, links past orders |
| `reviews.sql` | Order reviews |
| `financials.sql` | Ledger entries, manual day counts |
| `financials-accounts.sql` | Ledger accounts |
| `bundles.sql` | `products.bundle_price`, `orders.discounts` |
| `order-upgrades.sql` | `orders.idempotency_key` (unique), `menu_events` (browsing signals) |
