// ORDER REVIEWS - server only. One review per order (order_reviews table),
// allowed once the order is Delivered. Private: only the customer's own
// order page and the admin pages ever read them.

import { supabaseServer } from './supabase';
import { fetchAll } from './fetchAll';

export type Review = { orderId: string; rating: number; feedback: string | null; createdAt: string };

/** Reviews for these order ids (missing table -> none). */
export async function reviewsFor(orderIds: string[]): Promise<Map<string, Review>> {
  const out = new Map<string, Review>();
  if (orderIds.length === 0) return out;
  try {
    const sb = supabaseServer();
    for (let i = 0; i < orderIds.length; i += 150) {
      const { data, error } = await sb
        .from('order_reviews')
        .select('order_id, rating, feedback, created_at')
        .in('order_id', orderIds.slice(i, i + 150));
      if (error) return out;
      for (const r of data ?? []) {
        out.set(r.order_id as string, {
          orderId: r.order_id as string,
          rating: Number(r.rating),
          feedback: (r.feedback as string | null) ?? null,
          createdAt: r.created_at as string,
        });
      }
    }
  } catch {}
  return out;
}

export type ReviewRow = Review & { customerId: string | null };

/** Every review, newest first (for Customer Admin). Missing table -> []. */
export async function allReviews(): Promise<ReviewRow[]> {
  try {
    const sb = supabaseServer();
    const rows = await fetchAll<{ order_id: string; customer_id: string | null; rating: number; feedback: string | null; created_at: string }>(
      (from, to) =>
        sb
          .from('order_reviews')
          .select('order_id, customer_id, rating, feedback, created_at')
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to)
    );
    return rows.map((r) => ({
      orderId: r.order_id,
      customerId: r.customer_id,
      rating: Number(r.rating),
      feedback: r.feedback,
      createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}
