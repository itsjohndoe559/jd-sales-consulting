// Recording a completed sale: transaction + inventory deduction + paid
// invoice. Shared by Add Sale (/api/transactions POST) and delivered
// orders (/api/orders/[id]) so both write exactly the same rows.

import { supabaseServer } from './supabase';
import type { LineItem } from './types';

type Sb = ReturnType<typeof supabaseServer>;

export async function nextInvoiceNumber(sb: Sb) {
  const { data, error } = await sb
    .from('invoices')
    .select('invoice_number')
    .order('created_at', { ascending: false })
    .limit(1);

  if (error) throw new Error(error.message);

  if (!data || data.length === 0) {
    return 'JD-0100';
  }

  const last = data[0].invoice_number as string; // e.g. 'JD-0148'
  const match = last.match(/(\d+)$/);
  const num = match ? parseInt(match[1], 10) + 1 : 100;
  const padded = String(num).padStart(4, '0');
  return `JD-${padded}`;
}

/**
 * The transaction's total is always the sum of its product line items -
 * Dashboard, P&L, Reports and Financials all rely on that. Anything charged
 * on top (delivery fee, $1 payment fee) only goes on the invoice, as
 * `shipping`, so it shows on the customer's paperwork without changing
 * product revenue numbers.
 */
export async function recordSale(
  sb: Sb,
  opts: {
    payment_method: string;
    items: LineItem[];
    extraCharges?: number;
    customer_name?: string | null;
    customer_contact?: string | null;
  }
) {
  const { payment_method, items } = opts;
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);

  const { data: txn, error: txnError } = await sb
    .from('transactions')
    .insert({ payment_method, items, total })
    .select()
    .single();

  if (txnError) throw new Error(txnError.message);

  const adjustments = items.map((i) => ({
    sku: i.sku,
    change: -i.qty,
    reason: 'sale',
    note: `Sale ${txn.id}`,
  }));

  const { error: adjError } = await sb.from('inventory_adjustments').insert(adjustments);
  if (adjError) throw new Error(adjError.message);

  const invoiceNumber = await nextInvoiceNumber(sb);
  const shipping = opts.extraCharges ?? 0;

  const { data: invoice, error: invError } = await sb
    .from('invoices')
    .insert({
      invoice_number: invoiceNumber,
      transaction_id: txn.id,
      customer_name: opts.customer_name ?? null,
      customer_contact: opts.customer_contact ?? null,
      items,
      subtotal: total,
      shipping,
      total: total + shipping,
      payment_method,
      paid_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (invError) throw new Error(invError.message);

  return { transaction: txn, invoice };
}
