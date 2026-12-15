// CUSTOMER ADMIN - server-only stats for /customer-adminJD.
// "Spent" / order counts use every order that wasn't cancelled (an order
// is a real sale once it goes On The Way; new/accepted ones are included
// so the page reflects what's coming in, not just what's been delivered).

import { supabaseServer } from './supabase';
import { fetchAll } from './fetchAll';
import { isNotVerified, type ContactType, type Order, type OrderStatus } from './orders';
import { allReviews } from './reviews';

type CustomerDb = {
  id: string;
  contact_type: ContactType;
  contact: string;
  name: string;
  created_at: string;
  last_order_at: string | null;
  avatar_url?: string | null;
};

type OrderLite = Pick<
  Order,
  'id' | 'order_number' | 'public_token' | 'items' | 'total' | 'status' | 'city' | 'payment_method' | 'created_at' | 'cancel_reason'
> & { customer_id: string | null };

import { REGULAR_MIN_ORDERS, VIP_TOP_N, type CustomerTier } from './tiers';
export type { CustomerTier } from './tiers';

export type CustomerSummary = {
  id: string;
  name: string;
  contactType: ContactType;
  contact: string;
  avatarUrl: string | null;
  joinedAt: string;
  orders: number; // not cancelled
  cancelled: number;
  spent: number;
  avgOrder: number;
  firstOrderAt: string | null;
  lastOrderAt: string | null;
  topItem: string | null;
  favPayment: string | null;
  cities: string[];
  recent: {
    orderNumber: number;
    token: string;
    status: OrderStatus;
    total: number;
    createdAt: string;
    items: string;
    rating: number | null;
  }[];
  avgRating: number | null;
  reviewCount: number;
  delivered: number;
  tier: CustomerTier | null;
};

export type CustomerStats = {
  totalCustomers: number;
  newThisWeek: number;
  repeatCustomers: number;
  repeatRate: number; // 0-1
  avgOrderValue: number;
  avgOrdersPerCustomer: number;
  totalSpent: number;
  contactMix: Record<ContactType, number>;
  topItems: { tag: string; qty: number }[];
  topCities: { city: string; orders: number }[];
  avgRating: number | null;
  reviewCount: number;
  lowReviews: number; // 1-2 stars
  recentReviews: { rating: number; feedback: string | null; createdAt: string; orderNumber: number | null; customerName: string; customerId: string | null }[];
  customers: CustomerSummary[];
};

function topKey(counts: Map<string, number>) {
  let best: string | null = null;
  let max = 0;
  for (const [k, v] of Array.from(counts)) {
    if (v > max) {
      max = v;
      best = k;
    }
  }
  return best;
}

function assignTiers(list: CustomerSummary[]) {
  const proven = list.filter((c) => c.delivered > 0);
  const vip = new Set<string>();
  const top = (cmp: (a: CustomerSummary, b: CustomerSummary) => number) =>
    [...proven].sort(cmp).slice(0, VIP_TOP_N).forEach((c) => vip.add(c.id));
  top((a, b) => b.spent - a.spent || b.orders - a.orders);
  top((a, b) => b.orders - a.orders || b.spent - a.spent);
  for (const c of list) {
    if (c.delivered === 0) c.tier = c.tier === 'not_verified' ? 'not_verified' : 'new';
    else if (vip.has(c.id)) c.tier = 'vip';
    else if (c.orders >= REGULAR_MIN_ORDERS) c.tier = 'regular';
    else c.tier = null;
  }
}

