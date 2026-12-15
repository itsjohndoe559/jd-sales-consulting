'use client';

import { useState } from 'react';
import TierChip from './TierChip';
import { useLiveOrders } from '@/hooks/useLiveOrders';
import { money, dateTime } from '@/lib/format';
import StoreStatusToggle from './StoreStatusToggle';
import PaymentEmblem from './order/PaymentEmblem';
import { Stars } from './order/ReviewCard';
import {
  CANCEL_REASONS,
  OPEN_STATUSES,
  type CancelReason,
  STATUS_LABELS,
  formatPhone,
  isPhoneContact,
  contactLinks,
  contactLabel,
  directionsUrl,
  type Order,
  type OrderAction,
  type OrderStatus,
} from '@/lib/orders';

const REFRESH_MS = 8_000;

const STATUS_CHIP: Record<OrderStatus, string> = {
  new: 'bg-jdred text-white',
  accepted: 'bg-white/10 text-white',
  on_the_way: 'bg-jdgreen/20 text-jdgreen',
  delivered: 'bg-jdgreen text-white',
  cancelled: 'bg-white/5 text-slate',
};

/** The one main button for each open status. */
const NEXT_STEP: Partial<Record<OrderStatus, { action: OrderAction; label: string }>> = {
  new: { action: 'accept', label: 'Accept Order' },
  accepted: { action: 'on_the_way', label: "I'm On The Way" },
  on_the_way: { action: 'delivered', label: 'Delivered' },
};

