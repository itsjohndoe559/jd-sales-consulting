// Dashboard-only (behind the login, unlike /api/order). Moves an order
// through new -> accepted -> on the way -> delivered, or cancels it.
//
// "On The Way" is the moment the order becomes a real sale (transaction +
// inventory + paid invoice), so Johnny can stack several orders on one run
// and mark them Delivered at the end. Delivered straight from Accepted
// logs the sale then. Cancelling an order that was already logged voids
// its transaction and puts the stock back.

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { recordSale } from '@/lib/sales';
import {
  CANCEL_REASONS,
  ORDER_ACTIONS,
  STATUS_TIMESTAMP,
  formatPhone,
  mergeForSale,
  paymentOption,
  type Order,
  type OrderAction,
} from '@/lib/orders';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type Sb = ReturnType<typeof supabaseServer>;

async function logSale(sb: Sb, order: Order) {
  const payment = paymentOption(order.payment_method);
  const { transaction } = await recordSale(sb, {
    payment_method: payment?.txnMethod ?? 'Other',
    // One plain LineItem per SKU - flavor/tag detail stays on the order.
    items: mergeForSale(order.items),
    extraCharges: Number(order.delivery_fee) + Number(order.payment_fee),
    customer_name: order.customer_name || null,
    customer_contact: `${formatPhone(order.phone)} - ${order.address_line}, ${order.city}${order.zip ? ` ${order.zip}` : ''}`,
  });
  return transaction.id as string;
}

/** Cancelled after the sale was logged: void it and return the stock. */
async function reverseSale(sb: Sb, order: Order) {
  if (!order.transaction_id) return;
  const { error: vErr } = await sb.from('transactions').update({ voided: true }).eq('id', order.transaction_id);
  if (vErr) throw new Error(vErr.message);
  const back = mergeForSale(order.items).map((i) => ({
    sku: i.sku,
    change: i.qty,
    reason: 'manual',
    note: `Cancelled order #${order.order_number} (voided ${order.transaction_id})`,
  }));
  const { error: aErr } = await sb.from('inventory_adjustments').insert(back);
  if (aErr) throw new Error(aErr.message);
}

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
  if (action === 'cancel') {
    // One of the 3 Order Admin options; anything else counts as Other.
    const r = (CANCEL_REASONS as readonly string[]).find((x) => x.toLowerCase() === (body.reason ?? '').trim().toLowerCase());
    update.cancel_reason = r ?? 'Other';
  }

  // Conditional on the status we just read, so a double-tap (or two
  // phones) can't move / log the same order twice.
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

  const needsSale = (action === 'on_the_way' || action === 'delivered') && !order.transaction_id;
  const needsReversal = action === 'cancel' && !!order.transaction_id;
  if (!needsSale && !needsReversal) return NextResponse.json({ order: claimed });

  try {
    if (needsReversal) {
      await reverseSale(sb, order);
      return NextResponse.json({ order: claimed });
    }
    const transaction_id = await logSale(sb, order);
    const { data: done, error } = await sb
      .from('orders')
      .update({ transaction_id })
      .eq('id', order.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ order: done });
  } catch (e) {
    // Put the order back so Johnny can retry.
    const revert: Record<string, unknown> = { status: order.status, updated_at: new Date().toISOString() };
    if (tsField) revert[tsField] = order[tsField] ?? null;
    if (action === 'cancel') revert.cancel_reason = order.cancel_reason;
    await sb.from('orders').update(revert).eq('id', order.id);
    return NextResponse.json(
      { error: `${needsReversal ? "Couldn't undo the sale" : "Couldn't log the sale"}: ${(e as Error).message}` },
      { status: 500 }
    );
  }
}

// Permanently delete an order record. Only the order goes - if it was
// already logged as a sale (On The Way / Delivered), its sale/inventory/invoice stay put (void the sale in
// Transactions if that should go too). Deleting an open order frees the
// stock it was holding.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const sb = supabaseServer();
  const { data, error } = await sb.from('orders').delete().eq('id', params.id).select('id');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
