# HANDOFF - Start Here (12/14/26)

This is the entry point for a new Claude Code session on the JD Sales dashboard. Read this file first, then `CONTEXT.md` for the full feature-by-feature reference.

- **Repo:** `itsjohndoe559/jd-sales-consulting`, deployed on Vercel, auto-deploys from `main`.
- **Live:** https://jd-sales-consulting.vercel.app/ (dashboard, password-gated) and `/order` (public ordering site).
- **People:** Dominic (MOB Strategies) is the consultant and the person you're talking to. The client is Johnny Diaz of JD Sales. Customer-facing text says "JD Sales", never "Johnny".
- **Stack:** Next.js 14 App Router + TypeScript + Tailwind, Supabase (service-role key, server-side only), Resend email, Vercel.

---

## 1. Current state

- GitHub `main` (commit `6ed24bd`) is the source of truth and includes everything built so far, up to and including **2 For Bundles** (12/13/26).
- Dominic's own latest edit on main: delivery fees in `DELIVERY_AREAS` (lib/orders.ts) are now Visalia Free, Goshen Free, Farmersville $5, Tulare $5, Exeter $5, Ivanhoe $5, Lemon Cove $10, Dinuba $20, Orosi $20, Woodlake $20, Hanford $25.
- `npm run build` passes clean.
- All SQL files in `supabase/` have been run by Dominic except possibly `bundles.sql` (he was given it on 12/13/26; if bundle discounts aren't saving on orders, re-run it, it's safe to re-run).
- Docs cleaned up 12/14/26: CONTEXT.md rewritten as a current reference (now includes the Financials section), README rewritten, stray `review/test` file deleted.

## 2. How Dominic works (follow these)

- **Direct and informal.** Skip preamble, do the work, then report briefly. Don't ask him things you can decide; state the assumption instead.
- **Shipping code:** he wants finished work on `main` without being asked ("BRO STOP DOING THAT PUSH TO MAIN"). If pushing fails (it did with a 403 for the last several sessions), **give him the changed files as a zip that keeps folder paths** so he can drag them into GitHub's "Add file > Upload files" on the repo root and commit to main. Only include files that changed.
- **SQL:** always paste SQL directly in the reply as a copy-paste code block (he runs it in the Supabase SQL Editor). Also save it to `supabase/<feature>.sql`, written to be safe to re-run (`if not exists` etc.).
- **Test before handing over.** Type-check (`npx tsc --noEmit`) and build (`npx next build`). For UI, run `next dev` with dummy env vars and use Playwright with `page.route()` to mock `/api/order/menu`, `/api/order/account`, `/api/order/store` (the `/order` page is client-only, so this works without a database). Send him a screenshot when it's visual.
- **Copy rules for the customer site:** Title Case ("Like This") or ALL CAPS for prompts/status text, no filler subtext, no em dashes in client docs (use a hyphen).
- **Shop contact:** Snapchat `jd_resellz` and phone (559) 604-5888 (`SHOP_SNAPCHAT` / `SHOP_PHONE` in lib/orders.ts). The shop has no Instagram; Instagram exists only as a *customer* contact option at checkout/login.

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
| Order Admin page | `components/OrdersClient.tsx`, API `app/api/orders/` + `[id]/` |
| Customer Admin page | `components/CustomersClient.tsx` |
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

- **GitHub push 403:** the session's GitHub access needs the Claude GitHub App installed on the `itsjohndoe559` account and GitHub connected at claude.ai. If push fails, don't burn turns retrying; deliver the zip.
- `rm` with globs gets blocked by a safety check; delete explicit paths.
- If you add a temporary test page, also temporarily exempt it in `middleware.ts`, and remove both before shipping. Stale `.next/types/...` dirs for deleted pages break `tsc`; delete those specific dirs.
- Playwright and Chromium are pre-installed; don't reinstall.

## 8. Ideas discussed but not built

- Square invoice integration (send a Square invoice on Accept / On The Way, mark paid via webhook).
- Customer text-message status updates (true push isn't possible on iPhone outside home-screen web apps).
- Permanent in-site "Consultant Report" date-range generator (see CONTEXT.md section 9).

Ask Dominic before starting any of these.
