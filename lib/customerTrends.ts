// CUSTOMER ADMIN > TRENDS - server-only loader. Sends the admin page one
// compact row per order (no addresses, no notes); every chart and table on
// the Trends tab is computed from these in the browser so ranges and
// groupings switch instantly.

import { supabaseServer } from './supabase';
import { fetchAll } from './fetchAll';
import {
  BUNDLE_DISCOUNT_LABEL,
  CANCEL_REASONS,
  SALE_DISCOUNT_LABEL,
  isNotVerified,
  type CancelReason,
  type Discount,
  type Order,
  type OrderStatus,
} from './orders';
import { allReviews } from './reviews';
import type { CustomerTier } from './tiers';

export type TrendItem = {
  sku: string;
  tag: string;
  qty: number;
  /** What the customer actually paid for this line (bundle savings spread in). */
  revenue: number;
  /** Current cost x qty, or null when the item has no cost entered. */
  cost: number | null;
};

export type TrendOrder = {
  id: string;
  number: number;
  /** customers.id, or "c:<contact>" for orders placed before accounts. */
  customerKey: string;
  customerName: string;
  tier: CustomerTier | null;
  status: OrderStatus;
  notVerified: boolean;
  /** Set on cancelled orders only. Older free-text reasons count as "Other". */
  cancelReason: CancelReason | null;
  createdAt: string;
  acceptedAt: string | null;
  onTheWayAt: string | null;
  deliveredAt: string | null;
  city: string;
  payment: string;
  items: TrendItem[];
  /** Items total actually charged (after sale + bundle savings). */
  itemsTotal: number;
  discount: number;
  /** Holiday Sale / Bundle Deal parts of `discount`. */
  saleDiscount: number;
  bundleDiscount: number;
  deliveryFee: number;
  paymentFee: number;
  rating: number | null;
};

type OrderRow = Pick<
  Order,
  | 'id'
  | 'order_number'
  | 'customer_name'
  | 'phone'
  | 'city'
  | 'items'
  | 'subtotal'
  | 'delivery_fee'
  | 'payment_fee'
  | 'payment_method'
  | 'status'
  | 'cancel_reason'
  | 'accepted_at'
  | 'on_the_way_at'
  | 'delivered_at'
  | 'created_at'
  | 'discounts'
> & { customer_id: string | null };

function cancelReasonOf(raw: string | null): CancelReason {
  const r = (raw ?? '').trim().toLowerCase();
  return CANCEL_REASONS.find((c) => c.toLowerCase() === r) ?? 'Other';
}

export async function getTrendOrders(
  customers: { id: string; name: string; tier: CustomerTier | null }[]
): Promise<TrendOrder[]> {
  const sb = supabaseServer();
  const [rows, products, reviews] = await Promise.all([
    fetchAll<OrderRow>((from, to) =>
      sb
        .from('orders')
        .select(
          'id, order_number, customer_id, customer_name, phone, city, items, subtotal, delivery_fee, payment_fee, payment_method, status, cancel_reason, accepted_at, on_the_way_at, delivered_at, created_at, discounts'
        )
        .order('created_at', { ascending: true })
        .order('id')
        .range(from, to)
    ),
    fetchAll<{ sku: string; cost: number | null }>((from, to) =>
      sb.from('products').select('sku, cost').order('sku').range(from, to)
    ),
    allReviews(),
  ]);

  const costOf = new Map(products.map((p) => [p.sku, p.cost == null ? null : Number(p.cost)]));
  const byId = new Map(customers.map((c) => [c.id, c]));
  const ratingOf = new Map(reviews.map((r) => [r.orderId, r.rating]));

  return rows.map((o) => {
    const listTotal = o.items.reduce((s, i) => s + Number(i.price) * i.qty, 0);
    const itemsTotal = Number(o.subtotal);
    const scale = listTotal > 0 ? itemsTotal / listTotal : 0;
    const items: TrendItem[] = o.items.map((i) => {
      const unitCost = costOf.get(i.sku);
      return {
        sku: i.sku,
        tag: i.tag || i.name,
        qty: i.qty,
        revenue: Number(i.price) * i.qty * scale,
        cost: unitCost == null ? null : unitCost * i.qty,
      };
    });
    const discounts = (o.discounts ?? []) as Discount[];
    const discountFor = (label: string) => discounts.reduce((s, d) => s + (d.label === label ? Number(d.amount || 0) : 0), 0);
    const cust = o.customer_id ? byId.get(o.customer_id) : undefined;
    return {
      id: o.id,
      number: o.order_number,
      customerKey: o.customer_id ?? `c:${o.phone}`,
      customerName: cust?.name || o.customer_name || 'No Account',
      tier: cust?.tier ?? null,
      status: o.status,
      notVerified: o.status === 'cancelled' && isNotVerified(o.cancel_reason),
      cancelReason: o.status === 'cancelled' ? cancelReasonOf(o.cancel_reason) : null,
      createdAt: o.created_at,
      acceptedAt: o.accepted_at,
      onTheWayAt: o.on_the_way_at,
      deliveredAt: o.delivered_at,
      city: o.city,
      payment: o.payment_method,
      items,
      itemsTotal,
      discount: discounts.reduce((s, d) => s + Number(d.amount || 0), 0),
      saleDiscount: discountFor(SALE_DISCOUNT_LABEL),
      bundleDiscount: discountFor(BUNDLE_DISCOUNT_LABEL),
      deliveryFee: Number(o.delivery_fee),
      paymentFee: Number(o.payment_fee),
      rating: ratingOf.get(o.id) ?? null,
    };
  });
}
