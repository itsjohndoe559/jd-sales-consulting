'use client';

import { useEffect, useState } from 'react';
import TierChip from './TierChip';
import { useLiveOrders } from '@/hooks/useLiveOrders';
import { money, dateTime, businessDateStr, todayInBusinessTz, BUSINESS_TIMEZONE } from '@/lib/format';
import StoreStatusToggle from './StoreStatusToggle';
import PaymentEmblem from './order/PaymentEmblem';
import { ContactBadge } from './order/OrderUI';
import { Stars } from './order/ReviewCard';
import { EmptyState, Icon, LiveDot, Menu, MenuItem, Tabs, type IconName } from './admin/ui';
import {
  CANCEL_REASONS,
  OPEN_STATUSES,
  type CancelReason,
  STATUS_LABELS,
  contactLinks,
  contactLabel,
  directionsUrl,
  formatPhone,
  parseContactString,
  type Order,
  type OrderAction,
  type OrderStatus,
} from '@/lib/orders';

const REFRESH_MS = 8_000;

/** One color per status, used by pills, the tracker, section dots and buttons. */
export const STATUS_STYLE: Record<OrderStatus, { dot: string; pill: string; text: string }> = {
  new: { dot: 'bg-[#ff4d5a]', pill: 'bg-[#ff4d5a]/15 text-[#ff7b84] ring-[#ff4d5a]/30', text: 'text-[#ff7b84]' },
  accepted: { dot: 'bg-[#f5b342]', pill: 'bg-[#f5b342]/15 text-[#f7c56a] ring-[#f5b342]/30', text: 'text-[#f7c56a]' },
  on_the_way: { dot: 'bg-[#4c9dff]', pill: 'bg-[#4c9dff]/15 text-[#7db8ff] ring-[#4c9dff]/30', text: 'text-[#7db8ff]' },
  delivered: { dot: 'bg-[#22c55e]', pill: 'bg-[#22c55e]/15 text-[#4ade80] ring-[#22c55e]/30', text: 'text-[#4ade80]' },
  cancelled: { dot: 'bg-white/30', pill: 'bg-white/[0.06] text-white/55 ring-white/10', text: 'text-white/55' },
};

export function StatusPill({ status }: { status: OrderStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap ${s.pill}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {STATUS_LABELS[status]}
    </span>
  );
}

/** The main button for each open status. */
const NEXT_STEP: Partial<Record<OrderStatus, { action: OrderAction; label: string; icon: IconName; cls: string }>> = {
  new: { action: 'accept', label: 'Accept Order', icon: 'check', cls: 'bg-jdred hover:bg-[#d92636] shadow-[0_8px_20px_-8px_rgba(200,32,47,.8)]' },
  accepted: { action: 'on_the_way', label: "I'm On The Way", icon: 'truck', cls: 'bg-[#2f7bea] hover:bg-[#3b86f5] shadow-[0_8px_20px_-8px_rgba(47,123,234,.8)]' },
  on_the_way: { action: 'delivered', label: 'Mark Delivered', icon: 'checkCircle', cls: 'bg-[#16a34a] hover:bg-[#1bb553] shadow-[0_8px_20px_-8px_rgba(22,163,74,.8)]' },
};

/** "9:41 PM" (Pacific). */
function clock(iso: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: BUSINESS_TIMEZONE });
}

function elapsed(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return { text: 'Just Now', mins };
  if (mins < 60) return { text: `${mins}m`, mins };
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return { text: `${hrs}h ${mins % 60}m`, mins };
  return { text: `${Math.floor(hrs / 24)}d`, mins };
}

