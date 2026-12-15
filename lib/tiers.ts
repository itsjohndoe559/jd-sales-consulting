// Customer tiers (Customer Admin). Client-safe - no database code here.
//
// VIP = top 5 spenders + top 5 by orders (customers with a delivered order).
// REGULAR = 3+ orders. NEW = no delivered order yet. NOT VERIFIED = we
// cancelled them as Not Verified and they've never had a delivery.
// Anyone else (1-2 delivered orders) has no tier.

export type CustomerTier = 'vip' | 'regular' | 'new' | 'not_verified';

export const TIER_LABELS: Record<CustomerTier, string> = {
  vip: 'VIP',
  regular: 'REGULAR',
  new: 'NEW',
  not_verified: 'NOT VERIFIED',
};

export const VIP_TOP_N = 5;
export const REGULAR_MIN_ORDERS = 3;

export type TierInput = {
  id: string;
  /** Non-cancelled orders. */
  orders: number;
  /** Total of non-cancelled orders. */
  spent: number;
  delivered: number;
  /** Has an order we cancelled as Not Verified. */
  notVerified: boolean;
};

/** The one tier rule, shared by Customer Admin and Order Admin. */
export function computeTiers(list: TierInput[]): Map<string, CustomerTier | null> {
  const proven = list.filter((c) => c.delivered > 0);
  const vip = new Set<string>();
  const top = (cmp: (a: TierInput, b: TierInput) => number) =>
    [...proven].sort(cmp).slice(0, VIP_TOP_N).forEach((c) => vip.add(c.id));
  top((a, b) => b.spent - a.spent || b.orders - a.orders);
  top((a, b) => b.orders - a.orders || b.spent - a.spent);
  const out = new Map<string, CustomerTier | null>();
  for (const c of list) {
    out.set(
      c.id,
      c.delivered === 0
        ? c.notVerified
          ? 'not_verified'
          : 'new'
        : vip.has(c.id)
        ? 'vip'
        : c.orders >= REGULAR_MIN_ORDERS
        ? 'regular'
        : null
    );
  }
  return out;
}
