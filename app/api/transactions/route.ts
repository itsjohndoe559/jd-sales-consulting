import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { recordSale } from '@/lib/sales';
import type { LineItem } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;


export async function GET(req: NextRequest) {
  const sb = supabaseServer();
  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get('limit') ?? 500);

  const { data, error } = await sb
    .from('transactions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ transactions: data });
}

// The Add Sale flow: inserts the transaction, decrements inventory for each
// line item, and auto-generates a paid invoice (see lib/sales.ts).
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { payment_method, items } = body as {
    payment_method: string;
    items: LineItem[];
  };

  if (!payment_method || !items || items.length === 0) {
    return NextResponse.json(
      { error: 'payment_method and at least one item are required' },
      { status: 400 }
    );
  }

  try {
    const result = await recordSale(supabaseServer(), { payment_method, items });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// Void a transaction (soft delete) or edit its items/payment method.
// Reverses old inventory adjustments and, if items changed, inserts new ones,
// keeping the linked invoice in sync.
export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const { id, voided, payment_method, items } = body as {
    id: string;
    voided?: boolean;
    payment_method?: string;
    items?: LineItem[];
  };

  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }

  const sb = supabaseServer();

  const { data: existing, error: fetchError } = await sb
    .from('transactions')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: fetchError?.message ?? 'Transaction not found' },
      { status: 404 }
    );
  }

  // Simple void toggle — no item/inventory changes.
  if (voided !== undefined && items === undefined) {
    const { data, error } = await sb
      .from('transactions')
      .update({ voided })
      .eq('id', id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ transaction: data });
  }

  // Editing items: reverse the old inventory adjustments, apply the new ones,
  // recompute total, and keep the linked invoice's items/total in sync.
  if (items) {
    const oldItems = existing.items as LineItem[];
    const reversal = oldItems.map((i) => ({
      sku: i.sku,
      change: i.qty,
      reason: 'manual',
      note: `Edit reversal for ${id}`,
    }));
    const newAdjustments = items.map((i) => ({
      sku: i.sku,
      change: -i.qty,
      reason: 'manual',
      note: `Edit for ${id}`,
    }));

    const { error: adjError } = await sb
      .from('inventory_adjustments')
      .insert([...reversal, ...newAdjustments]);
    if (adjError) {
      return NextResponse.json({ error: adjError.message }, { status: 500 });
    }

    const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    const method = payment_method ?? existing.payment_method;

    const { data: updatedTxn, error: txnError } = await sb
      .from('transactions')
      .update({ items, total, payment_method: method })
      .eq('id', id)
      .select()
      .single();

    if (txnError) {
      return NextResponse.json({ error: txnError.message }, { status: 500 });
    }

    await sb
      .from('invoices')
      .update({ items, subtotal: total, total, payment_method: method })
      .eq('transaction_id', id);

    return NextResponse.json({ transaction: updatedTxn });
  }

  return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
}
