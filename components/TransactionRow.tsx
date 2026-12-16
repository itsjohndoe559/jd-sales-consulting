'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { money, dateTime, channelFor } from '@/lib/format';
import { Button, StatPill } from './admin/ui';
import type { Transaction } from '@/lib/types';

export default function TransactionRow({ t }: { t: Transaction }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const channel = channelFor(t.payment_method);

  async function toggleVoid() {
    setBusy(true);
    await fetch('/api/transactions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: t.id, voided: !t.voided }),
    });
    setBusy(false);
    router.refresh();
  }

  const itemsLabel = t.items
    .map((i) => `${i.name} (${i.sku})${i.qty > 1 ? ` ×${i.qty}` : ''}`)
    .join(' + ');

  const channelBadge = <StatPill tone={channel === 'Cash' ? 'green' : 'blue'}>{t.payment_method}</StatPill>;
  const voidPill = t.voided ? <StatPill tone="red">Void</StatPill> : null;
  const total = (
    <span className={`font-semibold tabular ${t.voided ? 'line-through text-white/45' : ''}`}>{money(t.total)}</span>
  );
  const voidBtn = (
    <Button
      variant={t.voided ? 'secondary' : 'ghost'}
      size="sm"
      icon={t.voided ? 'repeat' : 'xCircle'}
      onClick={toggleVoid}
      disabled={busy}
      className="min-h-[36px]"
    >
      {t.voided ? 'Restore' : 'Void'}
    </Button>
  );

  const dim = t.voided ? 'opacity-50' : '';

  return (
    <div className="border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.025] transition-colors text-sm">
      {/* Mobile: stacked row */}
      <div className="md:hidden px-4 py-3.5 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 items-start">
        <span className={`text-xs text-white/45 ${dim}`}>{dateTime(t.created_at)}</span>
        <span className={`text-right ${dim}`}>{total}</span>
        <span className={`min-w-0 break-words text-white/85 ${dim}`}>{itemsLabel}</span>
        <span className="flex flex-col items-end gap-1">
          <span className="flex items-center gap-1">
            {voidPill}
            <span className={dim}>{channelBadge}</span>
          </span>
          <span className="-mr-2 -mb-1.5">{voidBtn}</span>
        </span>
      </div>

      {/* Desktop: grid row */}
      <div className="hidden md:grid grid-cols-[10rem_1fr_7rem_6rem_6rem] gap-4 px-5 py-3 items-center">
        <span className={`text-white/45 ${dim}`}>{dateTime(t.created_at)}</span>
        <span className="flex items-center gap-2 min-w-0">
          <span className={`min-w-0 text-white/85 ${dim}`}>{itemsLabel}</span>
          {voidPill}
        </span>
        <span className={dim}>{channelBadge}</span>
        <span className={`text-right ${dim}`}>{total}</span>
        <span className="flex justify-end">{voidBtn}</span>
      </div>
    </div>
  );
}
