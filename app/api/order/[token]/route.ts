// PUBLIC (no login) - see middleware.ts. The customer's status screen polls
// this. Looked up by the random public_token only, and returns only the
// PublicOrder fields (no internal id, no phone, no transaction link).

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { toPublicOrder } from '@/lib/ordersData';
import { getStoreStatus } from '@/lib/storeStatus';
import { reviewsFor } from '@/lib/reviews';
import type { Order } from '@/lib/orders';
import { ETA_QUEUE_WINDOW_HOURS, etaMinutes, ordersAhead } from '@/lib/eta';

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
