'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { money, dateTime } from '@/lib/format';
import { STATUS_LABELS, type Order } from '@/lib/orders';
import StoreStatusToggle from './StoreStatusToggle';

const STATUS_CHIP: Record<string, string> = {
  new: 'bg-jdred text-white',
  accepted: 'bg-white/10 text-white',
  on_the_way: 'bg-jdgreen/20 text-jdgreen',
};

/**
 * Dashboard strip for delivery orders: how many are open, plus the one to
 * focus on - the order in progress (on the way first, then accepted), or
 * the oldest new order once everything accepted has been delivered.
 * Starts from the server-rendered list, then polls /api/orders every 15s
 * while the tab is visible (and right away when you come back to it).
 * `initial` is null when the orders table can't be read.
 */
const POLL_MS = 15_000;

export default function OrderAdminPreview({ initial }: { initial: Order[] | null }) {
  const [orders, setOrders] = useState<Order[] | null>(initial);

  useEffect(() => {
    if (initial === null) return; // table not readable - stay hidden
    let alive = true;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/orders', { cache: 'no-store' });
        if (!res.ok) return; // keep showing the last good data
        const data = await res.json();
        if (alive && Array.isArray(data.orders)) setOrders(data.orders);
      } catch {}
    };
    const id = setInterval(load, POLL_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', load);
    };
  }, [initial]);

  if (orders === null) return null;

  const current =
    orders.find((o) => o.status === 'on_the_way') ?? orders.find((o) => o.status === 'accepted');
  const focus = current ?? orders.find((o) => o.status === 'new');
  const newCount = orders.filter((o) => o.status === 'new').length;
  const units = focus?.items.reduce((s, i) => s + i.qty, 0) ?? 0;

  return (
    <div className={`card border-t-2 ${newCount > 0 ? 'border-t-jdred' : 'border-t-jdgreen'} p-4 mb-6`}>
      <div className="flex flex-wrap items-stretch gap-4">
        <div className="min-w-[110px]">
          <div className="text-[11px] tracking-wide text-slate uppercase">Open Orders</div>
          <div className="flex items-start gap-3 mt-1">
            <div>
              <div className="text-3xl font-bold tabular leading-9">{orders.length}</div>
              {newCount > 0 && <div className="text-xs text-jdred mt-1">{newCount} New</div>}
            </div>
            <StoreStatusToggle compact />
          </div>
        </div>

        <div className="flex-1 min-w-[220px] border-t sm:border-t-0 sm:border-l border-line pt-3 sm:pt-0 sm:pl-4">
          {focus ? (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[11px] tracking-wide text-slate uppercase">
                  {current ? 'Current Order' : 'New Order'}
                </span>
                <span className={`text-[11px] px-2 py-0.5 rounded-full ${STATUS_CHIP[focus.status]}`}>
                  {STATUS_LABELS[focus.status]}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3 mt-1">
                <div className="font-bold">
                  #{focus.order_number} · {focus.city}
                </div>
                <div className="text-xl font-bold tabular">{money(Number(focus.total))}</div>
              </div>
              <div className="text-xs text-slate mt-0.5">
                {dateTime(focus.created_at)} · {units} Item{units === 1 ? '' : 's'} · {focus.payment_method}
              </div>
              <div className="text-sm mt-2 truncate">
                {focus.items.map((i) => `${i.qty}× ${i.flavor ? `${i.name} · ${i.flavor}` : i.name}`).join(', ')}
              </div>
            </>
          ) : (
            <div className="h-full flex items-center text-sm text-slate">No Open Orders</div>
          )}
        </div>

        <div className="flex items-center w-full sm:w-auto">
          <Link
            href="/order-adminJD"
            className="w-full sm:w-auto text-center bg-jdred text-white rounded-full px-5 py-2 text-sm font-medium"
          >
            Open Order Admin
          </Link>
        </div>
      </div>
    </div>
  );
}
