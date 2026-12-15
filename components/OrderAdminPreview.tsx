'use client';

import { useLiveOrders } from '@/hooks/useLiveOrders';
import TierChip from './TierChip';
import Link from 'next/link';
import { money, dateTime } from '@/lib/format';
import type { Order } from '@/lib/orders';
import StoreStatusToggle from './StoreStatusToggle';
import { StatusPill, STATUS_STYLE } from './OrdersClient';
import { Icon, LiveDot } from './admin/ui';

/**
 * Dashboard strip for delivery orders: how many are open, plus the one to
 * focus on - the order in progress (on the way first, then accepted), or
 * the oldest new order once everything accepted has been delivered.
 * Starts from the server-rendered list, then stays live via useLiveOrders
 * (every 8s while visible, and right away when you come back to it).
 * `initial` is null when the orders table can't be read.
 */
const POLL_MS = 8_000;

export default function OrderAdminPreview({ initial }: { initial: Order[] | null }) {
  const { orders } = useLiveOrders('/api/orders', initial, POLL_MS);

  if (orders === null) return null;

  const current = orders.find((o) => o.status === 'on_the_way') ?? orders.find((o) => o.status === 'accepted');
  const focus = current ?? orders.find((o) => o.status === 'new');
  const newCount = orders.filter((o) => o.status === 'new').length;
  const acceptedCount = orders.filter((o) => o.status === 'accepted').length;
  const otwCount = orders.filter((o) => o.status === 'on_the_way').length;
  const units = focus?.items.reduce((s, i) => s + i.qty, 0) ?? 0;

  return (
    <div className={`panel mb-6 ${newCount > 0 ? 'ring-1 ring-[#ff4d5a]/30' : ''}`} style={{ padding: 0 }}>
      <div className="flex flex-col lg:flex-row">
        {/* Count + store */}
        <div className="p-5 lg:w-[290px] flex flex-col gap-4 border-b lg:border-b-0 lg:border-r border-white/[0.06]">
          <div className="flex items-center gap-2 text-sm text-white/60">
            <LiveDot color={newCount > 0 ? 'bg-[#ff4d5a]' : 'bg-jdgreen'} />
            Live Orders
          </div>
          <div className="flex items-end gap-3">
            <div className="text-4xl font-semibold tabular tracking-tight leading-none">{orders.length}</div>
            <div className="flex gap-1.5 pb-1">
              <MiniCount n={newCount} status="new" label="New" />
              <MiniCount n={acceptedCount} status="accepted" label="Accepted" />
              <MiniCount n={otwCount} status="on_the_way" label="On The Way" />
            </div>
          </div>
          <StoreStatusToggle compact />
        </div>

        {/* Focus order */}
        <div className="flex-1 p-5 min-w-0">
          {focus ? (
            <div className="flex flex-col gap-3 h-full">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium text-white/45">{current ? 'Current Order' : 'Next Up'}</span>
                <StatusPill status={focus.status} />
                {focus.new_customer && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ff4d5a] text-white text-[10px] font-extrabold tracking-wider px-2 py-0.5">
                    <Icon name="shield" size={11} /> NEW CUSTOMER
                  </span>
                )}
                {focus.tier && !(focus.tier === 'new' && focus.new_customer) && <TierChip tier={focus.tier} />}
              </div>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-lg font-semibold tracking-tight">
                    #{focus.order_number} <span className="text-white/40 font-normal">·</span> {focus.city}
                  </div>
                  <div className="text-xs text-white/45 mt-0.5">
                    {dateTime(focus.created_at)} · {units} Item{units === 1 ? '' : 's'} · {focus.payment_method}
                  </div>
                </div>
                <div className="text-2xl font-semibold tabular tracking-tight">{money(Number(focus.total))}</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {focus.items.slice(0, 4).map((i) => (
                  <span key={`${i.sku}::${i.flavor ?? ''}`} className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] border border-white/[0.06] px-2 py-1 text-xs">
                    <span className="font-bold tabular">{i.qty}×</span>
                    <span className="truncate max-w-[160px]">{i.flavor ? `${i.tag || i.name} · ${i.flavor}` : i.tag || i.name}</span>
                  </span>
                ))}
                {focus.items.length > 4 && <span className="text-xs text-white/40 self-center">+{focus.items.length - 4} More</span>}
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[100px] flex flex-col items-center justify-center text-center">
              <Icon name="inbox" size={22} className="text-white/30 mb-2" />
              <div className="text-sm font-medium">No Open Orders</div>
              <div className="text-xs text-white/40">New orders show up here live.</div>
            </div>
          )}
        </div>

        {/* CTA */}
        <div className="p-5 pt-0 lg:pt-5 flex items-center">
          <Link
            href="/order-adminJD"
            className="w-full lg:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-white text-ink px-5 py-2.5 text-sm font-semibold hover:bg-white/90 transition-colors"
          >
            Open Orders <Icon name="chevronRight" size={16} />
          </Link>
        </div>
      </div>
    </div>
  );
}

function MiniCount({ n, status, label }: { n: number; status: 'new' | 'accepted' | 'on_the_way'; label: string }) {
  if (!n) return null;
  return (
    <span title={label} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${STATUS_STYLE[status].pill}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${STATUS_STYLE[status].dot}`} />
      {n}
    </span>
  );
}
