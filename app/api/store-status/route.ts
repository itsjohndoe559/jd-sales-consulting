// Dashboard-only (behind login). Read / set the /order open-closed sign.

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { getStoreStatus } from '@/lib/storeStatus';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  return NextResponse.json(await getStoreStatus(), { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { isOpen?: unknown; backAt?: unknown };
  const isOpen = body.isOpen === true;
  let backAt: string | null = null;
  if (!isOpen && typeof body.backAt === 'string' && body.backAt) {
    const t = new Date(body.backAt);
    if (Number.isNaN(t.getTime())) return NextResponse.json({ error: 'Invalid time.' }, { status: 400 });
    if (t.getTime() <= Date.now()) return NextResponse.json({ error: 'Pick A Time In The Future.' }, { status: 400 });
    backAt = t.toISOString();
  }

  const sb = supabaseServer();
  const { error } = await sb
    .from('store_status')
    .upsert({ id: 1, is_open: isOpen, back_at: backAt, updated_at: new Date().toISOString() }, { onConflict: 'id' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(await getStoreStatus());
}
