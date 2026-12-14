// CUSTOMER ACCOUNTS - server only. No passwords: an account is a contact
// (phone / Instagram / Snapchat) + name, created on a contact's first
// order. "Logged in" = a signed, httpOnly cookie holding the customer id.
//
// The cookie is signed with a key DERIVED from SESSION_SECRET (not the raw
// secret) and carries its own audience, so a customer cookie can never pass
// as the dashboard's admin session (lib/session.ts) or vice versa.

import { SignJWT, jwtVerify } from 'jose';
import type { NextResponse } from 'next/server';
import { supabaseServer } from './supabase';
import { itemLabel, type ContactType, type Order, type OrderStatus } from './orders';

export const CUSTOMER_COOKIE = 'jd_customer';
const AUDIENCE = 'jd-customer';
const MAX_AGE = 60 * 60 * 24 * 365; // 1 year

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('Missing SESSION_SECRET env var.');
  return new TextEncoder().encode(`${secret}::customer-accounts`);
}

export async function customerToken(customerId: string) {
  return new SignJWT({ cid: customerId })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('365d')
    .sign(key());
}

export async function customerIdFromToken(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { audience: AUDIENCE });
    return typeof payload.cid === 'string' ? payload.cid : null;
  } catch {
    return null;
  }
}

export async function setCustomerCookie(res: NextResponse, customerId: string) {
  res.cookies.set(CUSTOMER_COOKIE, await customerToken(customerId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export function clearCustomerCookie(res: NextResponse) {
  res.cookies.set(CUSTOMER_COOKIE, '', { path: '/', maxAge: 0 });
}

export type CustomerRow = {
  id: string;
  contact_type: ContactType;
  contact: string;
  name: string;
  avatar_url?: string | null; // customer-avatars bucket (column added by customers.sql)
};

export async function findCustomer(type: ContactType, contact: string): Promise<CustomerRow | null> {
  const sb = supabaseServer();
  const { data, error } = await sb
    .from('customers')
    .select('*')
    .eq('contact_type', type)
    .eq('contact', contact)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as CustomerRow) ?? null;
}

export async function getCustomer(id: string): Promise<CustomerRow | null> {
  const sb = supabaseServer();
  const { data, error } = await sb.from('customers').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as CustomerRow) ?? null;
}

/** Create the account on a first order, or refresh its name + last order time. */
export async function upsertCustomerForOrder(type: ContactType, contact: string, name: string) {
  const sb = supabaseServer();
  const now = new Date().toISOString();
  const existing = await findCustomer(type, contact);
  if (existing) {
    const update: Record<string, unknown> = { last_order_at: now, updated_at: now };
    if (name) update.name = name;
    await sb.from('customers').update(update).eq('id', existing.id);
    return existing.id;
  }
  const { data, error } = await sb
    .from('customers')
    .insert({ contact_type: type, contact, name, last_order_at: now })
    .select('id')
    .single();
  if (error) {
    // Two orders at once from the same contact - the other insert won.
    const again = await findCustomer(type, contact);
    if (again) return again.id;
    throw new Error(error.message);
  }
  return data.id as string;
}

/** One order line as the account shows it (and Order Again re-adds it). */
export type AccountOrderLine = { sku: string; tag: string; flavor: string; qty: number };

/** One order as the customer's own account may show it (no address, no contact). */
export type AccountOrder = {
  token: string;
  orderNumber: number;
  total: number;
  items: string[]; // item tags, each once, no flavors
  lines: AccountOrderLine[];
  status: OrderStatus;
  createdAt: string;
};

/**
 * What the customer's profile card may show. Deliberately small: no
 * address - anyone who knows a phone number or username can "log in" as it.
 */
export type AccountView = {
  name: string;
  contactType: ContactType;
  contact: string;
  avatarUrl: string | null;
  orderCount: number;
  recentOrder: AccountOrder | null;
  /** Newest first, up to PAST_ORDERS_LIMIT - for the "View Past Orders" sheet. */
  orders: AccountOrder[];
  /** Their #1 item (most units, not counting cancelled orders) - glows on the menu. */
  favoriteSku: string | null;
};

const PAST_ORDERS_LIMIT = 50;

/**
 * Same rule as Customer Admin's "Favorite Item": most units across their
 * non-cancelled orders; a tie goes to the one bought most recently.
 * `rows` must be newest first.
 */
function favoriteSkuOf(rows: Pick<Order, 'items' | 'status'>[]): string | null {
  const units = new Map<string, number>();
  for (const o of rows) {
    if (o.status === 'cancelled') continue;
    for (const i of o.items) units.set(i.sku, (units.get(i.sku) ?? 0) + i.qty);
  }
  let best: string | null = null;
  let max = 0;
  for (const [sku, n] of Array.from(units)) {
    if (n > max) {
      max = n;
      best = sku;
    }
  }
  return best;
}

export async function accountView(c: CustomerRow): Promise<AccountView> {
  const sb = supabaseServer();
  const { data, count } = await sb
    .from('orders')
    .select('public_token, order_number, total, items, status, created_at', { count: 'exact' })
    .eq('customer_id', c.id)
    .order('created_at', { ascending: false })
    .order('order_number', { ascending: false }) // same-second orders: newest number first
    .limit(PAST_ORDERS_LIMIT);
  const rows = (data ?? []) as Pick<Order, 'public_token' | 'order_number' | 'total' | 'items' | 'status' | 'created_at'>[];
  const orders: AccountOrder[] = rows.map((o) => ({
    token: o.public_token,
    orderNumber: o.order_number,
    total: Number(o.total),
    items: Array.from(new Set(o.items.map((i) => itemLabel({ ...i, flavor: undefined })))),
    lines: o.items.map((i) => ({ sku: i.sku, tag: i.tag || i.name, flavor: i.flavor ?? '', qty: i.qty })),
    status: o.status,
    createdAt: o.created_at,
  }));
  return {
    name: c.name,
    contactType: c.contact_type,
    contact: c.contact,
    avatarUrl: c.avatar_url ?? null,
    orderCount: count ?? orders.length,
    recentOrder: orders[0] ?? null,
    orders,
    favoriteSku: favoriteSkuOf(rows),
  };
}

// ---------------------------------------------------------------------------
// Login rate limit (login_attempts table). Only FAILED lookups count, so a
// customer typing their own number never gets locked out by successes.
// ---------------------------------------------------------------------------

export const LOGIN_FAILS_PER_HOUR = 10;

export function clientIp(headers: Headers) {
  return (headers.get('x-forwarded-for')?.split(',')[0] || headers.get('x-real-ip') || 'unknown').trim().slice(0, 64);
}

/** True when this IP has hit the failed-login cap. Fails open if the table isn't there. */
export async function loginLimited(ip: string) {
  try {
    const sb = supabaseServer();
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count, error } = await sb
      .from('login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('ip', ip)
      .gte('created_at', since);
    if (error) return false;
    return (count ?? 0) >= LOGIN_FAILS_PER_HOUR;
  } catch {
    return false;
  }
}

export async function recordFailedLogin(ip: string) {
  try {
    await supabaseServer().from('login_attempts').insert({ ip });
  } catch {}
}
