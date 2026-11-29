'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { money, dateTime } from '@/lib/format';
import StoreStatusToggle from './StoreStatusToggle';
import {
  OPEN_STATUSES,
  STATUS_LABELS,
  formatPhone,
  isPhoneContact,
  contactLinks,
  directionsUrl,
  type Order,
  type OrderAction,
  type OrderStatus,
} from '@/lib/orders';

const REFRESH_MS = 20_000;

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

export default function OrdersClient({ orders }: { orders: Order[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // New orders show up on their own while this page is open.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [router]);

  const open = orders
    .filter((o) => OPEN_STATUSES.includes(o.status))
    .sort((a, b) => a.created_at.localeCompare(b.created_at)); // oldest first
  const done = orders.filter((o) => !OPEN_STATUSES.includes(o.status));
  const list = tab === 'open' ? open : done;

  async function act(order: Order, action: OrderAction) {
    let reason: string | undefined;
    if (action === 'cancel') {
      const r = window.prompt(
        `Cancel order #${order.order_number}? Optional note for the customer:`,
        ''
      );
      if (r === null) return;
      reason = r;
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
    if (action === 'cancel' && order.transaction_id) {
      const ok = window.confirm(
        `#${order.order_number} was already logged as a sale.\n\nCancelling voids that sale and puts the items back in inventory.`
      );
      if (!ok) return;
    }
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
    router.refresh();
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
    router.refresh();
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

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold">Order Admin</h1>
          <p className="text-sm text-slate">
            <a href="/order" target="_blank" className="underline">
              Open Order Page
            </a>
          </p>
          <div className="mt-3">
            <StoreStatusToggle />
          </div>
        </div>
        <div className="flex gap-1 bg-paper rounded-full p-1 text-sm">
          {(['open', 'done'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-1.5 rounded-full ${tab === t ? 'bg-jdred text-white' : 'text-slate'}`}
            >
              {t === 'open' ? `Open (${open.length})` : `Done (${done.length})`}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 && (
        <div className="card p-6 text-sm text-slate">
          {tab === 'open' ? 'No Open Orders' : 'No Finished Orders'}
        </div>
      )}

      <div className="flex flex-col gap-4">
        {list.map((o) => {
          const next = NEXT_STEP[o.status];
          const address = `${o.address_line}, ${o.city}, CA${o.zip ? ` ${o.zip}` : ''}`;
          return (
            <div key={o.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">#{o.order_number}</span>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full ${STATUS_CHIP[o.status]}`}>
                      {STATUS_LABELS[o.status]}
                    </span>
                  </div>
                  <div className="text-xs text-slate mt-0.5">{dateTime(o.created_at)}</div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-bold tabular">{money(Number(o.total))}</div>
                  <div className="text-xs text-slate">{o.payment_method}</div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 mt-4 text-sm">
                <div>
                  {o.customer_name && <div className="font-medium">{o.customer_name}</div>}
                  <div className="text-slate">
                    {isPhoneContact(o.phone)
                      ? formatPhone(o.phone)
                      : /^\s*(snap|sc|ig|insta)/i.test(o.phone)
                      ? o.phone
                      : `IG / Snap: ${o.phone}`}
                  </div>
                  <div className="text-slate">{address}</div>
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    {contactLinks(o.phone).map((l) => (
                      <a
                        key={l.label}
                        href={l.href}
                        target={l.href.startsWith('http') ? '_blank' : undefined}
                        rel="noreferrer"
                        className="bg-jdgreen text-white rounded-full px-3.5 py-1.5 text-xs font-bold"
                      >
                        {l.label}
                      </a>
                    ))}
                    <a
                      href={directionsUrl(address)}
                      target="_blank"
                      rel="noreferrer"
                      className="border border-line text-white rounded-full px-3.5 py-1.5 text-xs font-bold hover:border-slate"
                    >
                      Directions
                    </a>
                  </div>
                  {o.notes && <div className="mt-2 text-slate">Notes: {o.notes}</div>}
                  {o.cancel_reason && <div className="mt-2 text-slate">Cancelled: {o.cancel_reason}</div>}
                </div>
                <div>
                  {o.items.map((i) => (
                    <div key={`${i.sku}::${i.flavor ?? ''}`} className="flex justify-between gap-2">
                      <span>
                        {i.qty} × {i.name}
                        {i.flavor && <span className="font-semibold"> · {i.flavor}</span>}{' '}
                        <span className="text-slate">({i.sku})</span>
                      </span>
                      <span className="tabular">{money(i.price * i.qty)}</span>
                    </div>
                  ))}
                  <div className="border-t border-line my-1.5" />
                  <div className="flex justify-between text-slate">
                    <span>Delivery ({o.city})</span>
                    <span className="tabular">{money(Number(o.delivery_fee))}</span>
                  </div>
                  {Number(o.payment_fee) > 0 && (
                    <div className="flex justify-between text-slate">
                      <span>{o.payment_method} Fee</span>
                      <span className="tabular">{money(Number(o.payment_fee))}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mt-4">
                {next && (
                  <button
                    onClick={() => act(o, next.action)}
                    disabled={busy === o.id}
                    className="bg-jdred text-white rounded-full px-4 py-2 text-sm font-medium disabled:opacity-50"
                  >
                    {busy === o.id ? 'Saving...' : next.label}
                  </button>
                )}
                {o.status === 'accepted' && (
                  <button
                    onClick={() => act(o, 'delivered')}
                    disabled={busy === o.id}
                    className="border border-line rounded-full px-4 py-2 text-sm"
                  >
                    Delivered
                  </button>
                )}
                {OPEN_STATUSES.includes(o.status) && (
                  <button
                    onClick={() => act(o, 'cancel')}
                    disabled={busy === o.id}
                    className="text-slate rounded-full px-3 py-2 text-sm hover:text-jdred"
                  >
                    Cancel
                  </button>
                )}
                <button
                  onClick={() => copyLink(o)}
                  className="text-slate rounded-full px-3 py-2 text-sm hover:text-white ml-auto"
                >
                  {copied === o.id ? 'Copied!' : 'Copy Customer Link'}
                </button>
                <button
                  onClick={() => remove(o)}
                  disabled={busy === o.id}
                  className="text-slate rounded-full px-3 py-2 text-sm hover:text-jdred"
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