export default function OrdersClient({ orders: initialOrders }: { orders: Order[] }) {
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // New orders and status changes show up on their own (no reload needed).
  const { orders: live, reload } = useLiveOrders('/api/orders?scope=all', initialOrders, REFRESH_MS);
  const orders = live ?? initialOrders;

  const open = orders
    .filter((o) => OPEN_STATUSES.includes(o.status))
    .sort((a, b) => a.created_at.localeCompare(b.created_at)); // oldest first
  const done = orders.filter((o) => !OPEN_STATUSES.includes(o.status));
  const list = tab === 'open' ? open : done;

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
  // Open tab is grouped so a run is easy to see: new first (needs action).
  const sections: { status: OrderStatus; label: string; orders: Order[] }[] =
    tab === 'open'
      ? (['new', 'accepted', 'on_the_way'] as OrderStatus[])
          .map((st) => ({ status: st, label: STATUS_LABELS[st], orders: open.filter((o) => o.status === st) }))
          .filter((sec) => sec.orders.length > 0)
      : [{ status: 'delivered', label: '', orders: done }];

  return (
    <div className="max-w-3xl">
      {cancelFor && (
        <CancelModal
          order={cancelFor}
          onClose={() => setCancelFor(null)}
          onConfirm={(reason) => act(cancelFor, 'cancel', reason)}
        />
      )}
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl font-bold">Order Admin</h1>
          <a href="/order" target="_blank" className="text-sm text-slate hover:text-white inline-flex items-center gap-1 mt-0.5">
            Open Order Page <span aria-hidden="true">↗</span>
          </a>
        </div>
        <StoreStatusToggle />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 mb-5 sm:max-w-md">
        <Stat label="New Orders" value={counts.new} accent={counts.new > 0 ? 'red' : undefined} />
        {/* Active = accepted + on the way (being worked on). */}
        <Stat label="Active Orders" value={counts.accepted + counts.on_the_way} accent={counts.accepted + counts.on_the_way > 0 ? 'green' : undefined} />
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-1 bg-paper rounded-full p-1 text-sm mb-5 sm:w-72">
        {(['open', 'done'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`py-2 rounded-full font-medium transition-colors ${tab === t ? 'bg-jdred text-white' : 'text-slate hover:text-white'}`}
          >
            {t === 'open' ? `Open (${open.length})` : `Done (${done.length})`}
          </button>
        ))}
      </div>

      {list.length === 0 && (
        <div className="card p-10 text-center">
          <div className="text-3xl mb-2" aria-hidden="true">{tab === 'open' ? '📭' : '🗂️'}</div>
          <div className="font-semibold">{tab === 'open' ? 'No Open Orders' : 'No Finished Orders'}</div>
          {tab === 'open' && <div className="text-sm text-slate mt-1">New Orders Show Up Here Automatically</div>}
        </div>
      )}

      <div className="flex flex-col gap-6">
        {sections.map((sec) => (
          <section key={sec.status}>
            {sec.label && (
              <div className="flex items-center gap-2 mb-2.5">
                <span className={`w-2 h-2 rounded-full ${ACCENT_DOT[sec.status]}`} />
                <h2 className="text-[11px] tracking-widest text-slate uppercase font-semibold">
                  {sec.label} · {sec.orders.length}
                </h2>
              </div>
            )}
            <div className="flex flex-col gap-3">
              {sec.orders.map((o) => (
                <OrderCard
                  key={o.id}
                  o={o}
                  busy={busy === o.id}
                  copied={copied === o.id}
                  onAct={(a) => act(o, a)}
                  onCopy={() => copyLink(o)}
                  onDelete={() => remove(o)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

const ACCENT: Record<OrderStatus, string> = {
  new: '#C8202F',
  accepted: '#8A93A0',
  on_the_way: '#1FAE74',
  delivered: '#1FAE74',
  cancelled: '#2A2D33',
};
const ACCENT_DOT: Record<OrderStatus, string> = {
  new: 'bg-jdred',
  accepted: 'bg-slate',
  on_the_way: 'bg-jdgreen',
  delivered: 'bg-jdgreen',
  cancelled: 'bg-line',
};

function timeAgo(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'Just Now';
  if (mins < 60) return `${mins}m Ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m Ago`;
  return `${Math.floor(hrs / 24)}d Ago`;
}

function Stat({ label, value, accent }: { label: string; value: string | number; accent?: 'red' | 'green' }) {
  return (
    <div className="card p-3">
      <div className="text-[10px] tracking-widest text-slate uppercase">{label}</div>
      <div className={`text-2xl font-bold tabular mt-0.5 ${accent === 'red' ? 'text-jdred' : accent === 'green' ? 'text-jdgreen' : ''}`}>
        {value}
      </div>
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
  const units = o.items.reduce((s, i) => s + i.qty, 0);
  const contact = contactLabel(o.phone);

  return (
    <div className="card overflow-hidden" style={{ borderLeft: `4px solid ${ACCENT[o.status]}` }}>
      {/* Top row */}
      <div className="flex items-start justify-between gap-3 p-4 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-lg font-bold">#{o.order_number}</span>
            <span className={`text-[11px] px-2 py-0.5 rounded-full ${STATUS_CHIP[o.status]}`}>{STATUS_LABELS[o.status]}</span>
            {o.new_customer && o.status !== 'cancelled' && o.status !== 'delivered' && (
              <span className="text-base font-extrabold tracking-wide text-jdred uppercase">New Customer</span>
            )}
            {/* Tier chip; NEW is skipped when the big NEW CUSTOMER flag already says it. */}
            {o.tier && !(o.tier === 'new' && o.new_customer && isOpen) && <TierChip tier={o.tier} size="md" />}
            {o.transaction_id && isOpen && (
              <span className="text-[10px] tracking-widest text-jdgreen border border-jdgreen/40 rounded-full px-2 py-0.5">SOLD</span>
            )}
          </div>
          <div className="text-xs text-slate mt-0.5">
            {isOpen ? timeAgo(o.created_at) : dateTime(o.created_at)} · {units} Item{units === 1 ? '' : 's'}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-xl font-bold tabular">{money(Number(o.total))}</div>
          <div className="flex items-center justify-end gap-1.5 text-xs text-slate mt-0.5">
            <PaymentEmblem method={o.payment_method} size={16} />
            {o.payment_method}
          </div>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 px-4 pb-4 text-sm">
        {/* Customer */}
        <div className="flex flex-col gap-1">
          {o.customer_name && <div className="font-semibold">{o.customer_name}</div>}
          <div className="text-slate">{contact}</div>
          <div className="text-slate">{address}</div>
          <div className="flex flex-wrap gap-2 mt-1.5">
            {contactLinks(o.phone).map((l) => (
              <a
                key={l.label}
                href={l.href}
                target={l.href.startsWith('http') ? '_blank' : undefined}
                rel="noreferrer"
                className="bg-jdgreen/15 text-jdgreen border border-jdgreen/40 rounded-full px-3 py-1.5 text-xs font-bold hover:bg-jdgreen hover:text-white transition-colors"
              >
                {l.label}
              </a>
            ))}
            <a
              href={directionsUrl(address)}
              target="_blank"
              rel="noreferrer"
              className="border border-line text-white rounded-full px-3 py-1.5 text-xs font-bold hover:border-slate"
            >
              Directions ↗
            </a>
          </div>
          {o.notes && (
            <div className="mt-2 rounded-lg bg-[#F2A93B]/10 border-l-2 border-[#F2A93B] px-3 py-2 text-[13px]">
              <span className="font-semibold">Notes:</span> {o.notes}
            </div>
          )}
          {o.cancel_reason && <div className="mt-2 text-slate">Cancelled: {o.cancel_reason}</div>}
          {o.review && (
            <div className="mt-2 rounded-lg bg-paper px-3 py-2 text-[13px]">
              <Stars rating={o.review.rating} size={15} />
              {o.review.feedback && <div className="text-slate italic mt-1">&ldquo;{o.review.feedback}&rdquo;</div>}
            </div>
          )}
        </div>

        {/* Items */}
        <div className="bg-paper rounded-lg p-3 flex flex-col gap-1.5">
          {o.items.map((i) => (
            <div key={`${i.sku}::${i.flavor ?? ''}`} className="flex justify-between gap-2">
              <span className="min-w-0 flex gap-1.5">
                <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] rounded bg-ink text-xs font-bold tabular shrink-0">
                  {i.qty}
                </span>
                <span className="min-w-0">
                  <span className="block">
                    {i.tag || i.name} <span className="text-slate text-xs">({i.sku})</span>
                  </span>
                  {i.flavor && <span className="block text-xs font-semibold text-white/80">{i.flavor}</span>}
                </span>
              </span>
              <span className="tabular shrink-0">{money((i.oldPrice && i.oldPrice > i.price ? i.oldPrice : i.price) * i.qty)}</span>
            </div>
          ))}
          <div className="border-t border-line my-1" />
          {(o.discounts ?? []).map((x) => (
            <div key={x.label} className="flex justify-between text-jdgreen text-xs">
              <span>{x.label}</span>
              <span className="tabular">-{money(x.amount)}</span>
            </div>
          ))}
          <div className="flex justify-between text-slate text-xs">
            <span>Delivery ({o.city})</span>
            <span className="tabular">{Number(o.delivery_fee) ? money(Number(o.delivery_fee)) : 'Free'}</span>
          </div>
          {Number(o.payment_fee) > 0 && (
            <div className="flex justify-between text-slate text-xs">
              <span>{o.payment_method} Fee</span>
              <span className="tabular">{money(Number(o.payment_fee))}</span>
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-t border-line bg-black/10">
        {next && (
          // Full-width row on phones so the main button never wraps.
          <div className="flex gap-2 w-full sm:w-auto">
            <button
              onClick={() => onAct(next.action)}
              disabled={busy}
              className="flex-1 sm:flex-none whitespace-nowrap bg-jdred text-white rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-50 active:scale-[.98] transition-transform"
            >
              {busy ? 'Saving...' : next.label}
            </button>
            {o.status === 'accepted' && (
              <button
                onClick={() => onAct('delivered')}
                disabled={busy}
                className="whitespace-nowrap border border-line rounded-full px-4 py-2.5 text-sm hover:border-slate"
              >
                Delivered
              </button>
            )}
          </div>
        )}
        <div className="flex items-center gap-1 ml-auto">
          {isOpen && (
            <button onClick={() => onAct('cancel')} disabled={busy} className="text-slate rounded-full px-3 py-2 text-xs hover:text-jdred">
              Cancel
            </button>
          )}
          <button onClick={onCopy} className="text-slate rounded-full px-3 py-2 text-xs hover:text-white">
            {copied ? 'Copied!' : 'Copy Link'}
          </button>
          <button onClick={onDelete} disabled={busy} className="text-slate rounded-full px-3 py-2 text-xs hover:text-jdred">
            Delete
          </button>
        </div>
      </div>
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
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div className="relative w-full max-w-sm card p-5 shadow-2xl">
        <div className="text-lg font-bold">Cancel #{order.order_number}?</div>
        {order.transaction_id && (
          <p className="text-xs text-[#F2A93B] mt-1">Already Logged As A Sale - Cancelling Voids It And Puts The Items Back.</p>
        )}
        <div className="flex flex-col gap-2 mt-4">
          {CANCEL_REASONS.map((r) => (
            <button
              key={r}
              onClick={() => setReason(r)}
              aria-pressed={reason === r}
              className={`text-left rounded-xl border px-4 py-3 transition-colors ${
                reason === r ? (r === 'Not Verified' ? 'border-jdred bg-jdred/10' : 'border-white/70 bg-white/5') : 'border-line hover:border-slate'
              }`}
            >
              <div className={`font-bold ${r === 'Not Verified' ? 'text-jdred' : ''}`}>{r}</div>
              <div className="text-[11px] text-slate mt-0.5">{REASON_HINT[r]}</div>
            </button>
          ))}
        </div>
        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className="flex-1 rounded-full border border-line py-2.5 text-sm hover:border-slate">
            Keep Order
          </button>
          <button
            onClick={() => reason && onConfirm(reason)}
            disabled={!reason}
            className="flex-1 rounded-full bg-jdred text-white py-2.5 text-sm font-semibold disabled:opacity-40"
          >
            Cancel Order
          </button>
        </div>
      </div>
    </div>
  );
}
