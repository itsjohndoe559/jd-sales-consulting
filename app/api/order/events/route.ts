// PUBLIC (no login) - see middleware.ts. Browsing signals for the personal
// menu order: what a LOGGED-IN customer adds to / removes from the cart,
// opens flavors on, or adds while searching. Logged-out visits are ignored.
// Only SKUs + a kind are stored (menu_events, supabase/order-upgrades.sql);
// rows older than 90 days are cleaned up here now and then.

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { CUSTOMER_COOKIE, customerIdFromToken } from '@/lib/customers';
import { EVENT_KINDS, type EventKind } from '@/lib/menuRank';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const MAX_PER_CALL = 30;
const MAX_PER_HOUR = 400;

export async function POST(req: NextRequest) {
  const ok = new NextResponse(null, { status: 204 });
  const customerId = await customerIdFromToken(req.cookies.get(CUSTOMER_COOKIE)?.value);
  if (!customerId) return ok;

  let body: { events?: unknown };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return ok;
  }
  const raw = Array.isArray(body.events) ? body.events.slice(0, MAX_PER_CALL) : [];
  const rows = raw
    .map((e) => ({
      sku: typeof e?.sku === 'string' ? e.sku : '',
      kind: e?.kind as EventKind,
    }))
    .filter((e) => /^[A-Za-z0-9._-]{1,40}$/.test(e.sku) && EVENT_KINDS.includes(e.kind))
    .map((e) => ({ ...e, customer_id: customerId }));
  if (rows.length === 0) return ok;

  try {
    const sb = supabaseServer();
    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    const { count } = await sb
      .from('menu_events')
      .select('id', { count: 'exact', head: true })
      .eq('customer_id', customerId)
      .gte('created_at', hourAgo);
    if ((count ?? 0) >= MAX_PER_HOUR) return ok;
    await sb.from('menu_events').insert(rows);
    if (Math.random() < 0.02) {
      const cutoff = new Date(Date.now() - 90 * 86_400_000).toISOString();
      await sb.from('menu_events').delete().lt('created_at', cutoff);
    }
  } catch {
    // Table not set up yet (order-upgrades.sql) or a hiccup - never matters to the customer.
  }
  return ok;
}
