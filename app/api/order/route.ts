// PUBLIC (no login) - see middleware.ts. Customers place delivery orders
// here. Treat every field as hostile: prices, fees and the total are always
// recomputed server-side from the products table and lib/orders.ts.

import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { supabaseServer } from '@/lib/supabase';
import { getProducts } from '@/lib/data';
import { getAvailable, orderNotifyRecipients } from '@/lib/ordersData';
import { sendEmail } from '@/lib/emailService';
import { buildOrderEmail } from '@/lib/orderEmail';
import {
  DELIVERY_CITIES,
  MAX_QTY_PER_ITEM,
  paymentOption,
  cartKey,
  formatBackAt,
  normalizeContact,
  parseFlavors,
  quoteOrder,
  type OrderItem,
} from '@/lib/orders';
import { getStoreStatus } from '@/lib/storeStatus';
import type { Product } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function clean(v: unknown, max: number) {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}


export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad('Invalid Request.');
  }

  // Honeypot: a hidden field real customers never see or fill in.
  if (clean(body.website, 200)) return bad('Invalid Request.');

  const store = await getStoreStatus();
  if (!store.isOpen) {
    return bad(
      store.backAt
        ? `We're Closed Right Now. JD Sales Will Be Back ${formatBackAt(store.backAt)}.`
        : "We're Closed Right Now. Check Back Soon.",
      403
    );
  }

  const customer_name = clean(body.name, 80); // optional - the form no longer asks
  // "Phone / Instagram / Snap" - a 10-digit phone, or a handle as typed.
  const phone = normalizeContact(typeof body.phone === 'string' ? body.phone : '') ?? '';
  const address_line = clean(body.address, 200);
  const city = clean(body.city, 60);
  const zip = clean(body.zip, 10);
  const notes = clean(body.notes, 500) || null;
  const method = clean(body.payment_method, 20);

  if (!phone) return bad('Please Enter A 10-Digit Phone Number Or Your Instagram / Snap.');
  if (address_line.length < 4) return bad('Please Enter Your Street Address.');
  if (!DELIVERY_CITIES.includes(city)) return bad("Sorry, We Don't Deliver To That City.");
  if (zip && !/^\d{5}$/.test(zip)) return bad('Please Enter A 5-Digit ZIP Code.'); // optional now
  const payment = paymentOption(method);
  if (!payment) return bad('Please Choose A Payment Method.');

  // Items: [{ sku, qty, flavor? }] only - anything else the browser sends is ignored.
  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 80) : [];
  const lines = new Map<string, { sku: string; flavor: string; qty: number }>();
  for (const raw of rawItems) {
    const sku = typeof raw?.sku === 'string' ? raw.sku : '';
    const flavor = typeof raw?.flavor === 'string' ? raw.flavor.trim() : '';
    const qty = Number(raw?.qty);
    if (!sku || !Number.isInteger(qty) || qty < 1) continue;
    const key = cartKey(sku, flavor);
    const cur = lines.get(key);
    if (cur) cur.qty += qty;
    else lines.set(key, { sku, flavor, qty });
  }
  if (lines.size === 0) return bad('Your Cart Is Empty.');

  const sb = supabaseServer();

  // Basic flood protection (serverless, so it lives in the database).
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const [{ count: phoneCount }, { count: allCount }] = await Promise.all([
    sb.from('orders').select('id', { count: 'exact', head: true }).eq('phone', phone).gte('created_at', tenMinAgo),
    sb.from('orders').select('id', { count: 'exact', head: true }).gte('created_at', tenMinAgo),
  ]);
  if ((phoneCount ?? 0) >= 3) {
    return bad('You Just Placed A Few Orders. Please Wait A Bit Or Text Us Directly.', 429);
  }
  if ((allCount ?? 0) >= 40) {
    return bad('We Are Getting A Lot Of Orders Right Now. Please Try Again In A Few Minutes.', 429);
  }

  let products: Product[];
  let available: Record<string, number>;
  try {
    [products, available] = await Promise.all([getProducts(), getAvailable()]);
  } catch {
    return bad('Ordering Is Unavailable Right Now. Please Try Again Shortly.', 500);
  }
  const bySku = new Map(products.map((p) => [p.sku, p]));

  // Stock and the 10-per-item cap are per SKU, across all its flavors.
  const qtyBySku = new Map<string, number>();
  for (const l of Array.from(lines.values())) qtyBySku.set(l.sku, (qtyBySku.get(l.sku) ?? 0) + l.qty);

  for (const l of Array.from(lines.values())) {
    const p = bySku.get(l.sku);
    if (!p || p.show_on_order === false) {
      return bad('One Of The Items In Your Cart Is No Longer Available. Please Refresh.');
    }
    const flavors = parseFlavors(p.flavors);
    const ok = flavors.length === 0 ? l.flavor === '' : flavors.includes(l.flavor);
    if (!ok) return bad('One Of The Flavors In Your Cart Changed. Please Refresh.');
  }

  const items: OrderItem[] = [];
  for (const [sku, qty] of Array.from(qtyBySku)) {
    const p = bySku.get(sku)!;
    if (qty > MAX_QTY_PER_ITEM) return bad(`Max ${MAX_QTY_PER_ITEM} Of Each Item Per Order.`);
    const tag = p.tag?.trim() || p.name;
    const left = available[sku] ?? 0;
    if (qty > left) {
      return bad(
        left <= 0
          ? `${tag} Just Sold Out. Please Remove It And Try Again.`
          : `Only ${left} ${tag} Left. Please Lower The Quantity.`,
        409
      );
    }
    for (const l of Array.from(lines.values())) {
      if (l.sku !== sku) continue;
      items.push({
        sku: p.sku,
        name: p.name,
        price: Number(p.price),
        qty: l.qty,
        tag,
        ...(l.flavor ? { flavor: l.flavor } : {}),
      });
    }
  }

  const quote = quoteOrder(items, city, payment.method);
  const public_token = randomBytes(16).toString('hex');

  const { data: order, error } = await sb
    .from('orders')
    .insert({
      public_token,
      customer_name,
      phone,
      address_line,
      city,
      zip,
      notes,
      items,
      subtotal: quote.subtotal,
      delivery_fee: quote.deliveryFee,
      payment_fee: quote.paymentFee,
      total: quote.total,
      payment_method: payment.method,
    })
    .select('order_number, created_at')
    .single();

  if (error || !order) {
    return bad('Something Went Wrong Placing Your Order. Please Try Again.', 500);
  }

  // Let Johnny know. An email failure must never fail the customer's order.
  try {
    const recipients = orderNotifyRecipients();
    if (recipients.length && process.env.RESEND_API_KEY) {
      const { subject, html, text } = buildOrderEmail({
        orderNumber: order.order_number,
        createdAt: order.created_at,
        customerName: customer_name,
        phone,
        address: address_line,
        city,
        zip,
        notes,
        items,
        subtotal: quote.subtotal,
        deliveryFee: quote.deliveryFee,
        paymentFee: quote.paymentFee,
        total: quote.total,
        paymentMethod: payment.method,
        adminUrl: `${req.nextUrl.origin}/order-adminJD`,
      });
      await sendEmail(recipients, subject, html, text);
    }
  } catch (e) {
    console.error('Order notification email failed:', e);
  }

  return NextResponse.json({ token: public_token, order_number: order.order_number });
}
