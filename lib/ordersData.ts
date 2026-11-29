// DELIVERY ORDERS - server-only data access (uses the service-role client).

import { supabaseServer } from './supabase';
import { fetchAll } from './fetchAll';
import { getOnHand } from './data';
import { DEFAULT_CATEGORY_NAMES, OPEN_STATUSES, type Order, type PublicOrder } from './orders';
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
  return fetchAll<Order>((from, to) =>
    sb
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to)
  );
}

export function toPublicOrder(o: Order): PublicOrder {
  return {
    order_number: o.order_number,
    customer_name: o.customer_name,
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
  return (data ?? []) as Order[];
}

/**
 * The 3 category names for /order filters, in slot order. Falls back to
 * the defaults if the order_categories table isn't there yet.
 */
export async function getCategoryNames(): Promise<string[]> {
  const names = [...DEFAULT_CATEGORY_NAMES];
  try {
    const sb = supabaseServer();
    const { data, error } = await sb.from('order_categories').select('slot, name');
    if (error) return names;
    for (const row of data ?? []) {
      const i = Number(row.slot) - 1;
      if (i >= 0 && i < names.length && String(row.name ?? '').trim()) names[i] = String(row.name).trim();
    }
  } catch {}
  return names;
}