export async function getCustomerStats(): Promise<CustomerStats> {
  const sb = supabaseServer();
  const [customers, orders, reviews] = await Promise.all([
    fetchAll<CustomerDb>((from, to) =>
      sb.from('customers').select('*').order('created_at', { ascending: false }).order('id').range(from, to)
    ),
    fetchAll<OrderLite>((from, to) =>
      sb
        .from('orders')
        .select('id, order_number, public_token, customer_id, items, total, status, city, payment_method, created_at, cancel_reason')
        .not('customer_id', 'is', null)
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to)
    ),
    allReviews(),
  ]);
  const reviewByOrder = new Map(reviews.map((r) => [r.orderId, r]));

  const byCustomer = new Map<string, OrderLite[]>();
  for (const o of orders) {
    if (!o.customer_id) continue;
    const list = byCustomer.get(o.customer_id) ?? [];
    list.push(o);
    byCustomer.set(o.customer_id, list);
  }

  const itemTotals = new Map<string, number>();
  const cityTotals = new Map<string, number>();
  const contactMix: Record<ContactType, number> = { phone: 0, ig: 0, snap: 0 };
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let totalSpent = 0;
  let totalOrders = 0;

  const summaries: CustomerSummary[] = customers.map((c) => {
    contactMix[c.contact_type] = (contactMix[c.contact_type] ?? 0) + 1;
    const all = byCustomer.get(c.id) ?? []; // newest first
    const live = all.filter((o) => o.status !== 'cancelled');
    const spent = live.reduce((s, o) => s + Number(o.total), 0);
    const myReviews = all.map((o) => reviewByOrder.get(o.id)).filter((r): r is NonNullable<typeof r> => !!r);
    const items = new Map<string, number>();
    const pays = new Map<string, number>();
    const cities = new Map<string, number>();
    for (const o of live) {
      for (const i of o.items) {
        const tag = i.tag || i.name;
        items.set(tag, (items.get(tag) ?? 0) + i.qty);
        itemTotals.set(tag, (itemTotals.get(tag) ?? 0) + i.qty);
      }
      pays.set(o.payment_method, (pays.get(o.payment_method) ?? 0) + 1);
      cities.set(o.city, (cities.get(o.city) ?? 0) + 1);
      cityTotals.set(o.city, (cityTotals.get(o.city) ?? 0) + 1);
    }
    totalSpent += spent;
    totalOrders += live.length;
    return {
      id: c.id,
      name: c.name,
      contactType: c.contact_type,
      contact: c.contact,
      avatarUrl: c.avatar_url ?? null,
      joinedAt: c.created_at,
      orders: live.length,
      cancelled: all.length - live.length,
      spent,
      avgOrder: live.length ? spent / live.length : 0,
      firstOrderAt: all.length ? all[all.length - 1].created_at : null,
      lastOrderAt: all.length ? all[0].created_at : c.last_order_at,
      topItem: topKey(items),
      favPayment: topKey(pays),
      cities: Array.from(cities.keys()),
      recent: all.slice(0, 5).map((o) => ({
        orderNumber: o.order_number,
        token: o.public_token,
        status: o.status,
        total: Number(o.total),
        createdAt: o.created_at,
        items: o.items.map((i) => `${i.qty}x ${i.tag || i.name}${i.flavor ? ` (${i.flavor})` : ''}`).join(', '),
        rating: reviewByOrder.get(o.id)?.rating ?? null,
      })),
      avgRating: myReviews.length ? myReviews.reduce((s, r) => s + r.rating, 0) / myReviews.length : null,
      reviewCount: myReviews.length,
      delivered: all.filter((o) => o.status === 'delivered').length,
      tier: all.some((o) => o.status === 'cancelled' && isNotVerified(o.cancel_reason)) ? 'not_verified' : null,
    };
  });
  assignTiers(summaries);

  const repeat = summaries.filter((s) => s.orders >= 2).length;
  const ordering = summaries.filter((s) => s.orders >= 1).length;

  return {
    totalCustomers: summaries.length,
    newThisWeek: customers.filter((c) => new Date(c.created_at).getTime() >= weekAgo).length,
    repeatCustomers: repeat,
    repeatRate: ordering ? repeat / ordering : 0,
    avgOrderValue: totalOrders ? totalSpent / totalOrders : 0,
    avgOrdersPerCustomer: ordering ? totalOrders / ordering : 0,
    totalSpent,
    contactMix,
    topItems: Array.from(itemTotals, ([tag, qty]) => ({ tag, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5),
    topCities: Array.from(cityTotals, ([city, n]) => ({ city, orders: n }))
      .sort((a, b) => b.orders - a.orders)
      .slice(0, 5),
    avgRating: reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null,
    reviewCount: reviews.length,
    lowReviews: reviews.filter((r) => r.rating <= 2).length,
    recentReviews: reviews.slice(0, 8).map((r) => {
      const order = orders.find((o) => o.id === r.orderId);
      const cust = r.customerId ? customers.find((c) => c.id === r.customerId) : undefined;
      return {
        rating: r.rating,
        feedback: r.feedback,
        createdAt: r.createdAt,
        orderNumber: order?.order_number ?? null,
        customerName: cust?.name ?? '',
        customerId: r.customerId,
      };
    }),
    customers: summaries,
  };
}
