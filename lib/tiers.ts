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
