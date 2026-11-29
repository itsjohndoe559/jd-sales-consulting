// Dashboard-only (behind login). Live order lists for polling:
//   GET /api/orders            -> open orders (dashboard preview card)
//   GET /api/orders?scope=all  -> every order (Order Admin page)

import { NextRequest, NextResponse } from 'next/server';
import { getOpenOrders, getOrders } from '@/lib/ordersData';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const all = req.nextUrl.searchParams.get('scope') === 'all';
    const orders = all ? await getOrders() : await getOpenOrders();
    return NextResponse.json({ orders }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
