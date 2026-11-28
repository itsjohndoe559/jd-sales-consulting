'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { money, dateTime } from '@/lib/format';
import { getOrderTokens, removeOrderToken } from '@/lib/orderHistory';
import { STATUS_LABELS, type PublicOrder } from '@/lib/orders';

const STATUS_CHIP: Record<string, string> = {
  new: 'bg-white/10 text-white',
  accepted: 'bg-white/10 text-white',
  on_the_way: 'bg-jdgreen/20 text-jdgreen',
  delivered: 'bg-jdgreen/20 text-jdgreen',
  cancelled: 'bg-white/5 text-slate',
};

/** "Your Orders" - this device's past orders, expandable, newest first. */
export default function PastOrders() {
  const [tokens, setTokens] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [orders, setOrders] = useState<{ token: string; order: PublicOrder }[] | null>(null);

  useEffect(() => {
    setTokens(getOrderTokens());
  }, []);

  useEffect(() => {
    if (!open || orders) return;
    Promise.all(
      tokens.map(async (token) => {
        try {
          const res = await fetch(`/api/order/${token}`, { cache: 'no-store' });
          if (res.status === 404) {
            removeOrderToken(token);
            return null;
          }
          const data = await res.json();
          return data.order ? { token, order: data.order as PublicOrder } : null;
        } catch {
          return null;
        }
      })
    ).then((rows) =>
      setOrders(
        rows
          .filter((r): r is { token: string; order: PublicOrder } => r !== null)
          .sort((a, b) => b.order.created_at.localeCompare(a.order.created_at))
      )
    );
  }, [open, orders, tokens]);

  if (tokens.length === 0) return null;

  return (
    <div className="card mb-5 overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full px-4 py-3 flex justify-between items-center text-sm"
      >
        <span className="font-medium">Your Orders ({tokens.length})</span>
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`text-slate transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="border-t border-line">
          {!orders && <div className="px-4 py-3 text-sm text-slate">Loading...</div>}
          {orders?.length === 0 && <div className="px-4 py-3 text-sm text-slate">No Orders Found</div>}
          {orders?.map(({ token, order }) => {
            const units = order.items.reduce((s, i) => s + i.qty, 0);
            return (
              <Link
                key={token}
                href={`/order/${token}`}
                className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line last:border-0 hover:bg-white/5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium">
                    #{order.order_number} · {money(order.total)}
                  </div>
                  <div className="text-xs text-slate truncate">
                    {dateTime(order.created_at)} · {units} Item{units === 1 ? '' : 's'}
                  </div>
                </div>
                <span className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full ${STATUS_CHIP[order.status]}`}>
                  {STATUS_LABELS[order.status]}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
