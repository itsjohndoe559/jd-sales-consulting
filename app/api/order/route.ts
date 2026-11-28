// PUBLIC (no login) - see middleware.ts. Customers place delivery orders
// here. Treat every field as hostile: prices, fees and the total are always
// recomputed server-side from the products table and lib/orders.ts.

import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { supabaseServer } from '@/lib/supabase';
import { getProducts } from '@/lib/data';
import { getAvailable, orderNotifyRecipients } from '@/lib/ordersData';
import { sendEmail } from '@/lib/emailService';
import { money } from '@/lib/format';
import {
  DELIVERY_CITIES,
  MAX_QTY_PER_ITEM,
  formatPhone,
  paymentOption,
  quoteOrder,
} from '@/lib/orders';
import type { LineItem, Product } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function clean(v: unknown, max: number) {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad('Invalid request.');
  }

  // Honeypot: a hidden field real customers never see or fill in.
  if (clean(body.website, 200)) return bad('Invalid request.');

  const customer_name = clean(body.name, 80);
  let phone = typeof body.phone === 'string' ? body.phone.replace(/\D/g, '') : '';
  if (phone.length === 11 && phone.startsWith('1')) phone = phone.slice(1);
  const address_line = clean(body.address, 200);
  const city = clean(body.city, 60);
  const zip = clean(body.zip, 10);
  const notes = clean(body.notes, 500) || null;
  const method = clean(body.payment_method, 20);

  if (!customer_name) return bad('Please enter your name.');
  if (phone.length !== 10) return bad('Please enter a 10-digit phone number.');
  if (address_line.length < 4) return bad('Please enter your street address.');
  if (!DELIVERY_CITIES.includes(city)) return bad("Sorry, we don't deliver to that city.");
  if (!/^\d{5}$/.test(zip)) return bad('Please enter a 5-digit ZIP code.');
  const payment = paymentOption(method);
  if (!payment) return bad('Please choose a payment method.');

  // Items: [{ sku, qty }] only - anything else the browser sends is ignored.
  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
  const qtyBySku = new Map<string, number>();
  for (const raw of rawItems) {
    const sku = typeof raw?.sku === 'string' ? raw.sku : '';
    const qty = Number(raw?.qty);
    if (!sku || !Number.isInteger(qty) || qty < 1) continue;
    qtyBySku.set(sku, (qtyBySku.get(sku) ?? 0) + qty);
  }
  if (qtyBySku.size === 0) return bad('Your cart is empty.');

  const sb = supabaseServer();

  // Basic flood protection (serverless, so it lives in the database).
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const [{ count: phoneCount }, { count: allCount }] = await Promise.all([
    sb.from('orders').select('id', { count: 'exact', head: true }).eq('phone', phone).gte('created_at', tenMinAgo),
    sb.from('orders').select('id', { count: 'exact', head: true }).gte('created_at', tenMinAgo),
  ]);
  if ((phoneCount ?? 0) >= 3) {
    return bad('You just placed a few orders. Please wait a bit or text us directly.', 429);
  }
  if ((allCount ?? 0) >= 40) {
    return bad('We are getting a lot of orders right now. Please try again in a few minutes.', 429);
  }

  let products: Product[];
  let available: Record<string, number>;
  try {
    [products, available] = await Promise.all([getProducts(), getAvailable()]);
  } catch {
    return bad('Ordering is unavailable right now. Please try again shortly.', 500);
  }
  const bySku = new Map(products.map((p) => [p.sku, p]));

  const items: LineItem[] = [];
  for (const [sku, qty] of Array.from(qtyBySku)) {
    const p = bySku.get(sku);
    if (!p) return bad('One of the items in your cart is no longer available. Please refresh.');
    if (qty > MAX_QTY_PER_ITEM) return bad(`Max ${MAX_QTY_PER_ITEM} of each item per order.`);
    const left = available[sku] ?? 0;
    if (qty > left) {
      return bad(
        left <= 0
          ? `${p.name} just sold out. Please remove it and try again.`
          : `Only ${left} ${p.name} left. Please lower the quantity.`,
        409
      );
    }
    items.push({ sku: p.sku, name: p.name, price: Number(p.price), qty });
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
    .select('order_number')
    .single();

  if (error || !order) {
    return bad('Something went wrong placing your order. Please try again.', 500);
  }

  // Let Johnny know. An email failure must never fail the customer's order.
  try {
    const recipients = orderNotifyRecipients();
    if (recipients.length && process.env.RESEND_API_KEY) {
      const link = `${req.nextUrl.origin}/orders`;
      const lines = items.map((i) => `${i.qty} x ${i.name} (${i.sku}) - ${money(i.price * i.qty)}`);
      const text = [
        `New delivery order #${order.order_number}`,
        '',
        `${customer_name} - ${formatPhone(phone)}`,
        `${address_line}, ${city} ${zip}`,
        notes ? `Notes: ${notes}` : '',
        '',
        ...lines,
        '',
        `Subtotal: ${money(quote.subtotal)}`,
        `Delivery: ${money(quote.deliveryFee)}`,
        quote.paymentFee ? `${payment.method} fee: ${money(quote.paymentFee)}` : '',
        `Total: ${money(quote.total)} - paying with ${payment.method}`,
        '',
        `Open orders: ${link}`,
      ]
        .filter((l, i, arr) => l !== '' || arr[i - 1] !== '')
        .join('\n');
      const html = `<pre style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:14px;white-space:pre-wrap;">${escapeHtml(
        text
      )}</pre>`;
      await sendEmail(
        recipients,
        `New order #${order.order_number} - ${money(quote.total)} (${city})`,
        html,
        text
      );
    }
  } catch (e) {
    console.error('Order notification email failed:', e);
  }

  return NextResponse.json({ token: public_token, order_number: order.order_number });
}
