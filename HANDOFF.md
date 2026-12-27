# HANDOFF - Start Here (updated 12/16/26)

This is the entry point for a new Claude Code session on the JD Sales dashboard. Read this file first, then `CONTEXT.md` for the full feature-by-feature reference.

- **Repo:** `itsjohndoe559/jd-sales-consulting`, deployed on Vercel, auto-deploys from `main`.
- **Live:** https://jd-sales-consulting.vercel.app/ (dashboard, password-gated) and `/order` (public ordering site).
- **People:** Dominic (MOB Strategies) is the consultant and the person you're talking to. The client is Johnny Diaz of JD Sales. Customer-facing text says "JD Sales", never "Johnny".
- **Stack:** Next.js 14 App Router + TypeScript + Tailwind, Supabase (service-role key, server-side only), Resend email, Vercel.

---

## 1. Current state

- GitHub `main` is the source of truth (run `git log -5` to see the latest). `npm run build` passes clean. Pushing straight to `main` worked all session on 12/14-12/15 (the old 403 is fixed).
- **Pending SQL: `supabase/order-upgrades.sql`** (12/21 - idempotency key + `menu_events`). Everything works without it, but double-tap protection and browsing-based ranking only turn on once it's run.
- **Previously no pending SQL.** Everything shipped 12/14-12/15 needed no database changes. Possibly un-run: `bundles.sql` (if bundle discounts aren't saving on orders, re-run it; it's safe to re-run).
- **Shipped 12/14-12/15/26** (details in CONTEXT.md):
  - Docs rewrite (CONTEXT.md, README, this file).
  - **Christmas theme** on `/order` (lights, snow, Santa hat, candy-cane progress bar). Now `HOLIDAY_THEME = 'newyear'` (turns itself off after Jan 1); set `'christmas'` next December.
  - Shop phone is now **(559) 306-6338**. Sale items show **PRICE DROP** (chip is still DEALS).
  - City dropdown reads "Visalia (FREE)" / "Hanford ($25)", cheapest first, built from `DELIVERY_AREAS`.
  - **Smart menu:** logged-in customer's #1 item glows yellow; first load (no filter/search/sort) is curated: favorite, then their past buys, then a profit + slow-mover order (`getFeaturedOrder()`). Any chip/search/sort = plain A-Z / price.
  - **PEOPLE ALSO GET** row in the cart under Checkout (bought-together, topped up with highest-stock items).
  - **Customer tiers** (VIP / REGULAR / NEW / NOT VERIFIED) on Customer Admin, Order Admin and the dashboard order card.
  - **Customer Admin Trends tab** (range, hourly/daily/weekly/monthly, tier filter, metrics bar, heatmap, leaderboards, items, cities, loyalty, delivery speed, profit per customer).
  - Fixed "Last Order" Today/Yesterday to use Pacific calendar days (`relativeDay()` in lib/format.ts).
  - **Visual overhaul** of Order Admin, Customer Admin, Trends, the store open/closed switch and the dashboard order card (shared kit `components/admin/ui.tsx`). Dominic loves this look - match it for any new admin work.
  - Last tweaks (12/15): store switch sits right of the Orders title; "Active Orders" tab; compact order cards in this order: tier + name + contact (address under) -> order details box with Total and Order # + payment at its bottom -> status flow tracker with timer -> Accept Order 3/4 + CANCEL 1/4 on new orders (Copy Link / Delete in ⋯); no status pill on cards; "$X DAILY SALES"; completed rows show name + tier and a city bubble; Customer Admin top items/cities show top 3 with "See Top 10"; reviews collapsed behind "View Reviews".
