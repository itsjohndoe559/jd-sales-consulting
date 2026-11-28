// PUBLIC (no login) - see middleware.ts. Only ever return what a customer
// is allowed to see: SKU, name, price, and a capped availability number.
// Never cost, margins, or real stock counts.

import { NextResponse } from 'next/server';
import { getProducts } from '@/lib/data';
import { getAvailable } from '@/lib/ordersData';
import { MAX_QTY_PER_ITEM } from '@/lib/orders';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const [products, available] = await Promise.all([getProducts(), getAvailable()]);
    const menu = products.map((p) => ({
      sku: p.sku,
      name: p.name,
      price: Number(p.price),
      available: Math.max(0, Math.min(MAX_QTY_PER_ITEM, available[p.sku] ?? 0)),
    }));
    return NextResponse.json({ menu });
  } catch {
    return NextResponse.json({ error: 'Menu is unavailable right now.' }, { status: 500 });
  }
}
