import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { getAccounts } from '@/lib/financialsData';
import { ACCOUNT_TYPES } from '@/lib/financials';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  return NextResponse.json({ accounts: await getAccounts() });
}

/** POST { name, type, color? } - adds a new account or card. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? '').trim();
  const type = String(body?.type ?? '');
  const color = /^#[0-9a-fA-F]{6}$/.test(String(body?.color ?? '')) ? body.color : '#8A93A0';
  if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  if (!(ACCOUNT_TYPES as readonly string[]).includes(type))
    return NextResponse.json({ error: 'Pick a type' }, { status: 400 });

  const sb = supabaseServer();
  const { data: last } = await sb
    .from('ledger_accounts')
    .select('sort')
    .order('sort', { ascending: false })
    .limit(1);
  const { error } = await sb
    .from('ledger_accounts')
    .insert({ name, type, color, sort: Number(last?.[0]?.sort ?? 0) + 1 });
  if (error) {
    const msg = error.message.includes('duplicate')
      ? 'An account with that name already exists'
      : error.message.includes('ledger_accounts')
      ? 'Run supabase/financials-accounts.sql in Supabase first'
      : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}