- **Shipped 12/16/26 - whole-dashboard redesign (visual only, no data/math/API changes):** every internal page now uses the admin kit (Dashboard, Transactions, Inventory, P&L, Invoices, Reports, Deductions, Files, JD Sales Bot, all Financials pages, plus sidebar / top bar / login / Add Sale). New kit pieces: Button, IconButton, Input / Select / Textarea / Field, SearchInput, Chip, StatPill, MetricsBar + Metric, TableWrap, SectionTitle, ShowMore, Notice, Modal, LegendDot, Toolbar, and server-safe constants in `components/admin/styles.ts` (btnCls, inputCls, table classes, CHART, chartTip, axisProps). See CONTEXT.md 6b.
- **Shipped 12/16/26 - personal menu algorithm on /order** (`lib/menuRank.ts`): delivered orders only (fixes cancellations / pending orders skewing it), favorite pinned first + glowing (most delivered orders, 30-day fade), then their history by order frequency with a 7-day fade, then a hidden 80/20 blend of "customers like you" (item similarity) and profit + slow movers. Logged out / no delivered orders = business order as before. Chips/search/sort stay A-Z. See CONTEXT.md section 3.
- **Shipped 12/21/26 - /order level-up:** idempotency key on Confirm Order; browsing signals (`menu_events`) + silent explore slot in the personal menu; smarter People Also Get; typo-friendly item search (search box look unchanged); "+ ADD 1 MORE · 2 FOR $X" cart nudge; UI: swipe-to-dismiss interruptible sheets, gliding filter pill, sort menu from its button, skeleton handoff, step view transitions, progress Confirm Order button, tabular numbers / tap areas / safe areas. Dominic said NO to: the search-bar expand animation, an order ETA on the status page (built 12/21, removed same day at his request), balanced headlines, stale-while-revalidate, blurred image placeholders, undo toasts, Run It Back, low-stock push-down, admin deal suggestions, SMS login codes, a heart/save button. See CONTEXT.md section 3.
- **Dominic's direction:** he does ZERO customer outreach (JD Sales is exclusive - don't propose win-back / reminder features). He doesn't want popular/"hot" badges or pushing best sellers (he sometimes wants hot items to slow down). Keep Trends as is - he loves it.

## 2. How Dominic works (follow these)

- **Direct and informal.** Skip preamble, do the work, then report briefly. Don't ask him things you can decide; state the assumption instead.
- **Shipping code:** he wants finished work on `main` without being asked ("BRO STOP DOING THAT PUSH TO MAIN"). If pushing fails (it did with a 403 for the last several sessions), **give him the changed files as a zip that keeps folder paths** so he can drag them into GitHub's "Add file > Upload files" on the repo root and commit to main. Only include files that changed.
- **SQL:** always paste SQL directly in the reply as a copy-paste code block (he runs it in the Supabase SQL Editor). Also save it to `supabase/<feature>.sql`, written to be safe to re-run (`if not exists` etc.).
- **Test before handing over.** Type-check (`npx tsc --noEmit`) and build (`npx next build`). For UI, run `next dev` with dummy env vars (`NEXT_PUBLIC_SUPABASE_URL=http://localhost:1 SUPABASE_SERVICE_ROLE_KEY=x SITE_PASSCODE=x SESSION_SECRET=<32+ chars>`) and screenshot with Playwright. `/order` is client-only: mock `/api/order/menu`, `/api/order/account`, `/api/order/store` with `page.route()`. Admin pages are server-rendered from Supabase, so make a temporary `app/zz-<name>/page.tsx` that renders the client component (e.g. `OrdersClient`, `CustomersClient`) with fake data, exempt `/zz-` in `middleware.ts`, and mock `/api/orders` + `/api/store-status`. Delete the test page, restore middleware and delete `.next/types/app/zz-*` before shipping. Send him phone-size screenshots (he checks on iPhone).
- **Copy rules for the customer site:** Title Case ("Like This") or ALL CAPS for prompts/status text, no filler subtext, no em dashes in client docs (use a hyphen).
- **Shop contact:** Snapchat `jd_resellz` and phone (559) 306-6338 (`SHOP_SNAPCHAT` / `SHOP_PHONE` in lib/orders.ts). The shop has no Instagram; Instagram exists only as a *customer* contact option at checkout/login.

## 3. Hard rules

