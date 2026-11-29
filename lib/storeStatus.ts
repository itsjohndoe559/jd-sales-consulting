// Open / closed sign for /order - server only. One row in store_status.
// Closed with a back_at that has already passed counts as open again, so
// the sign flips back on its own at the time Johnny set.

import { supabaseServer } from './supabase';
import type { StoreStatus } from './orders';

export async function getStoreStatus(): Promise<StoreStatus> {
  try {
    const sb = supabaseServer();
    const { data, error } = await sb.from('store_status').select('is_open, back_at').eq('id', 1).maybeSingle();
    if (error || !data) return { isOpen: true, backAt: null }; // table not set up yet = open
    const backAt = (data.back_at as string | null) ?? null;
    const reopened = !data.is_open && backAt !== null && new Date(backAt).getTime() <= Date.now();
    if (data.is_open || reopened) return { isOpen: true, backAt: null };
    return { isOpen: false, backAt };
  } catch {
    return { isOpen: true, backAt: null };
  }
}
