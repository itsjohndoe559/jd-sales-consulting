// DELIVERY ORDERS - server-only data access (uses the service-role client).

import { supabaseServer } from './supabase';
import { fetchAll } from './fetchAll';
import { getOnHand } from './data';
import { reviewsFor } from './reviews';
import { OPEN_STATUSES, type Order, type PublicOrder } from './orders';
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
  const marked = await markNewCustomers(orders);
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
  return markNewCustomers((data ?? []) as Order[]);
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
  const related: Record<string, string[]> = {};
  for (const sku of orderable) {
    const m = pairs.get(sku);
    if (!m) continue;
    related[sku] = Array.from(m)
      .filter(([other]) => ok.has(other))
      .sort((a, b) => b[1] - a[1] || byStock(a[0], b[0]))
      .slice(0, ALSO_GET_PER_SKU)
      .map(([other]) => other);
  }
  return { related, fill };
}

