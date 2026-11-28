// PUBLIC (no login) - see middleware.ts. Only ever return what a customer
// is allowed to see: the item's order-page tag, photo, price, and a capped
// availability number. Never cost, internal names, or real stock counts.

import { NextResponse } from 'next/server';
import { getProducts } from '@/lib/data';
import { getAvailable } from '@/lib/ordersData';
import { MAX_QTY_PER_ITEM } from '@/lib/orders';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const [products, available] = await Promise.all([getProducts(), getAvailable()]);
    const menu = products
      .map((p) => ({
        sku: p.sku,
        tag: p.tag?.trim() || p.name,
        image: p.image_url || null,
        price: Number(p.price),
        available: Math.max(0, Math.min(MAX_QTY_PER_ITEM, available[p.sku] ?? 0)),
      }))
      .filter((m) => m.available > 0)
      .sort((a, b) => a.tag.localeCompare(b.tag));
    return NextResponse.json({ menu });
  } catch {
    return NextResponse.json({ error: 'Menu Is Unavailable Right Now.' }, { status: 500 });
  }
}
