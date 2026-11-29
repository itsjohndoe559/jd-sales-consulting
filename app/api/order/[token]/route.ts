// PUBLIC (no login) - see middleware.ts. The customer's status screen polls
// this. Looked up by the random public_token only, and returns only the
// PublicOrder fields (no internal id, no phone, no transaction link).

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { toPublicOrder } from '@/lib/ordersData';
import { getStoreStatus } from '@/lib/storeStatus';
import type { Order } from '@/lib/orders';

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

  return NextResponse.json(
    { order: toPublicOrder(data as Order), store: await getStoreStatus() },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