- **Never mix JD Sales' numbers with Dominic's other businesses** (House Junkies, etc.). The Supabase MCP connector in these sessions is linked to a House Junkies project ("housejunkies-site") - that is NOT JD Sales. Don't query or modify it. There is no direct DB access to JD Sales from the sandbox; Dominic runs SQL himself.
- **Customer privacy:** accounts have no passwords, so never pre-fill addresses and never expose a street address through the account view.
- **Public surface:** middleware only exempts `/order`, `/order/...`, `/api/order`, `/api/order/...` (exact matches). Admin pages `/order-adminJD`, `/customer-adminJD` and APIs `/api/orders`, `/api/products`, `/api/store-status` need the `jd_session` cookie. The server recomputes every price, fee and total; never trust client prices.
- **New API routes reading Supabase** need `export const dynamic = 'force-dynamic'` (and `revalidate = 0`).
- **Dates:** business timezone is America/Los_Angeles; use helpers in `lib/format.ts`, never raw `new Date(y,m,d)`.
- **Don't put the user's personal info** (email etc.) in any external request.

## 4. Where things live (order system)

| What | Where |
|---|---|
| Constants: delivery areas/fees, payment options + fees, categories (`CATEGORY_NAMES` = PENS / VAPES / OTHER), contact helpers, cancel reasons, `priceCart` / `quoteOrder` / `mergeForSale`, bundle + discount labels | `lib/orders.ts` |
| Order data access: available stock, orders list, `toPublicOrder`, `markNewCustomers` | `lib/ordersData.ts` |
| Inventory on-hand (sum of `inventory_adjustments.change`) | `lib/data.ts` `getOnHand()` |
| Logging a sale (transaction + stock deduction + invoice) | `lib/sales.ts` `recordSale()` |
| Customer accounts / cookie | `lib/customers.ts`, `lib/customerStats.ts` |
| Reviews | `lib/reviews.ts`, `components/order/ReviewCard.tsx` |
| New-order + low-review emails | `lib/orderEmail.ts`, `lib/emailService.ts` |
| Public order page (menu, cart, contact, payment) | `components/order/OrderForm.tsx` |
| Order status / receipt page `/order/<token>` | `components/order/OrderStatusView.tsx` |
| Shared order UI (OPEN/CLOSED sign, ContactInput, Stepper, Sheet, PayAtDeliveryNotice) | `components/order/OrderUI.tsx`, `OrderChrome.tsx` |
| Public APIs | `app/api/order/route.ts` (place order), `menu/`, `store/`, `account/`, `[token]/` (status + review) |
| Order Admin page (cards, tracker, status colors `STATUS_STYLE`, `StatusPill`) | `components/OrdersClient.tsx`, API `app/api/orders/` + `[id]/` |
| Dashboard order card | `components/OrderAdminPreview.tsx` |
| Customer Admin page (Customers tab) | `components/CustomersClient.tsx`, data `lib/customerStats.ts` |
| Customer Admin Trends tab | `components/CustomerTrends.tsx`, data `lib/customerTrends.ts`, math `lib/trendsMath.ts` |
| Customer tiers (rule `computeTiers`, labels) | `lib/tiers.ts`, chip `components/TierChip.tsx`, order admin `markTiers()` in `lib/ordersData.ts` |
| Admin UI kit (Panel, Segmented, Tabs, Switch, Menu, Button, Field/Input/Select, Modal, MetricsBar, StatPill, Chip, Notice, Icon, ...) - used by every dashboard page | `components/admin/ui.tsx`, server-safe constants (btnCls, inputCls, table classes, CHART / chartTip) in `components/admin/styles.ts`, `.panel` in `app/globals.css` |
| Smart menu: personal order (math `lib/menuRank.ts`, server `personalMenu()` -> `account.menuOrder` via `accountView()`), business order `getFeaturedOrder()`, People Also Get `getAlsoGet()` | `lib/ordersData.ts`, `app/api/order/menu/route.ts`, `lib/customers.ts` |
| Seasonal theme (New Year / Christmas) | `components/order/Holiday.tsx`, `NewYearCountdown.tsx`, `HOLIDAY_THEME` in `lib/orders.ts` |
| Inventory "Order Page" panel (tag, photo, show on /order, deal + old price, 2 For bundle, category, flavors) | `components/OrderPageForm.tsx` (used by `components/InventoryTable.tsx`, mobile + desktop) -> PATCH `app/api/products/route.ts` |
| Open/closed sign | `lib/storeStatus.ts`, `components/StoreStatusToggle.tsx`, `/api/store-status` |
| Live polling for admin | `hooks/useLiveOrders.ts` |
| SQL migrations | `supabase/*.sql` |

