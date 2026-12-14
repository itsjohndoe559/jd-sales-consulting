# JD Sales Dashboard

Sales, inventory, financials, and delivery ordering for JD Sales and Consulting L.L.C.

- **Dashboard** (password-gated): https://jd-sales-consulting.vercel.app/
- **Ordering site** (public): https://jd-sales-consulting.vercel.app/order

For the full feature reference see `CONTEXT.md`. For current status and working rules see `HANDOFF.md`.

## What's in it

**Dashboard:** Dashboard, Order Admin, Customer Admin, Transactions, Inventory, P&L, Invoices, Reports (auto-emailed daily), Deductions, Files, JD Sales Bot (AI Q&A), and a separate Financials section (bank ledger, weekly sheets, accounts).

**Ordering site (`/order`):** menu with categories, deals, flavors and 2 For bundles; cart; delivery + payment; live order status page; customer accounts (no passwords); reviews; open/closed sign.

## Stack

Next.js 14 (App Router, TypeScript), Tailwind, Recharts, Supabase (Postgres + Storage), Resend (email), Vercel. Receipts and reports are made into PDFs in the browser (html2canvas + jsPDF).

## Setup

1. **Supabase:** run every file in `supabase/` in the SQL Editor, starting with `schema.sql`. All of them are safe to re-run.
2. **Environment variables:** copy `.env.example` to `.env.local` (and set the same in Vercel):

   | Variable | What it's for |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Database (server-side only) |
   | `SITE_PASSCODE` | Dashboard password |
   | `SESSION_SECRET` | Signs the login and customer cookies |
   | `ANTHROPIC_API_KEY` | JD Sales Bot |
   | `RESEND_API_KEY`, `RESEND_FROM_ADDRESS` | Report, order, and review emails |
   | `REPORT_EMAIL_RECIPIENTS` | Who gets daily reports |
   | `ORDER_NOTIFY_EMAILS` | Who gets new-order and low-review emails (falls back to report recipients) |
   | `REPORTS_CRON_SECRET` | Lets the daily cron call `/api/reports/auto-generate` |

3. **Run locally:**
   ```bash
   npm install
   npm run dev
   ```
4. **Deploy:** pushing to `main` auto-deploys on Vercel. Changing an env var in Vercel needs a redeploy.

## Common changes

- **Delivery cities / fees:** `DELIVERY_AREAS` in `lib/orders.ts`
- **Menu category names:** `CATEGORY_NAMES` in `lib/orders.ts`
- **Shop Snapchat / phone:** `SHOP_SNAPCHAT` / `SHOP_PHONE` in `lib/orders.ts`
- **Who gets order emails:** `ORDER_NOTIFY_EMAILS` in Vercel, then redeploy
- **Dashboard password:** `SITE_PASSCODE` in Vercel, then redeploy

## Support

Questions about this build go to Dominic McClelland (MOB Strategies).
