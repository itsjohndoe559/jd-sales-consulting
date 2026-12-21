// PUBLIC (no login) - see middleware.ts. The customer's status screen polls
// this. Looked up by the random public_token only, and returns only the
// PublicOrder fields (no internal id, no phone, no transaction link).

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { toPublicOrder } from '@/lib/ordersData';
import { getStoreStatus } from '@/lib/storeStatus';
import { reviewsFor } from '@/lib/reviews';
import type { Order } from '@/lib/orders';
import { DRIVE_LOOKBACK_DAYS, ETA_QUEUE_WINDOW_HOURS, etaMinutes, onTheWayMinutes, ordersAhead, type DriveSample } from '@/lib/eta';

// Johnny's recent delivered runs (for the On The Way ETA), cached a few minutes - the status page polls.
let driveCache: { at: number; rows: DriveSample[] } | null = null;
async function recentDrives(sb: ReturnType<typeof supabaseServer>): Promise<DriveSample[]> {
  if (driveCache && Date.now() - driveCache.at < 10 * 60_000) return driveCache.rows;
  const since = new Date(Date.now() - DRIVE_LOOKBACK_DAYS * 86_400_000).toISOString();
  const { data, error } = await sb
    .from('orders')
    .select('city, on_the_way_at, delivered_at')
    .eq('status', 'delivered')
    .gte('delivered_at', since)
    .not('on_the_way_at', 'is', null)
    .limit(1000);
  if (error) throw new Error(error.message);
  driveCache = { at: Date.now(), rows: (data ?? []) as DriveSample[] };
  return driveCache.rows;
}

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  const token = params.token;
  if (!/^[a-f0-9]{32}$/.test(token)) {
    return NextResponse.json({ error: 'Order Not Found.' }, { status: 404 });
  }

  const sb = supabaseServer();
  const { data, error } = await sb
    .from('orders')
    .select('*')
    .eq('public_token', token)
    .maybeSingle();

  if (error) return NextResponse.json({ error: 'Try Again Shortly.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Order Not Found.' }, { status: 404 });

  const order = data as Order;
  // ORDER ETA: only once accepted and until delivered. Just a target time -
  // nothing about other orders reaches the customer.
  let eta: { target: string } | null = null;
  if ((order.status === 'accepted' || order.status === 'on_the_way') && order.accepted_at) {
    try {
      const since = new Date(new Date(order.accepted_at).getTime() - ETA_QUEUE_WINDOW_HOURS * 3_600_000).toISOString();
      const { data: queue } = await sb
        .from('orders')
        .select('accepted_at, delivered_at, cancelled_at')
        .neq('id', order.id)
        .gte('accepted_at', since)
        .lt('accepted_at', order.accepted_at);
      const minutes = etaMinutes(ordersAhead(order.accepted_at, queue ?? []), order.city);
      eta = { target: new Date(new Date(order.accepted_at).getTime() + minutes * 60_000).toISOString() };
    } catch {}
    // On The Way: switch to his real average drive time (keeps the queue estimate if there isn't enough history).
    if (order.status === 'on_the_way' && order.on_the_way_at) {
      try {
        const drive = onTheWayMinutes(await recentDrives(sb), order.city);
        if (drive !== null) eta = { target: new Date(new Date(order.on_the_way_at).getTime() + drive * 60_000).toISOString() };
      } catch {}
    }
  }
  const review = order.status === 'delivered' ? (await reviewsFor([order.id])).get(order.id) ?? null : null;
  return NextResponse.json(
    {
      order: toPublicOrder(order),
      store: await getStoreStatus(),
      eta,
      review: review ? { rating: review.rating, feedback: review.feedback, createdAt: review.createdAt } : null,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