**Pricing in one paragraph:** `priceCart(lines)` (lib/orders.ts) is shared by the client and the server. Original = full price (old_price if on sale). "Holiday Sale" discount = (old - price) x qty. "Bundle Deal" = for each SKU, floor(qty/2) x (2 x price - bundle_price), only if `validBundle` (bundle cheaper than 2x current price). Pairs count across flavors. `quoteOrder(items, city, method, bundleDiscount)` adds delivery + $1 payment fee. Orders store `discounts` jsonb; displays show Subtotal (full) then each discount, then Delivery / Fee / Total. Delivery and payment fees go on the invoice as shipping, not into revenue.

## 5. Common recipes

**Remove stock** (swap SKU and amount):
```sql
insert into inventory_adjustments (sku, change, reason, note)
values ('PH', -8, 'manual', 'Stock removed');
```
**Check stock:**
```sql
select sku, sum(change) as on_hand from inventory_adjustments where sku = 'PH' group by sku;
```
- **Change delivery cities/fees:** `DELIVERY_AREAS` in lib/orders.ts.
- **Change category names:** `CATEGORY_NAMES` in lib/orders.ts.
- **Change who gets order emails:** `ORDER_NOTIFY_EMAILS` env var in Vercel (falls back to `REPORT_EMAIL_RECIPIENTS`), then redeploy.
- **Change the site password:** `SITE_PASSCODE` env var in Vercel, then redeploy.

## 6. Environment variables (Vercel)

`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SITE_PASSCODE`, `SESSION_SECRET`, `ANTHROPIC_API_KEY` (chat page), `RESEND_API_KEY`, `RESEND_FROM_ADDRESS`, `REPORT_EMAIL_RECIPIENTS`, `REPORTS_CRON_SECRET`, `ORDER_NOTIFY_EMAILS`. See `.env.example`.

## 7. Sandbox gotchas from past sessions

- **GitHub push 403:** fixed as of 12/14 (pushes to `main` worked). If it comes back, the session's GitHub access needs the Claude GitHub App installed on the `itsjohndoe559` account and GitHub connected at claude.ai. Don't burn turns retrying; deliver the zip.
- Bash heredocs containing `rm`-like text or odd quoting can trip a safety check; write files with the Write/Edit tools or a Python script instead.
- `rm` with globs gets blocked by a safety check; delete explicit paths.
- If you add a temporary test page, also temporarily exempt it in `middleware.ts`, and remove both before shipping. Stale `.next/types/...` dirs for deleted pages break `tsc`; delete those specific dirs.
- Playwright and Chromium are pre-installed; don't reinstall.
- **Screenshotting server-rendered pages without test pages:** run a tiny fake PostgREST (a Node http server answering `GET /rest/v1/<table>` with fake JSON rows, honoring `offset`/`limit`, `order` and `eq/in/is/gte/lte` filters, and returning one object when the Accept header asks for `vnd.pgrst.object`). Point `NEXT_PUBLIC_SUPABASE_URL` at it, log in with `POST /api/login {passcode}` from Playwright, and every real page renders with fake data. Used on 12/16 for the whole-dashboard screenshots.
- Worktree agents can start from an older commit than your branch; have them `git merge <your commit>` first.

## 8. Ideas discussed but not built

- Square invoice integration (send a Square invoice on Accept / On The Way, mark paid via webhook).
- Customer text-message status updates (true push isn't possible on iPhone outside home-screen web apps).
- Permanent in-site "Consultant Report" date-range generator (see CONTEXT.md section 9).
- Customer reorder nudge on /order ("It's been 9 days - run it back?") - he said good future idea, not now.
- New Year theme turns itself off after Jan 1 2027 Pacific. Next year: update `NEW_YEAR_AT` / `NEW_YEAR_THEME_ENDS`, and set `HOLIDAY_THEME = 'christmas'` for December.

Ask Dominic before starting any of these.
