// Dashboard-only (behind login). Open orders for the dashboard's Order
// Admin preview card, which polls this to stay live.

import { NextResponse } from 'next/server';
import { getOpenOrders } from '@/lib/ordersData';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const orders = await getOpenOrders();
    return NextResponse.json({ orders }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