export default function OrdersClient({ orders: initialOrders }: { orders: Order[] }) {
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [, setTick] = useState(0);

  // New orders and status changes show up on their own (no reload needed).
  const { orders: live, reload } = useLiveOrders('/api/orders?scope=all', initialOrders, REFRESH_MS);
  const orders = live ?? initialOrders;

  // Keep the "waiting 12m" timers moving.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const open = orders
    .filter((o) => OPEN_STATUSES.includes(o.status))
    .sort((a, b) => a.created_at.localeCompare(b.created_at)); // oldest first
  const done = orders.filter((o) => !OPEN_STATUSES.includes(o.status));

  const [cancelFor, setCancelFor] = useState<Order | null>(null);

  async function act(order: Order, action: OrderAction, reason?: CancelReason) {
    if (action === 'cancel' && !reason) {
      setCancelFor(order); // pick a reason first (CancelModal)
      return;
    }
    // The sale is logged the first time an order goes On The Way (or straight
    // to Delivered), so confirm whichever step does it.
    if ((action === 'on_the_way' || action === 'delivered') && !order.transaction_id) {
      const ok = window.confirm(
        `${action === 'on_the_way' ? 'Mark' : 'Deliver'} #${order.order_number} ${
          action === 'on_the_way' ? 'On The Way' : 'Now'
        }? (${money(Number(order.total))} via ${order.payment_method})\n\nThis logs the sale and takes the items out of inventory.`
      );
      if (!ok) return;
    }
    setCancelFor(null);
    setBusy(order.id);
    const res = await fetch(`/api/orders/${order.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, reason }),
    });
    setBusy(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      alert(d.error ?? 'Something Went Wrong. Try Again.');
    }
    await reload();
  }

  async function remove(order: Order) {
    const msg =
      order.transaction_id
        ? `Delete order #${order.order_number}?\n\nThis only removes the order. The sale stays in Transactions - void it there (or Cancel this order instead) if it should go too.`
        : `Delete order #${order.order_number}? This can't be undone.`;
    if (!window.confirm(msg)) return;
    setBusy(order.id);
    const res = await fetch(`/api/orders/${order.id}`, { method: 'DELETE' });
    setBusy(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      alert(d.error ?? 'Could Not Delete Order.');
    }
    await reload();
  }

  async function copyLink(order: Order) {
    const url = `${window.location.origin}/order/${order.public_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(order.id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      window.prompt('Copy the customer status link:', url);
    }
  }

  const counts = {
    new: open.filter((o) => o.status === 'new').length,
    accepted: open.filter((o) => o.status === 'accepted').length,
    on_the_way: open.filter((o) => o.status === 'on_the_way').length,
  };
  const today = todayInBusinessTz();
  const deliveredToday = done.filter((o) => o.status === 'delivered' && o.delivered_at && businessDateStr(o.delivered_at) === today);
  const todaySales = deliveredToday.reduce((s, o) => s + Number(o.subtotal), 0);

  // Open tab is grouped so a run is easy to see: new first (needs action).
  const sections = (['new', 'accepted', 'on_the_way'] as OrderStatus[])
    .map((st) => ({ status: st, label: st === 'new' ? 'Needs Action' : STATUS_LABELS[st], orders: open.filter((o) => o.status === st) }))
    .filter((sec) => sec.orders.length > 0);

  const cardProps = (o: Order) => ({
    o,
    busy: busy === o.id,
    copied: copied === o.id,
    onAct: (a: OrderAction) => act(o, a),
    onCopy: () => copyLink(o),
    onDelete: () => remove(o),
  });

  return (
    <div className="max-w-4xl">
      {cancelFor && (
        <CancelModal order={cancelFor} onClose={() => setCancelFor(null)} onConfirm={(reason) => act(cancelFor, 'cancel', reason)} />
      )}

      {/* Title left, store switch right (same row on phones too) */}
      <div className="flex items-center justify-between gap-3 mb-6">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold tracking-tight leading-none">Orders</h1>
          <div className="text-xs sm:text-sm text-white/50 mt-2 flex items-center gap-2 whitespace-nowrap">
            <LiveDot />
            <span>Live</span>
            <span className="text-white/20">·</span>
            <a href="/order" target="_blank" className="inline-flex items-center gap-1 hover:text-white transition-colors">
              <span className="hidden sm:inline">View</span> Order Page <Icon name="external" size={12} />
            </a>
          </div>
        </div>
        <div className="shrink-0">
          <StoreStatusToggle header />
        </div>
      </div>

      {/* Pipeline */}
      <div className="panel grid grid-cols-2 md:grid-cols-4 mb-8 overflow-hidden">
        <PipeStat label="Needs Action" value={counts.new} status="new" hot={counts.new > 0} />
        <PipeStat label="Accepted" value={counts.accepted} status="accepted" />
        <PipeStat label="On The Way" value={counts.on_the_way} status="on_the_way" />
        <div className="p-4 md:p-5 border-t border-l md:border-t-0 border-white/[0.06]">
          <div className="flex items-center gap-2 text-xs text-white/50">
            <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" /> Delivered Today
          </div>
          <div className="text-[26px] font-semibold tabular tracking-tight mt-1 leading-none">{deliveredToday.length}</div>
          <div className="text-xs text-white/45 mt-1.5 tabular">{money(todaySales)} DAILY SALES</div>
        </div>
      </div>

      <div className="mb-5">
        <Tabs<'open' | 'done'>
          options={[
            { key: 'open', label: 'Active Orders', count: open.length },
            { key: 'done', label: 'Completed', count: done.length },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'open' ? (
        open.length === 0 ? (
          <div className="panel">
            <EmptyState icon="inbox" title="You're All Caught Up" sub="New orders pop in here automatically." />
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {sections.map((sec) => (
              <section key={sec.status}>
                <div className="flex items-center gap-2 mb-3">
                  <span className={`w-2 h-2 rounded-full ${STATUS_STYLE[sec.status].dot}`} />
                  <h2 className="text-sm font-semibold">{sec.label}</h2>
                  <span className="text-xs text-white/40 tabular">{sec.orders.length}</span>
                </div>
                <div className="flex flex-col gap-4">
                  {sec.orders.map((o) => (
                    <OrderCard key={o.id} {...cardProps(o)} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )
      ) : done.length === 0 ? (
        <div className="panel">
          <EmptyState icon="receipt" title="No Completed Orders Yet" />
        </div>
      ) : (
        <div className="panel overflow-hidden" style={{ padding: 0 }}>
          <div className="hidden md:grid grid-cols-[1fr_8.5rem_1fr_9rem_6rem_1.5rem] gap-4 px-5 py-3 text-xs font-medium text-white/40 border-b border-white/[0.06]">
            <span>Customer</span>
            <span>Status</span>
            <span>Contact</span>
            <span>Date</span>
            <span className="text-right">Total</span>
            <span />
          </div>
          {done.map((o) => (
            <div key={o.id} className="border-b border-white/[0.05] last:border-b-0">
              <button
                onClick={() => setOpenRow(openRow === o.id ? null : o.id)}
                aria-expanded={openRow === o.id}
                className="w-full text-left px-5 py-3.5 hover:bg-white/[0.025] transition-colors grid grid-cols-[1fr_auto] md:grid-cols-[1fr_8.5rem_1fr_9rem_6rem_1.5rem] gap-x-4 gap-y-1 items-center"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold truncate">{displayName(o)}</span>
                  {o.tier && <TierChip tier={o.tier} />}
                </span>
                <span className="md:hidden text-right font-semibold tabular">{money(Number(o.total))}</span>
                <span>
                  <StatusPill status={o.status} />
                </span>
                <span className="md:hidden text-right text-xs text-white/45">{dateTime(o.created_at)}</span>
                <span className="flex items-center gap-2 min-w-0 text-sm text-white/60">
                  <span className="truncate">{contactLabel(o.phone)}</span>
                  {o.review && <Stars rating={o.review.rating} size={11} />}
                </span>
                <span className="md:hidden text-right">
                  <CityBubble city={o.city} />
                </span>
                <span className="hidden md:flex flex-col items-start gap-1 text-sm text-white/45">
                  {dateTime(o.created_at)}
                  <CityBubble city={o.city} />
                </span>
                <span className="hidden md:block text-right font-semibold tabular">{money(Number(o.total))}</span>
                <Icon name="chevronDown" size={16} className={`hidden md:block text-white/30 transition-transform ${openRow === o.id ? 'rotate-180' : ''}`} />
              </button>
              {openRow === o.id && (
                <div className="px-3 pb-3 md:px-5 md:pb-5">
                  <OrderCard {...cardProps(o)} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PipeStat({ label, value, status, hot }: { label: string; value: number; status: OrderStatus; hot?: boolean }) {
  return (
    <div className={`p-4 md:p-5 [&:nth-child(2)]:border-l [&:nth-child(3)]:border-t md:[&:nth-child(3)]:border-t-0 md:[&:nth-child(n+2)]:border-l border-white/[0.06] ${hot ? 'bg-[#ff4d5a]/[0.06]' : ''}`}>
      <div className="flex items-center gap-2 text-xs text-white/50">
        <span className={`w-1.5 h-1.5 rounded-full ${STATUS_STYLE[status].dot} ${hot ? 'animate-pulse' : ''}`} /> {label}
      </div>
      <div className={`text-[26px] font-semibold tabular tracking-tight mt-1 leading-none ${hot ? STATUS_STYLE[status].text : ''}`}>{value}</div>
    </div>
  );
}

/** Received -> Accepted -> On The Way -> Delivered, with the time each happened. */
function Tracker({ o }: { o: Order }) {
  const steps: { label: string; at: string | null }[] = [
    { label: 'Received', at: o.created_at },
    { label: 'Accepted', at: o.accepted_at },
    { label: 'On The Way', at: o.on_the_way_at },
    { label: 'Delivered', at: o.delivered_at },
  ];
  const reached = o.status === 'cancelled' ? steps.filter((s) => s.at).length - 1 : ['new', 'accepted', 'on_the_way', 'delivered'].indexOf(o.status);
  const cancelled = o.status === 'cancelled';
  const color = cancelled ? 'bg-white/30' : STATUS_STYLE[o.status].dot;
  return (
    <div className="grid grid-cols-4">
      {steps.map((s, i) => {
        const on = i <= reached;
        const current = i === reached && !cancelled && o.status !== 'delivered';
        return (
          <div key={s.label} className="relative flex flex-col items-center text-center">
            {i > 0 && (
              <span className={`absolute top-[9px] right-1/2 w-full h-0.5 -z-0 ${i <= reached ? color : 'bg-white/[0.08]'}`} />
            )}
            <span
              className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center ring-4 ring-[#15171b] ${
                on ? `${color} text-white` : 'bg-[#2a2e35] text-transparent'
              }`}
            >
              {current ? <span className="w-2 h-2 rounded-full bg-white animate-pulse" /> : on ? <Icon name="check" size={11} strokeWidth={3} /> : null}
            </span>
            <span className={`text-[11px] font-medium mt-1.5 ${on ? 'text-white/85' : 'text-white/30'}`}>{s.label}</span>
            <span className="text-[10px] text-white/40 tabular h-3.5">{on && s.at ? clock(s.at) : ''}</span>
          </div>
        );
      })}
    </div>
  );
}

