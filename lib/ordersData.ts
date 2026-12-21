// DELIVERY ORDERS - server-only data access (uses the service-role client).

import { supabaseServer } from './supabase';
import { fetchAll } from './fetchAll';
import { getOnHand, getProducts } from './data';
import { buildSimilarity, favoriteOf, rankForCustomer, type HistoryOrder, type MenuEvent, type Similarity } from './menuRank';
import { reviewsFor } from './reviews';
import { OPEN_STATUSES, isNotVerified, type Order, type PublicOrder } from './orders';
import { computeTiers, type CustomerTier } from './tiers';
import type { LineItem } from './types';

/**
 * Units available to order per SKU = on hand minus units already promised
 * to open (not yet delivered/cancelled) orders, so two customers can't both
 * order the last shirt.
 */
export async function getAvailable(): Promise<Record<string, number>> {
  const sb = supabaseServer();
  const [onHand, open] = await Promise.all([
    getOnHand(),
    // Orders already logged as a sale (On The Way) are in on-hand already,
    // so only open orders without a transaction still hold stock.
    fetchAll<{ items: LineItem[] }>((from, to) =>
      sb
        .from('orders')
        .select('items')
        .in('status', OPEN_STATUSES)
        .is('transaction_id', null)
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ]);

  const available = { ...onHand };
  for (const o of open) {
    for (const i of o.items) {
      available[i.sku] = (available[i.sku] ?? 0) - i.qty;
    }
  }
  return available;
}

export async function getOrders(): Promise<Order[]> {
  const sb = supabaseServer();
  const orders = await fetchAll<Order>((from, to) =>
    sb
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to)
  );
  const marked = await markTiers(await markNewCustomers(orders));
  const reviews = await reviewsFor(marked.filter((o) => o.status === 'delivered').map((o) => o.id));
  return marked.map((o) => {
    const r = reviews.get(o.id);
    return r ? { ...o, review: { rating: r.rating, feedback: r.feedback } } : o;
  });
}

/**
 * Flags each order whose customer has never had an order DELIVERED before
 * it (so a customer whose first try was cancelled - e.g. Not Verified -
 * still shows as new). Customers are matched by account, or by contact for
 * orders from before accounts existed.
 */
export async function markNewCustomers(orders: Order[]): Promise<Order[]> {
  if (orders.length === 0) return orders;
  const sb = supabaseServer();
  const keyOf = (o: Pick<Order, 'customer_id' | 'phone'>) => (o.customer_id ? `c:${o.customer_id}` : `p:${o.phone}`);
  const ids = Array.from(new Set(orders.map((o) => o.customer_id).filter((x): x is string => !!x)));
  const phones = Array.from(new Set(orders.filter((o) => !o.customer_id).map((o) => o.phone)));

  const firstDelivered = new Map<string, number>();
  const note = (rows: { customer_id: string | null; phone: string; created_at: string }[] | null) => {
    for (const r of rows ?? []) {
      const k = keyOf(r);
      const t = new Date(r.created_at).getTime();
      if (!firstDelivered.has(k) || t < (firstDelivered.get(k) as number)) firstDelivered.set(k, t);
    }
  };
  try {
    const chunks = <T,>(arr: T[], n = 150) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
    for (const part of chunks(ids)) {
      const { data } = await sb.from('orders').select('customer_id, phone, created_at').eq('status', 'delivered').in('customer_id', part);
      note(data as never);
    }
    for (const part of chunks(phones)) {
      const { data } = await sb
        .from('orders')
        .select('customer_id, phone, created_at')
        .eq('status', 'delivered')
        .is('customer_id', null)
        .in('phone', part);
      note(data as never);
    }
  } catch {
    return orders; // never let the flag break the queue
  }
  return orders.map((o) => {
    const first = firstDelivered.get(keyOf(o));
    return { ...o, new_customer: first === undefined || first >= new Date(o.created_at).getTime() };
  });
}

// ---------------------------------------------------------------------------
// Customer tiers on Order Admin (same rule as Customer Admin, lib/tiers.ts)
// ---------------------------------------------------------------------------

const TIER_CACHE_MS = 60 * 1000;
let tierCache: { at: number; tiers: Map<string, CustomerTier | null> } | null = null;

