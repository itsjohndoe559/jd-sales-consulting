// Dashboard-only (behind login - note this path does NOT match the public
// /api/order exemption in middleware.ts). Read / rename the 3 /order
// category filters.

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { getCategoryNames } from '@/lib/ordersData';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  return NextResponse.json({ names: await getCategoryNames() });
}

export async function PUT(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { names?: unknown };
  const names = Array.isArray(body.names) ? body.names : [];
  if (names.length !== 3) return NextResponse.json({ error: 'Send all 3 names.' }, { status: 400 });

  const rows = names.map((n, i) => ({
    slot: i + 1,
    name: (typeof n === 'string' ? n.trim().slice(0, 30) : '') || `Category ${i + 1}`,
  }));

  const sb = supabaseServer();
  const { error } = await sb.from('order_categories').upsert(rows, { onConflict: 'slot' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ names: rows.map((r) => r.name) });
}
