// Dashboard-only (behind the login, unlike /api/order). Moves an order
// through new -> accepted -> on the way -> delivered, or cancels it.
// Delivered is the moment the order becomes a real sale.

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { recordSale } from '@/lib/sales';
import {
  ORDER_ACTIONS,
  STATUS_TIMESTAMP,
  formatPhone,
  paymentOption,
  type Order,
  type OrderAction,
} from '@/lib/orders';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const body = (await req.json().catch(() => ({}))) as { action?: string; reason?: string };
  const action = body.action as OrderAction;
  const rule = ORDER_ACTIONS[action];
  if (!rule) return NextResponse.json({ error: 'Unknown action' }, { status: 400 });

  const sb = supabaseServer();
  const { data: existing, error: fetchError } = await sb
    .from('orders')
    .select('*')
    .eq('id', params.id)
    .maybeSingle();

  if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 });
  if (!existing) return NextResponse.json({ error: 'Order not found' }, { status: 404 });

  const order = existing as Order;
  if (!(rule.from as readonly string[]).includes(order.status)) {
    return NextResponse.json(
      { error: `Order is already ${order.status.replace('_', ' ')}.` },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();
  const update: Record<string, unknown> = { status: rule.to, updated_at: now };
  const tsField = STATUS_TIMESTAMP[rule.to];
  if (tsField) update[tsField] = now;
  if (action === 'cancel') update.cancel_reason = body.reason?.trim().slice(0, 300) || null;

  // Conditional on the status we just read, so a double-tap (or two
  // phones) can't deliver the same order twice.
  const { data: claimed, error: updError } = await sb
    .from('orders')
    .update(update)
    .eq('id', order.id)
    .eq('status', order.status)
    .select()
    .maybeSingle();

  if (updError) return NextResponse.json({ error: updError.message }, { status: 500 });
  if (!claimed) {
    return NextResponse.json({ error: 'Order changed - refresh and try again.' }, { status: 409 });
  }

  if (action !== 'delivered') {
    return NextResponse.json({ order: claimed });
  }

  // Delivered: log the real sale (transaction + inventory + paid invoice).
  try {
    const payment = paymentOption(order.payment_method);
    const { transaction } = await recordSale(sb, {
      payment_method: payment?.txnMethod ?? 'Other',
      // Strip the order-page tag - transactions keep the plain LineItem shape.
      items: order.items.map(({ sku, name, price, qty }) => ({ sku, name, price, qty })),
      extraCharges: Number(order.delivery_fee) + Number(order.payment_fee),
      customer_name: order.customer_name || null,
      customer_contact: `${formatPhone(order.phone)} - ${order.address_line}, ${order.city}${order.zip ? ` ${order.zip}` : ''}`,
    });

    const { data: done, error } = await sb
      .from('orders')
      .update({ transaction_id: transaction.id })
      .eq('id', order.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ order: done });
  } catch (e) {
    // Put the order back so Johnny can retry.
    await sb
      .from('orders')
      .update({ status: order.status, delivered_at: null, updated_at: new Date().toISOString() })
      .eq('id', order.id);
    return NextResponse.json(
      { error: `Couldn't log the sale: ${(e as Error).message}` },
      { status: 500 }
    );
  }
}

// Permanently delete an order record. Only the order goes - if it was
// already delivered, its sale/inventory/invoice stay put (void the sale in
// Transactions if that should go too). Deleting an open order frees the
// stock it was holding.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const sb = supabaseServer();
  const { data, error } = await sb.from('orders').delete().eq('id', params.id).select('id');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