async function currentTiers(): Promise<Map<string, CustomerTier | null>> {
  if (tierCache && Date.now() - tierCache.at < TIER_CACHE_MS) return tierCache.tiers;
  const sb = supabaseServer();
  const rows = await fetchAll<{ customer_id: string; total: number; status: string; cancel_reason: string | null }>((from, to) =>
    sb
      .from('orders')
      .select('customer_id, total, status, cancel_reason')
      .not('customer_id', 'is', null)
      .order('id', { ascending: true })
      .range(from, to)
  );
  const by = new Map<string, { id: string; orders: number; spent: number; delivered: number; notVerified: boolean }>();
  for (const r of rows) {
    const c = by.get(r.customer_id) ?? { id: r.customer_id, orders: 0, spent: 0, delivered: 0, notVerified: false };
    if (r.status === 'cancelled') {
      if (isNotVerified(r.cancel_reason)) c.notVerified = true;
    } else {
      c.orders += 1;
      c.spent += Number(r.total);
      if (r.status === 'delivered') c.delivered += 1;
    }
    by.set(r.customer_id, c);
  }
  const tiers = computeTiers(Array.from(by.values()));
  tierCache = { at: Date.now(), tiers };
  return tiers;
}

/** Adds each order's customer tier. Orders from before accounts get none. */
export async function markTiers(orders: Order[]): Promise<Order[]> {
  if (!orders.some((o) => o.customer_id)) return orders;
  try {
    const tiers = await currentTiers();
    return orders.map((o) => (o.customer_id ? { ...o, tier: tiers.get(o.customer_id) ?? null } : o));
  } catch {
    return orders; // never let tiers break the queue
  }
}

export function toPublicOrder(o: Order): PublicOrder {
  return {
    order_number: o.order_number,
    customer_name: o.customer_name,
    phone: o.phone,
    address_line: o.address_line,
    city: o.city,
    zip: o.zip,
    items: o.items,
    subtotal: Number(o.subtotal),
    delivery_fee: Number(o.delivery_fee),
    payment_fee: Number(o.payment_fee),
    total: Number(o.total),
    payment_method: o.payment_method,
    status: o.status,
    created_at: o.created_at,
    accepted_at: o.accepted_at,
    on_the_way_at: o.on_the_way_at,
    delivered_at: o.delivered_at,
    cancelled_at: o.cancelled_at,
    cancel_reason: o.cancel_reason,
    discounts: o.discounts ?? [],
  };
}

