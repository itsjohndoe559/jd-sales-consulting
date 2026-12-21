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
  CONTACT_TYPES,
  contactString,
  normalizeAccountContact,
  parseContactString,
  type ContactType,
  parseFlavors,
  priceCart,
  quoteOrder,
  validBundle,
  type OrderItem,
} from '@/lib/orders';
import type { Product } from '@/lib/types';
import { setCustomerCookie, upsertCustomerForOrder } from '@/lib/customers';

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

  // Closed does NOT block orders - the point is letting customers order
  // while Johnny is out so he can stack them for his next run.

  const customer_name = clean(body.name, 80); // optional - the form no longer asks
  // Contact = the account key: phone (10 digits) / Instagram / Snapchat username.
  // Older clients send just `phone` (free text) - treat that as before.
  let contactType: ContactType = CONTACT_TYPES.includes(body.contact_type as ContactType)
    ? (body.contact_type as ContactType)
    : 'phone';
  const rawContact = typeof body.contact === 'string' ? body.contact : typeof body.phone === 'string' ? body.phone : '';
  let accountContact = normalizeAccountContact(contactType, rawContact);
  if (!accountContact && body.contact_type === undefined) {
    // legacy free-text box: a phone number or a username
    const legacy = parseContactString(clean(rawContact, 60));
    if (legacy && normalizeAccountContact(legacy.type, legacy.value)) {
      contactType = legacy.type;
      accountContact = legacy.value;
    }
  }
  const phone = accountContact ? contactString(contactType, accountContact) : '';
  const address_line = clean(body.address, 200);
  const city = clean(body.city, 60);
  const zip = clean(body.zip, 10);
  const notes = clean(body.notes, 500) || null;
  const method = clean(body.payment_method, 20);

  if (!phone) {
    return bad(contactType === 'phone' ? 'Please Enter A 10-Digit Phone Number.' : 'Please Enter Your Username.');
  }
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

  // Idempotency: the page sends one key per checkout attempt. A double tap or
  // a retry after a dropped connection returns the SAME order instead of
  // placing a second one. (Needs supabase/order-upgrades.sql; without the
  // column this quietly does nothing.)
  const idemKey =
    typeof body.idempotency_key === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(body.idempotency_key)
      ? body.idempotency_key
      : null;
  async function existingFor(key: string) {
    const { data } = await sb
      .from('orders')
      .select('public_token, order_number, customer_id')
      .eq('idempotency_key', key)
      .maybeSingle();
    return data as { public_token: string; order_number: number; customer_id: string | null } | null;
  }
  async function replay(prev: { public_token: string; order_number: number; customer_id: string | null }) {
    const res = NextResponse.json({ token: prev.public_token, order_number: prev.order_number });
    if (prev.customer_id) await setCustomerCookie(res, prev.customer_id);
    return res;
  }
  if (idemKey) {
    const prev = await existingFor(idemKey).catch(() => null);
    if (prev) return replay(prev);
  }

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
      const price = Number(p.price);
      const oldPrice = p.deal && p.old_price != null && Number(p.old_price) > price ? Number(p.old_price) : undefined;
      const bundlePrice = validBundle(price, p.bundle_price != null ? Number(p.bundle_price) : null)
        ? Number(p.bundle_price)
        : undefined;
      items.push({
        sku: p.sku,
        name: p.name,
        price,
        qty: l.qty,
        tag,
        ...(l.flavor ? { flavor: l.flavor } : {}),
        ...(oldPrice ? { oldPrice } : {}),
        ...(bundlePrice ? { bundlePrice } : {}),
      });
    }
  }

  // Same math the order page shows: sale prices + 2-for bundles.
  const pricing = priceCart(items);
  const quote = quoteOrder(items, city, payment.method, pricing.bundleDiscount);
  const public_token = randomBytes(16).toString('hex');

  // The account is created on a contact's first order (and logged in below).
  // An accounts hiccup must never block the order itself.
  let customer_id: string | null = null;
  try {
    customer_id = await upsertCustomerForOrder(contactType, accountContact as string, customer_name);
  } catch (e) {
    console.error('Customer account upsert failed:', e);
  }

  const row = {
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
      ...(customer_id ? { customer_id } : {}),
  };
  // Try with every optional column, dropping any the database doesn't have
  // yet (orders.discounts: bundles.sql, orders.idempotency_key: order-upgrades.sql).
  const extras: Record<string, unknown> = { discounts: pricing.discounts };
  if (idemKey) extras.idempotency_key = idemKey;
  let order: { order_number: number; created_at: string } | null = null;
  let error: { message: string; code?: string } | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    ({ data: order, error } = await sb.from('orders').insert({ ...row, ...extras }).select('order_number, created_at').single());
    if (!error) break;
    if (error.code === '23505' && idemKey) {
      // Same key landed twice at once - hand back the order that won.
      const prev = await existingFor(idemKey).catch(() => null);
      if (prev) return replay(prev);
      break;
    }
    const missing = Object.keys(extras).find((k) => new RegExp(k, 'i').test(error!.message));
    if (!missing) break;
    delete extras[missing];
  }

  if (error || !order) {
    return bad('Something Went Wrong Placing Your Order. Please Try Again.', 500);
  }

  // Let Johnny know. An email failure must never fail the customer's order.
  try {
    const recipients = orderNotifyRecipients();
    if (recipients.length && process.env.RESEND_API_KEY) {
      // New customer = nothing delivered to this account before (safety check for drivers).
      let newCustomer = true;
      if (customer_id) {
        const { count } = await sb
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('customer_id', customer_id)
          .eq('status', 'delivered');
        newCustomer = (count ?? 0) === 0;
      }
      const { subject, html, text } = buildOrderEmail({
        newCustomer,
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
        discounts: pricing.discounts,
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

  const res = NextResponse.json({ token: public_token, order_number: order.order_number });
  if (customer_id) await setCustomerCookie(res, customer_id); // auto-login
  return res;
}
