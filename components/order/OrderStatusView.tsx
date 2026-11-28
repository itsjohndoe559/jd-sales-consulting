'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { money, dateTime, BUSINESS_TIMEZONE } from '@/lib/format';
import { STATUS_LABELS, STATUS_STEPS, type PublicOrder } from '@/lib/orders';
import { OrderHeader, ProgressBar } from './OrderChrome';
import PaymentEmblem from './PaymentEmblem';
import { addOrderToken, removeOrderToken } from '@/lib/orderHistory';

const POLL_MS = 10_000;

const STEP_COPY: Record<string, string> = {
  new: 'We Got Your Order',
  accepted: 'Your Order Is Confirmed',
  on_the_way: 'Johnny Is On The Way',
  delivered: 'Thanks For Ordering!',
};

export default function OrderStatusView({ token }: { token: string }) {
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/order/${token}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 404) {
          removeOrderToken(token);
          setError('We Could Not Find That Order.');
        }
        return;
      }
      setOrder(data.order);
      addOrderToken(token);
      setError('');
    } catch {
      // Keep showing the last known status; next poll retries.
    }
  }, [token]);

  const finished = order?.status === 'delivered' || order?.status === 'cancelled';

  useEffect(() => {
    load();
  }, [load]);

  // Live updates: poll while the order is still open and the tab is
  // visible, and refresh right away when the customer comes back to it.
  useEffect(() => {
    if (finished) return;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [finished, load]);

  if (error) {
    return (
      <Shell>
      <div className="card p-6 text-center">
        <p className="mb-4">{error}</p>
        <Link href="/order" className="text-jdred underline">
          Place A New Order
        </Link>
      </div>
      </Shell>
    );
  }

  if (!order) return <Shell><p className="text-slate">Loading...</p></Shell>;

  const cancelled = order.status === 'cancelled';
  const currentIdx = STATUS_STEPS.indexOf(order.status);
  const stepTimes: Record<string, string | null> = {
    new: order.created_at,
    accepted: order.accepted_at,
    on_the_way: order.on_the_way_at,
    delivered: order.delivered_at,
  };

  return (
    <Shell>
    <div className="flex flex-col gap-6">
      <div>
        <div className="text-xs text-slate tracking-wide">ORDER #{order.order_number}</div>
        <h1 className="text-2xl font-bold mt-1">
          {cancelled
            ? 'Order Cancelled'
            : order.customer_name.trim()
            ? `Thanks, ${order.customer_name.trim().split(' ')[0]}!`
            : 'Thanks For Your Order!'}
        </h1>
        <p className="text-slate mt-1">
          {cancelled
            ? order.cancel_reason || 'Text Us If You Have Questions.'
            : STEP_COPY[order.status]}
        </p>
      </div>

      {!cancelled && (
        <section className="card p-5" aria-live="polite">
          <ol className="flex flex-col">
            {STATUS_STEPS.map((s, idx) => {
              const done = idx <= currentIdx;
              const current = idx === currentIdx && !finished;
              const last = idx === STATUS_STEPS.length - 1;
              return (
                <li key={s} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={`w-4 h-4 rounded-full border-2 mt-0.5 ${
                        done ? 'bg-jdgreen border-jdgreen' : 'border-line'
                      } ${current ? 'animate-pulse' : ''}`}
                    />
                    {!last && <span className={`w-0.5 flex-1 min-h-[28px] ${idx < currentIdx ? 'bg-jdgreen' : 'bg-line'}`} />}
                  </div>
                  <div className={`pb-5 ${done ? '' : 'text-slate'}`}>
                    <div className="font-medium">{STATUS_LABELS[s]}</div>
                    {done && stepTimes[s] && (
                      <div className="text-xs text-slate">{dateTime(stepTimes[s] as string)}</div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section className="card p-5 flex flex-col gap-1 text-sm">
        <h2 className="font-semibold mb-2">Payment</h2>
        <div className="flex items-center gap-3">
          <PaymentEmblem method={order.payment_method} size={32} />
          <span className="font-medium">{order.payment_method}</span>
        </div>
        <div className="border-t border-line my-2" />
        {order.items.map((i) => (
          <div key={i.sku} className="flex justify-between gap-3">
            <span className="text-slate">
              {i.qty} × {i.tag || i.name}
            </span>
            <span className="tabular">{money(i.price * i.qty)}</span>
          </div>
        ))}
        <div className="border-t border-line my-2" />
        <div className="flex justify-between">
          <span className="text-slate">Items</span>
          <span className="tabular">{money(order.subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate">Delivery</span>
          <span className="tabular">{order.delivery_fee ? money(order.delivery_fee) : 'Free'}</span>
        </div>
        {order.payment_fee > 0 && (
          <div className="flex justify-between">
            <span className="text-slate">{order.payment_method} Fee</span>
            <span className="tabular">{money(order.payment_fee)}</span>
          </div>
        )}
        <div className="flex justify-between text-lg font-bold mt-2">
          <span>Total</span>
          <span className="tabular">{money(order.total)}</span>
        </div>
      </section>

      <section className="card p-5 text-sm">
        <h2 className="font-semibold mb-2">Delivering To</h2>
        {order.customer_name && <div>{order.customer_name}</div>}
        <div className="text-slate">
          {order.address_line}, {order.city}{order.zip ? ` ${order.zip}` : ''}
        </div>
      </section>

      <Link href="/order" className="text-center text-sm text-slate underline">
        Place Another Order
      </Link>
    </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="sticky top-0 z-30 bg-ink border-b border-line">
        <OrderHeader />
        <ProgressBar step={2} full />
      </div>
      <main className="max-w-2xl mx-auto px-4 pt-5 pb-16">{children}</main>
    </>
  );
}