/** Who gets the "new order" email. Falls back to the daily-report list. */
export function orderNotifyRecipients(): string[] {
  const raw = process.env.ORDER_NOTIFY_EMAILS || process.env.REPORT_EMAIL_RECIPIENTS || '';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Open orders only (new / accepted / on the way), oldest first. */
export async function getOpenOrders(): Promise<Order[]> {
  const sb = supabaseServer();
  const { data, error } = await sb
    .from('orders')
    .select('*')
    .in('status', OPEN_STATUSES)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return markTiers(await markNewCustomers((data ?? []) as Order[]));
}

// ---------------------------------------------------------------------------
// "People Also Get" (cart suggestions on /order)
// ---------------------------------------------------------------------------

const ALSO_GET_PER_SKU = 6;
const ALSO_GET_CACHE_MS = 5 * 60 * 1000;
let alsoGetCache: { at: number; pairs: Map<string, Map<string, number>> } | null = null;

/**
 * For each SKU, how many non-cancelled orders also had each other SKU.
 * Cached for a few minutes since the menu polls often.
 */
async function getCoPurchases(): Promise<Map<string, Map<string, number>>> {
  if (alsoGetCache && Date.now() - alsoGetCache.at < ALSO_GET_CACHE_MS) return alsoGetCache.pairs;
  const sb = supabaseServer();
  const rows = await fetchAll<{ items: LineItem[] }>((from, to) =>
    sb.from('orders').select('items').neq('status', 'cancelled').order('id', { ascending: true }).range(from, to)
  );
  const pairs = new Map<string, Map<string, number>>();
  for (const o of rows) {
    const skus = Array.from(new Set((o.items ?? []).map((i) => i.sku)));
    for (const a of skus) {
      for (const b of skus) {
        if (a === b) continue;
        const m = pairs.get(a) ?? new Map<string, number>();
        m.set(b, (m.get(b) ?? 0) + 1);
        pairs.set(a, m);
      }
    }
  }
  alsoGetCache = { at: Date.now(), pairs };
  return pairs;
}

/**
 * `related[sku]` = SKUs most often bought in the same order (best first).
 * `fill` = every orderable SKU, most stock first - used when there isn't
 * enough order history, so suggestions lean on items that won't need a
 * restock soon instead of pushing what's already running low.
 * Only ranked SKU lists go to the customer, never counts or stock.
 */
export async function getAlsoGet(
  orderable: string[],
  available: Record<string, number>
): Promise<{ related: Record<string, string[]>; fill: string[] }> {
  const ok = new Set(orderable);
  const byStock = (a: string, b: string) => (available[b] ?? 0) - (available[a] ?? 0);
  const fill = [...orderable].sort(byStock);
  let pairs: Map<string, Map<string, number>>;
  try {
    pairs = await getCoPurchases();
  } catch {
    return { related: {}, fill };
  }
  // Blend "bought in the same order" with "bought by the same customers"
  // (the personal-menu similarity model), 50/50, each scaled 0..1 per item.
  let sim: Similarity = new Map();
  try {
    sim = await getSimilarity();
  } catch {}
  const related: Record<string, string[]> = {};
  for (const sku of orderable) {
    const co = pairs.get(sku) ?? new Map<string, number>();
    const coMax = Math.max(0, ...Array.from(co.values()));
    const sm = sim.get(sku) ?? new Map<string, number>();
    const smMax = Math.max(0, ...Array.from(sm.values()));
    const score = new Map<string, number>();
    for (const [o, n] of Array.from(co)) if (ok.has(o)) score.set(o, 0.5 * (coMax ? n / coMax : 0));
    for (const [o, v] of Array.from(sm)) if (ok.has(o) && o !== sku) score.set(o, (score.get(o) ?? 0) + 0.5 * (smMax ? v / smMax : 0));
    if (!score.size) continue;
    related[sku] = Array.from(score)
      .sort((a, b) => b[1] - a[1] || byStock(a[0], b[0]))
      .slice(0, ALSO_GET_PER_SKU)
      .map(([other]) => other);
  }
  return { related, fill };
}

// ---------------------------------------------------------------------------
// Featured order for the /order menu's first load (no filter / search / sort)
// ---------------------------------------------------------------------------

const FEATURED_SALES_DAYS = 30;
const FEATURED_PROFIT_WEIGHT = 0.6; // profit per unit
const FEATURED_SLOW_WEIGHT = 0.4; // lots of stock vs. recent sales
let soldCache: { at: number; sold: Record<string, number> } | null = null;

/** Units sold per SKU over the last FEATURED_SALES_DAYS (all sales, not just orders). */
async function recentUnitsSold(): Promise<Record<string, number>> {
  if (soldCache && Date.now() - soldCache.at < ALSO_GET_CACHE_MS) return soldCache.sold;
  const sb = supabaseServer();
  const since = new Date(Date.now() - FEATURED_SALES_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const rows = await fetchAll<{ items: LineItem[] }>((from, to) =>
    sb
      .from('transactions')
      .select('items')
      .eq('voided', false)
      .gte('created_at', since)
      .order('id', { ascending: true })
      .range(from, to)
  );
  const sold: Record<string, number> = {};
  for (const t of rows) for (const i of t.items ?? []) sold[i.sku] = (sold[i.sku] ?? 0) + Number(i.qty || 0);
  soldCache = { at: Date.now(), sold };
  return sold;
}

/** 0..1 by rank (ties share a value), so one extreme item can't skew the rest. */
function percentile(values: Record<string, number>): Record<string, number> {
  const skus = Object.keys(values);
  const sorted = Array.from(new Set(skus.map((s) => values[s]))).sort((a, b) => a - b);
  const out: Record<string, number> = {};
  for (const s of skus) out[s] = sorted.length > 1 ? sorted.indexOf(values[s]) / (sorted.length - 1) : 0.5;
  return out;
}

/**
 * In-stock SKUs, best first: a blend of profit per unit (price - cost) and
 * how slow the item is moving (stock on hand vs. units sold in the last 30
 * days), so the top of the menu earns the most and clears what's sitting.
 * Items with no cost entered get a middle profit score. Only the order is
 * sent to the customer, never cost, profit or stock.
 */
export async function getFeaturedOrder(
  products: { sku: string; price: number; cost: number | null }[],
  available: Record<string, number>
): Promise<string[]> {
  if (products.length === 0) return [];
  let sold: Record<string, number> = {};
  try {
    sold = await recentUnitsSold();
  } catch {}
  const profit: Record<string, number> = {};
  const slow: Record<string, number> = {};
  for (const p of products) {
    if (p.cost != null) profit[p.sku] = Number(p.price) - Number(p.cost);
    slow[p.sku] = Math.max(0, available[p.sku] ?? 0) / ((sold[p.sku] ?? 0) + 1);
  }
  const profitPct = percentile(profit);
  const slowPct = percentile(slow);
  const score = (sku: string) =>
    FEATURED_PROFIT_WEIGHT * (profitPct[sku] ?? 0.5) + FEATURED_SLOW_WEIGHT * (slowPct[sku] ?? 0.5);
  return products
    .map((p) => p.sku)
    .sort((a, b) => score(b) - score(a) || a.localeCompare(b));
}


// ---------------------------------------------------------------------------
// Personal menu order for logged-in customers (math in lib/menuRank.ts)
// ---------------------------------------------------------------------------

const TASTE_CACHE_MS = 10 * 60 * 1000;
let tasteCache: { at: number; sim: Similarity } | null = null;

/**
 * "Customers like you" model: item-item similarity from every customer's
 * DELIVERED orders (customer account, or the contact for older orders).
 * Cached for a few minutes; only rankings ever reach the customer.
 */
async function getSimilarity(): Promise<Similarity> {
  if (tasteCache && Date.now() - tasteCache.at < TASTE_CACHE_MS) return tasteCache.sim;
  const sb = supabaseServer();
  const rows = await fetchAll<{ customer_id: string | null; phone: string; items: LineItem[] }>((from, to) =>
    sb
      .from('orders')
      .select('customer_id, phone, items')
      .eq('status', 'delivered')
      .order('id', { ascending: true })
      .range(from, to)
  );
  const baskets = new Map<string, Map<string, number>>();
  for (const o of rows) {
    const key = o.customer_id ?? `c:${o.phone}`;
    const b = baskets.get(key) ?? new Map<string, number>();
    for (const sku of Array.from(new Set((o.items ?? []).map((i) => i.sku)))) b.set(sku, (b.get(sku) ?? 0) + 1);
    baskets.set(key, b);
  }
  const sim = buildSimilarity(Array.from(baskets.values()));
  tasteCache = { at: Date.now(), sim };
  return sim;
}

/** Their browsing signals from the last 30 days (menu_events); [] if the table isn't set up. */
async function recentEvents(customerId: string): Promise<MenuEvent[]> {
  try {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const { data, error } = await supabaseServer()
      .from('menu_events')
      .select('sku, kind, created_at')
      .eq('customer_id', customerId)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(1000);
    if (error || !data) return [];
    return (data as { sku: string; kind: MenuEvent['kind']; created_at: string }[]).map((e) => ({ sku: e.sku, kind: e.kind, at: e.created_at }));
  } catch {
    return [];
  }
}

/**
 * The customer's whole menu order (best first) + their favorite. Empty order
 * when they have no delivered orders (the menu then uses the business order).
 * Never throws - a failure just means the plain menu order.
 */
export async function personalMenu(
  history: HistoryOrder[],
  customerId: string
): Promise<{ order: string[]; favorite: string | null }> {
  const favorite = favoriteOf(history);
  try {
    const events = await recentEvents(customerId);
    if (!favorite && events.length === 0) return { order: [], favorite: null };
    const [products, available, sim] = await Promise.all([getProducts(), getAvailable(), getSimilarity()]);
    const inStock = products.filter((p) => p.show_on_order !== false && (available[p.sku] ?? 0) > 0);
    const business = await getFeaturedOrder(
      inStock.map((p) => ({ sku: p.sku, price: Number(p.price), cost: p.cost != null ? Number(p.cost) : null })),
      available
    );
    return rankForCustomer(history, business, sim, Date.now(), { events, seed: customerId });
  } catch {
    return { order: [], favorite };
  }
}
