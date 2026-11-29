// PUBLIC (no login) - see middleware.ts. Only ever return what a customer
// is allowed to see: the item's order-page tag, photo, price, and a capped
// availability number. Never cost, internal names, or real stock counts.

import { NextResponse } from 'next/server';
import { getProducts } from '@/lib/data';
import { getAvailable, getCategoryNames } from '@/lib/ordersData';
import { MAX_QTY_PER_ITEM, parseFlavors } from '@/lib/orders';
import { getStoreStatus } from '@/lib/storeStatus';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const [products, available, categories, store] = await Promise.all([
      getProducts(),
      getAvailable(),
      getCategoryNames(),
      getStoreStatus(),
    ]);
    const menu = products
      .filter((p) => p.show_on_order !== false)
      .map((p) => ({
        sku: p.sku,
        tag: p.tag?.trim() || p.name,
        image: p.image_url || null,
        price: Number(p.price),
        deal: !!p.deal,
        category: p.category ?? null,
        flavors: parseFlavors(p.flavors),
        // Only a real markdown gets a struck-through "was" price.
        oldPrice:
          p.deal && p.old_price != null && Number(p.old_price) > Number(p.price)
            ? Number(p.old_price)
            : null,
        available: Math.max(0, Math.min(MAX_QTY_PER_ITEM, available[p.sku] ?? 0)),
      }))
      // In stock first (A-Z), sold out at the end (A-Z).
      .sort(
        (a, b) => Number(b.available > 0) - Number(a.available > 0) || a.tag.localeCompare(b.tag)
      );
    return NextResponse.json({ menu, categories, store });
  } catch {
    return NextResponse.json({ error: 'Menu Is Unavailable Right Now.' }, { status: 500 });
  }
}
