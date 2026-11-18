import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { ACCOUNT_TYPES } from '@/lib/financials';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * PATCH { name?, type?, color?, active? }
 * Renaming carries over to every ledger row (foreign key with on update cascade).
 * Accounts are archived (active = false), never deleted, so old rows stay intact.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });

  const update: Record<string, unknown> = {};
  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    update.name = name;
  }
  if (body.type !== undefined) {
    if (!(ACCOUNT_TYPES as readonly string[]).includes(body.type))
      return NextResponse.json({ error: 'Unknown type' }, { status: 400 });
    update.type = body.type;
  }
  if (body.color !== undefined) {
    if (!/^#[0-9a-fA-F]{6}$/.test(String(body.color)))
      return NextResponse.json({ error: 'Color must look like #A1B2C3' }, { status: 400 });
    update.color = body.color;
  }
  if (body.active !== undefined) update.active = Boolean(body.active);
  if (Object.keys(update).length === 0) return NextResponse.json({ success: true });

  const sb = supabaseServer();
  const { error } = await sb.from('ledger_accounts').update(update).eq('id', params.id);
  if (error) {
    const msg = error.message.includes('duplicate')
      ? 'An account with that name already exists'
      : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}