function OrderCard({
  o,
  busy,
  copied,
  onAct,
  onCopy,
  onDelete,
}: {
  o: Order;
  busy: boolean;
  copied: boolean;
  onAct: (a: OrderAction) => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const next = NEXT_STEP[o.status];
  const isOpen = OPEN_STATUSES.includes(o.status);
  const address = `${o.address_line}, ${o.city}, CA${o.zip ? ` ${o.zip}` : ''}`;
  const parsed = parseContactString(o.phone);
  const contactType = parsed?.type ?? 'phone';
  // Icon says which app, so just the number or @handle next to it.
  const contactShort = !parsed ? o.phone : parsed.type === 'phone' ? formatPhone(parsed.value) : `@${parsed.value}`;
  const showNew = !!o.new_customer && isOpen;
  const wait = elapsed(o.created_at);
  const waitCls = !isOpen ? '' : wait.mins >= 45 ? 'text-[#ff7b84] bg-[#ff4d5a]/12' : wait.mins >= 20 ? 'text-[#f7c56a] bg-[#f5b342]/12' : 'text-white/60 bg-white/[0.05]';
  const itemsTotal = o.items.reduce((s, i) => s + (i.oldPrice && i.oldPrice > i.price ? i.oldPrice : i.price) * i.qty, 0);

  return (
    <article
      className={`rounded-2xl overflow-hidden border bg-[#15171b] shadow-[0_1px_2px_rgba(0,0,0,.4),0_16px_40px_-20px_rgba(0,0,0,.8)] ${
        showNew ? 'border-[#ff4d5a]/40' : 'border-white/[0.07]'
      }`}
    >
      {/* New customer alert */}
      {showNew && (
        <div className="relative flex items-center gap-3 px-5 py-3 bg-gradient-to-r from-[#ff4d5a]/25 via-[#ff4d5a]/10 to-transparent border-b border-[#ff4d5a]/25">
          <span className="w-9 h-9 rounded-xl bg-[#ff4d5a] text-white flex items-center justify-center shadow-[0_6px_16px_-4px_rgba(255,77,90,.7)]">
            <Icon name="shield" size={18} />
          </span>
          <div className="min-w-0">
            <div className="text-[15px] font-extrabold tracking-wide text-white">NEW CUSTOMER</div>
            <div className="text-xs text-white/65">First Order - Verify Them Before You Drive</div>
          </div>
          {o.tier === 'not_verified' && (
            <span className="ml-auto">
              <TierChip tier="not_verified" size="md" />
            </span>
          )}
        </div>
      )}

      {/* Header: order # | status + tier | total + payment */}
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 sm:px-5 pt-3.5">
        <span className="text-xs font-semibold text-white/40 tabular">#{o.order_number}</span>
        <div className="flex items-center justify-center gap-1.5 flex-wrap min-w-0">
          <StatusPill status={o.status} />
          {o.tier && !(o.tier === 'new' && showNew) && !(o.tier === 'not_verified' && showNew) && <TierChip tier={o.tier} size="md" />}
          {o.transaction_id && isOpen && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-[#4ade80] bg-[#22c55e]/12 rounded-full px-2 py-0.5">
              <Icon name="receipt" size={11} /> SOLD
            </span>
          )}
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold tabular tracking-tight leading-none">{money(Number(o.total))}</div>
          <div className="inline-flex items-center gap-1 text-[11px] text-white/55 mt-1">
            <PaymentEmblem method={o.payment_method} size={14} />
            {o.payment_method}
          </div>
        </div>
      </div>

      {/* Tracker + how long ago */}
      <div className="px-4 sm:px-5 pt-4">
        <Tracker o={o} />
        <div className="flex justify-center mt-1">
          {isOpen ? (
            <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular ${waitCls}`}>
              <Icon name="clock" size={11} /> {wait.text}
            </span>
          ) : (
            <span className="text-[11px] text-white/40">{dateTime(o.created_at)}</span>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-[1fr_1.05fr] gap-3 md:gap-4 p-4 sm:p-5 pt-3 sm:pt-4">
        {/* Customer: name + contact on one line, address under it */}
        <div className="flex flex-col gap-3 min-w-0">
          <div className="flex flex-col gap-1.5 text-sm">
            <div className="flex items-center gap-2 min-w-0">
              {o.customer_name && <span className="font-semibold truncate shrink-0 max-w-[50%]">{titleCase(o.customer_name)}</span>}
              <span className="inline-flex items-center gap-1.5 min-w-0 text-white/80">
                <ContactBadge type={contactType} size={16} />
                <span className="truncate">{contactShort}</span>
              </span>
            </div>
            <div className="flex items-start gap-2 min-w-0">
              <Icon name="pin" size={15} className="text-white/40 mt-0.5" />
              <span className="text-white/70">{address}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {contactLinks(o.phone).map((l) => (
              <a
                key={l.label}
                href={l.href}
                target={l.href.startsWith('http') ? '_blank' : undefined}
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/[0.07] px-3 py-2 text-xs font-semibold hover:bg-white/[0.09] transition-colors"
              >
                <Icon name={l.label === 'Call' ? 'phone' : 'message'} size={14} className="text-[#4ade80]" />
                {l.label}
              </a>
            ))}
            <a
              href={directionsUrl(address)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/[0.07] px-3 py-2 text-xs font-semibold hover:bg-white/[0.09] transition-colors"
            >
              <Icon name="navigation" size={14} className="text-[#7db8ff]" />
              Directions
            </a>
          </div>
          {o.notes && (
            <div className="flex gap-2.5 rounded-xl bg-[#f5b342]/[0.08] border border-[#f5b342]/20 px-3.5 py-2.5 text-[13px]">
              <Icon name="note" size={15} className="text-[#f7c56a] mt-0.5" />
              <span>
                <span className="font-semibold text-[#f7c56a]">Note </span>
                {o.notes}
              </span>
            </div>
          )}
          {o.cancel_reason && (
            <div className="flex items-center gap-2 text-sm text-white/55">
              <Icon name="xCircle" size={15} /> Cancelled: {o.cancel_reason}
            </div>
          )}
          {o.review && (
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3.5 py-2.5 text-[13px]">
              <Stars rating={o.review.rating} size={15} />
              {o.review.feedback && <div className="text-white/60 italic mt-1">&ldquo;{o.review.feedback}&rdquo;</div>}
            </div>
          )}
        </div>

        {/* Items (receipt) */}
        <div className="rounded-xl bg-black/25 border border-white/[0.05] p-4 flex flex-col gap-2.5 text-sm">
          {o.items.map((i) => (
            <div key={`${i.sku}::${i.flavor ?? ''}`} className="flex justify-between gap-3">
              <span className="min-w-0 flex gap-2.5">
                <span className="inline-flex items-center justify-center min-w-[24px] h-6 rounded-md bg-white/[0.08] text-xs font-bold tabular shrink-0">{i.qty}×</span>
                <span className="min-w-0">
                  <span className="block font-medium leading-6">
                    {i.tag || i.name} <span className="text-white/35 text-xs font-normal">{i.sku}</span>
                  </span>
                  {i.flavor && <span className="block text-xs text-white/55">{i.flavor}</span>}
                </span>
              </span>
              <span className="tabular shrink-0 leading-6">{money((i.oldPrice && i.oldPrice > i.price ? i.oldPrice : i.price) * i.qty)}</span>
            </div>
          ))}
          <div className="border-t border-dashed border-white/10 my-0.5" />
          <Line label="Subtotal" value={money(itemsTotal)} />
          {(o.discounts ?? []).map((x) => (
            <Line key={x.label} label={x.label} value={`-${money(x.amount)}`} cls="text-[#4ade80]" />
          ))}
          <Line label={`Delivery (${o.city})`} value={Number(o.delivery_fee) ? money(Number(o.delivery_fee)) : 'Free'} />
          {Number(o.payment_fee) > 0 && <Line label={`${o.payment_method} Fee`} value={money(Number(o.payment_fee))} />}
          <div className="flex justify-between font-semibold pt-1">
            <span>Total</span>
            <span className="tabular">{money(Number(o.total))}</span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 px-4 sm:px-5 py-3 border-t border-white/[0.06] bg-white/[0.015]">
        {o.status === 'new' && next ? (
          <div className="flex gap-2 flex-1">
            <button
              onClick={() => onAct(next.action)}
              disabled={busy}
              className={`flex-[3] inline-flex items-center justify-center gap-2 whitespace-nowrap text-white rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50 active:scale-[.98] transition-all ${next.cls}`}
            >
              <Icon name={next.icon} size={17} strokeWidth={2.4} />
              {busy ? 'Saving...' : next.label}
            </button>
            <button
              onClick={() => onAct('cancel')}
              disabled={busy}
              className="flex-1 whitespace-nowrap rounded-xl border border-[#ff4d5a]/40 text-[#ff7b84] px-2 py-2.5 text-sm font-bold tracking-wide hover:bg-[#ff4d5a]/10 disabled:opacity-50 transition-colors"
            >
              CANCEL
            </button>
          </div>
        ) : next ? (
          <div className="flex gap-2 flex-1 sm:flex-none">
            <button
              onClick={() => onAct(next.action)}
              disabled={busy}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 whitespace-nowrap text-white rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50 active:scale-[.98] transition-all ${next.cls}`}
            >
              <Icon name={next.icon} size={17} strokeWidth={2.4} />
              {busy ? 'Saving...' : next.label}
            </button>
            {o.status === 'accepted' && (
              <button
                onClick={() => onAct('delivered')}
                disabled={busy}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/10 px-3.5 py-2.5 text-sm font-medium text-white/80 hover:bg-white/[0.05] transition-colors"
              >
                <Icon name="checkCircle" size={15} className="text-[#4ade80]" />
                <span className="hidden sm:inline">Delivered</span>
              </button>
            )}
          </div>
        ) : (
          <span className="text-xs text-white/40">{o.status === 'delivered' && o.delivered_at ? `Delivered ${dateTime(o.delivered_at)}` : ''}</span>
        )}
        <div className="ml-auto shrink-0">
          <Menu
            up
            trigger={(isMenuOpen, toggle) => (
              <button
                onClick={toggle}
                aria-label="More Actions"
                aria-expanded={isMenuOpen}
                className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors ${
                  isMenuOpen ? 'bg-white/10 border-white/20' : 'border-white/10 hover:bg-white/[0.05]'
                } ${copied ? 'text-[#4ade80]' : 'text-white/70'}`}
              >
                <Icon name={copied ? 'check' : 'more'} size={18} />
              </button>
            )}
          >
            {(close) => (
              <>
                <MenuItem
                  icon="copy"
                  onClick={() => {
                    onCopy();
                    close();
                  }}
                >
                  Copy Customer Link
                </MenuItem>
                {isOpen && o.status !== 'new' && (
                  <MenuItem
                    icon="xCircle"
                    danger
                    disabled={busy}
                    onClick={() => {
                      close();
                      onAct('cancel');
                    }}
                  >
                    Cancel Order
                  </MenuItem>
                )}
                <div className="h-px bg-white/[0.06] my-1" />
                <MenuItem
                  icon="trash"
                  danger
                  disabled={busy}
                  onClick={() => {
                    close();
                    onDelete();
                  }}
                >
                  Delete Order
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
      </div>
    </article>
  );
}

function titleCase(name: string) {
  return name.trim().replace(/\s+/g, ' ').replace(/(^|[\s'-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase());
}

/** Customer's name, or their contact when the order has no name. */
function displayName(o: Order) {
  return o.customer_name?.trim() ? titleCase(o.customer_name) : contactLabel(o.phone);
}

function CityBubble({ city }: { city: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] border border-white/[0.07] px-2 py-0.5 text-[10px] font-medium text-white/60">
      <Icon name="pin" size={10} />
      {city}
    </span>
  );
}

function Line({ label, value, cls = 'text-white/55' }: { label: string; value: string; cls?: string }) {
  return (
    <div className={`flex justify-between text-[13px] ${cls}`}>
      <span>{label}</span>
      <span className="tabular">{value}</span>
    </div>
  );
}

const REASON_HINT: Record<CancelReason, string> = {
  'Changed Item': 'Customer Sees: Order Cancelled + Place Another Order',
  'Not Verified': 'Customer Sees: You Are Not Verified - Message JD Sales',
  Other: 'Customer Sees: Order Cancelled + Place Another Order',
};

/** Pick why an order is being cancelled - it decides what the customer sees. */
function CancelModal({
  order,
  onClose,
  onConfirm,
}: {
  order: Order;
  onClose: () => void;
  onConfirm: (reason: CancelReason) => void;
}) {
  const [reason, setReason] = useState<CancelReason | null>(order.new_customer ? 'Not Verified' : null);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" role="dialog" aria-modal="true">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-[fadeIn_.15s_ease-out]" />
      <div className="relative w-full max-w-sm rounded-2xl border border-white/10 bg-[#1B1E23] p-5 shadow-[0_24px_60px_-10px_rgba(0,0,0,.9)] animate-[sheetUp_.2s_ease-out]">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-jdred/15 text-[#ff6b6b] flex items-center justify-center">
            <Icon name="xCircle" size={20} />
          </span>
          <div>
            <div className="text-lg font-semibold">Cancel #{order.order_number}?</div>
            <div className="text-xs text-white/50">Pick a reason - it decides what the customer sees.</div>
          </div>
        </div>
        {order.transaction_id && (
          <p className="text-xs text-[#f7c56a] bg-[#f5b342]/10 rounded-lg px-3 py-2 mt-3">Already Logged As A Sale - Cancelling Voids It And Puts The Items Back.</p>
        )}
        <div className="flex flex-col gap-2 mt-4">
          {CANCEL_REASONS.map((r) => (
            <button
              key={r}
              onClick={() => setReason(r)}
              aria-pressed={reason === r}
              className={`flex items-center gap-3 text-left rounded-xl border px-4 py-3 transition-colors ${
                reason === r ? (r === 'Not Verified' ? 'border-jdred bg-jdred/10' : 'border-white/50 bg-white/[0.05]') : 'border-white/10 hover:border-white/25'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                  reason === r ? (r === 'Not Verified' ? 'border-jdred' : 'border-white') : 'border-white/30'
                }`}
              >
                {reason === r && <span className={`w-2 h-2 rounded-full ${r === 'Not Verified' ? 'bg-jdred' : 'bg-white'}`} />}
              </span>
              <span>
                <span className={`block font-semibold text-sm ${r === 'Not Verified' ? 'text-[#ff7b84]' : ''}`}>{r}</span>
                <span className="block text-[11px] text-white/45 mt-0.5">{REASON_HINT[r]}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className="flex-1 rounded-xl border border-white/10 py-2.5 text-sm font-medium hover:bg-white/[0.05]">
            Keep Order
          </button>
          <button
            onClick={() => reason && onConfirm(reason)}
            disabled={!reason}
            className="flex-1 rounded-xl bg-jdred text-white py-2.5 text-sm font-semibold disabled:opacity-40 hover:brightness-110"
          >
            Cancel Order
          </button>
        </div>
      </div>
    </div>
  );
}
