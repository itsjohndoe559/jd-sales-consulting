// Customer tier chip (VIP / REGULAR / NEW / NOT VERIFIED), used on
// Customer Admin, Order Admin and the dashboard order card.

import { TIER_LABELS } from '@/lib/tiers';
import type { TierKey } from '@/lib/trendsMath';
export type { TierKey };

export const TIER_CHIP: Record<TierKey, string> = {
  vip: 'bg-[#F5C542]/15 text-[#F5C542] border-[#F5C542]/50',
  regular: 'bg-jdgreen/15 text-jdgreen border-jdgreen/50',
  new: 'bg-sky-500/15 text-sky-400 border-sky-500/50',
  not_verified: 'bg-jdred/15 text-jdred border-jdred/50',
  none: 'bg-white/5 text-slate border-line',
  guest: 'bg-white/5 text-slate border-line',
};

export const TIER_NAME: Record<TierKey, string> = { ...TIER_LABELS, none: 'NO TIER', guest: 'NO ACCOUNT' };

/** Same names in regular case, for lists and legends. */
export const TIER_TITLE: Record<TierKey, string> = {
  vip: 'VIP',
  regular: 'Regular',
  new: 'New',
  not_verified: 'Not Verified',
  none: 'No Tier',
  guest: 'No Account',
};

export default function TierChip({ tier, size = 'sm' }: { tier: TierKey; size?: 'sm' | 'md' }) {
  return (
    <span
      className={`font-extrabold tracking-wider rounded-full border whitespace-nowrap ${
        size === 'md' ? 'text-[10px] px-2 py-0.5' : 'text-[9px] px-1.5 py-0.5'
      } ${TIER_CHIP[tier]}`}
    >
      {TIER_NAME[tier]}
    </span>
  );
}
